"""Loopback-only review save service. No generation, external requests or arbitrary writes."""
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from urllib.parse import unquote,urlsplit
import json,re,threading,os,secrets,mimetypes,argparse,socket
from review_workflow import HUMAN_REVIEW_STATUSES, Workflow, normalize_selections, finalize_review_unit, summarize_review
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parent.parent
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--project',type=Path,default=ROOT)
    ROOT=parser.parse_args().project.resolve()
PAGE=ROOT/'01-人工评审.html'
text=PAGE.read_text(encoding='utf-8-sig')
config=json.loads(re.search(r'<script id="sync-config" type="application/json">(.*?)</script>',text,re.S).group(1))
data=json.loads(re.search(r'<script id="data" type="application/json">(.*?)</script>',text,re.S).group(1))
ITEMS={i['id']:i for i in data['items']}; DEST=ROOT/'内部记录/当前人工评审.json'; LOCK=threading.Lock()
WORKFLOW=Workflow(ROOT)
def current():
    if DEST.exists():
        d=json.loads(DEST.read_text(encoding='utf-8'))
        if d.get('snapshot_id')==data['snapshot']: return d
        raise ValueError('saved_snapshot_mismatch')
    return dict(schema='visual-human-review/v1',snapshot_id=data['snapshot'],revision=0,decisions=[])
def validate(payload):
    if payload.get('snapshot_id')!=data['snapshot']: raise ValueError('snapshot_mismatch')
    rows=payload.get('decisions')
    if not isinstance(rows,list) or len(rows)>len(ITEMS): raise ValueError('invalid_rows')
    out=[];seen=set()
    for r in rows:
        i=ITEMS.get(r.get('id'))
        if not i or r['id'] in seen or r.get('sha256')!=i['sha256'] or r.get('file')!=i['file']: raise ValueError('asset_mismatch')
        if r.get('status') not in HUMAN_REVIEW_STATUSES or not isinstance(r.get('note'),str) or len(r['note'])>5000: raise ValueError('invalid_decision')
        extra={k:r.get(k) for k in ('decision_origin','finalized_task','finalized_group') if r.get(k) is not None}
        seen.add(r['id']);out.append(dict(i,status=r['status'],note=r['note'],updated_at=r.get('updated_at'),**extra))
    return out
def save(rows, previous, finalization=None):
    saved_at=datetime.now(timezone.utc).isoformat()
    out=dict(schema='visual-human-review/v1',project=data['project'],snapshot_id=data['snapshot'],revision=previous['revision']+1,saved_at=saved_at,scope='human_review_only',decisions=rows,summary=summarize_review(list(ITEMS.values()),rows))
    if finalization: out['last_finalization']=finalization
    tmp=DEST.with_suffix('.tmp');tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8');os.replace(tmp,DEST)
    return out
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def allowed(self):
        return self.headers.get('Host')==f'127.0.0.1:{config["port"]}' and self.headers.get('Origin') in [None,'null',f'http://127.0.0.1:{config["port"]}']
    def cors(self):
        origin=self.headers.get('Origin')
        if origin: self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Access-Control-Allow-Headers','Content-Type,X-Review-Key')
        self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
    def reply(self,status,body):
        b=json.dumps(body,ensure_ascii=False).encode();self.send_response(status);self.cors();self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def auth(self): return self.allowed() and secrets.compare_digest(self.headers.get('X-Review-Key',''),config['key'])
    def do_OPTIONS(self):
        if not self.allowed(): return self.reply(403,{'error':'forbidden'})
        self.send_response(204);self.cors();self.end_headers()
    def do_GET(self):
        route=unquote(urlsplit(self.path).path)
        if route=='/api/qc':
            if not self.auth(): return self.reply(403,{'error':'forbidden'})
            return self.reply(200,WORKFLOW.qc())
        if route=='/api/review':
            if not self.auth(): return self.reply(403,{'error':'forbidden'})
            try:
                with LOCK: d=current()
                return self.reply(200,d)
            except ValueError as e: return self.reply(409,{'error':str(e)})
        if route=='/health': return self.reply(200,{'service':'local-human-review','snapshot_id':data['snapshot']})
        if not self.allowed(): return self.reply(403,{'error':'forbidden'})
        rel=route.lstrip('/') or '01-人工评审.html'
        p=(ROOT/rel).resolve()
        if not p.is_relative_to(ROOT) or not (rel in ['00-项目入口.html','01-人工评审.html'] or (rel.startswith('审核预览/') and p.suffix.lower() in ['.jpg','.png','.html'])) or not p.is_file(): return self.reply(404,{'error':'not_found'})
        b=p.read_bytes();self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(p.name)[0] or 'application/octet-stream');self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(b)
    def do_POST(self):
        route=urlsplit(self.path).path
        if route not in ('/api/review','/api/review/finalize') or not self.auth(): return self.reply(403,{'error':'forbidden'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=500000: return self.reply(413,{'error':'too_large'})
            payload=json.loads(self.rfile.read(n))
            with LOCK:
                prev=current()
                if payload.get('base_revision')!=prev['revision']: return self.reply(409,{'error':'revision_conflict'})
                if route=='/api/review':
                    rows=normalize_selections(list(ITEMS.values()),validate(payload));out=save(rows,prev)
                else:
                    if payload.get('snapshot_id')!=data['snapshot']: raise ValueError('snapshot_mismatch')
                    result=finalize_review_unit(list(ITEMS.values()),prev.get('decisions',[]),payload.get('task'),payload.get('group'),payload.get('confirm_all_reject') is True)
                    finalization=dict(task=result['task'],group=result['group'],changed=result['changed'],finalized_at=datetime.now(timezone.utc).isoformat())
                    out=save(result['decisions'],prev,finalization)
            self.reply(200,{'revision':out['revision'],'saved_at':out['saved_at'],'summary':out['summary'],'decisions':out['decisions'],'finalization':out.get('last_finalization')})
        except (ValueError,TypeError,KeyError) as e: self.reply(400,{'error':str(e)})
class ReviewServer(ThreadingHTTPServer):
    allow_reuse_address=False
    def server_bind(self):
        if os.name=='nt': self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()
if __name__=='__main__': ReviewServer(('127.0.0.1',config['port']),Handler).serve_forever()
