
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
export const card=(name,detail,body,span=12,right='')=>'<section class="card span'+span+'">'+header(name,detail,right)+body+'</section>'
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
const palette=['#4562ef','#0d9488','#8b5cf6','#cb7a19','#d95470','#117fa9','#519444','#7386a0']
const legend=series=>'<div class="legend">'+series.map(([key,name,color])=>'<span><i class="swatch" style="--swatch:'+color+'"></i>'+esc(name)+'</span>').join('')+'</div>'
export function lineChart(rows,series) {
  if(!rows.length||!series.some(([key])=>rows.some(row=>Number.isFinite(row[key]))))return empty('No observations for this chart in the selected scope.')
  const width=620,height=238,left=47,right=13,top=13,bottom=35
  const values=series.flatMap(([key])=>rows.map(row=>row[key])).filter(Number.isFinite)
  const min=Math.min(0,...values),max=Math.max(1,...values)
  const x=index=>left+index/Math.max(1,rows.length-1)*(width-left-right)
  const y=value=>top+(max-value)/(max-min)*(height-top-bottom)
  const ticks=[0,.25,.5,.75,1].map(part=>min+(max-min)*part)
  const lines=ticks.map(value=>'<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="#e6ecf4"/><text x="'+(left-6)+'" y="'+(y(value)+4)+'" text-anchor="end">'+esc(number(Math.round(value)))+'</text>').join('')
  const labels=rows.filter((row,index)=>index===0||index===rows.length-1||index % Math.max(2,Math.ceil(rows.length/4))===0 && index < rows.length-2).map(row=>'<text x="'+x(rows.indexOf(row))+'" y="'+(height-10)+'" text-anchor="'+(row===rows.at(-1)?'end':'middle')+'">'+esc(dateLabel(row.day).replace(/ \d{4}$/,''))+'</text>').join('')
  const paths=series.map(([key,label,color,dash])=>{
    let path='',active=false
    const markers=rows.map((row,index)=>{
      if(!Number.isFinite(row[key])){active=false;return ''}
      const px=x(index),py=y(row[key])
      path+=(active?' L':' M')+px+' '+py
      active=true
      return '<circle cx="'+px+'" cy="'+py+'" r="3" fill="'+color+'"><title>'+esc(dateLabel(row.day)+' · '+label+' · '+number(row[key]))+'</title></circle>'
    }).join('')
    const area=key==='registrations'&&rows.every(row=>Number.isFinite(row[key]))&&rows.length>1?'<path d="'+path+' L'+x(rows.length-1)+' '+y(0)+' L'+x(0)+' '+y(0)+' Z" fill="'+color+'" opacity=".07"/>':''
    return area+'<path d="'+path+'" stroke="'+color+'" stroke-width="2.5" fill="none" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>'+markers
  }).join('')
  return '<svg class="chart" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(series.map(item=>item[1]).join(', '))+'">'+lines+labels+paths+'</svg>'+legend(series)+dataAlt(['Date',...series.map(item=>esc(item[1]))],rows.map(row=>[esc(dateLabel(row.day)),...series.map(([key])=>esc(number(row[key])))]))
}
export function bars(rows,format=number,click='') {
  const acceptable=rows.filter(row=>row.value!=null&&row.value>=0)
  if(!acceptable.length)return empty('No eligible values for this chart.')
  const max=Math.max(1,...acceptable.map(row=>row.value))
  return '<div class="bars">'+acceptable.map((row,index)=>{
    const body='<span class="split"><span>'+esc(row.name)+'</span><strong>'+esc(format(row.value))+'</strong></span><span class="bar-track"><i class="bar-fill" style="width:'+(row.value/max*100)+'%;--bar:'+palette[index%palette.length]+'"></i></span>'
    return click?action(click,body,row.id,'bar-btn bar-line'):'<div class="bar-line">'+body+'</div>'
  }).join('')+'</div>'+dataAlt(['Group','Value'],acceptable.map(row=>[esc(row.name),esc(format(row.value))]))
}
export function scatter(rows,currency) {
  const points=rows.filter(row=>row.spend!==null&&row.visitors!==null&&row.spend>=0&&row.id!=='unattributed')
  if(!points.length)return empty('The scatter needs spend and visitor observations.')
  const maxSpend=Math.max(...points.map(p=>p.spend),1),maxVisitors=Math.max(...points.map(p=>p.visitors),1)
  return '<svg class="chart" viewBox="0 0 520 185" role="img" aria-label="Spend versus visitors">'+[25,60,95,130].map(y=>'<path d="M38 '+y+'H503" stroke="#e4ebf5"/>').join('')+
    '<text x="38" y="16">Visitors</text><text x="410" y="164">Net spend</text>'+points.map((p,i)=>'<circle cx="'+(43+p.spend/maxSpend*441)+'" cy="'+(137-p.visitors/maxVisitors*106)+'" r="7" fill="'+palette[i%palette.length]+'"><title>'+esc(p.name+' · '+money(p.spend,currency)+' · '+number(p.visitors)+' visitors')+'</title></circle>').join('')+'</svg>'+dataAlt(['Campaign','Spend','Visitors'],points.map(p=>[esc(p.name),esc(money(p.spend,currency)),esc(number(p.visitors))]))
}


export function waterfall(points,currency){
  const valid=points.filter(row=>Number.isFinite(row.spend)).slice(-16)
  if(!valid.length)return empty('There are no dated spend observations in this scope.')
  let previous=0
  const rows=valid.map((row,index)=>{
    const before=previous
    previous=row.spend
    return {day:row.day,before,after:row.spend,change:row.spend-before,carried:index===0}
  })
  const min=Math.min(0,...rows.map(row=>row.after)),max=Math.max(1,...rows.map(row=>row.after))
  const y=value=>158-(value-min)/(max-min)*130
  const x=index=>55+index*650/rows.length
  const barWidth=Math.min(35,460/rows.length)
  const bars=rows.map((row,index)=>{
    const color=row.change<0?'#ab4438':'#0d8278'
    const top=Math.min(y(row.before),y(row.after)),height=Math.max(2,Math.abs(y(row.after)-y(row.before)))
    return '<rect x="'+x(index)+'" y="'+top+'" width="'+barWidth+'" height="'+height+'" rx="2" fill="'+color+'"><title>'+esc(dateLabel(row.day)+' · '+money(row.change,currency)+' change · '+money(row.after,currency)+' cumulative')+'</title></rect>'+
      (index<rows.length-1?'<path d="M'+(x(index)+barWidth)+' '+y(row.after)+'H'+x(index+1)+'" stroke="#8798ab" stroke-dasharray="3 3"/>':'')+
      (index===0||index===rows.length-1||index%Math.max(2,Math.ceil(rows.length/4))===0?'<text x="'+x(index)+'" y="179">'+esc(dateLabel(row.day).replace(/ \d{4}$/,''))+'</text>':'')
  }).join('')
  return '<svg class="chart" viewBox="0 0 760 192" role="img" aria-label="Posted spend waterfall showing debits and credits"><path d="M31 '+y(0)+'H740" stroke="#d5dfec"/><text x="29" y="20">'+esc(money(max,currency))+'</text>'+bars+'</svg>'+
    dataAlt(['Period ending','Change from prior display cutoff','Cumulative spend'],rows.map(row=>[esc(dateLabel(row.day)),esc(money(row.change,currency)),esc(money(row.after,currency))]))
}
