// Lenses for the playable city's guided tour. No district has a stand-in.
// Distances in metres. The only coordinate conversions are local to board
// origins and the off-axis camera on the moving cars.
import {CubicInterpolant} from 'three/webgpu'
import {allBoards,clamp,smooth,mix,walkHeight,trainAt} from '../../src/world/layout.js'
import {sequence} from '../../src/play/encounters.js'
import {story,cabTrip,zero} from '../film/story.mjs'
import {cabRoute} from '../../src/world/cab/route.js'

export const length=180, rate=24
const degrees=Math.PI/180
export const signals={
  petals:52.48,sound:69.1,light:73.38,compute:91.2,halo:105.25,vision:116.55,
  orbit:144,analysis:158.5,contrast:161,review:163.5,apply:166,
}
const point=(d,[x,y,z])=>[allBoards[d].x+x,y,allBoards[d].z+z]
const blend=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k))
const ease=(u,s=.52)=>mix(u,smooth(0,1,u),s)
function spline(keys){
  const n=keys[0].length-1
  if(keys.find(k=>k.length!==n+1))throw new Error('Incomplete camera key')
  const c=new CubicInterpolant(keys.map(k=>k[0]),keys.flatMap(k=>k.slice(1)),n,new Float64Array(n))
  return t=>Array.from(c.evaluate(t))
}
// Opening, including a true optical zoom into U001 before the city rises.
// [t, target, yaw, downward tilt, range, field height, roll, extra portrait height]
const approach=spline([
  [0,    -37,0,-65,    6,78.3,1106,922, 7.6,1.61],
  [1.75, -43,0,-51,    1,79.7,930,759, 6.6,1.76],
  [3.35, -41,0,-16,   -5,77.2,561,418, 4.1,1.67],
  [4.6,  -15,2,-26,  -11,72.8,414,227, 2.2,1.69],
  [5.65,  -3,4,-42,  -14,69.3,372,163, 1.5,2.14],
  [6.7,    0,6,-40,  -17,65.3,363,102,  .3,2.54],
  [7.8,    0,6,-39,  -22,60.7,351, 53, -.7,1.76],
  [8.55,   0,8,-39,  -25,55.4,326, 53,-1.3,1.7],
  [9.63,   0,17,-38, -23,44.5,243, 69,-1.9,1.65],
  [10.71,  0,29,-37, -17,30.3,148, 88,-1.7,1.51],
  [11.7,   0,33,-37, -11,16.1,97,  96,-1.3,1.41],
  [12.69,  0,34,-37,  -7, 5.9,77,  91,-.7,1.33],
  [14.17,  0,34.5,-37,  -3,-3.1,64,  85,-.1,1.29],
])
function glass(d,[x,y,z,heading,tilt,distance,h,roll,vScale],tall){
  const yaw=heading*degrees,a=tilt*degrees
  const planar=distance*Math.cos(a),look=point(d,[x,y,z])
  const p=[look[0]+Math.sin(yaw)*planar,y+distance*Math.sin(a),look[2]+Math.cos(yaw)*planar]
  return {p,look,fov:Math.atan(h*(tall?vScale:1)/distance/2)*2/degrees,roll:roll*degrees,
    hardware:true,arrive:true,range:Math.max(h*1.32,46),blur:1.2}
}
function intoCity({t,tall}){
  const v=approach(t)
  if(tall){
    const k=1-smooth(2.2,4.95,t)
    v[0]+=k*209
    v[2]+=k*38
  }else{
    v[0]-=v[6]*.133*(1-smooth(1.21,4.2,t))
  }
  return {...glass(0,v,tall),lock:[123,-50,530]}
}
function line(p0,p1,to0,to1,fov,options={}){
  return ({k,d,tall})=>{
    const [f0,f1]=Array.isArray(fov)?fov:[fov,fov]
    const {vf=20,roll=[0,0],...rest}=options
    return {p:point(d,blend(p0,p1,k)),look:point(d,blend(to0,to1,k)),
      fov:mix(f0,f1,k)+(tall?vf:0),roll:mix(roll[0],roll[1],k)*degrees,...rest}
  }
}
function forward(x,z,yaw,speed,cam,aim,fov,options={}){
  return ({d,s,k,tall})=>{
    const a=yaw*degrees,X=Math.sin(a),Z=Math.cos(a),distance=s*speed
    const cx=x+X*distance,cz=z+Z*distance
    const [wx,,wz]=point(d,[cx,0,cz])
    const floor=options.floor??walkHeight(wx,wz)
    const forward=walkHeight(wx+X*.15,wz+Z*.15)
    const slope=options.floor?0:(forward-floor)/.15
    const rel=(pair)=>{
      const [l,h,f]=blend(...pair,k)
      return point(d,[cx+X*f-Z*l,floor+h,cz+Z*f+X*l])
    }
    return {p:rel(cam),look:rel(aim),fov:fov+(tall?options.vf??12:0),
      focus:options.focus,range:options.range??19,blur:options.blur??.89,
      avatar:{x:wx,z:wz,yaw:a,floor,speed,distance,slope},time:options.start!=null?options.start+s:undefined}
  }
}
function film(a,b,vertical=17){
  return ({u,tall})=>{
    const base=mix(a,b,u)
    const v=story(base)
    if(tall)v.fov+=vertical
    return {...v,base,shotRef:v.shot}
  }
}
const blocks=[]
function take(at,name,d,move){blocks.push({at,name,d,move})}
take(0,'Between the fans',0,intoCity)
take(14,'Omarchy Central',0,ctx=>ctx.tall?
  forward(-.2,8.1,180,0,[[.31,1.55,-6.32],[.15,1.3,-4.6]],[[.09,2.32,2.6],[0,2.83,2.47]],88,{start:121.2,vf:3})(ctx):
  forward(-.2,8.1,180,0,[[1.37,1.45,-4.26],[.52,1.47,-2.92]],[[.06,2.1,2.9],[0,2.15,2.3]],62,{start:121.2,vf:15})(ctx))
