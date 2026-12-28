// Preview server, real files and default decode: GPU=gl node tools/film/playback-check.mjs
// Full playthrough: CASES=codec EXPECT=webm node tools/film/playback-check.mjs
// Full MP4 on this AMD device: NO_AV1=1 HW_DECODE=0 CASES=codec EXPECT=mp4 node tools/film/playback-check.mjs
// Failed source and range: PORT=5180 NO_AV1=1 HW_DECODE=0 REVIEW=work/film/review.mp4 node tools/film/playback-check.mjs
import {mkdir,open,writeFile} from 'node:fs/promises'
import {devices} from 'playwright'
import {launch,hardware} from '../browser.mjs'

const {PORT='4180',REVIEW,HW_DECODE,NO_AV1,CASES,EXPECT,OUT='work/film/playback'}=process.env
const origin='http://127.0.0.1:'+PORT+'/'
const file=REVIEW && await open(REVIEW)
const bytes=file && (await file.stat()).size
const report={origin,source:REVIEW||'served',decode:HW_DECODE==='0'?'software':'default',checks:[],issues:[],cases:{}}
await mkdir(OUT,{recursive:true})
// This headless AMD setup can lose the WebGL context to hardware H.264
// decoding. HW_DECODE=0 requests software video without disabling GL rendering.
if(HW_DECODE==='0') hardware.gl.push('--disable-accelerated-video-decode')
const browser=await launch('gl')

async function fixture(route,missing) {
  if(missing) return route.fulfill({status:404,body:'Missing film',headers:{'Cache-Control':'no-store'}})
  const range=route.request().headers().range
  const [,a,b]=range?.match(/^bytes=(\d*)-(\d*)$/)||[]
  const start=!range?0:a?Number(a):Math.max(0,bytes-Number(b))
  const end=!range?bytes-1:Math.min(a&&b?Number(b):bytes-1,bytes-1,start+4*1024**2-1)
  if(!(start>=0 && start<=end)) return route.fulfill({status:416,headers:{'Content-Range':'bytes */'+bytes}})
  const body=Buffer.alloc(end-start+1)
  const {bytesRead}=await file.read(body,0,body.length,start)
  if(bytesRead!==body.length) throw Error('Short review clip read')
  const headers={'Content-Type':REVIEW.endsWith('.webm')?'video/webm':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(body.length),'Cache-Control':'no-store'}
  if(range) headers['Content-Range']='bytes '+start+'-'+end+'/'+bytes
  await route.fulfill({status:range?206:200,headers,body})
}

