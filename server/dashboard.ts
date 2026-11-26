import {sha} from './ingestion.ts'
import modules from '../public/dashboard-modules.json' with {type:'json'}
import type {Scope} from './analytics.ts'

type Evidence = {id:string,key:string,label:string,value:number|null,unit:string,source?:string,reason:string|null}
type Row = {id:string,label:string,values:(number|null)[],metric?:string,detail?:string}
type Chart = {key:string,title:string,kind:string,formats:string[],columns:string[],unit:string[],metrics:string[],rows:Row[],id:string,source:string,formula:string,axis:string,rowCount:number}
type Data = {
  datasetId:string,version:number,mappingVersion:number,revision:number,scope:Scope,kind:string,name:string,
  coverage:{start:string|null,end:string|null},evidence:Evidence[], values:Record<string,number|null>,
  series:{day:string,registrations:number|null,visitors:number|null,spend:number|null,metrics?:Record<string,number|null>}[],
  byCampaign:{id:string,name:string}[],trackRows:{id:string}[],hasTracks:boolean,breakdowns:Record<string,Record<string,number>|undefined>,
  campaignGroupCount?:number,
  funnel:{name:string,value:number}[],statuses:Record<string,number>,
  cohorts?:{week:string,campaign:string,registered:number,attended:number,rate:number|null}[]
  sensitivity:{rate:number,visitors:number}[]
}
const config=modules.charts as unknown as Record<string,[string,string,string[],string,string?]>
export const dashboardWidgets=Object.keys(config).map(key=>'chart_'+key)
export const dashboardFormats=['bar','line','donut','table','signed','timeline','bullet','stacked','grouped','scatter','waterfall','sankey']

