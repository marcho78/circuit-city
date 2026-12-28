import {signals} from './camera.mjs'
import {cabAt,zero} from '../film/story.mjs'
import {PLATFORM} from '../../src/world/layout.js'
import {setLens} from '../../src/play/lens.js'

// Mirror actual interactions using the same entry points as the City guide.
// Cues are fired once at absolute times so individual frames can be recaptured.
export function director(world,palette){
  const {areas,cab,avatar}=world
  areas[1].bloomMemory(zero+signals.petals)
  areas[2].activateLab(zero+signals.sound,'sound')
  areas[2].activateLab(zero+signals.light,'light')
  areas[3].dispatchCompute(zero+signals.compute)
  world.halo.activateHalo(zero+signals.halo)
  world.fsd.triggerVision(zero+signals.vision)
  world.orbit.linkOrbit(zero+signals.orbit)
  let prev,preview,applied=false
  return f=>{
    const {t,time,avatar:player}=f
    const w=world
    w.shadowLock=f.lock
    w.hardwareEnabled=!!f.hardware
    w.arriving=!!f.arrive
    w.inCab=f.shotRef==='Passengers'||!!f.cockpit
    cab.root.visible=f.cab!=null||(f.base>=11.5&&f.base<19.125)
    if(cab.root.visible)cab.update({...f.cab??cabAt(f.base),time})
    if(f.cockpit){
      const {p,yaw,pitch}=cab.view(...f.cockpit)
      setLens(w.camera,{p,yaw,pitch,fov:f.fov})
    }else setLens(w.camera,f)
    avatar.root.visible=!!player
    if(player){
      const dt=prev?.shot===f.shot?Math.max(0,t-prev.t):0
      avatar.pose({...player,time,dt})
      avatar.pack.glow.value=.43+.23*Math.cos(t*4*Math.PI)
      avatar.pack.update(time)
    }
    prev=f
    const stage=t<signals.analysis||t>171.5?null:t<signals.contrast?'analysis':
      t<signals.review?'contrast':t<signals.apply?'review':'approved'
    if(stage!==preview){
      preview=stage
      w.preview=stage?{stage,palette,audit:palette.audit,swatches:palette.sampledSwatches}:null
    }
    if(t>=signals.apply){
      if(!applied){
        w.apply(palette,0,PLATFORM,7.8,zero+66)
        w.applied=palette;applied=true
      }
      w.wave.running=true
    }else if(applied){
      w.apply(null,0,0,0,time,true);w.applied=null;applied=false
    }
    w.tick(time)
  }
}
