import { V, PI } from '../../../render/parts.js'
import { alloy, pearl, champagne, navy, lead, sky, ice, warm, ivory, row, oval, sin, cos } from './fabric.js'

function furniture(k,s) {
  const {main:m,l,metal,skin,detail,neon,a}=k
  const x=s*11.06,z=9.89
  a.solids.push({x,z,w:4.81,d:1.27})
  skin.plinth(oval(x,4.91,z,4.36,1.13,20,.53),.33,navy)
  metal.plinth(oval(x,5.21,z,4.91,1.19,20,.49),.081,champagne)
  neon.strip(oval(x,5.07,z,4.39,1.16,20,.53),oval(x,5.119,z,4.39,1.16,20,.53),warm)
  for(let j=0;j<5;j++) {
    const u=j/4
    const rail=row(8,t=>V(x+(t-.5)*(4.64+.14*sin(PI*u)),5.34-.036*sin(PI*u),z-.46+.227*u*4+.062*sin(PI*t)))
    detail.rail(rail,.189,.083,j%2?'#c48244':'#d49257')
  }
  for(const dx of [-1.88,0,1.88]) {
    const pts=[[.4,5.27],[.56,5.43],[.63,5.97],[.65,6.07]]
    metal.rail(pts.map(([dz,y])=>V(x+dx,y,z+dz)),.078,.084,lead,V(1,0,0))
    l.box('chrome',alloy,x+dx,5.48,z-.14,.062,.33,.065)
    l.box('chrome',pearl,x+dx,5.64,z-.05,.065,.08,.417)
  }
  for(let j=0;j<3;j++)m.box('structure','#b47849',x,5.72+j*.139,z+.513+j*.015,4.26,.129,.08)
}

function shelter(k,s) {
  const {a,metal,skin,glazing,neon,nearLight,detail,plaque}=k
  // A leaf rising toward the ramp, low at the leading edge to preserve a
  // sightline from the chase camera to the car at the elevated platform.
  function pt(u,v,dy=0) {
    const curve=sin(u*PI)
    const x=5.35+11.26*u+.24*sin(PI*v)*sin(2*PI*u)
    const front=7.26-2.34*curve+.57*u,back=10.49+.33*curve
    const y=9.52-.29*u+.55*curve+.32*cos(PI*u)
      +(.93+1.51*(1-curve)+.42*u)*v**1.72+.24*sin(v*PI)*cos(u*PI)
    return V(s*x,y+dy,front*(1-v)+back*v)
  }
  const rib=(u,h=0)=>row(7,v=>pt(u,v,h))
  const transom=(v,h=0)=>row(16,u=>pt(u,v,h))
  for(let j=0;j<12;j++) {
    const a=j/12,b=(j+1)/12
    const glass=j>0&&j<11&&j%4!==0
    const plate=glass?glazing:skin
    // A separate underside leaves the contact structure and soffit visible.
    plate.strip(rib(a,.05),rib(b,.05),glass?'#76e5ff':pearl,s<0)
    plate.strip(rib(a,-.013),rib(b,-.013),glass?'#78cdff':lead,s>0)
    const heavy=j%4===0
    metal.rail(rib(a,-.08),heavy?.18:.078,heavy?.17:.108,j%2?alloy:champagne)
    if(heavy)nearLight.rail(rib(a,-.181),.051,.042,ivory)
  }
  metal.rail(rib(1,-.08),.18,.18,pearl)
  for(const v of [0,.25,.58,.82,1]) {
    const edge=v===0||v===1
    metal.rail(transom(v,edge?0:-.11),edge?.191:.137,edge?.234:.092,edge?pearl:lead)
    if(edge)neon.rail(transom(v,-.15),.146,.057,v===0?warm:sky)
  }
  // A swept spar and two branching columns carry each shelter.
  for(const u of [.207,.793]){
    const x=pt(u,1).x,z=10.41
    const foot=V(x,4.91,z)
    a.solids.push({x,z,w:.96,d:1.08})
    skin.plinth(oval(x,4.904,z,.918,1.055,14,.84),.25,navy)
    metal.plinth(oval(x,5.132,z,.863,.953,14,.84),.135,champagne)
    const split=V(x+.17*s,7.48,10.27)
    const axis=V(0,0,1)
    const stem=row(7,t=>foot.clone().lerp(split,t).add(V(-.28*sin(t*PI)*s,0,-.11*sin(t*PI))))
    metal.rail(stem,t=>.42-t*.11,t=>.31+t*.079,alloy,axis)
    nearLight.rail(stem.slice(1).map(p=>p.clone().add(V(0,0,-.192))),.083,.055,sky,axis)
    for(const j of [-1,0,1]){
      const tip=pt(u+j*.18,.77,-.07)
      const mid=V(split.x,tip.y*.72+split.y*.28,split.z-.11)
      const spar=row(9,t=>split.clone().lerp(mid,t).lerp(mid.clone().lerp(tip,t),t))
      metal.rail(spar,t=>.26-t*.16,t=>.29-t*.14,j?champagne:alloy,axis)
    }
    metal.rail(row(8,t=>split.clone().lerp(pt(u,0,-.096),t).add(V(0,.42*sin(PI*t),0))),.12,.186,pearl,V(1,0,0))
  }
  // Under-canopy louvers are legible when looking up from the waiting seats.
  for(let j=0;j<6;j++){
    const v=.07+j*.031
    detail.rail(row(12,t=>pt(.11+t*.78,v,-.17)),.081,.098,champagne)
  }
  const a1=pt(.332,.41,-.46),a2=pt(.668,.41,-.46)
  const p=s<0?a1:a2,q=s<0?a2:a1
  for(const end of [p,q])detail.rail([end,end.clone().add(V(0,.47,0))],.068,.061,lead,V(1,0,0))
  const face=(dy,dz=0)=>[p,q].map(v=>v.clone().add(V(0,dy,dz)))
  metal.strip(face(-.58),face(.06),lead)
  metal.strip(face(-.58),face(.06),navy,true)
  plaque([face(-.545,-.014),face(.014,-.014)],s<0?'02   MEMORY GARDENS':'01   SILICON QUAY   >',ice)
  furniture(k,s)
}

export function station(k) {
  shelter(k,-1);shelter(k,1)
}

// A small blade sign projects from the west rail along the way out.
export function wayfinding(k) {
  const {main:m,nearLight,plaque}=k
  const theta=2.51,x=-6.32,z=16.6,y=6.27
  const at=(u,h,v)=>V(x+u*cos(theta)+v*sin(theta),y+h,z-u*sin(theta)+v*cos(theta))
  const rect=(l,r,h,v)=>[at(l,h,v),at(r,h,v)]
  m.box('chip',navy,x,y,z,3.11,.74,.15,theta)
  m.box('copper',champagne,x,y+.4,z,3.11,.073,.18,theta)
  const p=at(-1.39,0,0)
  m.box('chrome',pearl,p.x,5.32,p.z,.126,2.55,.142)
  plaque([rect(-1.49,.839,-.314,.082),rect(-1.49,.839,.314,.082)],'GLASSHOUSE',ivory)
  nearLight.rail([at(.983,-.172,.09),at(1.36,.18,.09)],.063,.063,warm)
  nearLight.rail([at(.998,.18,.09),at(1.36,.18,.09),at(1.36,-.163,.09)],.063,.063,warm,V(0,0,1))
}
