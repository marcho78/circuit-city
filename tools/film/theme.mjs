// Take an actual frame through the game's sampler, contrast pass and ZIP exporter.
import {launch} from '../browser.mjs'
import {story} from './story.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {unzipSync} from 'fflate'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const {SIZE='3840x2160',PORT=5180,OUT='work/film',T=58.25}=process.env
const [width,height]=SIZE.split('x').map(Number)
const browser=await launch(process.env.GPU||'gl')
try{
  await mkdir(OUT,{recursive:true})
  const p=await browser.newPage({viewport:{width,height}})
  p.on('pageerror',e=>console.error(e.message))
  await p.routeWebSocket('**/*',()=>{})
  await p.goto('http://127.0.0.1:'+PORT+'/?qa&film')
  await p.waitForFunction(()=>window.circuit,null,{timeout:60000})
  const times=process.argv.length>2?process.argv.slice(2).map(Number):[Number(T)]
  for(const t of times){
    const data=await p.evaluate(async({frame,save})=>{
      const {world}=window.circuit
      const {themeFor,director}=await import('/tools/film/direction.mjs')
      const {schedule}=await import('/src/world/layout.js')
      const {setLens}=await import('/src/play/lens.js')
      const {buildOmarchyThemeZip}=await import('/src/studio/export.js')
      setLens(world.camera,frame)
      world.lens.focus.value=frame.focus;world.lens.range.value=frame.range
      world.lens.blur.value=frame.blur*innerWidth/1920
      director(world,null)(world,frame)
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d',{alpha:false}),src=world.renderer.domElement
      canvas.width=src.width;canvas.height=src.height
      // Average a 3x3 subpixel grid when writing the final background.
      const n=save?3:1
      let j=0
      for(let x=0;x<n;x++)for(let y=0;y<n;y++){
        const w=canvas.width,h=canvas.height
        world.camera.setViewOffset(w,h,(x+.5)/n-.5,(y+.5)/n-.5,w,h)
        world.tick(frame.time);world.render()
        ctx.globalAlpha=1/++j;ctx.drawImage(src,0,0)
      }
      const palette=themeFor(frame,canvas)
      if(!save)return {palette}
      const pack=buildOmarchyThemeZip({palette,capturedCanvas:canvas,departures:schedule(frame.time,0)})
      let binary=''
      for(let i=0;i<pack.bytes.length;i+=24576)binary+=String.fromCharCode(...pack.bytes.subarray(i,i+24576))
      return {palette,file:pack.filename,bytes:btoa(binary)}
    },{frame:{...story(t),t},save:times.length===1})
    const q=data.palette,chk=q.audit.checks.find(x=>x.id==='departures')
    console.log(t,q.slug,q.accent,q.secondary,chk.rawRatio.toFixed(2),chk.fixedRatio.toFixed(2),q.sampledSwatches.join(' '))
    if(!data.bytes)continue
    const zip=Buffer.from(data.bytes,'base64')
    await writeFile(join(OUT,'theme.json'),JSON.stringify(q,null,2)+'\n')
    await writeFile(join(OUT,data.file),zip)
    const files=unzipSync(zip)
    for(const [file,bytes] of Object.entries(files)){
      assert.ok(file.startsWith(q.slug+'/')&&!file.includes('..'))
      const path=join(OUT,file)
      await mkdir(join(path,'..'),{recursive:true})
      await writeFile(path,bytes)
    }
  }
}finally{await browser.close()}
