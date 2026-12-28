import {PI,TAU} from '../../../render/parts.js'
import {C,plate,rim,outline,span,sides,arc,uvLength,shift} from './atelier.js'
import {lens} from './optics.js'

// A recessed arrival hall under a metal fascia. The sign faces the boulevard.
// q = +1 on the north pavement and -1 on the south pavement.
export function marquee(site,id,x,y,z,w,q=1){
  const {d,sign,detail:l}=site
  const h=w/3
  plate(d.hull,C.shadow,x,y,z,w+.45,h+.42,.72,.216,.12,3)
  plate(d.frame,C.steel,x,y+h*.5+.19,z,w+.87,.18,1.17,.31,.058,3)
  sign(id,x,y,z+q*.371,w,h,q<0?PI:0)
  l.box('light',id===6?C.ice:C.sun,x,y+h*.5+.132,z+q*.568,w-.21,.057,.086)
}

export function walkup(site,x,z,w,q,height){
  const {component,d,detail:l}=site
  component(null,x,z+q*.627,w+.08,1.25,null,{margin:.167})
  for(let i=0;i<4;i++){
    const h=(i+1)*height*.25,v=z+q*(1.071-i*.311)
    plate(d.frame,i%2?C.rim:C.steel,x,h*.5,v,w-.173*i,h,.362,.099,.036,2,i>0)
    l.box('light',C.sun,x,h-.049,v+q*.182,w-.173*i-.39,.032,.032)
  }
}

function entry(site,x,z,hw,h,id){
  const {d,detail:l}=site
  const w=Math.min(9.25,hw*1.51)
  if(id!=null)marquee(site,id,x,h*.5+.36,z+.38,w)
  else{
    // Recessed vestibule with double doors and sidelights under the lens.
    d.shop.sheet([[.47],[h-.28]].map(([y])=>[[x-w/2,y,z+.166],[x+w/2,y,z+.166]]),C.ice)
    for(const s of sides){
      for(const u of [0,1.21,2.52,w*.5]){
        l.box('chrome',C.pale,x+s*(u+.021),h*.5,z+.179,.058,h-.21,.088)
      }
      l.box('light',C.sun,x+s*1.285,h*.5,z+.22,.039,h-.44,.063)
      l.box('copper',C.gold,x+s*.179,1.98,z+.266,.073,.955,.123)
    }
  }
  for(const s of sides){
    const post=[[x+s*(hw-.4),.52,z],[x+s*(hw-1.16),1.76,z+.51],[x+s*(hw-.51),h+.33,z+.68]]
    d.frame.sweep(post,[0,0,1],.71,.416,C.steel)
    d.lamps.sweep(post.map(p=>shift(p,0,0,.362)),[0,0,1],.067,.097,C.sun)
  }
}

