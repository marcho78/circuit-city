import {cue,cabAt,zero} from './story.mjs'
import {PLATFORM,schedule} from '../../src/world/layout.js'
import {generateThemeFromSamples,sampleCanvas} from '../../src/studio/palette.js'

export function themeFor(frame,canvas){
  const samples=sampleCanvas(canvas)
  const departures=schedule(frame.time,0)
  return generateThemeFromSamples({samples,departures,location:'Omarchy Central'})
}
export function director(world,palette){
  world.orbit.linkOrbit(zero+cue.port)
  world.areas[1].bloomMemory(zero+cue.flower)
  world.areas[3].dispatchCompute(zero+cue.compute)
  world.halo.activateHalo(zero+cue.halo)
  world.fsd.triggerVision(zero+cue.vision)
  let state,lit=false
  // The film uses the same local analysis and numeric contrast correction
  // as Theme Studio. Reuse the saved sampling result to permit random access.
  return (w,frame)=>{
    const {t,time}=frame
    w.shadowLock=frame.lock
    w.hardwareEnabled=frame.shot==='Archipelago'||frame.shot==='Pullback'||frame.shot==='Desktop'
    w.arriving=frame.shot==='Archipelago'
    w.inCab=frame.shot==='Passengers'
    w.cab.root.visible=t>=11.5&&t<19.125
    if(w.cab.root.visible)w.cab.update({...cabAt(t),time})
    const stage=t<cue.analysis||t>71?null:t<cue.contrast?'analysis':t<cue.review?'contrast':t<cue.apply?'review':'approved'
    if(stage!==state){
      state=stage
      world.preview=stage&&palette?{stage,palette,audit:palette.audit,swatches:palette.sampledSwatches}:null
    }
    if(t>=cue.apply&&palette){
      if(!lit){
        w.apply(palette,0,PLATFORM,7.8,zero+cue.apply)
        w.applied=palette;lit=true
      }
      w.wave.running=true
    }else if(lit){
      w.apply(null,0,0,0,time,true);w.applied=null;lit=false
    }
  }
}
