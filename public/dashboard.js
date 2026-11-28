import modules from './dashboard-modules.json' with {type:'json'}
import {esc,number,money,percent,dateLabel,action,empty,card,simpleTable,bars,lineChart,option,waterfall,scatter} from './ui.js'
import {categoryStyle} from './chart-theme.js'

export const analyticalPages=modules.pages
export const navGroups=modules.groups
export const widgetTitle=key=>modules.charts[key.slice(6)]?.[0]

export function formatMetric(value,unit,currency){
  if(value==null)return '—'
  if(unit==='ratio')return percent(value)
  if(unit==='date')return dateLabel(new Date(value*86400000).toISOString())
  if(unit===currency||unit==='currency')return currency?money(value,currency):number(value)
  if(unit===currency+'/day'||unit==='currency/day')return (currency?money(value,currency):number(value))+' / day'
  const suffix={hours:' h',days:' d','count/day':' / day','count/day²':' / day²'}
  return number(value)+(suffix[unit]??'')
}

function sparkline(samples,format,basis,unit){
  const observed=samples.filter(sample=>Number.isFinite(sample.value))
  if(observed.length<2)return ''
  const first=samples[0].at, elapsed=samples.at(-1).at-first
  if(elapsed<=0)return ''
  const values=observed.map(sample=>sample.value)
  const min=Math.min(0,...values), range=(Math.max(unit==='ratio'?1:0,...values)-min)||1
  let connected=false
  const path=samples.map(({at,value})=>{
    if(!Number.isFinite(value)){connected=false;return ''}
    const command=connected?'L':'M'
    connected=true
    return command+(2+(at-first)/elapsed*86)+' '+(21-18*(value-min)/range)
  }).join(' ')
  const markers=observed.map(({at,value})=>'<circle cx="'+(2+(at-first)/elapsed*86)+'" cy="'+(21-18*(value-min)/range)+'" r="1.5" fill="var(--gc-actual)"/>').join('')
  const firstPoint=observed[0],lastPoint=observed.at(-1)
  const description=basis+' · '+dateLabel(new Date(firstPoint.at))+': '+format(firstPoint.value)+' → '+dateLabel(new Date(lastPoint.at))+': '+format(lastPoint.value)
  return '<svg class="metric-spark" viewBox="0 0 90 24" aria-hidden="true"><title>'+esc(description)+'</title>'+
    '<path d="'+path+'" fill="none" stroke="var(--gc-actual)" stroke-width="1.6"/>'+markers+'</svg>'
}

export function metricRow(data,keys){
  return '<div class="kpis analytical-kpis span12'+(keys.length===6?' kpis-six':'')+'">'+keys.map(key=>{
    const ref=data.evidence.find(row=>row.key===key)
    const value=ref.value,f=val=>formatMetric(val,ref.unit,data.currency)
    const samples=data.series.map(row=>({at:Date.parse(row.day),value:row.metrics?.[key]??null}))
    const previous=data.kind==='historical'&&samples.at(-1)?.value===value?samples.at(-2)?.value:null
    const delta=previous==null||value==null?null:value-previous
    const change=delta===null?'':ref.unit==='ratio'?number(Math.abs(delta)*100)+' pp':f(Math.abs(delta))
    const comparison=delta===null?'':(delta>0?'↑ ':delta<0?'↓ ':'')+change+' vs previous replay point'
    const detail=ref.reason?(ref.reason.startsWith('Requires compatible')?'Unavailable in this scope':ref.reason):
      comparison||'View metric evidence'
    const basis=data.kind==='upload'?'Per reporting date':'Through each cutoff'
    return action('evidence','<span>'+esc(ref.label)+'</span><strong>'+esc(f(value))+'</strong>'+
      '<small>'+esc(detail)+'</small>'+sparkline(samples,f,basis,ref.unit),key,'kpi')
  }).join('')+'</div>'
}

const chartNames={bar:'Bar',line:'Line',donut:'Donut',table:'Table',signed:'Diverging bars',timeline:'Timeline',bullet:'Bullet',stacked:'Stacked bars',grouped:'Grouped bars',scatter:'Scatter',waterfall:'Waterfall',sankey:'Sankey'}
export function chartPresentation(key,state){
  const saved=state.prefs?.chartViews?.[state.data.datasetId]?.[key]
  return {
    format:state.chartTypes?.[key]??saved?.format??null,
    hidden:state.chartColumns?.[key]??saved?.hidden??[],
    sort:state.chartSort?.[key]??saved?.sort??null
  }
}
function formatter(chart,row,index,data){
  const ref=row?.metric?data.evidence.find(ref=>ref.key===row.metric):null
  return value=>formatMetric(value,ref?.unit??chart.unit[index],data.currency)
}

