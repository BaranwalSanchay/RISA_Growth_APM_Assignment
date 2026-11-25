
import {esc,$,number,money,percent,title,dateLabel,option,action,empty,cap,card,field,grid,form,select,simpleTable,lineChart,bars,dataAlt,waterfall} from './ui.js'
import {budgetCard,methodLabels} from './views.js'
const roles=['growth_lead','campaign_manager','data_analyst','finance_manager','operations_lead']
const taskStatuses=['todo','doing','done']
const campaignStatuses=['draft','planned','active','paused','complete']
const opts=(values,selected)=>values.map(value=>option(value,title(value),selected)).join('')
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const editable=state=>state.data?.kind==='plan'
const campaigns=state=>state.plan?.campaigns.filter(row=>!row.archived)??[]
const tasks=state=>state.plan?.tasks.filter(row=>!row.archived)??[]
const campaignOptions=(state,selected='',placeholder='Choose campaign')=>option('',placeholder,selected)+campaigns(state).map(row=>option(row.id,row.title,selected)).join('')
const permitted=(state,...allow)=>allow.includes(state.boot.actor)
const buttons=(allow,...items)=>allow?items.join(''):''
const numericField=(key,label,value='',extra='')=>field(key,label,value,'number',extra)
function dialogFields(kind,row,state){
  if(kind==='task')return grid(field('title','Task title',row.title,'text','required maxlength="160"')+select('owner','Owner',opts(roles,row.owner??'operations_lead'))+field('due','Due date (IST)',row.due??today(),'date','required')+select('status','Status',opts(taskStatuses,row.status??'todo'))+select('priority','Priority',opts(['low','normal','high'],row.priority??'normal'))+select('campaign','Campaign',campaignOptions(state,row.campaign,'Unlinked'))+select('dependency','Depends on',option('','None',row.dependency)+tasks(state).filter(item=>item.id!==row.id).map(item=>option(item.id,item.title,row.dependency)).join(''))+field('kpi','Acceptance KPI',row.kpi,'text','maxlength="200"'))+
    '<label class="field">Description<textarea name="description" rows="3" maxlength="1000">'+esc(row.description)+'</textarea></label>'
  if(kind==='campaign')return grid(field('title','Campaign name',row.title,'text','required maxlength="160"')+field('channel','Channel',row.channel,'text','required maxlength="80"')+select('owner','Owner',opts(roles,row.owner??'campaign_manager'))+select('status','Status',opts(campaignStatuses,row.status??'planned'))+field('start','Start date',row.start,'date')+field('end','End date',row.end,'date')+
    numericField('budget','Allocation (INR)',row.budget??0,'required min="0"')+numericField('committed','Commitments (INR)',row.committed??0,'required min="0"')+numericField('min','Minimum allocation',row.min??0,'min="0"')+numericField('max','Maximum allocation',row.max??state.plan.cap,'min="0"')+numericField('base','Base contribution',row.base??0,'min="0"')+numericField('stretch','Stretch contribution',row.stretch??0,'min="0"'))+field('strategy','Objective',row.strategy,'text','maxlength="350"')
  if(kind==='ledger')return grid(select('campaign','Campaign',campaignOptions(state))+numericField('amount','Posted amount in INR',row.amount,'required')+field('date','Posting date',today(),'date','required')+field('note','Ledger description','','text','required maxlength="200"'))
  if(kind==='observation')return grid(select('campaign','Campaign',campaignOptions(state))+field('date','Observation date',today(),'date','required')+numericField('registrations','Reported registrations',0,'required min="0"')+numericField('visitors','Reported visitors',0,'required min="0"'))
  if(kind==='goal'){
    const previous=state.plan.goals[0]??{}
    return grid(field('effective','Effective date',today(),'date','required')+numericField('registrations','Registration goal',previous.registrations??3500,'required min="0"')+numericField('visitors','Visitor goal',previous.visitors??3000,'required min="0"')+numericField('capacity','Provisional capacity',state.plan.capacity,'required min="1"')+numericField('cap','Budget cap (INR)',state.plan.cap,'required min="1"'))
  }
  return ''
}
async function planLoad(state,h,render=false){
  const identity=state.identityRevision,plan=await h.api('plan')
  if(identity!==state.identityRevision)return null
  state.plan=plan
  if(render)h.render()
  return plan
}
function proposalCard(proposal,state){
  const {transfer,task,statusChange}=proposal.diff
  return '<div class="proposal stack">'+cap(title(proposal.state),'warn')+
    (transfer?simpleTable(['Campaign','Before','After'],[[esc(transfer.fromTitle),esc(money(transfer.fromBefore)),esc(money(transfer.fromAfter))],[esc(transfer.toTitle),esc(money(transfer.toBefore)),esc(money(transfer.toAfter))]],'Proposed allocation changes'):'')+
    (task?'<div><strong>'+esc(task.title)+'</strong><p>'+esc(title(task.owner))+' · due '+esc(dateLabel(task.due))+'</p><p>'+esc(task.kpi)+'</p><p>'+esc(task.description)+'</p><small>'+esc(title(task.priority)+' priority · '+title(task.status)+(task.campaign?' · '+task.campaign:'' )+(task.dependency?' · dependency '+task.dependency:''))+'</small></div>':'')+
    (statusChange?'<p><strong>'+esc(statusChange.title)+'</strong> · '+esc(title(statusChange.before)+' → '+title(statusChange.after))+'</p>':'')+
    (proposal.state==='pending'?'<div class="actions">'+buttons((transfer?permitted(state,'growth_lead','finance_manager'):statusChange?permitted(state,'growth_lead','campaign_manager'):permitted(state,'growth_lead','operations_lead','campaign_manager')),action('proposal-confirm','Confirm changes',proposal.id,'primary'))+action('proposal-cancel','Cancel draft',proposal.id)+'</div>':'')+'</div>'
}
function planContext(state){
  return !editable(state)?'<p class="span12 notice">Select Growth plan to manage editable campaigns, tasks, budgets and observations.</p>':!state.plan?card('Execution records','',action('load-plan','Load plan records')):''
}
function executionPanel(state){
  const notice=planContext(state)
  if(notice)return notice
  const view=state.taskView??'board', all=tasks(state), rows=all.filter(row=>!state.taskOwner||state.taskOwner===row.owner)
  const buildRow=row=>[esc(row.title),esc(title(row.owner)),esc(dateLabel(row.due)),esc(title(row.status)),esc(title(row.priority)),esc(row.kpi),action('edit','Edit','task|'+row.id)]
  const body=view==='board'?'<div class="kanban">'+taskStatuses.map(status=>'<section aria-label="'+title(status)+'"><h3>'+title(status)+'</h3>'+rows.filter(row=>row.status===status).map(row=>'<article><strong>'+esc(row.title)+'</strong><p class="subtext">'+esc(title(row.owner)+' · '+dateLabel(row.due))+'</p>'+action('edit','Edit','task|'+row.id)+'</article>').join('')+'</section>').join('')+'</div>':
    view==='timeline'?deadlineTimeline(rows):simpleTable(['Task','Owner','Due','Status','Priority','KPI','Actions'],rows.map(buildRow),'Tasks')
  return card('Execution queue',number(all.filter(row=>row.status!=='done'&&row.due<today()).length)+' overdue',
    '<div class="actions" style="margin-bottom:12px">'+['board','table','timeline'].map(value=>action('task-view',title(value),value,view===value?'primary':'')).join('')+'<label class="row">Owner <select data-action-change="task-owner">'+option('','All owners',state.taskOwner)+opts(roles,state.taskOwner)+'</select></label></div>'+body,
    12,buttons(permitted(state,'growth_lead','campaign_manager','operations_lead'),action('edit','New task','task','primary')))+
    card('Decision & audit log','Workspace changes with actor and revision',simpleTable(['Action','Actor','Timestamp','Revision'],state.plan.audit.map(row=>[esc(row.action),esc(title(row.actor)),esc(row.at),esc(row.revision)]),'Audit log'))
}
function deadlineTimeline(rows){
  const dates=[...new Set(rows.map(row=>row.due))].sort()
  if(!dates.length)return empty('Add a due date to see it on the execution timeline.')
  return '<ol class="deadline-list">'+dates.map(day=>'<li><time datetime="'+esc(day)+'">'+esc(dateLabel(day))+'</time><div class="stack">'+rows.filter(row=>row.due===day).map(row=>
    '<article class="stage"><div class="split"><strong>'+esc(row.title)+'</strong>'+cap(title(row.status),'gray')+'</div><p>'+esc(title(row.owner))+' · '+esc(title(row.priority))+' priority</p>'+action('edit','Edit','task|'+row.id)+'</article>').join('')+'</div></li>').join('')+'</ol>'
}
function campaignPanel(state){
  const notice=planContext(state)
  if(notice)return notice
  return card('Manage campaigns','Campaign plan and operational status',simpleTable(['Campaign','Channel','Owner','Status','Allocation','Commitments','Actions'],campaigns(state).map(row=>[
    esc(row.title),esc(title(row.channel)),esc(title(row.owner)),cap(title(row.status),'gray'),esc(money(row.budget)),esc(money(row.committed??0)),buttons(permitted(state,'growth_lead')||permitted(state,'campaign_manager')&&row.owner===state.boot.actor,action('edit','Edit','campaign|'+row.id))
  ]),'Campaign plan'),12,buttons(permitted(state,'growth_lead'),action('edit','New campaign','campaign','primary')))+
    card('Simulated observations','Add or update a campaign-day report',simpleTable(['Campaign','Reporting day','Registrations','Visitors'],state.plan.observations.map(row=>[esc(campaigns(state).find(item=>item.id===row.campaign)?.title??row.campaign),esc(dateLabel(row.date)),esc(number(row.registrations)),esc(number(row.visitors))]),'Observed plan reports'),12,
      buttons(permitted(state,'growth_lead','campaign_manager','data_analyst'),action('edit','Record observation','observation')))
}
function financePanel(state){
  if(!editable(state))return ''
  if(!state.plan)return planContext(state)
  const plan=state.plan
  const alloc=bars(campaigns(state).map(row=>({name:row.title,value:row.budget})),money)
  return card('Campaign allocations','Budget reserved per campaign',alloc,6,buttons(permitted(state,'growth_lead','finance_manager','campaign_manager'),action('transfer','Preview transfer')))+
    card('Pending approvals','Review the exact changes before confirming',plan.proposals.length?'<div class="stack">'+plan.proposals.slice(-8).reverse().map(row=>proposalCard(row,state)).join('')+'</div>':empty('No drafts for this profile.'),6)+
    card('Posted budget ledger','Entries are posted spend. Negative amounts are credits.',simpleTable(['Date','Campaign','Net amount','Explanation'],plan.ledger.map(row=>[esc(dateLabel(row.date)),esc(campaigns(state).find(item=>item.id===row.campaign)?.title??row.campaign),esc(money(row.amount)),esc(row.note)]),'Posted budget ledger'),12,buttons(permitted(state,'growth_lead','finance_manager'),action('edit','Post entry','ledger')))+
    card('Goal versions','Editable registration, attendance and capacity assumptions',simpleTable(['Effective','Registration goal','Visitor goal','Capacity','Budget cap'],plan.goals.map(row=>[esc(dateLabel(row.effective)),esc(number(row.registrations)),esc(number(row.visitors)),esc(number(row.capacity)),esc(money(row.cap))]),'Goal versions'),12,
      buttons(permitted(state,'growth_lead','operations_lead'),action('edit','Set goal','goal')))
}
export function featureView(page,state,h){
  if(['campaigns','tasks','budget','experiments'].includes(page)&&editable(state)&&!state.plan&&!state.loadingPlan){
    state.loadingPlan=true
    planLoad(state,h,true).catch(error=>h.notify(error.message)).finally(()=>state.loadingPlan=false)
  }
  if(page==='campaigns')return campaignPanel(state)
  if(page==='tasks')return executionPanel(state)
  if(page==='budget'){
    const data=state.data
    const spend=data.kind==='upload'?card('Spend trend','Confirmed reporting periods',lineChart(data.series,[['spend','Net spend','#4562ef',null,value=>money(value,data.currency)]])):card('Net spend bridge','Cumulative posted spend with debits and credits.',waterfall(data.series,data.currency))
    return budgetCard(data,4)+forecastPanel(state)+spend+financePanel(state)
  }
  if(page==='experiments')return experimentPanel(state)
  return ''
}
export function widgetView(key,state,h){
  if(key==='forecast')return card('Forecast scenarios','Assess projected attendance under an explicit capacity.',action('page','Open Forecast','budget'),4)
  if(key==='experiments')return card('Experiments','Review the role’s treatment, control and gate evidence.',action('page','Open Experiments','experiments'),4)
  return card('Execution','Review assigned and overdue work.',action('page','Open Execution','tasks'),4)
}
export async function featureAction(name,value,button,state,h){
  if(name==='load-plan'){await planLoad(state,h,true);return true}
  if(name==='task-view'){state.taskView=value;h.render();return true}
  if(name==='task-owner'){state.taskOwner=value;h.render();return true}
  if(name==='edit'){
    const [kind,id]=value.split('|')
    const row=kind==='task'?tasks(state).find(row=>row.id===id):kind==='campaign'?campaigns(state).find(row=>row.id===id):null
    h.showModal((row?'Edit ':'New ')+title(kind),form('save-plan','<input type="hidden" name="kind" value="'+esc(kind)+'"><input type="hidden" name="id" value="'+esc(id)+'">'+dialogFields(kind,row??{},state))+(row?action('archive','Archive '+kind,value,'danger'):''))
    return true
  }
  if(name==='archive'){
    const [kind,id]=value.split('|')
    h.showModal('Archive '+kind,form('archive-plan','<p>Hide this record from active views?</p><input type="hidden" name="kind" value="'+esc(kind)+'"><input type="hidden" name="id" value="'+esc(id)+'">','Archive'))
    return true
  }
  if(name==='transfer'){
    h.showModal('Preview budget transfer',form('draft-transfer',grid(select('from','Source campaign',campaignOptions(state,'B5'))+select('to','Destination campaign',campaignOptions(state,'B3'))+numericField('amount','Transfer amount (INR)',15000,'required min="1"')),'Preview exact changes'))
    return true
  }
  if(name==='proposal-confirm'||name==='proposal-cancel'){
    const proposal=(state.plan?.proposals??[]).find(row=>row.id===value)??state.messages.find(row=>row.proposal?.id===value)?.proposal
    if(!proposal)throw new Error('Reload the draft before continuing.')
    const result=await h.api('proposal/'+(name==='proposal-confirm'?'confirm':'cancel'),{data:{id:proposal.id,hash:proposal.hash}})
    for(const row of state.messages)if(row.proposal?.id===value)row.proposal=result
    if(h.modal.open)h.modal.close()
    await planLoad(state,h);await h.refresh(true);h.notify('Draft '+result.state)
    return true
  }
  return forecastAction(name,value,button,state,h)
}
export async function featureForm(name,values,node,state,h){
  if(name==='save-plan'||name==='archive-plan'){
    const {id,...input}=values
    await h.api('plan',{data:{...input,id:id||undefined,revision:state.plan.revision,archive:name==='archive-plan'}})
    h.modal.close();await planLoad(state,h);await h.refresh(true);h.notify('Workspace updated');return true
  }
  if(name==='draft-transfer'){
    const proposal=await h.api('proposal',{data:{transfer:values,revision:state.plan.revision}})
    await planLoad(state,h)
    h.showModal('Review proposed transfer',proposalCard(proposal,state));return true
  }
  return forecastForm(name,values,node,state,h)
}


