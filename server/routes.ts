import {workspaceRoutes} from './workspace-routes.ts'
import {preferencesRoutes} from './preferences.ts'
import {aiRoutes} from './ai-routes.ts'
import {decisionRoutes} from './decision-routes.ts'

import {workspace,ownerKey} from './db.ts'
import {draft,settle,updatePlan} from './execution.ts'
export function extraRoutes(tools:Record<string,any>) {
  const {route,json}=tools
  decisionRoutes(tools)
  aiRoutes(tools)
  preferencesRoutes(tools)
  workspaceRoutes(tools)
  route('GET','/api/plan',async({session}:any)=>{
    const state=await workspace(session)
    return {...state.plan,revision:state.revision,audit:state.audit.slice(0,100),proposals:Object.values(state.approvals).filter(row=>row.actor===ownerKey(session))}
  })
  route('POST','/api/plan',async({session,req}:any)=>{
    const {kind,...input}=await json(req)
    return updatePlan(session,kind,input)
  })
  route('POST','/api/proposal',async({session,req}:any)=>{
    const input=await json(req)
    return draft(session,input)
  })
  route('POST','/api/proposal/confirm',async({session,req}:any)=>{
    const {id,hash}=await json(req)
    return settle(session,id,hash,true)
  })
  route('POST','/api/proposal/cancel',async({session,req}:any)=>{
    const {id,hash}=await json(req)
    return settle(session,id,hash,false)
  })
}
