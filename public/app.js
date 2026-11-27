
import {$,esc,number,money,percent,title,dateLabel,option,action,empty,cap,card,simpleTable,icon,field,form,grid,select,enableChartInspection} from './ui.js'
import {navigation,basicView,filterBar,campaignDateScope,updateCampaignDates} from './views.js'
import {featureView,featureAction,featureForm,widgetView,chatMarkup,rememberScenarioInput} from './features.js'
import {workspaceView,workspaceAction,workspaceForm,loginForm,enableLayoutDrag,workspaceProfileName} from './workspace.js'
import {adoptAppearance,cancelAppearance,enableAppearance,fillThemePicker,themeTrigger} from './appearance.js'
import {analyticalPages,navGroups,moduleView,analyticsChart,exportChart,formatMetric,chartPresentation} from './dashboard.js'

const main=$('#main'), modal=$('#modal'), chat=$('#chat')
const state={page:'home',scope:{},sort:{key:'visitors',dir:-1},prefs:null, data:null, boot:null,preview:null,forecast:null,query:null,messages:[],thread:'default',identityRevision:0}
let sequence=0,selection=0,activation=Promise.resolve(),controller,toastTimer,chatFeedbackTimer,chatAtEnd=true
let revisionStream,liveRevision=-1
async function api(path,options={}){
  const {data,headers,...rest}=options
  const response=await fetch('/api/'+path,{...rest,...(data!==undefined?{method:options.method??'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json',...headers}}:{headers})})
  const result=await response.json()
  if(!response.ok)throw Object.assign(new Error(result.error??'Request failed'),{status:response.status})
  return result
}
function notify(message){const node=$('#toast');node.textContent=message;node.className='toast-live';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{node.className='';node.textContent=''},4600)}
function showModal(name,content){
  modal.innerHTML='<div class="card-header"><h2 id="workspace-modal-title">'+esc(name)+'</h2>'+action('close','Close','','quiet')+'</div>'+content
  if(!modal.open)modal.showModal()
}
function query(extra={}){
  return new URLSearchParams(Object.entries({dataset:state.boot?.active,...state.scope,...extra}).filter(([,value])=>value!==undefined&&value!=='' )).toString()
}
const helpers={api,notify,showModal,query,modal,chat,refresh,render,renderChat,resetChat,chatFeedback,bootstrap,selectDataset,stopRevisionStream}
function stopRevisionStream(){
  revisionStream?.close()
  revisionStream=null
  liveRevision=-1
}
function showRevisionNotice(){
  const notice=$('#workspace-live-update')
  if(!notice||!state.data)return
  const newer=liveRevision>state.data.revision
  if(newer===Boolean(notice.firstChild))return
  notice.innerHTML=newer?'<div class="notice">Workspace data changed. '+action('refresh-live','Refresh workspace')+'</div>':''
}
function chatFeedback(message){
  clearTimeout(chatFeedbackTimer)
  const status=chat.querySelector('.chat-feedback')
  if(!chat.open||!status)return
  status.textContent=message
  if(message)chatFeedbackTimer=setTimeout(()=>{status.textContent=''},4000)
}
function resetChat(){
  state.identityRevision++
  state.chartContext=null
  chatFeedback('')
  chatAtEnd=true
  Object.assign(state,{thread:'default',threads:[],messages:[],chatPins:[],chatPinRequest:null,chatReplyLengthRequest:null,chatText:'',chatError:'',chatLoadError:'',chatLoading:false,chatPending:null,chatMode:null,chatMethod:null})
  if(chat.open)chat.close()
  chat.replaceChildren()
}
const nearChatEnd=log=>log.scrollHeight-log.clientHeight-log.scrollTop<32
function growChatInput(){
  const input=chat.querySelector('textarea[name="message"]')
  if(!input)return
  const log=chat.querySelector('.messages')
  const atEnd=nearChatEnd(log)
  const scrollTop=log.scrollTop
  input.style.height='auto'
  const border=input.offsetHeight-input.clientHeight
  input.style.height=(input.scrollHeight+border)+'px'
  log.scrollTop=atEnd?log.scrollHeight:scrollTop
}
function renderChat({latest=false,focus=false}={}){
  if(!chat.open)return
  const log=chat.querySelector('.messages'), active=document.activeElement
  const atEnd=nearChatEnd(log)
  const composer=active?.matches('#chat textarea')
  const selection=composer?[active.selectionStart,active.selectionEnd]:null
  const control=chat.contains(active)&&(active.dataset.actionChange??active.dataset.action)
  const scrollTop=log.scrollTop
  const template=document.createElement('template')
  template.innerHTML=chatMarkup(state)
  const [header,transcript,footer]=template.content.children
  header.querySelector('.chat-feedback').replaceWith(chat.querySelector('.chat-feedback'))
  const pinned=header.querySelector('.chat-pins'),previousPins=chat.querySelector('.chat-pins')
  const advanced=header.querySelector('.chat-advanced'),previousAdvanced=chat.querySelector('.chat-advanced')
  if(advanced&&previousAdvanced?.open)advanced.open=true
  const pinScroll=previousPins?.querySelector('ul').scrollTop
  if(pinned&&previousPins?.open)pinned.open=true
  const before=Array.from(log.children),after=Array.from(transcript.children)
  const existing=new Map(before.filter(node=>node.dataset.messageId).map(node=>[node.dataset.messageId,node]))
  for(const node of after){
    const previous=existing.get(node.dataset.messageId)
    if(!previous)continue
    const details=node.querySelectorAll('details')
    previous.querySelectorAll('details').forEach((item,index)=>{if(item.open&&details[index])details[index].open=true})
  }
  let shared=0
  while(before[shared]?.isEqualNode(after[shared]))shared++
  for(const child of before.slice(shared))child.remove()
  log.append(...after.slice(shared))
  chat.firstElementChild.replaceWith(header)
  if(pinned?.open)pinned.querySelector('ul').scrollTop=pinScroll??0
  chat.lastElementChild.replaceWith(footer)
  growChatInput()
  log.scrollTop=latest||atEnd?log.scrollHeight:scrollTop
  chatAtEnd=nearChatEnd(log)
  if(focus||composer){
    const next=chat.querySelector('textarea')
    next?.focus({preventScroll:true})
    if(selection)next?.setSelectionRange(...selection)
  }else if(active?.matches('.chat-thread-trigger')){
    chat.querySelector('.chat-thread-trigger')?.focus({preventScroll:true})
  }else if(active?.matches('.chat-advanced > summary')){
    advanced?.querySelector('summary')?.focus({preventScroll:true})
  }else if(control&&!active.isConnected){
    const next=Array.from(chat.querySelectorAll('[data-action-change],[data-action]')).find(node=>
      !node.disabled&&(node.dataset.actionChange??node.dataset.action)===control&&node.dataset.value===active.dataset.value)
      ??chat.querySelector('[data-action="close"]')
    next?.focus({preventScroll:true})
  }
}
state.widget=key=>widgetView(key,state,helpers)
const visiblePage=key=>key!=='tracks'||Boolean(state.data?.hasTracks||state.boot?.datasets.find(row=>row.id===state.boot.active)?.mapping?.fields?.track)
const sidebarLabels={
  home:'Overview',marketing:'Marketing',funnel:'Funnel',audience:'Audience',
  attendance:'Attendance',budget:'Budget',forecast:'Forecasting',experiments:'Experiments',tasks:'Execution',
  tracks:'Event Track',data:'Data Workspace'
}
function sidebarProfile(boot,active){
  const name=esc(workspaceProfileName(boot))
  return '<details class="sidebar-profile"><summary title="'+name+'" aria-label="'+name+'"'+(active?' aria-current="page"':'')+'><span class="profile-avatar">'+icon('user')+'</span>'+
    '<span class="profile-name">'+name+'</span></summary><div class="sidebar-profile-actions">'+
    '<p class="profile-menu-name">'+name+'</p>'+
    action('profile-section',icon('user')+' Profile','workspace-identity')+
    action('page',icon('settings')+' Settings','settings')+
    action('profile-section',icon('campaigns')+' Dashboard layout','dashboard-layout')+
    (boot.membership==='isolated_demo'&&boot.accountLogin?action('account-login','Sign in as member'):'')+
    action('sign-out','Sign out')+'</div></details>'
}
function shell(){
  const boot=state.boot
  const groups=navGroups.map(([label,...keys])=>{
    const heading=label==='Planning & operations'
      ? 'Planning<span class="nav-group-qualifier"> &amp; operations</span>'
      : esc(label)
    const items=keys.filter(visiblePage).map(key=>{
      const name=analyticalPages[key][0]
      return '<button type="button" data-action="page" data-value="'+key+'" title="'+esc(name)+'" aria-label="'+esc(name)+'" '+(state.page===key?'aria-current="page"':'')+'>'+icon(key)+'<span>'+esc(sidebarLabels[key]??name)+'</span></button>'
    }).join('')
    return '<details data-nav-group="'+esc(label)+'" '+(state.navGroups?.[label]!==false?'open':'')+
      '><summary aria-label="'+esc(label)+'"><span>'+heading+'</span></summary>'+items+'</details>'
  }).join('')
  $('#sidebar').innerHTML='<div class="sidebar-content"><a href="#home" class="logo" aria-label="CampusFest overview"><span class="logo-mark">'+icon('campaigns')+'</span><strong class="logo-text">Dashboard</strong></a><nav class="nav" aria-label="Analytical modules">'+groups+'</nav>'+sidebarProfile(boot,state.page==='settings')+'</div>'
  $('#topbar').innerHTML='<div class="top-context">'+action('menu',icon('menu'),'','menu-toggle icon-button')+'<select id="dataset-select" aria-label="Active dataset">'+boot.datasets.filter(row=>!row.archived).map(row=>option(row.id,row.name+(row.mappingVersion?' · v'+row.version+'.'+row.mappingVersion:''),boot.active)).join('')+ '</select>'+cap(state.data?.kind==='plan'?'Simulation':state.data?.editable?'Sandbox':state.data?.kind==='upload'?'Imported dataset':'Historical Data Analysis','teal')+'</div><div class="top-actions"><select id="profile-select" aria-label="Demo profile">'+Object.keys(boot.templates.roles).map(role=>option(role,title(role),boot.actor)).join('')+'</select>'+action('chat',icon('spark')+' <span>Copilot</span>','','primary')+'</div>'
  if(boot.membership==='account'){
    $('#profile-select').outerHTML=cap(title(boot.actor),'gray')
  }
  $('#topbar .top-actions [data-action="chat"]').insertAdjacentHTML('beforebegin',themeTrigger(state))
  fillThemePicker(state)
  const menu=$('#topbar .menu-toggle')
  menu.setAttribute('aria-label','Toggle workspace navigation')
  menu.setAttribute('aria-controls','sidebar')
  menu.setAttribute('aria-expanded',String(document.body.classList.contains('nav-open')))
}
function render(){
  if(!state.boot)return
  if(state.page==='tracks'&&state.data&&!visiblePage('tracks')){
    state.page='home'
    history.replaceState({},'','#home')
  }
  shell()
  if(!state.data)return
  const d=state.data
  main.className=(state.viewPrefs??state.prefs)?.density==='compact'?'compact':''
  const name=navigation.find(([key])=>key===state.page)?.[1]??'Overview'
  let content=moduleView(state.page,state)+basicView(state.page,d,state)+featureView(state.page,state,helpers)+workspaceView(state.page,state,helpers)
  if(state.page==='insights'&&state.pins?.length)content+=card('Pinned insights','Saved evidence from this dataset',state.pins.map(row=>
    '<div class="stage"><strong>'+esc(title(row.mode))+'</strong><p>'+esc(row.text)+'</p><small>Revision '+esc(row.revision)+'</small></div>').join(''))
  if(!content)content=card(name,'',empty('There are no records in this view yet.'))
  const status=d.attendee?'Attendee dashboard':d.kind==='historical'?'2025 Dashboard · Delhi':d.kind==='plan'?'Simulation · Delhi':'Dataset workspace'
  const focusedSection=main.querySelector('.card[tabindex="-1"]:focus')?.id
  main.innerHTML='<div class="page-head"><div><div class="eyebrow"><i class="dot"></i>'+esc(status)+'</div><h1>'+esc(name)+'</h1><p>'+esc(analyticalPages[state.page][1])+'</p></div>'+(state.page==='home'?action('page',icon('settings')+' Customize dashboard','settings'):'')+'</div><div id="workspace-live-update" role="status"></div>'+filterBar(d)+'<div class="dashboard">'+content+'<section class="span12 notice">'+d.notices.map(notice=>'<p>'+esc(notice)+'</p>').join('')+'</section></div>'
  showRevisionNotice()
  if(focusedSection)document.getElementById(focusedSection)?.focus({preventScroll:true})
  renderChat()
}
async function bootstrap(headers){
  const evaluator=new URLSearchParams(location.search).get('evaluator')==='1'
  state.boot=await api('bootstrap'+(evaluator?'?evaluator=1':''),{headers})
  state.prefs=await api('preferences').catch(error=>error.status===404?null:Promise.reject(error))
  adoptAppearance(state)
  shell()
  stopRevisionStream()
  if(state.boot.realtime){
    const stream=new EventSource('/api/workspace/revisions')
    revisionStream=stream
    stream.addEventListener('revision',event=>{
      if(revisionStream!==stream)return
      const revision=Number(event.data)
      if(Number.isSafeInteger(revision)&&revision>liveRevision){liveRevision=revision;showRevisionNotice()}
    })
    stream.addEventListener('unavailable',()=>{
      if(revisionStream===stream)notify('Live workspace updates are temporarily unavailable. You can still refresh the dashboard.')
    },{once:true})
  }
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
    if(['settings','insights'].includes(state.page)&&!state.pins){
      const pins=await api('pins',{signal}).catch(()=>null)
      if(id===sequence&&!state.pins)state.pins=pins
    }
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
  resetChat()
  state.data=null;state.pins=null
  state.boot.active=id; state.scope={}; state.query=null; state.forecast=null;state.profile=null;state.viewPrefs=null;state.optimizeResult=null;state.compare=null;state.alerts=null;state.queryTable=null;state.queryRelationship=null
  state.experiments=null;state.plan=null
  state.chartSort=null;state.chartTypes=null;state.chartColumns=null
  if(state.preview?.remapId)state.preview=null
  await refresh()
}
function routeTo(page,sectionId){
  if(!navigation.some(([key])=>key===page)||!visiblePage(page))return
  const pageChanged=state.page!==page
  if(pageChanged){cancelAppearance(state);$('#theme-picker').hidePopover()}
  const menuWasOpen=document.body.classList.contains('nav-open')
  state.page=page
  document.body.classList.remove('nav-open')
  if(location.hash.slice(1)!==page)history.replaceState({},'','#'+page)
  render()
  const section=sectionId&&document.getElementById(sectionId)
  if(section){
    section.scrollIntoView({block:'start'})
    section.focus({preventScroll:true})
  }else{
    if(pageChanged||menuWasOpen||page==='settings')window.scrollTo(0,0)
    main.focus({preventScroll:true})
  }
  if(page==='home'&&!state.alerts)refresh()
  if(['settings','insights'].includes(page)&&!state.pins)refresh()
}
function rerenderChart(key,button){
  const section=button.closest('[data-dashboard-chart]')
  if(!section)return
  const dialog=modal.contains(section),wasOpen=Boolean(button.closest('.data-alt[open]'))
  const selector=button.dataset.actionChange?'[data-action-change]':'[data-action]'
  const value=button.dataset.actionChange??button.dataset.value
  section.outerHTML=analyticsChart(key,state,dialog)
  const replacement=(dialog?modal:main).querySelector('[data-dashboard-chart="'+key+'"]')
  if(wasOpen&&replacement?.querySelector('.data-alt'))replacement.querySelector('.data-alt').open=true
  Array.from(replacement?.querySelectorAll(selector)??[]).find(node=>(node.dataset.actionChange??node.dataset.value)===value)?.focus()
}
async function chartControl(name,value,button){
  const [operation,keyFromName,index]=name.split(':')
  const key=keyFromName??value.split(':')[0]
  const chart=state.data?.charts?.[key]
  if(!chart)return
  if(operation==='chart-expand'){
    modal.classList.add('wide-chart-dialog')
    return showModal(chart.title,analyticsChart(key,state,true))
  }
  if(operation==='chart-export')return exportChart(chart,state)
  if(operation==='chart-save-view'){
    const identity=state.identityRevision,dataset=state.data.datasetId
    const prefs=await api('preferences',{data:{revision:state.prefs.revision,chartView:{dataset,key,...chartPresentation(key,state)}}})
    if(identity!==state.identityRevision)return
    state.prefs=prefs
    for(const field of ['chartTypes','chartColumns','chartSort'])if(state[field])delete state[field][key]
    rerenderChart(key,button)
    return notify('Chart view saved for this dataset and profile.')
  }
  if(operation==='chart-source'){
    const {data}=state
    const refs=data.evidence.filter(row=>chart.metrics.includes(row.key))
    return showModal(chart.title+' source','<div class="stack"><p>'+esc(chart.source)+'</p><p class="notice">'+
      esc([data.name,'v'+data.version+'.'+data.mappingVersion,'revision '+data.revision,data.scope.from,data.scope.asOf,data.scope.campaign,chart.id].filter(Boolean).join(' · '))+
      '</p>'+refs.map(row=>'<div class="stage"><strong>'+esc(row.label)+'</strong><p>'+esc(row.formula)+'</p><p>'+esc(row.fields.join(', '))+'</p>'+
      (row.reason?'<p>'+esc(row.reason)+'</p>':'')+action('evidence','Inspect metric',row.key,'quiet')+'</div>').join('')+'</div>')
  }
  if(operation==='chart-pin'){
    const prefs=state.prefs,widget='chart_'+key
    if(prefs.widgets.some(item=>(item.key??item)===widget))return notify('This widget is already pinned to your overview.')
    const identity=state.identityRevision
    const saved=await api('preferences',{data:{revision:prefs.revision,widgets:[...prefs.widgets,{key:widget,size:6}],density:prefs.density,mode:prefs.mode,method:prefs.method}})
    if(identity!==state.identityRevision)return
    state.prefs=saved
    state.draftPrefs=null
    const badge=document.createElement('span')
    badge.className='pill gray'
    badge.textContent='Pinned'
    button.replaceWith(badge)
    return notify('Widget pinned to Executive Overview.')
  }
  if(operation==='chart-ask'){
    if(state.chatPending)return notify('Wait for the current Copilot response to finish.')
    const {version,mappingVersion,revision,datasetId}=state.data
    state.chartContext={key,id:chart.id,version,mappingVersion,revision,datasetId,scope:state.data.scope}
    state.chatText='What stands out in '+chart.title.toLowerCase()+'? Explain the evidence and what to investigate next.'
    if(modal.open)modal.close()
    await control('chat','',button)
    return renderChat({focus:true})
  }
  if(operation==='chart-type'){
    state.chartTypes??={}
    state.chartTypes[key]=value
  }else if(operation==='chart-column'){
    const column=Number(index)
    state.chartColumns??={}
    const {hidden}=chartPresentation(key,state)
    state.chartColumns[key]=button.checked?hidden.filter(item=>item!==column):[...hidden,column]
  }else if(operation==='chart-sort'){
    const column=Number(value.split(':')[1])
    state.chartSort??={}
    const {sort}=chartPresentation(key,state)
    state.chartSort[key]={index:column,direction:sort?.index===column?-sort.direction:1}
  }
  rerenderChart(key,button)
}
async function control(name,value,button){
  if(name==='page')return routeTo(value)
  if(name==='profile-section')return routeTo('settings',value)
  if(name==='menu'){
    const expanded=document.body.classList.toggle('nav-open')
    button.setAttribute('aria-expanded',String(expanded))
    if(expanded)window.scrollTo(0,0)
    return
  }
  if(name==='retry')return state.boot?refresh():start()
  if(name==='refresh-live'){
    state.plan=null
    state.compare=null
    state.query=null
    const active=state.boot.active
    await bootstrap()
    if(state.boot.active!==active){state.scope={};state.viewPrefs=null;resetChat()}
    return refresh()
  }
  if(name==='close'){button.closest('dialog')?.close();return}
  if(name==='chart-detach'){state.chartContext=null;return renderChat({focus:true})}
  if(['campaign','track'].includes(name)&&modal.contains(button))modal.close()
  if(name==='clear-filter'){state.scope={};state.forecast=null;state.optimizeResult=null;state.query=null;return refresh()}
  if(name==='campaign'){state.scope=campaignDateScope(state.data,{...state.scope,campaign:state.scope.campaign===value?'':value});state.forecast=null;state.optimizeResult=null;state.query=null;return refresh()}
  if(name==='track'){
    if(!state.data.trackOptions.includes(value))return
    state.scope={...state.scope,track:state.scope.track===value?'':value}
    state.forecast=null;state.optimizeResult=null;state.query=null
    return refresh()
  }
  if(name==='sort'){state.sort={key:value,dir:state.sort.key===value?-state.sort.dir:1};render();return}
  if(name.startsWith('chart-'))return chartControl(name,value,button)
  if(name==='evidence'){
    const row=state.data.evidence.find(item=>item.key===value)
    return showModal(row?.label??title(value),row?'<div class="stack"><p>'+esc(row.formula)+'</p>'+
      (row.reason?empty(row.reason):'')+simpleTable(['Value','Numerator','Denominator'],[[esc(formatMetric(row.value,row.unit,row.currency)),esc(number(row.numerator)),esc(number(row.denominator))]])+
      '<dl class="metric-source"><dt>Source</dt><dd>'+esc(row.source)+'</dd><dt>Required fields</dt><dd>'+esc(row.fields.join(', '))+'</dd><dt>Grain</dt><dd>'+esc(row.grain)+
      '</dd><dt>Preferred direction</dt><dd>'+esc(title(row.direction))+'</dd><dt>Supported filters</dt><dd>'+esc(row.filters.join(', ')||'Dataset version only')+
      '</dd><dt>Scope</dt><dd>'+esc([row.scope.from,row.scope.asOf,row.scope.campaign,row.scope.track].filter(Boolean).join(' · ')||'Default scope')+
      '</dd><dt>Coverage</dt><dd>'+esc([row.coverage.start,row.coverage.end].filter(Boolean).join(' – ')||'Undated')+'</dd></dl>'+
      '<p class="notice">Dataset '+esc(row.datasetId)+' · version '+row.version+'.'+row.mappingVersion+' · revision '+row.revision+' · evidence '+esc(row.id)+'</p></div>':empty('The active dataset has no confirmed definition for this metric.'))
  }
  if(name==='diagnose'){
    const report=await api('diagnosis?'+query())
    const p=report.period
    const period=p?'<div class="stage"><strong>Matched-week click-through</strong><p>'+esc(dateLabel(p.priorFrom)+' to '+dateLabel(p.priorTo)+' vs. '+dateLabel(p.from)+' to '+dateLabel(p.to))+'</p>'+
      '<p>'+esc(percent(p.before)+' → '+percent(p.after)+' · '+number(p.change*100)+' pp total · '+number(p.mix*100)+' pp mix · '+number(p.within*100)+' pp within campaigns')+'</p><p>'+esc(p.method)+'</p></div>':''
    return showModal('Bottleneck diagnosis','<div class="stack"><p>'+esc(report.assumption)+'</p>'+simpleTable(['From','To','Lost','Conversion'],report.losses.map(row=>[esc(row.from),esc(row.to),esc(number(row.loss)),esc(percent(row.conversion))]))+period+report.suggestions.map(item=>'<div class="stage"><strong>'+esc(item.observation)+'</strong><p>'+esc(item.hypothesis)+' '+esc(item.test)+'</p><p>'+esc(item.owner)+' · '+esc(item.kpi)+'</p></div>').join('')+'</div>')
  }
  if(name==='chat'){chat.innerHTML=chatMarkup(state);chat.showModal();growChatInput();await featureAction('load-chat','',button,state,helpers);return}
  if(await featureAction(name,value,button,state,helpers))return
  await workspaceAction(name,value,button,state,helpers)
}
document.addEventListener('click',event=>{
  const profile=$('.sidebar-profile[open]')
  if(profile&&!profile.contains(event.target))profile.open=false
  if(event.target.closest('.logo')){event.preventDefault();routeTo('home');return}
  const button=event.target.closest('[data-action]')
  if(button&&profile?.contains(button)){
    profile.querySelector('summary').focus({preventScroll:true})
    profile.open=false
  }
  if(button&&!button.disabled)Promise.resolve(control(button.dataset.action,button.dataset.value,button)).catch(error=>notify(error.message))
})
document.addEventListener('keydown',event=>{
  const profile=event.target.closest?.('.sidebar-profile[open]')
  if(event.key==='Escape'&&profile){
    profile.open=false
    profile.querySelector('summary').focus({preventScroll:true})
    event.preventDefault()
  }
})
document.addEventListener('focusout',event=>{
  const profile=event.target.closest?.('.sidebar-profile[open]')
  if(profile&&event.relatedTarget&&!profile.contains(event.relatedTarget))profile.open=false
})
chat.addEventListener('click',event=>{
  if(event.target.closest('.chat-thread-trigger[aria-disabled="true"]'))event.preventDefault()
  if(!event.target.closest('.chat-thread-menu')){
    const menu=chat.querySelector('.chat-thread-menu[open]')
    if(menu)menu.open=false
  }
})
chat.addEventListener('focusout',event=>{
  const menu=event.target.closest('.chat-thread-menu[open]')
  if(menu&&event.relatedTarget&&!menu.contains(event.relatedTarget))menu.open=false
})
chat.addEventListener('input',event=>{
  if(event.target.matches('textarea[name="message"]')){state.chatText=event.target.value;growChatInput()}
})
chat.addEventListener('scroll',event=>{
  if(event.target.matches('.messages'))chatAtEnd=nearChatEnd(event.target)
},true)
addEventListener('resize',()=>{
  if(!chat.open)return
  growChatInput()
  const log=chat.querySelector('.messages')
  if(chatAtEnd)log.scrollTop=log.scrollHeight
})
chat.addEventListener('keydown',event=>{
  const menu=event.target.closest('.chat-thread-menu[open]')
  if(event.key==='Escape'&&menu){
    event.preventDefault()
    menu.open=false
    menu.querySelector('summary').focus()
    return
  }
  if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing&&event.target.matches('textarea[name="message"]:not([readonly])')){
    event.preventDefault()
    event.target.form.requestSubmit()
  }
})
document.addEventListener('change',async event=>{
  try{
    if(event.target.matches('[data-form="filters"] select[name="campaign"]'))return updateCampaignDates(event.target.form,state.data)
    if(event.target.id==='dataset-select')return await selectDataset(event.target.value)
    if(event.target.id==='profile-select') {
      await api('profile',{data:{actor:event.target.value}})
      resetChat()
      state.draftPrefs=null;state.plan=null;state.viewPrefs=null;state.pins=null;state.alerts=null
      state.chartSort=null;state.chartTypes=null;state.chartColumns=null;state.compare=null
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
document.addEventListener('toggle',event=>{
  if(!event.target.matches?.('[data-nav-group]')||!event.target.isConnected)return
  state.navGroups??={}
  state.navGroups[event.target.dataset.navGroup]=event.target.open
},true)
modal.addEventListener('close',()=>modal.classList.remove('wide-chart-dialog'))
start()