function forecastPanel(state){
  const method=state.method??'funnel', preset=state.preset??'base'
  const configured=state.plan?.defaults??state.boot.strategy?.scenarios??{}
  const scenarios={downside:{registrations:3000,reach:700000,goal:2400,rate:.68},...Object.fromEntries(Object.entries(configured).map(([key,row])=>[key,{registrations:row.registrations,reach:row.reach,goal:row.visitors,rate:row.visitors/row.registrations}]))}
  const defaults=scenarios[preset], result=state.forecast
  const rateField=(name,label,value)=>numericField(name,label,value,'min="0" max="1" step="any" required')
  let inputs=numericField('registrations','Projected registrations',defaults.registrations,'required min="0"')
  if(method==='funnel')inputs+=select('useReach','Registration input',option('no','Direct registration count','no')+option('yes','Reported reach proxy'))+numericField('reach','Reported reach proxy',defaults.reach,'min="0"')+numericField('yield','Registration yield per reported reach',defaults.registrations/defaults.reach,'min="0" max="1" step="any"')
  if(method==='top_down')inputs=numericField('audience','Addressable unique audience','','required min="0"')+rateField('coverage','Eligible coverage (0–1)','')+rateField('conversion','Registration conversion (0–1)','')
  if(method==='run_rate')inputs=numericField('cumulative','Cumulative actual registrations','','required min="0"')+numericField('observed','Registrations in trailing window','','required min="0"')+numericField('elapsed','Complete observed days','','required min="1"')+numericField('remaining','Remaining eligible days','','required min="0"')+field('windowStart','Observed window starts','','date','required')+field('windowEnd','Observed window ends','','date','required')+field('eventClose','Event closes','','date','required')
  if(method==='bottom_up')inputs+=numericField('cohortA','Acquisition cohort A','','required min="0"')+numericField('cohortB','Acquisition cohort B','','required min="0"')+numericField('overlap','Duplicates to remove',0,'min="0"')+numericField('recovery','Incremental show-up recovery',0,'min="0"')
  if(method!=='historical')inputs+=rateField('showRate','Expected registered show-up (0–1)',defaults.rate)
  const contextFields=numericField('walkIns','Distinct expected walk-ins',0,'min="0"')+numericField('capacity','Capacity',state.plan?.capacity??4000,'required min="1"')+numericField('goal','Visitor goal',defaults.goal,'min="0"')+numericField('projectedSpend','Projected spend (INR)','','min="0"')
  const forecastFormMarkup=form('forecast','<input type="hidden" name="method" value="'+esc(method)+'">'+grid(inputs+contextFields),'Calculate projection')
  const controls='<div class="row" style="margin-bottom:12px"><label class="row">Method <select data-action-change="method">'+Object.entries(methodLabels).map(([key,label])=>option(key,label,method)).join('')+'</select></label><label class="row">Scenario <select data-action-change="preset">'+opts(Object.keys(scenarios),preset)+'</select></label></div>'
  const preview=result?card('Projection results',methodLabels[result.method],'<div class="stack">'+simpleTable(['Raw visitors','Feasible capacity','Overflow','Goal gap','Budget feasibility'],[[esc(number(result.raw)),esc(number(result.constrained)),esc(number(result.overflow)),esc(number(result.shortfall)),result.canRun===null?'No spend assumption':result.canRun?'Within cap':'Exceeds cap']],'Forecast projection')+
    (result.sensitivity.length?bars(result.sensitivity.map(row=>({name:percent(row.rate)+' registered show-up',value:row.visitors}))):'')+
    result.assumptions.map(row=>'<p class="notice">'+esc(row)+'</p>').join('')+
    (editable(state)&&permitted(state,'growth_lead','data_analyst','operations_lead')?form('save-scenario',field('name','Scenario name',title(preset)+' projection','text','required maxlength="160"'),'Save scenario'):'')+'</div>',12):''
  const saved=state.plan?.scenarios??[]
  return card('Forecast builder','Estimate attendance with an explicit method, budget and capacity.',controls+forecastFormMarkup,8)+preview+
    (saved.length?card('Compare saved scenarios','Projected scenarios and their assumptions',simpleTable(['Scenario','Method','Registrations','Raw visitors','Constrained','Goal gap'],saved.map(row=>[esc(row.name),esc(methodLabels[row.result.method]),esc(number(row.result.registrations)),esc(number(row.result.raw)),esc(number(row.result.constrained)),esc(number(row.result.shortfall))]),'Saved scenarios')):'')+
    optimizationPanel(state)
}
function optimizationPanel(state){
  const baseOptions=state.data.kind==='historical'&&!state.data.scope.campaign?state.data.byCampaign.filter(row=>row.cpa>0):null
  const channelOptions=(selected)=>baseOptions?.length?baseOptions.map(row=>option(row.id,row.name,selected)).join(''):option('C02','Paid Social',selected)+option('C04','College Partnerships',selected)
  const preview=state.optimizeResult
  const pairForm=form('optimize',grid(select('from','Reallocate from',channelOptions('C02'))+select('to','Reallocate to',channelOptions('C04'))+
    numericField('amount','Reallocation (INR)',15000,'required min="1"')+numericField('capacity','Capacity',state.plan?.capacity??4000,'min="1"')),'Estimate transfer impact')
  const solverForm=form('solve-allocation',grid(numericField('budget','Total cap (INR)',300000,'required min="0"')+numericField('capacity','Capacity',4000,'required min="1"')+
    [1,2].map(i=>field('id'+i,'Channel '+i,i===1?'Digital':'College','text','required')+numericField('commitments'+i,'Spend and commitments '+i,0,'required min="0"')+
      numericField('max'+i,'Maximum alloc. '+i,150000,'required min="0"')+numericField('efficiency'+i,'Estimated visitors per INR '+i,'','required min="0" step="any"')+numericField('baseline'+i,'Current allocation '+i,0,'required min="0"')).join('')),'Solve allocation')
  const output=preview?(preview.allocations?simpleTable(['Channel','Proposed allocation','Committed floor','Marginal visitors / INR'],preview.allocations.map(row=>[esc(row.id),esc(money(row.amount)),esc(money(row.floor)),esc(number(row.efficiency))])):preview.raw!=null?simpleTable(['From','To','Raw gain','Capacity-constrained gain','Plan feasibility'],[[esc(preview.from),esc(preview.to),esc(number(preview.raw)),esc(number(preview.projectedGain)),preview.feasible===null?'No linked plan bounds':preview.feasible?'Within linked bounds':'Exceeds linked bounds']]):empty(preview.reason??'No feasible allocation.')):''
  return card('Resource optimization','Preview allocation changes with explicitly stated marginal assumptions.','<div class="stack">'+pairForm+'<details><summary>Optimize a constrained two-channel allocation</summary>'+solverForm+'</details>'+output+(preview?.assumptions??[]).map(line=>'<p class="notice">'+esc(line)+'</p>').join('')+'</div>')
}
function experimentPanel(state){
  if(!state.experiments)return card('Portfolio bets','Prioritization and measurable decision gates',action('load-experiments','Load decision gates'))
  const bets=state.experiments.slice().sort((a,b)=>(b.score??-1)-(a.score??-1))
  return card('Growth bets','Priority score = base contribution × confidence / allocated thousands of INR',simpleTable(['Bet','Score','Budget','Base','Stretch','Gate','Actions'],bets.map(row=>[
    esc(row.name),esc(number(row.score)),esc(money(row.budget)),esc(number(row.base)),esc(number(row.stretch)),cap(title(row.decision.gate),row.decision.gate==='stop'?'red':row.decision.gate==='scale'?'teal':'warn'),
    editable(state)&&permitted(state,'growth_lead','campaign_manager','data_analyst','operations_lead')?action('experiment-edit','Edit gate',row.id):''
  ]),'Portfolio decision gates'))+
  bets.map(row=>{
    const result=row.decision
    const rates=result.control==null||result.treatment==null?empty('Enter treatment and control outcomes to calculate lift.'):bars([{name:'Control (n='+number(result.sample.control)+')',value:result.control},{name:'Treatment (n='+number(result.sample.treatment)+')',value:result.treatment}],percent)
    return card(row.name,result.reason,rates+
      (result.lift!=null?'<p class="subtext">'+esc(number(result.lift*100))+' pp absolute lift · '+esc(percent(result.relative))+' relative lift · '+esc(result.assignment)+'</p>':'')+
      '<p class="subtext">'+esc(result.interpretation)+'</p><details class="data-alt"><summary>Gate thresholds</summary>'+simpleTable(['Parameter','Value'],Object.entries(result.limits).map(([key,value])=>[esc(title(key)),esc(number(value))]))+'</details>',4)
  }).join('')
}
function experimentEdit(row){
  const record=row.record??{}, result=row.decision
  const inputs=field('hypothesis','Hypothesis',record.hypothesis,'text','required maxlength="400"')+field('start','Starts',record.start,'date')+field('end','Ends',record.end,'date')+
    select('assignment','Assignment',opts(['observational','randomized'],record.assignment??'observational'))+
    numericField('controlEligible','Control eligible',record.control?.eligible,'min="1"')+numericField('controlConverted','Control conversions',record.control?.converted,'min="0"')+
    numericField('treatmentEligible','Treatment eligible',record.treatment?.eligible,'min="1"')+numericField('treatmentConverted','Treatment conversions',record.treatment?.converted,'min="0"')+
    select('mature','Observation window complete',opts(['no','yes'],record.mature?'yes':'no'))+select('hardStop','Hard guardrail breached',opts(['no','yes'],record.hardStop?'yes':'no'))+
    (row.id==='B4'?select('supervision','Supervision confirmed',option('','Unknown',(record.supervision==null?'':null))+opts(['no','yes'],record.supervision==null?'':record.supervision?'yes':'no')):'')
  const specific={B1:['eligible','rate','cpa'],B3:['weeks','regsPerClub'],B4:['eligible','acceptance','consent'],B5:['eligible','cpa']}[row.id]??[]
  return form('experiment','<input type="hidden" name="id" value="'+esc(row.id)+'">'+grid(inputs+specific.map(key=>numericField(key,title(key),record[key],'min="0" step="any"')).join('')+
    Object.entries(result.limits).map(([key,value])=>numericField(key,title(key),value,'min="0" step="any"')).join('')),'Save experiment')
}
async function forecastAction(name,value,button,state,h){
  if(name==='method'||name==='preset'){state[name]=value;state.forecast=null;h.render();return true}
  if(name==='load-experiments'){state.experiments=await h.api('experiments');h.render();return true}
  if(name==='experiment-edit'){
    const row=state.experiments.find(row=>row.id===value)
    h.showModal('Edit '+row.name,experimentEdit(row));return true
  }
  return chatAction(name,value,button,state,h)
}
async function forecastForm(name,values,node,state,h){
  if(name==='forecast'){
    state.forecast=await h.api('forecast',{data:{inputs:values,scope:state.scope}})
    state.forecastInputs=values;h.render();return true
  }
  if(name==='save-scenario'){
    await h.api('scenario',{data:{name:values.name,inputs:state.forecastInputs,scope:state.scope,revision:state.data.revision}})
    await planLoad(state,h);await h.refresh(true);h.notify('Scenario saved');return true
  }
  if(name==='optimize'||name==='solve-allocation'){
    const input=name==='optimize'?{...values,scope:state.scope}:{budget:values.budget,capacity:values.capacity,channels:[1,2].map(i=>Object.fromEntries(['id','commitments','max','efficiency','baseline'].map(key=>[key,values[key+i]])))}
    state.optimizeResult=await h.api('optimize',{data:input});h.render();return true
  }
  if(name==='experiment'){
    await h.api('experiments',{data:values});state.experiments=await h.api('experiments');h.modal.close();await planLoad(state,h);await h.refresh(true);h.notify('Experiment saved');return true
  }
  return chatForm(name,values,node,state,h)
}