take(16.25,'Copper streets',0,forward(-18.2,43.6, -90,3.6,[[.08,1.53,-2.16],[.46,1.55,-2.88]],[[.1,1.36,1.2],[.2,1.73,1.9]],59,{vf:13,start:116}))
take(19,'Diagnostics',0,line([-27.4,2.6,47.3],[-33.65,1.77,43.1],[-33,3.26,36.7],[-33,2.83,36.93],[58,55],{vf:25}))
take(26.25,'Departures',0,line([25.87,2.5,46.7],[32.27,1.86,43.18],[33,3.31,37.1],[33,2.89,37.1],[56,54],{vf:25}))
take(30.875,'Tower lobby',0,line([.3,2.11,-26.14],[-.62,2.15,-29.97],[.08,2.62,-34.33],[.07,2.13,-34],[58,58],{vf:23,range:10}))
take(32.5,'Sky Gallery',0,forward(.81,-29.1,0,0,[[-8.42,4.48,7.56],[-4.82,2.93,5.02]],[[0,.73,-.76],[0,1,-.41]],49,{floor:49.62,vf:17}))
take(34.375,'Amber Line',0,({s,tall,k})=>{
  const time=106.85+s*1.13,q=trainAt(time)
  return {p:[4-14*k,51.56+1.3*k,-27.52+9*k],look:[q.x,2.75+1.56*k,0],time,fov:(tall?46:36)-6*k,roll:-.052+.08*k,arrive:true}
})
take(36.75,'Alight',0,film(45.75,47.25,16))
take(38.25,'Next stop',0,(ctx)=>{
  const v=film(75.52,77.87,13)(ctx)
  if(ctx.tall){v.look[2]-=2.8;v.look[1]-=.12;v.fov-=6}
  return v
})
// Match the height-dependent transitions used by the live scene. The loop
// goes from the actual board outline to a readable IC, eases up into a
// skyline and lands at a precise metre above the public space. Heights of
// the board and packages are never changed by the lens.
function drops(keys){
  const interpolate=spline(keys)
  return ({u,d,tall})=>glass(d,interpolate(u),tall)
}
take(40,'A pair of processors',1,drops([
  [0,    5,0,-10, -11,78,534,341,-11,1.89],
  [.2,   5,2,-37,   0,72,407,187, -6,1.94],
  [.39,  0,5,-57,  17,63,349, 87, -1,2.31],
  [.49,  0,6,-59,  24,59,346, 83,  1,2.34],
  [.64,  0,16,-59, 29,44,224,101,  4,2.04],
  [.81, -1,25,-55, 19,23,131,111,  2,1.91],
  [1,   -1,24,-50,  2,-3, 84, 86, -1,1.78],
]))
take(47.875,'Windows Promenade',1,line([40.25,2.15,-15.3],[26.5,1.72,-21.4],[14,9.42,-45],[8,10,-52],[64,61],{vf:12}))
take(49.625,'Into the Glasshouse',1,forward(-26.9,48.68,0,2.2,[[.8,1.45,-6.25],[-.31,1.56,-3.86]],[[0,3.84,2.15],[0,2.6,2.3]],67,{vf:21,start:107}))
take(52,'Petal wave',1,line([-30.46,2.43,61.24],[-24.1,5.38,62.84],[-26.9,6.25,74],[-26.9,5.93,74],[60,54],{vf:29,range:18,blur:1.19}))
take(55.75,'Pollen',1,line([-21.4,8.66,69.1],[-25.05,12.9,71.7],[-26.9,5.98,74],[-26.9,5.33,74],69,{vf:18,range:15,roll:[-4,3]}))
take(57.375,'Memory banks',1,line([102,32,-16],[83.9,45,-23],[78,17,-44],[65,24,-60],[50,50],{vf:28,roll:[2.8,-2],arrive:true}))

