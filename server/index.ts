import {accountLogin,loginEnabled,hasMembership,profileDisplayName,userTheme} from './preferences.ts'
import {defaultTheme,themeBootstrap,themeCss} from './themes.ts'
import {providerOptions} from './ai-provider.ts'

import http, {type IncomingMessage,type ServerResponse} from 'node:http'
import {createHash,timingSafeEqual} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {fail,readJson} from './ingestion.ts'
import {openDemo,isPublicDemo,identity,workspace,logout, type Identity} from './db.ts'
import {snapshot,diagnosis,attendeeRows,source} from './analytics.ts'
import {activateDataset,findDataset,readUpload,MAX_UPLOAD} from './datasets.ts'
import {extraRoutes} from './routes.ts'
import {realtimeEnabled,streamWorkspaceRevisions} from './realtime.ts'

type Context={req:IncomingMessage,res:ServerResponse,url:URL,session:Identity,token:(value:string)=>void}
export type Handler=(context:Context)=>Promise<unknown>|unknown
const api=new Map<string,Handler>()
const publicDemoEnabled=process.env.PUBLIC_DEMO==='1'&&process.env.DEMO_DISABLED!=='1'
const usefulHeaders={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}
export function route(method:string,path:string,handler:Handler) {api.set(method+' '+path,handler)}
export function reply(res:ServerResponse,status:number,data:unknown) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
}
export function download(res:ServerResponse,bytes:Uint8Array,name:string) {
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name),'Cache-Control':'no-store'})
  res.end(bytes)
}
export async function body(req:IncomingMessage,max=128*1024) {
  const parts:Buffer[]=[]
  let bytes=0
  if(Number(req.headers['content-length'])>max) fail('Request exceeds size limit',413)
  for await(const part of req) {
    bytes+=part.length
    if(bytes>max) fail('Request exceeds size limit',413)
    parts.push(part)
  }
  return Buffer.concat(parts)
}
export async function json(req:IncomingMessage) {
  if(!req.headers['content-type']?.startsWith('application/json')) fail('JSON request required',415)
  try {
    const parsed=JSON.parse((await body(req)).toString('utf8'))
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) fail('JSON object required')
    return parsed
  } catch(error) {
    if(error instanceof SyntaxError) fail('Malformed JSON request')
    throw error
  }
}
const templates=readJson('data/profile-defaults.json')
const strategy=readJson('data/strategy-defaults.json')
const files:Record<string,string>={'/':'index.html','/style.css':'style.css','/app.js':'app.js','/ui.js':'ui.js','/views.js':'views.js','/features.js':'features.js','/workspace.js':'workspace.js','/appearance.js':'appearance.js','/chart-theme.js':'chart-theme.js','/dashboard.js':'dashboard.js','/dashboard-modules.json':'dashboard-modules.json'}
const generated:Record<string,[string,string]>={'/theme-tokens.css':['text/css',themeCss()],'/theme-bootstrap.js':['text/javascript',themeBootstrap()]}
const types:Record<string,string>={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'}
const queryScope=(params:URLSearchParams)=>Object.fromEntries(['asOf','from','campaign','track'].flatMap(key=>params.get(key)?[[key,params.get(key)]]:[]))

route('GET','/api/bootstrap',async({session})=>{
  const state=await workspace(session)
  const publicDemo=isPublicDemo(session)
  const aiProvider=publicDemo?null:providerOptions()
  return {actor:session.actor,displayName:profileDisplayName(session),active:state.active,revision:state.revision,datasets:[{id:'historical',name:'CampusFest 2025',version:1},{id:'plan',name:'Growth plan',version:1},...state.datasets.map(({id,name,version,mappingVersion,fork,archived,hash,mapping})=>({id,name,version,mappingVersion,fork,archived,uploaded:hash!=='historical',historical:hash==='historical'||mapping.grain==='attendee'}))], ai:Boolean(aiProvider),aiProvider,publicDemo,templates,strategy,membership:session.subject?'account':'isolated_demo',accountLogin:loginEnabled(),realtime:realtimeEnabled}
})
route('GET','/api/workspace/revisions',({res,session})=>streamWorkspaceRevisions(res,session,()=>hasMembership(session)))
route('GET','/api/snapshot',async({session,url})=>{
  const state=await workspace(session)
  return snapshot(session,state,url.searchParams.get('dataset')||state.active,queryScope(url.searchParams))
})
route('GET','/api/diagnosis',async({session,url})=>{
  const state=await workspace(session)
  const id=url.searchParams.get('dataset')||state.active
  const data=await snapshot(session,state,id,queryScope(url.searchParams),false)
  return diagnosis(data,data.attendee?await attendeeRows(session,findDataset(state,id)):source.rows)
})
route('POST','/api/activate',async({session,req})=>activateDataset(session,(await json(req)).id))
route('GET','/api/source',async({session,url,res})=>{
  if(isPublicDemo(session)) fail('Source downloads require evaluator access',403)
  const id=url.searchParams.get('dataset')||'historical'
  if(id==='historical') return download(res,source.bytes,'Attendee Dataset.xlsx')
  const dataset=findDataset(await workspace(session),id)
  if(dataset.hash==='historical') return download(res,source.bytes,'Attendee Dataset.xlsx')
  const file=await readUpload(session,dataset.hash)
  return download(res,file.bytes,file.name)
})
extraRoutes({route,json,body,download,maxUpload:MAX_UPLOAD})
const buckets=new Map<string,{count:number,until:number}>()
const limit=(key:string,max:number,period:number)=>{
  const now=Date.now()
  if(buckets.size>4000) for(const [id,bucket] of buckets) if(bucket.until<=now) buckets.delete(id)
  if(buckets.size>8000&&!buckets.has(key)) fail('Server is busy. Retry shortly.',429)
  let bucket=buckets.get(key)
  if(!bucket||bucket.until<=now) {bucket={count:0,until:now+period};buckets.set(key,bucket)}
  if(++bucket.count>max) fail('Too many requests. Retry shortly.',429)
}
function matchesSecret(value:string,secret:string) {
  const digest=(s:string)=>createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(value),digest(secret))
}
const server=http.createServer(async(req,res)=>{
  for(const [key,value] of Object.entries(usefulHeaders))res.setHeader(key,value)
  try {
    const url=new URL(req.url||'/','http://localhost'),method=req.method||'GET'
    const cookie=req.headers.cookie?.match(/(?:^|;\s*)risa_session=([A-Za-z0-9_-]+)/)?.[1]??''
    if(method==='GET'&&url.pathname==='/health')return reply(res,200,{status:'ready'})
    if(!url.pathname.startsWith('/api/')) {
      if(method==='GET'&&Object.hasOwn(generated,url.pathname)){
        const [type,content]=generated[url.pathname]
        res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache'})
        return res.end(content)
      }
      const file=Object.hasOwn(files,url.pathname)?files[url.pathname]:undefined
      if(method!=='GET'||!file||!existsSync('public/'+file)) fail('Page not found',404)
      if(file==='index.html'){
        const session=await identity(cookie)
        const preference=session&&hasMembership(session)?await userTheme(session):defaultTheme
        const preset=preference==='system'?defaultTheme:preference
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'})
        return res.end(readFileSync('public/index.html','utf8').replace('data-theme="classic" data-theme-preference="classic"','data-theme="'+preset+'" data-theme-preference="'+preference+'"'))
      }
      res.writeHead(200,{'Content-Type':types[file.split('.').pop()!]+'; charset=utf-8','Cache-Control':'no-cache'})
      return res.end(readFileSync('public/'+file))
    }
    const handler=api.get(method+' '+url.pathname)
    if(!handler&&!(method==='POST'&&url.pathname==='/api/login')) fail('Endpoint not found',404)
    if(method!=='GET') {
      const origin=req.headers.origin
      const expected=process.env.APP_ORIGIN
      if(req.headers['sec-fetch-site']==='cross-site'||(origin&&(expected?origin!==expected:new URL(origin).host!==req.headers.host))) fail('Cross-origin write denied',403)
    }
    const token=(value:string)=>res.setHeader('Set-Cookie','risa_session='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(value?604800:0)+(process.env.COOKIE_SECURE==='1'?'; Secure':''))
    let session=await identity(cookie)
    if(session&&(!hasMembership(session)||(isPublicDemo(session)&&!publicDemoEnabled))){
      await logout(session)
      token('')
      session=null
    }
    if(method==='POST'&&url.pathname==='/api/login'){
      limit('login:'+req.socket.remoteAddress,10,600000)
      const account=await accountLogin(await json(req))
      if(session)await logout(session)
      token(account.token)
      return reply(res,200,{actor:account.actor})
    }
    const evaluatorRequested=url.searchParams.get('evaluator')==='1'
    if(url.pathname==='/api/bootstrap'&&(!session||(evaluatorRequested&&isPublicDemo(session)))) {
      if(process.env.DEMO_DISABLED==='1') fail('Sign in to open your workspace',401)
      limit('demo:'+req.socket.remoteAddress,30,600000)
      const required=process.env.DEMO_ACCESS_KEY
      const supplied=req.headers['x-demo-access-key']
      const guest=publicDemoEnabled&&!evaluatorRequested
      if(!guest&&(required||publicDemoEnabled)&&(!required||typeof supplied!=='string'||!matchesSecret(supplied,required))) fail('Enter the evaluator access code',401)
      session=await openDemo('growth_lead',guest)
      token(session.token)
    }
    if(!session) fail('Open a workspace first',401)
    limit('workspace:'+session.workspace,240,60000)
    if(isPublicDemo(session)&&method==='POST'&&(url.pathname==='/api/chat'||url.pathname==='/api/upload'||url.pathname==='/api/upload/commit')) fail('This action requires evaluator access',403)
    if(url.pathname==='/api/chat'&&method==='POST') limit('ai:'+session.workspace,12,60000)
    if(url.pathname==='/api/upload'&&method==='POST') limit('upload:'+session.workspace,8,60000)
    const result=await handler!({req,res,url,session,token})
    if(!res.writableEnded&&!res.destroyed) reply(res,200,result??{})
  } catch(error) {
    if(res.writableEnded||res.destroyed)return
    const status=Number((error as {status?:number}).status)||500
    if(status===500) console.error(error instanceof Error?error.name+': '+error.message:'Unexpected error')
    reply(res,status,{error:status===500?'The workspace could not complete this request.':(error as Error).message})
  }
})
const port=Number(process.env.PORT??3000)
const host=process.env.BIND_HOST||'127.0.0.1'
server.listen(port,host,()=>console.log('CampusFest Growth Center listening on http://'+host+':'+(server.address() as {port:number}).port))
