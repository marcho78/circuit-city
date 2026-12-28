import {CatmullRomCurve3,Vector3,CubicInterpolant} from 'three/webgpu'
import {mix,clamp,smooth,trainAt} from '../../src/world/layout.js'
import {sequence} from '../../src/play/encounters.js'
import {itinerary} from '../../src/play/ride/journey.js'
import {cabRoute} from '../../src/world/cab/route.js'
import {dive,diveDuration} from '../../src/play/lens.js'

export const zero=65
export const cue={port:6.4,vision:10.21,flower:18.485,compute:23.2,halo:25.395,analysis:58.5,contrast:60.75,review:63.5,apply:66,desktop:86}
const lens=(p,look,fov,options={})=>({p,look,fov,...options})
const arc=(...points)=>{
  const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p)))
  return t=>curve.getPoint(clamp(t)).toArray()
}
const eased=(t,start,end,strength=.63)=>{
  const u=clamp((t-start)/(end-start))
  return mix(u,smooth(0,1,u),strength)
}
export const cabTrip=itinerary(4,1)
export const cabAt=t=>t<17.125?cabTrip.pickup(t-13.77+cabTrip.approach.duration):
  {...cabTrip.travel(4.28+t-17.125),passengers:2}
// Give the motherboard two beats, turn sideways during the rise, then
// settle on the crown for the cut to the Starlink uplink.
const introClock=new CubicInterpolant([0,1.7,3.27,4.42,5.6,6.45,7.35,8,8.65],
  [0,1.43,3.11,4.43,5.66,6.86,8.11,8.52,8.11],1,new Float64Array(1))
function overture(t){
  // Travel down the game's CPU sightline. Leave negative space for the
  // opening title, then bring the die underneath the centre of the lens.
  const at=introClock.evaluate(t)[0]
  const {p,target,roll,yaw,fov}=dive(at/diveDuration)
  target[1]+=10.6*smooth(5.74,7.76,t)
  const shift=p[1]*.151*(1-smooth(2.8,5.1,t))
  for(const a of [p,target]){
    a[0]-=shift*Math.cos(yaw)
    a[2]+=shift*Math.sin(yaw)
  }
  return lens(p,target,fov,{roll,ratio:.98,depth:.85,blur:1.11+1.73*(1-smooth(0,1.83,t))})
}
const chasePosition=arc([-161,149,-237],[-160,116,-211],[-146,69,-179],[-132,43,-157],[-113,21,-143])
const bend=arc([-117,41,-22],[-113,38,-4],[-101,33,10],[-82,23,12],[-64,13,7])
const approach=arc([-35.5,3.05,7],[-33,3.92,7.57],[-28,5.78,7.26],[-22.4,7.58,7.12],[-18.39,7.86,6.88])
const outgoing=arc([4,12,17],[-31,34,54],[-96,70,92],[-110,128,179],[-46,248,244],[58,494,392],[82,914,212])
const backLook=arc([1,16,-34],[-5,13,-28],[-4,8,-14],[3,4,4],[52,3,2],[119,0,-44],[152,0,-81])

