import * as T from 'three/webgpu'
import {mix,clamp,smooth} from '../world/layout.js'
import {beamPoint,satellite} from '../world/orbital.js'
import {computeLens} from './lens.js'

const curves=new Map()
function curve(name,t,...p){
  let c=curves.get(name)
  if(!c){
    c=new T.CatmullRomCurve3(p.map(v=>new T.Vector3(...v)))
    curves.set(name,c)
  }
  return c.getPoint(clamp(t)).toArray()
}
function halo(t,reduce){
  if(t<1.15&&!reduce){
    const k=smooth(-.15,1.44,t)
    return {p:[0,1.64+.81*k,-127-1.87*k],look:[0,8+1.71*k,-141],fov:69}
  }
  const k=reduce?.5:smooth(1.05,7.99,t)
  return {p:[5+14*k,28-2*k,-106-6*k],look:[0,6.91,-141],fov:59-3*k}
}
function vision(t,reduce){
  const u=reduce?.28:smooth(0,8,t),v=Math.sin(Math.PI*u)
  return {p:[-8.2+16.4*u,2.34+1.78*v,204.34+3.3*v],look:[0,12+4.4*v,174],fov:72-4*v}
}
function orbit(t,reduce){
  if(reduce)return {p:[636,363,409],look:[211,94,6],fov:61}
  if(t<5.74){
    // Begin the turn above the receiver while the camera is still rising.
    // Both the crane and the following orbit have live, overlapping paths.
    const arc=smooth(3.79,4.69,t),cross=smooth(4,5.92,t)
    const high=curve('orbit-cross',cross,[355,188,189],[326,220,207],[285,254,236])
    const far=curve('orbit-aim',cross,[305,144,153],[231,143,108],[147,139,34])
    const k=smooth(-.18,2.88,t)
    const approach=curve('port-track',k,[360,1.64,159],[359,9,172],[351,18,184],[341,26,199])
    const panel=curve('port-look',k,[355,14,225],[374,15,229],[358,15,215],[334,24,224])
    // Wind back a little before launch. Give the crane a run-up so the
    // first light leaving the antenna is one continuous rack and tilt.
    const rise=smooth(1.92,2.76,t)
    const lift=curve('lift',clamp((t-2.07)/2.65),[348,12,183],[343,35,180],[341,69,177],[349,105,184],[354,155,186],[337,207,199])
    const p=approach.map((v,j)=>mix(mix(v,lift[j],rise),high[j],arc))
    const follow=smooth(2.09,2.58,t)
    const u=clamp((t-2.6)/1.59)
    // Smooth the kink in elevation when the packet leaves its emitter.
    const dt=t+.022-2.6
    const lead=dt<-.08?0:dt>.08?dt:(dt+.08)**2/.32
    // Ease the sightline off the packet before the beam changes direction.
    const remaining=1.5-lead
    const trail=remaining>=.38?remaining:remaining<=-.38?0:(remaining+.38)**2/1.52
    const hit=beamPoint(4.1-trail)
    const look=panel.map((v,j)=>mix(mix(v,hit[j],follow),far[j],smooth(3.87,4.76,t)))
    return {p,look,roll:mix(-.105*Math.sin(u*Math.PI),.082,arc),fov:mix(mix(mix(69,65,k),61,rise),60,arc)}
  }
  if(t<7.75){
    const u=smooth(5.29,8.45,t)
    return {p:[-180+254*u,441-28*u,340+42*u],look:[211,77,-69],roll:.105-.17*u,fov:62}
  }
  if(t<9.48){
    const k=smooth(7.45,9.7,t)
    const end=satellite(5,t)
    return {p:curve('return',k,[395,231,-197],[469,205,-20],[392,113,123]),
      look:beamPoint(t).map((v,j)=>mix(v,end[j],.19+.76*k)),fov:66,roll:-.072*(1-k)}
  }
  const u=smooth(9.34,11,t)
  return {p:[360-4*(1-u),1.64+13*(1-u),159+23*(1-u)],look:[349+6*u,17-3*u,225],fov:69}
}
const directs={halo,vision,orbit,compute:computeLens}
export function hasSequence(id){return !!directs[id]}
export function sequence(id,t,reduce=false,aspect=1.6){
  const pose=directs[id](t,reduce)
  if(aspect<1.2)pose.fov=Math.min(102,pose.fov+42*(1.2-aspect))
  return pose
}
