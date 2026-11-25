import {esc,icon,option} from './ui.js'

const {themes,defaultTheme}=globalThis.campusFestThemes
const system={id:'system',name:'System',description:'Follow your device’s light or dark appearance.'}
const choices=[...themes,system]
const device=matchMedia('(prefers-color-scheme: dark)')
const preset=id=>themes.find(theme=>theme.id===(id==='system'?(device.matches?'graphite':defaultTheme):id))??themes[0]
const nameFor=id=>choices.find(theme=>theme.id===id)?.name??preset(defaultTheme).name
const applied=state=>state.prefs?.themeId??defaultTheme
const editing=state=>state.appearance??={draft:null,error:'',retry:null,saving:false,origin:''}

function paint(id){
  const root=document.documentElement
  root.dataset.themePreference=id
  root.dataset.theme=preset(id).id
}
export function adoptAppearance(state){
  state.appearance=null
  paint(applied(state))
}
export function cancelAppearance(state){
  if(!state.appearance?.draft)return
  state.appearance.draft=null
  state.appearance.error=''
  state.appearance.retry=null
  state.appearance.shown=applied(state)
  paint(applied(state))
}
function preview(theme){
  const id=preset(theme.id).id
  return '<span class="theme-preview" data-theme="'+id+'" aria-hidden="true"><span class="mini-sidebar"><i></i><i></i><i></i></span>'+
    '<span class="mini-content"><span class="mini-heading"></span><span class="mini-panels"><span></span><span></span></span>'+
    '<svg viewBox="0 0 112 25" preserveAspectRatio="none"><path d="M2 23 27 17 48 20 70 9 91 11 110 3" class="mini-actual"/><path d="M2 21 110 5" class="mini-target"/></svg></span></span>'+
    '<span class="theme-swatches" data-theme="'+id+'" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>'
}
function choiceContent(theme,active){
  return preview(theme)+'<span class="theme-label"><strong>'+esc(theme.name)+'</strong>'+
    (active?'<span class="theme-active">'+icon('check')+' Active</span>':'')+'</span><small>'+esc(theme.description)+'</small>'
}
export function themeTrigger(state){
  const label='Change theme · '+nameFor(applied(state))
  return '<button id="theme-trigger" class="icon-button theme-trigger" popovertarget="theme-picker" type="button" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('palette')+'</button>'
}
function quickContent(state){
  const ui=editing(state)
  return '<div class="card-header"><div><h2>Quick theme switcher</h2><p>Active theme · '+esc(nameFor(applied(state)))+'</p></div>'+
    '<button type="button" popovertarget="theme-picker" popovertargetaction="hide" class="quiet" aria-label="Close theme switcher">Close</button></div>'+
    '<div class="theme-grid">'+choices.map(theme=>'<button type="button" data-theme-quick="'+theme.id+'" class="theme-choice" aria-label="'+esc('Use '+theme.name)+
      '" aria-pressed="'+String(theme.id===applied(state))+'"'+(ui.saving?' disabled':'')+'>'+choiceContent(theme,theme.id===applied(state))+'</button>').join('')+'</div>'+
    (ui.origin==='quick'?feedback(ui):'')
}
function feedback(ui){
  if(ui.saving)return '<p class="notice" role="status">Saving theme…</p>'
  if(ui.error)return '<div class="notice error" role="alert">'+esc(ui.error)+
    (ui.origin==='quick'&&ui.retry?'<button type="button" data-theme-quick="'+ui.retry+'">Retry theme save</button>':'')+'</div>'
  return ''
}
function editor(state){
  const ui=editing(state),active=applied(state),draft=ui.draft??active
  return '<fieldset class="theme-options"'+(ui.saving?' disabled':'')+'><legend>Choose a theme to preview</legend>'+
    '<div class="theme-grid">'+choices.map(theme=>'<label class="theme-choice"><input class="visually-hidden" type="radio" name="theme-preview" value="'+theme.id+
      '" aria-label="'+esc(theme.name+(theme.id===active?' (active)':''))+'"'+(theme.id===draft?' checked':'')+'>'+choiceContent(theme,theme.id===active)+'</label>').join('')+'</div></fieldset>'+
    '<p class="subtext" data-theme-preview-status role="status">'+(ui.draft&&!ui.error?'Previewing '+esc(nameFor(draft)):'Active theme · '+esc(nameFor(active)))+'</p>'+
    (ui.origin==='settings'?feedback(ui):'')+
    '<div class="actions"><button type="button" class="primary" data-theme-command="apply"'+(!ui.draft||ui.saving?' disabled':'')+'>Apply theme</button>'+
    '<button type="button" data-theme-command="cancel"'+(!ui.draft||ui.saving?' disabled':'')+'>Cancel preview</button>'+
    '<button type="button" data-theme-command="reset"'+(ui.saving?' disabled':'')+'>Reset appearance</button></div>'
}
export function appearanceSection(state,density){
  return '<section class="card span12 appearance-card" aria-labelledby="appearance-heading"><div class="card-header"><div>'+
    '<h2 id="appearance-heading">Appearance</h2><p>Preview a theme before applying it to this profile.</p></div></div><div data-theme-editor class="stack">'+editor(state)+'</div>'+
    '<label class="field appearance-density">Density <select name="density" form="dashboard-layout-preferences">'+option('comfortable','Comfortable',density)+option('compact','Compact',density)+
    '</select></label><p class="subtext">Use Save layout to apply density.</p></section>'
}
export function fillThemePicker(state){
  document.querySelector('#theme-picker').innerHTML=quickContent(state)
}
function updateControls(state,focus){
  fillThemePicker(state)
  const trigger=document.querySelector('#theme-trigger')
  const label='Change theme · '+nameFor(applied(state))
  trigger?.setAttribute('aria-label',label)
  trigger?.setAttribute('title',label)
  const region=document.querySelector('[data-theme-editor]')
  if(region)region.innerHTML=editor(state)
  if(focus)document.querySelector(focus)?.focus()
}
export function enableAppearance(state,h){
  device.addEventListener('change',()=>{
    const current=editing(state).shown??editing(state).draft??applied(state)
    if(current==='system')paint(current)
    const systemPreview=document.querySelectorAll('.theme-choice:has([value="system"]) [data-theme], [data-theme-quick="system"] [data-theme]')
    for(const node of systemPreview)node.dataset.theme=preset('system').id
  })
  document.addEventListener('change',event=>{
    if(!event.target.matches('[name="theme-preview"]'))return
    const ui=editing(state),id=event.target.value
    ui.draft=id;ui.shown=id;ui.error='';ui.retry=null
    paint(id)
    const container=event.target.closest('[data-theme-editor]')
    container.querySelector('[data-theme-preview-status]').textContent='Previewing '+nameFor(id)
    container.querySelector('[data-theme-command="apply"]').disabled=false
    container.querySelector('[data-theme-command="cancel"]').disabled=false
    container.querySelector('[role="alert"]')?.remove()
  })
  async function save(id,origin){
    const ui=editing(state)
    if(ui.saving||!state.prefs)return
    ui.saving=true;ui.origin=origin;ui.error='';ui.retry=id;ui.shown=id
    paint(id);updateControls(state)
    try{
      const saved=await h.api('preferences',{data:{themeId:id,revision:state.prefs.revision}})
      if(state.appearance!==ui)return
      state.prefs={...state.prefs,...saved}
      adoptAppearance(state)
      if(origin==='quick')document.querySelector('#theme-picker').hidePopover()
      updateControls(state,origin==='quick'?'#theme-trigger':'[data-theme-editor] input:checked')
      h.notify(nameFor(id)+' applied')
    }catch(error){
      if(state.appearance!==ui)return
      if(error.status===409)await h.api('preferences').then(prefs=>{if(state.appearance===ui)state.prefs=prefs}).catch(()=>{})
      if(state.appearance!==ui)return
      ui.saving=false;ui.error=error.message+' Try again.';ui.shown=applied(state)
      if(origin==='settings')ui.draft=id
      paint(applied(state))
      updateControls(state,origin==='quick'?'#theme-picker [data-theme-quick="'+id+'"]':'[data-theme-command="apply"]')
    }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-theme-command], [data-theme-quick]')
    if(!button||button.disabled)return
    const command=button.dataset.themeCommand
    if(button.dataset.themeQuick){void save(button.dataset.themeQuick,'quick');return}
    if(command==='apply'&&editing(state).draft)void save(editing(state).draft,'settings')
    if(command==='reset')void save(defaultTheme,'settings')
    if(command==='cancel'){
      cancelAppearance(state)
      updateControls(state,'[data-theme-editor] input:checked')
    }
  })
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&event.target.closest('[data-theme-editor]')&&editing(state).draft&&!editing(state).saving){
      cancelAppearance(state)
      updateControls(state,'[data-theme-editor] input:checked')
    }
  })
}