function table(chart,state,columns,rows){
  const data=state.data
  const {sort}=chartPresentation(chart.key,state)
  const order=sort?rows.slice().sort((a,b)=>{
    if(sort.index<0)return a.label.localeCompare(b.label)*sort.direction
    const x=a.values[sort.index],y=b.values[sort.index]
    return x==null?y==null?0:1:y==null?-1:(x-y)*sort.direction
  }):rows
  const heading=(index,label)=>action('chart-sort',esc(label)+(sort?.index===index?(sort.direction>0?' ↑':' ↓'):''),chart.key+':'+index)
  const labels=[heading(-1,chart.axis),...columns.map(index=>heading(index,chart.columns[index]))]
  const entries=order.map(row=>[chart.kind.startsWith('campaign')?action('campaign',esc(row.label),row.id):
    chart.kind==='track'&&row.id?action('track',esc(row.label),row.id):
    row.metric?action('evidence',esc(row.label),row.metric):esc(row.label),
    ...columns.map(index=>{
      const value=row.values[index]
      const meaning=value===null?'Unavailable':formatter(chart,row,index,data)(value)
      return '<span class="'+(value<0?'negative-value':'')+'"'+(row.detail?' title="'+esc(row.detail)+'"':'')+'>'+esc(meaning)+'</span>'
    })])
  const columnPicker=chart.columns.length>1?'<fieldset class="chart-columns"><legend>Columns</legend>'+chart.columns.map((label,index)=>
    '<label><input type="checkbox" data-action-change="chart-column:'+esc(chart.key)+':'+index+'" '+(columns.includes(index)?'checked':'')+'> '+esc(label)+'</label>').join('')+'</fieldset>':''
  return columnPicker+simpleTable(labels,entries,chart.title+' data')
}

function donut(chart,rows,data){
  const sum=rows.reduce((total,row)=>total+row.values[0],0)
  if(sum<=0)return empty('No positive total for a composition.')
  let edge=0
  const catalog=chart.kind==='campaign'?data.campaignOptions:[]
  const segments=rows.map(row=>{
    const start=edge
    edge+=100*row.values[0]/sum
    return categoryStyle(row.id,catalog).color+' '+start+'% '+edge+'%'
  })
  const items=rows.map(row=>{
    const {color}=categoryStyle(row.id,catalog)
    const body='<i class="swatch" style="--swatch:'+color+'"></i>'+esc(row.label)+' <strong>'+esc(formatter(chart,row,0,data)(row.values[0]))+'</strong>'
    return '<li>'+(chart.kind==='campaign'?action('campaign',body,row.id,'quiet'):chart.kind==='track'&&row.id?action('track',body,row.id,'quiet'):body)+'</li>'
  })
  return '<div class="composition"><div class="donut" role="img" aria-label="'+esc(chart.title)+'" style="background:conic-gradient('+segments.join(',')+')">'+
    '<div><strong>'+esc(formatter(chart,null,0,data)(sum))+'</strong><small>Total</small></div></div><ul>'+items.join('')+'</ul></div>'
}

function alignedBars(chart,rows,data,bullet){
  const points=rows.filter(row=>row.values[0]!==null)
  const max=Math.max(bullet?1:0,...points.map(row=>Math.abs(row.values[0])))
  return '<div class="bars">'+points.map(row=>{
    const value=row.values[0],width=max?Math.abs(value)/max*(bullet?100:50):0
    const position=bullet?0:value<0?50-width:50
    return '<div class="bar-line"><div class="split">'+(chart.kind==='campaign'?action('campaign',esc(row.label),row.id,'quiet'):esc(row.label))+
      '<strong>'+esc(formatter(chart,row,0,data)(value))+'</strong></div><div class="aligned-bar" aria-hidden="true">'+
      '<i style="left:'+position+'%;width:'+width+'%;background:'+(value<0?'var(--gc-danger)':'var(--gc-actual)')+'"></i>'+
      '<b style="left:'+(bullet?100/max:50)+'%"></b></div></div>'
  }).join('')+'</div>'
}

