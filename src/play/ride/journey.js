import {cabRoute,cabStops,cabLength} from '../../world/cab/route.js'
import {clamp,mix,mod,smooth} from '../../world/layout.js'
export const stopCode=i=>'G0'+(i+1)
export const stopDistrict=i=>i<3?'Omarchy City':'Autonomy Bay'
export const tripLength=(i,j)=>mod(cabStops[j].s-cabStops[i].s,cabLength)
export function nearestCabStop(x,z){
  let best=0,dist=Infinity
  for(const [i,q] of cabStops.entries()){
    const d=Math.hypot(q.x-x,q.z-z)
    if(d<dist){best=i;dist=d}
  }
  return best
}
// Build a distance/time table with finite acceleration, braking, and corner
// speed. The vehicle slows *before* each bend and follows the actual fillet.
// Sampling the table is deterministic, including if a frame is delayed.
export function motion(start,length,entry=0){
  const n=Math.max(2,Math.ceil(length/.44)),ds=length/n
  const speed=new Float64Array(n+1),times=new Float64Array(n+1)
  const longitudinal=2.73,braking=3.16
  speed[0]=entry
  for(let i=1;i<n;i++){
    const p=cabRoute(start+i*ds)
    const cap=p.curvature?5.93:Math.abs(p.x)>103?15.85:11.4
    speed[i]=Math.min(cap,Math.sqrt(speed[i-1]**2+2*longitudinal*ds))
  }
  for(let i=n-1;i>=0;i--)speed[i]=Math.min(speed[i],Math.sqrt(speed[i+1]**2+2*braking*ds))
  for(let i=1;i<=n;i++)times[i]=times[i-1]+2*ds/(speed[i-1]+speed[i])
  function sample(t){
    if(t<=0)return {s:start,speed:speed[0]}
    if(t>=times[n])return {s:start+length,speed:0}
    let lo=0,hi=n
    while(hi>lo+1){
      const mid=(hi+lo)>>1
      if(times[mid]<=t)lo=mid;else hi=mid
    }
    const dt=t-times[lo],v=mix(speed[lo],speed[hi],dt/(times[hi]-times[lo]))
    return {s:start+lo*ds+.5*(v+speed[lo])*dt,speed:v}
  }
  return {start,length,sample,duration:times[n]}
}
export function itinerary(i,j){
  const start=cabStops[i].s
  const approach=motion(start-22.9,22.9,6.45)
  const path=motion(start,tripLength(i,j)||cabLength)
  // A touch of dwell separates the stop, the door motors and departure.
  const close=1.96,open=1.46
  const ready=approach.duration+open,duration=close+path.duration+open
  function pickup(t){
    const pose=approach.sample(t),door=smooth(approach.duration+.23,ready-.1,t)
    return {...pose,door,stop:i,destination:j,arrived:t>=ready,remaining:Math.max(0,ready-t)}
  }
  function travel(t){
    const pose=path.sample(t-close)
    const door=1-smooth(.35,close-.23,t)+smooth(duration-open+.29,duration-.11,t)
    const progress=clamp((pose.s-start)/path.length)
    return {...pose,stop:i,destination:j,door,progress,arrived:t>=duration,
      remaining:Math.max(0,duration-t),distance:Math.max(0,path.length*(1-progress))}
  }
  return {i,j,approach,path,ready,duration,pickup,travel}
}
// Clock Terrace's short pickup mat sits behind the car centre, between the
// call point and C627. Explicit offsets for cameras stay relative to the car.
export function curb(stop,along=stop===0?-1.5:0,right=4.1){
  const {x,z,angle}=cabStops[stop]
  const ca=Math.cos(angle),sa=Math.sin(angle)
  return [x+along*ca+right*sa,z-along*sa+right*ca]
}
export function placeAtCurb(pilot,stop){
  const [x,z]=curb(stop)
  pilot.spawn(0)
  pilot.x=x;pilot.z=z;pilot.floor=0;pilot.eye=1.64
  // Face outwards toward the neighborhood, with the road at your back.
  pilot.yaw=stop<3?Math.PI:0;pilot.pitch=.169
}
// After a guest steps out the car can be watched from the pavement. It
// closes the door, leaves the stop and continues following the loop until
// the next request. Look ahead along the actual bends for pedestrians.
export function emptyCab(i){
  const state={s:cabStops[i].s,speed:0,door:1,stop:i,destination:(i+1)%cabStops.length}
  let elapsed=0
  const step=(dt,pedestrian)=>{
    elapsed+=dt
    state.door=1-smooth(.91,2.22,elapsed)
    let {s,speed}=state
    if(elapsed<2.42)return
    let cap=10.34
    const near=pedestrian&&!pedestrian.fly&&!pedestrian.riding&&pedestrian.floor<1.95
    for(let j=0;j<=27;j+=.75){
      const q=cabRoute(s+j)
      if(q.curvature)cap=Math.min(cap,Math.sqrt(5.65**2+6.24*j))
      if(!near)continue
      const dx=pedestrian.x-q.x,dz=pedestrian.z-q.z
      if(Math.abs(dx)>4||Math.abs(dz)>4)continue
      const c=Math.cos(q.angle),n=Math.sin(q.angle)
      const f=dx*c-dz*n,right=dx*n+dz*c
      if(Math.abs(right)<1.57&&f>=-.04&&f<=2.84){
        const gap=Math.max(0,j+f-3.14)
        cap=Math.min(cap,Math.sqrt(6.4*gap),gap/dt)
      }
    }
    // Brake early. A pedestrian stepping off the curb into the safety
    // envelope also applies an immediate stop.
    speed=Math.min(cap,speed+dt*2.68)
    state.s=s+speed*dt;state.speed=speed
    if(mod(cabStops[state.destination].s-state.s,cabLength)>cabLength-2){
      state.stop=state.destination
      state.destination=(state.destination+1)%cabStops.length
    }
  }
  function contains(x,z){
    const q=cabRoute(state.s),dx=x-q.x,dz=z-q.z
    const c=Math.cos(q.angle),n=Math.sin(q.angle)
    const along=dx*c-dz*n,right=dx*n+dz*c
    if(Math.abs(along)<2.54&&Math.abs(right)<1.28)return true
    // The curb door reaches furthest halfway down. Reserve the full sweep
    // plus a walker's radius until it latches, even if the player backs up.
    return state.door>.001&&along> -1.08&&along<1.56&&right>1.2&&right<2.28
  }
  return {state,contains,advance(dt,pedestrian){
    // Keep the braking envelope stable after long frames.
    while(dt>1e-8){const sub=Math.min(dt,.05);step(sub,pedestrian);dt-=sub}
    return state
  }}
}
export function arrivalLens(stop,elapsed,arrivalTime,aspect,yaw=0,pitch=0,inside=0,remaining=0){
  const t=smooth(.3,arrivalTime+.46,elapsed)
  const phone=1-smooth(.48,1.18,aspect)
  // The curb door swings forward, leaving a clear view from the rear quarter.
  // Keep the orbit inside the call point at x = -3.77.
  const orbit=clamp(-.547+yaw,-.635,.92)
  const radius=4.95+1.39*phone
  const px=mix(.26+1.16*phone,clamp(radius*Math.sin(orbit),-2.69,3.78),
    mix(t,smooth(1.38,arrivalTime+.46,elapsed),phone))
  // At Clock Terrace follow the corner of C627 instead of passing through
  // its terminal. Keep the rear view and widen the lens as the orbit moves in.
  const clearance=stop===0?2.86+.565*(Math.hypot(px,.24)-px):radius
  const depth=Math.min(Math.sqrt(radius*radius-px*px),clearance)
  const pz=mix(2.68,depth,smooth(10.5,3.75,remaining))
  const tight=stop===0?Math.max(0,1-Math.hypot(px,depth)/radius)*smooth(7,2,remaining):0
  const k=smooth(0,1,inside)
  const lean=clamp(yaw,-.62,1.5),elevation=clamp(pitch,-.36,.41)
  const eye=curb(stop,mix(px,.307+lean*.204,k),mix(pz,1.865+.17*phone,k))
  // Use the live distance along the road. A fixed animation loses the hood
  // when the car brakes or follows a bend on its way into the stop.
  const track=-remaining+.44*Math.sin(orbit)*t
  const aim=curb(stop,mix(track,.083-lean*.15,k),-k*.04)
  const h=mix(mix(1.61,1.105+elevation*1.9,t),1.128+elevation*.36,k)
  const y=mix(mix(.81,1.092+.25*tight,t),.792+elevation*.39,k)
  // Fit the car in portrait without backing through the passengers or rail.
  const fit=(width,range)=>2*Math.atan(width/(2*range*Math.max(.31,aspect)))*180/Math.PI
  const exterior=Math.max(mix(49,43.3+98*tight,t)+4*smooth(8,4,remaining)*smooth(0,2,remaining),fit(5.39,radius*(1-tight)))
  const interior=Math.max(51,fit(2.03,2.12))
  return {p:[eye[0],h,eye[1]],look:[aim[0],y,aim[1]],fov:Math.min(103,mix(exterior,interior,k))}
}
export function movingLens(vehicle,s,viewpoint,yaw=0,pitch=0,aspect=1.6){
  const p=cabRoute(s)
  if(viewpoint===0){
    const q=vehicle.view(yaw,pitch)
    if(aspect<.94)q.fov=Math.min(94,q.fov+19)
    return q
  }
  if(viewpoint===1)return cabinLens(p,aspect,yaw,pitch)
  const follow=viewpoint===2
  const back=cabRoute(s+(follow?-7.12:6.85))
  const dx=Math.sin(back.angle),dz=Math.cos(back.angle)
  // At the lowest orbit keep the wide near plane clear of passing sleeves.
  const lateral=clamp(yaw*2+(follow?.76:-.64),-1.21,1.39)
  const rise=clamp(2.74+pitch*2.6,1.08,4.22)
  return {p:[back.x+lateral*dx,rise,back.z+lateral*dz],
    look:[p.x+(follow?1.71:0)*Math.cos(p.angle),.86,p.z-(follow?1.71:0)*Math.sin(p.angle)],fov:aspect<.8?68:follow?54:49}
}

// Looking back from just above the screen, not through the front glass.
// Keep both seat centres equidistant at rest on either side of the loop.
export function cabinLens(p,aspect=1.6,yaw=0,pitch=0){
  const c=Math.cos(p.angle),s=Math.sin(p.angle)
  const point=(x,y,z)=>[p.x+x*c+z*s,y,p.z-x*s+z*c]
  const phone=1-smooth(.5,1.38,aspect)
  const x=.642+.036*phone
  const fov=Math.min(126,Math.max(58,2*Math.atan(1.367/(2*(x+.123)*aspect))*180/Math.PI))
  return {p:point(x,1.067+.043*phone,0),look:point(-.19,.941+.023*phone+clamp(pitch,-.42,.49)*.436,clamp(yaw,-1.5,1.5)*.28),fov}
}
