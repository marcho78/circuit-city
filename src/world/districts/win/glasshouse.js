import {V,PI,TAU,mat,texture,canvas} from '../../../render/parts.js'
import {alloy,pearl,champagne,navy,lead,shadow,sky,ice,warm,ivory,Fabric,row,oval,sin,cos,sqrt,abs,max} from './fabric.js'
import {bloom} from './bloom.js'

const X=-26.9,Z=74
const RX=16.72,RZ=19.91

// Four arched entrances open onto a walkable annulus around the pool.
// There is no collision proxy across an open doorway.
function shell(k) {
  const {metal,skin,glazing,neon,detail,nearLight,plaque}=k
  function point(t,r,dr=0,dy=0){
    const base=TAU*t,theta=base+r*r*.59+.16*sin(PI*r)
    const gate=24*(t-Math.round(4*t)*.25)
    const open=sqrt(max(0,1-gate*gate))*7.9
    const radius=.258+.742*cos(PI*r*.5)**.89+.133*sin(PI*r)
    const y=.84+r*(21.67+.86*sin(4*base)*r)+open*(1-r)**2
    return V(X+sin(theta)*(RX*radius+dr),y+dy,Z+cos(theta)*(RZ*radius+dr))
  }
  const sectors=48,steps=10
  const hoop=(r,d=0,h=0)=>row(sectors,t=>point(t,r,d,h))
  const faces=row(steps,r=>hoop(r))
  glazing.loft(faces,'#8ed5f6')
  glazing.loft(faces,'#6eacc7',{flip:true})
  for(let i=0;i<24;i++){
    const t=i/24,angle=TAU*t
    const normal=V(sin(angle),0,cos(angle))
    const seam=row(steps,r=>point(t,r))
    const copper=i%2===1
    metal.rail(seam,copper?.315:.19,copper?.39:.24,copper?champagne:pearl,normal)
    if(copper){
      const strip=row(steps,r=>point(t,r,-.198))
      neon.strip(strip,row(steps,r=>point(t+.0014,r,-.198)),i%3?warm:ice)
    }
    const trace=row(steps,r=>point(t+.021,r))
    detail.strip(trace,row(steps,r=>point(t+.0222,r)),alloy)
  }
  for(let j=1;j<steps;j++){
    const r=j/steps
    if(j===3||j===7)metal.rail(hoop(r),.23,.19,pearl)
    else metal.strip(hoop(r,.073),hoop(r+.005,.073),alloy)
  }
  // An oculus and eight folded sunshades carry the radial PCB pattern from
  // the paving right up into the roof.
  const top=hoop(1)
  metal.rail(top,.79,.64,champagne)
  neon.rail(hoop(1,-.41),.089,.16,ice)
  for(let j=0;j<8;j++){
    const t=(j+.5)/8
    const lift=2.4+(j%2)*3.2+.44*sin(j)
    function fin(v,w) {
      const width=.002+.029*sin(PI*v)**.67
      const phi=t+width*w+.039*v
      return point(phi,.24+.76*v,.4+sin(PI*v)*1.18+v**3*3.26-.42*abs(w)*sin(PI*v),.54*sin(PI*v)+v**3*lift)
    }
    const blade=w=>row(10,v=>fin(v,w))
    const shade=j%2?pearl:'#87a9bc'
    const sheets=[blade(-1),blade(0),blade(1)]
    skin.loft(sheets,shade,{flip:true})
    metal.loft(sheets,j%2?'#d0a876':'#738796')
    for(const v of [0,.44,.79]){
      const base=point(Math.round((t+.039*v)*24)/24,.24+.76*v)
      const tip=fin(v,0)
      metal.rail([base,tip],.204,.195,champagne)
    }
    metal.rail(blade(-1),.12,.18,champagne)
    neon.strip(blade(1),blade(.91),j%2?sky:ivory)
  }
  for(let j=0;j<4;j++){
    const path=(dy,dr)=>row(18,v=>point(.25*j+(v-.5)/12,0,dr,dy))
    metal.rail(path(0,0),.57,.48,pearl)
    neon.rail(path(-.23,0),.18,.075,warm)
    if(j%2===0){
      const front=j===2?-1:1
      const loc=Z+front*(RZ+3.25)
      const panel=(y,d)=>[V(X-3.6*front,y,loc+front*d),V(X+3.6*front,y,loc+front*d)]
      for(const side of [-1,1]){
        const u=X+side*2.26
        metal.rail([V(u,7.29,loc),V(u,7.71,loc-.47*front),V(u,7.86,loc-2.82*front),V(u,7.54,loc-4.23*front)],.112,.142,champagne)
      }
      k.main.box('chip',navy,X,6.82,loc,7.31,1.19,.43)
      plaque([panel(6.32,.229),panel(7.31,.229)],'G L A S S H O U S E',ivory)
      nearLight.strip(panel(6.217,.25),panel(6.265,.25),warm)
    }
  }
}

