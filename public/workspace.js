
import {esc,$,number,money,title,dateLabel,option,action,empty,cap,card,field,form,grid,select,simpleTable,dataAlt,icon} from './ui.js'
import {methodLabels,widgetFamily} from './views.js'
import {adoptAppearance,appearanceSection} from './appearance.js'
import {widgetTitle} from './dashboard.js'
const roles=['growth_lead','campaign_manager','data_analyst','finance_manager','operations_lead']
const modes=['auto','analyze','diagnose','forecast','what_if','optimize','experiment','execute']
const rolesMapping=['date','group','registrations','visitors','spend','reach','impressions','clicks','sessions','form_starts','track']
const roleLabel={date:'Reporting date',group:'Campaign or channel group',registrations:'Additive reported registrations',visitors:'Additive reported visitors',spend:'Posted net spend',reach:'Reported reach',impressions:'Impressions',clicks:'Clicks',sessions:'Landing-page sessions',form_starts:'Registration form starts',track:'Event track (explicit mapping)'}
const labelWidget={kpis:'Key metrics',trend:'Attendance & registration trend',funnel:'Attendee funnel',budget:'Budget utilization',efficiency:'Campaign efficiency',risks:'Signals to review',campaigns:'Campaign performance',spend:'Posted spend',tasks:'Execution'}
const displayWidget=key=>labelWidget[widgetFamily(key)]??widgetTitle(key)??title(key)
const isDemo=state=>state.boot.membership==='isolated_demo'
export const workspaceProfileName=boot=>boot.displayName?.trim()||(boot.membership==='isolated_demo'?'Sanchay Baranwal':title(boot.actor))
const canImport=state=>['growth_lead','data_analyst'].includes(state.boot.actor)
const activeDataset=state=>state.boot.datasets.find(row=>row.id===state.boot.active)
const options=(items,selected)=>items.map(item=>option(item,title(item),selected)).join('')
const datasetOptions=(state,selected,excluded='')=>state.boot.datasets.filter(record=>record.id!==excluded).map(record=>option(record.id,record.name+(record.mappingVersion?' · v'+record.version+'.'+record.mappingVersion:''),selected)).join('')
const editablePrefs=state=>state.draftPrefs??{widgets:(state.prefs?.widgets??[]).map(row=>typeof row==='string'?{key:row,size:null}:{...row}),density:state.prefs?.density??'comfortable',mode:state.prefs?.mode??'auto',method:state.prefs?.method??'funnel'}
function availableWidgets(state,draft){
  const used=new Set(draft.widgets.map(row=>widgetFamily(row.key)))
  return (state.prefs?.library??[]).filter(key=>{
    const family=widgetFamily(key)
    if(used.has(family))return false
    used.add(family)
    return true
  })
}
function preferencesView(state){
  const prefs=state.prefs,draft=editablePrefs(state),available=availableWidgets(state,draft)
  const roleName=title(state.boot.actor),profileName=workspaceProfileName(state.boot)
  const items=draft.widgets.map((row,index)=>[
    '<span class="widget-label"><span data-widget-handle="'+esc(row.key)+'" class="widget-grip" title="Drag to reorder" aria-hidden="true">'+icon('grip')+'</span>'+esc(displayWidget(row.key))+'</span>',row.key==='kpis'?'<small>Full KPI row</small>':
      '<label class="row"><span class="visually-hidden">Width for '+esc(displayWidget(row.key))+'</span><select data-action-change="widget-size:'+esc(row.key)+'">'+option('auto','Auto',row.size==null?'auto':'')+option('4','One third',String(row.size))+option('6','One half',String(row.size))+option('12','Full width',String(row.size))+'</select></label>',
    '<div class="actions">'+(index?action('widget-up','Move up',row.key):'')+(index<draft.widgets.length-1?action('widget-down','Move down',row.key):'')+action('widget-remove','Remove',row.key,'quiet danger')+'</div>'
  ])
  const capText=(actor)=>({growth_lead:'Manage campaigns, tasks and goals. Approve budget changes.',campaign_manager:'Edit assigned campaigns and tasks. Preview transfers for review.',data_analyst:'Import and map datasets. Explore analytics and save scenarios.',finance_manager:'Post ledger entries and approve allocation transfers.',operations_lead:'Manage execution tasks and capacity planning.'})[actor]
  return appearanceSection(state,draft.density)+card('Workspace identity',isDemo(state)?'Isolated evaluator demo':'Member account',
    '<div class="stack"><p><strong>'+esc(profileName)+'</strong></p>'+
    (profileName!==roleName?'<p>'+esc(roleName)+'</p>':'')+'<p>'+esc(capText(state.boot.actor))+'</p><div class="actions">'+
    (state.boot.accountLogin?action('account-login','Sign in as member'):'')+action('sign-out','Sign out')+(isDemo(state)?action('reset-demo','Reset demo','','danger'):'')+'</div></div>',4,'','workspace-identity')+
    card('Dashboard layout','Drag widgets to reorder them, or use the Move buttons. Save to apply the layout.',
      '<div class="stack">'+simpleTable(['Widget','Width','Order and visibility'],items,'Dashboard layout editor')+
      '<div class="row"><label class="row">Add widget <select data-action-change="widget-add"'+(available.length?'':' disabled')+'>'+option('',available.length?'Choose a widget':'All widgets are on the dashboard','')+available.map(key=>option(key,displayWidget(key))).join('')+'</select></label></div>'+
      '<form id="dashboard-layout-preferences" data-form="save-prefs" class="stack">'+grid(select('mode','Default AI mode',options(modes,draft.mode))+
        select('method','Default estimate method',Object.entries(methodLabels).map(([key,label])=>option(key,label,draft.method)).join('')))+'<div><button class="primary">Save layout</button></div></form>'+
      '<div class="actions">'+action('cancel-layout','Discard layout edits')+action('reset-layout','Restore role defaults')+'</div></div>',8,'','dashboard-layout')+
    card('Saved views','Store the active dataset, filters and dashboard layout for this profile.',
      '<div class="stack">'+form('save-view',field('name','View name','','text','required maxlength="75"'),'Save current view')+
      simpleTable(['View','Dataset','Filters','Actions'],(prefs?.views??[]).map(row=>[
        esc(row.name),esc(state.boot.datasets.find(item=>item.id===row.dataset)?.name??row.dataset),esc(Object.values(row.filters).join(' · ')||'Default filters'),
        '<div class="actions">'+action('load-view','Open',row.id)+action('remove-view','Remove',row.id,'quiet danger')+'</div>'
      ]),'Saved views')+'</div>',8)+
      card('Pinned insights','Answers saved from your AI Chatbot conversations. Earlier evidence is labeled.',
        state.pins?.length?state.pins.map(row=>'<div class="stage"><strong>'+esc(title(row.mode))+'</strong> '+cap(row.datasetId!==state.data.datasetId||row.revision!==state.data.revision?'Earlier context':'Current revision','gray')+'<p>'+esc(row.text)+'</p></div>').join(''):empty('Pin an insight from a conversation with the AI Chatbot.'),4,action('load-pins','Refresh'))
}
function importMapping(preview,state){
  if(preview.attendee&&!preview.remapId){
    const {issues}=preview.attendee
    return '<div class="stack">'+cap(preview.name,'teal')+
      '<p>Attendee workbook · '+number(preview.profile.length)+' sheets · IST · INR</p>'+attendeeSchema(preview.attendee)+
      (issues.length?simpleTable(['Sheet','Invalid field','Rows'],issues.map(issue=>[esc(issue.sheet),esc(issue.field),esc(number(issue.count))])):
        form('commit-upload','<input type="hidden" name="grain" value="attendee"><label class="row"><input type="checkbox" name="confirm" value="yes" required> Confirm attendee workbook import in IST and INR.</label>','Commit and activate'))+'</div>'
  }
  const candidates=preview.suggestions?.filter(item=>item.grain!=='generic')??[]
  const selected=state.stageTable??(candidates.length===1?candidates[0].table:preview.profile.length===1?preview.profile[0].name:'')
  const info=preview.profile.find(row=>row.name===selected)
  const tableChoice='<label class="row">Primary table <select data-action-change="mapping-table">'+option('','Choose a table',selected)+
    preview.profile.map(row=>option(row.name,row.name+' · '+number(row.rowCount)+' rows',selected)).join('')+'</select></label>'
  if(!info)return '<div class="stack">'+cap(preview.name,'teal')+tableChoice+
    '<p>Choose a table to use for dashboard metrics. Other tables remain available for exploration.</p></div>'
  const current=preview.mapping?.table===selected?preview.mapping:null
  const proposal=preview.suggestions?.find(item=>item.table===selected)
  const grain=current?.grain??proposal?.grain??'generic'
  const mapping=current??proposal
  const roles=rolesMapping.map(role=>{
    const choice=mapping?.fields[role]??''
    return select('map_'+role,roleLabel[role],option('','Unmapped',choice)+info.fields.map(row=>option(row.field,row.field,choice)).join(''))
  }).join('')
  return '<div class="stack">'+cap(preview.name,'teal')+
    tableChoice+(proposal?.ambiguous.length?'<p class="notice">Choose the columns for '+esc(proposal.ambiguous.map(role=>roleLabel[role]).join(', '))+'. More than one column matches.</p>':'')+
    simpleTable(['Field','Type','Missing','Distinct','Key candidate','Suggested role'],info.fields.map(row=>[esc(row.field),esc(row.type??'Source field'),esc(number(row.missing)),esc(number(row.distinct)),row.keyCandidate?'Yes':'—',esc(roleLabel[row.suggested]??'—')]),'Upload schema profile')+
    '<small>'+esc(number(info.duplicateRows))+' exact row copies detected. Choose a stable key to deduplicate reliably.</small>'+
    form('commit-upload','<input type="hidden" name="table" value="'+esc(selected)+'">'+grid(
      select('grain','Grain',option('generic','Generic table',grain)+option('daily_aggregate','Daily additive aggregates',grain)+option('aggregate','Additive aggregates',grain))+
      field('currency','Spend currency (ISO code)',mapping?.currency??'','text','maxlength="3" placeholder="INR"')+
      select('timezone','Reporting timezone',option('','Choose timezone',current?.timezone??'')+option('Asia/Kolkata','Asia/Kolkata',current?.timezone)+option('UTC','UTC',current?.timezone))+
      select('key','Deduplicate by stable key',option('','No stable key',current?.key??'')+info.fields.filter(row=>/(?:^|[_ -])(?:id|key)$/i.test(row.field)).map(row=>option(row.field,row.field,current?.key)).join(''))+roles)+
      '<label class="row"><input type="checkbox" name="confirm" value="yes" required> I confirm the selected grain, additive metrics, currency and timezone.</label>','Commit and activate')+'</div>'
}
function attendeeSchema(attendee){
  return '<details><summary>Stable keys and relationships</summary>'+
    simpleTable(['Sheet','Stable key'],attendee.keys.map(row=>[esc(row.table),esc(row.key)]))+
    simpleTable(['Reference','Target','Matched','Unmatched'],attendee.relationships.map(row=>[
      esc(row.leftTable+'.'+row.leftKey),esc(row.rightTable+'.'+row.rightKey),esc(number(row.matched)),esc(number(row.unmatched))]))+'</details>'
}
function queryForm(state){
  const prof=state.profile
  if(!prof?.mapping)return empty('Choose an uploaded dataset for generic exploration.')
  const active=state.queryTable??prof.mapping.table, meta=prof.profile.find(row=>row.name===active)
  const relationship=prof.relationships?.find(row=>row.id===state.queryRelationship)
  const right=relationship?prof.profile.find(row=>row.name===relationship.rightTable):null
  const isPrivate=key=>/name|mail|phone|address|person|note|detail|message|secret|token|identifier|id$|hash|credential|ssn/i.test(key)
  const cols=[...meta.fields,...(right?.fields??[]).filter(field=>!isPrivate(field.field)).map(field=>({...field,field:'related_'+field.field}))].filter(row=>!isPrivate(row.field))
  const columnOptions=option('','None')+cols.map(row=>option(row.field,row.field)).join('')
  const result=state.query
  const keys=result?.rows?.length?Object.keys(result.rows[0]):[]
  return '<div class="stack"><div class="row"><label class="row">Table <select data-action-change="query-table">'+prof.profile.map(row=>option(row.name,row.name,active)).join('')+'</select></label>'+
    (prof.relationships?.some(row=>row.leftTable===active)?'<label class="row">Approved join <select data-action-change="query-relationship">'+option('','None')+prof.relationships.filter(row=>row.leftTable===active).map(row=>option(row.id,row.rightTable+' ('+row.cardinality+')',state.queryRelationship)).join('')+'</select></label>':'')+'</div>'+
    form('query-data',grid(select('op','Aggregate',options(['count','sum','avg','min','max','countDistinct','ratio'],'count'))+select('field','Value column',columnOptions)+select('denominator','Ratio denominator',columnOptions)+select('group','Group by',columnOptions)+
      select('filterField','Filter field',columnOptions)+select('operator','Filter operator',option('eq','Equals','eq')+option('neq','Does not equal')+option('gte','Greater than or equal')+option('lt','Less than')+option('isNull','Is empty'))+field('value','Filter value')+field('limit','Maximum groups',50,'number','min="1" max="200" required')),'Run aggregate')+
    (result?'<p class="notice">'+esc(number(result.matched))+' matching rows · '+esc(result.source)+' · evidence '+esc(result.evidenceId)+(result.truncated?' · results limited':'')+'</p>'+simpleTable(keys.map(esc),result.rows.map(row=>keys.map(key=>esc(row[key]===null?'—':typeof row[key]==='number'?number(row[key]):row[key]))),'Aggregate query result'):'')+'</div>'
}
function relationEditor(state){
  const prof=state.profile
  if(!prof?.mapping||prof.profile.length<2)return ''
  const tables=option('','Choose table')+prof.profile.map(row=>option(row.name,row.name)).join('')
  const linked=prof.relationships??[]
  return card('Table relationships','Validate key overlap and cardinality before joining.','<div class="stack">'+
    simpleTable(['Left','Right','Cardinality','Matched','Unmatched'],linked.map(row=>[
      esc(row.leftTable+'.'+row.leftKey),esc(row.rightTable+'.'+row.rightKey),esc(row.cardinality),esc(number(row.matched)),esc(number(row.unmatched))]),'Approved relationships')+
    (canImport(state)&&!activeDataset(state).fork?form('relationship',grid(select('leftTable','Left table',tables)+field('leftKey','Left stable key','','text','required')+select('rightTable','Right table',tables)+field('rightKey','Right stable key','','text','required')),'Preview relationship'):'')+'</div>',12)
}


