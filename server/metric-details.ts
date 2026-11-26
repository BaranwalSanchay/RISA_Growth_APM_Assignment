import {instant, type Row, type Scalar, type Table} from './ingestion.ts'
import {ownerKey, type Identity, type Workspace} from './db.ts'
import {experiment} from './decisions.ts'
import type {Scope} from './analytics.ts'

export type Values=Record<string,number|null>
export const dayMs=86400000
const hourMs=3600000
export const istDay=(at:number)=>new Date(at+19800000).toISOString().slice(0,10)
const divide=(a:number|null,b:number|null)=>a===null||b===null||b===0?null:a/b
const sum=(items:number[])=>items.reduce((a,b)=>a+b,0)
const mean=(items:number[])=>divide(sum(items),items.length)

export function marketingEfficiency(v:Values){
  const spend=v.net_spend_inr??null
  const cpm=divide(spend,v.impressions??null)
  return {cpm:cpm===null?null:1000*cpm,cpc:divide(spend,v.clicks??null),
    cost_per_session:divide(spend,v.sessions??null),cost_per_form_start:divide(spend,v.form_starts??null),
    cost_per_identified:divide(spend,v.external_people??null)}
}
type Mix = {spend:number|null,registrations:number|null,visitors:number|null,cpa:number|null}
export function campaignMix(scoped:Mix,peer:Mix){
  const spendShare=peer.spend!==null&&peer.spend>0?divide(scoped.spend,peer.spend):null
  const registrationShare=divide(scoped.registrations,peer.registrations)
  return {
    spend_share:spendShare,registration_share:registrationShare,
    acquisition_efficiency:spendShare!==null&&spendShare>0?divide(registrationShare,spendShare):null,
    attendance_contribution:divide(scoped.visitors,peer.visitors),
    relative_cpa:peer.cpa!==null&&peer.cpa>0?divide(scoped.cpa,peer.cpa):null
  }
}

export function registrationCadence(times:number[],cutoff:number,from:number){
  const recent=times.filter(at=>at>=cutoff-7*dayMs).length
  const prior=times.filter(at=>at>=cutoff-14*dayMs&&at<cutoff-7*dayMs).length
  const hasPrior=from<=cutoff-14*dayMs
  return {
    registration_ma7:from<=cutoff-7*dayMs?recent/7:null,
    registration_momentum:hasPrior?divide(recent-prior,prior):null,
    registration_acceleration:hasPrior?(recent-prior)/49:null
  }
}

