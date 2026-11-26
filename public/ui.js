
import {categoryStyle,seriesStyle} from './chart-theme.js'
export const esc = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
export const $ = selector => document.querySelector(selector)
export const number = value => value==null?'—':new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(value)
export const money = (value,currency='INR') => value==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:currency||'INR',maximumFractionDigits:2,minimumFractionDigits:0}).format(value)
export const percent=value=>value==null?'—':number(value*100)+'%'
export const title=value=>String(value??'').replaceAll('_',' ').replace(/\b\w/g,letter=>letter.toUpperCase())
export const dateLabel=value=>value?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value)):'Unfiltered'
export const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>'
export const action=(name,label,value='',classes='')=>'<button type="button" data-action="'+esc(name)+'" data-value="'+esc(value)+'" class="'+esc(classes)+'">'+label+'</button>'
export const empty=text=>'<p class="empty">'+esc(text)+'</p>'
export const cap=(text,color='')=>'<span class="pill '+esc(color)+'">'+esc(text)+'</span>'
export const header=(name,detail='',right='')=>'<div class="card-header"><div><h2>'+esc(name)+'</h2>'+(detail?'<p>'+esc(detail)+'</p>':'')+'</div>'+right+'</div>'
export const card=(name,detail,body,span=12,right='',id='')=>'<section class="card span'+span+'"'+
  (id?' id="'+esc(id)+'" tabindex="-1" aria-label="'+esc(name)+'"':'')+'>'+header(name,detail,right)+body+'</section>'