function dataView(state){
  const current=activeDataset(state),profile=state.profile
  const collection=card('Dataset versions','Activate a committed dataset or create a separate editable fork.',
    simpleTable(['Dataset','Version','Access','Actions'],state.boot.datasets.map(row=>[
      esc(row.name),row.version+(row.mappingVersion?'.'+row.mappingVersion:''),cap(row.archived?'Archived':row.id===state.boot.active?'Active':row.fork?'Sandbox':'Available',row.id===state.boot.active?'teal':'gray'),
      '<div class="actions">'+(row.id!==state.boot.active&&!row.archived?action('activate-dataset','Activate',row.id):'')+(row.id!=='plan'&&!row.archived&&canImport(state)?action('fork-dataset','Fork',row.id):'')+
        (row.mappingVersion&&canImport(state)?action('archive-dataset',row.archived?'Restore':'Archive',row.id):'')+
        (row.uploaded&&canImport(state)?action('delete-dataset','Delete',row.id,'quiet danger'):'')+
        (row.id!=='plan'&&(!state.boot.publicDemo||row.uploaded)?'<a href="/api/source?dataset='+encodeURIComponent(row.id)+'">Download source</a>':'')+'</div>'
    ]),'Available dataset versions'),12)
  const importing=canImport(state)?card('Import a dataset','XLSX, CSV or JSON · up to 25 MB','<div class="stack">'+form('upload-file','<label class="field">Data file <input type="file" name="file" accept=".xlsx,.csv,.json" required></label>','Profile file')+
    (state.uploadPending?'<p class="notice">Parsing and profiling upload…</p>'+action('cancel-upload','Cancel'):'')+(state.preview?importMapping(state.preview,state):'')+
    (state.importReport?'<p class="notice">'+esc(state.importReport)+'</p>':'')+'</div>'):''
  const showProfile=current?.id!=='plan'?
    card('Source profile','Retained tabs, schema and row provenance',profile?'<div class="stack"><p>'+esc(profile.name)+' · SHA-256 '+esc(profile.hash)+'</p>'+
      simpleTable(['Table','Rows','Fields'],profile.profile.map(table=>[esc(table.name),esc(number(table.rowCount)),esc(number(table.fields.length))]),'Retained source tables')+
      (profile.attendee?attendeeSchema(profile.attendee):'')+
      (profile.mapping&&!profile.attendee?'<p class="notice">'+esc(title(profile.mapping.grain))+' · '+esc(profile.mapping.timezone??'Undated')+' · '+esc(profile.mapping.currency??'No spend unit')+'</p>':
        '<details class="data-alt"><summary>Historical reconciliation</summary>'+simpleTable(['Table','Original rows','Eligible rows','Exact copies','Quarantined'],Object.entries(profile.report??{}).map(([key,row])=>[esc(key),esc(number(row.raw)),esc(number(row.distinct)),esc(number(row.copies)),esc(number(row.quarantined?.length))]))+'</details>')+
      (canImport(state)&&profile.mapping&&!profile.attendee&&!current.fork?action('remap','Version field mapping'):'')+'</div>':action('load-data-profile','Inspect current dataset'),6):''
  const explorer=current?.mappingVersion&&!current.historical&&state.data.kind==='upload'?card('Aggregate explorer','Run a typed query over selected and approved fields.',profile?queryForm(state):action('load-data-profile','Load dataset schema'),6):''
  const compareResult=state.compare
  const comparisons=state.prefs?.comparisons??[]
  const compare=card('Compare datasets','Review definition compatibility before calculating changes.','<div class="stack">'+
    form('compare',grid(select('left','Left dataset',datasetOptions(state,state.boot.active))+select('right','Right dataset',datasetOptions(state,current?.id==='historical'?'plan':'historical'))+
      field('from','Aligned from date','','date')+field('asOf','Aligned as-of date','','date')),'Compare datasets')+
    (compareResult?'<p class="notice">'+esc(compareResult.compatible?'Compatible scope and definitions.':compareResult.issues.join(' '))+'</p>'+
      simpleTable(['Metric',esc(compareResult.left.name),esc(compareResult.right.name),'Right minus left'],compareResult.rows.filter(row=>row.left!=null||row.right!=null).map(row=>[esc(title(row.key)),esc(number(row.left)),esc(number(row.right)),esc(number(row.delta))]),'Dataset comparison')+
      form('save-comparison',field('name','Comparison name','','text','required maxlength="75"'),'Save comparison'):'')+
    (comparisons.length?simpleTable(['Saved comparison','Actions'],comparisons.map(item=>[esc(item.name),
      '<div class="actions">'+action('open-comparison','Open',item.id)+action('remove-comparison','Remove',item.id,'quiet')+'</div>']),'Saved comparisons'):'')+'</div>')
  const forkEditor=current?.fork&&canImport(state)?card('Sandbox observations','Source rows are preserved. Edits apply to the active fork.',
    current.historical?
      form('sandbox-spend',grid(select('campaign','Campaign',state.data.campaignOptions.filter(row=>row.id!=='unattributed').map(row=>option(row.id,row.name,row.id==='C02'?'C02':null)).join(''))+
      field('amount','Adjustment to source spend (INR)',10000,'number','required')),'Save spend overlay'):
      profile?.mapping?'<div class="stack">'+form('sandbox-cell',grid(field('row','Source row number','','number','min="1" required')+
      select('field','Observation field',Object.entries(profile.mapping.fields).filter(([key])=>!['date','group'].includes(key)).map(([key,field])=>option(field,field)).join(''))+
      field('value','New numeric value','','number','required step="any"')),'Save row overlay')+
      '<details class="data-alt"><summary>Review up to 100 source rows</summary>'+simpleTable(Object.keys(profile.preview?.[0]??{}).map(esc),
        (profile.preview??[]).map(row=>Object.keys(profile.preview[0]).map(key=>esc(row[key]??'—'))),'Editable source rows')+'</details></div>':
      action('load-data-profile','Load fork schema')):''
  return collection+importing+showProfile+explorer+(profile?.attendee?'':relationEditor(state))+forkEditor+compare
}
export function workspaceView(page,state,h){
  if(page==='settings')return preferencesView(state)
  if(page==='data')return dataView(state)
  if(page==='home'&&state.alerts?.length)return card('Workspace alerts','Deterministic thresholds in the active scope',state.alerts.map(row=>'<div class="stage"><strong>'+esc(row.label)+'</strong> '+(row.acknowledged?cap('Acknowledged','gray'):action('ack-alert','Acknowledge',row.id))+'<p>'+esc(row.detail)+'</p></div>').join(''),12)
  return ''
}
async function reloadIdentity(state,h){
  h.resetChat()
  Object.assign(state,{data:null,plan:null,boot:null,prefs:null,draftPrefs:null,scope:{},alerts:null,pins:null,profile:null,preview:null,viewPrefs:null,experiments:null,scenarioDrafts:null,forecast:null,forecastInputs:null,optimizeResult:null})
  adoptAppearance(state)
  await h.bootstrap()
  await h.refresh()
}
export function loginForm(){return form('account-login',grid(field('id','Member account','','text','required autocomplete="username"')+field('password','Password','','password','required autocomplete="current-password"')),'Sign in')}
function currentLayoutDraft(state){
  const draft=editablePrefs(state)
  const prefForm=document.querySelector('[data-form="save-prefs"]')
  if(prefForm)Object.assign(draft,Object.fromEntries(new FormData(prefForm)))
  return draft
}
async function mutateLayout(name,value,state,h,button){
  const draft=currentLayoutDraft(state),widgets=draft.widgets
  const index=widgets.findIndex(row=>row.key===value)
  if(name==='widget-add'&&availableWidgets(state,draft).includes(value))widgets.push({key:value,size:null})
  if(name==='widget-remove'&&index>=0)widgets.splice(index,1)
  if(['widget-up','widget-down'].includes(name)){
    const target=index+(name==='widget-up'?-1:1)
    if(index>=0&&target>=0&&target<widgets.length)[widgets[index],widgets[target]]=[widgets[target],widgets[index]]
  }
  if(name.startsWith('widget-size:')){
    const row=widgets.find(row=>row.key===name.slice(12))
    if(row)row.size=value==='auto'?null:Number(value)
  }
  state.draftPrefs=draft
  h.render()
  const focus=[...document.querySelectorAll('button[data-action]')].find(row=>row.dataset.action===name&&row.dataset.value===value)
  focus?.focus()
}
export function enableLayoutDrag(state,h){
  let drag
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('[data-widget-handle]')
    if(!handle||event.button!==0)return
    const row=handle.closest('tr'),body=row.parentElement
    drag={row,body,id:event.pointerId,start:event.clientY,moved:false}
    body.setPointerCapture(event.pointerId)
    event.preventDefault()
  })
  document.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return
    const {row,body,start}=drag
    if(!drag.moved&&Math.abs(start-event.clientY)<6)return
    drag.moved=true
    row.classList.add('widget-row-moving')
    const rows=[...body.rows]
    const bounds=rows.map(item=>item.getBoundingClientRect())
    const target=rows.find((item,index)=>item!==row&&event.clientY<bounds[index].top+bounds[index].height/2)??null
    if(target===row.nextElementSibling)return
    body.insertBefore(row,target)
    if(reduceMotion.matches)return
    rows.forEach((item,index)=>{
      const offset=bounds[index].top-item.getBoundingClientRect().top
      if(item!==row&&offset)item.animate([{transform:'translateY('+offset+'px)'},{transform:'translateY(0)'}],{duration:150,easing:'ease-out'})
    })
  })
  const finish=event=>{
    if(!drag||drag.id!==event.pointerId)return
    const {body,row,moved}=drag
    drag=null
    row.classList.remove('widget-row-moving')
    if(!moved||!body.isConnected)return
    const draft=currentLayoutDraft(state)
    if(event.type==='pointerup'){
      const previous=new Map(draft.widgets.map(item=>[item.key,item]))
      draft.widgets=[...body.querySelectorAll('[data-widget-handle]')].map(handle=>previous.get(handle.dataset.widgetHandle))
    }
    state.draftPrefs=draft
    h.render()
  }
  document.addEventListener('pointerup',finish)
  document.addEventListener('pointercancel',finish)
}
export async function workspaceAction(name,value,button,state,h){
  if(name==='open-comparison'||name==='remove-comparison'){
    const item=state.prefs?.comparisons?.find(row=>row.id===value)
    if(!item)return true
    const identity=state.identityRevision,revision=state.data.revision
    if(name==='open-comparison'){
      const result=await h.api('compare',{data:{left:item.left,right:item.right,scope:item.scope}})
      if(identity!==state.identityRevision||revision!==state.data.revision)return true
      state.compare=result
      state.compareScope=item.scope
    }else{
      const prefs=await h.api('preferences',{data:{revision:state.prefs.revision,comparisonAction:'remove',id:item.id}})
      if(identity!==state.identityRevision)return true
      state.prefs=prefs
    }
    h.render()
    return true
  }
  if(name.startsWith('widget-')){await mutateLayout(name,value,state,h,button);return true}
  if(name==='cancel-layout'){state.draftPrefs=null;h.render();return true}
  if(name==='reset-layout'){h.showModal('Restore your role layout',form('reset-layout','<p>Restore default widgets, density and AI mode for this profile?</p>','Restore defaults'));return true}
  if(name==='account-login'){h.showModal('Sign in as a workspace member',loginForm());return true}
  if(name==='sign-out'){
    await h.api('logout',{data:{}})
    h.stopRevisionStream()
    h.resetChat()
    Object.assign(state,{data:null,boot:null,prefs:null,plan:null,pins:null,alerts:null,profile:null,preview:null,scope:{},scenarioDrafts:null,forecast:null,forecastInputs:null,optimizeResult:null})
    adoptAppearance(state)
    document.body.classList.remove('nav-open')
    $('#topbar').innerHTML='';$('#sidebar').innerHTML=''
    $('#main').innerHTML='<section class="card stack"><h1>Signed out</h1>'+loginForm()+action('retry','Open evaluator demo')+'</section>'
    return true
  }
  if(name==='reset-demo'){h.showModal('Reset this evaluator demo',form('reset-demo','<p>Reset your workspace to the original replay and seeded growth plan?</p>','Reset demo'));return true}
  if(name==='load-view'){
    const view=state.prefs.views.find(row=>row.id===value)
    await h.selectDataset(view.dataset)
    state.scope=view.filters;state.viewPrefs={...state.prefs,widgets:view.widgets,density:view.density}
    state.page='home';await h.refresh();return true
  }
  if(name==='remove-view'){
    state.prefs=await h.api('preferences',{data:{revision:state.prefs.revision,viewAction:'remove',id:value}})
    h.render();return true
  }
  if(name==='load-pins'){
    const identity=state.identityRevision,pins=await h.api('pins')
    if(identity===state.identityRevision){state.pins=pins;h.render()}
    return true
  }
  if(name==='ack-alert'){
    await h.api('alerts',{data:{id:value,scope:state.scope}})
    state.alerts=await h.api('alerts?'+h.query());h.render();return true
  }
  if(name==='activate-dataset'){await h.selectDataset(value);return true}
  if(name==='delete-dataset'){
    const dataset=state.boot.datasets.find(row=>row.id===value)
    if(!dataset?.uploaded)return true
    h.showModal('Delete dataset version',form('delete-dataset',
      '<p>Delete <strong>'+esc(dataset.name)+'</strong> version '+esc(dataset.version+'.'+dataset.mappingVersion)+' and its saved views and AI Chatbot history?</p>'+
      '<p>This is permanent. The source file is removed when its last version is deleted.</p>'+
      (dataset.id===state.boot.active?'<p>The dashboard will return to CampusFest 2025.</p>':'')+
      '<input type="hidden" name="id" value="'+esc(value)+'"><input type="hidden" name="revision" value="'+esc(state.data.revision)+'">'+
      '<label class="row"><input type="checkbox" name="confirm" value="yes" required> Permanently delete this version.</label>','Delete dataset'))
    return true
  }
  if(name==='archive-dataset'){
    const dataset=state.boot.datasets.find(row=>row.id===value)
    h.showModal(dataset.archived?'Restore dataset version':'Archive dataset version',form('archive-dataset',
      '<p>'+esc(dataset.archived?'Restore this version to the active selector?':'Archive this version while preserving its source and evidence?')+'</p><input type="hidden" name="id" value="'+esc(value)+'"><input type="hidden" name="archived" value="'+String(!dataset.archived)+'">',dataset.archived?'Restore':'Archive'))
    return true
  }
  if(name==='fork-dataset'){
    const dataset=await h.api('fork',{data:{id:value}})
    await h.bootstrap();await h.selectDataset(dataset.id);h.notify('Editable fork created');return true
  }
  if(name==='load-data-profile'){
    const identity=state.identityRevision
    const result=await h.api('profile-data?'+h.query())
    if(identity===state.identityRevision){state.profile=result;state.queryTable=null;state.queryRelationship=null;h.render()}
    return true
  }
  if(name==='remap'){
    state.preview={...state.profile,remapId:state.data.datasetId}
    state.stageTable=state.profile.mapping.table;h.render();return true
  }
  if(name==='mapping-table'){state.stageTable=value;h.render();return true}
  if(name==='query-table'){state.queryTable=value;state.query=null;state.queryRelationship=null;h.render();return true}
  if(name==='query-relationship'){state.queryRelationship=value;state.query=null;h.render();return true}
  if(name==='cancel-upload'){state.uploadController?.abort();state.uploadPending=false;h.render();return true}
  return false
}


