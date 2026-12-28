import * as T from 'three/webgpu'
import {pass,uv,vec4,float,mix,smoothstep,vec3,uniform,fog,positionWorld,cameraPosition} from 'three/tsl'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {ao} from 'three/addons/tsl/display/GTAONode.js'
import {dof} from 'three/addons/tsl/display/DepthOfFieldNode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {V,mat,raw,mesh,color,canvas,texture,palette,TAU,PI} from './parts.js'
import {clamp,random,smooth} from '../world/layout.js'
import {illumination} from './illumination.js'

function skyMap() {
  // A warm work lamp and softbox reflections painted in linear light.
  const w=1024,h=512,data=new Float32Array(w*h*4)
  const key=V(-.84,.38,.49).normalize(),edge=V(.83,.29,-.45).normalize(),v=V()
  const c=color(0)
  const sum=(s,k)=>{c.r+=s.r*k;c.g+=s.g*k;c.b+=s.b*k}
  const upper=color('#08142d'),lower=color('#224173'),horizon=color('#627897')
  const bottom=color('#090e1b'),warm=color('#ffba76'),cool=color('#b5e4ff')
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const p=(x/w-.5)*TAU,a=(y/h-.5)*PI
    v.set(Math.cos(a)*Math.cos(p),Math.sin(a),Math.cos(a)*Math.sin(p))
    const sun=Math.max(0,v.dot(key)),blue=Math.max(0,v.dot(edge))
    c.copy(horizon).lerp(lower,smooth(-.04,.28,v.y)).lerp(upper,smooth(.21,.99,v.y))
    c.lerp(bottom,smooth(.03,-.25,v.y)*.95)
    c.multiplyScalar(.83)
    sum(warm,(.56*sun**6+1.65*sun**48+6*sun**620+39*sun**3600))
    sum(cool,blue**81*2+blue**15*.32)
    sum(cool,Math.pow(Math.max(v.y,0),3)*.33)
    const i=(y*w+x)*4
    c.toArray(data,i);data[i+3]=1
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
const sunset=1.97
async function evening(world,env){
  const {scene}=world
  const skies=await new HDRLoader().setDataType(T.FloatType).loadAsync(import.meta.env.BASE_URL+'sky/qwantani-dusk.hdr')
  skies.mapping=T.EquirectangularReflectionMapping
  const {data,width,height}=skies.image
  const tint=[.101,.119,.17]
  for(let i=0;i<data.length;i+=4){
    const lat=Math.floor(i/4/width)/height
    const horizon=smooth(.33,.48,lat)*(1-smooth(.51,.63,lat))
    const p=data[i]*tint[0],dusk=smooth(.18,.54,p)
    const boost=.45+horizon*.38+dusk*.23
    data[i]*=tint[0]*boost
    data[i+1]*=tint[1]*boost
    data[i+2]*=tint[2]*(.31+boost*.68)*(1-dusk*.33)
  }
  scene.background=skies;scene.backgroundBlurriness=0
  scene.backgroundIntensity=.92
  scene.backgroundRotation.y=sunset
  const pixels=env.image.data
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const off=((height-1-y)*width+(x+Math.round(width*sunset/TAU))%width)*4
    const i=(y*width+x)*4
    for(let j=0;j<3;j++)pixels[i+j]=pixels[i+j]*.72+data[off+j]*.81
  }
  env.needsUpdate=true
  env.pmremVersion++
}
function lighting(world) {
  const {scene,quality,hires}=world
  const env=skyMap()
  scene.background=env;scene.environment=env;scene.environmentIntensity=.61
  const mist=world.mist=uniform(.00365)
  const direction=positionWorld.sub(cameraPosition)
  const distance=direction.length()
  const towardSun=direction.normalize().dot(vec3(.19,.04,-.98)).max(0)
  const glow=towardSun.pow(6)
  const under=smoothstep(float(.05),float(.52),direction.y.negate().div(distance))
  const atmosphere=mix(vec3(.044,.068,.126),vec3(.21,.121,.14),glow)
  const skyColor=mix(atmosphere,vec3(.027,.048,.065),under)
  const density=distance.mul(mist)
  scene.fogNode=fog(skyColor,density.mul(density).negate().exp().oneMinus().mul(.94))
  scene.backgroundIntensity=.6;scene.backgroundBlurriness=.07
  const key=new T.DirectionalLight('#ffbd7f',2.85)
  key.castShadow=quality!=='low'
  const size=hires?4096:2048
  key.shadow.mapSize.set(size,size)
  key.shadow.bias=-.0001;key.shadow.normalBias=.048
  const cam=key.shadow.camera
  cam.near=.5;cam.far=1200
  key.shadow.radius=2;key.shadow.intensity=.9
  scene.add(key);scene.add(key.target)
  const sky=new T.HemisphereLight('#b0dbff','#7c6253',.49)
  scene.add(sky)
  const edge=new T.DirectionalLight('#84c6ff',.55);edge.position.set(19,9,-14)
  scene.add(edge)
  const lamp=new T.DirectionalLight('#ffddb3',0)
  lamp.position.set(-4,17,2);scene.add(lamp)
  world.light={key,edge,sky,lamp}
  world.skyReady=evening(world,env).catch(()=>console.info('Using studio skylight'))
}
export function updateShadows(world) {
  const {camera,light,scene}=world,{key}=light
  const y=camera.position.y
  const near=world.inCab?.039:.082+Math.max(0,y-70)*.038
  if(Math.abs(near-camera.near)>.0002){camera.near=near;camera.updateProjectionMatrix()}
  const height=Math.max(0,y-9)
  const h=smooth(0,380,height)
  world.mist.value=.00362/(1+Math.max(0,height-6)*.0094+height**2*.000037)
  light.lamp.intensity=1.55*h*(1-.69*(world.hardware||0))
  scene.environmentIntensity=.61+h*.35
  const sz=world.hires?125:80
  const lock=world.shadowLock
  const range=lock?.[2]??sz+Math.round(h*540/15)*15
  const cam=key.shadow.camera
  if(range!==cam.right){
    cam.left=cam.bottom=-range;cam.right=cam.top=range;cam.updateProjectionMatrix()
  }
  const snap=x=>Math.round(x/8)*8
  const fwd=camera.getWorldDirection(V())
  const focus=key.target.position
  if(lock)focus.set(lock[0],16,lock[1])
  else {
    focus.set(snap(camera.position.x+fwd.x*(23+height*.6)),16,snap(camera.position.z+fwd.z*(23+height*.6)))
    focus.lerp(V(180,0,-144),h)
  }
  key.position.copy(focus).add(V(-460,290,280))
}
async function startRenderer(target,options) {
  const make=forceWebGL=>{
    const renderer=new T.WebGPURenderer({canvas:target,antialias:options.quality!=='low',
      alpha:false,powerPreference:'high-performance',forceWebGL,preserveDrawingBuffer:false})
    if(options.deviceLost){
      const lost=renderer.onDeviceLost.bind(renderer)
      renderer.onDeviceLost=info=>{lost(info);options.deviceLost(info)}
    }
    return renderer
  }
  let renderer=make(!!options.webgl)
  try {
    await renderer.init()
  }catch(error){
    // A new tab can request WebGL while the browser's GPU process is
    // restarting. Only retry a missing context, before building the scene.
    const backend=renderer.backend
    if(options.qa||!backend.isWebGLBackend||backend.gl!==null)throw error
    await backend.dispose()
    await new Promise(resolve=>setTimeout(resolve,450))
    renderer=make(true)
    await renderer.init()
  }
  return renderer
}
export async function createStage(target,options={}) {
  const {quality='high',hires=false}=options
  const renderer=await startRenderer(target,options)
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94
  renderer.shadowMap.enabled=quality!=='low'
  renderer.shadowMap.type=T.PCFShadowMap
  const camera=new T.PerspectiveCamera(58,1,.09,3100)
  const scene=new T.Scene()
  const world={renderer,scene,camera,quality,hires,fans:[],areas:[],trains:[],...palette()}
  lighting(world)
  const pipeline=new T.RenderPipeline(renderer)
  const draw=pass(scene,camera),sceneColor=draw.getTextureNode()
  const ambient=ao(draw.getTextureNode('depth'),null,camera)
  ambient.resolutionScale=hires?.8:.47
  ambient.samples.value=hires?24:10
  ambient.radius.value=1.34;ambient.thickness.value=1.89;ambient.scale.value=1.04
  const focus=uniform(120),range=uniform(96),blur=uniform(2.8)
  const pretty=hires?dof(sceneColor,draw.getViewZNode(),focus,range,blur):sceneColor
  const soft=bloom(pretty,.295,.49,.94)
  const shadow=mix(float(.29),float(1),ambient.getTextureNode().r)
  const light=illumination(world,draw.getTextureNode('depth'),pretty.rgb.mul(shadow).add(soft.rgb))
  const falloff=float(1).sub(smoothstep(float(.2),float(.8),uv().sub(.5).length()).mul(.29))
  pipeline.outputNode=vec4(light.mul(falloff),1)
  const simple=new T.RenderPipeline(renderer)
  simple.outputNode=vec4(illumination(world,draw.getTextureNode('depth'),sceneColor.rgb.add(soft.rgb)).mul(falloff),1)
  Object.assign(world,{lens:{focus,range,blur},ambient,simple})
  const render=()=>{
    updateShadows(world)
    if(world.quality==='low'||world.noPost)renderer.render(scene,camera)
    else if(world.quality==='medium')simple.render()
    else pipeline.render()
  }
  const resize=(w=innerWidth,h=innerHeight,scale=1)=>{
    camera.aspect=w/h;camera.updateProjectionMatrix()
    renderer.setPixelRatio(scale);renderer.setSize(w,h,false)
  }
  let compileQueue=Promise.resolve()
  const precompile=()=>{
    const run=async()=>{
      updateShadows(world)
      const usePass=world.quality!=='low'&&!world.noPost
      if(usePass&&typeof draw?.compileAsync==='function'){
        await draw.compileAsync(renderer)
      }else if(typeof renderer?.compileAsync==='function'){
        await renderer.compileAsync(scene,camera)
      }
    }
    compileQueue=compileQueue.then(run,run).catch(err=>{
      console.warn('Async shader precompile fallback:',err?.message||err)
    })
    return compileQueue
  }
  resize()
  return Object.assign(world,{render,resize,pipeline,soft,precompile})
}