export const field=(name,label,value='',type='text',extra='')=>'<label class="field">'+esc(label)+'<input name="'+esc(name)+'" type="'+esc(type)+'" value="'+esc(value)+'" '+extra+'></label>'
export const select=(name,label,options)=>'<label class="field">'+esc(label)+'<select name="'+esc(name)+'">'+options+'</select></label>'
export const form=(id,body,button='Save')=>'<form data-form="'+esc(id)+'" class="stack">'+body+'<div class="actions"><button class="primary">'+esc(button)+'</button></div></form>'
export const grid=body=>'<div class="field-grid">'+body+'</div>'
export const simpleTable=(columns,rows,label='Data table')=>rows.length?'<div class="data-table" tabindex="0" role="region" aria-label="'+esc(label)+'"><table><thead><tr>'+columns.map(name=>'<th scope="col">'+name+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty('No matching records.')
export const dataAlt=(columns,rows)=>'<details class="data-alt"><summary>View chart data</summary>'+simpleTable(columns,rows,'Chart data')+'</details>'
const icons={
  home:'M3 10l9-7 9 7v10H3z M9 20v-6h6v6', funnel:'M3 4h18l-7 8v5l-4 3v-8z', campaigns:'M3 5h3v14H3z M10 10h3v9h-3z M17 3h3v16h-3z', experiments:'M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3 M8 15h8',budget:'M4 7h16v12H4z M15 12h5 M7 7V4h10v3',tasks:'M8 5h8m-9 0H5v16h14V5h-2 M8 13l3 3 5-6 M8 3h8v4H8z',data:'M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0z M4 6c0 4 16 4 16 0 M4 12c0 4 16 4 16 0',settings:'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2m0-12-2 2m-8 8-2 2 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',spark:'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',menu:'M4 6h16M4 12h16M4 18h16',people:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-3a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v3m1-17a4 4 0 0 1 0 7m1 2a5 5 0 0 1 4 5v3',ticket:'M3 6h18v4a2 2 0 1 0 0 4v4H3v-4a2 2 0 1 0 0-4z M14 8v2m0 4v2',trend:'M3 17l6-6 4 3 7-9m-5 0h5v5'
}
export const icon=name=>'<svg viewBox="0 0 24 24" class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(icons[name]??icons.trend)+'"/></svg>'
icons.reset='M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6'
icons.grip='M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01'
icons.palette='M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.6 1.6 0 0 1 1-2.9h2a4 4 0 0 0 4-4c0-4.1-4.1-7.4-9-7.4z M7 12h.01m2-5h.01m5 0h.01m4 3h.01'
icons.check='M5 12l4 4L19 6'
icons.pin='M16 3l5 5-3 1-3 5-1 3-7-7 3-1 5-3z M10 14l-7 7'
icons.edit='M4 20l1-5L16 4l4 4L9 19z M14 6l4 4'
icons.send='M12 19V5 M6 11l6-6 6 6'
icons.close='M6 6l12 12M18 6L6 18'
icons.user='M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2'
const legend=series=>'<div class="legend">'+series.map(([key,name,kind='actual'])=>'<span><i class="swatch" data-series-kind="'+kind+'" style="--swatch:'+seriesStyle(kind,key).color+'"></i>'+esc(name)+'</span>').join('')+'</div>'
function chartPoint(index,x,y,heading,coordinates,shape) {
  return '<g data-chart-point data-x="'+x+'" data-y="'+y+'" data-heading="'+esc(heading)+'" data-coordinates="'+esc(JSON.stringify(coordinates))+
    '" role="button" tabindex="'+(index===0?'0':'-1')+'" aria-label="'+esc([heading,...coordinates.map(([label,value])=>label+' '+value)].join(', '))+'">'+shape+'</g>'
}
const chartDot=(x,y,radius,color)=>'<circle class="chart-dot" cx="'+x+'" cy="'+y+'" r="'+radius+'" style="--point-radius:'+radius+'px" fill="'+color+'"/>'
function chartPlot(width,height,label,content) {
  return '<div class="chart-plot"><svg class="chart" viewBox="0 0 '+width+' '+height+'" role="group" aria-label="'+esc(label)+
    '. Use arrow keys to inspect values.">'+content+'</svg><div class="chart-tooltip" aria-hidden="true" hidden></div></div>'
}
export function lineChart(rows,series,{xLabel='Date',formatX=dateLabel,dated=false}={}) {
  if(!rows.length||!series.some(([key])=>rows.some(row=>Number.isFinite(row[key]))))return empty('No observations for this chart in the selected scope.')
  const width=620,height=238,left=47,right=13,top=13,bottom=35
  const values=series.flatMap(([key])=>rows.map(row=>row[key])).filter(Number.isFinite)
  const min=Math.min(0,...values),max=Math.max(0,...values)||1
  const dates=dated?rows.map(row=>Date.parse(row.day)):[]
  const elapsed=dates.at(-1)-dates[0]
  const x=index=>left+(elapsed>0?(dates[index]-dates[0])/elapsed:index/Math.max(1,rows.length-1))*(width-left-right)
  const y=value=>top+(max-value)/(max-min)*(height-top-bottom)
  const ticks=[0,.25,.5,.75,1].map(part=>min+(max-min)*part)
  const tickFormat=series[0][3]??number
  const lines=ticks.map(value=>'<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="var(--gc-grid)"/><text x="'+(left-6)+'" y="'+(y(value)+4)+'" text-anchor="end">'+esc(tickFormat(value))+'</text>').join('')
  let lastLabel=-Infinity
  const labels=rows.map((row,index)=>{
    const at=x(index), last=index===rows.length-1
    if(index>0&&!last&&(at-lastLabel<90||x(rows.length-1)-at<90))return ''
    lastLabel=at
    return '<text x="'+at+'" y="'+(height-10)+'" text-anchor="'+(last?'end':'middle')+'">'+esc(formatX(row.day).replace(/ \d{4}$/,''))+'</text>'
  }).join('')
  let pointIndex=0
  const paths=series.map(([key,label,kind='actual',formatter=number])=>{
    const {color,dash}=seriesStyle(kind,key)
    let path='',active=false
    const markers=rows.map((row,index)=>{
      if(!Number.isFinite(row[key])){active=false;return ''}
      const px=x(index),py=y(row[key])
      path+=(active?' L':' M')+px+' '+py
      active=true
      return chartPoint(pointIndex++,px,py,formatX(row.day),[[label,formatter(row[key])]],chartDot(px,py,3,color))
    }).join('')
    const area=key==='registrations'&&rows.every(row=>Number.isFinite(row[key]))&&rows.length>1?'<path d="'+path+' L'+x(rows.length-1)+' '+y(0)+' L'+x(0)+' '+y(0)+' Z" fill="'+color+'" opacity=".07"/>':''
    return area+'<path data-series-kind="'+kind+'" d="'+path+'" stroke="'+color+'" stroke-width="2.5" fill="none" '+(dash?'stroke-dasharray="'+dash+'" stroke-linecap="round"':'')+'/>'+markers
  }).join('')
  return chartPlot(width,height,series.map(item=>item[1]).join(', '),lines+labels+paths)+legend(series)+dataAlt([esc(xLabel),...series.map(item=>esc(item[1]))],rows.map(row=>[esc(formatX(row.day)),...series.map(([key,,,format=number])=>esc(format(row[key])))]))
}
export function bars(rows,format=number,click='',selected='',catalog=[]) {
  const acceptable=rows.filter(row=>row.value!=null&&row.value>=0)
  if(!acceptable.length)return empty('No eligible values for this chart.')
  const max=Math.max(1,...acceptable.map(row=>row.value))
  return '<div class="bars">'+acceptable.map(row=>{
    const {slot,color,pattern}=categoryStyle(row.id??row.name,catalog)
    const body='<span class="split"><span>'+esc(row.name)+'</span><strong>'+esc(format(row.value))+'</strong></span><span class="bar-track"><i class="bar-fill'+(pattern?' patterned':'')+'" data-palette-slot="'+slot+'" style="width:'+(row.value/max*100)+'%;--bar:'+color+'"></i></span>'
    return click?'<button type="button" class="bar-btn bar-line" data-action="'+esc(click)+'" data-value="'+esc(row.id)+'" aria-pressed="'+String(row.id===selected)+'">'+body+'</button>':'<div class="bar-line">'+body+'</div>'
  }).join('')+'</div>'+dataAlt(['Group','Value'],acceptable.map(row=>[esc(row.name),esc(format(row.value))]))
}
export function scatter(rows,currency,scaleRows=rows,catalog=[]) {
  const points=rows.filter(row=>row.spend!==null&&row.visitors!==null&&row.spend>=0&&row.id!=='unattributed')
  if(!points.length)return empty('The scatter needs spend and visitor observations.')
  const scale=[...points,...scaleRows.filter(row=>Number.isFinite(row.spend)&&Number.isFinite(row.visitors)&&row.id!=='unattributed')]
  const maxSpend=Math.max(...scale.map(p=>p.spend),1),maxVisitors=Math.max(...scale.map(p=>p.visitors),1)
  const marks=points.map((point,index)=>{
    const x=43+point.spend/maxSpend*441, y=137-point.visitors/maxVisitors*106
    const {slot,color,pattern}=categoryStyle(point.id,catalog)
    const shape=pattern?'<path class="chart-category-shape" fill="'+color+'" d="M'+x+' '+(y-8)+' l8 8 -8 8 -8 -8 z"/>':chartDot(x,y,7,color)
    return chartPoint(index,x,y,point.name,[['Net spend',money(point.spend,currency)],['Visitors',number(point.visitors)]],'<g data-palette-slot="'+slot+'">'+shape+'</g>')
  }).join('')
  const axis=[25,60,95,130].map(y=>'<path d="M38 '+y+'H503" stroke="var(--gc-grid)"/>').join('')+
    '<text x="38" y="16">Visitors</text><text x="410" y="164">Net spend</text>'
  return chartPlot(520,185,'Spend versus visitors',axis+marks)+dataAlt(['Campaign','Spend','Visitors'],points.map(p=>[esc(p.name),esc(money(p.spend,currency)),esc(number(p.visitors))]))
}


export function waterfall(points,currency){
  const valid=points.filter(row=>Number.isFinite(row.spend)&&Number.isFinite(row.change))
  if(!valid.length)return empty('There are no dated spend observations in this scope.')
  const rows=valid.map(row=>({day:row.day,before:row.spend-row.change,after:row.spend,change:row.change}))
  const min=Math.min(0,...rows.map(row=>row.after)),max=Math.max(1,...rows.map(row=>row.after))
  const y=value=>158-(value-min)/(max-min)*130
  const x=index=>55+index*650/rows.length
  const barWidth=Math.min(35,460/rows.length)
  const bars=rows.map((row,index)=>{
    const color=row.change<0?'var(--gc-danger)':'var(--gc-actual)'
    const top=Math.min(y(row.before),y(row.after)),height=Math.max(2,Math.abs(y(row.after)-y(row.before)))
    const bar='<rect class="chart-bar" x="'+x(index)+'" y="'+top+'" width="'+barWidth+'" height="'+height+'" rx="2" fill="'+color+'"/>'
    return chartPoint(index,x(index)+barWidth/2,top,dateLabel(row.day),[['Change',money(row.change,currency)],['Cumulative spend',money(row.after,currency)]],bar)+
      (index<rows.length-1?'<path d="M'+(x(index)+barWidth)+' '+y(row.after)+'H'+x(index+1)+'" stroke="var(--gc-target)" stroke-dasharray="3 3"/>':'')+
      (index===0||index===rows.length-1||index%Math.max(2,Math.ceil(rows.length/4))===0?'<text x="'+x(index)+'" y="179">'+esc(dateLabel(row.day).replace(/ \d{4}$/,''))+'</text>':'')
  }).join('')
  return chartPlot(760,192,'Posted spend waterfall showing debits and credits','<path d="M31 '+y(0)+'H740" stroke="var(--gc-grid)"/><text x="29" y="20">'+esc(money(max,currency))+'</text>'+bars)+
    dataAlt(['Period ending','Change from prior display cutoff','Cumulative spend'],rows.map(row=>[esc(dateLabel(row.day)),esc(money(row.change,currency)),esc(money(row.after,currency))]))
}

export function enableChartInspection(){
  const pointSelector='[data-chart-point]'
  const plotSelector='.chart-plot'
  let active, pinned=false

  const locate=(point,matrix)=>new DOMPoint(Number(point.dataset.x),Number(point.dataset.y)).matrixTransform(matrix)
  const points=plot=>[...plot.querySelectorAll(pointSelector)]
  function hide(){
    if(!active)return
    const plot=active.closest(plotSelector)
    active.removeAttribute('data-active')
    if(plot)plot.querySelector('.chart-tooltip').hidden=true
    active=null
    pinned=false
  }
  function position(){
    if(!active?.isConnected){hide();return}
    const plot=active.closest(plotSelector)
    const tip=plot.querySelector('.chart-tooltip')
    const matrix=active.ownerSVGElement.getScreenCTM()
    if(!matrix)return
    const anchor=locate(active,matrix)
    const frame=plot.getBoundingClientRect()
    const x=anchor.x-frame.left,y=anchor.y-frame.top
    const gap=8
    tip.style.left=Math.max(0,Math.min(frame.width-tip.offsetWidth,x-tip.offsetWidth/2))+'px'
    tip.style.top=(y-tip.offsetHeight-gap>=0?y-tip.offsetHeight-gap:y+gap)+'px'
  }
  function show(point,pin=false){
    if(active===point){pinned ||= pin;return}
    hide()
    active=point
    pinned=pin
    point.setAttribute('data-active','')
    const plot=point.closest(plotSelector)
    const tip=plot.querySelector('.chart-tooltip')
    const label=document.createElement('strong')
    label.textContent=point.dataset.heading
    tip.replaceChildren(label)
    const coincident=points(plot).filter(other=>other.dataset.x===point.dataset.x&&other.dataset.y===point.dataset.y&&other.dataset.heading===point.dataset.heading)
    for(const mark of [point,...coincident.filter(other=>other!==point)]){
      for(const [name,value] of JSON.parse(mark.dataset.coordinates)){
        const row=document.createElement('span')
        row.textContent=name+' · '+value
        tip.append(row)
      }
    }
    tip.hidden=false
    position()
  }
  function hit(event,plot,radius){
    const direct=event.target.closest(pointSelector)
    if(direct)return direct
    const matrix=plot.querySelector('svg').getScreenCTM()
    if(!matrix)return null
    let closest=null,distance=radius*radius
    for(const point of points(plot)){
      const {x,y}=locate(point,matrix)
      const squared=(event.clientX-x)**2+(event.clientY-y)**2
      if(squared<distance){closest=point;distance=squared}
    }
    return closest
  }
  document.addEventListener('pointermove',event=>{
    if(active&&!active.isConnected)hide()
    if(event.pointerType==='touch'||pinned||event.target.closest('.chart-tooltip'))return
    const plot=event.target.closest(plotSelector)
    if(!plot)return
    const point=hit(event,plot,15)
    if(point)show(point)
    else if(document.activeElement!==active)hide()
  })
  document.addEventListener('pointerout',event=>{
    const plot=event.target.closest(plotSelector)
    if(plot&&active?.closest(plotSelector)===plot&&!pinned&&document.activeElement!==active&&
      !(event.relatedTarget instanceof Node&&plot.contains(event.relatedTarget)))hide()
  })
  document.addEventListener('click',event=>{
    if(event.target.closest('.chart-tooltip'))return
    const plot=event.target.closest(plotSelector)
    const point=plot?hit(event,plot,24):null
    if(!point||active===point&&pinned)hide()
    else show(point,true)
  })
  document.addEventListener('focusin',event=>{
    const point=event.target.closest(pointSelector)
    if(point){
      const previous=point.closest(plotSelector).querySelector(pointSelector+'[tabindex="0"]')
      previous?.setAttribute('tabindex','-1')
      point.setAttribute('tabindex','0')
      show(point)
    }else if(!pinned)hide()
  })
  document.addEventListener('focusout',event=>{
    if(event.target===active&&!pinned)hide()
  })
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&active){
      hide()
      if(event.target.closest(plotSelector))event.stopPropagation()
      return
    }
    const point=event.target.closest(pointSelector)
    if(!point)return
    if(event.key==='Enter'||event.key===' '){
      event.preventDefault()
      show(point)
      return
    }
    const items=points(point.closest(plotSelector)),index=items.indexOf(point)
    const target={ArrowLeft:index-1,ArrowUp:index-1,ArrowRight:index+1,ArrowDown:index+1,Home:0,End:items.length-1}[event.key]
    if(target===undefined)return
    event.preventDefault()
    const next=items[Math.max(0,Math.min(items.length-1,target))]
    next.focus()
    show(next)
  })
  window.addEventListener('resize',position)
}
