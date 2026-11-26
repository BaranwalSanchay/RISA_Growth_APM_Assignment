
import {randomUUID} from 'node:crypto'
import {ratio,total,source,historical, type Scope} from './analytics.ts'
import {audit,mutate,permit,type Identity,type Workspace} from './db.ts'
import {fail,numeric} from './ingestion.ts'
import {planOnly,text,whole,date,type Input} from './execution.ts'
export const methods=['historical','run_rate','funnel','bottom_up','top_down'] as const
const bounded=(value:unknown,label:string,min=0,max=100_000_000)=>{
  const number=numeric(value)
  if(number===null||number<min||number>max)fail(label+' is required and must be between '+min+' and '+max)
  return number
}
const rate=(value:unknown,label:string)=>bounded(value,label,0,1)
export function forecast(input:Input, baseline:Input, state:Workspace, uploaded=false) {
  const method=input.method
  if(!methods.includes(method)) fail('Choose an estimation method')
  const capacity=whole(input.capacity??(uploaded?undefined:state.plan.capacity),'Capacity assumption',1)
  const walkIns=whole(input.walkIns??0,'Expected distinct non-registered visitors')
  const assumptions=['Walk-ins are a separate, disjoint scenario input.','Capacity is a provisional unique-visitor bound.']
  let registrations:number|null=null,registered:number,showRate:number|null=null,horizon:Input|null=null
  if(method==='historical'){
    registrations=whole(input.registrations,'Projected registrations')
    if(baseline.strict_showup_rate==null)fail('Historical baseline requires a completed eligible registration cohort with verified show-up')
    showRate=rate(baseline.strict_showup_rate,'Observed registered show-up')
    registered=registrations*showRate
    assumptions.push('Observed registered show-up is assumed transferable to this projection.')
  }else if(method==='run_rate'){
    const elapsed=whole(input.elapsed,'Complete observed days',1,366)
    const remaining=whole(input.remaining,'Remaining eligible days',0,366)
    const observed=whole(input.observed,'Registrations during the observed window')
    const cumulative=whole(input.cumulative,'Cumulative actual registrations',observed)
    registrations=cumulative+observed/elapsed*remaining
    showRate=rate(input.showRate,'Expected registered show-up rate')
    const start=date(input.windowStart,'Observed window start')
    const end=date(input.windowEnd,'Observed window end')
    const close=date(input.eventClose,'Event closing date')
    const days=(Date.parse(end)-Date.parse(start))/86400000+1
    if(days!==elapsed||end>close||remaining>Math.round((Date.parse(close)-Date.parse(end))/86400000))fail('Observed days must match the dated window and remaining days must fit before event close')
    horizon={start,end,close,elapsed,remaining,observed,cumulative}
    registered=registrations*showRate
    assumptions.push('The complete trailing window rate continues only through eligible remaining days.')
  }else if(method==='bottom_up'){
    registrations=whole(input.registrations,'Projected registrations')
    showRate=rate(input.showRate,'Baseline registered show-up rate')
    const cohorts=Array.isArray(input.cohorts)?input.cohorts:[input.cohortA,input.cohortB]
    if(cohorts.length<1||cohorts.length>25)fail('Provide one to 25 campaign contributions')
    const acquisition=total(cohorts.map((value:unknown)=>bounded(value,'Acquisition contribution')))
    const overlap=bounded(input.overlap??0,'Duplicate attendance adjustment',0,acquisition)
    const recovery=bounded(input.recovery??0,'Incremental show-up recovery')
    const baselineAttendees=registrations*showRate
    if(acquisition-overlap>baselineAttendees)fail('Acquisition exceeded baseline registered attendance. Adjust cohort contributions, overlap, or show-up assumptions.')
    if(recovery>registrations-baselineAttendees)fail('Recovery exceeds otherwise non-attending registrations')
    registered=acquisition-overlap+recovery
    assumptions.push('The acquisition cohorts cover the modeled baseline, with explicit overlap removal and disjoint incremental recovery.')
  }else {
    showRate=rate(input.showRate,'Expected registered show-up rate')
    if(method==='top_down'){
      registrations=whole(input.audience,'Addressable unique audience')*rate(input.coverage,'Eligible audience coverage')*rate(input.conversion,'Registration conversion')
      assumptions.push('Addressable audience is a unique-person planning input.')
    }else {
      registrations=input.useReach===true||input.useReach==='yes'?whole(input.reach,'Reported reach proxy')*rate(input.yield,'Registration yield per reported reach'):whole(input.registrations,'Projected registrations')
      assumptions.push('Reported reach, when used, is a platform reporting proxy.')
    }
    registered=registrations*showRate
  }
  const actual=bounded(input.actualVisitors??0,'Observed visitors')
  const raw=Math.max(actual,registered+walkIns), constrained=Math.max(actual,Math.min(raw,capacity))
  const goal=input.goal==null||input.goal===''?null:whole(input.goal,'Visitor goal')
  const projectedSpend=input.projectedSpend==null||input.projectedSpend===''?null:whole(input.projectedSpend,'Projected spend')
  const cap=uploaded?baseline.budget_inr??null:state.plan.cap
  const canRun=projectedSpend===null||cap===null?null:projectedSpend<=cap
  const sensitivity=showRate===null||method==='bottom_up'?[]:[-.10,-.05,0,.05,.10].map(delta=>{
    const rate=Math.max(0,Math.min(1,showRate!+delta)),visitors=Math.max(actual,Math.min(capacity,registrations!*rate+walkIns))
    return {rate,visitors}
  })
  return {method,registrations,registered,showRate,walkIns,capacity,raw,constrained,overflow:Math.max(0,raw-capacity),goal,shortfall:goal===null?null:Math.max(0,goal-constrained),projectedSpend,cap,canRun,horizon,sensitivity,assumptions,origin:'projection'}
}
export function forecastBaseline(state:Workspace,dataset:string,scope:Scope) {
  if(dataset==='historical'||state.datasets.some(item=>item.id===dataset&&item.hash==='historical')){
    const hist=historical(source.rows,scope)
    const end=String(source.rows.event[0].event_ends_at).slice(0,10)
    return hist.scope.asOf>=end?hist.values:{...hist.values,strict_showup_rate:null}
  }
  // The planning workspace may explicitly use the completed source cohort as a transfer baseline.
  if(dataset==='plan')return historical(source.rows).values
  return {}
}
export function saveScenario(session:Identity,input:Input,scope:Scope) {
  permit(session,'growth_lead','data_analyst','operations_lead')
  return mutate(session,state=>{
    planOnly(state)
    if(input.revision!==state.revision)fail('Plan changed. Recalculate before saving.',409)
    const name=text(input.name,'Scenario name')
    const result=forecast(input.inputs,forecastBaseline(state,'plan',scope),state)
    const close=date(result.horizon?.close??input.inputs.validationClose,'Outcome close date',true)
    const issuedAt=new Date().toISOString()
    const issuedDay=new Date(Date.now()+19800000).toISOString().slice(0,10)
    if(input.inputs.validationClose&&close<=issuedDay)fail('An accuracy evaluation requires an event close after the scenario issuance day')
    const eventClose=close>issuedDay?close:null
    const row={id:randomUUID(),name,inputs:input.inputs,result,actor:session.actor,eventClose,issuedAt}
    state.plan.scenarios.push(row)
    audit(state,session,'scenario.save',null,row)
    return row
  })
}
export function recordScenarioOutcome(session:Identity,input:Input){
  permit(session,'growth_lead','data_analyst','operations_lead')
  return mutate(session,state=>{
    planOnly(state)
    if(input.revision!==state.revision)fail('Plan changed. Reload before recording an outcome.',409)
    const scenario=state.plan.scenarios.find(row=>row.id===input.id)
    if(!scenario||!scenario.eventClose||!scenario.issuedAt)fail('Choose a saved, dated pre-outcome forecast')
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
    if(today<=scenario.eventClose)fail('Record a finalized outcome after the event closes.')
    if(input.comparable!==true)fail('Confirm the finalized unique-visitor definition and the same event scope')
    const before=scenario.outcome??null
    const actual=whole(input.actual,'Final comparable unique visitors')
    scenario.outcome={actual,metric:'unique_event_visitors',through:scenario.eventClose,recordedAt:new Date().toISOString()}
    audit(state,session,'scenario.outcome',before,{id:scenario.id,...scenario.outcome})
    return scenario
  })
}
export function transferProjection(input:Input,state:Workspace,scope:Scope={},adjustments:Record<string,number>={}) {
  const data=historical(source.rows,{...scope,campaign:undefined},adjustments)
  return observedTransferProjection(input,state,{...data,kind:'historical'})
}
export function registrationCostScenario(values:Record<string,number|null>,input:unknown) {
  const targetCost=bounded(input,'Target cost per registration')
  const registrations=values.registered_people??values.reported_registrations
  const observedSpend=values.net_spend_inr
  if(registrations==null||registrations<=0||observedSpend==null)return null
  const projectedSpend=Math.round(registrations*targetCost*100)/100
  return {registrations,observedSpend,targetCost,projectedSpend,spendReduction:Math.round((observedSpend-projectedSpend)*100)/100}
}
export function observedTransferProjection(input:Input,state:Workspace,data:Pick<ReturnType<typeof historical>,'values'|'byCampaign'>&{kind:string,attendee?:boolean}) {
  const {values,byCampaign}=data
  const left=byCampaign.find(row=>row.id===input.from),right=byCampaign.find(row=>row.id===input.to)
  if(!left||!right||left===right||left.cpa===null||right.cpa===null||left.cpa<=0||right.cpa<=0)fail('Select two channels with positive eligible cost and attendance observations')
  const amount=whole(input.amount,'Reallocation',1)
  const capacity=whole(input.capacity??(data.attendee||data.kind==='upload'?undefined:state.plan.capacity),'Capacity assumption',1)
  const leftEfficiency=1/left.cpa,rightEfficiency=1/right.cpa
  const raw=amount*(rightEfficiency-leftEfficiency)
  const linkedHistory=!data.attendee&&data.kind==='historical'&&input.from==='C02'&&input.to==='C04'
  const fromPlan=state.plan.campaigns.find(row=>!row.archived&&(linkedHistory?row.id==='B5':data.kind==='plan'&&row.id===input.from))
  const toPlan=state.plan.campaigns.find(row=>!row.archived&&(linkedHistory?row.id==='B3':data.kind==='plan'&&row.id===input.to))
  const posted=fromPlan?total(state.plan.ledger.filter(row=>row.campaign===fromPlan.id).map(row=>row.amount)):0
  const available=fromPlan&&toPlan?Math.max(0,Math.min(fromPlan.budget-Math.max(fromPlan.min??0,posted+(fromPlan.committed??0)),(toPlan.max??state.plan.cap)-toPlan.budget)):null
  const headroom=Math.max(0,capacity-(values.verified_visitors??values.reported_visitors??0))
  return {from:left.name,to:right.name,amount,raw,projectedGain:Math.min(headroom,raw),available,feasible:available===null?null:amount<=available,fromCost:left.cpa,toCost:right.cpa,assumptions:['Observed average CPA is a constant marginal-efficiency proxy for this scenario.','Attributed outcome comparisons are observational.'],sensitivity:[.8,1,1.2].map(multiplier=>({recipientEfficiencyMultiplier:multiplier,raw:amount*(multiplier*rightEfficiency-leftEfficiency)}))}
}
export function optimize(input:Input) {
  const budget=whole(input.budget,'Budget'),capacity=whole(input.capacity,'Capacity',1)
  if(!Array.isArray(input.channels)||!input.channels.length||input.channels.length>15)fail('Provide one to 15 channel assumptions')
  const channels=(input.channels as Input[]).map(row=>{
    const floor=Math.max(whole(row.min??0,'Minimum allocation'),whole(row.commitments??0,'Posted spend and commitments'))
    const max=whole(row.max,'Maximum allocation')
    return {id:text(row.id,'Channel ID',80),floor,max,efficiency:bounded(row.efficiency,'Marginal visitors per INR',0,1000),baseline:whole(row.baseline??floor,'Baseline allocation')}
  })
  if(new Set(channels.map((row:Input)=>row.id)).size!==channels.length)fail('Channel IDs must be unique')
  if(channels.some((row:Input)=>row.floor>row.max)||total(channels.map((row:Input)=>row.floor))>budget)return {feasible:false,reason:'Minimum allocations or commitments exceed channel bounds or the cap.'}
  const allocations=channels.map(row=>({...row,amount:row.floor})).sort((a,b)=>b.efficiency-a.efficiency)
  let remaining=budget-total(allocations.map((row:Input)=>row.amount))
  let projected=total(allocations.map((row:Input)=>row.amount*row.efficiency))
  for(const row of allocations){
    const needed=row.efficiency>0?Math.max(0,Math.ceil((capacity-projected)/row.efficiency)):0
    const amount=Math.min(remaining,row.max-row.amount,needed)
    row.amount+=amount
    remaining-=amount
    projected+=amount*row.efficiency
  }
  const baseline=total(channels.map((row:Input)=>row.baseline*row.efficiency))
  return {feasible:true,allocations,raw:projected,projected:Math.min(capacity,projected),baseline:Math.min(capacity,baseline),remaining,assumptions:['Linear user-entered marginal responses. Channel visitor contributions must be disjoint.','Allocate to the highest marginal return first, subject to floors, upper limits, total cap and capacity.'],sensitivity:[.8,1,1.2].map(factor=>({responseFactor:factor,visitors:Math.min(capacity,projected*factor)}))}
}
const thresholds:Record<string,Input>={B1:{sample:50,scaleRate:.2,stopRate:.1,scaleCost:80,stopCost:120},B2:{sample:50,scaleLift:.1,stopLift:.05},B3:{sample:2,scaleRegs:25,stopRegs:15},B4:{sample:5,scaleAcceptance:.3,stopAcceptance:.15,scaleConsent:.8,stopConsent:.6},B5:{sample:50,scaleCost:120,stopCost:180}}
function wilson(rate:number,sample:number){
  const z=1.959963984540054,adjustment=z*z/sample
  const center=(rate+adjustment/2)/(1+adjustment)
  const width=z*Math.sqrt((rate*(1-rate)+adjustment/4)/sample)/(1+adjustment)
  return [Math.max(0,center-width),Math.min(1,center+width)]
}
export function experiment(id:string,input:Input={}) {
  const defaults=thresholds[id]??thresholds.B2, limits={...defaults,...input.thresholds}
  const a=input.control,b=input.treatment
  const control=a?ratio(a.converted,a.eligible):null,treatment=b?ratio(b.converted,b.eligible):null
  const lift=control===null||treatment===null?null:treatment-control
  const relative=lift===null?null:ratio(lift,control)
  let interval:{low:number,high:number}|null=null
  if(control!==null&&treatment!==null&&lift!==null&&input.assignment==='randomized'&&input.mature===true&&input.independent===true&&
    Number.isSafeInteger(a.eligible)&&Number.isSafeInteger(b.eligible)&&a.eligible>0&&b.eligible>0&&control>=0&&control<=1&&treatment>=0&&treatment<=1){
    const [cl,ch]=wilson(control,a.eligible),[tl,th]=wilson(treatment,b.eligible)
    interval={low:lift-Math.hypot(treatment-tl,ch-control),high:lift+Math.hypot(th-treatment,control-cl)}
  }
  const controlCost=numeric(input.controlCost),treatmentCost=numeric(input.treatmentCost)
  const marginalCpa=interval&&interval.low>0&&input.outcome==='verified_visitors'&&controlCost!==null&&treatmentCost!==null?
    (treatmentCost-controlCost*b.eligible/a.eligible)/(lift!*b.eligible):null
  let gate='insufficient evidence',reason='The required observations or minimum sample are missing.'
  const set=(decision:string,why:string)=>{gate=decision;reason=why}
  if(input.hardStop===true||(id==='B4'&&((input.consent!=null&&input.consent<limits.stopConsent)||input.supervision===false)))set('stop','A hard guardrail was breached.')
  else if(id==='B1'&&input.eligible>=limits.sample&&input.rate!=null&&input.cpa!=null){
    if(input.rate<limits.stopRate||input.cpa>limits.stopCost)set('stop','Referral rate or projected CPA crossed its stop threshold.')
    else if(input.rate>=limits.scaleRate&&input.cpa<=limits.scaleCost)set('scale','Referral rate and projected CPA meet their scale thresholds.')
    else set('change','Revise the incentive and test again.')
  }else if(id==='B3'&&input.weeks>=limits.sample&&input.regsPerClub!=null){
    if(input.regsPerClub<limits.stopRegs)set('stop','Confirmed registrations per active club are below the pause threshold.')
    else if(input.regsPerClub>=limits.scaleRegs)set('scale','Confirmed registrations per active club meet the threshold.')
    else set('change','Revise the club outreach process.')
  }else if(id==='B4'&&input.eligible>=limits.sample&&input.acceptance!=null&&input.consent!=null&&input.supervision===true){
    if(input.acceptance<limits.stopAcceptance)set('stop','School acceptance is below the pause threshold.')
    else if(input.acceptance>=limits.scaleAcceptance&&input.consent>=limits.scaleConsent)set('scale','Acceptance, consent and supervision meet the guardrails.')
    else set('change','Revise the school and guardian outreach process.')
  }else if(id==='B5'&&input.eligible>=limits.sample&&input.cpa!=null){
    if(input.cpa>limits.stopCost)set('stop','Projected CPA exceeds the stop threshold.')
    else if(input.cpa<=limits.scaleCost)set('scale','Minimally sampled projected CPA meets the scale threshold.')
    else set('change','Revise targeting before increasing spend.')
  }else if(lift!==null&&a.eligible>=limits.sample&&b.eligible>=limits.sample&&input.assignment==='randomized'&&input.mature===true){
    if(lift+1e-12>=limits.scaleLift)set('scale','Observed lift meets the illustrative scale threshold.')
    else if(lift+1e-12<limits.stopLift)set('stop','Observed lift is below the paid add-on threshold.')
    else set('change','Refine the treatment before re-testing.')
  }
  return {control,treatment,lift,relative,interval,marginalCpa,gate,reason,limits,sample:{control:a?.eligible??null,treatment:b?.eligible??null},assignment:input.assignment??'unspecified',interpretation:'A decision threshold is separate from statistical significance.'}
}
export function saveExperiment(session:Identity,input:Input) {
  permit(session,'growth_lead','data_analyst','campaign_manager','operations_lead')
  return mutate(session,state=>{
    planOnly(state)
    const id=text(input.id,'Campaign ID'),campaign=state.plan.campaigns.find(row=>row.id===id&&!row.archived)
    if(!campaign)fail('Campaign unavailable',404)
    if(session.actor==='campaign_manager'&&campaign.owner!==session.actor)fail('Campaign is not assigned to you',403)
    const start=date(input.start,'Experiment start',true),end=date(input.end,'Experiment end',true)
    if(start&&end&&end<start)fail('Experiment end must follow its start')
    const arm=(prefix:string)=>{
      if(input[prefix+'Eligible']===''||input[prefix+'Eligible']==null)return undefined
      const eligible=whole(input[prefix+'Eligible'],'Eligible sample',1)
      return {eligible,converted:whole(input[prefix+'Converted'],'Conversions',0,eligible)}
    }
    const optional=(key:string,max:number)=>input[key]==null||input[key]===''?undefined:bounded(input[key],key,0,max)
    const limits:Input={}
    for(const key of Object.keys(thresholds[id]??thresholds.B2))if(input[key]!==''&&input[key]!=null)limits[key]=key==='sample'?whole(input[key],'Minimum sample',1):bounded(input[key],key,0,/Rate|Lift|Acceptance|Consent/.test(key)?1:100_000)
    const after={id,hypothesis:text(input.hypothesis,'Experiment hypothesis',400),owner:campaign.owner,start,end,assignment:input.assignment==='randomized'?'randomized':'observational',
      mature:input.mature==='yes',independent:input.independent==='yes',hardStop:input.hardStop==='yes',supervision:input.supervision==='yes'?true:input.supervision==='no'?false:undefined,control:arm('control'),treatment:arm('treatment'),
      eligible:optional('eligible',1e8),rate:optional('rate',1),cpa:optional('cpa',1e8),weeks:optional('weeks',52),regsPerClub:optional('regsPerClub',1e8),
      acceptance:optional('acceptance',1),consent:optional('consent',1),thresholds:limits,
      outcome:input.outcome==='verified_visitors'?'verified_visitors':'other',controlCost:optional('controlCost',1e8),treatmentCost:optional('treatmentCost',1e8)}
    const before=state.plan.experiments[id]??null
    state.plan.experiments[id]=after
    audit(state,session,'experiment.save',before,after)
    return {record:after,decision:experiment(id,after)}
  })
}
