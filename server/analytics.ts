
import { fail, instant, loadSource, mappedRows, mappingRoles, numeric, prepareSource, reportedDate, sha, type Row, type Scalar, type Table } from './ingestion.ts'
import { findDataset, readUpload } from './datasets.ts'
import type { Dataset, Identity, Workspace } from './db.ts'
import {metricRegistry} from './metric-registry.ts'
import {campaignMix, importQuality, marketingEfficiency, personMetrics, planMetrics, registrationCadence} from './metric-details.ts'
import {dashboardCharts} from './dashboard.ts'

export const source = loadSource()
export const ratio = (a:number|null,b:number|null) => a===null||b===null||b===0?null:a/b
export const total = (values:number[]) => values.reduce((a,b)=>a+b,0)
export type Scope = {asOf?:string,from?:string,campaign?:string,track?:string}
type Values = Record<string,number|null>
export type Channel = {id:string,name:string,spend:number|null,reach:number|null,registrations:number|null,visitors:number|null,cpa:number|null,cpr:number|null,showRate:number|null,identified?:number,registrationConversion?:number|null,impressions?:number|null,clicks?:number|null}
type Point = {day:string,registrations:number|null,visitors:number|null,spend:number|null,goal?:number|null,metrics?:Values}
function reportedTrendMetrics({registrations,visitors,spend}:Pick<Point,'registrations'|'visitors'|'spend'>):Values {
  return {reported_registrations:registrations,reported_visitors:visitors,net_spend_inr:spend,cpa:ratio(spend,visitors),cpr:ratio(spend,registrations)}
}
type CampaignOption={id:string,name:string,start:string|null,end:string|null}
function addCampaignDate(campaign:CampaignOption|undefined,date:string|null){
  if(!campaign||!date)return
  if(!campaign.start||date<campaign.start)campaign.start=date
  if(!campaign.end||date>campaign.end)campaign.end=date
}
const campaignOption=(id:string,name:string):CampaignOption=>({id,name,start:null,end:null})
const day = 86400000
const iso = (value:number)=>new Date(value+19800000).toISOString().slice(0,10)
const validDay = (value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(instant(value))
const sourceTimestamps=new Map<string,number>()
for(const rows of Object.values(source.rows))for(const row of rows)for(const key of ['first_seen_at','registered_at','occurred_at','effective_at','created_at','activity_date']){
  const value=row[key]
  if(typeof value==='string'&&!sourceTimestamps.has(value))sourceTimestamps.set(value,instant(value))
}
const workbooksTimes=new WeakMap<Record<string,Row[]>,Map<string,number>>([[source.rows,sourceTimestamps]])

export function historical(tables:Record<string,Row[]>,scope:Scope={},adjustments:Record<string,number>={},completedShowUp=false,details:boolean|'trend'=false) {
  const timestamps=workbooksTimes.get(tables)??new Map<string,number>()
  workbooksTimes.set(tables,timestamps)
  const sourceTime=(value:Scalar)=>{
    if(typeof value!=='string')return NaN
    const cached=timestamps.get(value)
    if(cached!==undefined)return cached
    const time=instant(value)
    timestamps.set(value,time)
    return time
  }
  const {people=[],registrations=[],registration_history:history=[],checkins=[],campaign_daily:marketing=[],targets=[],event=[],campaigns=[],lead_interactions:interactions=[]}=tables
  const coverage={start:String(event[0]?.history_start??'2025-01-15'),end:String(event[0]?.history_end??'2025-04-20')}
  const asOf=scope.asOf||coverage.end, from=scope.from||undefined
  if(!validDay(asOf)||(from&&(!validDay(from)||from>asOf))) fail('Choose a valid historical date range')
  const cutoff=instant(asOf)+day, start=from?instant(from):-Infinity
  const eligible=(value:Scalar)=>sourceTime(value)<cutoff
  const inRange=(value:Scalar)=>eligible(value)&&sourceTime(value)>=start
  const matches=(row:Row,field='campaign_id',campaign=scope.campaign)=>!campaign||(row[field]||'unattributed')===campaign
  const external=new Map(people.filter(row=>row.person_type==='external'&&eligible(row.first_seen_at)).map(row=>[row.person_id,row]))
  const first=(rows:Row[],time:string,id:string)=>{
    const result=new Map<Scalar,Row>()
    for(const row of rows) {
      const prior=result.get(row.person_id)
      if(!prior||sourceTime(row[time])<sourceTime(prior[time])||(sourceTime(row[time])===sourceTime(prior[time])&&String(row[id])<String(prior[id]))) result.set(row.person_id,row)
    }
    return result
  }
  const allRegs=registrations.filter(row=>external.has(row.person_id)&&eligible(row.registered_at))
  const byRegistration=new Map(allRegs.map(row=>[row.registration_id,row]))
  const firstRegs=first(allRegs,'registered_at','registration_id')
  const latest=new Map<Scalar,Row>()
  for(const row of history) if(byRegistration.has(row.registration_id)&&eligible(row.effective_at)) {
    const prior=latest.get(row.registration_id)
    if(!prior||sourceTime(row.effective_at)>sourceTime(prior.effective_at)) latest.set(row.registration_id,row)
  }
  const eventStart=instant(event[0]?.event_starts_at??'2025-04-12T10:00:00')
  const eventEnd=instant(event[0]?.event_ends_at??'2025-04-13T20:00:00')
  const showUpAvailable=cutoff>(completedShowUp?eventEnd:eventStart)
  const admissions=checkins.filter(row=>row.result==='admitted'&&row.verification==='verified'&&external.has(row.person_id)&&eligible(row.occurred_at)&&sourceTime(row.occurred_at)>=eventStart&&sourceTime(row.occurred_at)<=eventEnd)
  const firstVisits=first(admissions,'occurred_at','event_id')
  const channel=(id?:string)=>{
    const rows=marketing.filter(row=>inRange(row.activity_date)&&(!id||matches(row,'campaign_id',id)))
    const sum=(key:string)=>total(rows.map(row=>Number(row[key]??0)))
    const overlay=asOf>=coverage.end&&(!from||from<=coverage.end)?id?adjustments[id]??0:total(Object.values(adjustments)):0
    return {spend:sum('marketing_spend_inr')+overlay,reach:sum('reported_reach'),impressions:sum('impressions'),clicks:sum('clicks'),sessions:sum('landing_page_sessions'),starts:sum('registration_starts'),rows}
  }
  const activity=channel(scope.campaign)
  const peopleSet=new Set([...external].filter(([,row])=>matches(row,'first_campaign_id')&&inRange(row.first_seen_at)).map(([id])=>id))
  const regs=[...firstRegs].filter(([,row])=>matches(row)&&inRange(row.registered_at)).map(([id])=>id)
  const visits=[...firstVisits].filter(([,row])=>matches(row)&&inRange(row.occurred_at)).map(([id])=>id)
  const cohort=regs.filter(id=>peopleSet.has(id))
  const statusSets=new Map<Scalar,Set<Scalar>>()
  for(const [id,row] of latest) {
    const person=byRegistration.get(id)!.person_id
    const set=statusSets.get(person)??new Set()
    set.add(row.status)
    statusSets.set(person,set)
  }
  const statuses:Record<string,number>={confirmed:0,waitlisted:0,interested:0,cancelled:0,unknown:0}
  for(const id of regs) statuses[['confirmed','waitlisted','interested','cancelled'].find(status=>statusSets.get(id)?.has(status))??'unknown']++
  const target=targets.filter(row=>eligible(row.effective_at)).sort((a,b)=>instant(b.effective_at)-instant(a.effective_at))[0]
  const goal=(key:string)=>target?Number(target[key]):null
  const regVisitors=regs.filter(id=>firstVisits.has(id)).length
  const walkIns=visits.filter(id=>!firstRegs.has(id)).length
  const values:Values={
    external_people:peopleSet.size,registered_people:regs.length,confirmed_people:statuses.confirmed,
    engaged_people:new Set(interactions.filter(row=>peopleSet.has(row.person_id)&&inRange(row.occurred_at)&&matches(row)&&['page_visit','brochure_download','registration_start','event_question_submitted','nurture_email_clicked'].includes(String(row.event_type))).map(row=>row.person_id)).size,
    verified_visitors:visits.length,registered_visitors:regVisitors,walk_ins:walkIns,walk_in_share:ratio(walkIns,visits.length),
    eligible_admission_events:admissions.filter(row=>matches(row)&&inRange(row.occurred_at)).length,
    net_spend_inr:activity.spend,reported_reach:activity.reach,impressions:activity.impressions,clicks:activity.clicks,sessions:activity.sessions,form_starts:activity.starts,
    people_goal:goal('identified_external_people_goal'),registration_goal:goal('registration_goal'),visitor_goal:goal('unique_external_visitors_goal'),budget_inr:goal('marketing_budget_inr'),
    strict_showup_rate:showUpAvailable?ratio(regVisitors,regs.length):null,gross_visitor_yield:ratio(visits.length,regs.length),
    cpa:scope.campaign==='unattributed'?null:ratio(activity.spend,visits.length),cpr:ratio(activity.spend,regs.length),ctr:ratio(activity.clicks,activity.impressions),identified_conversion:ratio(cohort.length,peopleSet.size)
  }
  values.budget_remaining=values.budget_inr===null?null:values.budget_inr-activity.spend
  values.budget_utilization=ratio(activity.spend,values.budget_inr)
  values.visitor_attainment=ratio(visits.length,values.visitor_goal)
  values.people_attainment=ratio(peopleSet.size,values.people_goal)
  values.registration_attainment=ratio(regs.length,values.registration_goal)
  const byCampaign:Channel[]=[...campaigns.filter(row=>eligible(row.created_at)).map(row=>({id:String(row.campaign_id),name:String(row.campaign_name)})),{id:'unattributed',name:'Unattributed'}].filter(row=>!scope.campaign||row.id===scope.campaign).map(({id,name})=>{
    const {spend,reach,impressions,clicks}=channel(id)
    const reg=[...firstRegs].filter(([,row])=>matches(row,'campaign_id',id)&&inRange(row.registered_at)).map(([person])=>person)
    const identified=[...external].filter(([,row])=>matches(row,'first_campaign_id',id)&&inRange(row.first_seen_at))
    const registeredIds=new Set(reg)
    const registeredCohort=identified.filter(([person])=>registeredIds.has(person)).length
    const visitors=[...firstVisits.values()].filter(row=>matches(row,'campaign_id',id)&&inRange(row.occurred_at)).length
    return {id,name,spend:id==='unattributed'&&spend===0?null:spend,reach,identified:identified.length,registrationConversion:ratio(registeredCohort,identified.length),registrations:reg.length,visitors,cpa:id==='unattributed'?null:ratio(spend,visitors),cpr:ratio(spend,reg.length),showRate:showUpAvailable?ratio(reg.filter(person=>firstVisits.has(person)).length,reg.length):null,impressions,clicks}
  })
  const funnel=[{name:'Identified external',value:peopleSet.size},{name:'Registered in cohort',value:cohort.length},{name:'Registered and attended',value:cohort.filter(id=>firstVisits.has(id)).length}]
  const cohortMap=new Map<string,{week:string,campaign:string,registered:number,attended:number}>()
  for(const id of regs){
    const row=firstRegs.get(id)!
    const timestamp=sourceTime(row.registered_at)+19800000
    const weekday=new Date(timestamp).getUTCDay()
    const week=new Date(timestamp-((weekday+6)%7)*day).toISOString().slice(0,10)
    const campaign=String(row.campaign_id??'unattributed')
    const key=week+' '+campaign
    const group=cohortMap.get(key)??{week,campaign,registered:0,attended:0}
    group.registered++
    if(firstVisits.has(id))group.attended++
    cohortMap.set(key,group)
  }
  const covered=asOf>=coverage.start&&asOf<=coverage.end&&(!from||from>=coverage.start)
  const firstDay=instant(from||coverage.start)
  const attempts=details&&covered?checkins.filter(row=>{
    const at=sourceTime(row.occurred_at)
    return at>=eventStart&&at<=eventEnd&&inRange(row.occurred_at)&&matches(row)&&external.has(row.person_id)
  }):[]
  const person=details===true&&covered?personMetrics({cohort:peopleSet,regs,firstRegs,external,latest,histories:history,interactions,attempts,admissions,firstVisits,statuses,
    range:inRange,matches,time:sourceTime,cutoff,values}):null
  if(details&&covered){
    const registrationTimes=regs.map(id=>sourceTime(firstRegs.get(id)!.registered_at))
    let last=registrationTimes.reduce((latest,at)=>Math.max(latest,at),-Infinity)
    for(const row of attempts)last=Math.max(last,sourceTime(row.occurred_at))
    for(const row of activity.rows)last=Math.max(last,sourceTime(row.activity_date))
    Object.assign(values,registrationCadence(registrationTimes,cutoff,firstDay),{
      burn_rate:activity.spend/((cutoff-firstDay)/day),
      data_freshness_days:Number.isFinite(last)?(instant(asOf)-instant(iso(last)))/day:null
    })
  }
  if(details==='trend'&&covered){
    Object.assign(values,marketingEfficiency(values),{
      signup_dropoff:peopleSet.size-cohort.length,confirmation_rate:ratio(statuses.confirmed,regs.length),
      registration_pace:ratio(regs.length,(cutoff-firstDay)/day),repeat_admissions:values.eligible_admission_events!-visits.length,
      verification_rate:ratio(values.eligible_admission_events,attempts.length),admission_exceptions:attempts.length-values.eligible_admission_events!
    })
  }
  if(person){
    const days=(cutoff-firstDay)/day
    const allSpend=scope.campaign?channel().spend:activity.spend
    const allRegsCount=[...firstRegs.values()].filter(row=>inRange(row.registered_at)).length
    const allVisitors=[...firstVisits.values()].filter(row=>inRange(row.occurred_at)).length
    const allCpa=ratio(allSpend,allVisitors)
    const burn=values.burn_rate
    const whole=!from&&!scope.campaign
    const variance=whole&&values.visitor_goal!==null?visits.length-values.visitor_goal:null
    Object.assign(values,person.values,marketingEfficiency(values),campaignMix(
      {spend:activity.spend,registrations:regs.length,visitors:visits.length,cpa:values.cpa},
      {spend:allSpend,registrations:allRegsCount,visitors:allVisitors,cpa:allCpa}),{
      signup_dropoff:peopleSet.size-cohort.length,attendance_dropoff:cutoff>eventEnd?regs.length-regVisitors:null,
      visitor_target_variance:variance,visitor_gap:variance===null?null:Math.max(0,-variance),
      posted_credits:total(activity.rows.map(row=>Math.max(0,-Number(row.marketing_spend_inr)))),
      posted_debits:total(activity.rows.map(row=>Math.max(0,Number(row.marketing_spend_inr)))),
      registration_pace:ratio(regs.length,days),
      budget_runway:whole&&burn!==null&&burn>0&&values.budget_remaining!==null?Math.max(0,values.budget_remaining)/burn:null,
      projected_spend:whole&&burn!==null&&cutoff<=eventEnd?activity.spend+burn*(instant(iso(eventEnd))-instant(asOf))/day:null,
      required_showup:whole&&values.visitor_goal!==null?ratio(Math.max(0,values.visitor_goal-walkIns),regs.length):null
    })
  }
  const notices=['Reported reach can count the same person across multiple platform days.','Show-up uses the registration cohort. Visitor CPA uses first verified admission attribution.']
  if(completedShowUp)notices.push('Identified external people can include walk-ins first recorded at arrival. The identified funnel represents the selected cutoff, not just pre-event acquisition.')
  if(completedShowUp&&!showUpAvailable)notices.push('Final registered show-up becomes available after the event closes. Attendance counts reflect observed admissions through the selected cutoff.')
  if(activity.spend<0)notices.push('Net credits exceed debits in this scope. A negative cost ratio reflects credits.')
  if(from) notices.push('Interval totals count first eligible records in the range. Show-up follows the registration cohort through the cutoff.')
  if(scope.campaign) notices.push('Targets belong to the whole event.')
  if(!covered) {
    notices.push('Selected dates fall outside source coverage.')
    for(const key of Object.keys(values)) values[key]=null
  }
  const cohorts=covered?[...cohortMap.values()].sort((a,b)=>a.week.localeCompare(b.week)).map(row=>({...row,rate:showUpAvailable?ratio(row.attended,row.registered):null})):[]
  const targetVersion=covered&&target?{label:String(target.target_version),effectiveAt:String(target.effective_at)}:null
  return {values,byCampaign:covered?byCampaign:[],funnel:covered?funnel:[],statuses:covered?statuses:{},cohorts,coverage,scope:{asOf,from,campaign:scope.campaign},notices,targetVersion,breakdowns:person?.breakdowns??{}}
}


export function weeklyRegistrationCohorts(cohorts:ReturnType<typeof historical>['cohorts']) {
  const weeks=new Map<string,{week:string,registrations:number,attended:number|null}>()
  for(const row of cohorts){
    const week=weeks.get(row.week)??{week:row.week,registrations:0,attended:row.rate===null?null:0}
    week.registrations+=row.registered
    if(week.attended!==null)week.attended+=row.attended
    weeks.set(row.week,week)
  }
  return [...weeks.values()].map(row=>({...row,showRate:row.attended===null?null:ratio(row.attended,row.registrations)}))
}

export async function uploadTable(session:Identity,dataset:Dataset,name=dataset.mapping.table) {
  const {tables}=await readUpload(session,dataset.hash)
  if(!Object.hasOwn(tables,name)) fail('Unknown table')
  const table=tables[name], edits=dataset.edits??{}
  return name===dataset.mapping.table?{...table,rows:table.rows.map((row,i)=>({...row,...edits[table.rowNumbers[i]]}))}:table
}
function reportAggregate(rows:Row[],mapping:Dataset['mapping']) {
  const sum=(role:string)=>{
    const field=mapping.fields[role]
    if(!field||!rows.length) return null
    const values=rows.map(row=>numeric(row[field]))
    return values.includes(null)?null:total(values as number[])
  }
  const spend=sum('spend'),visitors=sum('visitors'),registrations=sum('registrations'),reach=sum('reach')
  return {spend,visitors,registrations,reach,impressions:sum('impressions'),clicks:sum('clicks'),sessions:sum('sessions'),form_starts:sum('form_starts'),cpa:ratio(spend,visitors),cpr:ratio(spend,registrations),showRate:null}
}
const trackKey=(row:Row,field:string)=>String(row[field]??'').trim()
function uploadMatches(row:Row,mapping:Dataset['mapping'],scope:Scope){
  const date=reportedDate(row[mapping.fields.date],mapping.timezone)
  return (!mapping.fields.date||Boolean(date&&(!scope.asOf||date<=scope.asOf)&&(!scope.from||date>=scope.from)))&&
    (!scope.campaign||!mapping.fields.group||String(row[mapping.fields.group]??'Unattributed')===scope.campaign)&&
    (!scope.track||Boolean(mapping.fields.track)&&trackKey(row,mapping.fields.track)===scope.track)
}
export function scopedUploadTable(table:Table,dataset:Dataset,scope:Scope){
  const selected=new Set(mappedRows(table,dataset.mapping.key).rows.filter(row=>uploadMatches(row,dataset.mapping,scope)))
  return {...table,rows:table.rows.filter(row=>selected.has(row)),rowNumbers:table.rowNumbers.filter((_,index)=>selected.has(table.rows[index]))}
}
function aggregateUpload(dataset:Dataset,table:Table,scope:Scope) {
  const mapping=dataset.mapping, fields=mapping.fields
  const prepared=mappedRows(table,mapping.key)
  const days=new Map<string,Row[]>()
  const campaignOptions=new Map<string,CampaignOption>()
  for(const row of prepared.rows) {
    const date=reportedDate(row[fields.date],mapping.timezone)
    if(fields.group){
      const name=String(row[fields.group]??'Unattributed')
      const item=campaignOptions.get(name)??campaignOption(name,name)
      campaignOptions.set(name,item)
      addCampaignDate(item,date)
    }
    if(!date)continue
    const group=days.get(date)??[]
    group.push(row)
    days.set(date,group)
  }
  const dates=[...days.keys()].sort(), asOf=scope.asOf||dates.at(-1), from=scope.from||undefined
  if((asOf&&!validDay(asOf))||(from&&(!validDay(from)||!asOf||from>asOf))) fail('Choose a valid reporting interval')
  const inDate=(date:string)=>!fields.date||Boolean(date&&(!asOf||date<=asOf)&&(!from||date>=from))
  const inGroup=(row:Row)=>(!scope.campaign||String(row[fields.group]??'Unattributed')===scope.campaign)&&(!scope.track||trackKey(row,fields.track)===scope.track)
  const rows=prepared.rows.filter(row=>uploadMatches(row,mapping,{...scope,asOf,from}))
  const groups=new Map<string,Row[]>()
  if(fields.group) for(const row of rows) {
    const name=String(row[fields.group]??'Unattributed'), group=groups.get(name)??[]
    group.push(row)
    groups.set(name,group)
  }
  const val=reportAggregate(rows,mapping)
  const unfiltered=scope.campaign?reportAggregate(prepared.rows.filter(row=>uploadMatches(row,mapping,{...scope,asOf,from,campaign:undefined})),mapping):val
  const tracks=new Map<string,Row[]>()
  if(fields.track)for(const row of rows){
    const key=trackKey(row,fields.track)
    const group=tracks.get(key)??[]
    group.push(row)
    tracks.set(key,group)
  }
  const trackRows=[...tracks].map(([id,group])=>({id,name:id||'Unspecified (missing)',...reportAggregate(group,mapping)}))
  const trackOptions=fields.track?[...new Set(prepared.rows.map(row=>trackKey(row,fields.track)).filter(Boolean))].sort().slice(0,200):[]
  const values={reported_registrations:val.registrations,reported_visitors:val.visitors,net_spend_inr:val.spend,reported_reach:val.reach,
    impressions:val.impressions,clicks:val.clicks,sessions:val.sessions,form_starts:val.form_starts,ctr:ratio(val.clicks,val.impressions),cpa:val.cpa,cpr:val.cpr,
    ...campaignMix(val,unfiltered),
    track_visitors:fields.track?val.visitors:null,track_registrations:fields.track?val.registrations:null,
    data_freshness_days:asOf&&fields.date&&rows.length?(instant(asOf)-Math.max(...dates.filter(date=>inDate(date)&&days.get(date)!.some(inGroup)).map(date=>instant(date))))/day:null,
    strict_showup_rate:null,verified_visitors:null}
  return {
    values:{...values,...marketingEfficiency(values)},trackRows,trackOptions,
    byCampaign:[...groups].slice(0,200).map(([name,group])=>({id:name,name,...reportAggregate(group,mapping)})),campaignOptions:[...campaignOptions.values()].slice(0,200),
    campaignGroupCount:groups.size,
    funnel:[],statuses:{},coverage:{start:dates[0]??null,end:dates.at(-1)??null},scope:{asOf,from,campaign:scope.campaign,track:scope.track},
    notices:[mapping.grain==='generic'?'Use the Data Workspace to explore this table with typed aggregates.':'Reported counts lack the identity records needed for verified unique visitors or strict show-up.',
      ...(!fields.visitors?['Reported visitors and cost per visitor need an additive visitor-count mapping.']:[]),
      ...(prepared.conflicts.length?[prepared.conflicts.length+' keys quarantined.']:[])],
    series:dates.filter(inDate).slice(-120).map(day=>{
      const point=reportAggregate(days.get(day)!.filter(inGroup),mapping)
      return {day,...point,metrics:{...reportedTrendMetrics(point),ctr:ratio(point.clicks,point.impressions),data_freshness_days:point.spend===null&&point.registrations===null&&point.visitors===null?null:0}}
    })
  }
}
function planAnalytics(state:Workspace,scope:Scope) {
  const plan=state.plan
  const latest=plan.goals.filter(goal=>!scope.asOf||goal.effective<=scope.asOf).sort((a,b)=>b.effective.localeCompare(a.effective))[0]
  const scoped=(row:Record<string,any>)=>(!scope.asOf||row.date<=scope.asOf)&&(!scope.from||row.date>=scope.from)
  const campaigns=plan.campaigns.filter(row=>!row.archived&&(!scope.campaign||row.id===scope.campaign))
  const campaignOptions=plan.campaigns.filter(row=>!row.archived).map(row=>{
    const item=campaignOption(row.id,row.title)
    for(const date of [row.start,row.end,...plan.observations.filter(entry=>entry.campaign===row.id).map(entry=>entry.date),...plan.ledger.filter(entry=>entry.campaign===row.id).map(entry=>entry.date)])addCampaignDate(item,date)
    return item
  })
  const byCampaign:Channel[]=campaigns.map(row=>{
    const observations=plan.observations.filter(item=>item.campaign===row.id&&scoped(item))
    const registrations=observations.length?total(observations.map(row=>row.registrations)):null
    const visitors=observations.length?total(observations.map(row=>row.visitors)):null
    const spend=total(plan.ledger.filter(item=>item.campaign===row.id&&scoped(item)).map(item=>item.amount))
    return {id:row.id,name:row.title,spend,registrations,visitors,reach:null,showRate:null,cpa:ratio(spend,visitors),cpr:ratio(spend,registrations)}
  })
  const observed=(key:'registrations'|'visitors')=>byCampaign.some(row=>row[key]!==null)?total(byCampaign.map(row=>row[key]??0)):null
  const ledger=plan.ledger.filter(scoped).filter(row=>!scope.campaign||row.campaign===scope.campaign)
  const observations=plan.observations.filter(scoped).filter(row=>!scope.campaign||row.campaign===scope.campaign)
  const spend=total(ledger.map(row=>row.amount))
  const selected=campaigns[0]
  const campaignTarget=scope.campaign&&!scope.from&&(!scope.asOf||selected?.visitorTargetEffective&&selected.visitorTargetEffective<=scope.asOf)?selected?.visitorTarget??null:null
  const visitors=observed('visitors'),registrations=observed('registrations')
  const allObservations=plan.observations.filter(scoped)
  const allSpend=total(plan.ledger.filter(scoped).map(row=>row.amount))
  const allVisitors=allObservations.length?total(allObservations.map(row=>row.visitors)):null
  const allRegistrations=allObservations.length?total(allObservations.map(row=>row.registrations)):null
  const cpa=ratio(spend,visitors)
  const series=[...new Set([...ledger,...observations].map(row=>row.date))].sort().map(day=>{
    const eligible=observations.filter(row=>row.date<=day)
    const point={day,registrations:eligible.length?total(eligible.map(row=>row.registrations)):null,
      visitors:eligible.length?total(eligible.map(row=>row.visitors)):null,spend:total(ledger.filter(row=>row.date<=day).map(row=>row.amount))}
    return {...point,metrics:reportedTrendMetrics(point)}
  })
  return {values:{net_spend_inr:spend,budget_inr:latest?.cap??plan.cap,budget_remaining:(latest?.cap??plan.cap)-spend,plan_allocated:total(campaigns.map(row=>row.budget)),capacity:latest?.capacity??plan.capacity,registration_goal:latest?.registrations??plan.defaults?.base.registrations??null,visitor_goal:latest?.visitors??plan.defaults?.base.visitors??null,reported_registrations:registrations,reported_visitors:visitors,cpa,cpr:ratio(spend,registrations),
    ...campaignMix({spend,visitors,registrations,cpa},{spend:allSpend,visitors:allVisitors,registrations:allRegistrations,cpa:ratio(allSpend,allVisitors)}),
    campaign_target_variance:campaignTarget===null||visitors===null?null:visitors-campaignTarget},
    byCampaign,campaignOptions,series,funnel:[],statuses:{},scope,coverage:{start:null,end:null},notices:['Simulation workspace. Reported results require recorded observations.']}
}
function historicalCampaignOptions(rows:Record<string,Row[]>,adjustments:Record<string,number>|undefined,end:string){
  const options=new Map(rows.campaigns.map(row=>[String(row.campaign_id),campaignOption(String(row.campaign_id),String(row.campaign_name))]))
  options.set('unattributed',campaignOption('unattributed','Unattributed'))
  for(const [table,date] of [[rows.campaign_daily,'activity_date'],[rows.registrations,'registered_at'],[rows.checkins,'occurred_at']] as const){
    for(const row of table){
      if(table===rows.checkins&&(row.result!=='admitted'||row.verification!=='verified'))continue
      const time=instant(row[date])
      if(Number.isFinite(time))addCampaignDate(options.get(String(row.campaign_id||'unattributed')),iso(time))
    }
  }
  for(const [id,amount] of Object.entries(adjustments??{}))if(amount)addCampaignDate(options.get(id),end)
  return [...options.values()]
}
export async function attendeeRows(session:Identity,dataset:Dataset) {
  return prepareSource((await readUpload(session,dataset.hash)).tables,true).rows
}
export async function snapshot(session:Identity,state:Workspace,id:string,scope:Scope={},includeSeries=true) {
  if(!scope||typeof scope!=='object'||Array.isArray(scope)||
    ['asOf','from'].some(key=>{const value=scope[key as keyof Scope];return value!==undefined&&value!==''&&(typeof value!=='string'||!validDay(value))})||
    (scope.campaign!==undefined&&(typeof scope.campaign!=='string'||scope.campaign.length>160))||
    (scope.track!==undefined&&(typeof scope.track!=='string'||scope.track.length>120)))fail('Choose a valid date, campaign and track scope')
  if(scope.from&&scope.asOf&&scope.from>scope.asOf)fail('The reporting interval starts after its cutoff')
  scope=Object.fromEntries((['asOf','from','campaign','track'] as const).filter(key=>scope[key]).map(key=>[key,scope[key]]))
  const dataset=['historical','plan'].includes(id)?null:findDataset(state,id)
  if(scope.track&&!dataset?.mapping.fields.track)fail('The active dataset has no confirmed event track mapping')
  const attendee=dataset?.mapping.grain==='attendee'
  const uploaded=attendee?await readUpload(session,dataset.hash):null
  const prepared=uploaded?prepareSource(uploaded.tables,true):null
  const rows=prepared?.rows??(id==='historical'||dataset?.hash==='historical'?source.rows:null)
  const isHistory=Boolean(rows),plan=id==='plan'
  if(scope.campaign&&rows&&scope.campaign!=='unattributed'&&!rows.campaigns.some(row=>row.campaign_id===scope.campaign))fail('Campaign is unavailable in the attendee dataset')
  if(scope.campaign&&plan&&!state.plan.campaigns.some(row=>!row.archived&&row.id===scope.campaign))fail('Campaign is unavailable in the plan')
  const historic=rows?historical(rows,scope,dataset?.spend,attendee,true):null
  const table=!isHistory&&!plan?await uploadTable(session,dataset!):null
  if(scope.track&&table&&!table.rows.some(row=>trackKey(row,dataset!.mapping.fields.track)===scope.track))fail('Track is unavailable in the active dataset')
  const scoped={...scope,campaign:undefined}
  const data=historic??(plan?planAnalytics(state,scope):aggregateUpload(dataset!,table!,scope))
  const comparisonChannels=includeSeries&&scope.campaign?
    (rows?historical(rows,scoped,dataset?.spend,attendee):plan?planAnalytics(state,scoped):aggregateUpload(dataset!,table!,scoped)).byCampaign:data.byCampaign
  const version=dataset?.version??1,mappingVersion=dataset?.mappingVersion??1,currency=dataset?.mapping.currency??(isHistory||plan?'INR':null)
  const context={datasetId:id,version,mappingVersion,revision:state.revision,scope:data.scope,currency}
  const extra=plan?planMetrics(session,state,scope):null
  const values:Values={...data.values,...extra?.values}
  for(const key of Object.keys(metricRegistry))if(!Object.hasOwn(values,key))values[key]=null
  if(rows){
    const report=prepared?.report??source.report
    const tables=uploaded?.tables??source.tables
    const keyed=Object.fromEntries(Object.entries(report).filter(([key])=>!['guide','dictionary','event'].includes(key)))
    const failed=Object.values(keyed).map(item=>new Set(item.quarantined.filter(row=>/reference|unresolved/i.test(row.reason)).flatMap(row=>row.rows)).size)
    Object.assign(values,importQuality(tables,keyed,1,total(failed)))
  }else if(table&&dataset){
    const prepared=mappedRows(table,dataset.mapping.key)
    Object.assign(values,importQuality({[dataset.mapping.table]:table},
      dataset.mapping.key?{mapped:{raw:table.rows.length,copies:prepared.copies,quarantined:prepared.conflicts}}:{},
      Object.keys(dataset.mapping.fields).length/mappingRoles.length,dataset.relationships?.length?total(dataset.relationships.map(row=>row.unmatched)):null))
  }
  values.supported_metrics=Object.values(values).filter(value=>value!==null).length
  const evidence=Object.entries(values).map(([key,value])=>{
    const definition=metricRegistry[key]
    const {label,formula:standardFormula,source:sheet}=definition
    const reportedFormulas:Record<string,string>={cpa:'Net spend / confirmed additive reported visitors',cpr:'Net spend / confirmed additive reported registrations',
      registration_share:'Mapped additive registrations / all-campaign mapped additive registrations',attendance_contribution:'Mapped additive visitors / all-campaign mapped additive visitors'}
    const formula=!isHistory&&reportedFormulas[key]?reportedFormulas[key]:
      isHistory&&key==='cpa'&&!scope.campaign?'Net spend / all verified external visitors, including walk-ins':standardFormula
    const pair=!isHistory&&key==='cpa'?['net_spend_inr','reported_visitors']:!isHistory&&key==='cpr'?['net_spend_inr','reported_registrations']:definition.pair
    const unit=definition.unit==='currency'?currency??'currency':definition.unit==='currency/day'?(currency??'currency')+'/day':definition.unit??'count'
    const sourceRef=sheet==='Import validation'?sheet:isHistory||sheet==='Simulation workspace'?sheet:plan?'Simulation workspace':dataset?.mapping.table
    const reason=value!==null?null:definition.requirement??(key==='strict_showup_rate'&&isHistory?'An eligible registration denominator and the required event cutoff are needed.':
      sheet==='Simulation workspace'&&!plan?'These records belong to the editable Growth plan.':
      ['experiment_ci_low','experiment_ci_high'].includes(key)?'A completed, independently randomized comparison with both recorded arms is required.':
      key.startsWith('experiment_')?'Select a campaign with compatible experiment observations.':
      key==='posted_credits'&&!isHistory&&!plan?'The mapped spend field is net. A dated posting ledger is required to identify credits.':
      key==='projected_spend'?'A covered, cumulative baseline before the event closes is required.':
      definition.filters&&!definition.filters.includes('campaign')&&scope.campaign?'Clear the campaign filter for this whole-event measure.':
      'Requires compatible source fields, coverage and a valid denominator in this scope.')
    return {id:sha(JSON.stringify([session.workspace,context,key,value])).slice(0,14),key,label,value,unit,formula,source:sourceRef,...context,coverage:data.coverage,
      fields:definition.fields,grain:definition.grain,direction:definition.direction,
      filters:dataset?.mapping.fields.track&&definition.filters.includes('campaign')?[...definition.filters,'track']:definition.filters,reason,
      numerator:key==='identified_conversion'?data.funnel[1]?.value??null:pair?values[pair[0]]??null:null,
      denominator:key==='identified_conversion'?values.external_people??null:pair?values[pair[1]]??null:null}
  })
  let series:Point[]='series' in data?data.series:[]
  if(rows&&historic&&includeSeries&&historic.funnel.length) {
    const first=instant(scope.from||historic.coverage.start), last=instant(historic.scope.asOf)
    const dates=new Set<string>([historic.scope.asOf])
    for(let at=first;at<last;at+=7*day)dates.add(iso(at))
    const eventStart=instant(rows.event?.[0]?.event_starts_at), eventEnd=instant(rows.event?.[0]?.event_ends_at)
    for(const at of [eventStart-day,eventStart,eventEnd]){
      if(!Number.isFinite(at))continue
      const cutoff=iso(at), midnight=instant(cutoff)
      if(midnight>=first&&midnight<=last)dates.add(cutoff)
    }
    series=[...dates].sort().map(day=>{
      const values=historical(rows,{...scope,asOf:day},dataset?.spend,attendee,'trend').values
      const metrics=Object.fromEntries(['registered_people','verified_visitors','visitor_goal','net_spend_inr','strict_showup_rate','visitor_attainment','cpa','cpr','ctr','burn_rate',
        'registration_ma7','registration_acceleration','data_freshness_days','cpm','cpc','cost_per_session','cost_per_form_start','cost_per_identified','registration_pace',
        'registration_momentum','identified_conversion','signup_dropoff','confirmation_rate','engaged_people','eligible_admission_events','repeat_admissions',
        'verification_rate','admission_exceptions','walk_ins','budget_remaining'].map(key=>[key,values[key]]))
      return {day,registrations:values.registered_people,visitors:values.verified_visitors,spend:values.net_spend_inr,goal:values.visitor_goal,metrics}
    })
  }
  const campaignOptions='campaignOptions' in data?data.campaignOptions:includeSeries&&rows&&historic?historicalCampaignOptions(rows,dataset?.spend,historic.coverage.end):[]
  const result={...data,...context,values,evidence,series,campaignOptions,comparisonChannels,breakdowns:historic?.breakdowns??extra?.breakdowns??{},
    sensitivity:extra?.sensitivity??[],
    trackRows:'trackRows' in data?data.trackRows:[],trackOptions:'trackOptions' in data?data.trackOptions:[],hasTracks:Boolean(dataset?.mapping.fields.track),
    attendee:Boolean(attendee),name:dataset?.name??(plan?'Eight-week growth plan':'CampusFest 2025'),kind:isHistory?'historical':plan?'plan':'upload',editable:plan||Boolean(dataset?.fork)}
  const {trackRows,...publicResult}=result
  return {...publicResult,charts:includeSeries?dashboardCharts({...publicResult,trackRows}):{}}
}
export function diagnosis(data:Awaited<ReturnType<typeof snapshot>>,rows=data.attendee?null:source.rows) {
  const stages=data.attendee&&data.values.strict_showup_rate===null?data.funnel.slice(0,2):data.funnel
  const losses=stages.slice(1).map((stage,index)=>({from:stages[index].name,to:stage.name,loss:stages[index].value-stage.value,conversion:ratio(stage.value,stages[index].value)})).sort((a,b)=>b.loss-a.loss)
  const efficiencies=data.byCampaign.filter(row=>row.cpa!==null&&(row.visitors??0)>=20).sort((a,b)=>a.cpa!-b.cpa!)
  const suggestions=[]
  if(losses[0]?.loss){
    const signup=losses[0].from==='Identified external'
    suggestions.push({observation:losses[0].loss+' fewer people at '+losses[0].to,
      hypothesis:signup?'Audience fit or registration friction may contribute.':'Reminder and confirmation friction may contribute.',
      test:signup?'Compare registration completion in randomized landing-page variants.':'Randomize a reminder holdout and compare verified show-up.',
      owner:signup?'Campaign Manager':'Operations Lead',kpi:signup?'Identified-to-registration lift in percentage points':'Registered show-up lift in percentage points'})
  }
  if(efficiencies.length>1) suggestions.push({observation:efficiencies[0].name+' leads observed campaign efficiency among groups with at least 20 visitors.',hypothesis:'Audience and placement mix may contribute.',test:'Compare matched audience cohorts before reallocating.',owner:'Campaign Manager',kpi:'Incremental verified visitors per INR'})
  const period=rows&&data.kind==='historical'&&data.scope.asOf?weeklyDiagnosis(rows,data.scope,data.coverage.start):null
  if(period?.largeChange)suggestions.push({observation:'Reported click-through changed by at least twenty percent across matched seven-day windows.',hypothesis:'Placement mix or creative effectiveness may have shifted.',test:'Audit placements and maintain a matched creative or audience comparison.',owner:'Campaign Manager',kpi:'Click-through rate at a comparable impression volume'})
  return {losses,efficiencies,suggestions,period,walkIns:data.values.walk_ins??null,assumption:'Attribution and cohort differences are observational.',scope:data.scope,evidence:data.evidence}
}
function weeklyDiagnosis(rows:Record<string,Row[]>,scope:Scope,coverageStart:string|null){
  const end=instant(scope.asOf)
  const priorFrom=iso(end-13*day),currentFrom=iso(end-6*day),priorEnd=iso(end-7*day)
  if(!coverageStart||priorFrom<coverageStart||(scope.from&&priorFrom<scope.from))return null
  const older=historical(rows,{campaign:scope.campaign,from:priorFrom,asOf:priorEnd})
  const recent=historical(rows,{campaign:scope.campaign,from:currentFrom,asOf:scope.asOf})
  const before=older.values.ctr,after=recent.values.ctr
  const minImpressions=100
  if(before===null||after===null||!older.values.impressions||!recent.values.impressions||older.values.impressions<minImpressions||recent.values.impressions<minImpressions)return null
  const oldBy=new Map(older.byCampaign.map(row=>[row.id,row]))
  let mix=0,within=0
  for(const row of recent.byCampaign){
    const prior=oldBy.get(row.id)
    const weightBefore=(prior?.impressions??0)/older.values.impressions
    const weightNow=(row.impressions??0)/recent.values.impressions
    const currentRate=ratio(row.clicks??0,row.impressions??0)
    const rateBefore=prior?ratio(prior.clicks??0,prior.impressions??0):null
    const baseline=rateBefore??currentRate??0
    mix+=(weightNow-weightBefore)*baseline
    within+=weightNow*((currentRate??baseline)-baseline)
  }
  return {from:currentFrom,to:scope.asOf,priorFrom,priorTo:priorEnd,before,after,change:after-before,mix,within,
    currentImpressions:recent.values.impressions,priorImpressions:older.values.impressions,minImpressions,
    largeChange:before>0&&Math.abs(after-before)/before>=.2,method:'Rate change = mix at prior group rates + within-group change at current weights. New groups use current rates as the reference.'}
}
