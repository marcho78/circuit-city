import {capacitor,connectors,ceramicMarkings} from './omarchy/hardware.js'
import {impeller} from './omarchy/impeller.js'
import {districtArchitecture} from './omarchy/quarters.js'
import {reception} from './omarchy/reception.js'
import mac from './districts/mac.js'
import win from './districts/win.js'
import dgx from './districts/dgx.js'
import halo from './districts/halo/index.js'
import fsd from './districts/fsd/index.js'
import orbit from './districts/orbit/index.js'
import {mat,pipe,group,Batch} from '../render/parts.js'
import {random,onBoard} from './layout.js'

export function solid(a,x,z,w,d,label,other={}) {
  const f={x,z,w,d,label,...other}
  a.footprints.push(f)
  if(!other.pass)a.solids.push(f)
  return f
}
const coal='#17232a',silver='#b3c2c5',ceramic='#b9a376'
function heatPipe(world,a,pts,r=1){
  const sm=world.pipeWall??=mat('Oxygen-free copper',{base:'#da8142',metal:.87,rough:.236})
  pipe(a.root,pts,r,sm,5,16)
}
// The three coolant pipes feed a bolted cold plate let into the rounded
// back of the processor. All sleeves share the centreline of their tube.
function manifold(a,s){
  const {main:m,detail:l}=a,x=s*11.8
  m.round('chip','#2a3a46',x,16,-49.55,10.72,4.6,7.15)
  m.round('chrome','#879499',x,16,-52.99,10.39,4.32,.51)
  m.round('chip',coal,x,16,-53.26,9.86,3.72,.17)
  for(let k=0;k<3;k++){
    const u=s*(15-k*3)
    for(const [z,r,thick,metal,color] of [
      [-53.5,1.496,.42,'chrome',silver],[-53.91,1.35,.59,'rubber',coal],
      [-54.01,1.43,.25,'copper','#fcbd74'],[-54.41,1.34,.16,'chrome',silver]
    ])m.put('cyl',metal,color,u,16,z,r*2,thick,r*2,0,0,Math.PI/2)
    for(const k of [-1,1])for(const t of [-1,1])
      l.put('pin','chrome',silver,u+k*1.29,16+1.61*t,-53.37,.239,.21,.239,0,0,Math.PI/2)
  }
  for(const t of [-1,1]){
    m.box('copper','#cf854c',x,16+t*2.275,-49.83,10.2,.22,5.85)
    for(let i=0;i<11;i++)
      m.round('chrome','#667c81',x+(i-5)*.89,16+t*2.49,-49.72,.52,.27,4.97)
  }
  m.box('secondary','#fff',x,17.78,-53.365,6.1,.066,.057)
}
function omarchy(world,a){
  const {main:m}=a
  districtArchitecture(world,a,solid)
  solid(a,0,-39,30,24,'U001')
  for(const s of [-1,1]){
    impeller(world,a,s*72,-62,25,s,solid)
    for(let j=0;j<3;j++){
      capacitor(a,s*(19.7+j*7.4),-22,2.68,8+j*3,j)
      capacitor(a,s*(55+j*7.5),61,3.07,13+j*2,j+1)
      capacitor(a,s*117,-70-j*9,3.34,14+j*2,j)
    }
    manifold(a,s)
    for(let k=0;k<3;k++){
      const z=-75-k*3.55
      heatPipe(world,a,[[s*65,7,-62],[s*65,7.5,z],[s*55,7.8,z],[s*48,16,z],[s*24,16,z],[s*(15-k*3),16,z+10],[s*(15-k*3),16,-51]],1.29)
      // In the city the hot water mains bridge a street high above the rails.
      heatPipe(world,a,[[s*78,11,-42],[s*(84+3*k),15,-32],[s*(84+3*k),15,5],[s*(84+3*k),12,18],[s*71,12,23]],1.12)
    }
    for(let z of [-12,10]){
      m.box('chrome','#69717a',s*87,13.17,z,10.58,1.12,1.6)
      for(let p of [-1,1]){
        const x=s*87+p*4.55
        m.box('chip','#39474c',x,6.6,z,1.06,13.2,1.45)
        m.box('secondary','#fff',x,10.1,z,1.13,.66,1.53)
        solid(a,x,z,1.12,1.54)
      }
    }
  }
  capacitor(a,-116,16,3.4,12,2)
  capacitor(a,114,13,3.4,13,2)
}
function neighborhoods(a) {
  const {b,detail:l,main:m,rng}=a
  const components=[]
  const keepClear=(x,z,w,d)=>Math.abs(z)<8+d/2||Math.abs(Math.abs(x)-104)<7+w/2||
    Math.abs(x)<7+w/2||Math.abs(z-44)<5+d/2||Math.abs(z+17)<4.6+d/2||
    (Math.abs(x)<46+w/2&&z<18+d/2&&z> -24-d/2)||Math.abs(x)>b.w/2-16||Math.abs(z)>b.d/2-13||
    (Math.abs(x)>70&&z<1&&z>-29)||
    !onBoard(b,x+b.x,z+b.z)||a.solids.some(f=>Math.abs(x-f.x)<(f.w+w)/2+2.65&&Math.abs(z-f.z)<(f.d+d)/2+2.65)
  for(let j=0;j<900;j++){
    let x=(rng()-.5)*b.w,z=(rng()-.5)*b.d
    const w=3+rng()*7,d=2+rng()*4
    if(keepClear(x,z,w,d))continue
    // Keep both metal endcaps inside the milled cuts. Translating a package
    // preserves the seeded stream and all subsequent reference numbers.
    const fits=(u,v)=>[-1,1].every(s=>[-1,1].every(k=>onBoard(b,b.x+u+s*(w/2+.16),b.z+v+k*(d/2+.16))))
    if(!fits(x,z)){
      search:for(let j=1;j<=12;j++){
        const t=.16*j
        for(const [u,v] of [[x,z-t],[x-t,z],[x,z+t],[x+t,z]]){
          if(fits(u,v)&&!keepClear(u,v,w,d)){x=u;z=v;break search}
        }
      }
    }
    const h=1.13+rng()*2.14
    solid(a,x,z,w,d,'C'+(j+317),{margin:1.1,passive:h+.23})
    const light=rng()>.41
    // Wrap both terminals around the ceramic rather than leaving its end
    // exposed. All finishing details fit inside the existing solder pads.
    components.push({x,z,w,h,d,id:'C'+(j+317)})
    m.round('structure',light?ceramic:coal,x,h/2,z,w*.902,h,d)
    for(const k of [-1,1]){
      const u=x+k*w*.377
      m.round('chrome',silver,u,h/2,z,w*.246,h+.16,d+.18)
      l.round('copper','#bf8d58',u,.082,z,w*.26,.14,d+.3)
      l.round('chrome','#90a6ab',u,.215,z,w*.249,.186,d+.26)
      for(const sign of [-1,1]){
        l.box('chrome','#6b7f88',x+k*(w*.5+.013),h*.59,z+sign*d*.382,.064,h*.73,.088)
        l.box('print','#26333a',x+k*(w*.5+.046),h*.59,z+sign*d*.382,.006,h*.682,.031)
        l.box('chrome','#c7bfaa',x+k*w*.289,h*.551,z+sign*(d*.5+.092),.043,h*.822,.042)
      }
      l.box('chrome','#768590',x+k*(w*.5+.02),h*.254,z,.066,.054,d*.628)
      l.box('chrome','#e5ddc6',x+k*(w*.5+.02),h*.89,z,.049,.026,d*.64)
      l.box('structure',light?'#614636':'#83919c',x+k*w*.223,h-.014,z,.038,.054,d*.87)
      // Fine printed bands and a polarity mark repeat down the side faces.
      for(let i=0;i<4;i++)
        l.box('print',light?'#594434':'#dfdfc4',x+w*(.133-i*.033),h*.65,z+k*d*.501,w*(i%2?.009:.021),h*.338,.01)
    }
    if(rng()<.25)m.box('light',b.light,x,h+.14,z,w*.43,.15,.33)
    else l.box('print',light?'#614636':'#b9c2bd',x-.154*w,h+.011,z,w*.039,.019,d*.59)
  }
  ceramicMarkings(a,components)
}
export function addBlocks(world,b){
  const root=group(world.scene,b.name,b.x,0,b.z)
  const a={b,root,rng:random(b.seed*634),main:new Batch(root,world.m,'City fabric'),detail:new Batch(root,world.m,'Street details'),solids:[],footprints:[]}
  if(b.id==='om'){
    omarchy(world,a);connectors(a,solid);neighborhoods(a)
    // Reserve the footprint for routing and scattering, then open the real
    // lobby with its own walls, entrance, stairs, columns and reception.
    a.solids=a.solids.filter(f=>f.label!=='U001')
    reception(world,a)
  }else{
    const place={mac,win,dgx,halo,fsd,orbit}[b.id]
    place(world,a,{solid,heatPipe,capacitor})
  }
  return a
}
