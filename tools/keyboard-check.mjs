// Run with dev on 5180 or PORT=4180 for the built site. Real keyboard events,
// no QA hooks, network calls outside localhost, theme installations or exports.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readFile,mkdir} from 'node:fs/promises'
import {launch} from './browser.mjs'

const url='http://127.0.0.1:'+(process.env.PORT||5180)+'/'
const desktop={width:1440,height:850},portrait={width:390,height:844}
const fixture='work/film/playback/control-av1.webm'
const film=process.env.PORT||existsSync('public/film/circuit-city.webm')?null:existsSync(fixture)?await readFile(fixture):null
process.env.DISCRETE??='0'
const browser=await launch('gl')
const page=await browser.newPage({viewport:desktop,locale:'en-US'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.routeWebSocket('**/*',()=>{})
await page.route('**/*',route=>{
  const req=route.request()
  if(!req.url().startsWith(url)||req.method()!=='GET')return route.abort('blockedbyclient')
  if(film&&req.url()===url+'film/circuit-city.webm'){
    const start=Number(req.headers().range?.match(/^bytes=(\d+)/)?.[1]||0)
    return route.fulfill({status:206,body:film.subarray(start),headers:{
      'Content-Type':'video/webm','Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${film.length-1}/${film.length}`}})
  }
  return route.continue()
})

const key=async(...keys)=>{for(const k of keys)await page.keyboard.press(k)}
const wait=(fn,arg,timeout=5000)=>page.waitForFunction(fn,arg,{timeout})
async function focused(selector,timeout){
  try{
    await wait(s=>{
      const a=document.activeElement
      if(!a.matches(s))return false
      const r=a.getBoundingClientRect()
      if(a.matches('#view,[role=status],[tabindex="-1"].ccs-card'))return r.height>0&&r.top<innerHeight&&r.bottom>0
      return r.width&&r.height&&a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    },selector,timeout)
  }catch{
    const actual=await page.evaluate(()=>document.activeElement.outerHTML.split('>')[0])
    assert.fail('Expected visible keyboard focus on '+selector+', got '+actual)
  }
}
async function tabTo(selector){
  for(let i=0;i<34;i++){
    if(await page.evaluate(s=>document.activeElement.matches(s),selector))return focused(selector)
    await key('Tab')
  }
  assert.fail('Cannot tab to '+selector)
}
const mode=name=>page.waitForSelector('#hud[data-mode='+name+']',{timeout:6000})
const homeCab='.cc-bar [data-cmd=cab]',homeBoard='.cc-bar [data-cmd=board]',homeMap='.cc-homefoot [data-cmd=map]'
const call='.cc-phone [data-cmd=call]',layer='.bi-overlay',first='.cc-map [data-cmd=go0]',visit='.cc-guide [data-cmd=visit]'

try{
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#hud[data-mode=home]',{timeout:75000})
  await tabTo(homeCab)
  await key('Enter');await focused(call)
  await key('Tab');await focused('.cc-phone header [data-cmd=back]')
  await key('Shift+Tab');await focused(call)
  await key('Tab','Tab','k');await focused('.cc-phone [aria-label=Pickup]')
  await key('Escape');await focused(homeCab)
  console.log('PASS Phone wrap, native select typeahead and return')

  await tabTo(homeBoard)
  await key('Enter');await focused(layer)
  assert.notEqual(await page.locator(layer).evaluate(e=>getComputedStyle(e).outlineStyle),'none')
  const component='.bi-search select',part=await page.inputValue(component)
  await key('ArrowRight','l','=')
  assert.notEqual(await page.inputValue(component),part)
  assert.equal(await page.getAttribute('[data-inspect=city]','aria-pressed'),'true')
  await wait(()=>parseFloat(document.querySelector('.bi-controls output').textContent)>1)
  await key('0')
  await wait(()=>parseFloat(document.querySelector('.bi-controls output').textContent)===1)
  await tabTo(component)
  await key('i');await focused(component)
  await tabTo('.bi-fly')
  await key('Tab');await focused('[data-inspect=prevBoard]')
  await key('Shift+Tab');await focused('.bi-fly')
  await key('Escape');await focused(homeBoard)
  console.log('PASS Board ring, arrows, layer, zoom, typeahead, wrapping and return')

  const watch='[data-cmd=movie]'
  await tabTo(watch)
  await key('Enter')
  if(film||process.env.PORT||existsSync('public/film/circuit-city.webm')){
    await focused('.cc-movie[open] video')
    await wait(()=>document.querySelector('video').currentTime>.1,null,15000)
    await key('Space')
    await wait(()=>document.querySelector('video').paused)
    await key('Escape')
  }else await wait(()=>document.querySelector('#notice').classList.contains('show'))
  await focused(watch)
  console.log('PASS Film returns to Watch',film?'(local AV1 fixture)':await page.getAttribute('video','src')?'(real film)':'(unavailable)')

  await tabTo(homeMap)
  await key('Enter');await focused(first)
  await key('g');await focused(visit)
  await key('Tab','Tab','Enter','ArrowDown')
  const selected='.cc-guide [data-cmd=site1][aria-pressed=true]'
  await focused(selected);await key('Enter');await focused(selected)
  await key('Escape');await focused(first)
  const board='.cc-map [data-cmd=board]'
  await tabTo(board)
  await key('Enter');await focused(layer)
  await key('Escape');await focused(board)
  await key('Escape');await focused(homeMap)
  await key('Enter','1');await mode('walk');await focused('#view')
  console.log('PASS Guide arrow selection, Enter, nested map openers and district shortcut')

  await key('Escape','Shift+Tab');await focused('#sensitivity')
  const previous=Number(await page.inputValue('#sensitivity'))
  await key('ArrowRight','Tab');await focused('.cc-settings [data-cmd=back]')
  assert.ok(Number(await page.inputValue('#sensitivity'))>previous)
  await key('Escape');await focused('#view')
  await key('Escape','Tab','Enter');await focused('.cc-title [data-cmd=enter]')
  await key('Enter');await focused('.cc-dive [data-cmd=skip]')
  await key('Space');await mode('walk');await focused('#view')
  console.log('PASS Settings wrap, slider, Escape, title screen and skip descent')

  const status=page.waitForResponse(url+'api/studio/status.json',{timeout:4000}).catch(()=>null)
  await key('t');await status
  await focused('[data-ccs-capture]')
  await key('Tab','Tab');await focused('[data-ccs-close]')
  await key('Shift+Tab');await focused('[data-ccs-ai-optin]')
  await key('Shift+Tab');await focused('[data-ccs-capture]')
  await key('Shift+Tab','Enter');await focused('[data-ccs-preset].ccs-active')
  await key('Tab');await focused('[data-ccs-capture]')
  assert.equal(await page.isChecked('[data-ccs-ai-optin]'),false)
  await key('Enter')
  await focused('[data-ccs-review-card]',15000)
  await key('Tab');await focused('[data-ccs-review-card] button')
  await key('Escape');await focused('#view')
  await page.setViewportSize(portrait)
  await key('t');await focused('[data-ccs-capture]')
  console.log('PASS Theme capture, redraw, review and visible portrait re-entry')

  await tabTo('#ccs-tab-theme')
  await key('ArrowRight');await focused('#ccs-tab-clinic[aria-selected=true]')
  await key('Tab','Tab','Enter');await focused('[data-ccs-incident].ccs-active')
  await tabTo('#ccs-tab-backtrace')
  await key('ArrowRight');await focused('#ccs-tab-journal[aria-selected=true]')
  await key('End');await focused('#ccs-tab-telemetry[aria-selected=true]')
  await key('Home');await focused('#ccs-tab-backtrace[aria-selected=true]')
  await key('Tab','Tab','Enter');await focused('[data-ccs-frame].ccs-active')
  await key('Escape','p');await focused('[data-ccs-ws-title]')
  await key('Control+a','i','k')
  assert.equal(await page.inputValue('[data-ccs-ws-title]'),'ik')
  await key('Tab','Tab','Tab','Enter');await focused('[data-ccs-ws-layout].ccs-active')
  await key('Escape');await focused('#view')
  console.log('PASS Clinic tabs, Home/End, Workshop input and layout redraw')

  await page.setViewportSize(desktop)
  await key('k');await focused(call)
  await key('Shift+Tab','ArrowUp','Shift+Tab','Enter','Shift+Tab','ArrowDown')
  assert.equal(await page.inputValue('.cb-spec select'),'1')
  await tabTo(call)
  await key('Enter');await focused('.cc-trip[data-phase=approach] [role=status]')
  await focused('.cc-trip[data-phase=ready] [data-cmd=use]',30000)
  await key('Enter');await focused('.cc-trip[data-phase=ride] [data-cmd=seat]')
  await key('h');await page.waitForSelector('.cc-trip.is-hidden')
  await key('h');await focused('.cc-trip [data-cmd=seat]')
  await key('b','Tab');await focused('.cc-trip [data-cmd=endCab]')
  await key('Enter');await focused('.cc-trip[data-phase=arrived] [data-cmd=use]',15000)
  await key('Enter');await focused('#view')
  console.log('PASS Cab booking, approach, board, camera, skip and step out')

  await page.setViewportSize(portrait)
  await key('m');await focused(first)
  await key('g');await focused(visit)
  await key('Tab');await focused('.cc-guide [data-cmd=back]')
  await key('Shift+Tab');await focused(visit)
  await key('Escape');await focused(first)
  await key('i');await focused(layer)
  await tabTo('.bi-fly')
  await key('Enter');await mode('walk');await focused('#view')
  await page.waitForSelector('#hud.flight')
  assert.deepEqual(errors,[])
  console.log('PASS Portrait map, guide, Board flight and no unhandled page errors')
}catch(err){
  await mkdir('work/access',{recursive:true})
  await page.screenshot({path:'work/access/failure.png'})
  throw err
}finally{
  await browser.close()
}
