
import {scryptSync,timingSafeEqual,randomUUID} from 'node:crypto'
import {db,workspace,mutate,newSession,logout,openDemo,roles,ownerKey,seedWorkspace,type Identity,type Role} from './db.ts'
import {readJson,fail,instant} from './ingestion.ts'
import {modes} from './ai.ts'
import {methods} from './decisions.ts'
import {text} from './execution.ts'
import {defaultTheme,normalizeTheme,validTheme} from './themes.ts'

const profileDefaults=readJson('data/profile-defaults.json')
const growthLayout=['kpis','trend','funnel','budget','efficiency','risks','campaigns','forecast','critical_tasks']
export const widgetKeys=[...new Set<string>([...growthLayout,...Object.values(profileDefaults.roles).flat() as string[]])]
const defaultPrefs=(session:Identity)=>({revision:0,widgets:session.actor==='growth_lead'?growthLayout:profileDefaults.roles[session.actor] as string[],density:'comfortable',mode:'auto',method:'funnel',views:[],themeId:defaultTheme})
const own=(state:Awaited<ReturnType<typeof workspace>>,session:Identity)=>{
  const saved=state.preferences[ownerKey(session)]
  return {...defaultPrefs(session),...saved,themeId:normalizeTheme(saved?.themeId)}
}
export async function userTheme(session:Identity){return own(await workspace(session),session).themeId}
type Input=Record<string,any>
function filters(input:Input={}){
  const result:Input={}
  for(const key of ['from','asOf'])if(input[key]){
    if(typeof input[key]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input[key])||!Number.isFinite(instant(input[key])))fail('Saved filter dates must be valid')
    result[key]=input[key]
  }
  if(result.from&&result.asOf&&result.from>result.asOf)fail('Saved view date range is reversed')
  if(input.campaign)result.campaign=text(input.campaign,'Campaign filter',160)
  return result
}
export function savePreferences(session:Identity,input:Input){
  const themeId=input.themeId
  if(Object.hasOwn(input,'themeId')&&!validTheme(themeId))fail('Choose a supported dashboard theme')
  return mutate(session,state=>{
    const before=own(state,session)
    if(input.revision!==before.revision)fail('Preferences changed. Reload the profile and retry.',409)
    let after:Input={...before}
    if(validTheme(themeId))after.themeId=themeId
    else if(input.reset)after={...defaultPrefs(session),views:before.views,themeId:before.themeId}
    else if(input.viewAction==='save'){
      const dataset=input.dataset
      if(!['historical','plan'].includes(dataset)&&!state.datasets.some(row=>row.id===dataset))fail('Choose a dataset in your workspace')
      const name=text(input.name,'Saved view name',75)
      const existing=(before.views as Input[]).find(row=>row.name===name&&row.dataset===dataset)
      const row={id:existing?.id??randomUUID(),name,dataset,filters:filters(input.filters),widgets:before.widgets,density:before.density}
      after.views=[row,...(before.views as Input[]).filter(item=>item.id!==row.id)].slice(0,24)
    }else if(input.viewAction==='remove'){
      after.views=(before.views as Input[]).filter(row=>row.id!==input.id)
    }else{
      if(!['compact','comfortable'].includes(input.density)||!modes.includes(input.mode)||!methods.includes(input.method))fail('Invalid layout preferences')
      if(!Array.isArray(input.widgets)||input.widgets.length>widgetKeys.length)fail('Invalid widget layout')
      const widgets=input.widgets.map((row:Input|string)=>typeof row==='string'?{key:row,size:null}:row)
      if(widgets.some((row:Input)=>!row||!widgetKeys.includes(row.key)||![null,4,6,12].includes(row.size??null))||new Set(widgets.map((row:Input)=>row.key)).size!==widgets.length)fail('Choose unique supported widgets and sizes')
      after={...after,widgets,density:input.density,mode:input.mode,method:input.method}
    }
    after.revision=before.revision+1
    state.preferences[ownerKey(session)]=after
    return {...after,library:widgetKeys}
  })
}
export type Account={id:string,role:Role,workspace:string,salt:string,passwordHash:string}
function accountConfig():Account[] {
  if(!process.env.WORKSPACE_ACCOUNTS)return []
  const parsed=JSON.parse(process.env.WORKSPACE_ACCOUNTS) as Account[]
  if(!Array.isArray(parsed)||parsed.some(account=>!account||!/^[a-zA-Z0-9._-]{2,64}$/.test(account.id)||!/^[a-zA-Z0-9._-]{2,64}$/.test(account.workspace)||!roles.includes(account.role)||!/^[a-f0-9]{32,128}$/.test(account.salt)||!/^[a-f0-9]{128}$/.test(account.passwordHash))||new Set(parsed.map(row=>row.id)).size!==parsed.length)throw new Error('Invalid WORKSPACE_ACCOUNTS configuration')
  return parsed
}
export const loginEnabled=()=>accountConfig().length>0
export const hasMembership=(session:Identity)=>!session.subject||accountConfig().some(account=>
  session.subject===account.id&&session.workspace==='account:'+account.workspace&&session.actor===account.role)
export async function accountLogin(input:Input){
  const id=text(input.id,'Account',64),password=text(input.password,'Password',180)
  const account=accountConfig().find(row=>row.id===id)
  const digest=scryptSync(password,account?.salt??'0'.repeat(32),64)
  const expected=Buffer.from(account?.passwordHash??'0'.repeat(128),'hex')
  if(!timingSafeEqual(digest,expected)||!account)fail('Invalid account or password',401)
  const workspaceId='account:'+account.workspace
  await db.run('INSERT INTO workspaces(id,document) VALUES (?,?) ON CONFLICT(id) DO NOTHING',workspaceId,JSON.stringify(seedWorkspace()))
  return newSession(workspaceId,account.role,account.id)
}
export function preferencesRoutes({route,json}:Input){
  route('GET','/api/preferences',async({session}:any)=>({...own(await workspace(session),session),library:widgetKeys,accountLogin:loginEnabled()}))
  route('POST','/api/preferences',async({session,req}:any)=>savePreferences(session,await json(req)))
  route('POST','/api/profile',async({session,req,token}:any)=>{
    if(session.subject)fail('Profile switching is available only in an isolated demo',403)
    const actor=(await json(req)).actor
    if(!roles.includes(actor))fail('Choose a valid demo profile')
    const next=await newSession(session.workspace,actor)
    await logout(session)
    token(next.token)
    return {actor}
  })
  route('POST','/api/logout',async({session,token}:any)=>{
    await logout(session)
    token('')
    return {signedOut:true}
  })
  route('POST','/api/reset',async({session,req,token}:any)=>{
    if(session.subject)fail('Only isolated demo workspaces can be reset',403)
    const input=await json(req)
    if(input.confirm!==true)fail('Confirm this demo reset')
    const next=await openDemo(session.actor)
    await db.run('DELETE FROM sessions WHERE workspace=?',session.workspace)
    token(next.token)
    return {active:'historical',revision:0}
  })
}
