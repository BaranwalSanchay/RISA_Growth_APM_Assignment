
import {randomUUID} from 'node:crypto'
import {audit,mutate,permit,roles,ownerKey,type Workspace,type Identity} from './db.ts'
import {fail,instant,sha} from './ingestion.ts'
export const campaignStatuses=['draft','planned','active','paused','complete']
export const taskStatuses=['todo','doing','done']
export type Input=Record<string,any>
export const text=(value:unknown,label:string,max=160,required=true)=>{
  if((value==null||value==='')&&!required)return ''
  if(typeof value!=='string'||!value.trim()||value.trim().length>max) fail(label+' must contain 1 to '+max+' characters')
  return value.trim()
}
export const whole=(value:unknown,label:string,min=0,max=1_000_000_000)=>{
  if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()===''||!Number.isSafeInteger(Number(value))||Number(value)<min||Number(value)>max) fail(label+' must be a whole number between '+min+' and '+max)
  return Number(value)
}
export const date=(value:unknown,label:string,optional=false)=>{
  if(optional&&(value==null||value===''))return ''
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(instant(value))) fail(label+' must be a valid date')
  return value
}
function choice(value:unknown,allowed:readonly string[],label:string){
  if(typeof value!=='string'||!allowed.includes(value))fail('Choose a valid '+label)
  return value
}
export const planOnly=(state:Workspace)=>{if(state.active!=='plan')fail('Switch to the editable Growth plan before changing execution records',409)}
const find=(rows:Input[],id:unknown,label:string)=>{
  const result=rows.find(row=>row.id===id&&!row.archived)
  if(!result) fail(label+' not found',404)
  return result
}
const allocation=(state:Workspace)=>state.plan.campaigns.filter(row=>!row.archived).reduce((sum,row)=>sum+row.budget,0)
const posted=(state:Workspace,id?:string)=>state.plan.ledger.filter(row=>!id||row.campaign===id).reduce((sum,row)=>sum+row.amount,0)
const committed=(state:Workspace,id?:string)=>state.plan.campaigns.filter(row=>!row.archived&&(!id||row.id===id)).reduce((sum,row)=>sum+(row.committed??0),0)
const floor=(state:Workspace,row:Input)=>Math.max(row.min??0,Math.max(0,posted(state,row.id))+(row.committed??0))
function taskPermission(session:Identity,row:Input,state:Workspace) {
  permit(session,'growth_lead','operations_lead','campaign_manager')
  if(session.actor==='campaign_manager'&&row.owner!==session.actor&&(!row.campaign||find(state.plan.campaigns,row.campaign,'Campaign').owner!==session.actor))fail('You can manage assigned tasks only',403)
}
function checkCampaignStatus(state:Workspace,id:string,status:string){
  if(id==='B4'&&status==='active'){
    const school=state.plan.experiments.B4
    if(!school||!(school.eligible>=1)||!(school.consent>=.8)||!(school.acceptance>=.3)||!school.supervision)fail('School activation requires consent, acceptance and supervision guardrails',409)
  }
}
function taskInput(body:Input,state:Workspace,prior?:Input) {
  const campaign=text(body.campaign,'Campaign',90,false)
  if(campaign)find(state.plan.campaigns,campaign,'Campaign')
  const dependency=text(body.dependency,'Dependency',90,false)
  if(dependency) {
    let next:Input|undefined=find(state.plan.tasks,dependency,'Dependency')
    const visited=new Set([prior?.id])
    while(next) {
      if(visited.has(next.id))fail('Task dependency cannot create a cycle')
      visited.add(next.id)
      next=next.dependency?find(state.plan.tasks,next.dependency,'Dependency'):undefined
    }
  }
  const status=choice(body.status??'todo',taskStatuses,'task status')
  if(status==='done'&&dependency&&find(state.plan.tasks,dependency,'Dependency').status!=='done')fail('Finish the dependent task before completing this one',409)
  return {id:prior?.id??randomUUID(),title:text(body.title,'Task title'),description:text(body.description,'Description',1000,false),owner:choice(body.owner??'operations_lead',roles,'owner'),
    due:date(body.due,'Due date'),priority:choice(body.priority??'normal',['low','normal','high'],'priority'),status,campaign,dependency,kpi:text(body.kpi,'Acceptance KPI',200,false),created:prior?.created??new Date().toISOString()}
}
export function updatePlan(session:Identity,kind:string,body:Input) {
  return mutate(session,state=>{
    planOnly(state)
    let before:Input|null=null,after:Input
    if(body.revision!=null&&body.revision!==state.revision)fail('Plan changed. Reload and retry.',409)
    if(kind==='campaign'){
      permit(session,'growth_lead','campaign_manager')
      before=body.id?find(state.plan.campaigns,body.id,'Campaign'):null
      if(session.actor==='campaign_manager'&&(!before||before.owner!==session.actor||body.owner!==session.actor))fail('You can edit assigned campaigns only',403)
      if(before&&body.archive){
        if(state.plan.tasks.some(row=>!row.archived&&row.campaign===before!.id)||state.plan.ledger.some(row=>row.campaign===before!.id)||state.plan.observations.some(row=>row.campaign===before!.id)||state.plan.experiments[before.id])fail('Resolve linked records before archiving this campaign',409)
        after={...before,archived:true}
      }else{
        const start=date(body.start,'Start date',true),end=date(body.end,'End date',true)
        if(start&&end&&end<start)fail('Campaign end must follow start')
        const budget=whole(body.budget,'Allocation'), min=whole(body.min??0,'Minimum allocation'),max=whole(body.max??state.plan.cap,'Maximum allocation')
        const commitment=whole(body.committed??0,'Open commitments')
        const visitorTarget=body.visitorTarget===undefined?before?.visitorTarget??null:body.visitorTarget===''||body.visitorTarget===null?null:whole(body.visitorTarget,'Campaign visitor target')
        const visitorTargetEffective=visitorTarget===null?null:before&&visitorTarget===before.visitorTarget?before.visitorTargetEffective:new Date(Date.now()+19800000).toISOString().slice(0,10)
        after={...before,id:before?.id??randomUUID(),title:text(body.title,'Campaign name'),owner:choice(body.owner,roles,'owner'),
          status:choice(body.status,campaignStatuses,'campaign status'),channel:text(body.channel,'Channel',80),strategy:text(body.strategy,'Objective',350,false),start,end,
          budget,base:whole(body.base??0,'Base contribution'),stretch:whole(body.stretch??0,'Stretch contribution'),min,max,committed:commitment,visitorTarget,visitorTargetEffective}
        if(session.actor==='campaign_manager'&&(budget!==before?.budget||commitment!==(before?.committed??0)||min!==(before?.min??0)||max!==(before?.max??state.plan.cap)))fail('Finance changes require a Growth Lead',403)
        if(budget<floor(state,after)||budget>max||allocation(state)-(before?.budget??0)+budget>state.plan.cap)fail('Allocation violates cap, campaign limits or posted spend and commitments',409)
        checkCampaignStatus(state,after.id,after.status)
      }
      if(before)state.plan.campaigns[state.plan.campaigns.indexOf(before)]=after
      else state.plan.campaigns.push(after)
    }else if(kind==='task'){
      before=body.id?find(state.plan.tasks,body.id,'Task'):null
      if(before)taskPermission(session,before,state)
      if(before&&body.archive){
        if(state.plan.tasks.some(row=>!row.archived&&row.dependency===before!.id))fail('Resolve dependent tasks before archiving',409)
        after={...before,archived:true}
      }else{after=taskInput(body,state,before??undefined);taskPermission(session,after,state)}
      if(before)state.plan.tasks[state.plan.tasks.indexOf(before)]=after
      else state.plan.tasks.push(after)
    }else if(kind==='ledger'){
      permit(session,'growth_lead','finance_manager')
      const campaign=find(state.plan.campaigns,body.campaign,'Campaign')
      const amount=whole(body.amount,'Posted amount',-state.plan.cap,state.plan.cap)
      if(posted(state)+amount+committed(state)>state.plan.cap||posted(state,campaign.id)+amount+(campaign.committed??0)>campaign.budget)fail('Posted entry would violate campaign allocation or workspace cap',409)
      after={id:randomUUID(),campaign:campaign.id,amount,date:date(body.date,'Posting date'),note:text(body.note,'Ledger note',200)}
      state.plan.ledger.push(after)
    }else if(kind==='observation'){
      permit(session,'growth_lead','campaign_manager','data_analyst')
      const campaign=find(state.plan.campaigns,body.campaign,'Campaign')
      if(session.actor==='campaign_manager'&&campaign.owner!==session.actor)fail('Campaign is not assigned to you',403)
      const observedDate=date(body.date,'Observation date')
      before=state.plan.observations.find(row=>row.campaign===campaign.id&&row.date===observedDate)??null
      after={id:before?.id??randomUUID(),campaign:campaign.id,date:observedDate,registrations:whole(body.registrations,'Reported registrations'),visitors:whole(body.visitors,'Reported visitors'),origin:'simulated_observation'}
      const proposed=state.plan.observations.filter(row=>row.id!==after.id).reduce((sum,row)=>sum+row.visitors,after.visitors)
      if(proposed>state.plan.capacity)fail('Reported plan visitors exceed configured capacity',409)
      if(before)state.plan.observations[state.plan.observations.indexOf(before)]=after
      else state.plan.observations.push(after)
    }else if(kind==='goal'){
      permit(session,'growth_lead','operations_lead')
      const capacity=whole(body.capacity,'Capacity',1)
      const cap=session.actor==='growth_lead'?whole(body.cap,'Budget cap',1):state.plan.cap
      if(cap<allocation(state)||cap<posted(state)+committed(state))fail('New cap would be below existing allocations or commitments',409)
      const effective=date(body.effective,'Effective date')
      const visitors=whole(body.visitors,'Visitor goal')
      if(visitors>capacity||state.plan.observations.reduce((sum,row)=>sum+row.visitors,0)>capacity)fail('Capacity must cover goal and recorded plan visitors',409)
      before={cap:state.plan.cap,capacity:state.plan.capacity}
      after={id:randomUUID(),effective,registrations:whole(body.registrations,'Registration goal'),visitors,capacity,cap}
      state.plan.capacity=capacity
      state.plan.cap=cap
      state.plan.goals.unshift(after)
    }else fail('Unknown execution operation',404)
    audit(state,session,kind+(body.archive?'.archive':before?'.update':'.create'),before,after)
    return {record:after,revision:state.revision}
  })
}
function proposalDiff(state:Workspace,body:Input,session:Identity) {
  const diff:Input={}
  if(body.transfer){
    permit(session,'growth_lead','finance_manager','campaign_manager')
    const from=find(state.plan.campaigns,body.transfer.from,'Source campaign'),to=find(state.plan.campaigns,body.transfer.to,'Destination campaign')
    if(from===to)fail('Choose two different campaigns')
    const amount=whole(body.transfer.amount,'Transfer amount',1,state.plan.cap)
    if(from.budget-amount<floor(state,from)||to.budget+amount>(to.max??state.plan.cap)||allocation(state)>state.plan.cap||posted(state)+committed(state)>state.plan.cap)fail('Transfer violates cap, bounds or commitments',409)
    diff.transfer={amount,from:from.id,to:to.id,fromTitle:from.title,toTitle:to.title,fromBefore:from.budget,fromAfter:from.budget-amount,toBefore:to.budget,toAfter:to.budget+amount}
  }
  if(body.task){
    permit(session,'growth_lead','operations_lead','campaign_manager','data_analyst','finance_manager')
    const row=taskInput(body.task,state)
    if(session.actor==='campaign_manager')taskPermission(session,row,state)
    diff.task=row
  }
  if(body.statusChange){
    permit(session,'growth_lead','campaign_manager')
    const campaign=find(state.plan.campaigns,body.statusChange.campaign,'Campaign')
    if(session.actor==='campaign_manager'&&campaign.owner!==session.actor)fail('Campaign is not assigned to you',403)
    const after=choice(body.statusChange.status,campaignStatuses,'campaign status')
    if(after===campaign.status)fail('Choose a different campaign status')
    checkCampaignStatus(state,campaign.id,after)
    diff.statusChange={campaign:campaign.id,title:campaign.title,before:campaign.status,after}
  }
  if(!diff.transfer&&!diff.task&&!diff.statusChange)fail('Provide an exact transfer, task or campaign status change')
  return diff
}
export function draft(session:Identity,body:Input,evidence:string[]=[]) {
  return mutate(session,state=>{
    planOnly(state)
    if(body.revision!=null&&body.revision!==state.revision)fail('Plan changed. Request a fresh draft.',409)
    const diff=proposalDiff(state,body,session)
    const createdAt=Date.now()
    const proposal={id:randomUUID(),diff,hash:sha(JSON.stringify(diff)),state:'pending',actor:ownerKey(session),dataset:'plan',revision:state.revision,createdAt,expires:createdAt+15*60000,evidence}
    state.approvals[proposal.id]=proposal
    return proposal
  })
}
export function settle(session:Identity,id:string,hash:string,confirm:boolean) {
  return mutate(session,state=>{
    const proposal=Object.hasOwn(state.approvals,id)?state.approvals[id]:null
    if(!proposal||proposal.actor!==ownerKey(session))fail('Draft not found for this profile',404)
    if(proposal.hash!==hash||sha(JSON.stringify(proposal.diff))!==hash)fail('Draft payload no longer matches',409)
    if(proposal.state==='confirmed'&&confirm)return proposal
    if(proposal.state==='cancelled'&&!confirm)return proposal
    if(proposal.state!=='pending')fail('Draft is no longer pending',409)
    if(!confirm){proposal.state='cancelled';proposal.settledAt=Date.now();return proposal}
    planOnly(state)
    if(Date.now()>proposal.expires||proposal.revision!==state.revision)fail('Draft expired or plan changed. Preview a new draft.',409)
    const diff=proposal.diff
    if(diff.transfer){
      permit(session,'growth_lead','finance_manager')
      proposalDiff(state,{transfer:diff.transfer},session)
      find(state.plan.campaigns,diff.transfer.from,'Source campaign').budget=diff.transfer.fromAfter
      find(state.plan.campaigns,diff.transfer.to,'Destination campaign').budget=diff.transfer.toAfter
    }
    if(diff.task){
      if(diff.transfer&&session.actor==='finance_manager')permit(session,'finance_manager')
      else taskPermission(session,diff.task,state)
      state.plan.tasks.push(diff.task)
    }
    if(diff.statusChange){
      proposalDiff(state,{statusChange:{campaign:diff.statusChange.campaign,status:diff.statusChange.after}},session)
      find(state.plan.campaigns,diff.statusChange.campaign,'Campaign').status=diff.statusChange.after
    }
    audit(state,session,'proposal.confirm',null,{id,diff,evidence:proposal.evidence})
    proposal.state='confirmed'
    proposal.settledAt=Date.now()
    proposal.committedRevision=state.revision
    return proposal
  })
}
