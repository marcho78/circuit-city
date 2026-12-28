import {clamp,mix,mod,smooth,walkHeight} from '../world/layout.js'
import {galleryHeight,onGallery} from '../world/omarchy/plan.js'
import {district} from './pilot.js'

const PI=Math.PI
const damp=(from,to,dt,rate)=>mix(from,to,1-Math.exp(-dt*rate))

function clearance(f,x,z){
  const dx=x-f.x,dz=z-f.z
  if(f.circle)return Math.hypot(dx,dz)-f.w/2
  const u=f.ux===undefined?dx:dx*f.ux+dz*f.uz
  const v=f.ux===undefined?dz:dz*f.ux-dx*f.uz
  return Math.max(Math.abs(u)-f.w/2,Math.abs(v)-f.d/2)
}

// The arm follows the sightline backwards, including the shoulder offset.
// Test actual stationary obstacles, raised decks, and the rail corridor.
// Using the walking boundary here would also block a camera over the water.
export function clearArm(p,dx,dy,dz){
  const length=Math.hypot(dx,dy,dz)
  const steps=Math.ceil(length/.105)
  const local=district(p.x,p.z)
  const solids=p.areas[local.i].solids.filter(f=>
    Math.abs(f.x-local.x)<length+f.w+1&&Math.abs(f.z-local.z)<length+(f.ux!==undefined?f.w:f.d||f.w)+1)
  function gapAt(r){
    const x=p.x+dx*r,z=p.z+dz*r,y=p.floor+1.52+dy*r
    const u=x-local.b.x,v=z-local.b.z
    if(p.floor===galleryHeight)return onGallery(x,z,.17)?Infinity:0
    if(y<walkHeight(x,z)+.27||(y<2&&p.vehicleAt?.(x,z)))return 0
    let gap=y<9.1?Math.max(Math.abs(v)-2.09,Math.abs(u)-42.4):Infinity
    for(const f of solids)gap=Math.min(gap,clearance(f,u,v)-.187)
    return gap
  }
  let reach=1
  for(let i=1;i<=steps;i++){
    const r=i/steps,gap=gapAt(r)
    if(gap<=0){
      // Refine the last interval to keep closeups from stepping by 10 cm.
      let lo=(i-1)/steps,hi=r
      for(let j=0;j<5;j++){
        const mid=(lo+hi)*.5
        if(gapAt(mid)>0)lo=mid
        else hi=mid
      }
      return Math.min(lo,reach)
    }
    // A thin ray can miss the door jamb completely and then lose half
    // its travel in the next frame. Shorten the arm continuously as the
    // sightline nears a corner, with the same hard stop at contact.
    reach=Math.min(reach,r+gap/(.56*r*length))
    if(r>=reach)break
  }
  return reach
}

export function followView(p,aspect,zoom=1){
  const slim=1-smooth(.58,1.4,aspect)
  const pitch=clamp(.265-p.pitch*.93,-.265,1.18)
  const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw)
  const arm=mix(3.83,4.02,slim)*zoom
  const back=arm*Math.cos(pitch),side=mix(.55,.175,slim)*Math.min(zoom,1)
  const dx=back*sin+side*cos,dz=back*cos-side*sin
  const dy=Math.max(-1.06,arm*Math.sin(pitch))
  const reach=clearArm(p,dx,dy,dz)
  const aim=-Math.atan2(dy,back)+.52*Math.max(0,p.pitch-.575)+.57*Math.min(0,p.pitch+1)
  // Frame the shoulders just above centre. This clears the hanging sign
  // at Central and gives the feet room above the controls on tall screens.
  return {dx,dy,dz,arm,reach,aim:aim-mix(.055,.085,slim),fov:mix(63,67,slim)}
}

export function createFollower(avatar){
  let last=null,yaw=0,distance=0,zoom=1,reach=1,blend=1,phase=0
  function hide(){
    avatar.root.visible=false
    last=null
  }
  function update(p,dt,time,aspect,third,reduce){
    const {x,z,floor,generation}=p
    const dx=x-(last?.x??x),dz=z-(last?.z??z),ds=Math.hypot(dx,dz)
    const reset=last?.generation!==generation||ds>1.35
    const speed=reset||dt<=0?0:Math.min(12,ds/dt)
    const slope=speed>.15?clamp((floor-last.floor)/ds,-.27,.27):0
    const first=p.view(time)
    if(reset){
      yaw=p.yaw+PI
      reach=1
      phase=distance=0
    }else if(speed>.085){
      const error=mod(Math.atan2(dx,dz)-yaw+PI,2*PI)-PI
      // Limit the angular speed of a fresh U-turn. Otherwise the first
      // frame spins the whole body by nearly a quarter turn at 30 Hz.
      const turn=dt*11
      yaw+=clamp(error*(1-Math.exp(-dt*15)),-turn,turn)
      distance+=ds
    }
    last={x,z,floor,generation}
    const target=third?1:0
    blend=reduce||reset?target:clamp(blend+dt*(third?3.15:-3.5))
    avatar.root.visible=false
    let view=first
    if(blend>0){
      const q=followView(p,aspect,zoom)
      // Retract immediately to keep the lens outside the wall. Dampen
      // the recovery so a row of columns cannot pump the camera.
      reach=Math.min(q.reach,reduce?q.reach:damp(reach,q.reach,dt,8))
      const weight=smooth(0,1,blend)*smooth(.51,1.1,q.arm*reach),r=reach*weight
      avatar.root.visible=q.arm*r>.72
      view={
        p:[x+r*q.dx,mix(p.eye,floor+1.52,weight)+r*q.dy,z+r*q.dz],
        yaw:p.yaw,pitch:mix(p.pitch,q.aim,weight),fov:mix(first.fov,q.fov,weight),
      }
    }
    // Measure actual displacement, so pushing into a closed door
    // never triggers footsteps or drives a running-in-place animation.
    if(avatar.root.visible){
      phase=avatar.pose({x,z,floor,yaw,speed,distance,dt:reset?0:dt,time,reduce,slope})
    }else{
      phase=mod(phase+speed*dt/Math.max(1.54,speed*.51),1)
    }
    return {view,motion:{speed,phase,floor}}
  }
  return {hide,update,zoomBy(r){zoom=clamp(zoom*r,.57,1.52)}}
}
