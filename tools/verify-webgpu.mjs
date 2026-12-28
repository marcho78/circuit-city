// From the project root with Vite already serving the QA page:
// DISCRETE=1 OPTS='draft=tram,station,tower' node tools/verify-webgpu.mjs platform concourse bend
// The adapter retry is scoped to this isolated Playwright page.
import {mkdir,writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'

const views={
  platform:[[0,6.54,7.8],[0,15,-39],62,12],
  concourse:[[11.97,6.54,7.55],[1.78,7.57,.28],63,2.43],
  commuters:[[-12.98,6.54,7.46],[-4.12,7.43,1.76],61,2.8],
  bend:[[478.66,12.3,6.7],[454.72,1.82,-6.9],52,11.84],
  approach:[[467.55,6.84,-24.45],[450.2,2.1,-3.1],49,11.77],
  windows:[[445,89,125],[345,0,-22],61,1],
  mac:[[412,88,-185],[360,0,-316],61,1],
  dgx:[[-75,125,-168],[0,0,-288],61,1],
  high:[[392,482,315],[155,0,-151],49,1],
  gardens:[[360,6.54,7.75],[360,22,-48],69,14],
  glasshouse:[[333.1,1.64,61.8],[333.1,7,74],67,14]
}
function selectView(name,index){
  if(Object.hasOwn(views,name))return {name,pose:views[name]}
  if(!name.startsWith('['))throw Error('Select '+Object.keys(views).join(', ')+' or pass a JSON camera pose')
  const pose=JSON.parse(name)
  const xyz=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
  if(!Array.isArray(pose)||!xyz(pose[0])||!xyz(pose[1])||pose.length>5||
    !pose.slice(2).every(Number.isFinite)||pose[0].every((v,i)=>v===pose[1][i])||
    (pose.length>2&&(pose[2]<=0||pose[2]>=180))){
    throw Error('Expected [[x,y,z],[lookX,lookY,lookZ],fov,time,roll] with distinct positions')
  }
  return {name:'custom-'+(index+1),pose}
}

function retryAdapter(){
  const gpu=navigator.gpu
  if(!gpu)return
  const status=window.__webgpuVerification={requests:0,retries:0}
  const request=gpu.requestAdapter.bind(gpu)
  gpu.requestAdapter=async options=>{
    status.requests++
    let adapter=await request(options)
    if(!adapter){
      status.retries++
      adapter=await request(options)
    }
    status.vendor=adapter?.info?.vendor
    status.architecture=adapter?.info?.architecture
    status.fallback=adapter?.info?.isFallbackAdapter??adapter?.isFallbackAdapter
    return adapter
  }
}

// Record the copy in the same task as the final pose. A later browser
// screenshot can receive an empty presentation surface on headless Linux.
async function readFrame(setup){
  const {world,pose}=window.circuit
  const {backend}=world.renderer
  if(!backend.isWebGPUBackend)throw Error('Expected WebGPU, received '+backend.constructor.name)
  const {device,context}=backend
  for(let i=0;i<3;i++){
    await new Promise(resolve=>requestAnimationFrame(resolve))
    pose(...setup)
  }
  const texture=context.getCurrentTexture()
  const {width,height,format}=texture
  if(!/^(rgba|bgra)8unorm(-srgb)?$/.test(format))throw Error('Unsupported WebGPU pixel format '+format)
  const row=width*4,stride=Math.ceil(row/256)*256
  const buffer=device.createBuffer({
    size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ
  })
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  const image=ctx.createImageData(width,height)
  let litPixels=0,uniform=true
  try{
    const commands=device.createCommandEncoder()
    commands.copyTextureToBuffer({texture},{buffer,bytesPerRow:stride},{width,height})
    device.queue.submit([commands.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const source=new Uint8Array(buffer.getMappedRange())
    const pixels=image.data,bgra=format.startsWith('bgra')
    for(let y=0;y<height;y++)pixels.set(source.subarray(y*stride,y*stride+row),y*row)
    for(let i=0;i<pixels.length;i+=4){
      if(bgra){
        const blue=pixels[i]
        pixels[i]=pixels[i+2]
        pixels[i+2]=blue
      }
      if(pixels[i+3]&&(pixels[i]||pixels[i+1]||pixels[i+2]))litPixels++
      if(pixels[i]!==pixels[0]||pixels[i+1]!==pixels[1]||pixels[i+2]!==pixels[2])uniform=false
    }
  }finally{
    if(buffer.mapState==='mapped')buffer.unmap()
    buffer.destroy()
  }
  if(!litPixels||uniform)throw Error('WebGPU returned an empty or uniform frame')
  ctx.putImageData(image,0,0)
  const adapter=window.__webgpuVerification
  const models={}
  for(const [name,objects] of Object.entries(world.heroModels||{})){
    models[name]={loaded:objects.length,shown:objects.filter(o=>o.visible).length}
  }
  for(const name of new URLSearchParams(location.search).get('draft')?.split(',')||[]){
    if(!models[name]?.loaded)throw Error('Missing GLB for '+name)
  }
  // The tram has many surfaces sharing the same three-bone skeleton.
  const rigs=new Set()
  let skinnedMeshes=0,bones=0
  world.scene.traverseVisible(o=>{
    if(!o.isSkinnedMesh)return
    skinnedMeshes++
    if(rigs.has(o.skeleton))return
    rigs.add(o.skeleton)
    bones+=o.skeleton.bones.length
    if(!o.skeleton.boneMatrices.every(Number.isFinite))throw Error('Invalid skin matrices on '+o.name)
  })
  return {
    backend:backend.constructor.name,vendor:device.adapterInfo?.vendor||adapter?.vendor||'unknown',
    architecture:device.adapterInfo?.architecture||adapter?.architecture,
    fallback:device.adapterInfo?.isFallbackAdapter??adapter?.fallback,
    adapterRequests:adapter.requests+adapter.retries,retries:adapter.retries,
    width,height,format,bytesPerRow:stride,litPixels,
    models,skinnedMeshes,skeletons:rigs.size,bones,
    png:canvas.toDataURL('image/png').split(',')[1]
  }
}

const port=Number(process.env.PORT||5180)
const size=(process.env.SIZE||'1280x800').split('x').map(Number)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be a local TCP port')
if(size.length!==2||!size.every(n=>Number.isInteger(n)&&n>0))throw Error('Use SIZE=1280x800')
const args=process.argv.slice(2)
const shots=(args.length?args:['platform']).map(selectView)
const out=process.env.OUT||'work/win/gpu-check'
const base=new URL('../'+out+'/',import.meta.url)
const browser=await launch(process.env.GPU||'gpu')
try{
  const page=await browser.newPage({viewport:{width:size[0],height:size[1]}})
  const errors=[]
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  page.on('pageerror',err=>errors.push(err.message))
  await page.routeWebSocket('**',()=>{})
  await page.addInitScript(retryAdapter)
  const options=new URLSearchParams(process.env.OPTS||'')
  await page.goto('http://127.0.0.1:'+port+'/?qa&'+options)
  await page.waitForFunction(()=>!!window.circuit,null,{timeout:60000})
  await page.evaluate(()=>{
    const device=window.circuit.world.renderer.backend.device
    device?.addEventListener('uncapturederror',event=>console.error(event.error.message))
  })
  for(const {name,pose} of shots){
    const {png,...result}=await page.evaluate(readFrame,pose)
    if(errors.length)throw Error(errors.slice(0,3).join('\n'))
    const filename='webgpu-'+name+'.png',file=out+'/'+filename
    await mkdir(base,{recursive:true})
    await writeFile(new URL(filename,base),Buffer.from(png,'base64'))
    console.log(JSON.stringify({name,file,pose,...result}))
  }
}finally{
  await browser.close()
}
