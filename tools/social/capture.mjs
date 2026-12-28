// DISCRETE=1 SIZE=1920x1080 SAMPLES=8 OUT=work/social/temp node tools/social/capture.mjs 0 10.25
// Without seconds arguments, START..END is an exclusive range of 24 Hz frame indices.
import {launch} from '../browser.mjs'
import {mkdir,writeFile,readFile,stat,rename} from 'node:fs/promises'
import {length,rate,cuts} from './camera.mjs'
import {createServer} from 'node:http'
const {OUT='work/social/wide',PORT=5180,SIZE='1120x630',SAMPLES=1,FORMAT='jpg',FORCE='',START=0,END=length*rate,STEP=1,SHUTTER=.46,STOPS=''}=process.env
const [width,height]=SIZE.split('x').map(Number),samples=Number(SAMPLES)
const palette=JSON.parse(await readFile('art/film/theme.json','utf8'))
const range=Array.from({length:Math.ceil((END-START)/STEP)},(_,i)=>i*STEP+Number(START))
let frames=process.argv.length>2?process.argv.slice(2).flatMap(s=>s.split(',').map(v=>Math.round(+v*rate))):range
if(STOPS){
  const positions=STOPS.split(',').map(Number)
  frames=cuts.flatMap(({at},i)=>positions.map(u=>Math.round(at*rate+u*(((cuts[i+1]?.at??length)-at)*rate-1)))).filter(i=>i>=START&&i<END)
}
const start=performance.now(),elapsed=()=>((performance.now()-start)/1000).toFixed(1)
const pad=i=>String(i).padStart(6,'0')
const file=i=>OUT+'/'+pad(i)+'.'+FORMAT
if(!['jpg','png','webp'].includes(FORMAT))throw Error(FORMAT)
const pending=[]
await mkdir(OUT,{recursive:true})
for(const i of frames){
  if(!(i>=0&&i<length*rate&&Number.isInteger(i)))throw Error('Invalid frame '+i)
  if(FORCE||!(await stat(file(i)).catch(()=>false)))pending.push(i)
}
if(!pending.length){console.log('All frames present');process.exit(0)}
const browser=await launch(process.env.GPU||'gl')
const active=new Set(pending)
const collector=createServer(async (req,res)=>{
  try{
    const match=req.url.match(/^\/(\d{1,4})$/)
    if(!match||!active.has(+match[1])||req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:'+PORT)throw Error('unexpected request')
    res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
    const packets=[]
    for await(const chunk of req)packets.push(chunk)
    const bytes=Buffer.concat(packets),i=+match[1],name=file(i)
    if(bytes.length<1900)throw Error('Empty frame '+i)
    await writeFile(name+'.partial',bytes)
    await rename(name+'.partial',name)
    active.delete(i)
    res.end('ok')
  }catch(e){console.error('Collecting frame',req.url,String(e));res.writeHead(400);res.end(String(e))}
})
try{
  await new Promise(resolve=>collector.listen(0,'127.0.0.1',resolve))
  const sink='http://127.0.0.1:'+collector.address().port+'/'
  const p=await browser.newPage({viewport:{width,height}})
  await p.routeWebSocket('**/*',()=>{})
  const errors=[]
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{
    if(m.type()==='error')errors.push(m.text().slice(0,450))
    if(m.type()==='warning'&&!m.text().includes('adapter')&&!m.text().includes('WebGPU is not available'))console.log('renderer',m.text().slice(0,170))
  })
  await p.goto('http://127.0.0.1:'+PORT+'/?qa&film&webgl')
  await p.waitForFunction(()=>window.circuit,null,{timeout:70000})
  const status=await p.evaluate(async({width,height,samples,palette,sink,format,shutter})=>{
    const {world}=window.circuit
    const {cameraAt,rate}=await import('/tools/social/camera.mjs')
    const {director}=await import('/tools/social/direct.mjs')
    const direct=director(world,palette)
    const {renderer,camera,lens}=world,src=renderer.domElement
    // PassNode renders the city once per Three frame. A Playwright call
    // covers the entire shutter, so each sample needs its own frame tick.
    renderer.frameAutoUpdate=false
    let lastTime=renderer._nodes?.nodeFrame?.time??0
    const origin=64
    const surface=(options={})=>{
      const c=document.createElement('canvas')
      c.width=width;c.height=height
      return c.getContext('2d',{alpha:false,...options})
    }
    const out=surface()
    const sum=samples>1?surface({colorSpace:'srgb-linear',colorType:'float16'}):null
    const color=sum?.getContextAttributes()
    if(sum&&(color?.colorType!=='float16'||color.colorSpace!=='srgb-linear'))throw Error('Linear accumulation unavailable')
    if(!world.cab.root.getObjectByName('CybercabGLB'))throw Error('Missing cab model')
    function halton(j,base){
      let f=1,r=0
      while(j){f/=base;r+=f*(j%base);j=Math.floor(j/base)}
      return r
    }
    const offsets=Array.from({length:samples},(_,i)=>[halton(i+1,2)-.5,halton(i+1,3)-.5])
    const mean=offsets.reduce((a,b)=>[a[0]+b[0]/samples,a[1]+b[1]/samples],[0,0])
    const mime={webp:'image/webp',png:'image/png',jpg:'image/jpeg'}[format]
    window.recordFrame=async i=>{
      let name
      for(let j=0;j<samples;j++){
        const t=(i+.5+((j+.5)/samples-.5)*shutter)/rate
        const f=cameraAt(t,width/height)
        name=f.shot
        renderer.updateFrame(t+origin-lastTime)
        lastTime=t+origin
        direct(f)
        if(samples>1)camera.setViewOffset(width,height,offsets[j][0]-mean[0],offsets[j][1]-mean[1],width,height)
        lens.focus.value=f.focus
        lens.range.value=f.range
        lens.blur.value=f.blur*Math.max(width,height)/1920
        world.render()
        if(renderer.info.render.frameCalls<2||renderer.info.render.drawCalls<50)throw Error('Cached city pass at '+i+' sample '+j)
        if(sum){
          sum.globalAlpha=1/(j+1)
          sum.drawImage(src,0,0)
        }
      }
      out.drawImage(sum?.canvas||src,0,0)
      // Do not resimulate a shutter if a keep-alive socket has timed out.
      // Serialise the actual image again on an IO failure. Trying to read
      // the same failed disk-backed Chrome blob can fail a second time.
      try{
        const image=await new Promise(resolve=>out.canvas.toBlob(resolve,mime,.995))
        if(!image||image.size<1900)throw Error('Empty image '+i)
        const result=await fetch(sink+i,{method:'POST',body:image.slice(0,image.size,'text/plain')})
        if(!result.ok)throw Error('Collector '+i+' '+result.status)
      }catch(e){
        const b64=out.canvas.toDataURL(mime,.995).split(',')[1]
        if(!b64||b64.length<1900)throw Error('Cannot recover image '+i)
        return {name,b64,reason:String(e)}
      }
      return name
    }
    return {backend:renderer.backend.constructor.name,size:[src.width,src.height],models:Object.keys(world.heroModels||{}),
      accumulation:color?.colorSpace,precision:color?.colorType,samples}
  },{width,height,samples,palette,sink,format:FORMAT,shutter:Number(SHUTTER)})
  if(status.models.length!==3||status.size.join('x')!==SIZE)throw Error(JSON.stringify(status))
  console.log(OUT,status)
  let count=0,last
  for(const i of pending){
    const item=await p.evaluate(i=>window.recordFrame(i),i)
    const shot=item?.name??item
    if(item?.b64){
      console.warn('Frame',i,'recovered through browser',item.reason)
      if(active.has(i)){
        await writeFile(file(i)+'.partial',Buffer.from(item.b64,'base64'))
        await rename(file(i)+'.partial',file(i));active.delete(i)
      }
      if(errors.at(-1)?.includes('net::'))errors.pop()
    }
    if(errors.length)throw Error('Frame '+i+' '+errors.join(' | '))
    count++
    if(shot!==last||count%60===0)console.log(pad(i),shot,count+'/'+pending.length,elapsed()+'s')
    last=shot
  }
  if(active.size)throw Error('Incomplete sequence')
  console.log('Captured',count,'frames in',elapsed(),'seconds')
}finally{collector.close();await browser.close()}
