import {addRouting} from './routing.js'
import * as T from 'three/webgpu'
import {canvas,texture,mat,mesh,TAU,ring} from '../render/parts.js'
import {random,boardMounts} from './layout.js'

function route(ctx,pts,width,ink){
  ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.beginPath()
  for(const p of pts)ctx.lineTo(...p)
  ctx.stroke()
}
function rect(ctx,x,z,w,d,color){
  ctx.fillStyle=color
  ctx.fillRect(x-w/2,z-d/2,w,d)
}
function via(ctx,x,z,r=0.34,gold=true){
  ctx.fillStyle=gold?'#e9b965':'#90b8ac'
  ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.fill()
  ctx.fillStyle='#081418';ctx.beginPath();ctx.arc(x,z,r*.65,0,TAU);ctx.fill()
}
function text(ctx,s,x,z,h,c,rot=0,align='center'){
  ctx.save();ctx.translate(x,z);ctx.rotate(rot);ctx.fillStyle=c
  ctx.font='bold '+h+'px "IBM Plex Mono",monospace';ctx.textAlign=align
  ctx.textBaseline='middle';ctx.fillText(s,0,0);ctx.restore()
}
function softFootprint(ctx,x,z,w,d,strength=.7,r=4) {
  // Layered contact falloff, generated once per board.
  for(let k=1;k<=12;k++) {
    const s=k*r/12
    ctx.fillStyle='rgba(0,5,10,'+(strength*(14-k)/64)+')'
    ctx.beginPath();ctx.roundRect(x-w/2-s,z-d/2-s,w+2*s,d+2*s,s);ctx.fill()
  }
}
function street(ctx,b,x,z,len,rot,w=8.8) {
  ctx.save();ctx.translate(x,z);ctx.rotate(rot)
  rect(ctx,0,0,len,w,b.ink+'ef')
  for(const sign of [-1,1]) {
    const v=sign*w*.5
    rect(ctx,0,v,len,.18,'#b5975e')
    rect(ctx,0,v-sign*.34,len,.09,'#fbe3a8')
    rect(ctx,0,v+sign*.36,len,.12,'#a86f3d')
    for(let p=-len/2+1;p<len/2;p+=3){
      rect(ctx,p,sign*.27,1.95,.1,'#b3dfdd9c')
      rect(ctx,p,0,.8,.075,'#dfaa46')
      rect(ctx,p,v-sign*.9,.05,1,'#d9f4e890')
      if(Math.floor(p)%3===0)via(ctx,p,v+sign*.67,.2)
    }
  }
  ctx.restore()
}
function traces(ctx,b,rng) {
  const {w,d}=b
  ctx.lineJoin='round'
  // Parallel 45-degree routing. Each net travels through a dog-leg to its pad.
  const density=b.id==='halo'?.21:b.id==='fsd'||b.id==='orbit'?.65:1
  for(let row=0;row<210*density;row++){
    const n=2+Math.floor(rng()*9),pitch=.48+rng()*.49
    const a=5+rng()*33,c=4+rng()*20,ext=4+rng()*34
    ctx.save()
    ctx.translate((rng()-.5)*w,(rng()-.5)*d)
    ctx.rotate(Math.floor(rng()*4)*TAU/4)
    const silk=rng(),ink=silk>.91?'#da994f':silk>.73?'#a7e6c43a':'#a7e6c420'
    for(let i=0;i<n;i++){
      const y=i*pitch,u=a+i*pitch*.414
      const pts=[[0,y],[u,y],[u+c,c+y],[u+ext+c,c+y]]
      route(ctx,pts,pitch*.86,'#03101770')
      route(ctx,pts,pitch*.47,ink)
      if(silk>.76) {
        via(ctx,0,y,pitch*.36)
        via(ctx,u+ext+c,c+y,pitch*.37,silk>.89)
      }
    }
    ctx.restore()
  }
  for(let j=0;j<130*density;j++){
    const x=(rng()-.5)*w,z=(rng()-.5)*d
    const a=rng()>.8
    if(a)text(ctx,'R'+Math.round(rng()*2900),x,z,1.34,'#deefe3ab',0,'left')
    else for(let i=0;i<6;i++)for(let k=0;k<4;k++)via(ctx,x+i*.64,z+k*.64,.21,rng()>.86)
  }
}
function drawLegends(ctx,b,footprints) {
  const {w,d}=b
  const silk='#c8e2d6'
  ctx.lineJoin='bevel'
  const outline=b.polygon.map(([u,v])=>[u*.984,v*.978])
  route(ctx,[...outline,outline[0]],.28,silk)
  if(b.id==='halo'){
    text(ctx,'AMD   /   RYZEN AI HALO',-20,-20,1.59,silk)
    text(ctx,'C I R C U I T    C I T Y     •     05',20,20,1.04,silk)
  }else{
    text(ctx,b.hardware.toUpperCase()+'    /    '+b.zone,0,-d/2+7,4.7,silk)
    text(ctx,'C I R C U I T    C I T Y    •    '+b.id.toUpperCase()+'     REV 01',0,d/2-11.7,2.12,silk)
    text(ctx,'VCC   +   5V      GND  /  01',-w/2+7,30,2,silk,-TAU/4)
  }
  for(const side of [-1,1]) {
    const x=side*(w/2-4)
    const count=Math.min(5,Math.floor((d/2-9)/11))
    for(let j=-count;j<=count;j++){
      for(let k=0;k<7;k++) rect(ctx,x,j*11+k-3,b.id==='halo'?2.8:3.6,.47,'#ffd894')
    }
  }
  for(const f of footprints) {
    const {x,z,w,d,label}=f
    softFootprint(ctx,x,z,w,d,f.strength??.76,f.margin??4)
    if(!label)continue
    const rw=w/2+1,rd=d/2+1
    ctx.strokeStyle=silk;ctx.lineWidth=.14
    ctx.strokeRect(x-rw,z-rd,rw*2,rd*2)
    text(ctx,label,x-rw,z+rd+1.23,Math.min(1.74,w/2),silk,0,'left')
    rect(ctx,x-rw-.56,z-rd+1,.4,2,silk)
    via(ctx,x-rw+.45,z-rd+.46,.31)
  }
}
let sharedGrainBase=null
const sharedGrainBySize=new Map()
function boardGrain(w,d){
  if(!sharedGrainBase){
    const rng=random(2049)
    const grain=canvas(512,512,(ct,gw,gh)=>{
      const im=ct.createImageData(gw,gh),data=im.data
      for(let i=0;i<data.length;i+=4){
        const n=132+Math.floor((rng()+rng()-1)*73)
        data[i]=n;data[i+1]=n;data[i+2]=n;data[i+3]=255
      }
      ct.putImageData(im,0,0)
      for(let i=0;i<600;i++){
        const x=rng()*gw,y=rng()*gh
        route(ct,[[x,y],[x+rng()*100,y+rng()*5]],.4,'#1418185b')
      }
    })
    sharedGrainBase=texture(grain,false)
    sharedGrainBase.name='PCB_grain'
    sharedGrainBase.wrapS=sharedGrainBase.wrapT=T.RepeatWrapping
  }
  const key=w+'x'+d
  let micro=sharedGrainBySize.get(key)
  if(!micro){
    micro=sharedGrainBySize.size?sharedGrainBase.clone():sharedGrainBase
    micro.repeat.set(w/15,d/15)
    micro.needsUpdate=true
    sharedGrainBySize.set(key,micro)
  }
  return micro
}
function boardTexture(b,footprints,res) {
  const {w,d}=b,rng=random(b.seed)
  const c=canvas(res,res),ctx=c.getContext('2d')
  ctx.scale(res/w,res/d);ctx.translate(w/2,d/2)
  ctx.fillStyle=b.mask;ctx.fillRect(-w/2,-d/2,w,d)
  traces(ctx,b,rng)
  if(b.id==='fsd'){
    for(const x of [-104,104])street(ctx,b,x,-d/4,d/2,TAU/4,11.4)
    street(ctx,b,0,1,w,0,11.4)
  }else if(b.id==='orbit'){
    street(ctx,b,0,0,d,TAU/4,10)
    street(ctx,b,0,-8,w,0,10)
  }else if(b.id!=='halo'){
    for(const x of [-104,0,104]) street(ctx,b,x,0,d,TAU/4,x?7.8:9.6)
    for(const z of [0,44,-17]) street(ctx,b,0,z,w,0,z===0?15.5:8)
  }
  drawLegends(ctx,b,footprints)
  // Printed pedestrian crossing and platform approaches.
  if(b.id==='om'){
    for(let j=-6;j<=6;j++)rect(ctx,-44.6,j*.68,3.8,.36,'#ffe6bb')
    for(const s of [-1,1]) {
      rect(ctx,-44.6,s*5.2,4.9,.35,'#eaa941')
      text(ctx,'LOOK',-44.6,s*6.16,1,'#f1eecc',s===1?0:Math.PI)
    }
  }
  // Shared etched grain repeats over each board's unique circuit network.
  const map=texture(c,true,8),micro=boardGrain(w,d)
  map.name='PCB_'+b.id
  const material=mat('Solder mask '+b.id,{map,metal:.42,rough:.79,roughnessMap:micro,bumpMap:micro,bumpScale:.028})
  return material
}
export function addSubstrate(world,area) {
  const {b,root,footprints}=area,{w,d}=b
  const shape=new T.Shape(b.polygon.map(([x,z])=>new T.Vector2(x,-z)))
  const edge=new T.ExtrudeGeometry(shape,{depth:3.6,bevelThickness:.1,bevelSize:.12,bevelSegments:2})
  edge.rotateX(-Math.PI/2)
  mesh(root,edge,mat('FR4 '+b.id,{base:b.ink,metal:.23}),0,-3.71,0)
  const top=new T.ShapeGeometry(shape)
  const {position,uv}=top.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/w+.5,position.getY(i)/d+.5)
  top.rotateX(-Math.PI/2)
  const size=world.hires?4096:world.quality==='low'?1024:world.quality==='medium'?1536:2048
  const m=boardTexture(b,footprints,size*(b.id==='halo'?.5:1))
  const surface=mesh(root,top,m,0,0,0,false)
  area.boardPrint=m.map.image
  surface.name='Main board '+b.id
  addRouting(world,area,surface)
  const rim=area.main
  for(let i=0;i<b.polygon.length;i++){
    const [x,z]=b.polygon[i],[u,v]=b.polygon[(i+1)%b.polygon.length]
    for(const y of [-.42,-.65,-1.81,-2.89])rim.beam('copper','#e5aa66',[x,y,z],[u,y,v],.125,.41)
  }
  for(const [x,z,r] of boardMounts(b)){
    // Hex spacer with a turned shoulder, mounting nut and precisely inset head.
    const h=r/5.05
    rim.cyl('copper','#d59442',x,-19.3,z,r*.88,26.4,hex)
    rim.cyl('chrome','#c7945c',x,-19.6,z,r*.58,31.9)
    for(const [y,sign] of [[-6.1,1],[-32.5,-1]]){
      rim.put(cone,'copper','#e1ae64',x,y+sign*.31,z,1.76*r,.62,1.76*r,0,sign<0?Math.PI:0)
      rim.cyl('copper','#a46636',x,y+sign*.89,z,r*.632,.55)
      rim.cyl('copper','#e8b05f',x,y+sign*1.61,z,r*.885,.92,hex)
    }
    rim.cyl('rubber','#0f1c23',x,-35.02,z,r*1.09,.87)
    for(const [y,radius,color] of [[-34.52,.964,'#d69139'],[-34.75,1.02,'#956028'],[-3.84,.955,'#be7c3c']]){
      rim.cyl('copper',color,x,y,z,r*radius,.22)
    }
    rim.cyl('copper','#ffbf54',x,.076*h,z,r,.17*h,'drum')
    rim.cyl('rubber','#19252a',x,.18*h,z,r*.762,.36*h,'drum')
    rim.cyl('chrome','#9a9a92',x,.43*h,z,r*.644,.58*h,'drum')
    for(const angle of [0,TAU/4])rim.box('rubber','#1a1f1f',x,.738*h,z,4.4*h,.101*h,.97*h,angle+.64)
    ring(root,world.m.chrome,x,.67*h,z,3.14*h,.075*h,40)
  }
}
const hex=new T.CylinderGeometry(.5,.5,1,6)
const cone=new T.CylinderGeometry(.366,.5,1,6)
