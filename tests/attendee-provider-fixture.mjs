import assert from 'node:assert/strict'

const actualFetch=globalThis.fetch
const metrics=(keys,asOf)=>({name:'get_metrics',args:{keys:keys.split(' '),asOf}})
const cutoff=(keys,dates)=>({name:'compare_cutoffs',args:{keys:keys.split(' '),dates}})
const targets='external_people registered_people verified_visitors people_goal registration_goal visitor_goal budget_inr people_attainment registration_attainment visitor_attainment'
const admissions='verified_visitors eligible_admission_events net_spend_inr registered_visitors walk_ins'
const campaign={name:'campaign_performance'}
const diagnose={name:'diagnose'}
const execution={name:'execution_context'}
const planTask=kpi=>({name:'propose_action',args:{inputs:JSON.stringify({task:{
  title:'Review attendee pilot',description:'Review the observed funnel and agree on a pilot design.',
  owner:'growth_lead',due:'2027-04-01',priority:'high',status:'todo',campaign:'B2',kpi
}})}})

function calls(question){
  if(question.startsWith('What stands out in'))return [{name:'get_dashboard_chart'}]
  if(question.startsWith('What are the final'))return [metrics('external_people registered_people confirmed_people verified_visitors registered_visitors walk_ins eligible_admission_events')]
  if(question.startsWith('Show the final'))return [metrics('identified_conversion strict_showup_rate gross_visitor_yield'),{name:'get_funnel'}]
  if(question.startsWith('Compare all seven'))return [campaign]
  if(question.startsWith('Compare the launch'))return [cutoff(targets,['2025-03-14','2025-03-15'])]
  if(question.startsWith('As of April 11'))return [
    metrics('verified_visitors','2025-04-20'),
    metrics('verified_visitors registered_people strict_showup_rate','2025-04-11')
  ]
  if(question.startsWith('Compare April'))return [cutoff(admissions,['2025-04-12','2025-04-13','2025-04-20'])]
  if(question.startsWith('Identify the largest'))return [diagnose]
  if(question.startsWith('If registered show rate'))return [{name:'showup_lift',args:{percentagePoints:5}}]
  if(question.startsWith('What are event-track'))return [{name:'analyze_experiment',args:{id:'B2'}}]
  if(question.startsWith('Draft a task'))return [execution]
  if(question.startsWith('Which goals'))return [campaign,metrics(targets)]
  if(question.startsWith('What share of spend'))return [campaign,metrics('external_people net_spend_inr budget_remaining budget_utilization')]
  if(question.startsWith('Did registrations'))return [campaign,metrics('registration_attainment visitor_attainment strict_showup_rate')]
  if(question.startsWith('Which channels'))return [campaign]
  if(question.startsWith('Compare registration pace'))return [{name:'registration_pace',args:{firstFrom:'2025-01-15',firstTo:'2025-03-14',secondFrom:'2025-03-15',secondTo:'2025-04-20'}},cutoff(targets,['2025-03-14','2025-03-15'])]
  if(question.startsWith('What share of visitors'))return [cutoff(admissions+' walk_in_share',['2025-04-13','2025-04-20'])]
  if(question.startsWith('Prepare the approved'))return [execution,planTask(question.split('KPI: ')[1])]
  if(question.startsWith('How many verified visitors'))return [metrics('verified_visitors')]
  throw new Error('Unrecognized test question')
}

function evidenceIds(value){
  if(!value||typeof value!=='object')return []
  return [...(typeof value.id==='string'&&/^[a-f0-9]{14}$/.test(value.id)?[value.id]:[]),...Object.values(value).flatMap(evidenceIds)]
}

globalThis.fetch=async (url,init)=>{
  if(!String(url).startsWith('https://api.openai.com/'))return actualFetch(url,init)
  const request=JSON.parse(init.body),input=request.input
  const question=input.find(row=>row.role==='user').content
  const context=input.find(row=>row.role==='developer').content
  assert.doesNotMatch(context,/\.xlsx|(?:Attendee_Workbook|Sample_Dataset)_Test_Pack|evaluation\/|person_name/)
  if(question.startsWith('What are the final'))assert.doesNotMatch(context,/Prior dialogue/)
  const planned=calls(question)
  const prior=input.filter(row=>row.type==='function_call')
  const next=planned[prior.length]
  if(next){
    assert.ok(request.tools?.some(tool=>tool.name===next.name),'expected tool '+next.name)
    return Response.json({output:[{type:'function_call',name:next.name,arguments:JSON.stringify(next.args??{}),call_id:'fixture-'+prior.length}]})
  }
  const results=input.filter(row=>row.type==='function_call_output').map(row=>JSON.parse(row.output))
  if(question.startsWith('As of April 11'))assert.match(results.shift()?.error??'',/after the active IST cutoff/i)
  assert.ok(results.every(result=>!result.error),JSON.stringify(results))
  const ids=[...new Set(results.flatMap(evidenceIds))]
  const losses=results.find(result=>result.ref?.label==='Nested stage losses')?.ref.rows
  const answer=losses?.length?'The largest observed loss ends at '+losses[0].to.toLowerCase()+'. Test the mechanism with a randomized pilot.'
    :question.startsWith('What are event-track')?'Please provide venue capacity and event-track attendance records.'
    :question.startsWith('Draft a task')?'Open the Growth plan to prepare and confirm a task.'
    :question.startsWith('Prepare the approved')?'Review the proposed task and confirm it in the workspace.'
    :'Use the attached scoped evidence for the comparison.'
  return Response.json({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answer,evidenceIds:ids,needsMoreEvidence:false})}]}]})
}