take(60,'Apple silicon',2,drops([
  [0,    0,0, -6,  12,82,427,247, 9,2.1],
  [.18, -2,3,-31,   1,76,367,115, 5,2.1],
  [.36,  0,5,-54, -15,69,336, 47, 1,1.96],
  [.47,  0,5,-55, -24,64,323, 44, 0,1.96],
  [.64,  0,14,-53,-38,46,218, 67,-3,1.82],
  [.87,  0,23,-50,-39,21,118, 91,-2,1.61],
  [1,    0,20,-47,-31, 8, 91, 86, 0,1.48],
]))
take(65,'Silicon Quay',2,line([-7,4.2,118],[7.1,2.29,85],[0,11,-14],[0,9,-6],[59,55],{vf:20,range:114,roll:[-2,1.2]}))
take(67.25,'The walnut gallery',2,line([-60.3,1.78,43.66],[-61.1,1.66,33.58],[-61,3.5,26],[-61,2.32,26.71],[61,54],{vf:39,range:17}))
take(69.5,'Sound Lab',2,ctx=>ctx.tall?
  line([-58.96,1.44,33.29],[-61.17,2.26,32.81],[-61.94,2.85,26.18],[-61.26,2.86,26.18],[99,98],{vf:0,range:12,roll:[1,-2]})(ctx):
  line([-59.16,1.38,32.54],[-61.08,2.22,31.95],[-62.11,2.12,26.6],[-61.13,2.78,26.01],[59,56],{range:12,roll:[1,-2]})(ctx))
take(71.125,'Acoustic dome',2,line([-55.9,20.1,48.73],[-65,22.56,43.7],[-65.4,12,25.64],[-65.4,12,25.64],[50,51],{vf:32,arrive:true}))
take(72.75,'Light Room',2,line([59.26,1.76,43.78],[60.21,1.74,33.1],[60,3.38,26],[60,2.41,26.56],[60,55],{vf:41,range:18}))
take(74.875,'Refraction',2,ctx=>ctx.tall?
  line([62.09,1.53,33.44],[58.67,2.32,32.72],[59.21,2.75,26.18],[59.89,2.91,26.18],[99,101],{vf:0,range:13,roll:[-1.6,1.25]})(ctx):
  line([61.84,1.45,32.55],[59.33,1.99,32.09],[60.14,2.25,26],[60.38,2.86,26.1],[66,59],{range:13})(ctx))
take(76.75,'Aperture',2,line([78.3,19.5,47.8],[56.22,37.11,31.5],[64.9,11.11,25.64],[64.9,11.8,25.64],[56,47],{vf:27,roll:[5,-3],arrive:true}))

