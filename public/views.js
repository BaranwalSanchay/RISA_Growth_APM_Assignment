
import {esc,number,money,percent,title,dateLabel,option,action,empty,cap,card,simpleTable,bars,lineChart,scatter} from './ui.js'
import {analyticalPages,analyticsChart,chartActions,metricRow} from './dashboard.js'
export const navigation=Object.entries(analyticalPages).map(([key,entry])=>[key,entry[0]])
export function chartTrend(data,span=7,app) {
  const series=[['registrations',data.kind==='historical'?'Registered people':'Reported registrations','actual'],['visitors',data.kind==='historical'?'Verified visitors':'Reported visitors','actual']]
  if(data.kind==='historical')series.push(['goal','Visitor goal','target'])
  return card('Attendance & registration trend',data.kind==='historical'?'Cumulative through weekly and event-day IST cutoffs':data.kind==='plan'?'Cumulative simulated observations':'Mapped reporting periods',lineChart(data.series,series,{dated:true})+(app?chartActions('attendee_trend',app):''),span)
}
export function funnel(data,span=5,app){
  const body=data.funnel.length?bars(data.funnel)+
    '<div class="notice" style="margin-top:13px">'+esc(number(data.values.walk_ins))+' walk-ins counted separately from the registration cohort.</div>':empty('A verified person funnel requires eligible person IDs, registrations and check-ins.')
  return card('Attendee funnel','Nested external-person cohort',body+(app?chartActions('attendee_funnel',app):''),span)
}
export function budgetCard(data,span=4) {
  const {net_spend_inr:spend,budget_inr:capValue,budget_remaining:remaining}=data.values
  if(capValue==null||spend==null)return card('Budget utilization','Net posted spend against cap',
    (spend==null?'':'<p><strong>'+esc(money(spend,data.currency))+'</strong> net posted spend</p>')+
    empty('A compatible spend and budget definition is required.'),span)
  const share=capValue?spend/capValue:null
  if(share===null||share<0||share>1)return card('Budget utilization','Net posted spend against approved cap',
    '<p><strong>'+esc(percent(share))+'</strong> of cap used</p><div class="split"><small>'+esc(money(spend,data.currency))+
    ' posted</small><strong>'+esc(money(remaining,data.currency))+' remaining</strong></div>',span)
  return card('Budget utilization','Net posted spend against approved cap',
    '<div class="donut" role="img" aria-label="'+esc('Budget utilization, '+percent(share)+' of cap used')+'" style="--share:'+Math.max(0,Math.min(100,(share??0)*100))+'%"><div><strong>'+esc(percent(share))+'</strong><small>of cap used</small></div></div>'+
    '<div class="split"><small>'+esc(money(spend,data.currency))+' posted</small><strong>'+esc(money(remaining,data.currency))+' remaining</strong></div>',span)
}
export function efficiency(data,span=4,app) {
  const rows=data.byCampaign.filter(row=>row.cpa!=null&&row.cpa>=0).sort((a,b)=>a.cpa-b.cpa).slice(0,7)
  return card('Campaign efficiency','Average posted cost per attributed visitor',bars(rows.map(row=>({...row,value:row.cpa})),value=>money(value,data.currency),'campaign',data.scope.campaign,data.campaignOptions)+(app?chartActions('campaign_efficiency',app):''),span)
}
export function campaignTable(data,app,span=12) {
  const columns=[['name','Campaign'],['reach','Reported reach'],['registrations','Registrations'],['visitors','Visitors'],['spend','Net spend'],['cpa','Cost / visitor'],['cpr','Cost / registration'],['showRate','Show-up']]
  if(data.kind==='historical')columns.splice(2,1,['identified','Identified'],['registrations','Registrations'],['registrationConversion','Registration conversion'])
  const sorted=data.byCampaign.slice().sort((a,b)=>{
    const sign=app.sort.dir
    const key=app.sort.key
    if(a[key]==null)return b[key]==null?0:1
    if(b[key]==null)return -1
    return (typeof a[key]==='string'?a[key].localeCompare(b[key]):a[key]-b[key])*sign
  })
  const headers=columns.map(([key,label])=>action('sort',esc(label)+(app.sort.key===key?(app.sort.dir===1?' ↑':' ↓'):''),key))
  const rows=sorted.map(row=>columns.map(([key])=>key==='name'?action('campaign',esc(row.name),row.id):
    esc(['spend','cpa','cpr'].includes(key)?money(row[key],data.currency):['registrationConversion','showRate'].includes(key)?percent(row[key]):number(row[key]))))
  return card('Campaign performance','Select a campaign to drill down. Use column headers to sort.',simpleTable(headers,rows,'Campaign performance')+chartActions('campaign_portfolio',app),span)
}
export function risks(data,span=4){
  const funnelStages=data.attendee&&data.values.strict_showup_rate===null?data.funnel.slice(0,2):data.funnel
  const stages=funnelStages.slice(1).map((row,i)=>({label:row.name,loss:funnelStages[i].value-row.value})).sort((a,b)=>b.loss-a.loss)
  const biggest=stages[0]
  const items=[]
  if(biggest)items.push('<div class="stage"><strong>'+esc(number(biggest.loss))+' largest stage loss</strong><p>'+esc(biggest.label)+(biggest.label==='Registered in cohort'?'. Test registration completion in a randomized pilot.':'. Compare reminder interventions with a holdout.')+'</p></div>')
  if(data.values.budget_remaining!=null)items.push('<div class="stage"><strong>'+esc(money(data.values.budget_remaining,data.currency))+' remaining</strong><p>Approved cap less posted marketing spend.</p></div>')
  if(data.values.visitor_goal!=null&&data.values.verified_visitors!=null)items.push('<div class="stage"><strong>'+esc(number(Math.max(0,data.values.visitor_goal-data.values.verified_visitors)))+' visitor gap</strong><p>Against the target effective at the selected cutoff.</p></div>')
  return card('Signals to review','Source-based observations',items.length?'<div class="stack">'+items.join('')+'</div>':empty('No supported alerts in this scope.'),span,action('diagnose','Diagnose'))
}
const widgetAliases={campaign_rank:'campaigns',budget_donut:'budget',cohort_trends:'trend',spend_trend:'spend',critical_tasks:'tasks',overdue_tasks:'tasks',calendar:'tasks',readiness:'risks',decisions:'risks',anomalies:'risks',variance:'budget',commitments:'budget',approvals:'budget',cpa:'efficiency',cpa_trend:'efficiency'}
export const widgetFamily=key=>widgetAliases[key]??key
const widget=(key,d,app)=>{
  if(key==='assigned_campaigns'&&d.kind==='plan'&&app.plan){
    const assigned=new Set(app.plan.campaigns.filter(row=>row.owner===app.boot.actor).map(row=>row.id))
    return campaignTable({...d,byCampaign:d.byCampaign.filter(row=>assigned.has(row.id))},app)
  }
  key=key==='assigned_campaigns'?'campaigns':widgetFamily(key)
  if(key.startsWith('chart_'))return analyticsChart(key.slice(6),app)
  if(key==='kpis')return metricRow(d,d.kind==='historical'?analyticalPages.home[2]:d.kind==='plan'?
    ['plan_allocated','net_spend_inr','budget_remaining','capacity','reported_registrations','reported_visitors']:
    ['reported_visitors','reported_registrations','cpa','net_spend_inr','cpr','ctr'])
  if(key==='trend')return chartTrend(d,7,app)
  if(key==='funnel')return funnel(d,5,app)
  if(key==='budget')return budgetCard(d)
  if(key==='efficiency')return efficiency(d,4,app)
  if(key==='campaigns')return campaignTable(d,app)
  if(key==='risks')return risks(d)
  if(key==='spend')return card('Posted spend','Scoped net marketing amount',lineChart(d.series,[['spend','Net spend','actual',value=>money(value,d.currency)]]),7)
  if(key==='data_quality')return card('Data coverage','Availability and evidence',d.notices.map(notice=>'<p class="notice">'+esc(notice)+'</p>').join(''),5)
  if(key==='confirmed'||key==='capacity')return card(title(key),'Current metric',d.values[key==='confirmed'?'confirmed_people':'capacity']==null?empty('Unavailable in the selected dataset.'):'<strong>'+esc(number(d.values[key==='confirmed'?'confirmed_people':'capacity']))+'</strong>',4)
  if(key==='forecast'||key==='tasks'||key==='experiments')return app.widget?.(key)??''
  return ''
}
export const defaultWidgets=['kpis','trend','funnel','budget','efficiency','risks','campaigns']
export function overview(d,app){
  const ids=(app.viewPrefs??app.prefs)?.widgets??defaultWidgets
  return ids.map(item=>{
    const key=typeof item==='string'?item:item.key,size=typeof item==='string'?null:item.size
    const result=widget(key,d,app)
    return size&&key!=='kpis'?result.replace(/class="card span\d+"/,'class="card span'+[4,6,12].find(n=>n===size)+'"'):result
  }).join('')||card('Dashboard layout','',empty('Add a widget in Profile & Settings.'))
}
export function basicView(page,d,app) {
  if(page==='home')return overview(d,app)
  if(page==='campaigns'){
    const selected=d.campaignOptions.find(row=>row.id===d.scope.campaign)
    return efficiency(d,5,app)+card('Spend vs. attendance',selected?selected.name+' · selected reporting period':'Attributed visitors by campaign',scatter(d.byCampaign,d.currency,d.comparisonChannels,d.campaignOptions)+chartActions('campaign_scatter',app),7)+campaignTable(d,app)
  }
  if(page==='funnel'){
    if(d.kind==='upload')return chartTrend(d,7,app)+funnel(d,5,app)+campaignTable(d,app)
    const anonymous=['reported_reach','impressions','clicks','sessions','form_starts'].map(key=>[esc(title(key)),esc(number(d.values[key]))])
    const attainment=d.targetVersion?card('Target attainment','Effective plan · '+esc(d.targetVersion.label),simpleTable(['Measure','Actual','Goal','Attainment'],[
      ['Identified external','external_people','people_goal','people_attainment'],['Registered external','registered_people','registration_goal','registration_attainment'],
      ['Verified external visitors','verified_visitors','visitor_goal','visitor_attainment']
    ].map(([label,actual,goal,rate])=>[esc(label),esc(number(d.values[actual])),esc(number(d.values[goal])),esc(percent(d.values[rate]))]),'Effective target attainment'),6):''
    const admissions=d.attendee?card('Attendance reconciliation','Verified external admissions and unique visitors',simpleTable(['Measure','Value'],[
      ['Eligible admission events','eligible_admission_events'],['Unique visitors','verified_visitors'],['Registered visitors','registered_visitors'],['Walk-ins','walk_ins'],
      ['Registered show-up','strict_showup_rate'],['Gross visitor yield','gross_visitor_yield']
    ].map(([label,key])=>[esc(label),esc(key.endsWith('rate')||key.endsWith('yield')?percent(d.values[key]):number(d.values[key]))]),'Attendance reconciliation'),6):''
    const more='<details class="card span12"><summary>Marketing and campaign data</summary><div class="dashboard">'+
      card('Anonymous marketing activity','Platform events and reported reach',simpleTable(['Measure','Count'],anonymous),5)+campaignTable(d,app)+'</div></details>'
    return funnel(d,6,app)+card('Registration status','Distinct registered people · latest eligible state',bars(Object.entries(d.statuses).map(([key,value])=>({name:title(key),value})))+chartActions('registration_status',app),6)+attainment+admissions+chartTrend(d,7,app)+cohortMatrix(d,app)+more
  }
  return ''
}
function cohortMatrix(data,app){
  const cohorts=data.cohorts??[]
  if(!cohorts.length)return ''
  const weeks=[...new Set(cohorts.map(row=>row.week))]
  const channels=data.byCampaign.filter(channel=>cohorts.some(row=>row.campaign===channel.id))
  const byKey=new Map(cohorts.map(row=>[row.week+' '+row.campaign,row]))
  const rows=weeks.map(week=>[esc(dateLabel(week)),...channels.map(channel=>{
    const item=byKey.get(week+' '+channel.id)
    if(!item)return '—'
    return '<span class="heat-cell" style="--heat:'+((item.rate??0)*.28)+'" title="'+esc(item.attended+' attended / '+item.registered+' registered')+'">'+esc(item.rate===null?'Pending':percent(item.rate))+' <small>n='+esc(number(item.registered))+'</small></span>'
  })])
  return card('Registration cohort show-up','First-registration week × acquisition campaign · rates observed through the selected cutoff.',simpleTable(['Week of',...channels.map(row=>esc(row.name))],rows,'Registration cohort heatmap')+chartActions('cohort_showup',app))
}
function campaignRange(data,campaign){
  return campaign?data.campaignOptions.find(row=>row.id===campaign)??{}:data.coverage
}
export function campaignDateScope(data,scope){
  const {start,end}=campaignRange(data,scope.campaign)
  const clamp=value=>value&&start&&value<start?start:value&&end&&value>end?end:value
  return {...scope,from:clamp(scope.from),asOf:clamp(scope.asOf)??end}
}
export function updateCampaignDates(form,data){
  const campaign=form.elements.campaign.value
  const {start,end}=campaignRange(data,campaign)
  const scope=campaignDateScope(data,{campaign,from:form.elements.from.value,asOf:form.elements.asOf.value||undefined})
  for(const key of ['from','asOf']){
    const input=form.elements[key]
    input.min=start??''
    input.max=end??''
    input.disabled=data.kind==='upload'&&!start
    input.value=scope[key]??''
  }
}
export function filterBar(d) {
  const {start,end}=campaignRange(d,d.scope.campaign)
  const dates=' min="'+esc(start)+'" max="'+esc(end)+'"'+(d.kind==='upload'&&!start?' disabled':'')
  const tracks=d.hasTracks?'<label>Event track <select name="track" aria-label="Event track">'+option('','All tracks',d.scope.track)+d.trackOptions.map(track=>option(track,track,d.scope.track)).join('')+'</select></label>':''
  return '<div class="filters"><form data-form="filters"><label>From <input type="date" name="from" value="'+esc(d.scope.from??'')+'"'+dates+'></label><label>As of <input type="date" name="asOf" value="'+esc(d.scope.asOf??'')+'"'+dates+'></label><label class="campaign-filter">Campaign <select name="campaign" aria-label="Campaign">'+option('','All campaigns',d.scope.campaign)+d.campaignOptions.map(row=>option(row.id,row.name,d.scope.campaign)).join('')+'</select></label>'+tracks+'<div class="filter-actions"><button>Apply</button>'+action('clear-filter','Reset')+'</div></form><small class="revision">Version '+d.version+' · revision '+d.revision+(d.kind==='historical'?' · IST':'')+'</small></div>'
}
export const methodLabels={historical:'Historical baseline',run_rate:'Run-rate',funnel:'Funnel',bottom_up:'Bottom-up',top_down:'Top-down'}