export async function workspaceForm(name,values,node,state,h){
  if(name==='account-login'){
    await h.api('login',{data:values})
    h.modal.close();await reloadIdentity(state,h);h.notify('Member workspace opened');return true
  }
  if(name==='reset-demo'){
    await h.api('reset',{data:{confirm:true}})
    h.modal.close();await reloadIdentity(state,h);h.notify('Demo reset');return true
  }
  if(name==='reset-layout'||name==='save-prefs'){
    state.prefs=await h.api('preferences',{data:name==='reset-layout'?{revision:state.prefs.revision,reset:true}:{...values,revision:state.prefs.revision,widgets:editablePrefs(state).widgets}})
    state.draftPrefs=null;state.viewPrefs=null;state.chatMode=null;state.chatMethod=null
    h.modal.close();h.render();h.notify('Layout saved');return true
  }
  if(name==='save-view'){
    state.prefs=await h.api('preferences',{data:{revision:state.prefs.revision,viewAction:'save',name:values.name,dataset:state.data.datasetId,filters:state.scope}})
    h.render();h.notify('View saved');return true
  }
  if(name==='upload-file'){
    const file=values.file
    if(!file?.size||file.size>25*1024*1024)throw new Error('Choose a file between 1 byte and 25 MB.')
    state.uploadController?.abort()
    const controller=new AbortController(),identity=state.identityRevision
    state.uploadController=controller;state.uploadPending=true;state.preview=null;h.render()
    try{
      const result=await h.api('upload',{method:'POST',headers:{'X-File-Name':encodeURIComponent(file.name),'Content-Type':'application/octet-stream'},body:file,signal:controller.signal})
      if(!controller.signal.aborted&&identity===state.identityRevision){state.preview=result;state.stageTable=null}
    }catch(error){if(error.name!=='AbortError')throw error}
    finally{if(state.uploadController===controller){state.uploadPending=false;h.render()}}
    return true
  }
  if(name==='commit-upload'){
    const fields=values.grain==='generic'?{}:Object.fromEntries(rolesMapping.filter(role=>values['map_'+role]).map(role=>[role,values['map_'+role]]))
    const result=await h.api('upload/commit',{data:{hash:state.preview.hash,remapId:state.preview.remapId,confirm:values.confirm==='yes',
      mapping:{table:values.table,grain:values.grain,currency:values.currency?.trim().toUpperCase()||undefined,timezone:values.timezone||undefined,key:values.key||undefined,fields}}})
    state.preview=null;state.importReport=(result.reused?'Reused existing version':'Committed version '+result.dataset.version+'.'+result.dataset.mappingVersion)+
      ' · '+number(result.report.copies)+' exact copies skipped · '+number(result.report.quarantined.length)+' groups quarantined'
    await h.bootstrap();await h.selectDataset(result.dataset.id);h.notify(state.importReport);return true
  }
  if(name==='query-data'){
    const {op,field,denominator,group,filterField,operator,value,limit}=values
    const dsl={tableId:state.queryTable??state.profile.mapping.table,aggregates:[{op,fieldId:field||undefined,denominator:denominator||undefined,alias:'result'}],
      filters:filterField?[{fieldId:filterField,op:operator,value}]:[],groupBy:group?[group]:[],limit:Number(limit)}
    const dataset=state.data.datasetId
    const result=await h.api('query',{data:{dataset,dsl,scope:state.scope,relationship:state.queryRelationship}})
    if(state.data?.datasetId!==dataset)return true
    state.query=result
    h.render();return true
  }
  if(name==='compare'){
    const identity=state.identityRevision,revision=state.data.revision
    const result=await h.api('compare',{data:{left:values.left,right:values.right,scope:{from:values.from||undefined,asOf:values.asOf||undefined}}})
    if(identity===state.identityRevision&&revision===state.data?.revision){
      state.compare=result
      state.compareScope={from:values.from||undefined,asOf:values.asOf||undefined}
      h.render()
    }
    return true
  }
  if(name==='save-comparison'){
    const {left,right}=state.compare
    const identity=state.identityRevision
    const prefs=await h.api('preferences',{data:{revision:state.prefs.revision,comparisonAction:'save',name:values.name,left:left.id,right:right.id,scope:state.compareScope}})
    if(identity===state.identityRevision){state.prefs=prefs;h.render()}
    return true
  }
  if(name==='archive-dataset'){
    const result=await h.api('dataset/archive',{data:{id:values.id,archived:values.archived==='true',revision:state.data.revision,confirm:true}})
    h.modal.close();await h.bootstrap();await h.selectDataset(result.active);h.notify(result.dataset.archived?'Dataset archived':'Dataset restored');return true
  }
  if(name==='delete-dataset'){
    const previous=state.data.datasetId
    node.querySelector('[role="alert"]')?.remove()
    let active
    try{
      const result=await h.api('dataset/delete',{data:{id:values.id,revision:Number(values.revision),confirm:values.confirm==='yes'}})
      active=result.active
    }catch(error){
      const message=document.createElement('p')
      message.className='notice error'
      message.setAttribute('role','alert')
      message.textContent=error.message
      node.prepend(message)
      return true
    }
    h.modal.close()
    state.compare=null
    if(state.preview?.remapId===values.id)state.preview=null
    await h.bootstrap()
    if(active!==previous)await h.selectDataset(active)
    else await h.refresh(true)
    h.notify('Dataset deleted')
    return true
  }
  if(name==='sandbox-spend'||name==='sandbox-cell'){
    await h.api('fork/edit',{data:{...values,id:state.data.datasetId,revision:state.data.revision}})
    if(state.profile)state.profile=await h.api('profile-data?'+h.query())
    await h.refresh(true);h.notify('Sandbox updated');return true
  }
  if(name==='relationship'){
    const preview=await h.api('relationship/preview',{data:{...values,dataset:state.data.datasetId}})
    state.relationshipDraft={...values,dataset:state.data.datasetId,revision:state.data.revision}
    h.showModal('Approve relationship',form('relationship-confirm','<p>'+esc(preview.cardinality)+' · '+esc(number(preview.matched))+' matched rows · '+esc(number(preview.unmatched))+' unmatched rows</p>'+
      '<label class="row"><input type="checkbox" name="confirm" value="yes" required> I confirm the keys describe the same identity grain.</label>','Create mapping version'));return true
  }
  if(name==='relationship-confirm'){
    const row=await h.api('relationship/confirm',{data:{...state.relationshipDraft,confirm:values.confirm==='yes'}})
    h.modal.close();await h.bootstrap();await h.selectDataset(row.id);h.notify('Relationship published');return true
  }
  return false
}
