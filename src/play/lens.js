import * as T from 'three/webgpu'
import {clamp,mix,smooth,allBoards as boards} from '../world/layout.js'
import {V} from '../render/parts.js'

export function setLens(camera,v){
  camera.position.fromArray(v.p)
  if(v.look){camera.lookAt(...v.look);if(v.roll)camera.rotateZ(v.roll)}
  else camera.rotation.set(v.pitch||0,v.yaw||0,v.roll||0,'YXZ')
  if(v.fov&&Math.abs(v.fov-camera.fov)>.0001){
    camera.fov=v.fov;camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
}
// Keep the full notched outline, both fans, and the contact edge in the
// clear area beside the wordmark. A tall screen puts the board above it.
export function opening(camera,time){
  const aspect=camera.aspect,t=time*.115,drift=3*Math.sin(t)
  if(aspect<.98){
    const span=368/aspect
    const d=span/1.23,offset=span*.202
    return {p:[-11+drift,d*.98,offset+d*.2],look:[0,0,offset],fov:63,roll:-.087}
  }
  const span=Math.max(276,564/aspect),d=span/.91
  const x=-span*aspect*.178
  return {p:[x+9+drift,d*.957+Math.cos(t)*3,94+d*.046],look:[x,0,-4],roll:.135,fov:49}
}
export function mapLens(camera,map){
  const a=map.angle,h=map.height,aspect=camera.aspect
  const wide=Math.max(1,1.39/aspect)
  const dist=map.zoom*Math.max(861,994/aspect)
  return {p:[165+Math.sin(a)*dist*Math.cos(h),dist*Math.sin(h),-80+Math.cos(a)*dist*Math.cos(h)],look:[165,0,-80],fov:50}
}
export function floatLabels(camera,buttons) {
  const w=innerWidth,h=innerHeight
  const short=h<520,top=short?78:107,bottom=h-(short?72:105)
  const chips=buttons.map((btn,i)=>{
    const b=boards[i],pt=V(b.x,10,b.z).project(camera)
    const u=(pt.x*.5+.5)*w,v=(.5-pt.y*.5)*h
    const hw=btn.offsetWidth*.5,hh=btn.offsetHeight*.5
    return {btn,hw,hh,u,v,x:u,y:v-hh-20}
  })
  function bound(q){
    q.x=clamp(q.x,q.hw+8,w-q.hw-8)
    q.y=clamp(q.y,top+q.hh,bottom-q.hh)
  }
  chips.forEach(bound)
  // Separate neighbouring labels while preserving the projected pin positions.
  for(let k=0;k<26;k++){
    let free=true
    for(let i=0;i<chips.length;i++)for(let j=0;j<i;j++){
      const a=chips[i],b=chips[j]
      const dx=a.x-b.x,dy=a.y-b.y
      const x=a.hw+b.hw+10-Math.abs(dx),y=a.hh+b.hh+9-Math.abs(dy)
      if(x<=0||y<=0)continue
      free=false
      if(x<y||Math.abs(dy)<8){
        const d=(Math.sign(dx)||1)*(x*.5+.12);a.x+=d;b.x-=d
      }else{
        const d=(Math.sign(dy)||1)*(y*.5+.12);a.y+=d;b.y-=d
      }
      bound(a);bound(b)
    }
    if(free)break
  }
  for(const {btn,x,y,hw,hh,u,v} of chips) {
    const dx=u-x,dy=v-y
    const line=Math.hypot(dx,dy)
    const cut=1/Math.max(.0001,Math.abs(dx)/hw,Math.abs(dy)/hh)
    btn.style.left=x+'px';btn.style.top=y+hh+'px'
    btn.style.setProperty('--pin-start',Math.min(line,line*cut)+'px')
    btn.style.setProperty('--pin-end',line+'px')
    btn.style.setProperty('--pin-angle',Math.atan2(dy,dx)+'rad')
  }
}
// One continuous move. The first two beats establish the seven boards and
// then the Dell. The centre CPU stays near the optical axis while it grows
// into Omarchy Tower. The last metre depends on the player's chosen view.
export const diveDuration=12
const keys=[
  // seconds   target X,Y,Z     yaw, down angle, range, vertical field, roll
  [0,     159,0,-70,  .05,1.390, 994,49,.135],
  [1.26,  122,0,-51, -.03,1.407, 797,49,.108],
  [2.77,   21,0,-10, -.12,1.373, 466,48,.083],
  [3.84,    0,1,-12, -.18,1.223, 339,48,.048],
  [4.95,   -2,5,-29, -.29, .963, 262,49,.013],
  [6.15,    0,14,-36,-.34, .742, 181,53,-.025],
  [7.25,    0,22,-36,-.25, .502, 116,57,-.026],
  [8.30,    0,24,-36,-.14, .244,  76,60,-.018],
  [9.15,    0,22,-36,-.057,-.040,60,62,-.007],
  [10.10,   0,19,-36,-.014,-.165,54,64,-.003],
  [11.0,    0,18,-38, 0,-.221, 50.7,67,0],
  [12,      0,18.477,-39,0,-.25,48.25,69,0],
  // Mirror the penultimate position beyond the playable interval. The
  // cubic's final tangent is then exactly zero when control changes hands.
  [13,      0,18,-38, 0,-.221, 50.7,67,0]
]
const move=new T.CubicInterpolant(keys.map(q=>q[0]),keys.flatMap(q=>q.slice(1)),8,new Float64Array(8))
move.settings={endingStart:T.ZeroSlopeEnding,endingEnd:T.ZeroSlopeEnding}
export function dive(t,aspect=16/9,end){
  const at=clamp(t)*diveDuration
  const [x,y,z,yaw,angle,range,lens,roll]=move.evaluate(at)
  const narrow=clamp((1.28-aspect)/.83)
  const extra=narrow*(1-smooth(2.5,6.35,at))
  const d=range*(1+extra*.30)
  const fov=lens+(1-smooth(6.5,10.6,at))*narrow*18
  const back=d*Math.cos(angle)
  const p=[x+back*Math.sin(yaw),y+d*Math.sin(angle),z+back*Math.cos(yaw)]
  const v={p,yaw,pitch:-angle,roll,fov,target:[x,y,z]}
  if(!end||at<9.33)return v
  const blend=smooth(9.33,12,at)
  const stop=[0,18.477-Math.sin(.25)*48.25,-39+Math.cos(.25)*48.25]
  for(let i=0;i<3;i++)p[i]+=(end.p[i]-stop[i])*blend
  return {p,yaw,pitch:v.pitch+(end.pitch-.25)*blend,roll,fov:fov+(end.fov-69)*blend}
}

// Place the exchange camera beyond the line. A tram can occupy the entire
// view from the console during a run. Movement or a drag hands control back.
export function computeLens(seconds,reduced=false){
  const t=clamp(seconds/8)
  if(reduced)return {p:[-44,35,-266],look:[-4,31,-340],fov:66}
  if(seconds<2.38){
    const u=smooth(-.42,2.75,seconds)
    return {p:[-.8+.92*u,1.79+.38*u,-294.89-2.3*u],look:[0,8.9+9*u,-324.8],fov:65}
  }
  const u=smooth(.08,1.14,t)
  return {p:[-58+45*u,39+33*u,-266+23*u],look:[-3+u*6,34-14*u,-340],fov:62}
}
