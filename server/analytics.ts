
import { fail, instant, loadSource, mappedRows, numeric, reportedDate, sha, type Row, type Scalar, type Table } from './ingestion.ts'
import { findDataset, readUpload } from './datasets.ts'
import type { Dataset, Identity, Workspace } from './db.ts'

export const source = loadSource()
export const ratio = (a:number|null,b:number|null) => a===null||b===null||b===0?null:a/b
export const total = (values:number[]) => values.reduce((a,b)=>a+b,0)
export type Scope = {asOf?:string,from?:string,campaign?:string}
type Values = Record<string,number|null>
export type Channel = {id:string,name:string,spend:number|null,reach:number|null,registrations:number|null,visitors:number|null,cpa:number|null,cpr:number|null,showRate:number|null,impressions?:number|null,clicks?:number|null}
type Point = {day:string,registrations:number|null,visitors:number|null,spend:number|null,goal?:number|null}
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
const sourceTime=(value:Scalar)=>typeof value==='string'?(sourceTimestamps.get(value)??instant(value)):NaN

const descriptions:Record<string,[string,string,string]> = {
  external_people:['Identified external people','Distinct eligible external person IDs','People'],
  engaged_people:['Engaged people','Distinct IDs with a qualifying interaction','Interest and Engagement'],
  registered_people:['Registered people','Distinct eligible external person IDs with a registration','Registrations'],
  confirmed_people:['Confirmed people','Distinct IDs with any latest confirmed registration','Registration History'],
  verified_visitors:['Verified visitors','Distinct external IDs with an eligible verified admission','Check-ins'],
  registered_visitors:['Registered visitors','Intersection of eligible registrations and verified attendance','Registrations; Check-ins'],
  walk_ins:['Walk-ins','Verified visitors without an eligible registration','Registrations; Check-ins'],
  eligible_admission_events:['Eligible admissions','Distinct eligible verified admission events','Check-ins'],
  strict_showup_rate:['Registered show-up','Registered visitors / registered external people','Registrations; Check-ins'],
  gross_visitor_yield:['Gross visitor yield','All verified visitors / registered external people','Registrations; Check-ins'],
  reported_reach:['Reported reach','Sum of reported platform-day reach with potential overlap','Daily Marketing'],
  net_spend_inr:['Net marketing spend','Sum of posted debits less credits','Daily Marketing'],
  cpa:['Cost per visitor','Net spend / attributed visitors','Daily Marketing; Check-ins'],
  cpr:['Cost per registration','Net spend / attributed registrations','Daily Marketing; Registrations'],
  budget_remaining:['Budget remaining','Effective cap less net posted spend','Targets; Daily Marketing'],
  visitor_attainment:['Visitor goal attainment','Verified visitors / effective visitor goal','Targets; Check-ins'],
  budget_utilization:['Budget utilization','Net spend / effective budget','Targets; Daily Marketing'],
  identified_conversion:['Identified to registered','Registered members of the identified cohort / identified people','People; Registrations'],
  ctr:['Click-through rate','Clicks / impressions','Daily Marketing'],
}
const ratios:Record<string,[string,string]>={strict_showup_rate:['registered_visitors','registered_people'],gross_visitor_yield:['verified_visitors','registered_people'],cpa:['net_spend_inr','verified_visitors'],cpr:['net_spend_inr','registered_people'],budget_utilization:['net_spend_inr','budget_inr'],visitor_attainment:['verified_visitors','visitor_goal'],ctr:['clicks','impressions']}
export function historical(tables:Record<string,Row[]>,scope:Scope={},adjustments:Record<string,number>={}) {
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
  const admissions=checkins.filter(row=>row.result==='admitted'&&row.verification==='verified'&&external.has(row.person_id)&&eligible(row.occurred_at)&&sourceTime(row.occurred_at)>=eventStart&&sourceTime(row.occurred_at)<=eventEnd)
  const firstVisits=first(admissions,'occurred_at','event_id')
  const channel=(id?:string)=>{
    const rows=marketing.filter(row=>inRange(row.activity_date)&&(!id||matches(row,'campaign_id',id)))
    const sum=(key:string)=>total(rows.map(row=>Number(row[key]??0)))
    const overlay=asOf>=coverage.end&&(!from||from<=coverage.end)?id?adjustments[id]??0:total(Object.values(adjustments)):0
    return {spend:sum('marketing_spend_inr')+overlay,reach:sum('reported_reach'),impressions:sum('impressions'),clicks:sum('clicks'),sessions:sum('landing_page_sessions'),starts:sum('registration_starts')}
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
  const values:Values={
    external_people:peopleSet.size,registered_people:regs.length,confirmed_people:statuses.confirmed,
    engaged_people:new Set(interactions.filter(row=>peopleSet.has(row.person_id)&&inRange(row.occurred_at)&&matches(row)&&['page_visit','brochure_download','registration_start','event_question_submitted','nurture_email_clicked'].includes(String(row.event_type))).map(row=>row.person_id)).size,
    verified_visitors:visits.length,registered_visitors:regVisitors,walk_ins:visits.filter(id=>!firstRegs.has(id)).length,
    eligible_admission_events:admissions.filter(row=>matches(row)&&inRange(row.occurred_at)).length,
    net_spend_inr:activity.spend,reported_reach:activity.reach,impressions:activity.impressions,clicks:activity.clicks,sessions:activity.sessions,form_starts:activity.starts,
    people_goal:goal('identified_external_people_goal'),registration_goal:goal('registration_goal'),visitor_goal:goal('unique_external_visitors_goal'),budget_inr:goal('marketing_budget_inr'),
    strict_showup_rate:cutoff<=eventStart?null:ratio(regVisitors,regs.length),gross_visitor_yield:ratio(visits.length,regs.length),
    cpa:scope.campaign==='unattributed'?null:ratio(activity.spend,visits.length),cpr:ratio(activity.spend,regs.length),ctr:ratio(activity.clicks,activity.impressions),identified_conversion:ratio(cohort.length,peopleSet.size)
  }
  values.budget_remaining=values.budget_inr===null?null:values.budget_inr-activity.spend
  values.budget_utilization=ratio(activity.spend,values.budget_inr)
  values.visitor_attainment=ratio(visits.length,values.visitor_goal)
  const byCampaign:Channel[]=[...campaigns.filter(row=>eligible(row.created_at)).map(row=>({id:String(row.campaign_id),name:String(row.campaign_name)})),{id:'unattributed',name:'Unattributed'}].filter(row=>!scope.campaign||row.id===scope.campaign).map(({id,name})=>{
    const {spend,reach,impressions,clicks}=channel(id)
    const reg=[...firstRegs].filter(([,row])=>matches(row,'campaign_id',id)&&inRange(row.registered_at)).map(([person])=>person)
    const visitors=[...firstVisits.values()].filter(row=>matches(row,'campaign_id',id)&&inRange(row.occurred_at)).length
    return {id,name,spend:id==='unattributed'&&spend===0?null:spend,reach,registrations:reg.length,visitors,cpa:id==='unattributed'?null:ratio(spend,visitors),cpr:ratio(spend,reg.length),showRate:cutoff<=eventStart?null:ratio(reg.filter(person=>firstVisits.has(person)).length,reg.length),impressions,clicks}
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
  const notices=['Reported reach can count the same person across multiple platform days.','Show-up uses the registration cohort. Visitor CPA uses first verified admission attribution.']
  if(activity.spend<0)notices.push('Net credits exceed debits in this scope. A negative cost ratio reflects credits.')
  if(from) notices.push('Interval totals count first eligible records in the range. Show-up follows the registration cohort through the cutoff.')
  if(scope.campaign) notices.push('Targets belong to the whole event.')
  if(!covered) {
    notices.push('Selected dates fall outside source coverage.')
    for(const key of Object.keys(values)) values[key]=null
  }
  const cohorts=covered?[...cohortMap.values()].sort((a,b)=>a.week.localeCompare(b.week)).map(row=>({...row,rate:cutoff<=eventStart?null:ratio(row.attended,row.registered)})):[]
  return {values,byCampaign:covered?byCampaign:[],funnel:covered?funnel:[],statuses:covered?statuses:{},cohorts,coverage,scope:{asOf,from,campaign:scope.campaign},notices}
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
  return {spend,visitors,registrations,reach,impressions:sum('impressions'),clicks:sum('clicks'),cpa:ratio(spend,visitors),cpr:ratio(spend,registrations),showRate:null}
}
function uploadMatches(row:Row,mapping:Dataset['mapping'],scope:Scope){
  const date=reportedDate(row[mapping.fields.date],mapping.timezone)
  return (!mapping.fields.date||Boolean(date&&(!scope.asOf||date<=scope.asOf)&&(!scope.from||date>=scope.from)))&&
    (!scope.campaign||!mapping.fields.group||String(row[mapping.fields.group]??'Unattributed')===scope.campaign)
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
  const inGroup=(row:Row)=>!scope.campaign||String(row[fields.group]??'Unattributed')===scope.campaign
  const rows=prepared.rows.filter(row=>uploadMatches(row,mapping,{...scope,asOf,from}))
  const groups=new Map<string,Row[]>()
  if(fields.group) for(const row of rows) {
    const name=String(row[fields.group]??'Unattributed'), group=groups.get(name)??[]
    group.push(row)
    groups.set(name,group)
  }
  const val=reportAggregate(rows,mapping)
  return {
    values:{reported_registrations:val.registrations,reported_visitors:val.visitors,net_spend_inr:val.spend,reported_reach:val.reach,impressions:val.impressions,clicks:val.clicks,ctr:ratio(val.clicks,val.impressions),cpa:val.cpa,cpr:val.cpr,strict_showup_rate:null,verified_visitors:null},
    byCampaign:[...groups].slice(0,200).map(([name,group])=>({id:name,name,...reportAggregate(group,mapping)})),campaignOptions:[...campaignOptions.values()].slice(0,200),
    funnel:[],statuses:{},coverage:{start:dates[0]??null,end:dates.at(-1)??null},scope:{asOf,from,campaign:scope.campaign},
    notices:[mapping.grain==='generic'?'Use the Data Workspace to explore this table with typed aggregates.':'Reported counts lack the identity records needed for verified unique visitors or strict show-up.',
      ...(!fields.visitors?['Reported visitors and cost per visitor need an additive visitor-count mapping.']:[]),
      ...(prepared.conflicts.length?[prepared.conflicts.length+' keys quarantined.']:[])],
    series:dates.filter(inDate).slice(-120).map(day=>({day,...reportAggregate(days.get(day)!.filter(inGroup),mapping)}))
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
  const series=[...new Set([...ledger,...observations].map(row=>row.date))].sort().map(day=>{
    const eligible=observations.filter(row=>row.date<=day)
    return {day,registrations:eligible.length?total(eligible.map(row=>row.registrations)):null,
      visitors:eligible.length?total(eligible.map(row=>row.visitors)):null,spend:total(ledger.filter(row=>row.date<=day).map(row=>row.amount))}
  })
  return {values:{net_spend_inr:spend,budget_inr:latest?.cap??plan.cap,budget_remaining:(latest?.cap??plan.cap)-spend,plan_allocated:total(campaigns.map(row=>row.budget)),capacity:latest?.capacity??plan.capacity,registration_goal:latest?.registrations??plan.defaults?.base.registrations??null,visitor_goal:latest?.visitors??plan.defaults?.base.visitors??null,reported_registrations:observed('registrations'),reported_visitors:observed('visitors'),cpa:ratio(spend,observed('visitors')),cpr:ratio(spend,observed('registrations'))},
    byCampaign,campaignOptions,series,funnel:[],statuses:{},scope,coverage:{start:null,end:null},notices:['Simulation workspace. Reported results require recorded observations.']}
}
function historicalCampaignOptions(adjustments:Record<string,number>|undefined,end:string){
  const options=new Map(source.rows.campaigns.map(row=>[String(row.campaign_id),campaignOption(String(row.campaign_id),String(row.campaign_name))]))
  options.set('unattributed',campaignOption('unattributed','Unattributed'))
  for(const [table,date] of [[source.rows.campaign_daily,'activity_date'],[source.rows.registrations,'registered_at'],[source.rows.checkins,'occurred_at']] as const){
    for(const row of table){
      if(table===source.rows.checkins&&(row.result!=='admitted'||row.verification!=='verified'))continue
      const time=instant(row[date])
      if(Number.isFinite(time))addCampaignDate(options.get(String(row.campaign_id||'unattributed')),iso(time))
    }
  }
  for(const [id,amount] of Object.entries(adjustments??{}))if(amount)addCampaignDate(options.get(id),end)
  return [...options.values()]
}
export async function snapshot(session:Identity,state:Workspace,id:string,scope:Scope={},includeSeries=true) {
  if(!scope||typeof scope!=='object'||Array.isArray(scope)||
    ['asOf','from'].some(key=>{const value=scope[key as keyof Scope];return value!==undefined&&value!==''&&(typeof value!=='string'||!validDay(value))})||
    (scope.campaign!==undefined&&(typeof scope.campaign!=='string'||scope.campaign.length>160)))fail('Choose a valid date and campaign scope')
  if(scope.from&&scope.asOf&&scope.from>scope.asOf)fail('The reporting interval starts after its cutoff')
  const dataset=['historical','plan'].includes(id)?null:findDataset(state,id)
  const isHistory=id==='historical'||dataset?.hash==='historical',plan=id==='plan'
  if(scope.campaign&&isHistory&&scope.campaign!=='unattributed'&&!source.rows.campaigns.some(row=>row.campaign_id===scope.campaign))fail('Campaign is unavailable in the historical dataset')
  if(scope.campaign&&plan&&!state.plan.campaigns.some(row=>!row.archived&&row.id===scope.campaign))fail('Campaign is unavailable in the plan')
  const historic=isHistory?historical(source.rows,scope,dataset?.spend):null
  const table=!isHistory&&!plan?await uploadTable(session,dataset!):null
  const scoped={...scope,campaign:undefined}
  const data=historic??(plan?planAnalytics(state,scope):aggregateUpload(dataset!,table!,scope))
  const comparisonChannels=includeSeries&&scope.campaign?
    (isHistory?historical(source.rows,scoped,dataset?.spend):plan?planAnalytics(state,scoped):aggregateUpload(dataset!,table!,scoped)).byCampaign:data.byCampaign
  const version=dataset?.version??1,mappingVersion=dataset?.mappingVersion??1,currency=dataset?.mapping.currency??(isHistory||plan?'INR':null)
  const context={datasetId:id,version,mappingVersion,revision:state.revision,scope:data.scope,currency}
  const values:Values=data.values
  const evidence=Object.entries(values).map(([key,value])=>{
    const [label,formula,sheet]=descriptions[key]??[key.replaceAll('_',' '),'Sum or latest version per confirmed definition','Targets; Daily Marketing']
    const pair=!isHistory&&key==='cpa'?['net_spend_inr','reported_visitors']:!isHistory&&key==='cpr'?['net_spend_inr','reported_registrations']:ratios[key]
    const unit=key==='cpa'||key==='cpr'||key.includes('spend')||key.includes('budget')||key==='plan_allocated'?key==='budget_utilization'?'ratio':currency??'currency':pair||key==='identified_conversion'?'ratio':'count'
    return {id:sha(JSON.stringify([session.workspace,context,key])).slice(0,14),key,label,value,unit,formula,source:isHistory?sheet:plan?'Simulation workspace':dataset?.mapping.table,...context,coverage:data.coverage,numerator:pair?values[pair[0]]??null:null,denominator:pair?values[pair[1]]??null:null}
  })
  let series:Point[]='series' in data?data.series:[]
  if(historic&&includeSeries&&historic.funnel.length) {
    const dates=[]
    for(let at=instant(scope.from||historic.coverage.start); at<instant(historic.scope.asOf); at+=7*day) dates.push(iso(at))
    dates.push(historic.scope.asOf)
    series=dates.map(day=>{
      const values=historical(source.rows,{...scope,asOf:day},dataset?.spend).values
      return {day,registrations:values.registered_people,visitors:values.verified_visitors,spend:values.net_spend_inr,goal:values.visitor_goal}
    })
  }
  const campaignOptions='campaignOptions' in data?data.campaignOptions:includeSeries?historicalCampaignOptions(dataset?.spend,data.coverage.end):[]
  return {...data,...context,values,evidence,series,campaignOptions,comparisonChannels,name:isHistory?dataset?.name??'CampusFest 2025':plan?'Eight-week growth plan':dataset!.name,kind:isHistory?'historical':plan?'plan':'upload',editable:plan||Boolean(dataset?.fork)}
}
export function diagnosis(data:Awaited<ReturnType<typeof snapshot>>) {
  const losses=data.funnel.slice(1).map((stage,index)=>({from:data.funnel[index].name,to:stage.name,loss:data.funnel[index].value-stage.value,conversion:ratio(stage.value,data.funnel[index].value)})).sort((a,b)=>b.loss-a.loss)
  const efficiencies=data.byCampaign.filter(row=>row.cpa!==null&&(row.visitors??0)>=20).sort((a,b)=>a.cpa!-b.cpa!)
  const suggestions=[]
  if(losses[0]?.loss) suggestions.push({observation:losses[0].loss+' fewer people at '+losses[0].to,hypothesis:'Reminder and confirmation friction may contribute.',test:'Randomize a reminder holdout and compare verified show-up.',owner:'Operations Lead',kpi:'Registered show-up lift in percentage points'})
  if(efficiencies.length>1) suggestions.push({observation:efficiencies[0].name+' leads observed campaign efficiency among groups with at least 20 visitors.',hypothesis:'Audience and placement mix may contribute.',test:'Compare matched audience cohorts before reallocating.',owner:'Campaign Manager',kpi:'Incremental verified visitors per INR'})
  const period=data.kind==='historical'&&data.scope.asOf?weeklyDiagnosis(data.scope,data.coverage.start):null
  if(period?.largeChange)suggestions.push({observation:'Reported click-through changed by at least twenty percent across matched seven-day windows.',hypothesis:'Placement mix or creative effectiveness may have shifted.',test:'Audit placements and maintain a matched creative or audience comparison.',owner:'Campaign Manager',kpi:'Click-through rate at a comparable impression volume'})
  return {losses,efficiencies,suggestions,period,walkIns:data.values.walk_ins??null,assumption:'Attribution and cohort differences are observational.',scope:data.scope,evidence:data.evidence}
}
function weeklyDiagnosis(scope:Scope,coverageStart:string|null){
  const end=instant(scope.asOf)
  const priorFrom=iso(end-13*day),currentFrom=iso(end-6*day),priorEnd=iso(end-7*day)
  if(!coverageStart||priorFrom<coverageStart||(scope.from&&priorFrom<scope.from))return null
  const older=historical(source.rows,{campaign:scope.campaign,from:priorFrom,asOf:priorEnd})
  const recent=historical(source.rows,{campaign:scope.campaign,from:currentFrom,asOf:scope.asOf})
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