function multiBars(chart,rows,data,stacked){
  const limit=stacked?Math.max(1,...rows.map(row=>row.values.reduce((sum,value)=>sum+(value??0),0))):
    Math.max(1,...rows.flatMap(row=>row.values))
  const swatches=chart.columns.map((column,index)=>categoryStyle(column,chart.columns.map(id=>({id}))).color)
  const legend='<div class="legend">'+chart.columns.map((column,index)=>'<span><i class="swatch" style="--swatch:'+swatches[index]+'"></i>'+esc(column)+'</span>').join('')+'</div>'
  return legend+'<div class="bars grouped-bars">'+rows.map(row=>{
    const label=row.values.map((value,index)=>chart.columns[index]+': '+formatter(chart,row,index,data)(value)).join(', ')
    return '<div class="bar-line" tabindex="0" aria-label="'+esc(row.label+' '+label)+'" title="'+esc(label)+'"><span>'+esc(row.label)+'</span>'+
      '<div class="'+(stacked?'stacked-track':'grouped-track')+'">'+row.values.map((value,index)=>
        '<i style="width:'+((value??0)/limit*100)+'%;--bar:'+swatches[index]+'"></i>').join('')+'</div></div>'
  }).join('')+'</div>'
}

function cohortFlow(rows){
  const [identified,registered,arrived]=rows.map(row=>row.values[0])
  const scale=148/identified
  const flows=[
    {from:30,to:270,y1:38,y2:38,value:registered,label:'Identified to registered'},
    {from:30,to:270,y1:38+registered*scale,y2:58+registered*scale,value:identified-registered,label:'No eligible registration'},
    {from:270,to:510,y1:38,y2:38,value:arrived,label:'Registered and attended'},
    {from:270,to:510,y1:38+arrived*scale,y2:58+arrived*scale,value:registered-arrived,label:'Registered without observed attendance'}
  ]
  const svg=flows.map(({from,to,y1,y2,value,label},index)=>{
    if(!value)return ''
    const thickness=value*scale,middle=(from+to)/2
    const path='M'+from+' '+y1+' C'+middle+' '+y1+' '+middle+' '+y2+' '+to+' '+y2+
      ' V'+(y2+thickness)+' C'+middle+' '+(y2+thickness)+' '+middle+' '+(y1+thickness)+' '+from+' '+(y1+thickness)+' Z'
    return '<path d="'+path+'" fill="var(--gc-chart-'+(index+1)+')" opacity=".72"><title>'+esc(label+' '+number(value))+'</title></path>'
  }).join('')
  const labels=flows.map(({label,value})=>'<li>'+esc(label)+' <strong>'+esc(number(value))+'</strong></li>').join('')
  return '<svg class="chart" viewBox="0 0 540 224" aria-hidden="true">'+svg+
    '<text x="30" y="21">Identified</text><text x="270" y="21" text-anchor="middle">Registration</text><text x="510" y="21" text-anchor="end">Attendance</text></svg>'+
    '<ul class="cohort-flow-labels">'+labels+'</ul>'
}

function graphic(chart,mode,state){
  const {rows}=chart,d=state.data
  if(!rows.some(row=>row.values.some(Number.isFinite)))return empty('No supported observations in the current scope.')
  if(mode==='donut')return donut(chart,rows,d)
  if(mode==='bar')return bars(rows.map(row=>({id:row.id,name:row.label,value:row.values[0]})),formatter(chart,null,0,d),
    chart.kind.startsWith('campaign')?'campaign':chart.kind==='track'?'track':'',chart.kind==='track'?d.scope.track:d.scope.campaign,d.campaignOptions)
  if(mode==='scatter')return scatter(rows.map(row=>({id:row.id,name:row.label,spend:row.values[0],visitors:row.values[1]})),d.currency,d.comparisonChannels,d.campaignOptions)
  if(mode==='waterfall')return waterfall(rows.map(row=>({day:row.label,change:row.values[0],spend:row.values[1]})),d.currency)
  if(mode==='signed'||mode==='bullet')return alignedBars(chart,rows,d,mode==='bullet')
  if(mode==='stacked'||mode==='grouped')return multiBars(chart,rows,d,mode==='stacked')
  if(mode==='sankey')return cohortFlow(rows)
  if(mode==='timeline')return '<ol class="deadline-list">'+rows.map(row=>'<li><strong>'+esc(row.label)+'</strong><span>'+
    esc(formatter(chart,row,0,d)(row.values[0]))+'</span></li>').join('')+'</ol>'
  const dated=['trend','bridge'].includes(chart.kind)
  const formatX=dated?dateLabel:value=>value
  const keys=chart.columns.map((_,index)=>chart.metrics[index]??'v'+index)
  const points=rows.map(row=>({day:row.label,...Object.fromEntries(row.values.map((value,index)=>[keys[index],value]))}))
  return lineChart(points,chart.columns.map((label,index)=>[keys[index],label,chart.kind==='sensitivity'?'forecast':chart.metrics[index]==='visitor_goal'?'target':'actual',formatter(chart,null,index,d)]),
    {xLabel:chart.axis,formatX,dated})
}

