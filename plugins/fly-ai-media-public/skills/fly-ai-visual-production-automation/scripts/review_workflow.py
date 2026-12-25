"""Local review QC and atomic work claims. Standard library only; never generates media."""
import argparse, hashlib, json, re, sqlite3, uuid
import os
from pathlib import Path
from datetime import datetime, timezone
from contextlib import contextmanager

HUMAN_REVIEW_STATUSES = ('pending', 'pass', 'rework', 'not_selected', 'rejected')
ACTIONABLE_REVIEW_STATUSES = ('pass', 'rework')

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()

def summarize_review(items, decisions):
    """Count terminal non-selections separately from genuinely unreviewed assets."""
    by_id={r['id']:r for r in decisions}
    counts={status:0 for status in HUMAN_REVIEW_STATUSES}
    for item in items:
        status=by_id.get(item['id'],{}).get('status','pending')
        if status not in counts: raise ValueError('invalid_decision_status')
        counts[status]+=1
    return dict(total=len(items),passed=counts['pass'],rework=counts['rework'],not_selected=counts['not_selected'],rejected=counts['rejected'],pending=counts['pending'])


def normalize_selections(items, decisions):
    """Derive unselected siblings from current passes; explicit verdicts win."""
    rows={r['id']:dict(r) for r in decisions}
    units={(i['task'],i['group']) for i in items if rows.get(i['id'],{}).get('status')=='pass'}
    for i in items:
        r=rows.get(i['id'],{**i,'status':'pending','note':''})
        auto=r.get('decision_origin')=='auto_selection'
        selected=(i['task'],i['group']) in units
        if selected and (r['status']=='pending' or auto):
            rows[i['id']]={**r,'status':'not_selected','decision_origin':'auto_selection'}
        elif not selected and auto:
            r['status']='pending'
            r.pop('decision_origin',None)
            rows[i['id']]=r
    return [rows[i['id']] for i in items if i['id'] in rows]

def finalize_review_unit(items, decisions, task, group, confirm_all_reject=False, now=None):
    """Close pending candidates only within one task + production-batch review unit."""
    scoped=[i for i in items if i.get('task')==task and i.get('group')==group]
    if not scoped: raise ValueError('review_unit_not_found')
    by_id={r['id']:dict(r) for r in decisions}
    for row in decisions:
        if row.get('status') not in HUMAN_REVIEW_STATUSES: raise ValueError('invalid_decision_status')
    scoped_rows=[by_id.get(i['id'],{**i,'status':'pending','note':''}) for i in scoped]
    pending=[r for r in scoped_rows if r['status']=='pending']
    passed=[r for r in scoped_rows if r['status']=='pass']
    if pending and not passed and not confirm_all_reject:
        raise ValueError('confirm_all_reject_required')
    timestamp=now or datetime.now(timezone.utc).isoformat()
    for item in scoped:
        row=by_id.get(item['id'],{**item,'status':'pending','note':''})
        if row['status']=='pending':
            by_id[item['id']]={**item,**row,'status':'not_selected','updated_at':timestamp,'decision_origin':'batch_finalization','finalized_task':task,'finalized_group':group}
    ordered=[]
    for item in items:
        row=by_id.get(item['id'],{**item,'status':'pending','note':''})
        ordered.append({**item,**row})
    return dict(task=task,group=group,changed=len(pending),decisions=ordered,summary=summarize_review(items,ordered))

def migrate_review(root, items, snapshot):
    """Preserve old snapshots in the same DB; carry forward only identical candidates."""
    root=Path(root);path=root/'内部记录/当前人工评审.json'
    if not path.exists(): return
    saved=json.loads(path.read_text(encoding='utf-8-sig'))
    if saved['snapshot_id']==snapshot: return
    workflow=Workflow(root)
    with workflow.connect() as db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute("SELECT 1 FROM work WHERE state='running'").fetchone(): raise ValueError('finish_active_work_before_changing_gallery')
        db.execute('CREATE TABLE IF NOT EXISTS review_history (key TEXT PRIMARY KEY, body TEXT)')
        db.execute('INSERT OR IGNORE INTO review_history VALUES(?,?)',(digest(saved),json.dumps(saved,ensure_ascii=False)))
    by_id={i['id']:i for i in items}
    rows=[{**by_id[r['id']],**{k:r.get(k) for k in ('status','note','updated_at','decision_origin')}} for r in saved['decisions'] if r['id'] in by_id and all(r[k]==by_id[r['id']][k] for k in ('sha256','file'))]
    out={**saved,'snapshot_id':snapshot,'revision':saved['revision']+1,'decisions':rows,'saved_at':datetime.now(timezone.utc).isoformat(),'summary':summarize_review(items,rows)}
    temp=path.with_suffix('.tmp');temp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8');os.replace(temp,path)