// Three camera halls. Each entrance sits below a recessed optical element.
// The hood rolls over at the corners, exposing the dark underside of the eave.
function camera(site,x,z,hw,hd,cy,r,turn,i){
  const {component,d,signal,main:m}=site
  const y0=4.88,front=z+hd
  const top=cy+r*1.36+.97
  const skew=i===0?-1:1
  const hood=(u,v,offset=0)=>{
    const q=(1-v)*.5
    const eave=top+q*(i===1?4.8:2.68)-u*u*(1.83+.41*q)+skew*u*(.5+q)
    return [x+u*(hw+.47-.72*q)+skew*q*.68,eave+offset,front+4.17-(hd*2+4.31)*q-u*u*1.58]
  }
  component('CAM 0'+(i+1),x,z,hw*2+.44,hd*2+.74,
    {height:top+(i===1?5.41:3.27),dx:skew*.89,dz:-4.1,roofScale:.61})
  plate(d.hull,C.shadow,x,.34,z,hw*2+.28,.68,hd*2+.54,2.16,.18,4,false)
  plate(d.frame,C.steel,x,.677,z,hw*2.02,.117,hd*2.01,2.32,.044,4)
  const walls=[rim(x,.73,z,hw-.95,hd-.97,1.55),rim(x,4.48,z,hw-.43,hd-.73,1.91)]
  d.window.sheet(walls,C.white,uvLength(walls[0],1.26,.39*i),[0,.125])
  plate(d.enamel,C.ink,x,4.553,z,hw*2+.5,1.01,hd*2+.49,2.22,.18,4)
  d.lamps.sheet([4.74,4.86].map(y=>rim(x,y,z,hw+.26,hd+.254,2.21)),i===1?C.amber:C.ice)
  entry(site,x,front-.68,hw-.91,4.34,i===1?2:null)
  if(i!==1)walkup(site,x,front+.371,4.53,1,.706)
  function skin(t,dr=0){
    return outline(hw-.43+dr,hd-.8+dr,2.56,4).map(([u,v])=>{
      const p=hood(u/hw,2*(v+hd)/(hd*2+4)-1,-.721)
      return [(x+u)*(1-t)+p[0]*t,(1-t)*y0+t*p[1],z+v-skew*u*t*.084]
    })
  }
  const rows=span(5,t=>skin(t))
  d.window.sheet(rows,C.white,uvLength(rows[0],1.84),span(5,t=>t*(i===1?.625:.39)+.54))
  for(let j=1;j<=3;j++) {
    const q=j/4
    d.hull.sheet([skin(q-.022,.18),skin(q+.015,.24)],C.shadow)
    d.copper.sheet([skin(q+.013,.25),skin(q+.021,.25)],C.gold)
  }
  for(const s of sides){
    // The two sprung cheeks carry the extended front of the visor.
    const branch=arc([x+s*(hw-.91),4.86,front-1.73],
      [x+s*(hw+1.43),cy+1.57,front+4],hood(s*.985,1,-.26),12)
    d.frame.sweep(branch,[0,0,1],1.13,t=>.483+.23*t,C.pale)
    d.lamps.sweep(branch.map(p=>shift(p,0,0,.57)),[0,0,1],.121,.14,C.ice)
    for(let j=0;j<6;j++){
      const v=hd*(j*.266-.86)
      const u=s*(hw-.33)
      const rib=[[x+u,.21,z+v],[x+u*.914,3.15,z+v+.48],[x+u,4.86,z+v+.63],
        [x+u*1.084,cy+.86,z+v-1.55],hood(s*.981,2*(v+hd)/(hd*2+4)-1,-.23)]
      d.frame.sweep(rib,[0,0,1],.55,.47,j%3?C.rim:C.steel)
      if(j%2===0)d.copper.sweep(rib.map(p=>shift(p,s*.216)),[0,0,1],.32,.113,C.gold)
      m.box('chrome',C.steel,x+s*(hw-.36),.138,z+v,1.09,.276,1.32)
    }
  }
  const strip=(v,h=0)=>span(16,t=>hood(2*t-1,v,h))
  const seam=(u,h=0)=>span(6,t=>hood(u,2*t-1,h))
  d.enamel.sheet(span(6,t=>strip(t*2-1,-.911)),C.smoke)
  d.photovoltaic.sheet(span(6,t=>strip(t*2-1)),C.white,span(16,t=>t*1.18),span(6,t=>t*1.65))
  for(const s of sides){
    d.hull.sheet([seam(s,-.91),seam(s)],C.ink)
    d.hull.sheet([strip(s,-.91),strip(s)],C.ink)
    d.frame.sweep(strip(s,-.09),[0,1,0],.432,.56,C.pale)
    d.frame.sweep(seam(s,-.18),[0,1,0],.67,.38,C.steel)
    d.copper.sweep(strip(s,-.827),[0,1,0],.151,.35,C.gold)
    signal.line(strip(s,-.37).map(p=>[shift(p,0,0,s*.062),shift(p,0,-.111,s*.062)]),C.ice,.41,1.36,1.85)
  }
  for(let j=-3;j<=3;j++)d.frame.sweep(seam(j*.25,.091),[1,0,0],.092,.18,C.steel)
  lens(site,[x,cy,front+1.5],r,turn,.137,1)
}

