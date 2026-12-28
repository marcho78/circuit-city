import {launch} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await launch(),out=process.env.OUT||'work/qa/guide'
await mkdir(out,{recursive:true})
try{
  for(const mobile of [false,true]){
    const p=await browser.newPage(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}})
    await p.routeWebSocket('**/*',()=>{})
    p.setDefaultTimeout(10500)
    const errors=[]
    p.on('pageerror',e=>errors.push(String(e)))
    p.on('console',m=>{if(m.type()==='error')console.log('ERROR',m.text().slice(0,600))})
    await p.goto('http://127.0.0.1:5180/')
    const click=cmd=>p.locator('button[data-cmd="'+cmd+'"]:visible').last().click()
    const shot=async name=>{
      await p.waitForTimeout(156)
      await p.screenshot({path:out+'/'+(mobile?'mobile-':'')+name+'.png'})
    }
    await click('skip')
    await shot('arrive')
    const order=['theme','clinic','workshop','petals','sound','light','compute','lift','halo','vision','orbit']
    for(let i=0;i<order.length;i++) {
      await click('guide')
      if(mobile){
        const now=await p.evaluate(()=>window.circuit.game.guide.place.cmd)
        const j=order.indexOf(now)
        for(let k=0;k<(order.length+i-j)%order.length;k++)await click('nextSite')
      }else await click('site'+i)
      await shot(i+'-preview')
      await click('visit')
      await shot(i+'-walk')
      const data=await p.evaluate(async()=>{
        const {pilot,guide}=window.circuit.game
        const {validPoint}=await import('/src/play/pilot.js')
        return {cmd:guide.place.cmd,ok:validPoint(pilot.areas,pilot.x,pilot.z,pilot.floor),label:document.querySelector('.cc-use span').textContent}
      })
      console.log(mobile?'tap':'click',i,JSON.stringify(data))
      assert.equal(data.cmd,order[i])
      assert.ok(data.ok)
      await click('use')
      if(i<3){
        await p.waitForSelector('#hud[data-mode=studio]')
        await p.keyboard.press('Escape')
      }else if(data.cmd==='lift'){
        await p.waitForFunction(()=>window.circuit.game.pilot.upstairs&&window.circuit.game.mode==='walk')
        await shot('gallery')
        await click('use')
        await p.waitForFunction(()=>!window.circuit.game.pilot.upstairs&&window.circuit.game.mode==='walk')
      }else{
        await p.waitForSelector('.cc-use.engaged')
        await p.evaluate(()=>window.circuit.game.frame(2.65))
        await shot(i+'-run')
      }
    }
    await click('map');await shot('map');await click('guide');await click('back')
    await p.waitForSelector('#hud[data-mode=map]')
    await p.close()
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
