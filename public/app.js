
import {$,esc,number,money,percent,title,dateLabel,option,action,empty,cap,card,simpleTable,icon,field,form,grid,select,enableChartInspection} from './ui.js'
import {navigation,basicView,filterBar,campaignDateScope,updateCampaignDates} from './views.js'
import {featureView,featureAction,featureForm,widgetView,chatMarkup,rememberScenarioInput} from './features.js'
import {workspaceView,workspaceAction,workspaceForm,loginForm,enableLayoutDrag} from './workspace.js'
import {adoptAppearance,cancelAppearance,enableAppearance,fillThemePicker,themeTrigger} from './appearance.js'

const main=$('#main'), modal=$('#modal'), chat=$('#chat')
const state={page:'home',scope:{},sort:{key:'visitors',dir:-1},prefs:null, data:null, boot:null,preview:null,forecast:null,query:null,messages:[],thread:'default',identityRevision:0}
let sequence=0,selection=0,activation=Promise.resolve(),controller,toastTimer
async function api(path,options={}){
  const {data,headers,...rest}=options
  const response=await fetch('/api/'+path,{...rest,...(data!==undefined?{method:options.method??'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json',...headers}}:{headers})})
  const result=await response.json()
  if(!response.ok)throw Object.assign(new Error(result.error??'Request failed'),{status:response.status})
  return result
}
function notify(message){const node=$('#toast');node.textContent=message;node.className='toast-live';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{node.className='';node.textContent=''},4600)}
function showModal(name,content){
  modal.innerHTML='<div class="card-header"><h2>'+esc(name)+'</h2>'+action('close','Close','','quiet')+'</div>'+content
  if(!modal.open)modal.showModal()
}
function query(extra={}){
  return new URLSearchParams(Object.entries({dataset:state.boot?.active,...state.scope,...extra}).filter(([,value])=>value!==undefined&&value!=='' )).toString()
}
const helpers={api,notify,showModal,query,modal,chat,refresh,render,bootstrap,selectDataset}
state.widget=key=>widgetView(key,state,helpers)
function shell(){
  const boot=state.boot
  $('#sidebar').innerHTML='<a href="#" class="logo" aria-label="CampusFest overview"><span class="logo-mark">'+icon('campaigns')+'</span><span class="logo-text"><strong>CampusFest</strong><small>Growth Center</small></span></a><p class="sidebar-title">Workspace</p><nav class="nav">'+navigation.map(([key,label])=>'<button type="button" data-action="page" data-value="'+key+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" '+(state.page===key?'aria-current="page"':'')+'>'+icon(key)+'<span>'+esc(label)+'</span></button>').join('')+'</nav><div class="sidebar-foot">CampusFest Delhi<small>Isolated evaluator workspace</small></div>'
  $('#topbar').innerHTML='<div class="top-context">'+action('menu',icon('menu'),'','menu-toggle icon-button')+'<select id="dataset-select" aria-label="Active dataset">'+boot.datasets.filter(row=>!row.archived).map(row=>option(row.id,row.name+(row.mappingVersion?' · v'+row.version+'.'+row.mappingVersion:''),boot.active)).join('')+ '</select>'+cap(state.data?.kind==='plan'?'Simulation':state.data?.editable?'Sandbox':state.data?.kind==='upload'?'Imported dataset':'Historical replay','teal')+'</div><div class="top-actions"><select id="profile-select" aria-label="Demo profile">'+Object.keys(boot.templates.roles).map(role=>option(role,title(role),boot.actor)).join('')+'</select>'+action('chat',icon('spark')+' <span>Copilot</span>','','primary')+'</div>'
  if(boot.membership==='account'){
    $('#profile-select').outerHTML=cap(title(boot.actor),'gray')
    $('#sidebar .sidebar-foot small').textContent='Member workspace'
  }
  $('#topbar .top-actions [data-action="chat"]').insertAdjacentHTML('beforebegin',themeTrigger(state))
  fillThemePicker(state)
  const menu=$('#topbar .menu-toggle')
  menu.setAttribute('aria-label','Toggle workspace navigation')
  menu.setAttribute('aria-expanded',String(document.body.classList.contains('nav-open')))
}
const descriptions={home:'Track acquisition, attendance and spend in one workspace.',funnel:'Follow the identified cohort from first contact to verified attendance.',campaigns:'Compare attributed outcomes and manage growth campaigns.',experiments:'Review leading indicators and decide what to scale, change or stop.',budget:'Plan attendance, test assumptions and review resource constraints.',tasks:'Track owners, deadlines and the next actions for your team.',data:'Profile, map, explore and compare versioned datasets.',settings:'Manage your workspace profile and customize the dashboard.'}
function render(){
  if(!state.boot)return
  shell()
  if(!state.data)return
  const d=state.data
  main.className=(state.viewPrefs??state.prefs)?.density==='compact'?'compact':''
  const name=navigation.find(([key])=>key===state.page)?.[1]??'Overview'
  let content=basicView(state.page,d,state)+featureView(state.page,state,helpers)+workspaceView(state.page,state,helpers)
  if(!content)content=card(name,'',empty('There are no records in this view yet.'))
  const status=d.kind==='historical'?'2025 replay · Delhi':d.kind==='plan'?'Simulation · Delhi':'Dataset workspace'
  main.innerHTML='<div class="page-head"><div><div class="eyebrow"><i class="dot"></i>'+esc(status)+'</div><h1>'+esc(state.page==='home'?'Growth overview':name)+'</h1><p>'+esc(descriptions[state.page])+'</p></div>'+(state.page==='home'?action('page',icon('settings')+' Customize dashboard','settings'):'')+'</div>'+filterBar(d)+'<div class="dashboard">'+content+'<section class="span12 notice">'+d.notices.map(notice=>'<p>'+esc(notice)+'</p>').join('')+'</section></div>'
  if(chat.open)chat.innerHTML=chatMarkup(state,helpers)
}
async function bootstrap(headers){
  state.boot=await api('bootstrap',{headers})
  state.prefs=await api('preferences').catch(error=>error.status===404?null:Promise.reject(error))
  adoptAppearance(state)
  shell()
}
async function refresh(quiet=false){
  if(!state.boot)return
  controller?.abort()
  controller=new AbortController()
  const id=++sequence,signal=controller.signal
  if(!quiet&&!state.data)main.innerHTML='<p class="card" role="status">Loading workspace analytics…</p>'
  try{
    const result=await api('snapshot?'+query(),{signal})
    if(id!==sequence)return
    if(state.data&&state.data.revision!==result.revision){state.forecast=null;state.optimizeResult=null}
    state.data=result
    if(state.page==='home')state.alerts=await api('alerts?'+query(),{signal}).catch(()=>[])
    if(id!==sequence)return
    render()
  }catch(error){
    if(error.name==='AbortError'||id!==sequence)return
    main.innerHTML='<section class="card error"><p>'+esc(error.message)+'</p>'+action('retry','Retry')+'</section>'
  }
}
async function selectDataset(id){
  const request=++selection
  sequence++
  controller?.abort()
  activation=activation.catch(()=>{}).then(()=>api('activate',{data:{id}}))
  await activation
  if(request!==selection)return
  state.boot.active=id; state.scope={}; state.query=null; state.forecast=null;state.profile=null;state.viewPrefs=null;state.optimizeResult=null;state.compare=null;state.alerts=null;state.queryTable=null;state.queryRelationship=null
  await refresh()
}
function routeTo(page){
  if(!navigation.some(([key])=>key===page))return
  if(state.page!==page){cancelAppearance(state);$('#theme-picker').hidePopover()}
  state.page=page
  document.body.classList.remove('nav-open')
  if(location.hash.slice(1)!==page)history.replaceState({},'','#'+page)
  render()
  main.focus({preventScroll:true})
  if(page==='home'&&!state.alerts)refresh()
}
async function control(name,value,button){
  if(name==='page')return routeTo(value)
  if(name==='menu'){button.setAttribute('aria-expanded',String(document.body.classList.toggle('nav-open')));return}
  if(name==='retry')return state.boot?refresh():start()
  if(name==='close'){button.closest('dialog')?.close();return}
  if(name==='clear-filter'){state.scope={};state.forecast=null;state.optimizeResult=null;state.query=null;return refresh()}
  if(name==='campaign'){state.scope=campaignDateScope(state.data,{...state.scope,campaign:state.scope.campaign===value?'':value});state.forecast=null;state.optimizeResult=null;state.query=null;return refresh()}
  if(name==='sort'){state.sort={key:value,dir:state.sort.key===value?-state.sort.dir:1};render();return}
  if(name==='evidence'){
    const row=state.data.evidence.find(item=>item.key===value)
    return showModal(row?.label??title(value),row?'<div class="stack"><p>'+esc(row.formula)+'</p>'+simpleTable(['Value','Numerator','Denominator'],[[esc(number(row.value)),esc(number(row.numerator)),esc(number(row.denominator))]])+'<p class="notice">'+esc(row.source)+' · '+esc(dateLabel(row.scope.asOf))+' · revision '+row.revision+'</p></div>':empty('The active dataset has no confirmed definition for this metric.'))
  }
  if(name==='diagnose'){
    const report=await api('diagnosis?'+query())
    const p=report.period
    const period=p?'<div class="stage"><strong>Matched-week click-through</strong><p>'+esc(dateLabel(p.priorFrom)+' to '+dateLabel(p.priorTo)+' vs. '+dateLabel(p.from)+' to '+dateLabel(p.to))+'</p>'+
      '<p>'+esc(percent(p.before)+' → '+percent(p.after)+' · '+number(p.change*100)+' pp total · '+number(p.mix*100)+' pp mix · '+number(p.within*100)+' pp within campaigns')+'</p><p>'+esc(p.method)+'</p></div>':''
    return showModal('Bottleneck diagnosis','<div class="stack"><p>'+esc(report.assumption)+'</p>'+simpleTable(['From','To','Lost','Conversion'],report.losses.map(row=>[esc(row.from),esc(row.to),esc(number(row.loss)),esc(percent(row.conversion))]))+period+report.suggestions.map(item=>'<div class="stage"><strong>'+esc(item.observation)+'</strong><p>'+esc(item.hypothesis)+' '+esc(item.test)+'</p><p>'+esc(item.owner)+' · '+esc(item.kpi)+'</p></div>').join('')+'</div>')
  }
  if(name==='chat'){chat.innerHTML=chatMarkup(state,helpers);chat.showModal();await featureAction('load-chat','',button,state,helpers);return}
  if(await featureAction(name,value,button,state,helpers))return
  await workspaceAction(name,value,button,state,helpers)
}
document.addEventListener('click',event=>{
  if(event.target.closest('.logo')){event.preventDefault();routeTo('home');return}
  const button=event.target.closest('[data-action]')
  if(button&&!button.disabled)Promise.resolve(control(button.dataset.action,button.dataset.value,button)).catch(error=>notify(error.message))
})
document.addEventListener('change',async event=>{
  try{
    if(event.target.matches('[data-form="filters"] select[name="campaign"]'))return updateCampaignDates(event.target.form,state.data)
    if(event.target.id==='dataset-select')return await selectDataset(event.target.value)
    if(event.target.id==='profile-select') {
      await api('profile',{data:{actor:event.target.value}})
      state.identityRevision++
      state.messages=[];state.thread='default';state.draftPrefs=null;state.plan=null;state.viewPrefs=null;state.chatMode=null;state.chatMethod=null;state.pins=null;state.alerts=null
      state.scenarioDrafts=null;state.forecast=null;state.forecastInputs=null;state.optimizeResult=null
      await bootstrap();await refresh()
    }
    if(event.target.matches('[data-action-change]'))await control(event.target.dataset.actionChange,event.target.value,event.target)
  }catch(error){notify(error.message);render()}
})
document.addEventListener('submit',async event=>{
  const node=event.target
  if(!node.dataset.form)return
  event.preventDefault()
  const values=Object.fromEntries(new FormData(node))
  const button=event.submitter??node.querySelector('button')
  if(button)button.disabled=true
  try{
    const key=node.dataset.form
    if(key==='filters'){state.scope=campaignDateScope(state.data,values);state.forecast=null;state.optimizeResult=null;state.query=null;await refresh()}
    else if(key==='access'){await bootstrap({'X-Demo-Access-Key':values.code});await refresh()}
    else if(!await featureForm(key,values,node,state,helpers))await workspaceForm(key,values,node,state,helpers)
  }catch(error){notify(error.message)}
  finally{if(button)button.disabled=false}
})
async function start(){
  try{
    const initial=location.hash.slice(1)
    if(navigation.some(([id])=>id===initial))state.page=initial
    await bootstrap();await refresh()
  }catch(error){
    main.innerHTML=error.status===401?'<section class="card stack"><h1>CampusFest Growth Center</h1>'+form('access',field('code','Evaluator access code','','password','required'),'Open demo workspace')+loginForm()+'</section>':'<section class="card error"><p>'+esc(error.message)+'</p>'+action('retry','Retry')+'</section>'
  }
}
enableChartInspection()
enableLayoutDrag(state,helpers)
enableAppearance(state,helpers)
document.addEventListener('input',event=>rememberScenarioInput(event.target,state))
document.addEventListener('toggle',event=>{if(event.target.matches?.('[data-solver-details]'))state.solverExpanded=event.target.open},true)
start()