// Cut times lie on the 24 Hz timeline. Moving the optical center continuously
// between cuts lets a shutter sample both sides of a frame without mixing shots.
export const edits=[
  [0,'Archipelago',overture],
  [8,'Starlink',(t)=>{
    const crest=smooth(10.06,10.97,t)
    return {...sequence('orbit',t-cue.port),depth:mix(1.5,.65,crest),blur:mix(1,1.21,crest)}
  }],
  [11.5,'Vision',(t)=>{
    const k=eased(t,11.5,14)
    const q=cabRoute(cabAt(t).s)
    return lens([q.x-4.2+2.97*k,.74+.03*k,202.51+2.95*k],
      [q.x-.63+.42*k,1.47+1.71*k,195.24],39+18*k,{focus:7+2*k,range:37,blur:.71})
  }],
  [14,'Butterfly',(t)=>{
    const u=eased(t,14,377/24)
    return lens([3.07-.79*u,.81+.21*u,192.02-.16*u],[.21,.91+.29*u,197],31.3+2.7*u,{range:7.2,blur:1.23})
  }],
  [377/24,'Cabin',(t)=>{
    const u=eased(t,377/24,17.125,.46)
    return lens([-.419+.123*u,1.126-.056*u,195.066+.208*u],[-.09,.797,197.065],49.5+1.5*u,{focus:1.985-.14*u,range:2.72,blur:1.48})
  }],
  [17.125,'Passengers',(t)=>{
    // Follow the glance between the seats with a short arc just above
    // the display. Both seats remain in frame through the entire move.
    const u=eased(t,17.125,19.125,.55)
    const q=cabRoute(cabAt(t).s)
    const c=Math.cos(q.angle),s=Math.sin(q.angle),arc=Math.sin(Math.PI*u),z=.221-.436*u
    const point=(x,y,z)=>[q.x+x*c+z*s,y,q.z-x*s+z*c]
    return lens(point(.644+.042*arc,1.102+.018*arc,z),point(-.144,.893+.024*u,z*.218),64-5.5*u,
      {focus:.814,range:1.88,blur:1.17})
  }],
  [19.125,'Memory Gardens',(t)=>{
    const u=eased(t,19.125,21.5)
    return lens([329.54+6.94*u,2.51+2.17*u,61.19+.78*u],[333.1,6.04+.72*u,74],57.8,{range:18,blur:1.32})
  }],
  [21.5,'Silicon Quay',(t)=>{
    const u=eased(t,21.5,24.5,.31)
    return lens([350.7+15.8*u,4.72-2.28*u,-165-32*u],[359.7,13-3*u,-292],57.1,{range:114,roll:-.047+.059*u})
  }],
  [24.5,'Compute',(t)=>{
    const u=eased(t,24.5,27.125,.34)
    return lens([-64+45*u,39+29*u,-267+21*u],[-2+3*u,34-14*u,-340],62,{depth:1.06,blur:1.14})
  }],
  [27.125,'Halo',(t)=>({...sequence('halo',t-cue.halo),depth:1.4,blur:1.08})],
  [29.5,'Current',(t,q)=>{
    const u=eased(t,29.5,33.25,.28)
    return lens(chasePosition(u),[q.x,1,q.z+3],46+8*u,{roll:-.103+.255*u,depth:.6,blur:1.76})
  }],
  [33.25,'Trace',(t,q)=>{
    const k=eased(t,33.25,36,.23)
    return lens([-107-1.88*k,26.27-15*k,q.z-18.43+6.4*k],[q.x,1.5,q.z+2.6],53+11*k,{roll:mix(.19,-.064,k),depth:.89,blur:1.23})
  }],
  [36,'Bend',(t,q)=>{
    const u=eased(t,36,38.5,.31)
    return lens(bend(u),[q.x+2,1.58,q.z+.77*(1-u)],52+8*u,{roll:.122*(1-u),range:28,blur:1.05})
  }],
  [38.5,'Crossing',(t)=>{
    const u=eased(t,38.5,42)
    return lens([-40.17-1.3*u,1.69-.25*u,-3.18-.61*u],[-46,1.19+.28*u,.42],47,{range:12,blur:1.1})
  }],
  [42,'Ascent',(t,q)=>{
    const u=eased(t,42,45.75,.34)
    return lens(approach(u),[q.x+1.81,q.y+1.65,0],65,{roll:.033-.08*u,range:28,blur:.85})
  }],
  [45.75,'Doors',(t,q)=>{
    // Track the moving car from the yellow line, far enough from the
    // bellows to keep the standing passenger visible through the glass.
    const u=eased(t,45.75,47.25,.51)
    const x=q.x-.693+.177*u
    return lens([x,6.41+.16*u,3.48-.72*u],[q.x+1.79-.55*u,6.66+.15*u,-1.6],56+4*u,{focus:3.5-.79*u,range:11+3*u,blur:.92-.1*u})
  }],
  [47.25,'Platform',(t)=>{
    const u=eased(t,47.25,51,.5)
    const opening=smooth(47.25,48.48,t)
    return lens([-.516+.26*u-.574*opening,6.57-.03*u,2.76+3.76*u],[1.24+2.13*u+1.56*opening,6.81+.43*u-1.67*Math.sin(Math.PI*u),-1.6],60+5*u,{focus:2.71+6.64*u,range:14,blur:.82})
  }],
  [51,'Request',(t)=>{
    const k=eased(t,51,58.5),u=smooth(52.85,55.88,t),v=eased(t,51,52.85,.83)
    return lens([-.83+.96*k,6.54+.21*u,6.52-2.46*k],[4.93-.74*v-4.19*u,7.24+.09*v+11.27*u,-1.6-4.5*v-20.71*u],65-3.5*v-5.2*u,{focus:9.35-1.65*v+25.6*u,range:14+10*v+21*u,blur:.82+.04*v})
  }],
  [58.5,'Studio',(t)=>{
    const k=eased(t,58.5,67.5,.49),u=smooth(65.95,68.1,t)
    return lens([2.3-4.56*k-4*u,16.32+2.97*k+3.08*u,-4.23-1.17*k+5.34*u],[0,19,-26.81],36.2-1.1*k+6*u,{range:28,blur:1.2})
  }],
  [67.5,'Wave',(t)=>{
    const u=eased(t,67.5,71.5,.4)
    return lens([-33-91*u,47+91*u,25+61*u],[-1.5,19-u*13,-23+11*u],56+7*u,{roll:.128-.22*u,depth:1.48,blur:1.17})
  }],
  [71.5,'Board',(t)=>{
    const u=eased(t,71.5,73.25,.57)
    return lens([4.3+1.09*u,6.83,7.11+.94*u],[5.59,7.2,3.62],47+5*u,{range:10,blur:.96})
  }],
  [73.25,'Return',(t)=>{
    const u=eased(t,73.25,75.5)
    return lens([1.55+1.78*u,6.58,2.97+.39*u],[-10.4+10.2*u,6.43,0],57.8,{focus:12-u*8,range:26,blur:1.04})
  }],
  [75.5,'Carriage',(t)=>{
    const u=eased(t,75.5,78.5)
    return lens([-6.85+.36*u,6.52,-.32-.04*u],[-1.58,6.35,-.83-2.41*u],64,{focus:4.1,range:12,blur:.78})
  }],
  [78.5,'Pullback',(t)=>{
    const u=eased(t,78.5,86,.61)
    return lens(outgoing(u),backLook(u),55-4*u,{roll:.244*u,ratio:.97,depth:.76,blur:1.24})
  }],
  [86,'Desktop',(t)=>lens(outgoing(1),backLook(1),51,{roll:.244,depth:.76,blur:1.24})]
]
export function story(t){
  const index=edits.findLastIndex(([start])=>t>=start)
  const time=t+zero
  const [,shot,move]=edits[index]
  const v=move(t,trainAt(time))
  const d=Math.hypot(...v.look.map((x,j)=>x-v.p[j]))
  const dir=v.look.map((x,j)=>(x-v.p[j])/d)
  const lock=shade(shot,v)
  return {p:v.p,look:v.look,fov:v.fov,roll:v.roll||0,time,shot,index,dir,lock,
    focus:v.focus??d*(v.ratio||1),range:v.range??d*(v.depth||1.5),blur:v.blur??1}
}
// Stable coverage per composition. The near camera in a moving setup can
// then keep the same light-space texel alignment for the entire shot.
function shade(shot,v){
  const areas={
    'Archipelago':[170,-60,623],'Starlink':[310,167,296],
    'Vision':[0,189,127],'Butterfly':[0,195,115],'Cabin':[0,195,115],'Passengers':[-20,195,127],'Memory Gardens':[333,61,133],
    'Silicon Quay':[360,-261,175],'Compute':[0,-315,176],'Halo':[0,-135,137],
    'Current':[-42,-202,242],'Trace':[-72,-70,188],'Bend':[-85,-14,152],
    'Pullback':[174,-71,601],'Desktop':[174,-71,601],
  }
  return areas[shot]||[0,-14,161]
}
