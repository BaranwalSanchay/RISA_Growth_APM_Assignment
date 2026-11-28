import {chromium} from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {scryptSync} from 'node:crypto'

const installed=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const registry=JSON.parse(readFileSync('design/themes/theme-tokens.json','utf8'))
const out='test-results/themes'
mkdirSync(out,{recursive:true})
const password='test-theme-login'
const salt='3'.repeat(32),passwordHash=scryptSync(password,salt,64).toString('hex')
const accounts=[
  {id:'theme-alex',workspace:'shared',role:'growth_lead',displayName:'Alex & Co.'},
  {id:'theme-river',workspace:'shared',role:'data_analyst',displayName:'River Patel'},
  {id:'theme-harper',workspace:'separate',role:'growth_lead'}
].map(account=>({...account,salt,passwordHash}))
const server=spawn(process.execPath,['server/index.ts'],{windowsHide:true,env:{...process.env,PORT:'0',BIND_HOST:'127.0.0.1',SQLITE_PATH:':memory:',DATABASE_URL:'',OPENAI_API_KEY:'',GEMINI_API_KEY:'',AI_MODEL:'',APP_ORIGIN:'',COOKIE_SECURE:'0',DEMO_ACCESS_KEY:'',DEMO_DISABLED:'0',WORKSPACE_ACCOUNTS:JSON.stringify(accounts)}})
server.stderr.on('data',data=>process.stderr.write(data))
let browser,base
const theme=page=>page.locator('html').getAttribute('data-theme')
const prefs=async page=>(await page.request.get(base+'/api/preferences')).json()
const snapshot=async page=>(await page.request.get(base+'/api/snapshot')).json()
async function expectTheme(page,id){
  await page.waitForFunction(id=>document.documentElement.dataset.theme===id,id)
  assert.equal(await theme(page),id)
}
async function opened(context){
  const page=await context.newPage()
  await page.goto(base)
  await page.getByRole('heading',{name:'Executive Overview'}).waitFor()
  return page
}
const trigger=page=>page.locator('#theme-trigger')
const picker=page=>page.locator('#theme-picker')
async function quick(page,name,id){
  if(!await picker(page).isVisible())await trigger(page).click()
  if(await picker(page).getByRole('button',{name:'Use '+name,exact:true}).getAttribute('aria-pressed')==='true'){
    await page.keyboard.press('Escape')
    return
  }
  await picker(page).getByRole('button',{name:'Use '+name,exact:true}).click()
  await picker(page).waitFor({state:'hidden'})
  assert.equal((await prefs(page)).themeId,id)
}
async function axe(page,label){
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  assert.deepEqual(result.violations.map(({id,nodes})=>[id,nodes.map(row=>row.target)]),[],label)
}
const screenshot=(page,file)=>page.screenshot({path:out+'/'+file+'.png',animations:'disabled'})
const pass=(id,description)=>console.log(id+' '+description)
const contact=[]

