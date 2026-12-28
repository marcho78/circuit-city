// Exercise the public build in real time, using the visible controls only.
import {launch} from '../browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {PORT=4180,OUT='work/release/journey',GPU='gl',FULL}=process.env
const home='http://127.0.0.1:'+PORT+'/'
const browser=await launch(GPU)
try{
  await mkdir(OUT,{recursive:true})
  for(const mobile of [false,true]){
    const label=mobile?'touch':'desktop'
    const page=await browser.newPage(mobile?{isMobile:true,viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1440,height:900}})
    const errors=[],requests=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
    page.on('response',r=>{
      if(r.status()>=400)errors.push([r.url(),r.status()])
      requests.push(r.url())
    })
    const press=async name=>{
      const b=page.locator('button[data-cmd="'+name+'"]:visible').first()
      if(mobile)await b.tap()
      else await b.click()
    }
    const wait=sel=>page.locator(sel).waitFor({state:'visible',timeout:45000})
    const snapshot=async name=>{
      await page.waitForTimeout(375)
      await page.screenshot({path:OUT+'/'+label+'-'+name+'.png'})
    }
    const start=Date.now()
    await page.goto(home,{waitUntil:'domcontentloaded'})
    await wait('#hud[data-mode="home"]')
    console.log(label,'ready after',Date.now()-start,'ms')
    assert.equal(await page.evaluate(()=>Boolean(window.circuit)),false)
    for(const model of ['tower','tram','station','cab']){
      assert.ok(requests.includes(home+'models/'+model+'.glb'),model)
    }
    await press('cab')
    await wait('#hud[data-mode="phone"]')
    assert.equal(await page.inputValue('.cb-spec select'),'2')
    assert.equal(await page.inputValue('.cb-from select'),'1')
    assert.equal(await page.inputValue('.cb-to select'),'4')
    await snapshot('booking')
    await press('call')
    await wait('.cc-trip[data-phase="ready"]')
    assert.match(await page.innerText('.cb-line small'),/2 passengers/i)
    await snapshot('pickup')
    await press('seat')
    await page.waitForTimeout(1200)
    await snapshot('interior')
    await press('use')
    await wait('.cc-trip[data-phase="ride"]')
    const departed=Date.now()
    await page.waitForTimeout(2940)
    await press('seat')
    await page.waitForTimeout(910)
    assert.match(await page.innerText('.cc-trip [data-cmd="seat"]'),/Follow cab/i)
    await snapshot('passengers')
    if(FULL==='1'){
      // Cover the exterior tracking shots and return to the passenger seat.
      for(const [name,label] of [['follow','Front view'],['front','Passenger seat'],['window','Both seats']]){
        await press('seat')
        await page.waitForTimeout(6800)
        assert.equal(await page.textContent('.cc-trip [data-cmd="seat"] span'),label)
        await snapshot(name)
      }
    }else await press('endCab')
    await wait('.cc-trip[data-phase="arrived"]')
    if(FULL==='1'){
      const duration=Date.now()-departed
      assert.ok(duration>39000,'Ride ended early')
      console.log(label,'full journey',duration,'ms')
      await snapshot('alight')
    }
    assert.match(await page.innerText('.cb-line b'),/Vision Plaza/i)
    await press('use')
    await wait('#hud[data-mode="walk"]')
    await snapshot('arrival')
    assert.ok(!requests.some(url=>url.includes('film/circuit-city.')))
    // GLTFLoader uses local blob URLs for textures embedded in the models.
    assert.deepEqual(requests.filter(url=>new URL(url).origin!==new URL(home).origin),[])
    assert.deepEqual(errors,[])
    console.log(label,'passed with',requests.length,'local responses and no film request')
    await page.close()
  }
}finally{await browser.close()}
