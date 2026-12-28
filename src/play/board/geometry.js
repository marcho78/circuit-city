import {clamp,nearest,mod} from '../../world/layout.js'

// The projection has a ground scale in CSS pixels per metre and a common
// origin in both layers. Only elevated crowns have perspective parallax.
export const altitude=2240
export function projection(a,rect,state,viewport){
  const {width:w,height:h,left,top}=rect
  const {b}=a
  const pad=Math.min(w*.067,h*.105,48)
  const scale=Math.min((w-2*pad)/b.w,(h-2*pad)/b.d)*state.zoom
  const ox=w*.5+state.panX,oy=h*.5+state.panY
  const u=viewport[0]*.5-left,v=viewport[1]*.5-top
  function bounds(c){
    const k=state.city?altitude/(altitude-(c.print?.y??c.height)):1
    const dx=state.city?c.dx||0:0,dz=state.city?c.dz||0:0
    const x=u+(ox+(c.x+dx)*scale-u)*k,y=v+(oy+(c.z+dz)*scale-v)*k
    return {x,y,w:c.w*scale*k,h:c.d*scale*k}
  }
  function hit(x,y){
    let best=null,score=Infinity
    for(const c of a.parts){
      const p=bounds(c)
      const dx=x-p.x,dy=y-p.y
      if(state.city&&c.print){
        // A tap on a rotated roof mark belongs to that mark, even if a
        // smaller component nearby has a closer centre.
        const {cos,sin,w,d}=c.print,s=p.w/c.w
        if(Math.abs(dx*cos-dy*sin)<=w*s*.5&&Math.abs(dx*sin+dy*cos)<=d*s*.5)return c
      }
      if(Math.abs(dx)>Math.max(p.w*.51,6)||Math.abs(dy)>Math.max(p.h*.51,6))continue
      const radial=Math.hypot(dx,dy)
      if(c.kind==='fan'&&radial>p.w*.53)continue
      const test=radial+.12*Math.sqrt(p.w*p.h)
      if(test<score){score=test;best=c}
    }
    return best
  }
  const pose={p:[b.x+(u-ox)/scale,altitude,b.z+(v-oy)/scale],pitch:-Math.PI/2,
    fov:2*Math.atan(viewport[1]/(2*altitude*scale))*180/Math.PI}
  return {w,h,ox,oy,scale,bounds,hit,pose}
}
export function constrain(a,rect,state){
  state.zoom=clamp(state.zoom,1,14)
  const {scale}=projection(a,rect,state,[rect.width,rect.height])
  const dx=Math.max(0,.59*(a.b.w*scale-rect.width*.87)),dy=Math.max(0,.59*(a.b.d*scale-rect.height*.87))
  state.panX=clamp(state.panX,-dx,dx)
  state.panY=clamp(state.panY,-dy,dy)
  if(state.zoom<=1)state.panX=state.panY=0
}
// Find a clear approach to even a very small component between taller ones.
// Favor a three-quarter angle from the south. Elevate when a nearby roof
// blocks the sight line, keeping enough sky to recognise the whole crown.
export function componentLens(a,c){
  const hand=inspectionAngle(a.b.id,c)
  if(hand){
    const [[x,y,z],[u,v,w]]=hand
    return {x:a.b.x+x,z:a.b.z+z,eye:y,yaw:Math.atan2(x-u,z-w),pitch:Math.atan2(v-y,Math.hypot(x-u,z-w))}
  }
  const x=c.x+(c.dx||0),z=c.z+(c.dz||0)
  const span=clamp(.79*Math.max(c.w,c.d),6,44)
  const top=Math.max(2,c.height)
  const target=top-Math.min(span*.27,top*.15)
  let best
  for(let n=0;n<24;n++){
    const angle=(mod(n*7+1,24)-12)*Math.PI/12
    const dx=Math.sin(angle)*span,dz=Math.cos(angle)*span
    let rise=span*.98+2
    for(let j=2;j<=10;j++){
      const t=j*.1,u=x+dx*t,v=z+dz*t
      for(const p of a.parts){
        if(p===c||p.height<target+rise*t-1.8)continue
        if(Math.abs(u-p.x)>.52*p.w+1||Math.abs(v-p.z)>.52*p.d+1)continue
        rise=Math.max(rise,(p.height+2.2-target)/t)
      }
    }
    const penalty=rise+span*.111*(Math.abs(angle-.47)+.3*Math.abs(angle))
    if(!best||penalty<best.penalty)best={angle,penalty,dx,dz,rise}
  }
  return {x:a.b.x+x+best.dx,z:a.b.z+z+best.dz,yaw:best.angle,
    eye:Math.min(450,target+best.rise),pitch:clamp(-Math.atan2(best.rise,span),-1.44,-.1)}
}
// Embedded devices are best seen under the deck or beside the enclosure.
function inspectionAngle(board,{id,x,z,height}){
  const s=Math.sign(x)
  if(board==='mac'){
    if(id.startsWith('VIA-'))return [[0,3.17,-53.79],[s*6.85,3.09,-55]]
    if(id==='VR W11')return [[-112.88,31.97,-36.72],[x,8.8,z]]
    if(/^C(131|132|141)/.test(id))return [[x+2*s,8.82,z+5.82*(z<-50?-1:1)],[x,1.71,z]]
  }
  if(board==='dgx'){
    if(id==='J 04')return [[-136.43,10.61,58.48],[-132.13,2.12,53.24]]
    if(id==='CMD 01')return [[-5.37,6.92,6.33],[-5.88,6.12,4.25]]
  }
  if(board==='win'&&/^VRM [34]/.test(id))return [[x+s*6.25,14.91,z-16.33],[x,height*.69,z-3.6]]
}
export function flyToPart(pilot,a,part){
  const view=componentLens(a,part)
  pilot.spawn(nearest(a.b.x,a.b.z))
  Object.assign(pilot,view,{fly:true})
}