export function dashboardCharts(data:Data){
  const evidence=new Map(data.evidence.map(row=>[row.key,row]))
  const entries=Object.entries(config).filter(([,config])=>config[1]!=='track'||data.hasTracks)
  return Object.fromEntries(entries.map(([key,entry])=>{
    const [title,kind,keys,preferred,field]=entry
    const active=key==='attendee_trend'&&data.kind!=='historical'?keys.filter(key=>key!=='visitor_goal'):keys
    const metrics=active.map(key=>data.kind==='historical'?key:key==='registered_people'?'reported_registrations':key==='verified_visitors'?'reported_visitors':key)
    const refs=metrics.map(key=>evidence.get(key)!)
    let columns=['Value'],unit=['count'],axis='Category',rows:Row[]=[]
    if(field==='visitor_mix'){
      const visitors=data.values.verified_visitors,walkIns=data.values.walk_ins
      rows=visitors===null||walkIns===null?[]:[
        {id:'registered',label:'Visitors with a registration',values:[visitors-walkIns]},
        {id:'walkins',label:'Walk-ins',values:[walkIns],metric:'walk_ins'}]
    }else if(kind==='metrics'){
      rows=refs.map(ref=>({id:ref.key,label:ref.label,values:[ref.value],metric:ref.key,detail:ref.reason??undefined}))
      unit=[refs[0]?.unit??'count']
      axis='Metric'
    }else if(kind.startsWith('campaign')||kind==='track'){
      const group=kind==='track'?data.trackRows:data.byCampaign
      const slot:Record<string,string>={registered_people:'registrations',reported_registrations:'registrations',verified_visitors:'visitors',reported_visitors:'visitors',net_spend_inr:'spend',reported_reach:'reach',strict_showup_rate:'showRate'}
      const multiple=['campaign_multi','campaign_scatter'].includes(kind)
      const fields=multiple?metrics.map(key=>slot[key]??key):[field!]
      rows=group.map(row=>({id:row.id,label:'name' in row?String(row.name):row.id,values:fields.map(field=>(row as unknown as Record<string,number|null>)[field]??null)}))
      if(kind==='campaign_scatter')rows=rows.filter(row=>row.id!=='unattributed'&&row.values[0]!==null&&row.values[0]>=0&&row.values[1]!==null)
      if(kind==='campaign_efficiency')rows=rows.filter(row=>row.values[0]!==null&&row.values[0]>=0).sort((a,b)=>a.values[0]!-b.values[0]!).slice(0,7)
      axis=kind==='track'?'Event track':'Campaign'
      unit=refs.map(ref=>ref.unit)
      columns=multiple?refs.map(ref=>ref.label):[refs[0].label]
    }else if(kind==='funnel'){
      rows=data.funnel.map(row=>({id:row.name,label:row.name,values:[row.value]}))
    }else if(kind==='status'){
      rows=Object.entries(data.statuses).map(([label,value])=>({id:label,label,values:[value]}))
    }else if(kind==='cohorts'){
      columns=['Registered','Registered visitors']
      unit=['count','count']
      axis='First-registration week and campaign'
      rows=(data.cohorts??[]).map(row=>({id:row.week+' '+row.campaign,label:row.week+' · '+(data.byCampaign.find(item=>item.id===row.campaign)?.name??row.campaign),values:[row.registered,row.rate===null?null:row.attended]}))
    }else if(kind==='breakdown_pair'){
      columns=['First admissions','Repeat admissions']
      unit=['count','count']
      axis='IST hour'
      rows=Object.entries(data.breakdowns.admissions??{}).sort(([a],[b])=>a.localeCompare(b)).map(([label,total])=>{
        const repeat=data.breakdowns.repeatAdmissions?.[label]??0
        return {id:label,label,values:[total-repeat,repeat]}
      })
    }else if(kind==='breakdown'){
      const groups=data.breakdowns[field!]??{}
      rows=Object.entries(groups).sort(([a],[b])=>a.localeCompare(b)).map(([label,value])=>({id:label,label,values:[value]}))
      if(field==='admissions')axis='IST hour'
      if(field==='due')axis='IST due date'
    }else if(kind==='trend'){
      columns=refs.map(ref=>ref.label)
      unit=refs.map(ref=>ref.unit)
      axis='Reporting date'
      rows=data.series.map(point=>({id:point.day,label:point.day,values:metrics.map(key=>{
        if(key==='reported_registrations')return point.registrations
        if(key==='reported_visitors')return point.visitors
        if(key==='net_spend_inr')return point.spend
        return point.metrics?.[key]??null
      })}))
    }else if(kind==='coverage'){
      columns=['Boundary']
      axis='Coverage'
      rows=[]
      if(data.coverage.start)rows.push({id:'start',label:'First covered date',values:[Date.parse(data.coverage.start)/86400000]})
      if(data.coverage.end)rows.push({id:'end',label:'Last covered date',values:[Date.parse(data.coverage.end)/86400000]})
      unit=['date']
    }else if(kind==='sensitivity'){
      axis='Assumed show-up rate'
      columns=['Projected visitors']
      rows=data.sensitivity.map(row=>({id:String(row.rate),label:new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:2}).format(row.rate),values:[row.visitors]}))
    }else if(kind==='bridge'){
      axis='Period ending'
      unit=[refs[0].unit,refs[0].unit]
      columns=data.kind==='upload'?['Period spend']:['Change from prior display cutoff','Cumulative spend']
      const points=data.kind==='upload'?data.series:data.series.filter(point=>point.spend!==null).slice(-16)
      let previous=0
      rows=points.map(point=>{
        const spend=point.spend
        const values=data.kind==='upload'?[spend]:[spend===null?null:spend-previous,spend]
        if(spend!==null)previous=spend
        return {id:point.day,label:point.day,values}
      })
    }else if(kind==='quality'){
      columns=['Available','Unavailable']
      rows=Object.entries(modules.pages).filter(([page])=>!['home','settings','insights'].includes(page)&&(page!=='tracks'||data.hasTracks)).map(([id,page])=>{
        const metricKeys=page[2] as string[]
        const available=metricKeys.filter(key=>data.values[key]!=null).length
        return {id,label:page[0] as string,values:[available,metricKeys.length-available]}
      })
    }
    const rowCount=kind==='campaign'||kind==='campaign_multi'?data.campaignGroupCount??rows.length:rows.length
    const allValues=rows.flatMap(row=>row.values)
    const hasValue=allValues.some(value=>value!==null)
    const supportsBar=hasValue&&allValues.every(value=>value===null||value>=0)
    const formats=[kind==='bridge'&&data.kind==='upload'?'line':preferred==='donut'&&(!supportsBar||rowCount>200||allValues.includes(null)||!allValues.some(value=>value!>0))?'table':
      preferred==='bar'&&!supportsBar?'table':preferred]
    if((kind==='campaign'||kind==='track'||kind==='breakdown')&&supportsBar&&formats[0]!=='bar')formats.push('bar')
    if(kind==='funnel'&&rows.length===3&&rows[0].values[0]!>0&&rows.every((row,index)=>index===0||row.values[0]!<=rows[index-1].values[0]!))formats.push('sankey')
    if(formats[0]!=='table')formats.push('table')
    const source=[...new Set(refs.map(ref=>ref.source).filter(Boolean))].join(' · ')
    const bounded=rows.slice(0,200)
    const id=sha(JSON.stringify([data.datasetId,data.version,data.mappingVersion,data.revision,data.scope,key,refs.map(ref=>ref.id),bounded,rowCount])).slice(0,14)
    const chart:Chart={key,id,title,kind,formats,columns,unit,metrics,rows:bounded,rowCount,source,axis,formula:refs.map(ref=>ref.label).join(', ')}
    return [key,chart]
  }))
}