function floor(k){
  const {a,kit,metal,skin,neon,detail,tree,cluster}=k
  const ring=(r,y)=>oval(X,y,Z,RX*2*r,RZ*2*r,64,1)
  skin.cap(ring(1.078,.054),'#263744')
  for(const r of [.52,.56,.76,.797,1.02,1.067]){
    metal.strip(ring(r,.069),ring(r-.0053,.069),r>.78?champagne:alloy)
  }
  for(let j=0;j<48;j++){
    const theta=TAU*j/48
    const p=r=>V(X+sin(theta)*r*RX,.066,Z+cos(theta)*r*RZ)
    const off=V(.036*cos(theta),0,-.036*sin(theta))
    const start=p(.23),end=p(1.07)
    detail.strip([start,start.clone().add(off)],[end,end.clone().add(off)],shadow,true)
  }
  for(let j=0;j<4;j++) {
    const pt=(v,d,y)=>{
      const theta=TAU*(j/4+(1+4*v)/24)
      return V(X+sin(theta)*(RX+d),y,Z+cos(theta)*(RZ+d))
    }
    const edge=(d,y)=>row(14,v=>pt(v,d,y))
    const a1=edge(-2.78,.09),a2=edge(-2.78,.93)
    const b1=edge(.78,.09),b2=edge(.78,.93)
    metal.strip(b1,b2,lead)
    skin.strip(a1,a2,navy,true)
    metal.strip(b2,a2,champagne)
    skin.strip(edge(.48,.961),edge(-2.5,.961),shadow)
    neon.strip(edge(-2.812,.71),edge(-2.812,.788),warm,true)
    for(const index of [0,14])metal.strip([a1[index],b1[index]],[a2[index],b2[index]],lead,index===14)
    for(let n=0;n<7;n++){
      const p=pt(n/6,-.83,0)
      kit.solid(a,p.x,p.z,4.01,4.01,null,{circle:true,strength:.44})
    }
    for(let i=0;i<4;i++) {
      const p=pt((i+.5)/4,-1.53,.901)
      tree(p.x,p.y,p.z,4.17+3.13*(.5+.5*sin(i*2.84+j*1.34)))
    }
    for(let i=0;i<12;i++) {
      const p=pt((i+.5)/12,-1.88,1.35)
      cluster(p.x,p.y,p.z,2.39,1.33,2.16)
      if(i%2===0){
        const q=pt((i+.5)/12,-2.41,1.62)
        cluster(q.x,q.y,q.z,1.53,.51,1.37,i%4?'#e2a1cb':'#f7d272')
      }
    }
  }
}

function rippleMap(){
  return texture(canvas(512,512,(c,w,h)=>{
    const pixels=c.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=x-w*.5,q=y-h*.5
      const d=sqrt(p*p+q*q)
      const phase=1.7*sin(p*.12+q*.063)+sin(p*.015-q*.134)
      const r=.5+.5*sin(d*.51+phase)
      const v=.5+.5*cos(d*.088-phase*1.67)
      const intensity=.41*r*r*r+.16*v*v+.43
      const offset=4*(y*w+x)
      pixels.data[offset]=37*intensity
      pixels.data[offset+1]=94*intensity
      pixels.data[offset+2]=123*intensity
      pixels.data[offset+3]=255
    }
    c.putImageData(pixels,0,0)
  }),true,4)
}

function pool(k){
  const {a,kit,metal,skin,neon,cluster}=k
  kit.solid(a,X,Z,10.28,10.28,null,{circle:true})
  const edge=(r,y,n=56)=>oval(X,y,Z,r*2,r*2,n,1)
  skin.plinth(edge(5.14,.057),.47,navy)
  metal.strip(edge(5.14,.52),edge(5.19,.68),champagne)
  metal.strip(edge(5.19,.68),edge(4.74,.68),pearl)
  metal.strip(edge(4.74,.68),edge(4.74,.53),lead)
  const map=rippleMap()
  const water=mat('Glasshouse pool',{map,rough:.18,metal:.64,bumpMap:map,bumpScale:.066,
    emissiveMap:map,emissive:'#7bbff3',emissiveIntensity:.58})
  const pool=new Fabric(water,false)
  pool.cap(edge(4.8,.569),pearl)
  pool.flush(k.root,'Ripple basin')
  neon.strip(edge(5.162,.39),edge(5.162,.47),sky)
  for(const r of [2.12,2.72,3.91])neon.strip(edge(r,.589,48),edge(r-.037,.589,48),r===2.72?warm:sky)
  metal.plinth(edge(1.81,.57,28),.32,champagne)
  for(let j=0;j<8;j++) {
    const t=j*TAU/8
    const stem=(v,dr=0)=>{
      const angle=t+1.44*v,r=1.43-.94*sin(v*PI*.62)+dr
      return V(X+sin(angle)*r,.84+3.52*v,Z+cos(angle)*r)
    }
    metal.rail(row(8,v=>stem(v)),.31,v=>.43-.21*v,j%2?alloy:champagne,V(sin(t+.53),0,cos(t+.53)))
    neon.rail(row(8,v=>stem(v,.192)),.046,.046,j%2?warm:ice,V(sin(t+.53),0,cos(t+.53)))
    const p=stem(0,.182)
    cluster(p.x,.94,p.z,1.13,.66,1.13)
  }
  return water
}

export function glasshouse(k) {
  shell(k)
  floor(k)
  const water=pool(k)
  bloom(k,X,Z,water)
}
