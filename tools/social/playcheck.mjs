import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chapters,trailerChapters} from './chapters.mjs'

const portable=process.argv.includes('--portable')
const preview=portable||process.argv.includes('--preview')
const both=process.argv.includes('--both')
const folder=process.env.FOLDER||(portable?'work/social/unpacked/Circuit City':preview?'work/social/kit':'renders/social')
const {VIEW='http://127.0.0.1:5180/'+folder+'/index.html',LOG='work/social/player-check'}=process.env
const binary=process.env.BROWSER_PATH||'/usr/bin/google-chrome-stable'
const browser=await chromium.launch({executablePath:existsSync(binary)?binary:undefined,headless:true,args:['--disable-gpu','--disable-dev-shm-usage']})
const issues=[]
await mkdir(LOG,{recursive:true})
try{
  for(const [width,height,file] of [[1440,900,false],[390,844,false],[375,667,true],[1100,690,true],[320,640,false],[865,752,false]]){
    const name=(portable?'zip':preview?'review':'final')+'-'+width
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',e=>issues.push(name+' '+e.message))
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))issues.push(name+' '+m.text().slice(0,190))})
    page.on('requestfailed',r=>{if(!/ABORTED|BLOCKED_BY_CLIENT/.test(r.failure()?.errorText||''))issues.push(name+' '+r.url().slice(-83)+' '+r.failure()?.errorText)})
    await page.goto(file?pathToFileURL(resolve(folder,'index.html')).href:VIEW)
    if(!file&&width===1440){
      const urls=await page.evaluate(()=>Object.values(formats).flatMap(s=>[s.social,s.trailer,s.master])
        .filter(Boolean).map(path=>new URL(path,location.href).href))
      assert.equal(urls.length,(preview?2:3)*(both?2:1))
      for(const url of urls){
        const opening=await page.request.get(url,{headers:{Range:'bytes=0-4095'}})
        assert.equal(opening.status(),206)
        assert.match(opening.headers()['content-range'],/^bytes 0-4095\/[0-9]+$/)
        const bytes=await opening.body()
        assert.equal(bytes.length,4096)
        assert.ok(bytes.includes('ftyp')&&bytes.includes('moov'))
        await opening.dispose()
      }
    }
    const state=()=>page.evaluate(()=>{
      const v=document.querySelector('video')
      return {w:v.videoWidth,h:v.videoHeight,t:v.currentTime,d:v.duration,aspect:document.body.dataset.aspect,
        label:document.querySelector('#where').textContent,paused:v.paused,extra:document.documentElement.scrollWidth-innerWidth,
        live:[...document.querySelectorAll('a[download]:not([hidden])')].map(l=>l.getAttribute('href'))}
    })
    const ready=async(w,h,duration=180)=>page.waitForFunction(([w,h,d])=>{
      const v=document.querySelector('video')
      return v.videoWidth===w&&v.videoHeight===h&&v.readyState>=1&&v.duration===d&&!v.seeking
    },[w,h,duration],{timeout:20000})
    const tall=both&&width<height, alternate=both&&!tall
    assert.equal(await page.locator('#framing').isVisible(),both)
    const dims=(v,s=1)=>[v?1080*s:1920*s,v?1920*s:1080*s]
    await ready(...dims(tall))
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForFunction(()=>[...document.images].every(i=>i.naturalWidth>0))
    await page.screenshot({path:LOG+'/'+name+'.png',fullPage:true})
    assert.equal((await state()).extra,0)
    const all=await page.locator('.chapter').count()
    assert.equal(all,chapters.length)
    await page.click('#start')
    await page.waitForFunction(()=>document.querySelector('video').currentTime>.21)
    for(const i of [6,13,16]){
      await page.locator('.chapter').nth(i).click()
      await page.waitForFunction(t=>{const v=document.querySelector('video');return v.currentTime>t+.06&&v.currentTime<t+3&&!v.seeking},chapters[i].at,{timeout:8000})
      assert.equal((await state()).label,chapters[i].title)
    }
    await page.evaluate(()=>document.querySelector('video').pause())
    const pos=(await state()).t
    if(both)await page.click(tall?'#wide':'#portrait')
    await ready(...dims(alternate))
    assert.ok(Math.abs((await state()).t-pos)<.15)
    assert.equal((await state()).extra,0)
    assert.equal((await state()).paused,true)
    if(both)await page.screenshot({path:LOG+'/'+name+'-swap.png',fullPage:true})
    await page.click('#short')
    await ready(...dims(alternate),45)
    assert.equal(await page.locator('.chapter').count(),trailerChapters.length)
    assert.equal((await state()).t,0)
    assert.equal((await state()).extra,0)
    assert.equal((await state()).live.length,5)
    assert.ok((await state()).live[0].includes('trailer'))
    assert.ok((await state()).live.some(f=>f.endsWith('trailer.en.srt')))
    for(const f of (await state()).live)assert.ok(existsSync(resolve(folder,f)),f)
    await page.locator('.chapter').nth(7).click()
    await page.waitForFunction(()=>document.querySelector('video').currentTime>24.63)
    assert.equal((await state()).label,'Cybercab')
    if(both)await page.click(tall?'#portrait':'#wide')
    await ready(...dims(tall),45)
    assert.equal((await state()).paused,false)
    assert.ok((await state()).t>24.5)
    await page.evaluate(()=>document.querySelector('video').pause())
    await page.screenshot({path:LOG+'/'+name+'-trailer.png',fullPage:true})
    if(!file){
      assert.ok(page.url().includes('film=trailer'))
      assert.ok(page.url().endsWith('#cybercab'))
    }
    if(both)await page.click(tall?'#wide':'#portrait')
    await ready(...dims(alternate),45)
    await page.click('#long')
    await ready(...dims(alternate))
    assert.ok(Math.abs((await state()).t-pos)<.15)
    assert.equal((await state()).paused,true)
    assert.equal((await state()).label,'Theme Studio')
    if(!preview){
      for(const orientation of both?[!tall,tall]:[false]){
        if(both&&orientation===tall)await page.click(tall?'#portrait':'#wide')
        else await page.click('#mode')
        await ready(...dims(orientation,2))
        assert.ok(Math.abs((await state()).t-pos)<.15)
        await page.evaluate(()=>{const v=document.querySelector('video');const track=v.querySelector('track');track.track.mode='showing'})
        await page.waitForFunction(()=>document.querySelector('track').track.cues?.length===71,null,{timeout:8000})
        if(width===1440||width===375){
          await page.evaluate(()=>document.querySelector('video').currentTime=163.83)
          await page.waitForFunction(()=>!document.querySelector('video').seeking&&document.querySelector('track').track.activeCues?.[0]?.text.includes('departure'))
          await page.screenshot({path:LOG+'/'+name+'-captions-'+(orientation?'tall':'wide')+'.png',fullPage:true})
          await page.evaluate(t=>document.querySelector('video').currentTime=t,pos)
          await ready(...dims(orientation,2))
        }
      }
      await page.click('#mode')
      await ready(...dims(tall))
      assert.ok(Math.abs((await state()).t-pos)<.15)
      const st=await state()
      assert.equal(st.live.length,6)
      for(const f of st.live)assert.ok(existsSync(resolve(folder,f)),f)
    }
    if(!file){
      await page.goto(VIEW+'?view=vertical&film=trailer#cybercab')
      await ready(...dims(both),45)
      assert.ok(Math.abs((await state()).t-24.5)<.03)
      assert.equal((await state()).label,'Cybercab')
      assert.equal((await state()).extra,0)
      await page.goto(VIEW+'?view=wide#starlink-port')
      await ready(...dims(false))
      assert.ok(Math.abs((await state()).t-136.5)<.03)
      assert.equal((await state()).label,'Starlink Port')
      assert.equal((await state()).extra,0)
      if(!preview){
        await page.goto(VIEW+'?quality=4k#cybercab')
        await ready(...dims(tall,2))
        assert.ok(Math.abs((await state()).t-121.625)<.03)
        assert.equal((await state()).label,'Cybercab')
      }
    }
    console.log('Checked',name,file?'file':'HTTP',pos.toFixed(2))
    await page.close()
  }
}finally{
  await browser.close()
  if(issues.length)console.log(issues)
}
assert.deepEqual(issues,[])
