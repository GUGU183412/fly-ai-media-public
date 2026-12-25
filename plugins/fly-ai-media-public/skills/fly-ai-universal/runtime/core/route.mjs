import { readFile, mkdir, writeFile, stat } from 'node:fs/promises'
import { join, extname, basename } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { FlyError } from './errors.mjs'
import { successResult, failureResult } from './results.mjs'
import { createTaskStore } from './task-store.mjs'
import { getMediaCapabilities, validateMediaInput } from '../api/media-capabilities.mjs'

const fail = (code, message) => { throw new FlyError(code, message) }
const json = async file => JSON.parse(await readFile(file, 'utf8'))
const digest = str => createHash('sha256').update(str).digest('hex')
const offline = () => { throw new FlyError('APP_UNAVAILABLE','Open FLY AI and check its local connection. Do not resubmit existing jobs.',{retryable:true}) }
const unsupported = () => fail('APP_UNSUPPORTED','App does not support this tool, model or option. No job submitted.')
const uncertain = () => fail('SUBMISSION_UNCONFIRMED','Check the original task in FLY AI. Do not retry or switch routes.')
const safe = fn => async (...args) => {
  try { return await fn(...args) } catch(e) {
    return failureResult(e instanceof FlyError ? e : new FlyError('ROUTE_ERROR','Check local configuration and task history before continuing.'))
  }
}

export async function discover(env) {
  const root = join(env.CODEX_HOME || join(homedir(),'.codex'),'fly-ai')
  let origin
  try { origin = (await json(join(root,'gateway.json'))).gatewayBaseUrl }
  catch(e) { if(e.code==='ENOENT') return null; offline() }
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || new URL(origin).origin!==origin) offline()
  let health
  try {
    const r = await fetch(origin+'/api/health',{redirect:'error',signal:AbortSignal.timeout(1800)})
    if (!r.ok) offline()
    health = await r.json()
  } catch(e) {
    if(e.cause?.code==='ECONNREFUSED') return null
    offline()
  }
  if (health.service!=='fly-ai'||health.ok!==true) offline()
  const headers = {'Content-Type':'application/json'}
  if(health.requiresAuthorization!==false) {
    const s=await json(join(root,'sessions',new URL(origin).port+'.json')).catch(()=>null)
    if(s?.origin!==origin || typeof s.token!=='string'||!s.token.trim()) fail('APP_AUTH','Reconnect the App gateway.')
    headers.Authorization='Bearer '+s.token
  }
  const call=async (path,body,key)=>{
    try {
      const r=await fetch(origin+'/api/tools/'+path,{
        redirect:'error',signal:AbortSignal.timeout(body?180000:8000),
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
        headers:key?{...headers,'Idempotency-Key':key}:headers
      })
      if(!r.ok) throw Error()
      return await r.json()
    } catch { if(body) uncertain(); offline() }
  }
  const {tools}=await call('manifest')
  if(!Array.isArray(tools)||!tools.some(t=>t.name==='fly.task.get')) offline()
  return {call,tools}
}

const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',flac:'audio/flac',aac:'audio/aac',ogg:'audio/ogg'}
async function encodeMedia(ref){
  const {path,mediaType,role}=ref
  let dataUrl=ref.dataUrl
  if(path){
    const type=mime[extname(path).slice(1).toLowerCase()]
    if(!type?.startsWith(mediaType+'/')) fail('REFERENCE_FORMAT','Use a matching local media file.')
    dataUrl='data:'+type+';base64,'+(await readFile(path)).toString('base64')
  }
  if(!dataUrl?.startsWith('data:'+mediaType+'/')) fail('REFERENCE_FORMAT','Invalid reference.')
  return {mediaType,role,dataUrl,name:ref.name|| (path?basename(path):mediaType)}
}

export async function convert(cap,raw,tools,preflight=false){
  const media=preflight?async()=>({}):encodeMedia
  const tool=cap==='fly.image.edit'?'fly.image.generate':cap
  const fields=tools.find(t=>t.name===tool)?.inputSchema?.properties
  if(!fields) unsupported()
  const {profile,references,source,voice,characterImage,motionVideo,...input}=validateMediaInput(cap,raw)
  if(cap==='fly.audio.generate'&&input.model==='Seed Audio 1.5'&&!fields.model) delete input.model
  if(cap==='fly.audio.clone'&&input.model==='Index TTS2'&&!fields.model) delete input.model
  if(tool==='fly.image.generate'&&input.resolution) {
    input.resolution=fields.resolution?.enum?.find(v=>v.split(' ')[0]===input.resolution)??input.resolution
  }
  for(const ref of references??[]){
    const value=await media(ref)
    if(cap==='fly.audio.generate'&&ref.mediaType==='image')input.referenceImage=value
    else (input[{image:'referenceImages',audio:'referenceAudios',video:'referenceVideos'}[ref.mediaType]]??=[]).push(value)
  }
  if(source){input.sourceType='reference';input.referenceImage=await media(source)}
  if(voice)input.referenceAudio=await media(voice)
  if(characterImage)input.characterImage=await media(characterImage)
  if(motionVideo)input.motionVideo=await media(motionVideo)
  for(const [k,v] of Object.entries(input)){
    if(v===undefined)continue
    if(!Object.hasOwn(fields,k)|| (fields[k].enum&&!fields[k].enum.includes(v)))unsupported()
  }
  return {tool,input}
}

