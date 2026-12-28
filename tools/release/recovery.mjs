// Fault injection for a WebGPU device that is lost after init. Test the real
// WebGL fallback and lose that context separately to guard against refresh loops.
import {launch} from '../browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {PORT=4180,OUT='work/release/recovery'}=process.env
const url='http://127.0.0.1:'+PORT+'/?showcase=1#top'
const browser=await launch('gpu')
try{
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[],visits=[]
  await page.routeWebSocket('**/*',()=>{})
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())visits.push(frame.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(['warning','error'].includes(m.type()))console.log(m.type(),m.text().slice(0,190))
    if(m.type()==='error'&&!/Device Lost|Context Lost|context lost/i.test(m.text()))errors.push(m.text().slice(0,225))
  })
  await page.addInitScript(()=>{
    window.radioStarts=0
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
      if(this instanceof HTMLAudioElement)window.radioStarts++
      return play.call(this)
    }
    // Headless Chromium on a machine with two GPUs can return null once
    // while the process starts. This retry is only for the injected test.
    const adapter=navigator.gpu.requestAdapter.bind(navigator.gpu)
    navigator.gpu.requestAdapter=async args=>(await adapter(args))||adapter(args)
    const request=GPUAdapter.prototype.requestDevice
    GPUAdapter.prototype.requestDevice=async function(...args){
      const dev=await request.apply(this,args)
      const injection=new Promise(resolve=>{
        window.loseForTest=()=>resolve({reason:'unknown',message:'simulated allocation failure'})
      })
      Object.defineProperty(dev,'lost',{value:Promise.race([dev.lost,injection])})
      return dev
    }
  })
  const wait=mode=>page.waitForSelector('#hud[data-mode="'+mode+'"]',{timeout:70000})
  const click=cmd=>page.locator('button[data-cmd="'+cmd+'"]:visible').first().click()
  const lose=()=>page.evaluate(()=>{setTimeout(()=>window.loseForTest(),50)})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await wait('home')
  console.log('Adapter check',page.url(),await page.textContent('#tech'))
  assert.match(await page.textContent('#tech'),/^WebGPU/)
  await click('enter')
  await wait('dive')
  await lose()
  await page.waitForURL('**/*webgl=1#top',{timeout:30000})
  await wait('home')
  const recovered=new URL(page.url())
  assert.equal(recovered.searchParams.get('showcase'),'1')
  assert.equal(recovered.searchParams.get('webgl'),'1')
  assert.match(await page.textContent('#tech'),/^WebGL 2/)
  await click('skip')
  await wait('walk')
  await page.waitForTimeout(900)
  await page.screenshot({path:OUT+'/recovered.png'})
  await page.evaluate(()=>document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await page.waitForSelector('#boot.interrupted #retry:visible')
  assert.equal(await page.textContent('#retry'),'Retry city')
  assert.ok(await page.isVisible('#watch'))
  // A tab returning to the foreground should not restart city radio
  // underneath the recovery screen or send keys into a stopped game.
  const starts=await page.evaluate(()=>window.radioStarts)
  assert.ok(starts>0)
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.keyboard.press('k')
  assert.equal(await page.evaluate(()=>window.radioStarts),starts)
  assert.equal(await page.getAttribute('#hud','data-mode'),'loading')
  await page.screenshot({path:OUT+'/retry.png'})
  assert.equal(visits.length,2)
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await wait('home')
  await click('skip')
  await wait('walk')
  await lose()
  await page.waitForSelector('#boot.interrupted #retry:visible')
  assert.equal(await page.textContent('#retry'),'Restart in WebGL 2')
  assert.equal(visits.length,3)
  assert.deepEqual(errors,[])
  console.log('PASS WebGPU recovery, WebGL flight to platform, manual restart in active play, no reload loop')
}finally{await browser.close()}
