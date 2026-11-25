import {readJson} from './ingestion.ts'

const colorFields={
  canvas:'canvas',surface:'surface',surfaceAlt:'surface-alt',text:'text',muted:'muted',border:'border',
  sidebar:'sidebar',sidebarText:'sidebar-text',accent:'accent',onAccent:'on-accent',actual:'actual',
  target:'target',forecast:'forecast',focus:'focus',grid:'grid'
} as const
const statuses=['success','warning','danger','info'] as const
type Preset=Record<keyof typeof colorFields,string>&{
  id:string,name:string,description:string,appearance:'light'|'dark',categorical:string[],status:Record<typeof statuses[number],string>
}
const registry=readJson('design/themes/theme-tokens.json') as {schemaVersion:number,defaultTheme:string,themes:Preset[]}
const hex=(value:unknown)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
const required=['classic','ocean','botanical','iris','graphite','midnight']
if(registry.schemaVersion!==1||registry.defaultTheme!=='classic'||!Array.isArray(registry.themes)||
  registry.themes.length!==required.length||required.some(id=>!registry.themes.some(preset=>preset?.id===id))||
  registry.themes.some(preset=>typeof preset.name!=='string'||typeof preset.description!=='string'||
    preset.appearance!==(preset.id==='graphite'||preset.id==='midnight'?'dark':'light')||
    !Object.keys(colorFields).every(key=>hex(preset[key as keyof Preset]))||
    !Array.isArray(preset.categorical)||preset.categorical.length!==8||!preset.categorical.every(hex)||
    !statuses.every(key=>hex(preset.status?.[key]))))throw new Error('Invalid dashboard theme registry')

export const defaultTheme=registry.defaultTheme
export const validTheme=(id:unknown):id is string=>id==='system'||registry.themes.some(theme=>theme.id===id)
export const normalizeTheme=(id:unknown)=>validTheme(id)?id:defaultTheme
export function themeCss(){
  const rule=(preset:Preset,selector:string)=>{
    const tokens=[
      ...Object.entries(colorFields).map(([key,css])=>[css,preset[key as keyof typeof colorFields]]),
      ...statuses.map(key=>[key,preset.status[key]]),
      ...preset.categorical.map((color,index)=>['chart-'+(index+1),color])
    ]
    return selector+' {\n  color-scheme: '+preset.appearance+';\n'+tokens.map(([key,value])=>'  --gc-'+key+': '+value+';').join('\n')+'\n}'
  }
  const presets=registry.themes.map(preset=>rule(preset,(preset.id===defaultTheme?':root, ':'')+'[data-theme="'+preset.id+'"]'))
  const print='@media print {\n'+rule(registry.themes.find(preset=>preset.id===defaultTheme)!,':root[data-theme]').split('\n').map(line=>'  '+line).join('\n')+'\n}'
  return [...presets,print].join('\n')+'\n'
}
export const themeBootstrap=()=>'globalThis.campusFestThemes = '+JSON.stringify(registry)+';\n'+
  'const root = document.documentElement;\n'+
  'if (root.dataset.themePreference === "system") root.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "graphite" : "classic";\n'