class Workflow:
    def __init__(self, root):
        self.root = Path(root).resolve()
        page = (self.root / '01-人工评审.html').read_text(encoding='utf-8-sig')
        self.data = json.loads(re.search(r'<script id="data" type="application/json">(.*?)</script>', page, re.S).group(1))
        self.items = {i['id']: i for i in self.data['items']}
        self.project = str(uuid.uuid5(uuid.NAMESPACE_URL, self.root.as_uri().casefold()))
        self.db = self.root / '内部记录/评审工作状态.sqlite3'
        with self.connect() as db:
            db.execute('CREATE TABLE IF NOT EXISTS qc (asset TEXT, hash TEXT, context TEXT, body TEXT, PRIMARY KEY(asset,hash,context))')
            db.execute('CREATE TABLE IF NOT EXISTS work (key TEXT PRIMARY KEY, task TEXT, owner TEXT, token TEXT, state TEXT, body TEXT, updated TEXT)')
            db.execute('CREATE TABLE IF NOT EXISTS processed (fingerprint TEXT PRIMARY KEY, work_key TEXT)')
            db.execute("CREATE UNIQUE INDEX IF NOT EXISTS one_active_task ON work(task) WHERE state='running'")

    @contextmanager
    def connect(self):
        db=sqlite3.connect(self.db, timeout=10)
        try:
            with db: yield db
        finally: db.close()

    def asset(self, row):
        item = self.items.get(row.get('id'))
        if not item or any(row.get(k) != item[k] for k in ('file', 'sha256')):
            raise ValueError('asset_version_mismatch')
        path = (self.root / item['file']).resolve()
        if not path.is_relative_to(self.root) or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError('asset_file_changed')
        return item

    def decisions(self):
        path = self.root / '内部记录/当前人工评审.json'
        if not path.exists():
            return []
        saved = json.loads(path.read_text(encoding='utf-8-sig'))
        if saved['snapshot_id'] != self.data['snapshot']:
            raise ValueError('review_snapshot_mismatch')
        rows = saved['decisions']
        if len({r['id'] for r in rows}) != len(rows):
            raise ValueError('duplicate_decisions')
        return rows

    def queue(self, task=None):
        rows = self.decisions()
        out = []
        with self.connect() as db:
            for task_id in sorted({r['task'] for r in rows if r['status'] in ACTIONABLE_REVIEW_STATUSES}):
                if task and task_id != task:
                    continue
                selected = [r for r in rows if r['task'] == task_id and r['status'] in ACTIONABLE_REVIEW_STATUSES]
                for row in selected:
                    self.asset(row)
                brief = [dict(id=r['id'], sha256=r['sha256'], file=r['file'], status=r['status'], note=r['note']) for r in selected]
                brief.sort(key=lambda r: r['id'])
                key = digest([self.project, task_id, brief])
                delta = [r for r in brief if not db.execute('SELECT 1 FROM processed WHERE fingerprint=?',(digest([task_id,r]),)).fetchone()]
                prior = db.execute('SELECT state,owner FROM work WHERE key=?', (key,)).fetchone()
                active = db.execute("SELECT owner FROM work WHERE task=? AND state='running'", (task_id,)).fetchone()
                status = prior[0] if prior else 'ready'
                if status == 'released': status = 'ready'
                if not delta: status = 'done'
                if active: status = 'running'
                if any(r['status'] == 'rework' and not r['note'].strip() for r in delta): status = 'needs_note'
                out.append(dict(task=task_id, key=key, state=status, owner=active[0] if active else (prior[1] if prior else None), has_pass=any(r['status']=='pass' for r in brief), decisions=delta))
        return out

    def claim(self, task, key, owner):
        if not owner.strip(): raise ValueError('owner_required')
        entry = next((r for r in self.queue(task) if r['key'] == key), None)
        if not entry: raise ValueError('review_changed_refresh_queue')
        token = uuid.uuid4().hex
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            previous = db.execute('SELECT state FROM work WHERE key=?', (key,)).fetchone()
            if previous and previous[0] != 'released': raise ValueError('already_claimed_or_done')
            if entry['state'] != 'ready': raise ValueError('task_not_ready')
            if db.execute("SELECT 1 FROM work WHERE task=? AND state='running'", (task,)).fetchone(): raise ValueError('task_claimed_by_another')
            # Recheck the saved decision fingerprint after acquiring the DB write lock.
            if not any(r['key'] == key for r in self.queue(task)): raise ValueError('review_changed_refresh_queue')
            db.execute('INSERT OR REPLACE INTO work VALUES(?,?,?,?,?,?,?)', (key, task, owner, token, 'running', json.dumps(entry, ensure_ascii=False), datetime.now(timezone.utc).isoformat()))
        return dict(key=key, task=task, token=token, owner=owner, state='running')

    def finish(self, key, token, result, release=False):
        if not result.strip(): raise ValueError('result_or_reconciliation_required')
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT body FROM work WHERE key=? AND token=? AND state=?', (key, token, 'running')).fetchone()
            if not row: raise ValueError('claim_not_owned')
            body = json.loads(row[0]); body['result'] = result
            state = 'released' if release else 'done'
            if not release:
                for decision in body['decisions']:
                    db.execute('INSERT OR IGNORE INTO processed VALUES(?,?)',(digest([body['task'],decision]),key))
            db.execute('UPDATE work SET state=?,body=?,updated=? WHERE key=?', (state,json.dumps(body,ensure_ascii=False),datetime.now(timezone.utc).isoformat(),key))
        return dict(key=key,state=state)

    def resume(self, key, owner):
        with self.connect() as db:
            row=db.execute("SELECT task,token,body FROM work WHERE key=? AND owner=? AND state='running'",(key,owner)).fetchone()
        if not row: raise ValueError('no_owned_running_claim')
        return dict(key=key,task=row[0],token=row[1],state='running',review=json.loads(row[2]))

    def import_qc(self, payload):
        """One actual reviewer result per input; all criteria and evidence remain attributable."""
        item = self.asset(payload)
        for field in ('reviewer','prompt_version','criteria_version'):
            if not isinstance(payload.get(field), str) or not payload[field].strip(): raise ValueError('missing_'+field)
        threshold = payload.get('confidence_threshold')
        if not isinstance(threshold,(int,float)) or not 0 < threshold <= 1: raise ValueError('invalid_threshold')
        criteria = payload.get('criteria')
        if not isinstance(criteria,list) or not criteria: raise ValueError('criteria_required')
        ids=set(); fail=False; uncertain=False
        for c in criteria:
            if not isinstance(c.get('id'),str) or c['id'] in ids: raise ValueError('invalid_criterion_id')
            ids.add(c['id'])
            if c.get('severity') not in ('blocker','advisory') or c.get('verdict') not in ('pass','fail','unverifiable'): raise ValueError('invalid_verdict')
            if any(not isinstance(c.get(k),str) or not c[k].strip() for k in ('requirement','evidence','method')): raise ValueError('criterion_evidence_required')
            confidence=c.get('confidence')
            if not isinstance(confidence,(int,float)) or not 0<=confidence<=1: raise ValueError('invalid_confidence')
            if c['severity']=='blocker':
                uncertain |= c['verdict']=='unverifiable' or confidence < threshold
                fail |= c['verdict']=='fail'
        refs=payload.get('references')
        if not isinstance(refs,list): raise ValueError('references_required')
        for ref in refs:
            path=(self.root/ref['file']).resolve()
            if not path.is_relative_to(self.root) or hashlib.sha256(path.read_bytes()).hexdigest()!=ref['sha256']: raise ValueError('reference_changed')
        context=digest([payload['reviewer'],payload['prompt_version'],payload['criteria_version'],threshold,refs,[{k:c[k] for k in ('id','requirement','severity','method')} for c in criteria]])
        verdict='needs_human_review' if uncertain else ('auto_failed' if fail else 'auto_eligible')
        record={**payload,'task':item['task'],'context':context,'verdict':verdict,'reviewed_at':datetime.now(timezone.utc).isoformat()}
        with self.connect() as db:
            previous=db.execute('SELECT body FROM qc WHERE asset=? AND hash=? AND context=?',(item['id'],item['sha256'],context)).fetchone()
            if previous: return dict(cached=True,record=json.loads(previous[0]))
            db.execute('INSERT INTO qc VALUES(?,?,?,?)',(item['id'],item['sha256'],context,json.dumps(record,ensure_ascii=False)))
        return dict(cached=False,record=record)

    def qc(self):
        with self.connect() as db:
            records=[json.loads(r[0]) for r in db.execute('SELECT body FROM qc ORDER BY rowid')]
        valid=[]
        for r in records:
            try:
                self.asset(r)
                for ref in r['references']:
                    p=(self.root/ref['file']).resolve()
                    if not p.is_relative_to(self.root) or hashlib.sha256(p.read_bytes()).hexdigest()!=ref['sha256']: raise ValueError('stale_reference')
                valid.append(r)
            except (ValueError,OSError): pass
        return dict(project_id=self.project,snapshot_id=self.data['snapshot'],records=valid)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--project',required=True)
    sub=p.add_subparsers(dest='command',required=True)
    q=sub.add_parser('queue');q.add_argument('--task')
    c=sub.add_parser('claim');c.add_argument('--task',required=True);c.add_argument('--key',required=True);c.add_argument('--owner',required=True)
    c=sub.add_parser('resume');c.add_argument('--key',required=True);c.add_argument('--owner',required=True)
    for name in ('complete','release'):
        c=sub.add_parser(name);c.add_argument('--key',required=True);c.add_argument('--token',required=True);c.add_argument('--result',required=True)
    c=sub.add_parser('qc-import');c.add_argument('--input',required=True)
    sub.add_parser('qc-list')
    a=p.parse_args();w=Workflow(a.project)
    if a.command=='queue': out=w.queue(a.task)
    elif a.command=='claim': out=w.claim(a.task,a.key,a.owner)
    elif a.command=='resume': out=w.resume(a.key,a.owner)
    elif a.command in ('complete','release'): out=w.finish(a.key,a.token,a.result,a.command=='release')
    elif a.command=='qc-import': out=w.import_qc(json.loads(Path(a.input).read_text(encoding='utf-8-sig')))
    else: out=w.qc()
    print(json.dumps(out,ensure_ascii=False))

if __name__=='__main__': main()
