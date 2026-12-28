// Compare graphics settings at one fixed drawing-buffer size. This uses
// the development clock so every profile renders the same poses.
import {launch} from '../browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {PORT=5180,OUT='work/release/profiles'}=process.env
const camera={width:390,height:844}
const browser=await launch('gl')
const report=[],errors=[]
try{
  await mkdir(OUT,{recursive:true})
  for(const quality of ['high','medium','low']){
    const page=await browser.newPage({viewport:camera,hasTouch:true,deviceScaleFactor:2})
    await page.routeWebSocket('**/*',()=>{})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))})
    await page.goto('http://127.0.0.1:'+PORT+'/?qa&webgl&q='+quality)
    await page.waitForFunction(()=>window.circuit,null,{timeout:65000})
    const stats=await page.evaluate(()=>{
      const {world:w,game:g}=window.circuit
      g.settings.sound=false
      g.settings.reduce=false
      g.settings.third=true
      g.command('home')
      g.frame(0)
      g.command('enter')
      const {width,height}=w.renderer.domElement
      const cached=w.etchStats.filter(a=>a.cached&&a.searches===0).length
      return {width,height,cached,quality:w.quality,etchMs:w.etchMs}
    })
    assert.equal(stats.cached,7)
    assert.equal(stats.quality,quality)
    assert.equal(stats.width,camera.width)
    assert.equal(stats.height,camera.height)
    const samples=[]
    for(const [name,dt] of [['wide',.01],['rise',4.15],['emerge',1.3],['street',5.2],['land',1.36],['walk',.8]]){
      const m=await page.evaluate(dt=>{
        const {game:g,world:w}=window.circuit
        g.frame(dt)
        const {total,texturesSize}=w.renderer.info.memory
        const display=w.tower
        return {total,texturesSize,display:display.map.image===display.canvas&&display.map.version>1,
          mode:g.mode,visible:w.avatar.root.visible,y:w.camera.position.y,hardware:w.hardware}
      },dt)
      assert.ok(m.display&&Number.isFinite(m.y))
      samples.push({name,...m})
      if(['rise','emerge','walk'].includes(name))await page.screenshot({path:OUT+'/'+quality+'-'+name+'.png'})
    }
    assert.equal(samples[0].hardware,1)
    assert.equal(samples.at(-1).hardware,0)
    assert.equal(samples.at(-1).mode,'walk')
    assert.equal(samples.at(-1).visible,true)
    const peak=Math.max(...samples.map(x=>x.total))
    if(report.length)assert.ok(peak<report.at(-1).peak)
    report.push({...stats,peak,samples})
    console.log(quality,stats.cached,'cached boards,',Math.round(peak/1048576),'MiB estimated GPU resources')
    await page.close()
  }
  assert.deepEqual(errors,[])
  await writeFile(OUT+'/profiles.json',JSON.stringify(report,null,2))
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
