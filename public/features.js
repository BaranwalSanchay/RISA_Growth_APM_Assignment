
import {esc,$,number,money,percent,title,dateLabel,option,action,empty,cap,card,field,grid,form,select,simpleTable,lineChart,bars,dataAlt,waterfall,icon} from './ui.js'
import {budgetCard,efficiency,risks,methodLabels} from './views.js'
import {chartActions} from './dashboard.js'
const roles=['growth_lead','campaign_manager','data_analyst','finance_manager','operations_lead']
const taskStatuses=['todo','doing','done']
const campaignStatuses=['draft','planned','active','paused','complete']
const opts=(values,selected)=>values.map(value=>option(value,title(value),selected)).join('')
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10)
const editable=state=>state.data?.kind==='plan'
const uploaded=data=>data.attendee||data.kind==='upload'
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
    numericField('budget','Allocation (INR)',row.budget??0,'required min="0"')+numericField('committed','Commitments (INR)',row.committed??0,'required min="0"')+numericField('min','Minimum allocation',row.min??0,'min="0"')+numericField('max','Maximum allocation',row.max??state.plan.cap,'min="0"')+numericField('base','Base contribution',row.base??0,'min="0"')+numericField('stretch','Stretch contribution',row.stretch??0,'min="0"')+
    numericField('visitorTarget','Reported visitor target',row.visitorTarget,'min="0"'))+field('strategy','Objective',row.strategy,'text','maxlength="350"')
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
  const alloc=bars(campaigns(state).map(row=>({id:row.id,name:row.title,value:row.budget})),money,'','',state.data.campaignOptions)
  return card('Campaign allocations','Budget reserved per campaign',alloc,6,buttons(permitted(state,'growth_lead','finance_manager','campaign_manager'),action('transfer','Preview transfer')))+
    card('Pending approvals','Review the exact changes before confirming',plan.proposals.length?'<div class="stack">'+plan.proposals.slice(-8).reverse().map(row=>proposalCard(row,state)).join('')+'</div>':empty('No drafts for this profile.'),6)+
    card('Posted budget ledger','Entries are posted spend. Negative amounts are credits.',simpleTable(['Date','Campaign','Net amount','Explanation'],plan.ledger.map(row=>[esc(dateLabel(row.date)),esc(campaigns(state).find(item=>item.id===row.campaign)?.title??row.campaign),esc(money(row.amount)),esc(row.note)]),'Posted budget ledger'),12,buttons(permitted(state,'growth_lead','finance_manager'),action('edit','Post entry','ledger')))+
    card('Goal versions','Editable registration, attendance and capacity assumptions',simpleTable(['Effective','Registration goal','Visitor goal','Capacity','Budget cap'],plan.goals.map(row=>[esc(dateLabel(row.effective)),esc(number(row.registrations)),esc(number(row.visitors)),esc(number(row.capacity)),esc(money(row.cap))]),'Goal versions'),12,
      buttons(permitted(state,'growth_lead','operations_lead'),action('edit','Set goal','goal')))
}
export function featureView(page,state,h){
  if(['campaigns','tasks','budget','forecast','experiments'].includes(page)&&editable(state)&&!state.plan&&!state.loadingPlan){
    state.loadingPlan=true
    planLoad(state,h,true).catch(error=>h.notify(error.message)).finally(()=>state.loadingPlan=false)
  }
  if(page==='campaigns')return campaignPanel(state)
  if(page==='tasks')return executionPanel(state)
  if(page==='budget'){
    const data=state.data
    const controls=chartActions('finance_bridge',state)
    const bridge=data.charts.finance_bridge.rows.map(row=>({day:row.label,change:row.values[0],spend:row.values[1]}))
    const spend=data.kind==='upload'?card('Spend trend','Confirmed reporting periods',lineChart(data.series,[['spend','Net spend','actual',value=>money(value,data.currency)]])+controls):card('Net spend bridge','Cumulative posted spend with debits and credits.',waterfall(bridge,data.currency)+controls)
    return budgetCard(data,4)+spend+financePanel(state)+optimizationPanel(state)
  }
  if(page==='forecast')return forecastPanel(state)
  if(page==='experiments'&&uploaded(state.data))return risks(state.data,6)+efficiency(state.data,6)+
    card('Experiment results','',empty('Experiment results are unavailable for this dataset. Open Growth plan to review its separate experiments.'))
  if(page==='experiments')return experimentPanel(state)
  return ''
}
export function widgetView(key,state,h){
  if(key==='forecast')return card('Forecast scenarios','Assess projected attendance under an explicit capacity.',action('page','Open Forecast','forecast'),4)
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
    const value=(key,fallback)=>scenarioValue(state,'draft-transfer',key,fallback)
    h.showModal('Preview budget transfer',form('draft-transfer',grid(select('from','Source campaign',campaignOptions(state,value('from','B5')))+select('to','Destination campaign',campaignOptions(state,value('to','B3')))+numericField('amount','Transfer amount (INR)',value('amount',15000),'required min="1"')),'Preview exact changes'))
    const close=h.modal.querySelector('.card-header button')
    close.insertAdjacentHTML('beforebegin','<div class="actions">'+resetTile('transfer','Reset budget transfer inputs')+'</div>')
    close.previousElementSibling.append(close)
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


const scenarioFormNames=['forecast','optimize','solve-allocation','save-scenario','draft-transfer']
function scenarioDrafts(state){
  const key=state.identityRevision+':'+state.data?.datasetId
  const cache=state.scenarioDrafts??=new Map()
  if(!cache.has(key))cache.set(key,{})
  return cache.get(key)
}
function scenarioFormKey(name,state){
  return name==='forecast'?'forecast:'+(state.method??'funnel')+':'+(state.preset??'base'):name
}
function scenarioValue(state,name,field,fallback=''){
  return scenarioDrafts(state)[scenarioFormKey(name,state)]?.[field]??fallback
}
export function rememberScenarioInput(input,state){
  const name=input.form?.dataset.form
  if(!scenarioFormNames.includes(name)||!input.name)return
  const drafts=scenarioDrafts(state),key=scenarioFormKey(name,state)
  drafts[key]={...drafts[key],[input.name]:input.value}
  if(name==='forecast'){
    state.forecast=null
    const output=document.querySelector('[data-forecast-result]')
    if(output)output.hidden=true
  }
  if(name===state.optimizationSource){
    state.optimizeResult=null
    const output=document.querySelector('[data-optimize-result]')
    if(output)output.hidden=true
  }
}
const resetTile=(key,label)=>'<button type="button" class="icon-button quiet tile-reset" data-action="reset-calculator" data-value="'+key+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('reset')+'</button>'
function forecastPanel(state){
  const method=state.method??'funnel', preset=state.preset??'base'
  const configured=state.plan?.defaults??state.boot.strategy?.scenarios??{}
  const scenarios={downside:{registrations:3000,reach:700000,goal:2400,rate:.68},...Object.fromEntries(Object.entries(configured).map(([key,row])=>[key,{registrations:row.registrations,reach:row.reach,goal:row.visitors,rate:row.visitors/row.registrations}]))}
  const observed=state.data.values
  const isUpload=uploaded(state.data)
  const defaults=isUpload?{registrations:observed.registered_people??observed.reported_registrations??'',reach:observed.reported_reach??'',goal:observed.visitor_goal??'',rate:observed.strict_showup_rate??''}:scenarios[preset]
  const result=state.forecast
  const value=(key,fallback)=>scenarioValue(state,'forecast',key,fallback)
  const numeric=(name,label,fallback,attributes)=>numericField(name,label,value(name,fallback),attributes)
  const rateField=(name,label,fallback)=>numeric(name,label,fallback,'min="0" max="1" step="any" required')
  const dayField=(name,label)=>field(name,label,value(name),'date','required')
  let inputs=numeric('registrations','Projected registrations',defaults.registrations,'required min="0"')
  if(method==='funnel')inputs+=select('useReach','Registration input',option('no','Direct registration count',value('useReach','no'))+option('yes','Reported reach proxy',value('useReach','no')))+numeric('reach','Reported reach proxy',defaults.reach,'min="0"')+numeric('yield','Registration yield per reported reach',!isUpload&&defaults.reach?defaults.registrations/defaults.reach:'','min="0" max="1" step="any"')
  if(method==='top_down')inputs=numeric('audience','Addressable unique audience','','required min="0"')+rateField('coverage','Eligible coverage (0–1)','')+rateField('conversion','Registration conversion (0–1)','')
  if(method==='run_rate')inputs=numeric('cumulative','Cumulative actual registrations','','required min="0"')+numeric('observed','Registrations in trailing window','','required min="0"')+numeric('elapsed','Complete observed days','','required min="1"')+numeric('remaining','Remaining eligible days','','required min="0"')+dayField('windowStart','Observed window starts')+dayField('windowEnd','Observed window ends')+dayField('eventClose','Event closes')
  if(method==='bottom_up')inputs+=numeric('cohortA','Acquisition cohort A','','required min="0"')+numeric('cohortB','Acquisition cohort B','','required min="0"')+numeric('overlap','Duplicates to remove',0,'min="0"')+numeric('recovery','Incremental show-up recovery',0,'min="0"')
  if(method!=='historical')inputs+=rateField('showRate','Expected registered show-up (0–1)',defaults.rate)
  const contextFields=numeric('walkIns','Distinct expected walk-ins',0,'min="0"')+numeric('capacity','Capacity assumption',isUpload?'':state.plan?.capacity??state.boot.strategy?.capacity_provisional??4000,'required min="1"')+numeric('goal','Visitor goal',defaults.goal,'min="0"')+numeric('projectedSpend','Projected spend'+(state.data.currency?' ('+state.data.currency+')':''),'','min="0"')
  const forecastFormMarkup=form('forecast','<input type="hidden" name="method" value="'+esc(method)+'">'+grid(inputs+contextFields),'Calculate projection')
  const controls='<div class="row" style="margin-bottom:12px"><label class="row">Method <select data-action-change="method">'+Object.entries(methodLabels).map(([key,label])=>option(key,label,method)).join('')+'</select></label>'+
    (isUpload?'':'<label class="row">Scenario <select data-action-change="preset">'+opts(Object.keys(scenarios),preset)+'</select></label>')+'</div>'
  const preview=result?card('Projection results',methodLabels[result.method],'<div class="stack">'+simpleTable(['Raw visitors','Feasible capacity','Overflow','Goal gap','Budget feasibility'],[[esc(number(result.raw)),esc(number(result.constrained)),esc(number(result.overflow)),esc(number(result.shortfall)),result.canRun===null?(result.projectedSpend===null?'No spend assumption':'Budget cap unavailable'):result.canRun?'Within cap':'Exceeds cap']],'Forecast projection')+
    (result.sensitivity.length?lineChart(result.sensitivity.map(row=>({day:row.rate,visitors:row.visitors})),[['visitors','Projected visitors','forecast']],{xLabel:'Assumed show-up rate',formatX:percent}):'')+
    result.assumptions.map(row=>'<p class="notice">'+esc(row)+'</p>').join('')+
    (editable(state)&&permitted(state,'growth_lead','data_analyst','operations_lead')?form('save-scenario',field('name','Scenario name',scenarioValue(state,'save-scenario','name',title(preset)+' projection'),'text','required maxlength="160"')+
      (result.horizon?'':field('validationClose','Event close for accuracy evaluation (optional)',scenarioValue(state,'save-scenario','validationClose'),'date')),'Save scenario'):'')+'</div>',12).replace('<section ','<section data-forecast-result '):''
  const saved=state.plan?.scenarios??[]
  const outcomeForms=editable(state)&&permitted(state,'growth_lead','data_analyst','operations_lead')?saved.filter(row=>row.eventClose&&row.eventClose<today()).map(row=>
    '<details class="data-alt"><summary>Record final attendance for '+esc(row.name)+'</summary>'+
    form('scenario-outcome','<input type="hidden" name="id" value="'+esc(row.id)+'">'+numericField('actual','Final unique event visitors',row.outcome?.actual,'required min="0"')+
      '<label class="row"><input type="checkbox" name="comparable" required> Finalized unique visitors use the same event scope as the forecast.</label>','Record outcome')+'</details>').join(''):''
  return card('Forecast builder','Estimate attendance with an explicit method, budget and capacity.',controls+forecastFormMarkup,8,resetTile('forecast','Reset forecast inputs'))+preview+
    (saved.length?card('Compare saved scenarios','Projected scenarios and comparable finalized outcomes',simpleTable(['Scenario','Method','Registrations','Raw visitors','Constrained','Goal gap','Final visitors'],saved.map(row=>[esc(row.name),esc(methodLabels[row.result.method]),esc(number(row.result.registrations)),esc(number(row.result.raw)),esc(number(row.result.constrained)),esc(number(row.result.shortfall)),esc(number(row.outcome?.actual))]),'Saved scenarios')+outcomeForms):'')
}
function optimizationPanel(state){
  const data=state.data,currency=data.currency??'INR'
  const baseOptions=data.comparisonChannels.filter(row=>row.cpa>0)
  const pick=(preferred,index)=>baseOptions.some(row=>row.id===preferred)?preferred:baseOptions[index]?.id
  const isUpload=uploaded(data)
  const byCost=isUpload?baseOptions.toSorted((a,b)=>a.cpa-b.cpa):[]
  const from=isUpload?byCost.at(-1)?.id:pick('C02',0)
  const to=isUpload?byCost[0]?.id:pick('C04',baseOptions[0]?.id===from?1:0)
  const channelOptions=selected=>baseOptions.map(row=>option(row.id,row.name,selected)).join('')
  const cap=isUpload?data.values.budget_inr??'':state.plan?.cap??data.values.budget_inr??state.boot.strategy?.budget_cap??300000
  const capacity=isUpload?'':state.plan?.capacity??data.values.capacity??state.boot.strategy?.capacity_provisional??4000
  const entered=(name,key,fallback)=>scenarioValue(state,name,key,fallback)
  const pairValue=(key,fallback)=>entered('optimize',key,fallback)
  const solverValue=(key,fallback)=>entered('solve-allocation',key,fallback)
  const solverNumber=(key,label,fallback,attributes)=>numericField(key,label,solverValue(key,fallback),attributes)
  const preview=state.optimizeResult
  const namedChannel=(key,fallback)=>channelOptions(baseOptions.some(row=>row.id===pairValue(key))?pairValue(key):fallback)
  const pairForm=baseOptions.length>=2?form('optimize',grid(select('from','Reallocate from',namedChannel('from',from))+select('to','Reallocate to',namedChannel('to',to))+
    numericField('amount','Reallocation ('+currency+')',pairValue('amount',15000),'required min="1"')+numericField('capacity','Transfer capacity',pairValue('capacity',capacity),'required min="1"')),'Estimate transfer impact'):
    empty('A transfer estimate needs two campaigns with recorded spend and visitors in the selected dates. Enter your own assumptions below to optimize an allocation.')
  const solverForm=form('solve-allocation',grid(solverNumber('budget','Total cap ('+currency+')',cap,'required min="0"')+solverNumber('capacity','Allocation capacity',capacity,'required min="1"')+
    [1,2].map(i=>field('id'+i,'Channel '+i,solverValue('id'+i,baseOptions[i-1]?.name??''),'text','required maxlength="80"')+solverNumber('commitments'+i,'Spend and commitments '+i,0,'required min="0"')+
      solverNumber('max'+i,'Maximum allocation '+i,Math.floor(cap/2),'required min="0"')+solverNumber('efficiency'+i,'Estimated visitors per '+currency+' '+i,'','required min="0" step="any"')+solverNumber('baseline'+i,'Current allocation '+i,0,'required min="0"')).join('')),'Solve allocation')
  const rate=new Intl.NumberFormat('en-IN',{maximumSignificantDigits:6})
  const output=preview?(preview.allocations?
    simpleTable(['Baseline visitors','Projected visitors','Unallocated budget'],[[esc(number(preview.baseline)),esc(number(preview.projected)),esc(money(preview.remaining,currency))]],'Allocation projection')+
    simpleTable(['Channel','Proposed allocation','Committed floor','Marginal visitors / '+currency],preview.allocations.map(row=>[esc(row.id),esc(money(row.amount,currency)),esc(money(row.floor,currency)),esc(rate.format(row.efficiency))]),'Proposed allocations'):
    preview.raw!=null?simpleTable(['From','To','Raw gain','Capacity-constrained gain','Plan feasibility'],[[esc(preview.from),esc(preview.to),esc(number(preview.raw)),esc(number(preview.projectedGain)),preview.feasible===null?'No linked plan bounds':preview.feasible?'Within linked bounds':'Exceeds linked bounds']],'Transfer estimate'):
    empty(preview.reason??'No feasible allocation.')):''
  return card('Resource optimization','Preview allocation changes with explicitly stated marginal assumptions.','<div class="stack">'+pairForm+'<details data-solver-details'+(state.solverExpanded?' open':'')+'><summary>Optimize a constrained two-channel allocation</summary>'+solverForm+'</details><div data-optimize-result>'+output+(preview?.assumptions??[]).map(line=>'<p class="notice">'+esc(line)+'</p>').join('')+'</div></div>',12,resetTile('optimization','Reset resource optimization inputs'))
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
    select('outcome','Arm outcome',option('other','Other observed conversion',record.outcome??'other')+option('verified_visitors','Verified unique visitors',record.outcome))+
    numericField('controlCost','Control arm cost (INR)',record.controlCost,'min="0" step="any"')+numericField('treatmentCost','Treatment arm cost (INR)',record.treatmentCost,'min="0" step="any"')+
    select('mature','Observation window complete',opts(['no','yes'],record.mature?'yes':'no'))+
    select('independent','Participants independently randomized',opts(['no','yes'],record.independent?'yes':'no'))+
    select('hardStop','Hard guardrail breached',opts(['no','yes'],record.hardStop?'yes':'no'))+
    (row.id==='B4'?select('supervision','Supervision confirmed',option('','Unknown',(record.supervision==null?'':null))+opts(['no','yes'],record.supervision==null?'':record.supervision?'yes':'no')):'')
  const specific={B1:['eligible','rate','cpa'],B3:['weeks','regsPerClub'],B4:['eligible','acceptance','consent'],B5:['eligible','cpa']}[row.id]??[]
  return form('experiment','<input type="hidden" name="id" value="'+esc(row.id)+'">'+grid(inputs+specific.map(key=>numericField(key,title(key),record[key],'min="0" step="any"')).join('')+
    Object.entries(result.limits).map(([key,value])=>numericField(key,title(key),value,'min="0" step="any"')).join('')),'Save experiment')
}
async function forecastAction(name,value,button,state,h){
  if(name==='reset-calculator'){
    const drafts=scenarioDrafts(state)
    if(value==='transfer'){
      delete drafts['draft-transfer']
      await featureAction('transfer','',button,state,h)
      h.modal.querySelector('.tile-reset')?.focus()
      return true
    }
    if(value==='forecast'){
      for(const key of Object.keys(drafts))if(key.startsWith('forecast:')||key==='save-scenario')delete drafts[key]
      state.method=null;state.preset=null;state.forecast=null;state.forecastInputs=null
    }else{
      delete drafts.optimize;delete drafts['solve-allocation']
      state.optimizeResult=null;state.optimizationSource=null
    }
    h.render()
    document.querySelector('[data-action="reset-calculator"][data-value="'+value+'"]')?.focus()
    return true
  }
  if(name==='method'||name==='preset'){state[name]=value;state.forecast=null;h.render();return true}
  if(name==='load-experiments'){
    const dataset=state.data.datasetId
    const experiments=await h.api('experiments')
    if(state.data?.datasetId===dataset){state.experiments=experiments;h.render()}
    return true
  }
  if(name==='experiment-edit'){
    const row=state.experiments.find(row=>row.id===value)
    h.showModal('Edit '+row.name,experimentEdit(row));return true
  }
  return chatAction(name,value,button,state,h)
}
async function forecastForm(name,values,node,state,h){
  if(name==='forecast'){
    const drafts=scenarioDrafts(state),key=scenarioFormKey(name,state),scope=state.scope
    drafts[key]=values
    const result=await h.api('forecast',{data:{inputs:values,scope,datasetId:state.data.datasetId}})
    if(scenarioDrafts(state)!==drafts||scenarioFormKey(name,state)!==key||scope!==state.scope||drafts[key]!==values)return true
    state.forecast=result
    state.forecastInputs=values;h.render();return true
  }
  if(name==='save-scenario'){
    await h.api('scenario',{data:{name:values.name,inputs:{...state.forecastInputs,validationClose:values.validationClose},scope:state.scope,revision:state.data.revision}})
    await planLoad(state,h);await h.refresh(true);h.notify('Scenario saved');return true
  }
  if(name==='scenario-outcome'){
    await h.api('scenario/outcome',{data:{id:values.id,actual:values.actual,comparable:values.comparable==='on',revision:state.data.revision}})
    await planLoad(state,h);await h.refresh(true);h.notify('Forecast outcome recorded');return true
  }
  if(name==='optimize'||name==='solve-allocation'){
    const drafts=scenarioDrafts(state),scope=state.scope,datasetId=state.data.datasetId
    drafts[name]=values
    const input=name==='optimize'?{...values,scope,datasetId}:{datasetId,budget:values.budget,capacity:values.capacity,channels:[1,2].map(i=>Object.fromEntries(['id','commitments','max','efficiency','baseline'].map(key=>[key,values[key+i]])))}
    const result=await h.api('optimize',{data:input})
    if(scenarioDrafts(state)!==drafts||scope!==state.scope||drafts[name]!==values)return true
    state.optimizeResult=result;state.optimizationSource=name
    if(name==='solve-allocation')state.solverExpanded=true
    h.render();return true
  }
  if(name==='experiment'){
    await h.api('experiments',{data:values});state.experiments=await h.api('experiments');h.modal.close();await planLoad(state,h);await h.refresh(true);h.notify('Experiment saved');return true
  }
  return chatForm(name,values,node,state,h)
}


const aiModes=['auto','analyze','diagnose','forecast','what_if','optimize','experiment','execute']
const modeLabel=mode=>mode==='what_if'?'What-if':title(mode)
const replyModes=row=>(row.workflows?.length?row.workflows:[row.mode]).filter(Boolean).map(modeLabel).join(' + ')
function messageEvidence(item){
  const values=item.rows
  const cols=[...new Set(values?.flatMap(row=>Object.keys(row))??[])]
  const scope=[item.scope?.from&&'From '+dateLabel(item.scope.from),item.scope?.asOf&&'Through '+dateLabel(item.scope.asOf),
    item.scope?.campaign&&'Campaign '+item.scope.campaign,item.scope?.track&&'Track '+item.scope.track].filter(Boolean).join(' · ')
  const provenance=[item.source,item.version!=null&&'Dataset version '+item.version,item.revision!=null&&'Revision '+item.revision].filter(Boolean).join(' · ')
  return '<details class="data-alt"><summary>'+esc(item.label)+(item.value!==undefined?' · '+esc(item.unit==='ratio'?percent(item.value):item.unit==='INR'?money(item.value):number(item.value)):'')+'</summary><p>'+esc(item.formula)+'</p><p>'+esc(provenance)+'</p>'+
    (scope?'<p>'+esc(scope)+'</p>':'')+
    (cols.length?simpleTable(cols.map(key=>esc(title(key))),values.map(row=>cols.map(key=>esc(typeof row[key]==='number'?number(row[key]):row[key]??'—'))),item.label):
      item.denominator!=null?simpleTable(['Numerator','Denominator'],[[esc(number(item.numerator)),esc(number(item.denominator))]]):'')+'</details>'
}
function staleMessage(row,state){
  const data=state.data
  return row.datasetId!==data.datasetId||row.revision!==data.revision||['asOf','from','campaign','track'].some(key=>(row.scope?.[key]??'')!==(data.scope[key]??''))
}
const providerNames={gemini:'Gemini',openai:'OpenAI',groq:'Groq',mistral:'Mistral',openrouter:'OpenRouter',cloudflare:'Cloudflare Workers AI'}
function replyDetails(row){
  return [replyModes(row),methodLabels[row.method],providerNames[row.provider]??row.provider,row.model].filter(Boolean).join(' · ')
}
function chatMessage(row,state){
  const assistant=row.role==='assistant'
  const pinned=state.chatPins?.some(pin=>pin.id===row.id)
  const approach=assistant?[replyModes(row),methodLabels[row.method]].filter(Boolean).join(' · '):''
  return '<article class="message '+(assistant?'assistant':'user')+'"'+(row.pending?' data-sending':row.id?' data-message-id="'+esc(row.id)+'"':'')+'><div class="message-meta row"><strong>'+(assistant?'Growth Copilot':'You')+'</strong>'+(approach?'<span class="chat-approach">'+esc(approach)+'</span>':'')+(assistant&&state.data&&staleMessage(row,state)?cap('Earlier context','warn'):'')+
    (assistant&&row.needsMoreEvidence?cap(row.evidence?.some(ref=>ref.value!=null||ref.rows?.length)?'Partial evidence':'Evidence unavailable','warn'):'')+'</div><p class="message-text">'+esc(row.text)+'</p>'+
    (row.evidence??[]).map(messageEvidence).join('')+(row.charts??[]).map(chart=>{
      const catalog=(row.datasetId===state.data?.datasetId?state.data.campaignOptions:[])??[]
      const rows=chart.rows.map(mark=>({...mark,id:catalog.find(item=>item.name===mark.name)?.id??mark.name}))
      return '<div class="stack"><h3>'+esc(chart.label)+' · '+esc(title(chart.y))+'</h3>'+bars(rows,number,'','',catalog)+'</div>'
    }).join('')+
    (row.proposal?proposalCard(row.proposal,state):'')+(assistant?'<div class="chat-message-actions">'+
      '<button type="button" class="quiet" data-action="'+(pinned?'unpin-message':'pin-message')+'" data-value="'+esc(row.id)+'" title="'+(pinned?'Remove this pinned answer':'Keep this answer at the top of the conversation and in Profile &amp; Settings')+'" aria-describedby="chat-pin-help">'+icon('pin')+(pinned?'Unpin insight':'Pin insight')+'</button>'+
      '<details class="chat-reply-details"><summary>Reply details</summary><p>'+esc(replyDetails(row))+'</p>'+(row.scope?.asOf?'<p>'+esc(dateLabel(row.scope.asOf))+'</p>':'')+'</details></div>':'')+'</article>'
}
function pinnedInsightList(pins){
  const preview=text=>{
    const line=text.replace(/\s+/g,' ').trim()
    if(line.length<=200)return line
    const wordEnd=line.lastIndexOf(' ',200)
    return line.slice(0,wordEnd>150?wordEnd:200).trimEnd()+'…'
  }
  return '<details class="chat-pins"><summary>'+icon('pin')+'<span>Pinned insights ('+pins.length+')</span><small>'+esc(preview(pins[0].text))+'</small></summary>'+
    '<ul role="list" aria-label="Pinned answers" tabindex="0">'+pins.map(pin=>'<li><p class="chat-pin-preview" id="pin-preview-'+esc(pin.id)+'">'+esc(preview(pin.text))+'</p>'+
      '<div class="chat-pin-actions"><button type="button" class="quiet" data-action="view-pin" data-value="'+esc(pin.id)+'" aria-describedby="pin-preview-'+esc(pin.id)+'">View insight</button>'+
      '<button type="button" class="quiet" data-action="unpin-message" data-value="'+esc(pin.id)+'" aria-describedby="pin-preview-'+esc(pin.id)+'">Unpin</button></div></li>').join('')+'</ul></details>'
}
function conversationMenu(threads,active,busy){
  const name=label=>'<span class="chat-name"><span class="chat-name-text">'+esc(label)+'</span></span>'
  const disabled=busy||!threads.length
  return '<div class="field chat-thread-field"><span id="chat-thread-label">Conversation</span><details class="chat-thread-menu">'+
    '<summary class="chat-thread-trigger" aria-labelledby="chat-thread-label chat-thread-name" '+(disabled?'aria-disabled="true"':'')+'><span id="chat-thread-name">'+name(active?.label??'New conversation')+'</span></summary>'+
    (disabled?'':'<ul role="list" aria-label="Saved conversations">'+threads.map(row=>'<li><button type="button" class="chat-thread-choice" data-action="chat-thread" data-value="'+esc(row.id)+'" '+(row.id===active?.id?'aria-current="true"':'')+'>'+name(row.label)+(row.id===active?.id?icon('check'):'')+'</button></li>').join('')+'</ul>')+'</details></div>'
}
export function chatMarkup(state){
  const d=state.data, available=state.boot.ai
  const mode=state.chatMode??state.prefs?.mode??'auto', method=state.chatMethod??state.prefs?.method??'funnel'
  const replyLength=state.chatReplyLengthRequest?.value??state.prefs?.replyLength??'concise'
  const busy=Boolean(state.chatLoading||state.chatPending), composing=available&&d&&!state.chatLoadError
  const messages=state.messages.map(row=>chatMessage(row,state)).join('')
  const threads=state.threads??[]
  const active=threads.find(row=>row.id===state.thread)
  const pins=state.chatPins??[]
  const suggestions=d?.kind==='historical'?['Compare Paid Social and College Partnerships','Where is the largest funnel loss?','What was guardian consent in the source?']:d?.kind==='plan'?['Summarize current allocations','What evidence do the experiments need?']:['What can this dataset support?','Which aggregate fields are available?']
  return '<header class="chat-header"><div class="card-header"><div class="chat-heading"><span class="chat-mark">'+icon('spark')+'</span><div><h2 id="chat-title">Growth Copilot</h2><p>'+esc(d?.name??'Workspace')+' · '+esc(dateLabel(d?.scope.asOf))+'</p></div></div>'+action('close','Close','','quiet')+'</div>'+
    '<div class="chat-controls">'+conversationMenu(threads,active,busy)+
    (active?'<button type="button" class="icon-button" data-action="rename-chat" aria-label="Rename conversation" title="Rename conversation" '+(busy?'disabled':'')+'>'+icon('edit')+'</button>':'')+
    '<button type="button" data-action="chat-new" '+(busy?'disabled':'')+'>New chat</button></div>'+
    '<details class="chat-advanced"><summary>Advanced<span class="chat-active-mode">'+esc(modeLabel(mode))+'</span></summary>'+
    '<div class="chat-controls chat-turn-controls"><label class="field">Mode<select data-action-change="chat-mode">'+aiModes.map(key=>option(key,modeLabel(key),mode)).join('')+'</select></label>'+
    '<label class="field"'+(['auto','forecast','what_if'].includes(mode)?'':' hidden')+'>Estimate method<select data-action-change="chat-method">'+Object.entries(methodLabels).map(([key,label])=>option(key,label,method)).join('')+'</select></label>'+
    '<label class="field">Reply length<select data-action-change="chat-reply-length" '+(!state.prefs||state.chatReplyLengthRequest?'disabled':'')+'>'+opts(['concise','detailed'],replyLength)+'</select></label></div></details>'+
    '<span id="chat-pin-help" class="visually-hidden">Pinned answers stay at the top of this conversation and appear in Profile &amp; Settings.</span>'+
    (pins.length?pinnedInsightList(pins):'')+
    '<div class="chat-feedback" role="status"></div></header>'+
    '<div class="messages" role="log" aria-label="Conversation messages" tabindex="0">'+messages+
    (state.chatPending?chatMessage({role:'user',text:state.chatPending,pending:true},state)+'<p class="chat-status chat-typing" role="status"><span class="chat-dots" aria-hidden="true"><i></i><i></i><i></i></span>Copilot is working…</p>':'')+
    (state.chatLoading?'<p class="chat-status" role="status">Loading conversation…</p>':'')+
    (state.chatLoadError?'<div class="chat-empty"><p class="error" role="alert">'+esc(state.chatLoadError)+'</p>'+action('load-chat','Retry loading')+'</div>':'')+
    (!busy&&!state.chatLoadError&&!messages?'<div class="chat-empty"><h3>Start a conversation</h3>'+(composing?'<div class="chat-suggestions">'+suggestions.map(value=>action('suggest',esc(value),value)).join('')+'</div>':'')+'</div>':'')+'</div>'+
    '<footer class="chat-footer">'+(state.chartContext?'<div class="split notice"><span>Attached chart · '+esc(d?.charts[state.chartContext.key]?.title??'Previous scope')+'</span>'+
      action('chart-detach','Remove chart','','quiet')+'</div>':'')+(state.chatError?'<p class="notice error" role="alert">'+esc(state.chatError)+'</p>':'')+
    (!available?(state.boot.publicDemo?'<p class="notice">Copilot requires <a href="/?evaluator=1">evaluator access</a>.</p>':'<p class="notice">AI unavailable. Configure an AI provider on the server. Analytics and scenario tools remain available.</p>'):composing?
      '<form class="chat-composer" data-form="chat"><label class="field">'+(messages?'Ask a follow-up':'Ask about this workspace')+'<textarea name="message" rows="2" maxlength="3000" required '+(busy?'readonly ':'')+'placeholder="'+(messages?'Continue this conversation…':'Ask a question about the current dataset…')+'">'+'\n'+esc(state.chatText??'')+'</textarea></label><button class="primary" type="submit" '+(busy||state.chatReplyLengthRequest?'disabled':'')+'>'+icon('send')+'Send</button></form>':'')+'</footer>'
}
async function chatAction(name,value,button,state,h){
  if(name==='load-chat'||name==='chat-thread'||name==='chat-new'){
    if(state.chatPending||state.chatLoading)return true
    if(name==='chat-thread'){
      const menu=button.closest('.chat-thread-menu')
      menu.open=false
      menu.querySelector('summary').focus({preventScroll:true})
      if(value===state.thread)return true
    }
    if(name!=='load-chat'){
      state.thread=name==='chat-thread'?value:crypto.randomUUID()
      state.messages=[];state.chatPins=[];state.chatText='';state.chatError=''
      h.chatFeedback('')
    }
    state.chatLoadError=''
    if(name==='chat-new'){h.renderChat({latest:true,focus:true});return true}
    const identity=state.identityRevision
    state.chatLoading=true
    h.renderChat()
    try{
      const result=await h.api('chat?thread='+encodeURIComponent(state.thread))
      if(identity===state.identityRevision){state.messages=result.messages;state.threads=result.threads;state.chatPins=result.pins??[]}
    }catch(error){
      if(identity===state.identityRevision)state.chatLoadError=error.message
    }finally{
      if(identity===state.identityRevision){state.chatLoading=false;h.renderChat({latest:true})}
    }
    return true
  }
  if(name==='chat-mode'||name==='chat-method'){
    state[name==='chat-mode'?'chatMode':'chatMethod']=value
    if(name==='chat-mode')h.renderChat()
    return true
  }
  if(name==='chat-reply-length'){
    if(!state.prefs||state.chatReplyLengthRequest)return true
    const boot=state.boot,request={value},revision=state.prefs.revision
    state.chatReplyLengthRequest=request
    const composer=h.chat.querySelector('[type="submit"]')
    button.disabled=true
    if(composer)composer.disabled=true
    try{
      const saved=await h.api('preferences',{data:{replyLength:value,revision}})
      if(boot===state.boot&&saved.revision>=(state.prefs?.revision??-1))state.prefs=saved
    }catch(error){
      if(error.status===409){
        const prefs=await h.api('preferences').catch(()=>null)
        if(boot===state.boot&&prefs&&prefs.revision>=(state.prefs?.revision??-1))state.prefs=prefs
      }
      if(state.chatReplyLengthRequest===request)h.chatFeedback('Reply length could not be saved. '+error.message)
    }finally{
      if(state.chatReplyLengthRequest===request){
        state.chatReplyLengthRequest=null
        button.disabled=false
        h.renderChat()
      }
    }
    return true
  }
  if(name==='suggest'){
    const compose=h.chat.querySelector('textarea')
    if(compose){compose.value=value;compose.dispatchEvent(new Event('input',{bubbles:true}));compose.focus()}
    return true
  }
  if(name==='rename-chat'){
    const thread=state.threads?.find(row=>row.id===state.thread)
    if(thread){
      h.showModal('Rename conversation',form('rename-chat','<input type="hidden" name="thread" value="'+esc(thread.id)+'">'+
        field('label','Conversation name',thread.label,'text','required maxlength="80"')+'<p role="alert" class="danger"></p>','Save name'))
      h.modal.querySelector('[name="label"]').select()
    }
    return true
  }
  if(name==='view-pin'){
    const pin=state.chatPins.find(row=>row.id===value)
    if(pin)h.showModal('Pinned insight','<p class="message-text chat-pin-full">'+esc(pin.text)+'</p>'+
      (pin.evidence??[]).map(messageEvidence).join('')+'<p class="subtext">'+esc(replyDetails(pin))+'</p>')
    return true
  }
  if(name==='pin-message'||name==='unpin-message'){
    if(state.chatPinRequest)return true
    const identity=state.identityRevision,thread=state.thread,pinned=name==='pin-message'
    const request=h.api('pin',{data:{id:value,pinned}})
    state.chatPinRequest=request
    button.disabled=true
    try{
      const result=await request
      if(identity===state.identityRevision){
        if(thread===state.thread)state.chatPins=result.pins
        if(state.pins)state.pins=[...result.pins.filter(pin=>pinned&&pin.id===value),...state.pins.filter(pin=>pin.id!==value)].slice(0,80)
        h.render()
        if(thread===state.thread)h.chatFeedback(pinned?'Pinned to this conversation and saved in Profile & Settings.':'Insight unpinned.')
      }
    }catch(error){
      if(identity===state.identityRevision)h.chatFeedback(error.message)
    }finally{
      if(state.chatPinRequest===request)state.chatPinRequest=null
      button.disabled=false
    }
    return true
  }
  return false
}
async function chatForm(name,values,node,state,h){
  if(name==='rename-chat'){
    const identity=state.identityRevision
    try{
      const renamed=await h.api('chat/thread',{data:values})
      if(identity===state.identityRevision){
        state.threads=state.threads.map(row=>row.id===renamed.id?renamed:row)
        if(h.modal.contains(node))h.modal.close()
        h.renderChat()
      }
    }catch(error){node.querySelector('[role="alert"]').textContent=error.message}
    return true
  }
  if(name!=='chat')return false
  const message=values.message?.trim()
  if(!message||state.chatPending||state.chatLoading||state.chatReplyLengthRequest)return true
  const d=state.data,thread=state.thread,identity=state.identityRevision
  const chartContext=state.chartContext
  if(chartContext&&d.charts[chartContext.key]?.id!==chartContext.id){
    state.chartContext=null
    state.chatError='The chart context changed. Open Ask AI from the current chart to attach it again.'
    h.renderChat({focus:true})
    return true
  }
  state.chatPending=message;state.chatError='';state.chatText='';h.chatFeedback('');h.renderChat({latest:true,focus:true})
  let details=''
  try{
    const {question,...reply}=await h.api('chat',{data:{message,mode:state.chatMode??state.prefs?.mode??'auto',method:state.chatMethod??state.prefs?.method??'funnel',thread,dataset:d.datasetId,scope:chartContext?.scope??state.scope,chartContext}})
    if(state.identityRevision===identity){
      state.chartContext=null
      state.messages=[...state.messages,question,reply].slice(-30)
      const threads=state.threads??[]
      const current=threads.find(row=>row.id===thread)??{id:thread,label:question.text.slice(0,52)}
      state.threads=[current,...threads.filter(row=>row.id!==thread)].slice(0,30)
      details=replyDetails(reply)
    }
  }catch(error){
    if(state.identityRevision===identity){state.chatText=values.message;state.chatError=error.message}
  }finally{
    if(state.identityRevision===identity){
      state.chatPending=null;h.renderChat()
      if(details)h.chatFeedback('Answered with '+details)
    }
  }
  return true
}