try{
  base=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Theme test server did not start')),20000)
    server.once('error',error=>{clearTimeout(timer);reject(error)})
    server.once('exit',code=>{clearTimeout(timer);reject(new Error('Theme test server exited with '+code))})
    let log=''
    server.stdout.on('data',data=>{
      log+=data
      const url=log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if(url){clearTimeout(timer);resolve(url)}
    })
  })
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||installed,args:['--disable-gpu']})
  for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
    const context=await browser.newContext({viewport:{width,height},colorScheme:'dark'})
    const page=await opened(context)
    const initial=await prefs(page)
    await expectTheme(page,'classic')
    assert.equal(initial.themeId,'classic')
    const baseline=await snapshot(page)
    assert.equal(baseline.values.verified_visitors,2050)
    for(const preset of registry.themes){
      await quick(page,preset.name,preset.id)
      await expectTheme(page,preset.id)
      const rendered=await page.evaluate(()=>({
        scheme:getComputedStyle(document.documentElement).colorScheme,
        canvas:getComputedStyle(document.documentElement).getPropertyValue('--gc-canvas').trim(),
        overflow:document.documentElement.scrollWidth>innerWidth
      }))
      assert.deepEqual(rendered,{scheme:preset.appearance,canvas:preset.canvas,overflow:false})
      const after=await snapshot(page)
      assert.deepEqual(after.values,baseline.values)
      assert.equal(after.revision,baseline.revision)
      assert.deepEqual((await prefs(page)).widgets,initial.widgets)
      const file='overview-'+preset.id+'-'+width
      await screenshot(page,file)
      contact.push([preset.name+' · '+width,file])
      if(width===1440){
        await axe(page,preset.name+' dashboard')
        const kpi=page.locator('.kpi').first()
        await page.keyboard.press('Tab')
        await kpi.focus()
        const compliance=await page.evaluate(()=>{
          const luminance=color=>{
            const values=color.match(/[\d.]+/g).slice(0,3).map(c=>Number(c)/255)
            const light=values.map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
            return .2126*light[0]+.7152*light[1]+.0722*light[2]
          }
          const card=document.querySelector('.chart-plot').closest('.card')
          const bg=luminance(getComputedStyle(card).backgroundColor)
          const ratio=color=>{const foreground=luminance(color);return (Math.max(foreground,bg)+.05)/(Math.min(foreground,bg)+.05)}
          const points=[...card.querySelectorAll('path[data-series-kind]')]
          return {strokes:points.map(node=>ratio(getComputedStyle(node).stroke)),focus:ratio(getComputedStyle(document.querySelector('.kpi')).outlineColor)}
        })
        assert.equal(compliance.strokes.length,3)
        assert.ok(compliance.strokes.every(ratio=>ratio>=3)&&compliance.focus>=3)
        assert.equal(await kpi.evaluate(node=>getComputedStyle(node).outlineStyle),'solid')
        if(preset.appearance==='dark'){
          await trigger(page).click()
          await picker(page).getByRole('button',{name:'Use '+preset.name,exact:true,pressed:true}).waitFor()
          await axe(page,preset.name+' popover')
          await screenshot(page,'picker-'+preset.id)
          await page.keyboard.press('Escape')
        }
      }
      const navigate=async name=>{
        const menu=page.getByRole('button',{name:'Toggle workspace navigation'})
        if(await menu.isVisible())await menu.click()
        await page.getByRole('button',{name,exact:true}).click()
      }
      await navigate('Attendance & Event Operations')
      const admissions=page.locator('[data-dashboard-chart="attendance_first_repeat"]')
      await admissions.locator('.stacked-track').first().waitFor()
      assert.ok(await admissions.locator('.stacked-track i').first().evaluate(node=>
        getComputedStyle(node).backgroundColor!=='rgba(0, 0, 0, 0)'))
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      await screenshot(page,'attendance-'+preset.id+'-'+width)
      await navigate('Executive Overview')
    }
    await context.close()
  }
  pass('TH01/TH02/TH15/TH17','Six applied presets, 36 overview and attendance captures, stable metrics and layout, rendered chart contrast, focus and axe checks.')
  const context=await browser.newContext({viewport:{width:1440,height:900}})
  const page=await opened(context)
  await quick(page,'Ocean Glass','ocean')
  await page.getByRole('button',{name:'Customize dashboard'}).click()
  const appearance=page.getByRole('region',{name:'Appearance'})
  await appearance.locator('label:has([value="botanical"])').click()
  await expectTheme(page,'botanical')
  assert.equal((await prefs(page)).themeId,'ocean')
  await appearance.getByRole('button',{name:'Cancel preview'}).click()
  await expectTheme(page,'ocean')
  pass('TH03','Preview is local and Cancel restores applied theme.')
  await appearance.getByLabel('Density').selectOption('compact')
  await page.getByRole('button',{name:'Save layout',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('main').classList.contains('compact'))
  await appearance.locator('label:has([value="iris"])').click()
  await appearance.getByRole('button',{name:'Apply theme'}).click()
  await page.getByText('Iris Studio applied',{exact:true}).waitFor()
  await screenshot(page,'appearance-iris')
  const restoredResponse=await page.request.get(base)
  assert.match(await restoredResponse.text(),/data-theme="iris" data-theme-preference="iris"/)
  await page.reload()
  await appearance.waitFor()
  await expectTheme(page,'iris')
  assert.equal(await appearance.getByLabel('Density').inputValue(),'compact')
  pass('TH04','Apply and reload preserve theme and separate density. HTML contains the preset before script execution.')
  const beforeReset=await prefs(page)
  const beforeSnapshot=await snapshot(page)
  const beforePlan=await (await page.request.get(base+'/api/plan')).json()
  await appearance.getByRole('button',{name:'Reset appearance'}).click()
  await page.getByText('Campus Classic applied',{exact:true}).waitFor()
  const afterReset=await prefs(page)
  assert.deepEqual(afterReset,{...beforeReset,themeId:'classic',revision:beforeReset.revision+1})
  assert.deepEqual(await snapshot(page),beforeSnapshot)
  assert.deepEqual(await (await page.request.get(base+'/api/plan')).json(),beforePlan)
  pass('TH08','Reset affects theme only, preserving layout, dataset filters, campaign/task records and density.')
  await quick(page,'System','system')
  await page.emulateMedia({colorScheme:'dark'})
  await expectTheme(page,'graphite')
  await page.emulateMedia({colorScheme:'light'})
  await expectTheme(page,'classic')
  await quick(page,'Botanical','botanical')
  await page.emulateMedia({colorScheme:'dark'})
  await expectTheme(page,'botanical')
  pass('TH07','System follows OS changes and a named preset stays selected.')
  const old=await prefs(page)
  assert.equal((await page.request.post(base+'/api/preferences',{data:{themeId:'midnight',revision:old.revision}})).ok(),true)
  await trigger(page).click()
  await picker(page).getByRole('button',{name:'Use Ocean Glass'}).click()
  await picker(page).getByRole('alert').waitFor()
  await expectTheme(page,'midnight')
  assert.equal(await page.getByText('Ocean Glass applied',{exact:true}).count(),0)
  await picker(page).getByRole('button',{name:'Retry theme save'}).click()
  await picker(page).waitFor({state:'hidden'})
  assert.equal((await prefs(page)).themeId,'ocean')
  const saved=await prefs(page)
  const invalid=await page.request.post(base+'/api/preferences',{data:{themeId:'"><style>body{}',revision:saved.revision}})
  assert.equal(invalid.status(),400)
  assert.deepEqual(await prefs(page),saved)
  pass('TH09/TH10','Real stale revision restores authoritative state, retry succeeds, invalid IDs are rejected.')
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await picker(page).waitFor()
  await page.keyboard.press('Tab')
  assert.ok(await picker(page).evaluate(node=>node.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  await picker(page).waitFor({state:'hidden'})
  assert.equal(await trigger(page).evaluate(node=>node===document.activeElement),true)
  await appearance.getByRole('radio',{name:'Ocean Glass (active)',exact:true}).focus()
  await page.keyboard.press('ArrowRight')
  await expectTheme(page,'botanical')
  await page.keyboard.press('Escape')
  await expectTheme(page,'ocean')
  pass('TH16','Keyboard opening/navigation, active announcements, Escape and focus return.')
  await page.getByRole('button',{name:'Campaign Performance',exact:true}).click()
  const college=page.locator('.bar-btn').filter({hasText:'College Partnerships'})
  const fill=college.locator('.bar-fill')
  const slot=await fill.getAttribute('data-palette-slot')
  const color=await fill.evaluate(node=>getComputedStyle(node).backgroundColor)
  await quick(page,'Midnight Aurora','midnight')
  assert.notEqual(await fill.evaluate(node=>getComputedStyle(node).backgroundColor),color)
  assert.equal(await fill.getAttribute('data-palette-slot'),slot)
  await college.click()
  await college.and(page.locator('[aria-pressed="true"]')).waitFor()
  assert.equal(await fill.getAttribute('data-palette-slot'),slot)
  assert.equal(await page.locator('.chart-plot [data-palette-slot]').getAttribute('data-palette-slot'),slot)
  pass('TH11','Category slot stays consistent across theme and campaign filtering.')
  await page.getByRole('button',{name:'Reset',exact:true}).click()
  await page.waitForFunction(()=>!document.querySelector('[name="campaign"]').value)
  await page.getByRole('button',{name:'Executive Overview',exact:true}).click()
  const trend=page.locator('.chart-plot').first()
  assert.equal(await trend.locator('path[data-series-kind="actual"]').first().getAttribute('stroke-dasharray'),null)
  assert.equal(await trend.locator('path[data-series-kind="target"]').getAttribute('stroke-dasharray'),'2 5')
  await page.getByRole('img',{name:/Budget utilization.*91.33%/}).waitFor()
  await page.getByRole('button',{name:'Forecasting & Scenario Intelligence',exact:true}).click()
  await page.getByRole('button',{name:'Calculate projection'}).click()
  const forecast=page.locator('path[data-series-kind="forecast"]')
  await forecast.waitFor()
  assert.equal(await forecast.getAttribute('stroke-dasharray'),'9 5')
  await screenshot(page,'forecast-midnight')
  const upload=async(name,bytes,mapping)=>{
    const staged=await page.request.post(base+'/api/upload',{headers:{'x-file-name':encodeURIComponent(name)},data:bytes})
    assert.ok(staged.ok(),await staged.text())
    const {hash}=await staged.json()
    const committed=await page.request.post(base+'/api/upload/commit',{data:{hash,confirm:true,mapping}})
    assert.ok(committed.ok(),await committed.text())
    return committed.json()
  }
  await upload('palette-categories.csv',Buffer.from('date,campaign,registrations,visitors,spend\n'+
    Array.from({length:9},(_,i)=>'2026-01-01,Channel '+i+',50,'+(15+i)+','+(1000+100*i)).join('\n')),
    {table:'Table',grain:'daily_aggregate',timezone:'Asia/Kolkata',currency:'INR',fields:{date:'date',group:'campaign',registrations:'registrations',visitors:'visitors',spend:'spend'}})
  await page.reload()
  await page.getByRole('button',{name:'Campaign Performance',exact:true}).click()
  await page.locator('.chart-category-shape').waitFor()
  const scatter=page.locator('section.card').filter({has:page.getByRole('heading',{name:'Spend vs. attendance',exact:true})})
  assert.equal(await scatter.locator('.chart-plot [data-chart-point]').count(),9)
  await scatter.getByText('View chart data',{exact:true}).click()
  const categoryTable=scatter.getByRole('region',{name:'Chart data'}).filter({hasText:'Channel 8'})
  await categoryTable.waitFor()
  pass('TH12','Solid, dotted and dashed series, budget labels, and labelled ninth category with distinct symbol.')
  await page.getByLabel('Active dataset').selectOption('plan')
  await page.waitForFunction(()=>document.querySelector('#topbar .top-context .pill')?.textContent==='Simulation')
  await page.getByRole('button',{name:'Execution & Team Performance',exact:true}).click()
  await page.getByRole('button',{name:'New task'}).click()
  await page.getByLabel('Task title').fill('Theme regression task')
  await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click()
  const taskCard=page.locator('.kanban article').filter({hasText:'Theme regression task'})
  await taskCard.waitFor()
  assert.equal(await taskCard.evaluate(node=>getComputedStyle(node).backgroundColor),
    await taskCard.evaluate(node=>getComputedStyle(node.closest('.card')).backgroundColor))
  await axe(page,'Dark execution board')
  const proposalResponse=await page.request.post(base+'/api/proposal',{data:{transfer:{from:'B5',to:'B3',amount:15000}}})
  assert.ok(proposalResponse.ok(),await proposalResponse.text())
  const proposal=await proposalResponse.json()
  const planBefore=await (await page.request.get(base+'/api/plan')).json()
  const planData=await snapshot(page)
  await page.route('**/api/chat?*',route=>route.fulfill({json:{threads:[],messages:[{
    id:'theme-render-fixture',role:'assistant',text:'Fixture with persisted proposal and validated chart shape.',
    mode:'execute',datasetId:'plan',revision:planData.revision,scope:planData.scope,proposal,
    charts:[{label:'Allocation snapshot',y:'budget',kind:'bar',rows:[{name:'Targeted digital',value:65000},{name:'College clubs + ambassadors',value:110000}]}]
  }]}}))
  const chartMarkup=async()=>{
    await page.getByRole('button',{name:'AI Chatbot',exact:true}).click()
    const chat=page.getByRole('dialog',{name:'AI Chatbot'})
    await chat.getByRole('button',{name:'Confirm changes'}).waitFor()
    await chat.getByRole('region',{name:'Proposed allocation changes'}).waitFor()
    await chat.locator('.proposal .pill.warn').getByText('Pending',{exact:true}).waitFor()
    const art=chat.locator('.bar-fill').first()
    const sample=await art.evaluate(node=>({slot:node.dataset.paletteSlot,fill:getComputedStyle(node).backgroundColor}))
    await chat.getByText('65,000',{exact:true}).filter({visible:true}).waitFor()
    await chat.getByText('View chart data',{exact:true}).click()
    await chat.getByRole('region',{name:'Chart data'}).getByRole('cell',{name:'65,000',exact:true}).waitFor()
    await axe(page,'AI Chatbot with chart and proposal')
    await screenshot(page,'copilot-'+await theme(page))
    await chat.getByRole('button',{name:'Close',exact:true}).click()
    return sample
  }
  const dark=await chartMarkup()
  await quick(page,'Iris Studio','iris')
  const light=await chartMarkup()
  assert.equal(dark.slot,light.slot)
  assert.notEqual(dark.fill,light.fill)
  assert.deepEqual(await (await page.request.get(base+'/api/plan')).json(),planBefore)
  pass('TH13','Rendered AI Chatbot fixture in both modes with a real pending proposal. Palette changes preserve values and approvals.')
  await quick(page,'Graphite Pro','graphite')
  await page.getByLabel('Active dataset').selectOption('historical')
  await page.waitForFunction(()=>document.querySelector('#topbar .top-context .pill')?.textContent==='Historical Data Analysis')
  await page.getByRole('button',{name:'Executive Overview',exact:true}).click()
  const newTrend=page.locator('.chart-plot').first()
  await newTrend.getByRole('button',{name:'20 Apr 2025, Verified visitors 2,050'}).hover()
  await newTrend.locator('.chart-tooltip').waitFor()
  await screenshot(page,'dark-tooltip')
  await page.locator('.kpis').getByRole('button',{name:/Verified visitors/}).click()
  await page.getByRole('dialog').waitFor()
  assert.equal(await page.getByRole('dialog').evaluate(node=>getComputedStyle(node).backgroundColor),
    await page.locator('.kpi').first().evaluate(node=>getComputedStyle(node).backgroundColor))
  await axe(page,'Dark evidence dialog')
  await screenshot(page,'dark-modal')
  await page.getByRole('dialog').getByRole('button',{name:'Close'}).click()
  let failure
  let resume
  const pause=new Promise(resolve=>resume=resolve)
  await page.route('**/api/snapshot?*',async route=>{
    if(failure)return route.continue()
    failure=true
    await pause
    await route.fulfill({status:503,json:{error:'Test service unavailable'}})
  })
  await page.reload({waitUntil:'domcontentloaded'})
  await page.getByText('Loading workspace analytics…',{exact:true}).waitFor()
  await expectTheme(page,'graphite')
  await screenshot(page,'dark-loading')
  resume()
  await page.getByText('Test service unavailable',{exact:true}).waitFor()
  await screenshot(page,'dark-error')
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await page.getByRole('heading',{name:'Executive Overview'}).waitFor()
  await page.getByRole('button',{name:'Customize dashboard'}).click()
  assert.equal(await appearance.getByRole('button',{name:'Apply theme'}).isDisabled(),true)
  await screenshot(page,'dark-appearance')
  await page.setViewportSize({width:1450,height:686})
  const darkProfile=page.locator('.sidebar-profile > summary')
  assert.equal(await darkProfile.getAttribute('aria-current'),'page')
  assert.equal(await darkProfile.getAttribute('aria-label'),'Sanchay Baranwal')
  assert.ok(await darkProfile.evaluate(node=>Math.abs(innerHeight-node.getBoundingClientRect().bottom-12)<1))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===document.documentElement.clientWidth))
  await screenshot(page,'graphite-sidebar-settings')
  await darkProfile.click()
  await axe(page,'Graphite sidebar profile menu')
  await screenshot(page,'graphite-sidebar-profile')
  await darkProfile.press('Escape')
  await page.setViewportSize({width:1440,height:900})
  pass('TH14','Graphite dropdown, modal, tooltip, loading, real rendered error/retry and disabled controls.')
  await page.emulateMedia({media:'print'})
  assert.equal(await page.locator('html').evaluate(node=>getComputedStyle(node).colorScheme),'light')
  await page.emulateMedia({media:'screen'})
  const login=async(id,name)=>{
    const result=await page.request.post(base+'/api/login',{data:{id,password}})
    assert.ok(result.ok())
    await page.goto(base)
    await page.getByRole('heading',{name:'Executive Overview'}).waitFor()
    assert.equal(await page.locator('.sidebar-profile .profile-name').textContent(),name)
  }
  await login('theme-alex','Alex & Co.')
  await quick(page,'Iris Studio','iris')
  const alexSnapshot=await snapshot(page)
  await page.getByRole('button',{name:'Customize dashboard'}).click()
  await page.getByRole('button',{name:'Sign out'}).click()
  await page.getByRole('heading',{name:'Signed out'}).waitFor()
  await expectTheme(page,'classic')
  await login('theme-river','River Patel')
  await expectTheme(page,'classic')
  await quick(page,'Ocean Glass','ocean')
  assert.deepEqual((await snapshot(page)).values,alexSnapshot.values)
  await login('theme-harper','Growth Lead')
  await expectTheme(page,'classic')
  await quick(page,'Midnight Aurora','midnight')
  await login('theme-alex','Alex & Co.')
  await expectTheme(page,'iris')
  await login('theme-river','River Patel')
  await expectTheme(page,'ocean')
  await login('theme-harper','Growth Lead')
  await expectTheme(page,'midnight')
  pass('TH04/TH05/TH06','Sign-out clears the preview, and re-login restores private preferences within and across workspaces.')
  const fixture='different_datasets/datasets/27_large_campaign_daily.csv'
  if(existsSync(fixture)){
    await upload('supplemental-27.csv',readFileSync(fixture),{table:'Table',grain:'daily_aggregate',timezone:'Asia/Kolkata',currency:'INR',key:'record_id',fields:{date:'date',group:'campaign',registrations:'registrations',visitors:'reported_attendees',spend:'spend_inr'}})
    await page.reload()
    const supplemental=await snapshot(page)
    assert.equal(supplemental.values.reported_registrations,97500)
    assert.equal(supplemental.values.reported_visitors,47500)
    assert.equal(supplemental.values.net_spend_inr,5313750)
    await quick(page,'Botanical','botanical')
    assert.deepEqual(await snapshot(page),supplemental)
    pass('TH18','Full 5,000-row supplemental upload preserves exact totals, evidence and scope across themes. Run original suites separately.')
  }else console.log('TH18 supplemental pack missing; run original regression suites.')
  const montage=await browser.newPage({viewport:{width:1320,height:700}})
  const cards=contact.map(([label,file])=>'<figure><figcaption>'+label+'</figcaption><img src="data:image/png;base64,'+readFileSync(out+'/'+file+'.png').toString('base64')+'"></figure>').join('')
  await montage.setContent('<html><style>body{background:#e9eef4;font:13px system-ui;margin:14px;display:grid;grid-template-columns:repeat(6,1fr);gap:8px}figure{margin:0;background:white;border-radius:6px;padding:5px;display:grid;justify-items:center;align-content:start}img{width:100%;height:154px;object-fit:contain;object-position:top}figure:nth-child(n+13) img{height:270px}figcaption{padding:4px}</style>'+cards)
  await montage.screenshot({path:out+'/contact-sheet.png',fullPage:true,animations:'disabled'})
}finally{
  await browser?.close()
  server.kill()
}
