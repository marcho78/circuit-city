// Simulate a transient or permanent GPU failure on the real game canvas.
// Run against npm run preview, or set SITE to the deployed origin.
import assert from 'node:assert/strict'
import {launch} from '../browser.mjs'

const base=process.env.SITE||'http://127.0.0.1:4180/'
const browser=await launch('gl')
try{
  for(const failures of [2,1]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    let loads=0
    page.on('pageerror',e=>errors.push(e.message))
    page.on('framenavigated',frame=>{if(frame===page.mainFrame())loads++})
    await page.addInitScript(failures=>{
      const get=HTMLCanvasElement.prototype.getContext
      window.cityAttempts=[]
      HTMLCanvasElement.prototype.getContext=function(type){
        if(this.id==='view'&&type==='webgl2'){
          window.cityAttempts.push(performance.now())
          if(window.cityAttempts.length<=failures)return null
        }
        return get.apply(this,arguments)
      }
    },failures)
    await page.goto(new URL('?webgl',base).href,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#hud[data-mode=home] .cc-title,#boot.interrupted',{timeout:65000})
    if(failures===2){
      for(const selector of ['#retry','#watch','#boot .boot-home','#boot nav a[href="./trailer.html"]','#boot nav a[href="./tour.html"]']){
        assert.ok(await page.isVisible(selector),'Expected a visible recovery link '+selector)
      }
      await page.waitForTimeout(800)
    }else{
      assert.match(await page.innerText('#tech'),/WebGL 2/)
      await page.locator('.cc-homefoot [data-cmd=skip]').click()
      await page.waitForSelector('#hud[data-mode=walk]')
    }
    assert.equal(loads,1)
    const attempts=await page.evaluate(()=>window.cityAttempts)
    assert.equal(attempts.length,2)
    assert.ok(attempts[1]-attempts[0]>=400,'wait for the GPU before retrying')
    assert.deepEqual(errors,[])
    console.log(failures===1?'Recovered on the second attempt and entered the city':'Stopped after two attempts with all five recovery links visible')
    await page.close()
  }
}finally{await browser.close()}
