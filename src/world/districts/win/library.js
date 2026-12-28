import { V, TAU } from '../../../render/parts.js'
import { alloy, pearl, champagne, navy, lead, shadow, sky, warm, ivory, row, oval, atY, sin, cos } from './fabric.js'

// The chipset cooler is a library. Offset plates shade the reading rooms and
// expose broad planted balconies along alternating edges of the heat sink.
export function library(k) {
  const {a,kit,metal,skin,glazing,neon,stock,rooms,tree,cluster,main:m,l,plaque}=k
  const x=26.31,z=74.27,n=32
  kit.solid(a,x,z,34.25,37.51,'PCH')
  kit.solid(a,x,z-19.48,8.07,1.42)
  const pad=(y,w,d)=>oval(x,y,z,w,d,24,.42)
  skin.plinth(pad(.02,34.25,37.51),.59,shadow)
  metal.plinth(pad(.58,34.36,37.64),.15,champagne)
  const rear=pad(.694,24.24,28.27),outer=pad(.69,29.16,33.19)
  stock.loft([rear,atY(rear,3.89)],pearl,{v:.323,oy:.672,u:6,distance:true})
  glazing.strip(outer,atY(outer,4.03),'#a7dbff')
  for(const s of [-1,1]) {
    for(let j=-5;j<=5;j++){
      const u=j*2.37
      const points=[V(x+s*16.42,.56,z+u),V(x+s*16.19,3.68,z+u),V(x+s*15.52,4.67,z+u)]
      metal.rail(points,.33,.37,champagne,V(1,0,0))
      l.box('chrome',alloy,x+s*14.46,2.56,z+u,.24,3.75,.091)
      l.box('light',ivory,x+s*14.25,4.02,z+u,.13,.067,1.82)
      if(j%2) {
        l.box('structure','#a67744',x+s*13.46,1.28,z+u,.73,1.05,2.08)
        l.box('chrome',pearl,x+s*13.46,1.83,z+u,.79,.097,2.14)
      }
    }
    for(let j=-4;j<=4;j++){
      const u=x+j*2.49
      if(j===0||Math.abs(j)===1)continue
      const points=[V(u,.55,z+s*18.36),V(u,3.27,z+s*18.19),V(u,4.64,z+s*17.32)]
      metal.rail(points,.34,.39,champagne,V(0,0,1))
      m.box('chrome',alloy,u,2.6,z+s*16.52,.14,3.73,.19)
      m.box('light',warm,u,2.79,z+s*18.42,.099,.95,.096)
    }
    const front=z+s*18.39
    m.box('chip',navy,x,3.91,front,7.44,.96,2.18)
    const line=y=>[V(x-s*3.5,y,front+1.103*s),V(x+s*3.5,y,front+1.103*s)]
    plaque([line(3.51),line(4.32)],'C A C H E    L I B R A R Y',ivory)
    for(const d of [-1,0,1])m.box('chrome',pearl,x+d*2.49,2.48,z+s*16.67,.12,3.66,.21)
    for(let j=0;j<4;j++){
      const side=(.19+j*.18)*.5
      m.box('structure',lead,x,side,front+(1.58-.36*j)*s,7.33,side*2,.37)
    }
    for(const j of [-1,1]){
      const u=x+j*11.65
      tree(u,.68,z+s*14.89,2.93)
    }
  }
  skin.plinth(pad(4.37,34.66,37.56),.35,lead)
  const tier=(i,dr=0,dy=0)=>{
    const q=i/5
    const angle=.198*sin(3.7*q)
    return oval(x+1.49*sin(q*4.13),4.71+i*3.88+dy,z+q*4.74,
      30.37-8.22*q+dr*2,33.6-11.46*q+dr*2,n,.431+q*.28,angle)
  }
  rooms(row(5,(_,j)=>tier(j)),62,5,'#d9eaff',{oy:.5})
  for(let i=0;i<=5;i++) {
    const extension=i===5?.4:1.46+i%2*.83
    const span=(dr,y)=>tier(i,extension+dr,y)
    const base=span(-.11,-.34),edge=span(.28,-.064),top=span(.16,.27)
    metal.strip(tier(i,.082,-.37),base,lead)
    skin.strip(base,edge,pearl)
    metal.strip(edge,top,i%2?champagne:alloy)
    metal.strip(top,tier(i,-.19,.23),lead)
    neon.strip(span(.28,-.056),span(.25,.036),i%2?warm:sky)
    if(i===5)break
    glazing.strip(top,span(.16,1.18),'#acdbea')
    metal.strip(span(.16,1.18),span(.16,1.26),alloy)
    const plants=tier(i,extension*.64,.24)
    for(let j=0;j<plants.length-1;j++){
      const p=plants[j]
      if(j%8<2)continue
      if(j%4===3)tree(p.x,p.y,p.z,1.89+.43*sin(i+j),true)
      else if((j+i)%3===0)cluster(p.x,p.y+.49,p.z,2.98,1.2,2.74)
    }
  }
  for(let j=0;j<n;j+=2) {
    const rib=row(5,(_,i)=>tier(i,.124)[j])
    metal.rail(rib,.14,.21,pearl,V(sin(TAU*j/n),0,cos(TAU*j/n)))
  }
  skin.cap(tier(5,.49,.255),navy)
  const top=4.71+5*3.88+.28
  for(let j=0;j<11;j++){
    const u=j-5,h=1.54+.86*cos(u*.53)
    m.box('chrome',j%3?lead:alloy,x-1.46+u*1.59,top+h*.5,z+4.73,.71,h,15.4-u*u*.24)
    if(j%4===1)m.box('light',sky,x-1.46+u*1.59,top+h+.026,z+4.73,.091,.072,13.2-u*u*.24)
  }
}
