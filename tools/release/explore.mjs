// Browser-level checks for the real Web Audio output and both player views.
// PORT=4180 GPU=gl DISCRETE=1 node tools/release/explore.mjs
import {launch} from '../browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {PORT=4180,OUT='work/release/explore',GPU='gl',CASES='keyboard,touch',RECORD}=process.env
const browser=await launch(GPU)
const base='http://127.0.0.1:'+PORT+'/'
await mkdir(OUT,{recursive:true})
try{
  for(const name of CASES.split(',')){
    const touch=name==='touch'
    const p=await browser.newPage(touch?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}})
    const requests=[],errors=[],checks={}
    await p.routeWebSocket('**/*',()=>{})
    p.on('pageerror',e=>errors.push(e.stack?.slice(0,340)||String(e)))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))})
    p.on('response',r=>{
      if(r.status()>=400)errors.push([r.url(),r.status()])
      requests.push(r.url().slice(base.length))
    })
    await p.addInitScript(record=>{
      const connect=AudioNode.prototype.connect
      AudioNode.prototype.connect=function(to,...rest){
        if(to instanceof AudioDestinationNode){
          const audio=this.context
          const meter=audio.createAnalyser()
          meter.fftSize=4096
          connect.call(this,meter)
          window.readAudio=()=>{
            const samples=new Float32Array(meter.fftSize)
            meter.getFloatTimeDomainData(samples)
            return {rms:Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length),time:audio.currentTime,state:audio.state}
          }
          if(record){
            const link=audio.createMediaStreamDestination()
            connect.call(this,link)
            const recorder=new MediaRecorder(link.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
            const parts=[]
            recorder.ondataavailable=e=>parts.push(e.data)
            recorder.start()
            window.finish=()=>new Promise(resolve=>{
              recorder.onstop=()=>{
                const r=new FileReader()
                r.onload=()=>resolve(r.result.split(',')[1])
                r.readAsDataURL(new Blob(parts))
              }
              recorder.stop()
            })
          }
        }
        return connect.call(this,to,...rest)
      }
      const start=AudioBufferSourceNode.prototype.start
      window.footfalls=[]
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration===2&&!this.loop)window.footfalls.push([this.context.currentTime,...args])
        return start.call(this,...args)
      }
    },Boolean(RECORD))
    const visible=cmd=>p.locator('button[data-cmd="'+cmd+'"]:visible').first()
    const press=cmd=>touch?visible(cmd).tap():visible(cmd).click()
    const wait=ms=>p.waitForTimeout(ms)
    const mode=state=>p.waitForSelector('#hud[data-mode="'+state+'"]',{timeout:65000})
    const shot=async suffix=>p.screenshot({path:OUT+'/'+name+'-'+suffix+'.png'})
    const field=async(id,value)=>p.locator('#'+id).evaluate((e,n)=>{
      e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))
    },value)
    const sound=async(label,ms=900)=>{
      await wait(ms)
      const data=await p.evaluate(()=>window.readAudio?.())
      checks[label]=data
      console.log(name,label,data)
      return data
    }
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await mode('home');await wait(670)
    assert.equal(requests.filter(q=>q.startsWith('audio/')).length,0)
    assert.equal(await p.evaluate(()=>!!window.readAudio),false)
    await shot('title')
    await press('enter')
    await mode('dive')
    assert.ok((await sound('descent',1550)).rms>.008)
    if(touch)await press('skip')
    else{
      await wait(1780);await shot('chip')
      await wait(3350);await shot('tower')
    }
    await mode('walk');await wait(2550)
    await shot('follow')
    assert.match(await visible('perspective').innerText(),/first person/i)
    assert.ok((await sound('platform',120)).rms>.008)
    if(touch){
      const pad=await p.locator('.cc-pad').boundingBox()
      const touchPoint={x:pad.x+pad.width/2,y:pad.y+pad.height/2+42}
      const cdp=await p.context().newCDPSession(p)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint]})
      await wait(1280);await shot('move')
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }else{
      await p.keyboard.down('s');await wait(1650);await shot('move')
      await p.keyboard.up('s')
    }
    const steps=await p.evaluate(()=>window.footfalls)
    checks.steps=steps
    assert.ok(steps.length>=3,JSON.stringify(steps))
    await wait(350)
    if(touch)await press('perspective')
    else await p.keyboard.press('b')
    await wait(425)
    assert.match(await visible('perspective').innerText(),/third person/i)
    await shot('first')
    await press('flight');await wait(330)
    assert.equal(await visible('perspective').count(),0)
    await press('flight');await wait(330)
    assert.match(await visible('perspective').innerText(),/third person/i)
    await press('settings');await wait(350);await shot('mixer')
    await field('music',0)
    assert.ok((await sound('city',1630)).rms>.002)
    await field('ambience',0)
    assert.ok((await sound('silent',780)).rms<.0002)
    await field('music',.64)
    assert.ok((await sound('music',950)).rms>.004)
    for(const title of ['Gold Line','Afterglow','Night Relay']){
      await press('nextTrack')
      await wait(70)
      assert.equal(await p.textContent('#cc-track'),title)
      await wait(1240)
      assert.equal(await p.textContent('#cc-track'),title)
      assert.ok((await sound(title,0)).rms>.001)
    }
    if(RECORD){
      const data=await p.evaluate(()=>window.finish())
      await writeFile(OUT+'/'+name+'.webm',Buffer.from(data,'base64'))
    }
    await field('ambience',.71)
    await press('soundSettings')
    assert.equal((await sound('mute',250)).state,'suspended')
    await press('back')
    await mode('walk')
    assert.match(await visible('audio').getAttribute('aria-label'),/turn on sound/i)
    await press('audio')
    assert.ok((await sound('restored')).rms>.003)
    await press('audio')
    const prefs=await p.evaluate(()=>JSON.parse(localStorage.getItem('circuit.prefs.v1')))
    assert.equal(prefs.third,false);assert.equal(prefs.sound,false)
    assert.equal(prefs.music,.64);assert.equal(prefs.ambience,.71)
    requests.length=0
    await p.reload({waitUntil:'domcontentloaded'})
    await mode('home');await press('skip');await mode('walk');await wait(580)
    assert.equal(requests.filter(q=>q.startsWith('audio/')).length,0)
    assert.match(await visible('perspective').innerText(),/third person/i)
    await press('perspective');await wait(500)
    assert.match(await visible('perspective').innerText(),/first person/i)
    assert.equal(requests.filter(q=>q.startsWith('film/circuit')).length,0)
    assert.deepEqual(errors,[])
    await writeFile(OUT+'/'+name+'.json',JSON.stringify({checks,prefs,errors},null,2)+'\n')
    console.log('PASS',name)
    await p.close()
  }
}finally{await browser.close()}
