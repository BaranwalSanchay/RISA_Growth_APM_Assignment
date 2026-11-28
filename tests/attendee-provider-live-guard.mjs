const send=globalThis.fetch
const omitted=new Set(['list_datasets','compare_datasets','propose_action'])
globalThis.fetch=async (url,init)=>{
  const destination=new URL(String(url))
  if(!['generativelanguage.googleapis.com','api.groq.com'].includes(destination.hostname)){
    throw new Error('Live attendee evaluation is limited to the authorized Gemini and Groq destinations')
  }
  const body=JSON.parse(init.body)
  for(const tool of body.tools??[]){
    if(tool.functionDeclarations)tool.functionDeclarations=tool.functionDeclarations.filter(item=>!omitted.has(item.name))
  }
  if(body.tools)body.tools=body.tools.filter(tool=>!omitted.has(tool.function?.name))
  const calling=body.toolConfig?.functionCallingConfig
  if(calling?.allowedFunctionNames)calling.allowedFunctionNames=calling.allowedFunctionNames.filter(name=>!omitted.has(name))
  const payload=JSON.stringify(body)
  if(/"datasetId":"(?:historical|plan)"|"active":"(?:historical|plan)"|(?:Attendee_Workbook|Sample_Dataset)_Test_Pack|evaluation\/|person_name|\.xlsx/i.test(payload)){
    throw new Error('Live attendee evaluation rejected non-synthetic or source-level context')
  }
  const response=await send(url,{...init,body:payload})
  if(!response.ok){
    const wait=response.headers.get('retry-after')
    process.stderr.write('Attendee live provider '+destination.hostname+' HTTP '+response.status+
      (wait&&/^\d+(?:\.\d+)?$/.test(wait)?' retry-after='+wait+'s':'')+'\n')
  }
  // Reject unexpected cross-dataset tool requests before application execution.
  const responseBody=await response.clone().text()
  if([...omitted].some(name=>responseBody.includes('"'+name+'"'))){
    throw new Error('Live attendee evaluation rejected a cross-dataset tool request')
  }
  return response
}
