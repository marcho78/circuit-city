import { V, TAU, PI, group } from '../../../render/parts.js'
import { Fabric, alloy, pearl, champagne, copper, navy, lead, shadow, sky, ice, warm, ivory, row, oval, atY, sin, cos } from './fabric.js'

function rotor(k,x,z){
  const g=group(k.root,'F01 • cold air intake',x,3.88,z)
  const blades=new Fabric(k.mirror.material)
  for(let j=0;j<11;j++){
    const base=j*TAU/11
    function pt(u,v,y){
      const theta=base+.626*v*v+(.24-.414*u)*(1.11-.27*v)
      const r=2.37+9.47*v
      return V(sin(theta)*r,y+(u-.5)*1.17+.49*sin(v*PI)+.24*sin(PI*u),cos(theta)*r)
    }
    const upper=row(8,v=>row(3,u=>pt(u,v,.076)))
    const lower=row(8,v=>row(3,u=>pt(u,v,-.076)))
    blades.loft(upper,(u,v)=>u<.22?'#92b6bc':'#3d607d')
    blades.loft(lower,navy,{flip:true})
    for(const edge of [0,3])blades.strip(lower.map(p=>p[edge]),upper.map(p=>p[edge]),alloy,edge===0)
    blades.strip(lower.at(-1),upper.at(-1),pearl,true)
  }
  blades.flush(g,'Eleven curved vanes')
  const other=k.a.updateDistrict
  k.a.updateDistrict=time=>{
    other(time)
    g.rotation.y=-1.43*time
  }
}

function intake(k) {
  const {a,kit,metal,skin,neon,rooms,main:m,l}=k
  const x=74.14,z=23.28
  const body=(h,d=0)=>oval(x,h,z,29.88+d,28.12+d,32,.38)
  const ring=(r,y)=>oval(x,y,z,r*2,r*2,32,1)
  kit.solid(a,x,z,29.88,28.12,'F01')
  skin.plinth(body(.019),.81,shadow)
  metal.strip(body(.816),body(1.14,-.32),champagne)
  rooms([body(1.07,-.4),body(4.14,-.4)],63,1,'#7db1d8')
  skin.strip(body(4.054),body(5.29),navy)
  neon.strip(body(4.57,.074),body(4.684,.074),sky)
  metal.strip(body(5.29),body(5.61,-.46),alloy)
  metal.strip(body(5.61,-.46),ring(12.39,5.56),lead)
  skin.strip(ring(12.39,5.56),ring(12.21,1.14),shadow)
  skin.cap(ring(12.28,1.21),shadow)
  neon.strip(ring(12.29,4.94),ring(12.29,5.14),warm,true)
  for(const r of [4.91,8.11,11.78]){
    metal.rail(ring(r,5.88),.102,.087,lead)
    neon.strip(ring(r,1.241),ring(r-.12,1.241),sky)
  }
  for(let i=0;i<5;i++){
    const t=i*TAU/5
    const pt=(a,r,y)=>V(x+r*sin(a),y,z+r*cos(a))
    const span=row(6,u=>pt(t+.47*u,2.26+10.61*u,5.68+sin(PI*u)*.21))
    metal.rail(span,.284,.272,alloy)
  }
  for(const side of [-1,1]){
    for(const d of [-1,1]) {
      const u=x+12.27*side,v=z+11.24*d
      m.cyl('chip',shadow,u,5.66,v,1.08,.19,'pin')
      m.cyl('chrome',pearl,u,5.802,v,.77,.187,'pin')
      l.box('chip',lead,u,5.91,v,1.08,.055,.22,.81)
    }
    for(let j=-3;j<=3;j++){
      const u=j*3.26
      m.box('chrome',lead,x+u,2.54,z+side*13.84,.274,3.23,.44)
      m.box('chrome',lead,x+side*14.7,2.54,z+u,.44,3.23,.274)
    }
  }
  metal.plinth(ring(2.97,1.25),4.64,lead)
  metal.plinth(ring(2.55,5.86),.23,champagne)
  skin.plinth(ring(2.02,6.073),.13,navy)
  neon.strip(ring(1.58,6.23),ring(1.39,6.23),ice)
  rotor(k,x,z)
}