async function appResult(task,id){
  if(!task||task.taskId!==id||!['running','queued','pending','succeeded','failed','cancelled'].includes(task.status))offline()
  const assets=[]
  if(task.status==='succeeded'){
    for(const a of task.assets??[]){
      const path=a.exportPath
      if(!path||!(await stat(path).catch(()=>null))?.isFile()) fail('APP_EXPORT','Open the existing result in the App to retrieve its exported file.')
      assets.push({id:a.id,mediaType:a.mediaType,path,exportPath:path})
    }
    if(!assets.length)fail('APP_EXPORT','No local export found. Check the original App task.')
  }
  return successResult({taskId:'app-'+id,status:task.status,assets,output:{route:'app'}})
}

export function routed({env,paths,direct,mode}){
  mode=(mode||env.FLY_AI_ROUTE||'auto').toLowerCase()
  if(!['app','auto','direct'].includes(mode))fail('ROUTE_INVALID','Choose auto, app or direct.')
  const store=createTaskStore(paths)
  const folder=join(paths.root,'routes')
  const gateway=async()=>await discover(env)||offline()
  const lookup=async(method,id)=>{
    if(!id.startsWith('app-'))return (await direct())[method](id)
    if(!/^app-[a-zA-Z0-9_-]+$/.test(id))offline()
    if(method==='cancelTask')fail('APP_CANCEL','Manage this task in FLY AI.')
    try {
      const app=await gateway()
      return await appResult((await app.call('tasks/'+id.slice(4))).task,id.slice(4))
    } catch(e) {
      if (e.code==='APP_EXPORT')throw e
      offline()
    }
  }
  const choose=async()=>{
    const app=mode==='direct'?null:await discover(env)
    if(mode==='app'&&!app)offline()
    return app
  }
  const probe=async()=>{
    const app=await choose()
    if(!app)return {route:'direct'}
    return {route:'app',tools:app.tools.map(t=>t.name),models:Object.fromEntries(app.tools.filter(t=>t.inputSchema?.properties?.model?.enum).map(t=>[t.name,t.inputSchema.properties.model.enum]))}
  }
  return {
    probe,
    batchRoute:async(jobs)=>{
      const app=await choose()
      const routes=[]
      for(const job of jobs){
        if(!app){routes.push('direct');continue}
        try {
          await convert(job.capability,job.input,app.tools,true)
          routes.push('app')
        } catch(e){
          if(mode!=='auto'||e.code!=='APP_UNSUPPORTED')throw e
          routes.push('direct')
        }
      }
      if(routes.includes('direct')){
        const check=await (await direct()).run('fly.system.config-check',{})
        if(!check.output?.generationReady)fail('DIRECT_NOT_READY','This batch needs direct FLY API setup. No jobs submitted.')
      }
      return routes
    },
    listCapabilities:()=>[...getMediaCapabilities(),...['health','config-check'].map(key=>({name:'fly.system.'+key,execution:'immediate',category:'utility'}))],
    getTask:safe(id=>lookup('getTask',id)),
    pollTask:safe(id=>lookup('pollTask',id)),
    cancelTask:safe(id=>lookup('cancelTask',id)),
    run:safe(async(cap,input,opts={})=>{
      if(cap==='fly.image.presets')return successResult({output:validateMediaInput(cap,input)})
      if(cap.startsWith('fly.system.')){
        const info=await probe()
        if(info.route==='direct'){
          const result=await (await direct()).run(cap,input,opts)
          if(result.ok)result.output.route='direct'
          return result
        }
        return successResult({output:{...info,ok:true,generationReady:true,credentialReady:true,mode}})
      }
      const key=opts.idempotencyKey
      if(!key?.trim())fail('KEY_REQUIRED','Provide an idempotency key.')
      const hash=digest(key), file=join(folder,hash+'.json'), fingerprint=digest(JSON.stringify([cap,input]))
      const old=await json(file).catch(e=>{if(e.code!=='ENOENT')uncertain()})
      if(old&&old.fingerprint!==fingerprint)fail('KEY_CONFLICT','Key already bound to different input.')
      if(old?.id)return lookup('getTask',old.id)
      const existing=await store.findByIdempotencyHash(hash)
      if(existing){
        const prior=await store.get(existing)
        if(prior?.status==='created')uncertain()
        return lookup('getTask',existing)
      }
      if(old)uncertain()
      if(opts.batchRoute && mode!=='auto' && opts.batchRoute!==mode)fail('BATCH_ROUTE','Resume the batch with its original route.')
      const app=opts.batchRoute==='direct'?null:opts.batchRoute==='app'?await gateway():await choose()
      let payload
      if(app){
        try { payload=await convert(cap,input,app.tools) }
        catch(e){if(mode!=='auto'||e.code!=='APP_UNSUPPORTED'||opts.batchRoute==='app')throw e}
      }
      const api=payload?null:await direct()
      if(api){
        validateMediaInput(cap,input)
        const check=await api.run('fly.system.config-check',{})
        if(!check.output?.generationReady)fail('DIRECT_NOT_READY','Configure direct FLY API credentials and media directory before submission.')
      }
      await mkdir(folder,{recursive:true})
      const record={route:payload?'app':'direct',fingerprint,key:randomUUID()}
      await writeFile(file,JSON.stringify(record),{flag:'wx',mode:0o600}).catch(()=>uncertain())
      let result
      if(payload){
        const {task}=await app.call('run',payload,record.key)
        if(!task?.taskId||!/^[\w-]+$/.test(task.taskId))uncertain()
        record.id='app-'+task.taskId
        await writeFile(file,JSON.stringify(record))
        return appResult(task,task.taskId)
      }
      result=await api.run(cap,input,opts)
      if(result.taskId)await writeFile(file,JSON.stringify({...record,id:result.taskId}))
      return {...result,route:'direct'}
    })
  }
}