take(80,'Explore the board',3,drops([
  [0,    2,0, 3,    -3,82,521,323,-7,1.93],
  [.28,  0,1,-13,    3,78,408,213,-3,1.92],
  [.44,-20,5,-56,   10,75,335, 89,-2,1.94],
  [.52,-24.4,7,-69, 15,71,319, 58, 1,1.93],
  [.61,-24.4,9,-69, 23,62,315, 58, 2,1.93],
  [.73,-24.4,24,-69,33,48,238, 85, 5,1.58],
  [.9,-24.4,42,-66, 25,25,129,126, 2,1.45],
  [1, -23,39,-66,   16,11, 88,108, 0,1.33],
]))
take(89.875,'Under the arch',3,ctx=>ctx.tall?
  forward(-1.8,-7.43,180,3.6,[[-.64,1.45,-3.52],[.3,1.49,-3.89]],[[.46,2.27,1.37],[.66,2.53,1.7]],86)(ctx):
  forward(-1.8,-7.43,180,3.6,[[-1.1,1.27,-3.26],[.3,1.49,-3.12]],[[0,2.28,1.37],[0,2.51,1.5]],68)(ctx))
take(91.75,'Compute Exchange',3,({t,aspect})=>({...sequence('compute',t-signals.compute,false,aspect),blur:.91}))
take(93.5,'The workload',3,line([-72,42,25],[-14,73,-4],[-6,35,-52],[2,20,-53],[62,60],{vf:28,range:144,roll:[-4,2]}))
take(96.75,'Through the fins',3,line([35,111,101],[10,137,40],[0,29,0],[0,22,0],[73,85],{vf:21,roll:[-6,1.4],arrive:true}))

take(98.375,'The smallest board',4,drops([
  [0,    -4,0,-19,    3,83,399,112, 1,.91],
  [.10,  -3,1,-12,    2,80,361, 82, 1,1.02],
  [.20,  -2,2,-7,     1,76,329, 65, 2,1.12],
  [.32,  -.5,3,-5,    1,73,326, 47, 2,1.33],
  [.4,    0,3, -4,   -4,70,324, 41, 1,1.46],
  [.49,   0,4, -4,  -13,65,304, 42,-1,1.51],
  [.7,    0,7, -4,  -33,47,168, 51,-4,1.55],
  [.9,    0,8, -3,  -30,23, 59, 42,-2,1.69],
  [1,     0,8, -3,  -21, 8, 37, 33, 0,1.79],
]))
take(103.25,'Halo Pavilion',4,forward(.12,13.15,180,2.2,[[.53,1.25,-3.5],[-.47,1.19,-2.99]],[[0,2.47,1.6],[0,2.83,1.11]],68,{vf:16}))
take(105.25,'Under the crown',4,line([-3.43,1.79,4.9],[-.78,1.54,1.55],[0,8.28,-3],[.1,11.94,-3],[77,91],{vf:12,range:25,roll:[-3,3]}))
take(107.125,'Sixteen fins',4,line([4,27.98,31.9],[21,25.51,25.5],[0,6.83,-3],[0,8.92,-3],[56,48],{vf:29,roll:[2,-3]}))
take(110.125,'Core',4,line([1.71,2.31,13.4],[-3.64,2.76,11.3],[0,6.9,-2.88],[0,8.18,-3],[65,73],{vf:17}))
take(112,'FSD',5,drops([
  [0,  -2,0,-2,      7,78,407,205,7,2.42],
  [.19,-2,3,-22,    10,73,346,120,3,2.32],
  [.4,  0,5,-35.39,  5,68,329, 62,1,2.49],
  [.51, 0,6,-35.39, -3,63,309, 63,0,2.47],
  [.74, 0,17,-32,  -17,42,184, 82,-3,2.19],
  [.93, 0,21,-31,  -18,15, 82, 68,-2,2.24],
  [1,   0,18,-31,  -15, 7, 66, 61,-1,2.32],
]))
take(116.75,'Vision Plaza',5,({t,tall})=>{
  const v=sequence('vision',t-signals.vision)
  if(tall){
    v.fov+=26
    v.p[2]+=13
    v.look[1]+=5
  }
  return v
})
take(119.875,'In sync',5,line([32,26,21],[6.51,43,17],[0,23,-36],[0,22,-36],[56,62],{vf:39,roll:[5,-3],arrive:true}))
take(121.625,'Gold Loop',5,line([-7,2.73,4.21],[3.13,1.75,7.54],[2,6,29],[-3.5,5,27],[57,56],{vf:22}))
take(124.5,'Pickup',5,ctx=>{
  const v=film(11.5,14,26)(ctx)
  if(ctx.tall){
    const q=cabRoute(cabTrip.pickup(v.base-13.77+cabTrip.approach.duration).s)
    v.p=[q.x-5.5+3*ctx.k,.76+.09*ctx.k,203.6+.86*ctx.k]
    v.look=[q.x-.1,1.98+.29*ctx.k,197]
    v.fov=66
  }
  return v
})
take(127,'Butterfly door',5,ctx=>{
  const v=film(14,377/24,31)(ctx)
  if(ctx.tall){v.p[0]+=.59;v.p[2]-=1.71}
  return v
})
take(128.625,'Two seats',5,film(377/24,17.125,26))
take(130.5,'Passengers',5,(ctx)=>{
  const v=film(17.125,19.125,0)(ctx)
  if(ctx.tall){
    const a=ctx.k
    v.p[0]-=.117
    v.p[2]=197-.076+.152*a
    v.look[2]=197-.007+.014*a
    v.fov=95
  }
  return v
})
function car(t,firstPerson=false){
  return {...cabTrip.travel(t),passengers:2,firstPerson}
}
take(132.875,'The route',5,({s,tall,k})=>({
  p:[0,1.15,0],look:[0,1,4],cockpit:[(tall?-.19:.13)-.12*k,-.065+.081*k],
  fov:tall?87:64,cab:car(6.28+s,true),time:84.125+s,range:8.2,focus:1.2,blur:.53
}))
take(134.75,'Gold crossing',5,({s,tall,k})=>{
  const cab=car(14.54+s),p=cabRoute(cab.s)
  return {cab,time:93+s,p:[p.x-11+4*k,3.13+2*k,p.z-8-4*k],
    look:[p.x,1.48,p.z-1.7],fov:tall?55:38,range:23,roll:.051-.04*k,lock:[-102,146,154]}
})