export function chartBody(chart,state){
  const {format:mode,hidden}=chartPresentation(chart.key,state)
  const format=chart.formats.includes(mode)?mode:chart.formats[0]
  const columns=chart.columns.map((_,index)=>index).filter(index=>!hidden.includes(index))
  const tabular=()=>table(chart,state,columns,chart.rows)
  const chooser=chart.formats.length>1?'<label class="chart-picker">View <select data-action-change="chart-type:'+esc(chart.key)+'">'+chart.formats.map(value=>option(value,chartNames[value],format)).join('')+'</select></label>':''
  if(!chart.rows.length)return empty('No supported observations in this scope.')+
    '<div class="actions">'+chart.metrics.map(key=>action('evidence','View '+esc(state.data.evidence.find(row=>row.key===key)?.label??key),key,'quiet')).join('')+'</div>'
  const coverage=chart.rowCount>chart.rows.length?'<p class="notice">Showing '+chart.rows.length+' of '+chart.rowCount+' groups. Narrow the scope for additional detail.</p>':''
  return coverage+chooser+(format==='table'?tabular():graphic(chart,format,state)+
    (['bar','line','waterfall','scatter'].includes(format)?'':'<details class="data-alt"><summary>View chart data</summary>'+tabular()+'</details>'))
}

export function chartActions(key,state,fullscreen=false){
  const chart=state.data.charts[key]
  if(!chart)return ''
  const pinned=state.prefs?.widgets?.some(row=>(row.key??row)==='chart_'+key)
  return '<div class="actions chart-actions">'+[
    action('chart-ask','Ask AI',key,'quiet'),
    action('chart-source','Source',key,'quiet'),
    action('chart-export','CSV',key,'quiet'),
    fullscreen?'':action('chart-expand','Expand',key,'quiet'),
    (Object.hasOwn(state.chartTypes??{},key)||Object.hasOwn(state.chartColumns??{},key)||Object.hasOwn(state.chartSort??{},key))?action('chart-save-view','Save chart view',key,'quiet'):'',
    pinned?'<span class="pill gray">Pinned</span>':action('chart-pin','Pin widget',key,'quiet')
  ].join('')+'</div>'
}
export function analyticsChart(key,state,fullscreen=false){
  const chart=state.data.charts[key]
  if(!chart)return ''
  const {data}=state
  const controls=chartActions(key,state,fullscreen)
  const detail=[chart.source,'v'+data.version+'.'+data.mappingVersion,'revision '+data.revision].filter(Boolean).join(' · ')
  if(fullscreen)return '<section data-dashboard-chart="'+esc(key)+'"><p class="subtext">'+esc(detail)+'</p>'+chartBody(chart,state)+controls+'</section>'
  return card(chart.title,detail,chartBody(chart,state)+controls,6).replace('<section ','<section data-dashboard-chart="'+esc(key)+'" ')
}

export function moduleView(page,state){
  const entry=modules.pages[page]
  if(!entry||['home','settings'].includes(page))return ''
  const [,,keys,chartKeys]=entry
  const data=state.data
  const selected=keys.map(key=>page==='funnel'&&data.kind!=='historical'?({identified_conversion:'reported_registrations',signup_dropoff:'reported_visitors'}[key]??key):
    page==='campaigns'&&data.kind==='plan'&&key==='registration_momentum'?'campaign_target_variance':key)
  const panel=page==='insights'?card('Investigate this scope','AI Chatbot uses the current dataset, cutoff and campaign.',action('chat','Open AI Chatbot')+' '+action('diagnose','Review observed drivers'),12):''
  return metricRow(data,selected)+chartKeys.map(key=>analyticsChart(key,state)).join('')+panel
}

function csvCell(value){
  let text=String(value??'')
  if(typeof value==='string'&&/^\s*[=+\-@\t\r]/.test(text))text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}
export function exportChart(chart,state){
  const {data}=state
  const {hidden}=chartPresentation(chart.key,state)
  const visible=chart.columns.map((_,index)=>index).filter(index=>!hidden.includes(index))
  const metadata=[['Dataset ID',data.datasetId],['Version',data.version],['Mapping version',data.mappingVersion],['Revision',data.revision],['Rows shown',chart.rows.length],['Available rows',chart.rowCount],
    ['Evidence ID',chart.id],['From',data.scope.from],['As of',data.scope.asOf],['Campaign',data.scope.campaign],['Track',data.scope.track],['Source',chart.source]]
  const columns=[chart.axis,...visible.map(index=>chart.columns[index])]
  const values=chart.rows.map(row=>[row.label,...visible.map(index=>{
    const value=row.values[index]
    return chart.unit[index]==='date'&&value!==null?new Date(value*86400000).toISOString().slice(0,10):value
  })])
  const content=[...metadata,[],columns,...values].map(row=>row.map(csvCell).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url
  link.download=chart.key+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

