from pathlib import Path
import json,hashlib,re,argparse,socket
p=argparse.ArgumentParser(description="Build one local review gallery per project; reuse its current page.")
p.add_argument('--project',type=Path,required=True);p.add_argument('--manifest',type=Path)
a=p.parse_args();root=a.project.resolve();(root/'内部记录').mkdir(parents=True,exist_ok=True)
if a.manifest:
    manifest=json.loads(a.manifest.read_text(encoding='utf-8-sig'))
else:
    existing=root/'01-人工评审.html'
    if not existing.is_file(): raise ValueError('manifest_required_for_new_gallery')
    previous=existing.read_text(encoding='utf-8-sig')
    match=re.search(r'<script id="data" type="application/json">(.*?)</script>',previous,re.S)
    if not match: raise ValueError('existing_gallery_manifest_not_found')
    embedded=json.loads(match.group(1));manifest={'amazon_listing':embedded.get('amazon_listing',False),'project':embedded['project'],'items':embedded['items']}
items=manifest['items']
assert items and len({i['id'] for i in items})==len(items)
for item in items:
    assert all(k in item for k in ('id','group','task','title','model','variant','version','file','sha256'))
    path=(root/item['file']).resolve()
    assert path.is_relative_to(root) and path.is_file()
    assert hashlib.sha256(path.read_bytes()).hexdigest()==item['sha256']
snapshot=hashlib.sha256(json.dumps(items,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
payload=json.dumps(dict(amazon_listing=manifest.get('amazon_listing') is True,project=manifest['project'],root=str(root),snapshot=snapshot,items=items),ensure_ascii=False).replace('<','\\u003c')
html=r'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>项目人工评审</title><style>
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:#f3f4ef;color:#25332c;font:16px/1.6 'Microsoft YaHei',sans-serif}button,textarea,select,input{font:inherit}button,a,select{touch-action:manipulation}button{cursor:pointer;border:1px solid #c8d2c9;background:white;border-radius:8px;padding:9px 14px;color:#263e30}button:hover{background:#edf3ec}button:focus-visible,a:focus-visible{outline:3px solid #387653;outline-offset:2px}button.active{background:#23593f;color:white;border-color:#23593f}button.primary{background:#23593f;color:white}main{max-width:1240px;margin:auto;padding:28px 24px 90px}h1{font-size:30px;margin:8px 0}h2{font-size:20px;margin:0}p{margin:8px 0}header{margin-bottom:20px}.sub{font-size:14px;color:#5d6f64}.bar{position:sticky;top:0;z-index:2;background:#f3f4eff5;padding:12px 0;border-bottom:1px solid #d4ded5;backdrop-filter:blur(10px)}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.push{margin-left:auto}.stats{font-size:14px;margin:8px 0}.task{margin:26px 0;background:#fff;border:1px solid #dbe3dc;border-radius:14px;padding:20px}.taskhead{display:flex;align-items:center;gap:15px;flex-wrap:wrap;margin-bottom:14px}.taskhead .finish-unit{margin-left:auto}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}.card{min-width:0;border:2px solid #e2e7e2;padding:12px;border-radius:10px}.card.pass{border-color:#419063}.card.rework{border-color:#c66e59}.card.not_selected{border-style:dashed;border-color:#9aa49d;opacity:.72}.picture{display:flex;align-items:center;justify-content:center;background:#f4f4f0;height:340px;border-radius:7px;overflow:hidden}.picture img{width:100%;height:100%;object-fit:contain}.caption{font-size:14px;margin:8px 0;overflow-wrap:anywhere}.status{font-weight:600}.choices{display:flex;gap:7px;flex-wrap:wrap}.choices button{flex:1;white-space:nowrap;padding:8px 9px}.choices .passbtn.active{background:#23593f}.choices .reworkbtn.active{background:#9c432e;border-color:#9c432e}.notelabel{display:block;margin-top:10px;font-size:14px}textarea{width:100%;min-height:78px;resize:vertical;border:1px solid #c4cfc6;border-radius:7px;padding:9px;margin-top:5px}.note-toggle{border:0;padding:5px 0;font-size:13px;color:#4d6657;background:none}.ai-review{font-size:13px;background:#f0f4f0;padding:8px;margin:8px 0;border-radius:6px}.ai-review p{overflow-wrap:anywhere}.badge{font-size:13px;border-radius:20px;background:#e8efe8;padding:4px 10px}.warn{color:#8d3e20;background:#fff0e6;padding:10px;border-radius:8px}.empty{padding:45px;text-align:center}a{color:#23593f}dialog{border:0;border-radius:14px;max-width:96vw;max-height:94vh;padding:12px;background:#f9faf6}dialog::backdrop{background:#172a22d9}dialog img{display:block;max-width:90vw;max-height:79vh;object-fit:contain}#zoomcap{max-width:90vw}#notice{min-height:24px;font-size:14px;color:#385d43}#storage{font-size:13px;color:#65776b}select{border:1px solid #c8d2c9;background:white;padding:9px;border-radius:8px}#file{display:none}@media(max-width:680px){main{padding:16px 12px 50px}.grid{grid-template-columns:1fr}.task{padding:12px}.picture{height:300px}h1{font-size:25px}.push,.taskhead .finish-unit{margin-left:0}.bar{position:static}.row{gap:7px}button{padding:8px 10px}}
.review-state{font-size:14px;display:flex;align-items:center;gap:7px}.status-dot{width:10px;height:10px;border-radius:50%;background:#929b96;display:inline-block}.review-state.pass .status-dot{background:#24834d}.review-state.rework .status-dot{background:#d58a15}.review-state.rejected .status-dot{background:#bb403c}.review-state.not_selected .status-dot{background:#aeb5b0}.card.rejected{border-color:#bb403c}</style></head><body><main><header><a href="00-项目入口.html">← 项目入口</a><h1>看图，勾选，直接采用。</h1><p>勾选需要采用的图片（可多选）；需要调整点“重做”，淘汰点“不通过”。图片保留在原位，可随时改判。切换筛选或点击「更新筛选」可刷新列表。</p><p class="sub">每组只包含同一任务、同一生产批次/轮次。状态指示灯显示评审进度，勾选与修改自动保存。</p></header><div class="bar"><div class="row"><button id="trial">试评审 3 组</button><button id="all" class="active">全部图片</button><select id="category" aria-label="评审轮次"><option value="">全部轮次</option></select><select id="filter" aria-label="评审状态"><option value="">所有状态</option><option value="pending">待评审</option><option value="pass">已勾选</option><option value="rework">待重做</option><option value="rejected">不通过</option><option value="not_selected">未入选</option></select><button id="refreshFilter" hidden>更新筛选</button><button class="primary push" id="export">导出评审结果</button><button id="import">导入已有结果</button><input id="file" type="file" accept=".json,application/json"></div><div id="stats" class="stats" aria-live="polite"></div><div id="storage"></div><div id="notice" role="status" aria-live="polite"></div></div><div id="list"></div><dialog id="zoom"><button id="close">关闭大图</button><p id="zoomcap"></p><img id="zoomimg" alt="评审图片原图"></dialog></main><script id="data" type="application/json">__DATA__</script><script>
'use strict';
const DATA=JSON.parse(document.getElementById('data').textContent), byId=new Map(DATA.items.map(x=>[x.id,x])), storageKey='human-review:v2:'+DATA.root+':'+DATA.snapshot;
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), url=s=>s.split('/').map(encodeURIComponent).join('/');
document.title=DATA.project+' · 人工评审';$('#category').innerHTML='<option value="">全部轮次</option>';
// Display labels only. Never rewrite group keys or saved decisions.
function roundLabel(raw){
  const s=String(raw).trim();
  const match=s.match(/(?:第\s*(\d+|[一二三四五六七八九十两]+)\s*轮|(?:^|[\s_·:：/—-])(?:round|r)[ _-]*(\d+)|首轮|^初稿)(?=$|[\s_·:：/—-]|[\u4e00-\u9fff])/i);
  if(!match)return s;
  const token=match[1]||match[2]||'1';
  const digit=c=>'零一二三四五六七八九'.indexOf(c==='两'?'二':c);
  let n=Number(token);
  if(Number.isNaN(n)){
    const parts=token.split('十');
    if(parts.some(p=>p.length>1)||parts.length>2)return s;
    n=parts.length===1?digit(token):(parts[0]?digit(parts[0]):1)*10+(parts[1]?digit(parts[1]):0);
  }
  const tail=[s.slice(0,match.index),s.slice(match.index+match[0].length)]
    .map(part=>part.replace(/^[\s_·:：/—-]+|[\s_·:：/—-]+$/g,'')).filter(Boolean).join(' · ');
  return '第'+String(n).padStart(2,'0')+'轮'+(tail?' · '+tail:'');
}
const labels=[...new Set(DATA.items.map(i=>roundLabel(i.group)))].sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}));
for(const label of labels)$('#category').add(new Option(label,label));
let decisions={},mode='all',storageOK=true,filteredIds=null;

