import { V,TAU,PI } from '../../../render/parts.js'
import { alloy,pearl,champagne,navy,shadow,lead,sky,warm,row,oval,rounded,sin,cos } from './fabric.js'
import { FLOORS } from './glass.js'

function latch(k,x,z,s,address) {
  // The opposing ejectors pivot on the copper pin. The grip and the address
  // plate both follow the rake of the ceramic face.
  const {main:m,l,skin,metal,detail,plaque}=k
  const pivot=z+s*15.23
  m.box('chip',navy,x,1.47,pivot,4.46,2.55,2.24)
  const tilt=y=>pivot+s*(.33-(y-2.2)*.364)
  const section=(y,w,d)=>oval(x,y,tilt(y),w,d,12,.43)
  skin.loft([section(2.11,3.81,1.55),section(3.3,3.67,1.49),section(4.71,4.01,1.91)],alloy)
  const ledge=section(4.61,4.41,2.47),tip=section(4.98,4.15,2.14)
  metal.strip(ledge,tip,pearl);metal.cap(tip,pearl);metal.cap(ledge,lead,true)
  const line=(y,w,d=.911)=>[V(x-s*w,y,tilt(y)+s*d),V(x+s*w,y,tilt(y)+s*d)]
  plaque([line(3.06,1.26),line(3.79,1.26)],address)
  detail.strip(line(2.95,1.36,.878),line(3.89,1.36,.878),navy)
  l.box('copper',champagne,x,2.23,pivot+s*1.05,3.12,.67,.32)
  l.box('light',sky,x,2.19,pivot+s*1.23,1.17,.087,.07)
  for(const side of [-1,1]){
    l.put('pin','chrome',lead,x+side*2.15,2.09,pivot,.94,.6,.94,0,PI/2)
    l.put('pin','copper',champagne,x+side*2.49,2.09,pivot,.53,.18,.53,0,PI/2)
    for(const j of [0,1,2]){
      const u=x+side*(.46+j*.35)
      const groove=y=>[V(u-s*.085,y,pivot+s*1.134),V(u+s*.085,y,pivot+s*1.134)]
      detail.strip(groove(.55),groove(1.7),shadow)
    }
  }
}

function bladeCap(k,ring,i) {
  const {metal,mirror,neon}=k
  const top=ring(1,.093,.26)
  metal.strip(ring(1,.055,-.44),top,alloy)
  k.rims.push([ring(1,.068,-.52),ring(1,.089,-.293)])
  // Paired sides of the crest have the same height. Each louvre is a local
  // ruled surface so it can follow the double curvature without floating.
  metal.strip(top.slice(0,11),top.slice(10).reverse(),i%3?lead:champagne)
  for(let j=1;j<9;j++){
    const pt=(t,v,h)=>{
      const p=top[j].clone().lerp(top[j+1],t)
      const q=top[20-j].clone().lerp(top[19-j],t)
      const point=p.lerp(q,v)
      point.y+=h
      return point
    }
    const a=[pt(.05,.14,.12),pt(.83,.14,.12)],b=[pt(.05,.86,.12),pt(.83,.86,.12)]
    mirror.strip(a,b,navy)
    metal.strip([pt(.05,.14,-.01),pt(.05,.86,-.01)],[a[0],b[0]],alloy)
    if(j===3||j===7)neon.strip([pt(.84,.14,.09),pt(.91,.14,.09)],[pt(.84,.86,.09),pt(.91,.86,.09)],sky)
  }
}

function moduleBlade(k,s,i,n,h) {
  const {a,kit,main:m,l,metal,neon,rooms}=k
  const x=s*(51+i*8.36),z=n===0?-42.81:-79.56,phase=i*1.65+n*2.13+s
  const nslots=(s<0?0:12)+i+n*6+1
  const address='D'+String(nslots).padStart(2,'0')
  kit.solid(a,x,z,5.19,32.9,address)
  m.box('chip',shadow,x,.88,z,5.18,1.74,31.9)
  m.box('chrome',lead,x,1.74,z,4.76,.31,30.67)
  for(const d of [-1,1]){
    latch(k,x,z,d,address)
    m.box('copper',champagne,x+d*2.46,1.39,z,.42,.52,28.3)
    m.box('light',i%2?sky:warm,x+d*2.548,1.9,z,.17,.135,27.6)
    for(let j=0;j<12;j++){
      const at=z+(j-5.5)*2.26
      const contact=y=>[V(x+d*2.584,y,at+d*.59),V(x+d*2.693,y,at+d*.53),
        V(x+d*2.693,y,at-d*.53),V(x+d*2.584,y,at-d*.59)]
      k.detail.strip(contact(.111),contact(1.17),champagne)
    }
  }
  // Each blade leans and crests at a different point along its bank.
  // The windows are level in world space and meet the roof on a diagonal.
  const bend=(sin(phase)*.75+.13)*s
  function pt(t,r,dr=0,dy=0) {
    const th=t*TAU
    const f=rounded(cos(th),.66)
    const v=f*(12.91*(1-r*.214)+dr)
    const u=rounded(sin(th),.75)*(2.27+dr-.57*r*r)
    const twist=r*(.081*bend+.052*sin(phase+f))
    const y=1.92+r*(h*(.744-.22*f+.063*sin(f*2.61+phase))-.52)+dy
    return V(x+u+v*twist+.69*bend*sin(PI*r),y,z+v-u*twist-1.97*r)
  }
  const ring=(r,dr=0,dy=0)=>row(20,t=>pt(t,r,dr,dy))
  const dy=1/(FLOORS*3.19)
  rooms(row(5,r=>ring(r)),35,1,i%2?'#cbdcfb':'#b2dff7',{
    vByY:dy,ox:(nslots*7%32)/32,oy:(i*2+n)/FLOORS-1.92*dy
  })
  bladeCap(k,ring,i)
  for(const j of [0,2,4,6,8,10,12,14,16,18]){
    const t=j/20
    const a=row(6,r=>pt(t-.006,r,.109))
    const b=row(6,r=>pt(t+.006,r,.109))
    metal.strip(a,b,j%4===0?champagne:alloy,true)
    if(j===0||j===10){
      metal.rail(row(7,r=>pt(t,r,.143)),.34,.18,pearl,V(0,0,1))
      if((i+n)%3!==0)neon.rail(row(4,r=>pt(t,.36+r*.64,.27)),.097,.058,sky,V(0,0,1))
    }
  }
}

export function memory(k){
  // Four banks, each wired to six module addresses. The rear bank is tallest.
  k.rims=[]
  const heights=[
    [[22,29,36,30,21,17],[27,39,46,51,31,22]],
    [[34,27,19,17,29,23],[25,41,49,44,30,17]]
  ]
  for(const s of [-1,1]){
    const bank=heights[+(s>0)]
    for(const n of [0,1])bank[n].forEach((h,i)=>moduleBlade(k,s,i,n,h))
  }
}
