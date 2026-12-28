import '@fontsource/barlow-condensed/latin-800.css'
import './styles/app.css'
import {createStage} from './render/stage.js'
import {buildCity} from './world/city.js'
import {preferences,gameEngine,setupHUD} from './play/game.js'
import {setLens,opening,dive} from './play/lens.js'
import {STOP} from './world/layout.js'
import {createAvatar} from './world/avatar/player.js'
import {createPack} from './world/avatar/pack.js'
const params=new URLSearchParams(location.search)
const ui=setupHUD()
const options={qa:params.has('qa')&&import.meta.env.DEV,hires:params.has('film')&&import.meta.env.DEV,webgl:params.has('webgl')}
const settings=preferences()
const fallback=innerWidth<800?'medium':'high'
options.quality=options.qa?params.get('q')||'high':settings.quality==='auto'?fallback:settings.quality
let game,failed=false
function graphicsFailure(webgpu){
  if(failed)return
  failed=true
  const url=new URL(location.href)
  const retry=webgpu&&!options.webgl
  if(retry)url.searchParams.set('webgl','1')
  // During startup no input is at risk. One reload frees the lost device's
  // allocations and gets a fresh canvas that can accept a WebGL context.
  if(retry&&(!game||game.mode==='home'||game.mode==='dive')){
    location.replace(url)
    return
  }
  // Never discard a Studio draft, an active trip or a playing movie on a
  // forced refresh. Let the visitor decide when to restart the 3D session.
  game?.interrupt()
  ui.mode('loading')
  const boot=document.querySelector('#boot')
  boot.classList.add('interrupted')
  boot.querySelector('i').hidden=true
  boot.querySelector('#loading').textContent=game?'The graphics connection was lost. Your saved settings are safe.':'3D unavailable. Enable graphics acceleration and try again.'
  const recovery=boot.querySelector('#retry')
  recovery.href=url.href
  recovery.textContent=retry?'Restart in WebGL 2':'Retry city'
  recovery.hidden=false
  boot.querySelector('#watch').hidden=false
}
if(!options.qa)options.deviceLost=info=>graphicsFailure(info.api==='WebGPU')
async function main(){
  // Most direction signs are drawn to a texture just once. Have every
  // weight they use ready before building the scene, including the DGX gate.
  const faces={'Barlow Condensed':[600,700,800],'IBM Plex Mono':[400,500,600],'Space Grotesk':[400,500,600,700]}
  const fonts=Promise.allSettled([document.fonts.load('400 36px "Omarchy Emblem"','\ue900'),
    ...Object.entries(faces).flatMap(([name,weights])=>
      weights.map(weight=>document.fonts.load(weight+' 30px "'+name+'"','Circuit City · 01')))])
  const world=await createStage(document.querySelector('#view'),options)
  await fonts
  if(failed)return
  buildCity(world)
  const avatar=world.avatar=createAvatar(world)
  avatar.pack=createPack(avatar.mount,world)
  const {camera}=world
  function pose(p=[97,100,113],look=[0,0,-24],fov=58,time=1,roll=0){
    setLens(camera,{p,look,fov,roll})
    world.tick(time);world.render()
  }
  const assets=Promise.all([world.ready,world.skyReady,world.cabReady])
  if(!options.qa){
    document.querySelector('#loading').textContent='Lighting the skyline…'
    // The title crop misses most boards. Compile the wide view while the
    // models arrive so the first moving frame does not link them on demand.
    setLens(camera,dive(0))
    world.tick(10)
    const firstCompile=world.precompile()
    await Promise.all([assets,firstCompile])
    if(failed)return
    // The tram and its skinned passengers only exist at street level. Stage
    // a boarding scene before the real descent, then restore the title pose.
    setLens(camera,{...dive(.93),fov:88})
    avatar.pose({x:0,z:7.75,floor:4.9,yaw:Math.PI,time:STOP-.25,dt:0})
    avatar.root.visible=true
    world.tick(STOP-.25)
    await world.precompile()
    avatar.root.visible=false
    setLens(camera,opening(camera,0))
    world.idleSignal=.5
    world.tick(10)
    await world.precompile()
    world.idleSignal=null
  }else{
    await assets
  }
  if(failed)return
  game=gameEngine(world,settings,ui,options)
  if(options.qa){ui.mode('hidden');pose()}
  if(import.meta.env.DEV)window.circuit={world,pose,game}
}
main().catch(e=>{
  console.error(e)
  graphicsFailure(false)
})