async function run(id) {
  const touch=id==='portrait'||id==='android', missing=id==='missing', late=id==='late'
  const noAV1=id==='unsupported'||NO_AV1==='1'
  const viewport=touch?{width:390,height:844}:{width:1160,height:680}
  const userAgent=id==='android'?devices['Pixel 7'].userAgent:undefined
  const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,userAgent,locale:'en-US'})
  if(noAV1)await p.addInitScript(()=>{
    const native=HTMLMediaElement.prototype.canPlayType
    HTMLMediaElement.prototype.canPlayType=function(type) {
      return /av01|av1/i.test(type)?'':native.call(this,type)
    }
  })
  const c=await p.context().newCDPSession(p)
  const data=report.cases[id]={responses:[],errors:[],media:[],events:[],decoders:[]}
  const check=(name,ok,detail)=>{
    const key=id+' / '+name
    console.log(ok?'PASS':'FAIL',key,detail??'')
    if(ok)report.checks.push(key)
    else report.issues.push({key,detail})
  }
  const photo=name=>p.screenshot({path:OUT+'/'+id+'-'+name+'.png'})
  const video=p.locator('.cc-movie video'), watch=p.getByRole('button',{name:'Watch film',exact:true})
  const close=p.getByRole('button',{name:'Close film',exact:true})
  const click=loc=>touch?loc.tap():loc.click()
  const key=k=>p.keyboard.press(k)
  const active=()=>p.evaluate(()=>document.activeElement.getAttribute('data-cmd')||document.activeElement.tagName)
  const state=()=>video.evaluate(v=>({
    time:v.currentTime,duration:v.duration,error:v.error?.message,paused:v.paused,
    muted:v.muted,volume:v.volume,captions:v.textTracks[0]?.mode,
    cue:v.textTracks[0]?.activeCues?.[0]?.text,fullscreen:document.fullscreenElement?.tagName||null,
    mode:document.querySelector('#hud').dataset.mode,focus:document.activeElement.tagName,
    notice:document.querySelector('#notice.show')?.textContent,
  }))
  const mode=name=>p.locator('#hud[data-mode='+name+']').waitFor({state:'attached',timeout:5000})
  const playing=async()=>{
    await p.waitForFunction(()=>{const v=document.querySelector('video');return v.error||document.querySelector('#notice.show')||(!v.paused&&v.currentTime>.3)},null,{timeout:10000})
    const s=await state()
    if(s.error||s.notice)throw Error(s.error||s.notice)
    return s
  }
  // Locate Chromium's own media controls by accessible name. Hit-test their
  // displayed boxes using the hardware pointer or touchscreen, including CC.
  async function control(pattern,x=.5) {
    const {nodes}=await c.send('Accessibility.getFullAXTree')
    const n=nodes.find(n=>!n.ignored && n.backendDOMNodeId && pattern.test(n.name?.value))
    if(!n)throw Error('Native control unavailable '+pattern+' '+nodes.filter(n=>!n.ignored).map(n=>n.name?.value).filter(Boolean).join(', '))
    const {model:{border:q}}=await c.send('DOM.getBoxModel',{backendNodeId:n.backendDOMNodeId})
    const point=[q[0]+x*(q[4]-q[0]),(q[1]+q[5])/2]
    if(touch)await p.touchscreen.tap(...point)
    else await p.mouse.click(...point)
    await p.waitForTimeout(160)
  }
  let unavailable=missing
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>data.errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource'))data.errors.push(m.text().slice(0,240))})
  p.on('response',r=>{
    if(/\/film\/(circuit-city\.(?:mp4|webm)|en\.vtt)/.test(r.url()))data.responses.push([r.url().split('/').pop(),r.status(),r.headers()['content-range'],r.headers()['content-type']])
  })
  if(file) {
    await p.route(/\/film\/circuit-city\.(?:mp4|webm)$/,route=>fixture(route,unavailable))
    if(PORT==='5180')await p.routeWebSocket('**/*',()=>{})
  }
  try {
    c.on('Media.playerEventsAdded',({events,playerId})=>{
      for(const {value} of events){
        const event=JSON.parse(value)
        if(['kPlay','kPause','kLoad','kEnded'].includes(event.event))data.media.push([playerId,event.event,event.url])
      }
    })
    c.on('Media.playerPropertiesChanged',({properties})=>{
      for(const {name,value} of properties)if(/VideoDecoder/.test(name))data.decoders.push([name,value])
    })
    await c.send('Media.enable')
    await p.goto(origin,{waitUntil:'domcontentloaded'})
    await watch.waitFor({timeout:60000})
    data.av1=await video.evaluate(v=>v.canPlayType('video/webm; codecs="av01.0.08M.08,opus"'))
    data.android=await p.evaluate(()=>/Android/i.test(navigator.userAgent))
    await p.exposeFunction('recordFilmEvent',(name,time,error)=>data.events.push([name,time,error]))
    await video.evaluate(v=>{
      for(const event of ['playing','ended','error','pause','volumechange','seeked'])v.addEventListener(event,()=>window.recordFilmEvent(event,v.currentTime,v.error?.message),true)
    })
    check('no film fetched before first action',!data.responses.some(r=>/\.(mp4|webm)$/.test(r[0])))
    if(id==='codec') {
      await watch.click()
      const start=await playing()
      data.start=start
      await p.waitForTimeout(1100)
      await photo('playing')
      await p.waitForFunction(()=>document.querySelector('#hud').dataset.mode==='home',null,{timeout:Math.ceil(start.duration+3)*1000})
      const end=data.end=await state()
      data.quality=await video.evaluate(v=>{const q=v.getVideoPlaybackQuality();return {total:q.totalVideoFrames,dropped:q.droppedVideoFrames}})
      check('uninterrupted playback and natural end',data.events.some(e=>e[0]==='ended')&&!data.events.some(e=>e[0]==='error')&&end.mode==='home'&&await active()==='movie',end)
      await photo('ended')
      return
    }
    if(missing||late) {
      await watch.click()
      if(late) {
        await playing()
        unavailable=true
        await control(/^video time scrubber$/i,.93)
        await mode('home').catch(()=>{})
      }
      await p.waitForTimeout(850)
      const failed=await state()
      check('404 returns home, announces failure, restores Watch button',failed.mode==='home'&&failed.notice&&await active()==='movie'&&data.responses.some(r=>r[1]===404),failed)
      await photo('404')
      unavailable=false
      if(failed.mode==='movie')await close.click()
      await watch.click()
      await p.waitForTimeout(1900)
      const retry=await state()
      check('second attempt recovers after server returns',retry.mode==='movie'&&!retry.paused&&retry.time>0&&!retry.error,retry)
      await photo('retry')
      return
    }
    if(touch)await watch.tap()
    else {
      const tabs=data.homeTabOrder=[]
      for(let i=0;i<18;i++) {
        await key('Tab')
        const a=await active()
        tabs.push(a)
        if(a==='audio')await key('Space')
        if(a==='movie')break
      }
      check('Watch reachable by Tab',await active()==='movie',tabs)
      await key('Enter')
    }
    const initial=await playing()
    check('movie playing with focus and metadata',initial.mode==='movie'&&initial.focus==='VIDEO'&&initial.duration>0&&initial.time<3,initial)
    await photo('playing')
    if(!touch) {
      await key('Space')
      await key('ArrowDown')
      await key('ArrowRight')
      const paused=await state()
      check('Space pauses, arrows lower volume and seek',paused.paused&&paused.volume<initial.volume&&paused.time>initial.time+Math.min(.4,initial.duration/150),paused)
      await p.mouse.move(580,600)
    }
    await control(/^mute$/i)
    check('native mute',(await state()).muted)
    await control(/^unmute$/i)
    check('native unmute',!(await state()).muted)
    await control(/^show more media controls$/i)
    await control(/^show closed captions menu/i)
    await control(/^English$/i)
    const cc=await state()
    check('English caption track and active cue',cc.captions==='showing'&&!!cc.cue,cc)
    await photo('captions')
    if(!touch) {
      await key('Escape')
      await mode('home')
      const s=await state()
      check('Escape pauses and restores Watch focus and sound preference',
        s.paused&&await active()==='movie'&&await p.locator('[data-cmd=audio]').getAttribute('aria-label')==='Mute sound',s)
    }else {
      await close.tap()
      await mode('home')
      check('touch close pauses and restores Watch focus',(await state()).paused&&await active()==='movie')
    }
    await click(watch)
    const replay=await playing()
    check('replay starts at zero with prior volume and captions',
      replay.time<2&&replay.captions==='showing'&&replay.volume===cc.volume,replay)
    await control(/^show more media controls$/i)
    await control(/^show closed captions menu/i)
    await control(/^Off$/i)
    check('captions can be turned off',(await state()).captions==='disabled')
    if(!touch) {
      const order=data.movieTabOrder=[]
      for(let i=0;i<17;i++){
        await key('Tab')
        const a=await active()
        order.push(a)
        if(a==='CANVAS')break
        if(a==='VIDEO'&&order.includes('back'))break
      }
      check('Close film keyboard reachable',order.includes('back'),order)
      check('focus stays out of obscured canvas',!order.includes('CANVAS'),order)
    }
    await click(close)
    await mode('home')
    check('explicit close restores focus and pauses',(await state()).paused&&await active()==='movie')
    await click(watch)
    await playing()
    await control(/^video time scrubber$/i,.978)
    await mode('home').catch(()=>{})
    const ended=await state()
    check('native scrub and natural ending restore home',ended.mode==='home'&&ended.paused&&data.events.some(e=>e[0]==='ended')&&await active()==='movie',ended)
    await photo('ended')
    if(!touch) {
      await click(watch)
      await playing()
      await control(/^enter full screen$/i)
      check('native full screen entered',(await state()).fullscreen==='VIDEO')
      await control(/^video time scrubber$/i,.972)
      await mode('home').catch(()=>{})
      await p.waitForTimeout(400)
      const restored=await state()
      check('full-screen ending restores visible home',restored.mode==='home'&&!restored.fullscreen&&restored.paused&&await active()==='movie',restored)
      await photo('fullscreen-end')
      if(!restored.fullscreen) {
        await p.locator('[data-cmd="screen"]').click()
        await p.waitForFunction(()=>document.fullscreenElement===document.documentElement)
        await watch.click()
        await playing()
        await control(/^enter full screen$/i)
        await control(/^video time scrubber$/i,.972)
        await mode('home').catch(()=>{})
        await p.waitForTimeout(400)
        const nested=await state()
        check('existing app full screen survives native film exit',nested.mode==='home'&&nested.fullscreen==='HTML'&&await active()==='movie',nested)
      }
    }
    check('200/206 video with successful captions',data.responses.some(r=>/\.(mp4|webm)$/.test(r[0])&&[200,206].includes(r[1]))&&data.responses.some(r=>r[0].endsWith('vtt')&&r[1]===200))
  } catch(e) {
    check('completed',false,e.message.slice(0,700))
    console.log('Current player state',await state().catch(()=>null))
    await photo('failure').catch(()=>{})
  } finally {
    const expected=EXPECT||((noAV1||id==='android')?'mp4':REVIEW?.split('.').pop())
    if(expected) {
      const videos=data.responses.filter(([name])=>/\.(mp4|webm)$/.test(name))
      check('selected '+expected,videos.length>0&&videos.every(([name])=>name.endsWith('.'+expected)),videos[0])
    }
    check('no page or WebGL errors',!data.errors.length,data.errors)
    await p.close()
  }
}
try {
  const info=await browser.newBrowserCDPSession()
  const {gpu}=await info.send('SystemInfo.getInfo')
  report.device={chrome:browser.version(),renderer:gpu.auxAttributes?.glRenderer,videoDecode:gpu.featureStatus?.video_decode}
  console.log(report.device)
  const defaults=['desktop','portrait']
  if(file)defaults.push('missing')
  if(bytes>32*1024**2)defaults.push('late')
  for(const name of CASES ? CASES.split(',') : defaults)await run(name)
} finally {
  await browser.close()
  if(file)await file.close()
  await writeFile(OUT+'/report.json',JSON.stringify(report,null,2)+'\n')
}
if(report.issues.length)process.exitCode=1
