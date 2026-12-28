import {viaduct,pulses,markerLenses} from './viaduct.js'
import {bridges} from './links.js'
import {crossingSignals} from './stoplight.js'
import station from '../../art/claude/out/station_collision.json' with {type:'json'}
import * as T from 'three/webgpu'
import {PLATFORM,TRACK,pathAt,circuit,trainAt,random} from './layout.js'
import {PI,Batch,mat,mesh,group,canvas,texture,plane} from '../render/parts.js'

const black='#111a23',coal='#26333a',al='#8a9aa3',pale='#ddd9c6',brass='#e4ae58',yellow='#ffb94c',white='#fbfff6'
function strip(world,pts,material,width,offset=0,y=0,height=0){
  const g=new T.BufferGeometry(),p=[],uv=[],idx=[]
  for(let i=0;i<pts.length;i++) {
    const a=pts[i],dx=Math.sin(a.angle),dz=Math.cos(a.angle)
    const put=(o,h,u)=>{p.push(a.x+dx*o,a.y+y+h,a.z+dz*o);uv.push(i/4,u)}
    put(offset+width/2,0,1);put(offset-width/2,0,0)
    if(height){
      put(offset+width/2,-height,1);put(offset-width/2,-height,0)
    }
    const n=i*(height?4:2)
    if(i===0)continue
    const j=n-(height?4:2)
    idx.push(j,n,j+1,n,n+1,j+1)
    if(height)idx.push(j,j+2,n,n,j+2,n+2,j+1,n+1,j+3,n+1,n+3,j+3,j+2,j+3,n+2,n+2,j+3,n+3)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
  return mesh(world.scene,g,material,0,0,0,false)
}
function railway(world){
  const {m}=world,pts=[],N=Math.ceil(circuit/1.32)
  for(let i=0;i<=N;i++)pts.push(pathAt(i/N*circuit))
  const sleepers=new Batch(world.scene,m,'Insulators & ribbon ramp supports')
  strip(world,pts,mat('Track bed',{base:'#2b3338',rough:.48}),4.06,0,-.108,.38)
  const metal=mat('Track copper',{base:'#fab262',rough:.21,metal:.77})
  const guard=mat('Rail steel',{base:'#c7b89e',rough:.26,metal:.78})
  for(const s of [-1,1]) {
    strip(world,pts,metal,.42,1.64*s,-.029,.16)
    strip(world,pts,m.secondary,.113,1.62*s,.018)
    strip(world,pts,guard,.153,.86*s,0,.084)
    strip(world,pts,m.accent,.057,1.14*s,-.027)
  }
  const piers=[],marker=markerLenses(sleepers)
  for(let i=0;i<N;i++){
    const {x,y,z,angle,slope}=pts[i]
    sleepers.box('chip','#4c5354',x,y-.106,z,.33,.084,3.14,angle,slope)
    if(i%3===0&&y>.8)piers.push(pts[i])
    if(i%5===0)marker(x,y,z,angle,slope)
  }
  sleepers.flush(false)
  return viaduct(world,piers)
}
function tiles(){
  const map=texture(canvas(2048,512,(c,w,h)=>{
    c.fillStyle='#293a46';c.fillRect(0,0,w,h)
    const rng=random(137)
    for(let i=0;i<32;i++)for(let j=0;j<8;j++) {
      const x=i*64,z=j*64,v=Math.round(47+18*rng())
      c.fillStyle='rgb('+v+','+(v+11)+','+(v+17)+')'
      c.fillRect(x+1,z+1,62,62)
      c.fillStyle='#253440';c.fillRect(x,z,62,1.25)
      c.fillStyle='#90a8b2';c.fillRect(x,z+1.5,63,.5)
      for(const q of [4,59])for(const r of [4,59]){c.fillStyle='#13252a';c.fillRect(x+q,z+r,1.7,1.7)}
    }
    c.fillStyle='#f3b448';c.fillRect(0,12,w,6);c.fillRect(0,26,w,2)
    c.fillStyle='#fac66f';c.fillRect(0,46,w,17)
    for(let x=0;x<w;x+=7)for(let z of [50,57]){
      c.fillStyle='#806031';c.fillRect(x,z,3,3)
      c.fillStyle='#ffe7b1';c.fillRect(x,z,3,1)
    }
    c.fillStyle='#eff7ee';c.textAlign='center';c.font='600 15px "IBM Plex Mono",monospace'
    for(let x=244;x<w;x+=512)c.fillText('MIND THE GAP     •     01     →',x,92)
    c.lineWidth=3;c.strokeStyle='#d0d3c3';c.beginPath();c.moveTo(0,430);c.lineTo(w,430);c.stroke()
    for(let x=256;x<w;x+=512){
      c.fillStyle='#eaad51'
      c.beginPath();c.moveTo(x,172);c.lineTo(x-13,194);c.lineTo(x+13,194);c.fill()
    }
    for(let i=0;i<40000;i++){
      c.fillStyle=rng()>.5?'#fff1':'#0001';c.fillRect(rng()*w,rng()*h,1.6,1)
    }
  }),true,8)
  map.name='Tactile paving 01'
  return mat('Platform tiles',{map,metal:.43,rough:.36})
}
function rail(b,a,z,width=.156){
  const [x1,y1,z1]=a,[x2,y2,z2]=z
  const n=Math.ceil(Math.hypot(x2-x1,y2-y1,z2-z1)/2.28)
  for(let i=0;i<=n;i++) {
    const r=i/n
    b.box('chrome',al,x1+(x2-x1)*r,y1+(y2-y1)*r+.56,z1+(z2-z1)*r,width,1.12,width)
  }
  for(const [h,d,m,c] of [[1.11,.13,'chrome',pale],[1.01,.043,'secondary',white],[.42,.08,'chrome',al],[.16,.23,'chip',coal]]) {
    b.beam(m,c,[x1,y1+h,z1],[x2,y2+h,z2],d,Math.max(.132,d))
  }
}
function platform(world,a) {
  const b=a.main,l=a.detail,y=PLATFORM
  if(a.b.id==='om')for(const f of station.obstructions){
    const shape=f.type==='circle'?{x:f.x,z:f.z,w:2*f.r,d:2*f.r,circle:true}:
      {x:(f.x0+f.x1)*.5,z:(f.z0+f.z1)*.5,w:f.x1-f.x0,d:f.z1-f.z0}
    a.solids.push({...shape,z:shape.z+2.35,label:f.what})
  }
  a.footprints.push({x:0,z:6.74,w:36,d:10,strength:.93})
  b.box('chip',coal,0,y-.41,7.25,38,.79,10.5)
  plane(a.root,world.tiles??=tiles(),0,y,7.25,38,10.5,0,-PI/2)
  b.box('secondary',white,0,y-.25,2.01,38,.145,.088)
  b.box('chrome',al,0,y-.34,12.5,38,.55,.15)
  b.box('accent',white,0,y-.5,12.6,38,.135,.122)
  for(const s of [-1,1]){
    b.beam('structure','#4a5965',[s*19,y-.22,7.25],[s*37,-.22,7.25],.44,10.5)
    for(const z of [2.2,12.25]){
      rail(b,[s*19,y,z],[s*37,0,z])
      b.beam('copper',brass,[s*19,y-.12,z],[s*37,-.12,z],.26,.74)
    }
    for(let i=0;i<18;i++){
      const t=(i+.5)/18
      l.box('chrome',al,s*(19+18*t),y*(1-t)+.018,7.25,.045,.027,9.13)
    }
    rail(b,[s*19,y,12.25],[s*5.1,y,12.25])
    rail(b,[s*5.1,y,12.5],[s*5.1,0,37.5])
    b.beam('chrome',al,[s*5.1,y-.12,12.5],[s*5.1,-.12,37.5],.33,.39)
  }
  b.beam('structure','#445260',[0,y-.23,12.5],[0,-.23,37.5],.46,10.2)
  for(let i=0;i<25;i++){
    const t=(i+.5)/25
    l.box('chrome',al,0,y*(1-t)+.017,12.5+t*25,9.29,.029,.05)
    if(i%3===0)l.box('light',yellow,0,y*(1-t)+.047,12.5+t*25,.36,.039,.51)
  }
  if(a.b.id!=='om'&&!a.customStation)stationCanopy(a)
}
function stationCanopy(a){
  const b=a.main,y=PLATFORM,c=a.b.light
  for(const s of [-1,1]){
    for(const x of [s*8,s*16]){
      b.round('chrome',al,x,y+3.03,10.73,.45,6.06,.62)
      b.beam('chrome',al,[x,y+4.23,10.73],[x,y+6.03,3.24],.24,.37)
      b.box('light',c,x,y+3.3,10.38,.12,3.19,.107)
      a.solids.push({x,z:10.73,w:.55,d:.7})
    }
    b.round('chip',black,s*12,y+.37,9.52,5.9,.71,1.16)
    a.solids.push({x:s*12,z:9.52,w:5.9,d:1.16})
  }
  b.round('chrome',al,0,y+6.24,7.25,36,.63,8.23)
  b.box('light',c,0,y+6.18,3.09,35.72,.18,.14)
  for(let k=0;k<12;k++)b.box('chip','#374857',0,y+6.58,3.43+k*.68,36,.13,.46)
  for(let k=0;k<6;k++)b.box('light','#ffd795',-15+k*6,y+5.88,6.5,4.55,.08,.3)
}
export function addTransit(world){
  bridges(world)
  const updatePiers=railway(world)
  for(const a of world.areas)platform(world,a)
  for(let k=0;k<4;k++) {
    const root=group(world.scene,'Tram '+k)
    world.trains.push({root,number:k})
  }
  const n=120,arcs=pulses(world,n)
  const crossing=world.areas[0].main
  crossing.box('structure','#353c40',-44.6,TRACK/2-.012,0,4.26,TRACK,4.6)
  for(const s of [-1,1])crossing.beam('structure','#45494b',[-44.6,TRACK-.073,2.3*s],[-44.6,-.071,3.4*s],.126,4.26)
  for(let k=-4;k<=4;k++)crossing.box('print','#ffedc8',-44.6,TRACK-.002,.52*k,3.85,.014,.26)
  const signals=crossingSignals(world)
  return time=>{
    for(const tram of world.trains) {
      const p=trainAt(time,tram.number),o=tram.root
      tram.pose=p;o.position.set(p.x,p.y,p.z);o.rotation.set(0,p.angle,p.slope,'YXZ')
    }
    signals(time)
    updatePiers()
    for(let i=0;i<n;i++){
      const side=i%2?1:-1
      let s=i*164.37+time*(8.4+(i%8))*side
      if(i<2)s=trainAt(time,0).s-13.5-i*5
      const a=pathAt(s),distance=i<2?0:2.25+(i%3)*.28
      const x=a.x+Math.sin(a.angle)*side*distance,z=a.z+Math.cos(a.angle)*side*distance
      arcs.place(i,x,a.y+.24,z,a.angle,a.slope,side)
    }
    arcs.flush()
  }
}
