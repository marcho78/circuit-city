import {launch} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
const browser=await launch()
const out=process.env.OUT||'work/qa/ui'
await mkdir(out,{recursive:true})
const compact=process.env.COMPACT==='1'
try{
  for(const mobile of [false,true]) {
    const page=await browser.newPage(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1440,height:900}})
    const log=(...x)=>console.log(mobile?'Phone':'Desktop',...x)
    page.on('pageerror',e=>log('ERROR',e.stack.slice(0,1400)))
    page.on('console',m=>{if(m.type()==='error')log('ERROR',m.text().slice(0,900))})
    const start=Date.now()
    await page.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/?'+(process.env.OPTS||''))
    await page.waitForSelector('#hud[data-mode=home]',{timeout:20000})
    log('ready ms',Date.now()-start)
    const snap=async name=>{
      await page.waitForTimeout(310)
      await page.screenshot({path:out+'/'+(mobile?'m-':'')+name+'.png'})
    }
    const click=async s=>page.locator(s+':visible').first().click({timeout:4500})
    const doCmd=cmd=>click('button[data-cmd="'+cmd+'"]')
    await snap('home');await doCmd('skip');await snap('walk')
    await doCmd('map');await snap('map')
    if(!compact){
      await doCmd('go2');await snap('mac')
      await doCmd('settings');await snap('settings')
      await doCmd('back')
      await doCmd('flight');await snap('flight')
      await doCmd('map');await doCmd('go0')
      await doCmd('theme');await snap('theme')
      await click('[data-ccs-capture]');await snap('audit')
      const summary=await page.evaluate(()=>window.circuit?.world.preview)
      log('theme',summary?.palette?.name,summary?.stage)
      await page.keyboard.press('Escape')
      await snap('closed')
    }
    await page.close()
  }
}finally{await browser.close()}
