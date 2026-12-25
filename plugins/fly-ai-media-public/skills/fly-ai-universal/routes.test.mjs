import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,mkdir,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {routed,convert} from './runtime/core/route.mjs'
import {runCli} from './scripts/fly-ai.mjs'
import {createRuntimePaths} from './runtime/storage/paths.mjs'
const root=await mkdtemp(join(tmpdir(),'fly-routes-'))
const env={CODEX_HOME:root,FLY_AI_DATA_DIR:root}
const paths=createRuntimePaths({env})
const dir=join(root,'fly-ai')
await mkdir(join(dir,'sessions'),{recursive:true})
const cap='fly.image.generate',input={model:'Banana 3',prompt:'test'}
let paid=0, remote=0, drop=false, port, origin
const direct=async()=>({run:async name=>{
 if(name.startsWith('fly.system'))return {ok:true,output:{generationReady:true}}
 paid++
 return {ok:true,taskId:'task-a',status:'queued'}
},getTask:async id=>({ok:true,taskId:id,status:'succeeded'})})
const rt=mode=>routed({mode,paths,direct,env})
const submit=(key,mode)=>rt(mode).run(cap,input,{idempotencyKey:key})
const tools=[{name:cap,inputSchema:{properties:{model:{enum:['Banana 3']},count:{},prompt:{}}}},{name:'fly.task.get'}]
const server=createServer(async(req,res)=>{
 const json=v=>res.end(JSON.stringify(v))
 if(req.url==='/api/health'){assert(!req.headers.authorization);return json({ok:true,service:'fly-ai',requiresAuthorization:true})}
 assert.equal(req.headers.authorization,'Bearer TEST')
 if(req.url==='/api/tools/manifest')return json({tools})
 if(req.url==='/api/tools/run'){
  remote++
  assert(req.headers['idempotency-key'])
  if(drop)return req.socket.destroy()
  let data='';for await(const x of req)data+=x
  assert.equal(JSON.parse(data).tool,cap)
  return json({task:{taskId:'a'+remote,status:'running'}})
 }
 const taskId=req.url.split('/').pop()
 json({task:{taskId,status:'succeeded',assets:[{id:'asset',exportPath:join(dir,'gateway.json')}]}})
})
test('no App and forced App',async()=>{
 assert.equal((await submit('one')).route,'direct')
 assert.equal((await submit('two','app')).error.code,'APP_UNAVAILABLE')
 assert.equal(paid,1)
})
test('reject a foreign origin',async()=>{
 await writeFile(join(dir,'gateway.json'),JSON.stringify({gatewayBaseUrl:'https://example.com'}))
 assert.equal((await submit('bad')).error.code,'APP_UNAVAILABLE')
})
test('App authorization, concurrent claim, CLI and recovery',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 port=server.address().port;origin='http://127.0.0.1:'+port
 await writeFile(join(dir,'gateway.json'),JSON.stringify({gatewayBaseUrl:origin}))
 assert.equal((await submit('bad')).error.code,'APP_AUTH')
 await writeFile(join(dir,'sessions',port+'.json'),JSON.stringify({origin,token:'TEST'}))
 assert.equal((await submit('one')).taskId,'task-a')
 const res=await Promise.all([submit('a'),submit('a')])
 assert(res.some(x=>x.taskId==='app-a1'))
 assert.equal(remote,1)
 assert.equal((await submit('a','direct')).status,'succeeded')
 assert.equal((await submit('b','direct')).route,'direct')
 assert.equal((await rt('auto').run(cap,{...input,model:'Banana 2'},{idempotencyKey:'c'})).route,'direct')
 assert.equal((await rt('app').run(cap,{...input,model:'Banana 2'},{idempotencyKey:'d'})).error.code,'APP_UNSUPPORTED')
 assert.equal((await rt().run(cap,{...input,prompt:'different'},{idempotencyKey:'a'})).error.code,'KEY_CONFLICT')
 const single=await runCli(['run',cap,'--input-json',JSON.stringify(input),'--idempotency-key','cli','--wait'],{env,delayImpl:async()=>{}})
 assert.equal(single.result.status,'succeeded')
 const batch=await runCli(['batch','run','--input-json',JSON.stringify({jobs:[1,2,3,4,5].map(n=>({name:String(n),capability:cap,input}))}),'--idempotency-key','batch'],{env})
 assert.equal(batch.result.status,'succeeded')
 assert.equal(remote,7)
 assert.equal(paid,3)
})
test('lost response and stopped App never double-charge',async()=>{
 drop=true
 assert.equal((await submit('lost')).error.code,'SUBMISSION_UNCONFIRMED')
 await new Promise(r=>server.close(r))
 assert.equal((await submit('lost')).error.code,'SUBMISSION_UNCONFIRMED')
 assert.equal((await submit('a')).error.code,'APP_UNAVAILABLE')
 assert.equal(paid,3)
 assert.equal((await submit('fresh')).route,'direct')
 assert.equal(paid,4)
})

test('direct CLI adapter without App uses only mocked transport',async()=>{
 let calls=0
 const dir=await mkdtemp(join(tmpdir(),'fly-direct-'))
 const dependencies={env:{CODEX_HOME:dir,FLY_AI_DATA_DIR:join(dir,'data'),FLY_AI_MEDIA_DIR:join(dir,'media'),FLY_API_KEY:'mock-test'},fetchImpl:async()=>{
   calls++
   return Response.json({taskId:'mock-id',status:'RUNNING'})
 }}
 const args=['run',cap,'--input-json',JSON.stringify({model:'Banana 2',prompt:'draw a red cloth'}),'--idempotency-key','test-direct']
 const x=await runCli(args,dependencies)
 assert.equal(x.result.ok,true,JSON.stringify(x))
 assert.equal(x.result.route,'direct')
 const again=await runCli(args,dependencies)
 assert.equal(again.result.taskId,x.result.taskId)
 assert.equal(calls,1)
})
test('typed references and models',async()=>{
 const ref=mediaType=>({mediaType,dataUrl:'data:'+mediaType+'/png;base64,YQ=='})
 for(const [name,raw,keys] of [
   ['image.edit',{model:'Banana 3',prompt:'test',references:[ref('image')]},['model','prompt','referenceImages']],
   ['music.generate',{model:'Suno V6',description:'test song'},['model','description']],
   ['audio.clone',{voice:ref('audio'),text:'hello'},['referenceAudio','text']],
   ['audio.generate',{prompt:'Hi'},['prompt','seedAudio']],
   ['motion.clone',{characterImage:ref('image'),motionVideo:ref('video')},['model','duration','characterImage','motionVideo']],
   ['video.generate',{model:'Seedance 2.6',prompt:'test'},['model','prompt','duration','resolution','aspectRatio','seedance26','generateAudio']],
   ['image.cutout',{source:ref('image')},['sourceType','referenceImage']]
 ]){
   const tool='fly.'+name.replace('image.edit','image.generate')
   const data=await convert('fly.'+name,raw,[{name:tool,inputSchema:{properties:Object.fromEntries(keys.map(k=>[k,{}]))}}])
   assert.deepEqual(Object.keys(data.input).sort(),keys.sort())
 }
})
