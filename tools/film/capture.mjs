// Render reproducibly from a fixed local simulation clock. No live user session,
// desktop, or external API is used by the camera.
import {launch} from '../browser.mjs'
import {mkdir,writeFile,readFile,stat,rename} from 'node:fs/promises'
import {reels,sample} from './path.mjs'
import {revealAt} from './ending.mjs'

const {REEL='high',OUT='work/film/'+REEL,PORT=5180,SIZE='1920x1080',SAMPLES=1,FPS=24,FORMAT='jpg',FORCE='',START=0,END=reels[REEL]*Number(FPS),DOF='1',SHUTTER=.46}=process.env
const [width,height]=SIZE.split('x').map(Number)
const rate=Number(FPS),samples=Number(SAMPLES)
const palette=REEL==='film'?JSON.parse(await readFile(process.env.THEME||'art/film/theme.json','utf8')):null
const range=Array.from({length:END-START},(_,i)=>i+Number(START))
const frames=process.argv.length>2?process.argv.slice(2).flatMap(s=>s.split(',').map(v=>Math.round(Number(v)*rate))):range
const useTitles=REEL==='film'&&process.env.TITLES!=='0'
const linear=process.env.LINEAR==='1'
const useEnding=useTitles&&process.env.DESKTOP!=='0'&&frames.some(i=>(i+.5)/rate>=revealAt)
const desktopDir=process.env.DESKTOP_DIR||'art/film/desktop'
const desktop=useEnding?JSON.parse(await readFile(desktopDir+'/browser.json','utf8')):null
const browser=await launch(process.env.GPU||'gl')
const start=performance.now()
const prefix=String(PORT)
try{
  await mkdir(OUT,{recursive:true})
  const p=await browser.newPage({viewport:{width,height}})
  await p.routeWebSocket('**/*',()=>{})
  if(process.env.CAB_MODEL)await p.route('**/cab.glb',route=>route.fulfill({path:process.env.CAB_MODEL,contentType:'model/gltf-binary'}))
  const errors=[]
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{
    if(m.type()==='error')errors.push(m.text().slice(0,450))
    if(m.type()==='warning'&&!m.text().includes('adapter')&&!m.text().includes('WebGPU is not available'))console.log('renderer',m.text().slice(0,170))
  })
  await p.goto('http://127.0.0.1:'+prefix+'/?qa'+(DOF==='1'?'&film':''))
  await p.waitForFunction(()=>window.circuit,null,{timeout:50000})
  const status=await p.evaluate(async ({samples,width,height,format,reel,palette,useTitles,desktop,desktopDir,linear})=>{
    const {setLens}=await import('/src/play/lens.js')
    const {world}=window.circuit
    if(reel==='film'){
      const {director}=await import('/tools/film/direction.mjs')
      window.direct=director(world,palette)
    }
    if(['orbit','halo','vision'].includes(reel)){
      const {engage,places}=await import('/src/play/guide.js')
      engage(world,places.find(p=>p.cmd===reel),40)
    }
    const {renderer,camera,lens}=world,src=renderer.domElement
    const surface=(options={})=>{
      const c=document.createElement('canvas')
      c.width=width;c.height=height
      return c.getContext('2d',{alpha:false,...options})
    }
    const g=surface()
    const sum=samples>1?surface(linear?{colorSpace:'srgb-linear',colorType:'float16'}:{}):null
    const color=sum?.getContextAttributes()
    if(linear&&sum&&(color?.colorType!=='float16'||color.colorSpace!=='srgb-linear'))throw Error('Linear float accumulation unavailable')
    if(reel==='film'&&!world.cab.root.getObjectByName('CybercabGLB'))throw Error('Missing the cab model')
    const title=useTitles?(await import('/tools/film/titles.mjs')).titles:null
    const {ending,windowGone}=desktop?await import('/tools/film/ending.mjs'):{}
    const pull=desktop?await ending(desktop,'/'+desktopDir+'/'):null
    function halton(j,base){
      let f=1,r=0
      while(j){f/=base;r+=f*(j%base);j=Math.floor(j/base)}
      return r
    }
    const offsets=Array.from({length:samples},(_,i)=>[halton(i+1,2)-.5,halton(i+1,3)-.5])
    const meand=offsets.reduce((a,b)=>[a[0]+b[0]/samples,a[1]+b[1]/samples],[0,0])
    window.recordFrame=(specs)=>{
      const t=(specs[0].t+specs.at(-1).t)/2
      if(!pull||t<windowGone)for(const [j,frame] of specs.entries()){
        const {time,focus,range,blur}=frame
        setLens(camera,frame)
        if(samples>1)camera.setViewOffset(width,height,offsets[j][0]-meand[0],offsets[j][1]-meand[1],width,height)
        lens.focus.value=focus
        lens.range.value=range
        lens.blur.value=blur*width/1920
        window.direct?.(world,frame)
        world.tick(time)
        world.render()
        if(sum){sum.globalAlpha=1/(j+1);sum.drawImage(src,0,0)}
      }
      const footage=sum?.canvas||src
      if(!pull?.(g,footage,t))g.drawImage(footage,0,0)
      title?.(g,t)
      const mime=format==='webp'?'image/webp':format==='png'?'image/png':'image/jpeg'
      return g.canvas.toDataURL(mime,format==='webp'?.875:.989).split(',')[1]
    }
    return {backend:renderer.backend.constructor.name,size:[src.width,src.height],models:Object.keys(world.heroModels||{}),
      accumulation:color?.colorSpace,precision:color?.colorType,samples}
  },{width,height,samples,format:FORMAT,reel:REEL,palette,useTitles,desktop,desktopDir,linear})
  if(status.models.length!==3)throw Error('Missing hero model '+JSON.stringify(status))
  console.log(REEL,status)
  const framespec=i=>Array.from({length:samples},(_,k)=>{
    const dt=((k+.5)/samples-.5)*Number(SHUTTER)
    // Centre the shutter inside a frame. No exposure straddles a cut.
    const t=Math.max(0,(i+dt+.5)/rate)
    return {...sample(REEL,t,rate,width/height),t}
  })
  let count=0
  for(const i of frames){
    const name=OUT+'/'+String(i).padStart(6,'0')+'.'+FORMAT
    if(!FORCE&&await stat(name).catch(()=>false))continue
    const data=await p.evaluate(args=>window.recordFrame(args),framespec(i))
    if(errors.length||!data||data.length<1900)throw Error('Frame '+i+' failed '+errors.join(' | '))
    await writeFile(name+'.partial',Buffer.from(data,'base64'))
    await rename(name+'.partial',name)
    count++
    if(count===1||count%60===0)console.log('Frame',i,'elapsed',((performance.now()-start)*.001).toFixed(1),'s')
  }
  console.log('Captured',count,'frames in',((performance.now()-start)*.001).toFixed(1),'seconds')
}finally{await browser.close()}