// A pair of helical inductors. The continuous copper strap, fine lower bead
// and luminous slit rise together around a leaning glazed core.
function coil(site,x,z,r,h,turns,s){
  const {component,d,signal,detail:l}=site
  const slope=s>0?.85:1.48,lean=s*1.97
  component('L 0'+(s>0?1:2),x,z,2*r,2*r,{height:h+1.86,dx:lean,roofScale:.49},{circle:true})
  const point=(q,t,y)=>{
    const u=Math.max(0,(y-3.4)/(h-3.4))
    return [x+q*r*Math.cos(t)+lean*u,y+q*slope*u*Math.cos(t-.46),z+q*r*Math.sin(t)]
  }
  const ring=(q,y,n=48)=>span(n,t=>point(q,t*TAU,y))
  const lathe=(mat,col,...pairs)=>mat.sheet(pairs.map(([q,y])=>ring(q,y)),col)
  lathe(d.hull,C.shadow,[.967,.014],[.99,.28],[.99,.72],[.89,.94],[.807,1.041])
  lathe(d.frame,C.pale,[.988,.323],[1,.397],[1,.48],[.984,.572])
  lathe(d.copper,C.gold,[.877,.74],[.943,.92],[.943,1.03],[.807,1.096])
  const glass=[ring(.807,1.036),ring(.739,4.58)]
  d.window.sheet(glass,C.white,uvLength(glass[0],1.31),[.5,.625])
  for(let j=0;j<24;j++){
    const t=j*TAU/24
    const strut=[point(.976,t,.16),point(.832,t,1.4),point(.827,t+.063,3.55),point(.919,t+.063,4.236)]
    d.frame.sweep(strut,[-Math.sin(t),0,Math.cos(t)],.337,.39,C.steel)
    if(j%3===0)d.lamps.sweep([point(.861,t,1.49),point(.856,t+.063,3.59)],[-Math.sin(t),0,Math.cos(t)],.101,.12,C.sun)
  }
  lathe(d.hull,C.ink,[.741,3.97],[.933,4.12],[.966,4.38],[.936,4.764],[.74,4.88])
  lathe(d.lamps,C.sun,[.959,4.315],[.978,4.42],[.953,4.511])
  const body=[ring(.752,4.72),ring(.751,h-.88)]
  d.window.sheet(body,C.pale,uvLength(body[0],1.59),[0,(turns-1)*.125])
  for(let i=0;i<16;i++){
    const t=i*TAU/16
    d.frame.sweep([point(.756,t,4.84),point(.756,t,h-.81)],[-Math.sin(t),0,Math.cos(t)],.247,.19,C.pale)
  }
  const pitch=(h-5.78)/turns
  const helix=(q,b)=>span(40*turns,t=>point(q,t*TAU*turns*s+.69,4.766+t*(h-5.78)+pitch*b))
  // The conductor is a broad, bevelled ribbon. Its face shifts from bronze
  // to champagne and catches a different sky reflection after every turn.
  d.copper.sheet([[.735,-.26],[.901,-.26],[.962,-.15],[.962,.154],[.915,.262],[.735,.262]]
    .map(([q,b])=>helix(q,b)),(i)=>i===2||i===3?'#ec994e':C.bronze)
  d.frame.sheet([helix(.964,.106),helix(.964,.151)],C.pale)
  d.lamps.sheet([helix(.938,-.202),helix(.918,-.236)],C.amber)
  const wire=helix(.96,-.144)
  signal.line(helix(.96,-.069).map((p,i)=>[p,wire[i]]),C.hot,1.54,4.82,turns*1.2)
  lathe(d.enamel,C.smoke,[.73,h-1.49],[.934,h-1.44],[.98,h-1.12],[.98,h-.42],[.936,h],[.68,h])
  lathe(d.frame,C.steel,[.963,h-.447],[.98,h-.366],[.924,h+.135],[.74,h+.19])
  lathe(d.copper,C.gold,[.69,h-.25],[.704,h+.113],[.68,h+.198],[.636,h+.19],[.56,h-.23])
  lathe(d.lamps,C.sun,[.979,h-.786],[.987,h-.673],[.987,h-.553])
  d.enamel.cap(ring(.629,h-.126),C.night,true)
  for(let j=0;j<34;j++){
    const t=j*TAU/34
    d.fine.hull.sheet([.745,.888].map(q=>[-.051,.051].map(offset=>point(q,t+offset,h+.195))),C.ink)
    const [u,y,v]=point(.981,t,h-.976)
    l.box('copper',C.gold,u,y,v,.251,.189,.148,PI*.5-t)
  }
}

function west(site){
  const {d,component,detail:l}=site
  coil(site,-53.46,-35.91,10.51,28.34,7,1)
  coil(site,-78.44,-33.19,9.36,20.47,5,-1)
  const x=-65,z=-16.79
  component('VR 01',x,z,25.54,6.76,{height:5.73,roofScale:.48})
  plate(d.hull,C.ink,x,.31,z,25.51,.62,6.63,2.81,.17)
  plate(d.frame,C.steel,x,.609,z,25.32,.186,6.53,2.81,.068)
  const rows=[rim(x,.702,z,11.68,2.72,2.58),rim(x,4.34,z,12.16,3.03,2.97)]
  d.window.sheet(rows,C.white,uvLength(rows[0],1.62),[.25,.375])
  plate(d.enamel,C.shadow,x,4.78,z,26.84,1.28,7.83,3.843,.297)
  plate(d.copper,C.gold,x,5.39,z,26.62,.34,7.62,3.73,.121)
  plate(d.photovoltaic,C.pale,x,5.57,z,25.61,.253,6.68,3.19,.112)
  d.lamps.sheet([4.36,4.47].map(y=>rim(x,y,z,13.441,3.93,3.847)),C.sun)
  marquee(site,3,x,2.521,z+2.995,9.42)
  for(const s of sides){
    for(let j=0;j<5;j++) {
      const u=s*(5.75+j*1.023)
      const path=[[x+u,.51,z+2.92],[x+u*.955,2.48,z+3.02],[x+u*1.012,4.36,z+3.47]]
      d.frame.sweep(path,[1,0,0],.194,.31,C.pale)
      l.box('light',C.amber,x+u,.524,z+3.17,.339,.053,.23)
    }
    // Elevated bus bars connect both towers, with an open walk below.
    const from=s>0?[-53.51,5.01,-26.91]:[-78.19,5.04,-25.04]
    const bus=arc([x+s*7.44,5.44,z-.73],[x+s*8.47,9.89,-21.57],from,15)
    d.hull.sweep(bus,[1,0,0],2.69,.65,C.shadow)
    for(const q of sides){
      const trace=bus.map(p=>shift(p,q*.776,.25))
      d.copper.sweep(trace,[1,0,0],.78,.57,C.gold,6)
      d.lamps.sweep(trace.map(p=>shift(p,0,.291)),[1,0,0],.127,.13,C.amber)
    }
  }
}

export function campus(site){
  camera(site,49.45,-31.49,6.39,10.84,9.87,3.71,.231,0)
  camera(site,65.57,-35.73,8.06,12.87,12.93,5.31,-.04,1)
  camera(site,82.55,-30.82,6.63,10.07,9.56,3.33,-.298,2)
  west(site)
}