type Counts=Record<string,number>
const increment=(counts:Counts,key:string)=>counts[key]=(counts[key]??0)+1
const qualifying=new Set(['page_visit','brochure_download','registration_start','event_question_submitted','nurture_email_clicked'])
export function personMetrics(input:{
  cohort:Set<Scalar>, regs:Scalar[], firstRegs:Map<Scalar,Row>, external:Map<Scalar,Row>,
  latest:Map<Scalar,Row>, histories:Row[], interactions:Row[], attempts:Row[], admissions:Row[], firstVisits:Map<Scalar,Row>,
  statuses:Counts, range:(value:Scalar)=>boolean, matches:(row:Row)=>boolean, time:(value:Scalar)=>number,
  cutoff:number, values:Values
}){
  const {cohort,regs,firstRegs,external,latest,histories,interactions,attempts,admissions,firstVisits,statuses,range,matches,time,cutoff,values}=input
  const engagement=new Map<Scalar,{count:number,last:number}>()
  const events:Counts={}, optOut=new Set<Scalar>(), behavior:Counts={}
  for(const row of interactions){
    if(!cohort.has(row.person_id)||!range(row.occurred_at)||!matches(row))continue
    const type=String(row.event_type)
    increment(events,type)
    if(type==='opted_out')optOut.add(row.person_id)
    if(!qualifying.has(type))continue
    const current=engagement.get(row.person_id)??{count:0,last:-Infinity}
    current.count++
    current.last=Math.max(current.last,time(row.occurred_at))
    engagement.set(row.person_id,current)
  }
  let repeat=0,interactionsCount=0
  const recency=[]
  for(const [id,row] of engagement){
    const registered=firstRegs.has(id)
    if(!registered)recency.push((cutoff-row.last)/dayMs)
    if(row.count>1)repeat++
    interactionsCount+=row.count
    increment(behavior,(registered?'Registered':'Unregistered')+(row.count>1?', repeat':', single'))
  }
  const recovered=new Set<Scalar>(), firstConfirmation=new Map<Scalar,number>()
  const regSet=new Set(regs)
  for(const row of histories){
    const at=time(row.effective_at)
    if(!regSet.has(row.person_id)||!(at<cutoff)||!latest.has(row.registration_id))continue
    if(row.status==='confirmed')firstConfirmation.set(row.person_id,Math.min(at,firstConfirmation.get(row.person_id)??Infinity))
    const current=latest.get(row.registration_id)!
    if(current.status==='confirmed'&&at<time(current.effective_at)&&(row.status==='waitlisted'||row.status==='cancelled'))recovered.add(row.person_id)
  }
  const registrationHours=[], confirmationHours=[]
  for(const id of regs){
    const registered=time(firstRegs.get(id)!.registered_at), first=time(external.get(id)!.first_seen_at)
    const confirmed=firstConfirmation.get(id)
    if(registered>=first)registrationHours.push((registered-first)/hourMs)
    if(confirmed!==undefined&&confirmed>=registered)confirmationHours.push((confirmed-registered)/hourMs)
  }
  let repeatAdmissions=0
  const throughput:Counts={}, repeatThroughput:Counts={}, exceptions:Counts={}, returned=new Set<Scalar>()
  for(const row of attempts){
    if(row.result!=='admitted'||row.verification!=='verified')increment(exceptions,String(row.result)+' / '+String(row.verification))
  }
  for(const row of admissions){
    if(!matches(row)||!range(row.occurred_at))continue
    const at=time(row.occurred_at), first=firstVisits.get(row.person_id)!
    const hour=new Date(at+19800000).toISOString().slice(0,13).replace('T',' ') + ':00'
    increment(throughput,hour)
    if(first!==row){repeatAdmissions++;increment(repeatThroughput,hour)}
    if(istDay(at)>istDay(time(first.occurred_at)))returned.add(row.person_id)
  }
  const observedAdmissions=values.eligible_admission_events!
  return {
    values:{
      engaged_people:engagement.size,engagement_events:interactionsCount,repeat_engaged_people:repeat,
      interaction_intensity:divide(interactionsCount,engagement.size),email_sent:events.nurture_email_sent??0,
      email_opens:events.nurture_email_opened??0,email_clicks:events.nurture_email_clicked??0,opted_out_people:optOut.size,
      unconverted_engaged_people:recency.length,lead_recency_days:mean(recency),
      confirmation_rate:divide(statuses.confirmed,regs.length),cancelled_people:statuses.cancelled,waitlisted_people:statuses.waitlisted,
      recovered_confirmations:recovered.size,registration_hours:mean(registrationHours),confirmation_hours:mean(confirmationHours),
      repeat_admissions:repeatAdmissions,returning_visitors:returned.size,external_attempts:attempts.length,
      admission_exceptions:attempts.length-observedAdmissions,verification_rate:divide(observedAdmissions,attempts.length)
    },
    breakdowns:{engagement:behavior,interactions:events,admissions:throughput,repeatAdmissions:repeatThroughput,exceptions}
  }
}