const aiModes=['auto','analyze','diagnose','forecast','what_if','optimize','experiment','execute']
function messageEvidence(item){
  const values=item.rows
  const cols=values?.length?Object.keys(values[0]):[]
  return '<details class="data-alt"><summary>'+esc(item.label)+(item.value!==undefined?' · '+esc(item.unit==='ratio'?percent(item.value):item.unit==='INR'?money(item.value):number(item.value)):'')+'</summary><p>'+esc(item.formula)+'</p><p>'+esc(item.source)+' · revision '+item.revision+' · '+esc(dateLabel(item.scope?.asOf))+'</p>'+
    (cols.length?simpleTable(cols.map(key=>esc(title(key))),values.map(row=>cols.map(key=>esc(typeof row[key]==='number'?number(row[key]):row[key]??'—'))),item.label):
      item.denominator!=null?simpleTable(['Numerator','Denominator'],[[esc(number(item.numerator)),esc(number(item.denominator))]]):'')+'</details>'
}
function staleMessage(row,state){
  const data=state.data
  return row.datasetId!==data.datasetId||row.revision!==data.revision||['asOf','from','campaign'].some(key=>(row.scope?.[key]??'')!==(data.scope[key]??''))
}
export function chatMarkup(state){
  const d=state.data, available=state.boot.ai
  const mode=state.chatMode??state.prefs?.mode??'auto', method=state.chatMethod??state.prefs?.method??'funnel'
  const messages=state.messages.map(row=>'<article class="card message '+esc(row.role)+'"><div class="message-meta row"><strong>'+(row.role==='user'?'You':'Growth Copilot')+'</strong>'+(row.role==='assistant'?cap(title(row.mode))+(row.method?cap(methodLabels[row.method],'gray'):'')+(d&&staleMessage(row,state)?cap('Earlier context','warn'):cap('Current scope','teal')):'')+'</div><p>'+esc(row.text)+'</p>'+
    (row.evidence??[]).map(messageEvidence).join('')+(row.charts??[]).map(chart=>'<div class="stack"><h3>'+esc(chart.label)+' · '+esc(title(chart.y))+'</h3>'+bars(chart.rows)+'</div>').join('')+
    (row.proposal?proposalCard(row.proposal,state):'')+(row.role==='assistant'?action('pin-message','Pin insight',row.id,'quiet'):'')+'</article>').join('')
  const suggestions=d?.kind==='historical'?['Compare Paid Social and College Partnerships','Where is the largest funnel loss?','What was guardian consent in the source?']:d?.kind==='plan'?['Summarize current allocations','What evidence do the experiments need?']:['What can this dataset support?','Which aggregate fields are available?']
  return '<div class="card-header"><div><h2 id="chat-title">Growth Copilot</h2><p>'+esc(d?.name??'Workspace')+' · '+esc(dateLabel(d?.scope.asOf))+'</p></div>'+action('close','Close','','quiet')+'</div>'+
    '<div class="row"><label class="row">Thread <select data-action-change="chat-thread">'+option(state.thread,state.threads?.find(row=>row.id===state.thread)?.label??'Current thread',state.thread)+(state.threads??[]).filter(row=>row.id!==state.thread).map(row=>option(row.id,row.label)).join('')+'</select></label>'+action('chat-new','New thread')+'</div>'+
    '<div class="row" style="margin-top:8px"><label class="row">Mode <select data-action-change="chat-mode">'+opts(aiModes,mode)+'</select></label><label class="row">Method <select data-action-change="chat-method">'+Object.entries(methodLabels).map(([key,label])=>option(key,label,method)).join('')+'</select></label></div>'+
    '<div class="messages stack" role="log" aria-live="polite">'+messages+(state.chatPending?'<p class="notice">Querying the active workspace…</p>':'')+(state.chatError?'<p class="empty error">'+esc(state.chatError)+'</p>':'')+'</div>'+
    (!available?'<p class="notice">AI unavailable. Configure Gemini or OpenAI on the server. Analytics and scenario tools remain available.</p>':'<div class="stack">'+
      (!state.messages.length?'<div class="actions">'+suggestions.map(value=>action('suggest',esc(value),value)).join('')+'</div>':'')+
      form('chat','<label class="field">Ask about this workspace<textarea name="message" maxlength="3000" required placeholder="Ask a question about the current dataset">'+esc(state.chatText??'')+'</textarea></label>',state.chatPending?'Working…':'Send question')+'</div>')
}
async function chatAction(name,value,button,state,h){
  if(name==='load-chat'||name==='chat-thread'||name==='chat-new'){
    if(name==='chat-thread')state.thread=value
    if(name==='chat-new')state.thread=crypto.randomUUID()
    const result=await h.api('chat?thread='+encodeURIComponent(state.thread))
    state.messages=result.messages;state.threads=result.threads;state.chatError='';h.render();return true
  }
  if(name==='chat-mode'||name==='chat-method'){
    state.chatText=h.chat.querySelector('textarea')?.value??''
    state[name==='chat-mode'?'chatMode':'chatMethod']=value;h.render();return true
  }
  if(name==='suggest'){
    const compose=h.chat.querySelector('textarea')
    if(compose){compose.value=value;compose.focus()}
    return true
  }
  if(name==='pin-message'){
    await h.api('pin',{data:{id:value}});h.notify('Insight pinned');return true
  }
  return false
}
async function chatForm(name,values,node,state,h){
  if(name!=='chat')return false
  if(state.chatPending)return true
  const d=state.data,thread=state.thread,identity=state.identityRevision
  state.chatPending=true;state.chatError='';state.chatText=values.message;h.render()
  try{
    await h.api('chat',{data:{message:values.message,mode:state.chatMode??state.prefs?.mode??'auto',method:state.chatMethod??state.prefs?.method??'funnel',thread,dataset:d.datasetId,scope:state.scope}})
    if(state.thread===thread&&state.identityRevision===identity){
      const result=await h.api('chat?thread='+encodeURIComponent(thread))
      state.messages=result.messages;state.threads=result.threads;state.chatText=''
    }
  }catch(error){if(state.thread===thread&&state.identityRevision===identity)state.chatError=error.message}
  finally{state.chatPending=false;h.render();h.chat.querySelector('textarea')?.focus()}
  return true
}