function validDecision(v){return v&&['pending','pass','rework','not_selected','rejected'].includes(v.status)&&typeof v.note==='string'&&v.note.length<=5000;}
try{const saved=JSON.parse(localStorage.getItem(storageKey)||(DATA.legacyStorage?localStorage.getItem('human-review:v1:'+DATA.snapshot):null)||'null');if(saved&&saved.snapshot===DATA.snapshot){for(const [id,v] of Object.entries(saved.decisions||{})){if(byId.has(id)&&validDecision(v))decisions[id]=v;}}}catch(e){storageOK=false;}
const groups=new Map();for(const i of DATA.items){const key=i.task+'\u0000'+i.group;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
const trialTasks=[...groups].filter(([k,v])=>new Set(v.map(i=>i.model)).size>1).slice(0,3).map(([k])=>k);if(!trialTasks.length)trialTasks.push(...[...groups.keys()].slice(0,3));
const get=id=>decisions[id]||{status:'pending',note:''};
function normalizeChoices(){for(const items of groups.values()){const hasPass=items.some(i=>get(i.id).status==='pass');for(const i of items){const d=get(i.id),auto=d.decision_origin==='auto_selection';if(hasPass&&(d.status==='pending'||auto))decisions[i.id]={...d,status:'not_selected',decision_origin:'auto_selection'};else if(!hasPass&&auto){const next={...d,status:'pending'};delete next.decision_origin;decisions[i.id]=next;}}}}
function tell(t){$('#notice').textContent=t;}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({snapshot:DATA.snapshot,decisions}));storageOK=true;}catch(e){storageOK=false;}$('#storage').textContent=storageOK?'草稿自动保存在当前浏览器；正式交回请点“导出评审结果”。':'此浏览器无法保存草稿，请及时导出，避免关闭页面后丢失。';$('#storage').className=storageOK?'':'warn';}
function stats(){const all=DATA.items.map(i=>get(i.id)),p=all.filter(i=>i.status==='pass').length,r=all.filter(i=>i.status==='rework').length,n=all.filter(i=>i.status==='not_selected').length;$('#stats').textContent=`整套 ${all.length} 张：通过 ${p} · 需修改 ${r} · 未入选 ${n} · 不通过 ${all.filter(i=>i.status==='rejected').length} · 待评审 ${all.filter(i=>i.status==='pending').length} ｜ 当前显示 ${document.querySelectorAll('.card').length} 张`;}
function render(){const cat=$('#category').value,f=$('#filter').value;let out='';for(const [unit,items] of groups){if(mode==='trial'&&!trialTasks.includes(unit))continue;const visible=items.filter(i=>(!cat||roundLabel(i.group)===cat)&&(!f||!filteredIds||filteredIds.has(i.id)));if(!visible.length)continue;const pending=items.filter(i=>get(i.id).status==='pending').length;out+=`<section class="task" data-unit="${esc(unit)}"><div class="taskhead"><h2>${esc(items[0].title)}</h2><span class="badge">${esc(roundLabel(items[0].group))} · ${items.length} 张候选 · 待评审 ${pending}</span></div><div class="grid">`;for(const i of visible){const d=get(i.id);out+=`<article class="card ${d.status}" data-id="${esc(i.id)}"><a class="picture" href="${url(i.file)}" data-zoom="${esc(i.id)}" aria-label="放大 ${esc(i.title)} ${esc(i.model)}"><img loading="lazy" src="${url(i.file)}" alt="${esc(i.title+' '+i.model+' '+i.variant)}"></a><p class="review-state ${d.status}" role="status"><span class="status-dot" aria-hidden="true"></span>${({pending:'待评审',pass:'已勾选',rework:'待重做',not_selected:'未入选',rejected:'不通过'})[d.status]}</p><p class="caption"><b>${esc(i.model)}</b> · ${esc(i.variant)}<br><span class="sub">${esc(roundLabel(i.version))} · ${d.status==='not_selected'?'未入选 · ':''}点击图片放大</span></p><div class="choices" role="group" aria-label="${esc(i.title+' '+i.model)} 评审"><button class="passbtn ${d.status==='pass'?'active':''}" data-status="pass" aria-pressed="${d.status==='pass'}">✓ ${d.status==='pass'?'已勾选':'勾选'}</button><button class="reworkbtn ${d.status==='rework'?'active':''}" data-status="rework" aria-pressed="${d.status==='rework'}">↻ 重做</button><button class="${d.status==='rejected'?'active':''}" data-status="rejected" aria-pressed="${d.status==='rejected'}">✕ 不通过</button></div><button class="note-toggle" type="button">备注 / 修改要求</button><label class="notelabel" ${d.status==='rework'||d.note?'':'hidden'}>修改意见或备注<textarea maxlength="5000" placeholder="例如：丝带太宽，收细一些；其他保持不变。">${esc(d.note)}</textarea></label></article>`;}out+='</div></section>';}$('#list').innerHTML=out||'<p class="empty">当前筛选下没有图片。可切换“全部图片”或调整筛选。</p>';stats();}
$('#list').addEventListener('click',e=>{const zoom=e.target.closest('[data-zoom]');if(zoom){e.preventDefault();const i=byId.get(zoom.dataset.zoom);$('#zoomimg').src=url(i.file);$('#zoomcap').textContent=i.title+' · '+i.model+' · '+i.variant;$('#zoom').showModal();return;}const card=e.target.closest('.card');if(!card)return;const id=card.dataset.id;if(e.target.closest('.note-toggle')){card.querySelector('.notelabel').hidden=false;card.querySelector('textarea').focus();return;}const b=e.target.closest('[data-status]');if(!b)return;const next={...get(id),status:b.dataset.status==='pass'&&get(id).status==='pass'?'pending':b.dataset.status,updated_at:new Date().toISOString()};delete next.decision_origin;delete next.finalized_task;delete next.finalized_group;decisions[id]=next;normalizeChoices();persist();render();tell('已记录；可以继续评审。');});
$('#list').addEventListener('input',e=>{if(!e.target.matches('textarea'))return;const id=e.target.closest('.card').dataset.id;decisions[id]={...get(id),note:e.target.value,updated_at:new Date().toISOString()};persist();});
$('#close').onclick=()=>$('#zoom').close();$('#zoom').onclick=e=>{if(e.target===$('#zoom'))$('#zoom').close();};
// Freeze the filtered list while reviewing, including automatic sibling decisions.
function refreshView(nextMode){
  mode=nextMode;
  const f=$('#filter').value;
  filteredIds=f?new Set(DATA.items.filter(i=>get(i.id).status===f).map(i=>i.id)):null;
  $('#refreshFilter').hidden=!f;
  $('#trial').classList.toggle('active',mode==='trial');
  $('#all').classList.toggle('active',mode==='all');
  render();
}
$('#trial').onclick=()=>{$('#category').value='';refreshView('trial');};
$('#all').onclick=()=>{$('#category').value=$('#filter').value='';refreshView('all');};
$('#category').onchange=()=>refreshView('all');
$('#filter').onchange=$('#refreshFilter').onclick=()=>refreshView(mode);

