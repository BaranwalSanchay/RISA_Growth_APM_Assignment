
import {workspace} from './db.ts'
import {findDataset} from './datasets.ts'
import {snapshot} from './analytics.ts'
import {fail} from './ingestion.ts'
import {forecast,forecastBaseline,observedTransferProjection,optimize,experiment,saveExperiment,saveScenario,recordScenarioOutcome} from './decisions.ts'
export function decisionRoutes({route,json}:Record<string,any>) {
  route('POST','/api/forecast',async({session,req}:any)=>{
    const {inputs,scope={},datasetId}=await json(req),state=await workspace(session)
    if(datasetId&&datasetId!==state.active)fail('The active dataset changed. Recalculate in the current workspace.',409)
    if(!['historical','plan'].includes(state.active))findDataset(state,state.active)
    const data=await snapshot(session,state,state.active,scope,false)
    const uploaded=data.attendee||data.kind==='upload'
    const baseline=uploaded?data.values:forecastBaseline(state,state.active,scope)
    return {...forecast(inputs,baseline,state,uploaded),context:{datasetId:state.active,revision:state.revision,scope:data.scope},evidence:data.evidence.filter(row=>row.key==='strict_showup_rate')}
  })
  route('POST','/api/scenario',async({session,req}:any)=>{
    const input=await json(req)
    return saveScenario(session,input,input.scope??{})
  })
  route('POST','/api/scenario/outcome',async({session,req}:any)=>recordScenarioOutcome(session,await json(req)))
  route('POST','/api/optimize',async({session,req}:any)=>{
    const input=await json(req),state=await workspace(session)
    if(input.datasetId&&input.datasetId!==state.active)fail('The active dataset changed. Recalculate in the current workspace.',409)
    if(input.channels)return optimize(input)
    const data=await snapshot(session,state,state.active,{...input.scope,campaign:undefined},false)
    return observedTransferProjection(input,state,data)
  })
  route('GET','/api/experiments',async({session}:any)=>{
    const state=await workspace(session)
    return state.plan.campaigns.filter(row=>!row.archived).map(row=>({id:row.id,name:row.title,record:state.plan.experiments[row.id]??null,decision:experiment(row.id,state.plan.experiments[row.id]),score:row.budget>0&&row.confidence!=null?row.base*row.confidence/(row.budget/1000):null,base:row.base,stretch:row.stretch,budget:row.budget}))
  })
  route('POST','/api/experiments',async({session,req}:any)=>saveExperiment(session,await json(req)))
}
