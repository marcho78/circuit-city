// Run with npm run preview, or pass the production origin as SITE.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {chapters, trailerChapters} from '../social/chapters.mjs'

const {SITE='http://127.0.0.1:4180/', OUT='work/release/films', BROWSER_PATH} = process.env
const base = new URL(SITE)
const ext = base.protocol === 'https:' ? '' : '.html'
const binary = BROWSER_PATH || '/usr/bin/google-chrome-stable'
const browser = await chromium.launch({executablePath:existsSync(binary)?binary:undefined, args:['--disable-gpu']})
await mkdir(OUT,{recursive:true})
try {
  for (const [width,height,first] of [[1440,900,'tour'],[390,844,'trailer']]) {
    const errors=[]
    const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600})
    page.setDefaultTimeout(40_000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => {if(m.type()==='error') errors.push(m.text())})
    page.on('response', r => {if(r.status()>=400) errors.push(r.status()+' '+r.url())})
    page.on('request', r => {if (/\.(?:glb|hdr)|\/assets\/.*\.js/.test(r.url())) errors.push('Unexpected 3D asset '+r.url())})
    await page.goto(new URL(first+ext,base).href, {waitUntil:'domcontentloaded'})
    for(const film of [first,first==='tour'?'trailer':'tour']){
      const short=film==='trailer'
      const cues=short?trailerChapters:chapters
      if (film!==first) await page.click(short?'#short':'#long')
      await page.waitForFunction(t=>document.querySelector('video').duration===t, short?45:180)
      assert.equal(new URL(page.url()).pathname.replace(/\.html$/,''),new URL(film,base).pathname)
      assert.equal(await page.locator('.chapter').count(),cues.length)
      assert.equal(await page.locator('.site-links a').first().getAttribute('href'),'https://devsecai.sh/')
      assert.equal(new URL(await page.locator('.launch').getAttribute('href'),page.url()).href,base.href)
      assert.equal(await page.locator('#save').getAttribute('href'),'films/circuit-city-'+film+'-social.mp4')
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow')
      await page.screenshot({path:OUT+'/'+film+'-'+width+'.png',fullPage:true})
      await page.click('#start')
      await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused && v.currentTime>.15 && v.videoWidth===1920 && v.videoHeight===1080})
      await page.locator('.chapter').last().click()
      await page.waitForFunction(t=>{const v=document.querySelector('video');return !v.seeking && v.readyState>=2 && v.currentTime>t+.12},cues.at(-1).at)
      assert.equal(await page.locator('#where').textContent(), cues.at(-1).title)
      await page.evaluate(()=>document.querySelector('video').pause())
      console.log(film,width,'playback, chapters, navigation and seeking passed')
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {
  await browser.close()
}