export function planMetrics(session:Identity,state:Workspace,scope:Scope){
  const identity=ownerKey(session)
  const campaigns=state.plan.campaigns.filter(row=>!row.archived&&(!scope.campaign||row.id===scope.campaign))
  const allTasks=state.plan.tasks.filter(row=>!row.archived)
  const tasks=allTasks.filter(row=>!scope.campaign||row.campaign===scope.campaign)
  const open=tasks.filter(row=>row.status!=='done')
  const today=istDay(Date.now())
  const overdue=open.filter(row=>row.due&&row.due<today).length
  const blocked=open.filter(row=>row.dependency&&!allTasks.some(task=>task.id===row.dependency&&task.status==='done')).length
  const proposals=Object.values(state.approvals).filter(row=>row.actor===identity)
  const ownerLoad:Counts={}, taskStatus:Counts={}, approvalStatus:Counts={}, dueDates:Counts={}
  for(const row of tasks){
    increment(taskStatus,row.status)
    if(row.status==='done')continue
    increment(ownerLoad,row.owner??'Unassigned')
    if(row.due)increment(dueDates,row.due)
  }
  for(const row of proposals)increment(approvalStatus,row.state)
  const recorded=campaigns.filter(row=>{
    const stored=state.plan.experiments[row.id]
    return stored&&(!scope.from||stored.start&&stored.start>=scope.from)&&(!scope.asOf||stored.end&&stored.end<=scope.asOf)
  })
  const arms=recorded.length===1?state.plan.experiments[recorded[0].id]:null
  const test=arms?experiment(recorded[0].id,arms):null
  const gates:Counts={}
  for(const row of recorded)increment(gates,experiment(row.id,state.plan.experiments[row.id]).gate)
  const scenarios=!scope.campaign&&!scope.from&&!scope.asOf?state.plan.scenarios:[]
  const scenario=scenarios.at(-1)?.result
  const evaluated=scenarios.findLast(row=>row.outcome?.metric==='unique_event_visitors'&&row.outcome.through===row.eventClose)
  const credits=state.plan.ledger.filter(row=>row.amount<0&&(!scope.asOf||row.date<=scope.asOf)&&(!scope.from||row.date>=scope.from)&&(!scope.campaign||row.campaign===scope.campaign))
  return {values:{
    committed_spend:scope.from||scope.asOf?null:sum(campaigns.map(row=>row.committed??0)),
    posted_credits:sum(credits.map(row=>-row.amount)),
    active_tasks:tasks.length,completed_tasks:tasks.length-open.length,completion_rate:divide(tasks.length-open.length,tasks.length),
    overdue_tasks:overdue,overdue_rate:divide(overdue,open.length),blocked_tasks:blocked,
    approved_actions:approvalStatus.confirmed??0,
    decision_hours:mean(proposals.filter(row=>['confirmed','cancelled'].includes(row.state)&&row.settledAt)
      .map(row=>(+new Date(row.settledAt)-+new Date(row.createdAt))/hourMs).filter(at=>Number.isFinite(at)&&at>=0)),
    projected_attendance:scenario?.constrained??null,
    forecast_error:evaluated?Math.abs(evaluated.result.constrained-evaluated.outcome.actual):null,
    marginal_cpa:test?.marginalCpa??null,
    experiment_control:test?.control??null,experiment_treatment:test?.treatment??null,experiment_lift:test?.lift??null,
    experiment_relative_lift:test?.relative??null,experiment_control_sample:test?.sample.control??null,
    experiment_treatment_sample:test?.sample.treatment??null,
    experiment_ci_low:test?.interval?.low??null,experiment_ci_high:test?.interval?.high??null,
    experiment_ready:recorded.length-(gates['insufficient evidence']??0)
  },breakdowns:{workload:ownerLoad,tasks:taskStatus,approvals:approvalStatus,due:dueDates,gates},
  sensitivity:(scenario?.sensitivity??[]) as {rate:number,visitors:number}[]}
}

type ValidationReport=Record<string,{raw:number,copies:number,quarantined:{rows:number[],reason:string}[]}>
export function importQuality(tables:Record<string,Table>, report:ValidationReport, coverage:number|null, relationships:number|null){
  let cells=0, missing=0
  for(const table of Object.values(tables)) for(const row of table.rows) for(const key of table.columns){
    cells++
    if(row[key]==null||row[key]==='')missing++
  }
  const validation=Object.values(report)
  return {duplicate_rate:divide(sum(validation.map(item=>item.copies)),sum(validation.map(item=>item.raw))),
    missing_value_rate:divide(missing,cells),mapping_coverage:coverage,relationship_errors:relationships}
}

