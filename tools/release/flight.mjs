// Observe a complete public descent at the actual browser refresh rate.
// PORT=4180 DISCRETE=1 GPU=gl node tools/release/flight.mjs
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from '../browser.mjs'

const {PORT=4180,OUT='work/release/flight',GPU='gl'}=process.env
const origin='http://127.0.0.1:'+PORT+'/'
const viewport={width:1440,height:900}

// In headless Chrome a screenshot can capture only the HUD above an empty
// WebGPU presentation surface. Copy this frame before it is presented.
async function readPlatform(){
  const ctx=document.querySelector('#view').getContext('webgpu')
  const {device}=ctx.getConfiguration()
  await new Promise(resolve=>requestAnimationFrame(resolve))
  const texture=ctx.getCurrentTexture()
  const {width,height,format}=texture
  if(!/^(rgba|bgra)8unorm(-srgb)?$/.test(format))throw Error('Unsupported format '+format)
  const stride=Math.ceil(width*4/256)*256
  const buffer=device.createBuffer({size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  try{
    const encoder=device.createCommandEncoder()
    encoder.copyTextureToBuffer({texture},{buffer,bytesPerRow:stride},{width,height})
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const raw=new Uint8Array(buffer.getMappedRange()),image=new ImageData(width,height)
    for(let y=0;y<height;y++)image.data.set(raw.subarray(y*stride,y*stride+width*4),y*width*4)
    const px=image.data
    let lit=0
    for(let i=0;i<px.length;i+=4){
      if(px[i]+px[i+1]+px[i+2]>16)lit++
      if(format.startsWith('bgra')){const b=px[i];px[i]=px[i+2];px[i+2]=b}
    }
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    canvas.getContext('2d').putImageData(image,0,0)
    return {png:canvas.toDataURL().split(',')[1],litFraction:lit/(width*height),
      vendor:device.adapterInfo?.vendor,architecture:device.adapterInfo?.architecture}
  }finally{buffer.destroy()}
}

const browser=await launch(GPU)
try{
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport,reducedMotion:'no-preference'})
  const errors=[],films=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))})
  page.on('request',r=>{if(r.url().includes('/film/'))films.push(r.url())})
  const {gpu}=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo')
  await page.goto(origin,{waitUntil:'domcontentloaded'})
  const enter=page.locator('[data-cmd="enter"]:visible').first()
  await enter.waitFor({timeout:75000})
  const info=await page.evaluate(()=>({
    backend:document.querySelector('#tech').textContent,readyMs:Math.round(performance.now()),
    assets:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),
    production:!window.circuit
  }))
  console.log(info)
  await page.evaluate(()=>{
    const view=document.querySelector('#view'),hud=document.querySelector('#hud')
    const frames=window.flightObservations=[]
    function sample(t){
      frames.push([t,hud.dataset.mode,view.width,view.height])
      if(window.flightObservations)requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.waitForTimeout(4200)
  await enter.click()
  await page.waitForSelector('#hud[data-mode="dive"]')
  await page.waitForSelector('#hud[data-mode="walk"]',{timeout:30000})
  await page.keyboard.down('w')
  await page.waitForTimeout(1400)
  await page.keyboard.up('w')
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(2100)
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(1500)
  const frames=await page.evaluate(()=>{const samples=window.flightObservations;delete window.flightObservations;return samples})
  const stats={}
  for(const mode of ['home','dive','walk']){
    const group=frames.filter(s=>s[1]===mode)
    assert.ok(group.length>2,'Missing '+mode)
    const pauses=group.slice(1).flatMap((s,i)=>{
      const ms=s[0]-group[i][0]
      if(ms<50)return []
      return [{at:+((s[0]-group[0][0])/1000).toFixed(3),ms:+ms.toFixed(1)}]
    })
    const gaps=group.slice(1).map((s,i)=>s[0]-group[i][0]).sort((a,b)=>a-b)
    const elapsed=group.at(-1)[0]-group[0][0]
    stats[mode]={seconds:+(elapsed/1000).toFixed(2),observations:group.length,
      rafPerSec:+(1000*gaps.length/elapsed).toFixed(1),p95Ms:+gaps[Math.floor(.95*gaps.length)].toFixed(1),
      maxMs:+gaps.at(-1).toFixed(1),pauses,sizes:[...new Set(group.map(g=>g[2]+'x'+g[3]))]}
  }
  const result={...info,viewport,renderer:gpu.auxAttributes?.glRenderer,browser:browser.version(),stats,errors,films}
  if(info.backend.startsWith('WebGPU')){
    const {png,...image}=await page.evaluate(readPlatform)
    result.readback=image
    await writeFile(OUT+'/platform.png',Buffer.from(png,'base64'))
    assert.ok(image.litFraction>.7,'WebGPU platform is unexpectedly dark')
  }else await page.screenshot({path:OUT+'/platform.png'})
  await writeFile(OUT+'/report.json',JSON.stringify(result,null,2)+'\n')
  console.log(stats,errors,films)
  assert.equal(info.production,true)
  assert.deepEqual(errors,[])
  assert.deepEqual(films,[])
}finally{await browser.close()}
