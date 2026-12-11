const syncConfig=JSON.parse(document.getElementById('sync-config').textContent);
const syncUrl='http://127.0.0.1:'+syncConfig.port+'/api/review';
let qcRecords=[];
function showQC(){
  const names={auto_eligible:'AI 初审通过 · 待你确认',auto_failed:'AI 发现问题',needs_human_review:'AI 无法确认 · 请人工判断'};
  for(const card of document.querySelectorAll('.card')){
    card.querySelector('.ai-review')?.remove();
    const records=qcRecords.filter(r=>r.id===card.dataset.id&&r.sha256===byId.get(r.id)?.sha256);
    const box=document.createElement('details');box.className='ai-review';
    const summary=document.createElement('summary');summary.textContent=records.length?names[records.at(-1).verdict]:'尚无 AI 初审记录';box.append(summary);
    if(records.length){const r=records.at(-1),meta=document.createElement('p');meta.textContent=r.reviewer+' · 标准 '+r.criteria_version;box.append(meta);for(const c of r.criteria){const p=document.createElement('p');p.textContent=({pass:'✓',fail:'✕',unverifiable:'?'}[c.verdict])+' '+c.requirement+'：'+c.evidence;box.append(p);}}
    card.querySelector('.caption').after(box);
  }
}

// Saved decisions control visibility; review history and source assets remain intact.
let gallerySaved={};
function cleanReviewedCards(){
  const active=document.activeElement;
  for(const card of document.querySelectorAll('.card')){
    const id=card.dataset.id,d=get(id),saved=gallerySaved[id];
    if(!saved||saved.status!==d.status||saved.note!==d.note)continue;
    if(d.status==='rework'&&(!d.note.trim()||card.contains(active)))continue;
    if(['rework','rejected','not_selected'].includes(d.status))card.remove();
  }
  for(const section of document.querySelectorAll('section.task')){
    if(!section.querySelector('.card'))section.remove();
  }
  stats();
}

const humanRender=render;
render=function(){humanRender();showQC();cleanReviewedCards();};
async function loadQC(){try{const r=await fetch(syncUrl.replace('/review','/qc'),{headers:{'X-Review-Key':syncConfig.key},signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('qc');const d=await r.json();if(d.snapshot_id!==DATA.snapshot)throw Error('snapshot');qcRecords=d.records;showQC();}catch(e){qcRecords=[];showQC();for(const s of document.querySelectorAll('.ai-review summary'))s.textContent='AI 初审记录暂时无法读取';}}
let connectBusy=false,syncReady=false,syncBusy=false,syncDirty=false,syncRevision=0,syncTimer;
const localPersist=persist;
function syncMessage(text,bad=false){$('#storage').textContent=text;$('#storage').className=bad?'warn':'';}
async function syncCall(method,body,endpoint=syncUrl){const r=await fetch(endpoint,{method,headers:{'X-Review-Key':syncConfig.key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6000)});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(r.status===409?'版本冲突，请保留当前页并告诉 Codex':(data.error||'保存服务不可用'));return data;}
async function flushReview(){if(!syncReady||syncBusy||!syncDirty)return;syncBusy=true;syncDirty=false;syncMessage('正在保存到本机…');try{const submitted=result();const saved=await syncCall('POST',{...submitted,base_revision:syncRevision});gallerySaved=Object.fromEntries((saved.decisions||submitted.decisions).map(r=>[r.id,r]));cleanReviewedCards();syncRevision=saved.revision;syncMessage('✓ 已保存到本机。评审结束后直接在对话里说“评审完毕”。');}catch(e){syncReady=false;syncDirty=true;syncMessage('尚未保存到本机：'+e.message+'。草稿仍在此浏览器；请告诉 Codex 恢复连接，或导出备份。',true);}finally{syncBusy=false;if(syncDirty&&syncReady)flushReview();}}
persist=function(){localPersist();syncDirty=true;syncMessage(syncReady?'正在保存到本机…':'尚未连接本机保存；浏览器草稿已保留。',!syncReady);clearTimeout(syncTimer);syncTimer=setTimeout(flushReview,250);};
async function connectReview(){if(syncBusy||connectBusy)return;connectBusy=true;syncReady=false;syncMessage('正在连接本机保存…');try{const saved=await syncCall('GET');if(saved.snapshot_id!==DATA.snapshot)throw Error('图片版本不匹配');syncRevision=saved.revision;gallerySaved=Object.fromEntries(saved.decisions.map(r=>[r.id,r]));const remote=Object.fromEntries(saved.decisions.map(r=>[r.id,{status:r.status,note:r.note,updated_at:r.updated_at,decision_origin:r.decision_origin,finalized_task:r.finalized_task,finalized_group:r.finalized_group}]));const local=decisions;const conflicts=Object.keys(local).some(id=>remote[id]&&(local[id].status!==remote[id].status||local[id].note!==remote[id].note));if(conflicts){syncMessage('本页草稿与本机结果不一致，未覆盖任何一方。请告诉 Codex 核对，或导出本页备份。',true);return;}decisions={...remote,...local};normalizeChoices();localPersist();render();syncReady=true;syncDirty=true;await flushReview();}catch(e){syncMessage('尚未连接本机保存，草稿仍在浏览器。请告诉 Codex 恢复连接；暂时也可导出备份。',true);}finally{connectBusy=false;}}
$('#list').addEventListener('focusout',()=>setTimeout(cleanReviewedCards,0));
$('#retrySync').onclick=()=>{connectReview();loadQC();};
connectReview();
loadQC();