take(136.5,'SpaceX AI',6,drops([
  [0,   -5,0,0,    -4,81,456,221,-6,2.25],
  [.24, 25,2,19,    3,76,350, 88,-3,2.16],
  [.39, 31,4,26,   12,70,325, 55, 0,1.97],
  [.51, 31,6,26,   26,62,310, 58, 2,1.92],
  [.71, 24,16,23,  49,40,187, 81, 4,1.83],
  [.93, 10,20,20,  68,21,114,105, 3,1.66],
  [1,    5,21,20,  71,14,100,101, 2,1.63],
]))
const exchangeWalk=forward(.35,-47.12,0,2.2,[[-1.46,1.42,-3.74],[.5,1.66,-3.03]],[[0,1.9,2.86],[0,2.22,2.86]],60,{vf:13})
function port(ctx){
  const sec=ctx.t-signals.orbit
  const lock=[310,167,296]
  const flight=sequence('orbit',Math.max(0,sec),false,ctx.aspect)
  const v={...flight,lock,range:Math.max(62,Math.abs(flight.p[1]-flight.look[1])),blur:1.04}
  if(sec>=1)return v
  // Rise past the courier's shoulder. Keep the avatar in the live scene
  // until the camera is both higher than and ahead of the courier.
  const s=ctx.t-141.875
  const walk=exchangeWalk({...ctx,s,k:ease(clamp(s/2.125))})
  if(sec<=-.79)return {...walk,lock}
  const k=smooth(-.57,.45,sec)
  const length=a=>Math.hypot(...a.look.map((x,i)=>x-a.p[i]))
  const near=length(walk),far=length(v)
  const dist=mix(near,far,k),p=blend(walk.p,v.p,k)
  p[1]+=.96*smooth(-.79,.2,sec)*(1-smooth(.18,.81,sec))
  const dir=a=>a.look.map((x,i)=>(x-a.p[i])/length(a))
  const aim=blend(dir(walk),dir(v),k)
  return {p,look:aim.map((x,i)=>p[i]+dist*x),lock,fov:mix(walk.fov,v.fov,k),
    roll:(v.roll||0)*k,range:mix(walk.range,v.range,k),blur:mix(walk.blur,v.blur,k),avatar:walk.avatar}
}
take(141.875,'Orbital Exchange',6,port)
take(145,'Uplink',6,port)
// Stay with the same live signal as the lens climbs above its first two
// satellites. Start at the last incoming tangent instead of cutting across
// the circuit to a second camera. The high angle clears all seven boards.
const follow=3593/24
take(follow,'All seven',6,({s,u,tall,aspect})=>{
  const t0=follow-signals.orbit
  const pose=sequence('orbit',t0,false,aspect)
  const prev=sequence('orbit',t0-.001,false,aspect)
  const span=154-follow
  const lift=u+.7*u*u*(1-u)
  const crane=(a,b,end,speed)=>a.map((v,i)=>{
    const start=(v-b[i])*1000
    return mix(v,end[i],lift*lift*(3-2*lift))+span*lift*(1-lift)*((1-lift)*start-lift*speed[i])
  })
  const p=crane(pose.p,prev.p,tall?[211,688,182]:[166,438,456],tall?[-23,14,-18]:[-44,15,12])
  const look=crane(pose.look,prev.look,tall?[184,8,-49]:[169,8,42],[11,-4,6])
  const elapsed=.39*s+.61*.553*(1-Math.exp(-s/.553))
  const k=smooth(0,1,lift)
  return {p,look,roll:mix(pose.roll,-.029,k),fov:mix(pose.fov,tall?91:62,k),
    time:zero+follow+elapsed,lock:blend([310,167,296],[163,-74,601],k),range:mix(112.4,485,k),blur:mix(1.04,.9,k)}
})
take(154,'Make a theme',0,forward(0,50.5,0,0,[[1.77,1.54,-4.18],[.68,1.53,-2.82]],[[.47,2.33,4.8],[0,2.14,4.94]],59,{vf:17,floor:.026}))
take(156.125,'Home view',0,(ctx)=>{
  const v=film(53.81,58.5,13)(ctx)
  if(ctx.tall){v.look[1]=18.25;v.fov=83}
  return v
})
take(158.5,'Theme Studio',0,(ctx)=>{
  const v=film(58.5,67.5,0)(ctx)
  if(ctx.tall){v.p[2]+=9;v.fov=69.5}
  else{v.look[1]-=.85;v.fov+=3.2}
  return v
})
take(167.5,'A different city',0,ctx=>({...film(67.5,71.5,24)(ctx),arrive:true}))
take(171.5,'Cobalt Night',0,film(83.75,85.94,28))
take(175.75,'Invitation',0,({tall,k})=>{
  const target=tall?mix(151,172,k):mix(-124,-37-.133*922,k)
  const v=glass(0,[target,0,tall?-27:-65,10-4*k,76+2.3*k,922+184*k,753+169*k,4.3+3.3*k,1.61],tall)
  return {...v,lock:[123,-50,530]}
})
export const cuts=blocks
export function cameraAt(t,aspect=16/9){
  const index=blocks.findLastIndex(b=>b.at<=t)
  const shot=blocks[index],tall=aspect<1
  const {d,move,name,at}=shot,end=blocks[index+1]?.at??length
  const s=t-at,u=clamp(s/(end-at)),k=ease(u)
  const v=move({t,tall,u,k,s,d,at,end,aspect})
  const dist=Math.hypot(...v.look.map((x,i)=>x-v.p[i])),b=allBoards[d]
  return {...v,t,shot:name,index,d,at,end,time:v.time??zero+t,
    lock:v.lock??[b.x,b.z,d===4?103:178],roll:v.roll??0,focus:v.focus??dist,
    range:v.range??dist*1.43,blur:v.blur??1.06}
}
export function frameAt(i,aspect,shutter=0){
  return cameraAt((i+.5+shutter)/rate,aspect)
}