function cell(k){
  const {a,kit,metal,skin,neon,rooms,main:m,glazing,plaque}=k
  const x=-74.11,z=23.27
  const ring=(r,y)=>oval(x,y,z,r*2,r*2,40,1)
  kit.solid(a,x,z,28.24,28.24,'BAT 01',{circle:true})
  skin.plinth(ring(14.08,.022),.72,shadow)
  metal.plinth(ring(13.77,.74),.24,champagne)
  rooms([ring(11.44,.94),ring(11.73,4.82)],43,1,pearl,{oy:.25})
  glazing.strip(ring(12.74,.91),ring(12.81,4.97),'#b7e6ff')
  metal.plinth(ring(13.22,4.77),.29,pearl)
  neon.strip(ring(13.25,4.831),ring(13.25,4.946),warm)
  skin.strip(ring(12.91,5.06),ring(12.91,7.86),lead)
  metal.strip(ring(12.91,7.86),ring(12.19,8.53),alloy)
  metal.cap(ring(12.19,8.53),pearl)
  metal.strip(ring(11.66,8.568),ring(11.29,8.568),lead)
  metal.strip(ring(10.57,8.576),ring(10.46,8.576),champagne)
  m.box('chip',lead,x,8.592,z,8.49,.102,1.52,.16)
  m.box('chip',lead,x,8.606,z,1.52,.104,8.39,.16)
  for(let i=0;i<30;i++){
    const a=i*TAU/30
    m.box('chrome',i%3?alloy:champagne,x+sin(a)*12.84,2.94,z+cos(a)*12.84,.172,4.1,.21,a)
  }
  for(const side of [-1,1]) {
    const clamp=[V(x+side*13.71,.61,z),V(x+side*13.43,8.1,z),V(x+side*12.14,8.87,z),V(x+side*8.69,8.87,z)]
    metal.rail(clamp,4.52,.58,champagne,V(side,1,0))
    for(const d of [-1,1])m.box('chip',navy,x+side*9.36,9.18,z+d*1.36,1.06,.114,.36)
    const line=h=>row(8,t=>{
      const theta=(t-.5)*.66+(side<0?PI:0)
      return V(x+sin(theta)*12.941,h,z+cos(theta)*12.941)
    })
    plaque([line(5.49),line(7.39)],'R T C      /      3 V',ivory)
  }
}

// A split ceramic housing rises from these two regulator stations. Their
// inclined roofplates echo the blades across the track at a pedestrian scale.
function control(k,s) {
  const {a,kit,metal,skin,neon,glazing,stock,rooms,main:m,tree}=k
  const x=47.06*s,z=24.56,h=s>0?16.42:13.37
  const pad=(y,w,d)=>oval(x,y,z,w,d,20,.49)
  kit.solid(a,x,z,15.28,20.32,s>0?'U83':'U84')
  skin.plinth(pad(.02,15.28,20.32),.61,shadow)
  metal.plinth(pad(.63,15.06,20.17),.15,champagne)
  const back=pad(.743,9.89,14.47),front=pad(.74,13.13,17.64)
  stock.loft([back,atY(back,3.96)],pearl,{v:.323,oy:.005,distance:true,u:3})
  glazing.strip(front,atY(front,3.88),'#84e4ff')
  skin.plinth(pad(4.55,15.29,20.42),.41,navy)
  for(const side of [-1,1]){
    for(let j=-2;j<=2;j++){
      m.box('copper',champagne,x+j*2.57,2.63,z+side*8.75,.156,3.87,.53)
      m.box('chrome',alloy,x+side*6.59,2.63,z+j*3.56,.36,3.87,.157)
    }
    tree(x+side*5.55,.74,z+side*6.23,2.53)
  }
  const shell=(u,dr=0,dy=0)=>{
    const pts=oval(x+1.23*u*s,4.93+u*(h-4.93)+dy,z-1.77*u,13.99-u*3.04+dr,19.58-u*4.23+dr,24,.64+.27*u,u*.24)
    for(const p of pts)p.y+=u*u*(p.z-z)*.357*s
    return pts
  }
  rooms(row(4,v=>shell(v)),34,3,pearl,{oy:s>0?.41:.61})
  for(let i=1;i<=3;i++){
    const r=i/3
    metal.strip(shell(r,.39,-.17),shell(r,.43,.09),i===3?champagne:alloy)
  }
  for(let i=0;i<24;i+=3){
    const pts=row(4,t=>shell(t,.48)[i])
    metal.rail(pts,.296,.423,alloy,V(sin(TAU*i/24),0,cos(TAU*i/24)))
  }
  metal.strip(shell(1,.56,.031),shell(1,.82,.92),pearl)
  neon.strip(shell(1,.76,.22),shell(1,.83,.49),sky)
  metal.strip(shell(1,.82,.92),shell(1,-1.28,.773),alloy)
  skin.cap(shell(1,-1.28,.773),navy)
}

export function thermal(k){
  intake(k);cell(k);control(k,-1);control(k,1)
}