function result(){const rows=DATA.items.filter(i=>get(i.id).status!=='pending'||get(i.id).note.trim()).map(i=>({...i,...get(i.id)})),notSelected=rows.filter(i=>i.status==='not_selected').length;return{schema:'visual-human-review/v1',project:DATA.project,project_root:DATA.root,snapshot_id:DATA.snapshot,exported_at:new Date().toISOString(),scope:'human_review_only',instructions:'仅处理明确的评审结论。pending为未评审；组内一个或多个pass直接采用；not_selected为自动未入选，rejected为明确不通过，两者均不触发重做。只有rework触发修改流程。不得自动付费生成。',summary:{total:DATA.items.length,pass:rows.filter(i=>i.status==='pass').length,rework:rows.filter(i=>i.status==='rework').length,not_selected:notSelected,rejected:rows.filter(i=>i.status==='rejected').length,pending:DATA.items.filter(i=>get(i.id).status==='pending').length},decisions:rows};}
$('#export').onclick=()=>{const data=result();if(!data.decisions.length){tell('还没有评审结果。先选通过或需修改，再导出。');return;}const missing=data.decisions.find(i=>i.status==='rework'&&!i.note.trim());if(missing){tell('请补充“'+missing.title+' · '+missing.model+'”的修改意见，避免反复确认。');const card=[...document.querySelectorAll('.card')].find(c=>c.dataset.id===missing.id);if(card){card.querySelector('.notelabel').hidden=false;card.querySelector('textarea').focus();}return;}const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download='人工评审结果.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);tell('已触发结果下载。下载后把 JSON 文件交给 Codex，或告诉它“已导出”以定位文件；草稿继续保留。');};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>2000000)throw Error('文件过大');const data=JSON.parse(await f.text());if(data.schema!=='visual-human-review/v1'||data.snapshot_id!==DATA.snapshot||!Array.isArray(data.decisions))throw Error('这份结果对应其他图片版本，不能套用到当前图片');const patch={},seen=new Set();for(const r of data.decisions){const i=byId.get(r.id);if(!i||seen.has(r.id)||r.sha256!==i.sha256||r.file!==i.file||!validDecision(r))throw Error('图片或评审字段不匹配');seen.add(r.id);patch[r.id]={status:r.status,note:r.note,updated_at:r.updated_at||new Date().toISOString(),decision_origin:r.decision_origin};}if(Object.keys(decisions).length&&!confirm('导入结果将更新对应图片的本地草稿，是否继续？'))return;decisions={...decisions,...patch};normalizeChoices();persist();render();tell('已导入 '+data.decisions.length+' 条记录。');}catch(err){tell('未导入：'+err.message);}finally{e.target.value='';}};
persist();render();
</script></body></html>'''.replace('__DATA__',payload)
import secrets
page=root/'01-人工评审.html'
old_page=page.read_text(encoding='utf-8-sig') if page.exists() else ''
saved_config=re.search(r'<script id="sync-config" type="application/json">(.*?)</script>',old_page,re.S)
if saved_config: sync_config=json.loads(saved_config.group(1))
else:
    with socket.socket() as probe:
        probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
    sync_config={'port':port,'key':secrets.token_hex(24)}
sync_js=(Path(__file__).parent/'评审自动保存.js').read_text(encoding='utf-8')
if manifest.get('amazon_listing') is True:
    offer=r"""<details id="amazonOffer" style="margin:12px 0;padding:14px 18px;border:1px solid #b6d6cd;border-radius:12px;background:#eff9f6;color:#163e37">
<summary style="cursor:pointer;font-weight:650">要按 Amazon 真实商品页的布局预览这套图吗？　<span style="font-size:13px">会额外消耗 Token</span></summary>
<p>先选好图片，再复制指令发给 Codex。已有商品链接或页面截图可以一起发。只复制不会生成预览。</p>
<button type="button" id="amazonSkip">只看画廊</button> <button type="button" id="amazonCopy">复制预览指令</button>
<textarea id="amazonRequest" readonly hidden aria-label="预览指令"></textarea><span role="status" id="amazonTip"></span></details>
<script>
document.addEventListener('DOMContentLoaded',()=>{
 const offer=document.getElementById('amazonOffer'), request=document.getElementById('amazonRequest'),tip=document.getElementById('amazonTip');
 const key=storageKey+':amazon-offer';
 try{offer.open=!localStorage.getItem(key);localStorage.setItem(key,'seen')}catch{}
 document.getElementById('amazonSkip').onclick=()=>{offer.open=false;request.hidden=true;tip.textContent=''};
 document.getElementById('amazonCopy').onclick=async()=>{
   const round=document.getElementById('category').value;
   request.value='请为「'+DATA.project+'」'+(round?'的「'+round+'」':'')+'按 Amazon 真实商品页布局制作本地排版预览。我同意为本次预览额外消耗 Token。请使用已勾选的图片，缺少商品页链接或截图时先问我。';
   request.hidden=false;request.select();
   try{await navigator.clipboard.writeText(request.value);tip.textContent='已复制，请粘贴到 Codex 发送。'}catch{tip.textContent='请手动复制上方指令并发给 Codex。'}
 };
});
</script>"""
    html=html.replace('<div id="list"></div>',offer+'<div id="list"></div>',1)
html=html.replace('这里只收集评审，不会自动重跑或替换图片。','勾选和备注自动保存到本机；完成后直接在对话里说“评审完毕”。')
html=html.replace('<button class="primary push" id="export">导出评审结果</button>', '<button class="primary push" id="retrySync">重新连接保存</button><button id="export">导出备份（可选）</button>')
html=html.replace('</body></html>', '<script id="sync-config" type="application/json">'+json.dumps(sync_config)+'</script><script>'+sync_js+'</script></body></html>')
board=r'''<style>
.compare-scroll{overflow-x:auto;margin-bottom:5px}
.matrix{display:grid;grid-template-columns:98px repeat(var(--n),minmax(84px,1fr));max-width:calc(102px + var(--n) * var(--cap));gap:4px;align-items:center;text-align:center;font:600 12px/20px Arial,sans-serif;color:#466455}
.matrix>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#board .matrix .pick{position:sticky;left:0;z-index:1;background:#f3f4ef;border:0;text-align:left;max-width:none;font-size:13px;font-weight:bold;overflow-wrap:anywhere;padding:6px 1px;color:#18543c}
.matrix .pick:hover{text-decoration:underline}
.compare-cell{display:grid;gap:3px;min-width:0}
.compare-cell span{color:#687b70;font-weight:400}
.matrix .shot img{max-height:clamp(100px,calc(21vh - 56px),255px)}
.matrix.wide .shot img{max-height:clamp(65px,calc(13vh - 36px),185px)}
.matrix em{position:absolute;bottom:2px;left:2px;background:#12553d;color:white;padding:2px 4px;font:12px sans-serif}
#models{margin-left:auto}#models+#density{margin-left:0}
@media(max-width:680px){.matrix{grid-template-columns:70px repeat(var(--n),minmax(80px,1fr))}#board .matrix .pick{font-size:11px}}

#board{padding:0 0 24px}
#views{display:flex;gap:3px;background:#e2e9e3;border-radius:9px;padding:3px}
#views button{font-size:14px;padding:5px 12px;border:none;background:transparent;white-space:nowrap}
#views .active{background:#23593f;color:white}
.overview main{max-width:none;padding:0 14px}
.overview header,.overview #list,.overview .row>button:not(#refreshFilter),.overview .stats,.overview #notice:empty,.overview #storage:not(.warn){display:none}
.overview .bar{padding:7px 0}
.overview .row{gap:7px}
.overview select,.overview button{font-size:13px;padding:6px 9px;max-width:23vw}
.overview #views button{max-width:none}
.overview #amazonOffer{font-size:13px;margin:6px 0!important;padding:5px 10px!important}
#density{margin-left:auto}
#board .strip{display:grid;gap:6px;margin-bottom:8px}
#board .shot{padding:0;min-width:0;border:none;background:transparent;text-align:left;position:relative;max-width:none}
.shot img{display:block;width:100%;aspect-ratio:1;object-fit:contain;background:white;border-radius:4px}
.wide .shot img{aspect-ratio:2.33}
.shot small{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:12px;line-height:20px;color:#52665b}
.shot:hover img{outline:2px solid #23593f}
#board h2{font-size:14px;margin:8px 0 5px}
#board h2 span{font-weight:400;color:#52665b;margin-left:10px}
#board .pass small{color:#176b43}#board .rework small,#board .rejected small{color:#ad4529}
#inspect{background:#23593f;color:white;margin-left:8px}
@media(max-width:680px){.overview main{padding:0 6px}.overview select{max-width:31vw}.overview #views button{padding:5px 7px}#board .strip{gap:4px}}
</style>
<script>
document.addEventListener('DOMContentLoaded',()=>{
 const row=$('.row');
 row.insertAdjacentHTML('afterbegin','<div id="views"><button id="overview">整套总览</button><button id="detail">逐张评审</button></div>');
 row.insertAdjacentHTML('beforeend','<select id="density" aria-label="每行图片数量"><option value="0">自动排布</option>'+[2,3,4,5,6,7,8].map(n=>'<option value="'+n+'">每行 '+n+' 张</option>').join('')+'</select>');
 $('#list').insertAdjacentHTML('beforebegin','<div id="board" hidden></div>');
 $('#close').insertAdjacentHTML('afterend','<button id="inspect" hidden>评审这张</button>');
 const board=$('#board'),density=$('#density'),key='gallery:density';
 let current;
 try{density.value=localStorage.getItem(key)||'0'}catch{}
 function fit(){
   const width=board.clientWidth;
   if(!width)return;
   const auto=width<570?3:Math.min(8,Math.max(4,Math.round(width/245)));
   for(const strip of board.querySelectorAll('.strip')){
     const wide=strip.classList.contains('wide');
     const n=strip.children.length;
     let cols=Number(density.value)||auto;
     if(wide)cols=Math.max(1,Math.ceil(cols/2));
     if(!Number(density.value)&&width>=800&&n===7)cols=7;
     if(!Number(density.value)&&width>=800&&wide&&n===5)cols=3;
     strip.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';
   }
 }
 const modelNames=[...new Set(DATA.items.map(i=>i.model))];
 const picker=document.createElement('select');
 picker.id='models';picker.setAttribute('aria-label','选择模型或对照模式');
 picker.add(new Option('多模型对照','compare'));
 picker.add(new Option('分套浏览','sets'));
 modelNames.forEach((m,index)=>picker.add(new Option(m,String(index))));
 density.before(picker);
 picker.onchange=draw;
 const isWide=i=>i.layout==='wide'||/^(?:C\d+|A\+|Aplus)/i.test(i.variant)||/(?:^|\/)C\d+\./i.test(i.file);
 // Preserve the review unit. A missing candidate must not shift any subsequent column.
 const batches=new Map();
 for(const i of DATA.items){
   const key=JSON.stringify([i.set_name||'',i.group]);
   if(!batches.has(key))batches.set(key,{title:[i.set_name,roundLabel(i.group)].filter(Boolean).join(' · '),models:new Set(),slots:new Map()});
   const batch=batches.get(key);
   batch.models.add(i.model);
   if(!batch.slots.has(i.task))batch.slots.set(i.task,[]);
   batch.slots.get(i.task).push(i);
 }
 const comparable=[...batches.values()].some(b=>[...b.slots.values()].some(items=>new Set(items.map(i=>i.model)).size>1));
 if(!comparable){picker.value='sets';picker.options[0].disabled=true}
 function comparison(){
   const visible=new Set([...$('#list').querySelectorAll('.card')].map(c=>c.dataset.id));
   const html=[];
   const marks={pending:'',pass:'✓',rework:'重做',rejected:'不通过',not_selected:'未入选'};
   for(const batch of [...batches.values()].sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))){
     const slots=[...batch.slots.values()].filter(items=>items.some(i=>visible.has(i.id)));
     if(!slots.length)continue;
     const models=[...batch.models];
     html.push('<h2>'+esc(batch.title)+'<span>'+models.length+' 个模型</span></h2>');
     for(const wide of [false,true]){
       const rows=slots.filter(items=>isWide(items[0])===wide);
       const limit=wide?5:7;
       for(let start=0;start<rows.length;start+=limit){
         const cols=rows.slice(start,start+limit);
         const names=cols.map(items=>items.every(i=>i.variant===items[0].variant)&&items[0].variant?items[0].variant:items[0].task);
         html.push('<div class="compare-scroll"><div class="matrix '+(wide?'wide':'')+'" style="--n:'+cols.length+';--cap:'+ (wide?405:235)+'px"><b>'+(wide?'横幅 / A+':'图位')+'</b>');
         cols.forEach((items,k)=>{
           const name=names.indexOf(names[k])===names.lastIndexOf(names[k])?names[k]:items[0].task;
           html.push('<span title="'+esc(items[0].title)+'">'+esc(name)+'</span>');
         });
         for(const m of models){
           html.push('<button class="pick" data-model="'+modelNames.indexOf(m)+'" title="单独查看 '+esc(m)+'">'+esc(m)+'</button>');
           for(const items of cols){
             const all=items.filter(i=>i.model===m), shown=all.filter(i=>visible.has(i.id));
             html.push('<div class="compare-cell">');
             if(!shown.length)html.push('<span>'+(all.length?'已筛除':'缺图')+'</span>');
             for(const i of shown){
               const state=marks[get(i.id).status];
               html.push('<button class="shot" data-shot="'+esc(i.id)+'" title="'+esc([m,i.title,i.variant,i.version].join(' · '))+'"><img loading="lazy" src="'+url(i.file)+'" alt="'+esc(m+' '+i.title)+'">'+(state?'<em>'+state+'</em>':'')+'</button>');
             }
             html.push('</div>');
           }
         }
         html.push('</div></div>');
       }
     }
   }
   board.innerHTML=html.join('')||'<p class="empty">当前筛选下没有图片，请调整轮次或状态。</p>';
   board.querySelectorAll('.pick').forEach(b=>b.onclick=()=>{picker.value=b.dataset.model;draw()});
 }

 function draw(){
   if(board.hidden)return;
   density.hidden=picker.value==='compare';
   if(density.hidden){comparison();return}
   const sets=new Map();
   for(const card of $('#list').querySelectorAll('.card')){
     const i=byId.get(card.dataset.id);
     if(picker.value!=='sets'&&i.model!==modelNames[Number(picker.value)])continue;
     const label=[i.set_name,roundLabel(i.group),i.model].filter(Boolean).join(' · ');
     if(!sets.has(label))sets.set(label,[[],[]]);
     const wide=i.layout==='wide'||/^(?:C\d+|A\+|Aplus)/i.test(i.variant)||/(?:^|\/)C\d+\./i.test(i.file);
     sets.get(label)[+wide].push(i);
   }
   let html='';
   for(const [label,rows] of [...sets].sort(([a],[b])=>a.localeCompare(b,'zh-CN',{numeric:true}))){
     html+='<h2>'+esc(label)+'<span>'+ (rows[0].length+rows[1].length)+' 张</span></h2>';
     rows.forEach((items,w)=>{
       if(!items.length)return;
       html+='<div class="strip '+(w?'wide':'')+'">';
       for(const i of items){
         const d=get(i.id),state={pending:'',pass:' · ✓ 已勾选',rework:' · 待重做',rejected:' · 不通过',not_selected:' · 未入选'}[d.status];
         html+='<button class="shot '+d.status+'" data-shot="'+esc(i.id)+'" title="'+esc(i.title+' · '+i.variant)+'"><img loading="lazy" src="'+url(i.file)+'" alt="'+esc(i.title)+'"><small>'+esc(i.variant+state)+'</small></button>';
       }
       html+='</div>';
     });
   }
   board.innerHTML=html||'<p class="empty">当前筛选下没有图片，请调整轮次或状态。</p>';
   fit();
 }
 function view(on){
   document.body.classList.toggle('overview',on);
   picker.hidden=!on||modelNames.length<2;
   board.hidden=density.hidden=!on;
   for(const b of [$('#overview'),$('#detail')]){
     const active=(b.id==='overview')===on;
     b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
   }
   if(on)draw();else board.replaceChildren();
 }
 $('#overview').onclick=()=>{if(mode==='trial'){mode='all';$('#trial').classList.remove('active');$('#all').classList.add('active');render()}view(true);window.scrollTo(0,0)};
 $('#detail').onclick=()=>{view(false);window.scrollTo(0,0)};
 density.onchange=()=>{try{localStorage.setItem(key,density.value)}catch{}fit()};
 window.addEventListener('resize',fit);
 board.onclick=e=>{
   const shot=e.target.closest('[data-shot]');if(!shot)return;
   current=shot.dataset.shot;
   $('#inspect').hidden=false;
   $('#list').querySelector('[data-id="'+CSS.escape(current)+'"] .picture').click();
 };
 $('#zoom').addEventListener('close',()=>{$('#inspect').hidden=true});
 $('#inspect').onclick=()=>{
   $('#zoom').close();view(false);
   const card=$('#list').querySelector('[data-id="'+CSS.escape(current)+'"]');
   if(card){card.scrollIntoView({block:'center'});card.querySelector('.picture').focus({preventScroll:true})}
 };
 const oldRender=render;
 render=function(){oldRender();draw()};
 view(comparable||DATA.items.length>=4);
});
</script>

'''
board+=r'''<style id="compact-review">
body:not(.overview) main{max-width:none;padding:0 10px 36px}
body:not(.overview) header{display:none}
body:not(.overview) .bar{padding:5px 0;display:flex;flex-wrap:wrap;align-items:center;gap:2px 12px}
body:not(.overview) .row{width:100%;gap:5px}
body:not(.overview) .row>button,body:not(.overview) select{padding:5px 7px;font-size:12px;max-width:18vw}
body:not(.overview) #views button{padding:4px 8px;font-size:13px}
body:not(.overview) #amazonOffer{margin:4px 0!important;padding:4px 8px!important;font-size:12px}
body:not(.overview) :is(.stats,#storage,#notice){font-size:12px;line-height:18px;min-height:0;margin:0}
#notice:empty,.overview #reviewScale{display:none}
#list{display:grid;grid-template-columns:repeat(var(--units,1),minmax(0,1fr));gap:8px;align-items:start;margin-top:5px}
#list .task{margin:0;padding:4px;background:#e7ede8;border-radius:8px;min-width:0}
#list .taskhead{flex-wrap:nowrap;gap:6px;margin:0 2px 3px}
#list h2{font-size:13px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#list .badge{flex:none;background:none;padding:0;color:#51645a;font-size:11px;margin-left:auto}
#list .grid{gap:4px;grid-template-columns:repeat(var(--cols,1),minmax(0,1fr))}
#list .card{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto auto;align-content:start;gap:2px 3px;padding:3px;border-radius:5px;background:white;border-width:1px;opacity:1}
#list .picture{grid-column:1/-1;grid-row:1;height:auto;aspect-ratio:1;border-radius:2px;background:#fff}
#list .banner .picture{aspect-ratio:2.25}
#list .caption{grid-row:2;grid-column:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;line-height:20px;margin:0}
#list .caption :is(br,.sub){display:none}
#list .review-state{grid-row:2;grid-column:2;font-size:11px;gap:3px;margin:0}
#list .status-dot{width:6px;height:6px}
#list .choices{grid-row:3;grid-column:1/-1;gap:2px;flex-wrap:nowrap}
#list .choices button{font-size:11px;padding:3px 1px;border-radius:4px;line-height:17px;min-width:0;letter-spacing:-.3px}
#list .choices .note-toggle{flex:0 0 21px;border:1px solid #c8d2c9;font-size:14px}
#list .notelabel,#list .ai-review{grid-column:1/-1;margin:1px 0;font-size:12px;padding:2px;overflow-wrap:anywhere}
#list .ai-review:has(summary:only-child){display:none}
#list .empty{grid-column:1/-1}
#list .card{scroll-margin-top:100px}
#list .choices [data-status=rejected]{flex:1.18}
#list .choices [data-status=rejected].active{background:#9c342b;border-color:#9c342b}
#list .choices .note-toggle{font-size:12px}
@media(max-width:720px){body:not(.overview) main{padding:0 4px 30px}#list .grid{overflow-x:auto;grid-template-columns:repeat(var(--cols),minmax(154px,1fr))}body:not(.overview) .row>button,body:not(.overview) select{max-width:38vw}}
</style>
<script>
document.addEventListener('DOMContentLoaded',()=>{
 const scale=document.createElement('select');
 scale.id='reviewScale';scale.setAttribute('aria-label','评审图片大小');
 scale.add(new Option('紧凑评审','compact'));scale.add(new Option('大图评审','large'));
 $('#filter').after(scale);
 const list=$('#list');
 list.addEventListener('click',e=>{
   const b=e.target.closest('.note-toggle,[data-status="rework"]');
   if(!b)return;
   const id=b.closest('.card').dataset.id;
   const card=list.querySelector('[data-id="'+CSS.escape(id)+'"]');
   const label=card.querySelector('.notelabel');
   if(b.matches('.note-toggle')&&b.dataset.expanded==='yes'){
     label.hidden=true;b.dataset.expanded='no';return;
   }
   label.hidden=false;card.querySelector('.note-toggle').dataset.expanded='yes';
   card.querySelector('textarea').focus({preventScroll:true});
 });
 function layout(){
   if(!list.clientWidth)return;
   const min=scale.value==='large'?280:151;
   const capacity=Math.max(1,Math.floor((list.clientWidth+8)/(min+5)));
   const sections=[...list.querySelectorAll('.task')];
   let largest=1;
   for(const section of sections){
     const grid=section.querySelector('.grid');
     const cards=[...grid.children];
     const first=byId.get(cards[0].dataset.id);
     const batch=groups.get(first.task+'\u0000'+first.group);
     const models=[...new Set(batch.map(i=>i.model))];
     let cols=Math.min(capacity,batch.length);
     if(models.length>1&&models.length<=capacity)cols=Math.max(models.length,Math.floor(cols/models.length)*models.length);
     if(models.length===3&&capacity<3)cols=3;
     largest=Math.max(largest,cols);
     grid.style.setProperty('--cols',cols);
     section.querySelector('h2').title=first.title;
     for(const card of cards){
       const i=byId.get(card.dataset.id);
       card.classList.toggle('banner',i.layout==='wide'||/^(C\d+|A\+|Aplus)/i.test(i.variant));
       if(section.querySelector('h2').textContent.includes(i.variant)&&i.variant){
         const caption=card.querySelector('.caption');
         if(caption.firstElementChild?.nextSibling?.nodeType===3)caption.firstElementChild.nextSibling.textContent='';
       }
       card.querySelector('.caption').title=[i.model,i.variant,i.version].join(' · ');
       const note=card.querySelector('.note-toggle');
       if(!note.dataset.compact){
         card.querySelector('.notelabel').hidden=true;
         for(const button of card.querySelectorAll('[data-status]')){
           button.textContent={pass:'勾选',rework:'重做',rejected:'不通过'}[button.dataset.status];
         }
         note.dataset.compact='1';note.textContent=get(i.id).note?'✎•':'✎';note.title='备注 / 修改要求';note.setAttribute('aria-label',note.title);
         card.querySelector('.choices').append(note);
       }
     }
   }
   list.style.setProperty('--units',Math.max(1,Math.min(sections.length,Math.floor(capacity/largest))));
 }
 const before=render;
 render=function(){before();layout()};
 new ResizeObserver(layout).observe(list);
 scale.onchange=layout;
 $('#detail').addEventListener('click',()=>{
   const offer=$('#amazonOffer');if(offer)offer.open=false;
   layout();
 });
 $('#inspect').addEventListener('click',()=>{
   layout();document.activeElement.closest('.card')?.scrollIntoView({block:'center'});
 });
 layout();
});
</script>
'''
board+=r'''<style>
#handoff{display:flex;align-items:center;gap:5px;margin-left:auto}
#handoff button,#handoff summary{font-size:13px;line-height:20px;padding:5px 9px;white-space:nowrap;max-width:none;cursor:pointer}
#handoff details{position:relative}
#handoff details div{position:absolute;right:0;top:100%;background:white;box-shadow:0 3px 16px #16291a30;padding:6px;display:grid;gap:5px;border-radius:8px}
#handoff details button{margin:0}
#guide{width:min(510px,94vw);padding:24px;color:#19382b}
#guide h2{font-size:20px}
#guide p{font-size:14px;margin:12px 0}
#guide .step{padding:12px;background:#e6f0e9;border-radius:8px}
#guide button{max-width:none;font-size:14px;padding:7px 14px}
#guide footer{display:flex;flex-wrap:wrap;gap:8px}
#copied{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:6;border-radius:10px;background:#173b2d;color:#fff;padding:10px 18px;font-size:14px;pointer-events:none}
@media(max-width:740px){#handoff{margin-left:0}#handoff button,#handoff summary{font-size:12px;padding:4px 6px}}
</style>
<script>
document.addEventListener('DOMContentLoaded',()=>{
 const tools=document.createElement('div');
 tools.id='handoff';
 tools.innerHTML='<button id="copyResults" title="复制全项目文字明细，包含筛选外的评审记录">复制评审结果</button><button class="primary" id="nextReview">下一步 →</button><details><summary>更多</summary><div></div></details>';
 $('.row').append(tools);
 for(const id of ['retrySync','export','import']){
   const btn=document.getElementById(id);
   tools.querySelector('details div').append(btn);
   btn.addEventListener('click',()=>tools.querySelector('details').open=false);
 }
 document.body.insertAdjacentHTML('beforeend',`<div id="copied" role="status" hidden></div>
 <dialog id="guide" aria-labelledby="guideTitle"><h2 id="guideTitle">评审后怎么做？</h2>
 <p id="counts"></p><p id="hint" class="step"></p>
 <p id="how">复制下方指令，回到生成这套图的 Codex 对话，粘贴并发送。无需再上传图片或粘贴明细。</p>
 <footer><button class="primary" id="shortCopy">复制给 Codex 的指令</button><button id="findNext">继续评审</button><button id="dismiss">关闭</button></footer>
 <textarea id="manual" aria-label="手动复制内容" readonly hidden></textarea>
 <p id="feedback" role="status"></p><p class="sub">复制只在本机进行。发给 Codex 后才会消耗 Token，不会自动付费生图。</p></dialog>`);
 const dlg=$('#guide'),status={pass:'已勾选',rework:'重做',rejected:'不通过',not_selected:'未入选',pending:'待评审'};
 let timer,target;
 function toast(text){
   clearTimeout(timer);$('#copied').textContent=text;$('#copied').hidden=false;
   timer=setTimeout(()=>$('#copied').hidden=true,3500);
 }
 function snapshot(){
   const rows=DATA.items.map(i=>({...i,...get(i.id)}));
   const missing=rows.filter(i=>i.status==='rework'&&!i.note.trim());
   const pending=rows.filter(i=>i.status==='pending');
   const counts=Object.keys(status).map(s=>status[s]+' '+rows.filter(i=>i.status===s).length).join(' · ');
   const saved=syncReady&&!syncBusy&&!syncDirty&&!connectBusy;
   return {rows,missing,pending,counts,saved};
 }
 function guide(){
   const {rows,missing,pending,counts,saved}=snapshot();
   target=missing[0]||pending[0];
   $('#counts').textContent=DATA.project+' ｜ 全项目 '+rows.length+' 张（含筛选外）'+ ' · '+counts;
   $('#hint').textContent=[
     !saved?(syncBusy||connectBusy||syncReady?'正在保存，请稍候。':'本机保存尚未确认。请先重新连接，或复制明细备份。'):'',
     missing.length?'有 '+missing.length+' 张重做图缺少修改意见，请先写清要改哪里。':'',
     pending.length?'还有 '+pending.length+' 张待评审。'+(missing.length||!saved?'':pending.length===rows.length?'点击「继续评审」，勾选想采用的图片，需要修改的点「重做」。':'可以继续评，也可以只交接已评部分。'):'',
     saved&&!target?'评审结果已保存。下一步请让 Codex 核对已选图片和修改意见。':''
   ].filter(Boolean).join(' ');
   const ready=saved&&!missing.length&&pending.length<rows.length;
   $('#shortCopy').hidden=$('#how').hidden=!ready;
   $('#shortCopy').textContent=pending.length?'复制已评部分的交接指令':'复制给 Codex 的指令';
   $('#findNext').hidden=!target;
   $('#findNext').textContent=missing.length?'去补修改意见':'继续评审';
   $('#dismiss').textContent=!syncReady&&!connectBusy?'重新连接保存':'关闭';
   return ready;
 }
 async function copy(text,success){
   try{
     await navigator.clipboard.writeText(text);
     if(dlg.open)$('#feedback').textContent=success;else toast(success);
   }catch{
     if(!dlg.open){guide();dlg.showModal()}
     const box=$('#manual');box.hidden=false;box.value=text;box.focus();box.select();
     $('#feedback').textContent='浏览器未允许自动复制。文字已选中，请按 Ctrl+C 或 ⌘C。';
   }
 }
 $('#copyResults').onclick=()=>{
   const {rows,counts,saved}=snapshot();
   const lines=rows.filter(i=>i.status!=='pending'||i.note.trim()).map(i=>[i.set_name,roundLabel(i.group),i.title,i.variant,i.model,i.version,status[i.status],i.note.trim()].filter(Boolean).join(' · '));
   copy([DATA.project+' ｜ 全项目评审结果（含筛选外）'+(saved?'':' · 未确认保存的草稿'),counts,...lines].join('\n'),'已复制全项目评审明细。交给 Codex 请点「下一步」。');
 };
 $('#nextReview').onclick=()=>{
   $('#feedback').textContent='';$('#manual').hidden=true;guide();dlg.showModal();
 };
 new MutationObserver(()=>{if(dlg.open)queueMicrotask(guide)}).observe($('#storage'),{childList:true});
 $('#dismiss').onclick=()=>{dlg.close();if(!syncReady&&!connectBusy)$('#retrySync').click()};
 $('#findNext').onclick=()=>{
   if(!target)return;
   dlg.close();$('#detail').click();$('#all').click();
   const card=$('#list').querySelector('[data-id="'+CSS.escape(target.id)+'"]');
   if(!card)return;
   card.scrollIntoView({block:'center',inline:'nearest'});
   if(target.status==='rework')card.querySelector('.note-toggle').click();
   else card.querySelector('.picture').focus({preventScroll:true});
 };
 $('#shortCopy').onclick=()=>{
   if(!guide())return;
   const {pending}=snapshot();
   const text='「'+DATA.project+'」'+(pending.length?'已完成部分评审，跳过待评项。':'评审完毕。')+'请读取本机当前任务未处理的评审结果，核对勾选和重做意见，告诉我下一步。先不要付费生成。';
   copy(text,'已复制。请回到原 Codex 对话，粘贴并发送。');
 };
});
</script>

'''
html=html.replace('</body></html>',board+'</body></html>')
# Refuse to replace a live service's asset snapshot.
old_data=re.search(r'<script id="data" type="application/json">(.*?)</script>',old_page,re.S)
if old_data and json.loads(old_data.group(1))['snapshot']!=snapshot:
    import socket
    with socket.socket() as probe:
        probe.settimeout(.3)
        if probe.connect_ex(('127.0.0.1',sync_config['port']))==0:
            raise RuntimeError('Stop this project review server before changing the asset snapshot.')
    from review_workflow import migrate_review
    migrate_review(root,items,snapshot)
page.write_text(html,encoding='utf-8')
portal=root/'00-项目入口.html';s=portal.read_text(encoding='utf-8-sig') if portal.exists() else '<!doctype html><meta charset="utf-8"><nav></nav>'
if '01-人工评审.html' not in s:s=s.replace('<nav>','<nav><a href="01-人工评审.html">✓ 开始人工评审</a>',1)
portal.write_text(s,encoding='utf-8')
print('Built review page:',len(items),'images; assets and saved decisions unchanged.')
