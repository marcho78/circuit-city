import {PI} from '../../../render/parts.js'
import {C,plate,rim,outline,span,sides,arc,uvLength,shift} from './atelier.js'
import {lens} from './optics.js'

function lobby(site,s){
  const {d,component,detail:l}=site
  const x=s*20.39,z=-35.39
  component('SOC 0'+(s<0?1:2),x,z,32.92,29.67,{height:45.08,dx:s*5.07,dz:-.8,angle:s*.09,roofScale:.43})
  plate(d.hull,C.night,x,.31,z,31.98,.62,28.79,4.21,.167,4,false)
  plate(d.frame,C.rim,x,.649,z,31.58,.16,28.39,4.02,.071,4)
  const walls=[rim(x,.71,z,14.21,12.58,3.56),rim(x,4.6,z,14.72,13.19,3.56)]
  d.window.sheet(walls,C.pale,uvLength(walls[0],2.31),[0,.125])
  plate(d.hull,C.shadow,x,4.96,z,32.89,1.41,29.81,4.47,.36,4)
  plate(d.copper,C.gold,x,5.69,z,32.72,.22,29.75,4.41,.071,4)
  plate(d.enamel,C.ink,x,6.13,z,31.66,.84,28.52,4.21,.18,4)
  d.lamps.sheet([rim(x,5.53,z,16.47,14.94,4.49),rim(x,5.66,z,16.47,14.94,4.49)],C.amber)
  for(let i=-5;i<=5;i++){
    const u=i*2.133
    for(const q of sides){
      const arm=[
        [x+q*15.92,.15,z+u],[x+q*15.19,.51,z+u],[x+q*14.88,1.13,z+u],
        [x+q*15.29,3.57,z+u],[x+q*16.29,4.79,z+u]
      ]
      d.copper.sweep(arm,[0,0,1],.863,.527,i%2?C.bronze:C.gold)
      l.box('chrome',C.steel,x+q*15.73,.12,z+u,1.38,.24,1.13)
      if(q===1&&i*s>=-1&&i*s<=3)continue
      const brace=[[x+u,.246,z+q*14.37],[x+u,1.128,z+q*13.33],[x+u,3.84,z+q*13.85],[x+u,4.94,z+q*14.87]]
      d.frame.sweep(brace,[1,0,0],.68,.65,C.rim)
      d.fine.copper.sweep(brace.map(p=>shift(p,0,0,q*.331)),[1,0,0],.43,.094,C.gold)
    }
  }
  site.entry(s)
}

// Tilt the solar skin upward on the outside shoulder. The inner ends of the
// metal folds sit low over the lenses, leaving a slot of sky above the plaza.
function wing(site,s){
  const {d,signal}=site
  const front=(u,v,h=0)=>{
    const x=20.76+16.77*u+v*(1.32-1.26*u)
    const z=-35.74+14.88*v-1.68*u+2.36*(1-u*u)
    const y=32.41+10.7*u+3.93*(1-u*u)+v*(2.03-.471*u)+h
    return [s*x,y,z]
  }
  const row=(v,h=0)=>span(23,t=>front(2*t-1,v,h))
  const rib=(u,h=0)=>span(10,t=>front(u,t*2-1,h))
  const at=(x,z,t)=>{
    const u=x/14.35
    const v=z/12.82
    const top=front(u*.91,v*.881,-1.47)
    const base=[s*(20.39+x),6.46,-35.39+z]
    const shift=t*t
    return [
      base[0]*(1-shift)+top[0]*shift-s*u*Math.sin(t*PI)*1.03,
      base[1]*(1-t)+top[1]*t,
      base[2]*(1-shift)+top[2]*shift-v*Math.sin(t*PI)*1.23
    ]
  }
  const ring=(t,offset=0)=>outline(14.35+offset,12.82+offset,4.83,6).map(([x,z])=>at(x,z,t))
  const skin=span(12,t=>ring(t))
  d.window.sheet(skin,'#d6e5f2',uvLength(skin[0],2.29),span(12,t=>t))
  for(const j of [0,.249,.501,.751,1]){
    d.hull.sheet([ring(j-.01,.19),ring(j-.004,.43),ring(j+.014,.43)],C.shadow)
    d.frame.sheet([ring(j+.013,.44),ring(j+.016,.44)],C.steel)
    if(j===.501||j===1)d.lamps.sheet([ring(j+.003,.45),ring(j+.007,.45)],C.amber)
  }
  for(const q of sides)for(let i=-4;i<=4;i++){
    const path=span(12,t=>at(q*14.52,i*1.89,t))
    d.frame.sweep(path,[0,0,1],.265,.71,i%4?C.rim:C.steel)
    if(i%4===0)d.fine.lamps.sweep(path.map(p=>shift(p,s*q*.366)),[0,0,1],.099,.093,C.ice)
  }
  for(let i=-5;i<=5;i++){
    const path=span(12,t=>at(i*2.16,-13.18,t))
    d.frame.sweep(path,[1,0,0],.32,.72,i%2?C.steel:C.rim)
    if(i%3===0)d.lamps.sweep(path.map(p=>shift(p,0,0,-.373)),[1,0,0],.126,.091,C.amber)
  }
  // The thin edge is folded back over a full-depth eave, with a narrow glowing seam.
  d.hull.sheet(span(10,t=>row(2*t-1,-1.67)),C.night)
  d.photovoltaic.sheet(span(10,t=>row(2*t-1)),C.white,span(23,t=>t*1.57),span(10,t=>t*1.43))
  for(const q of sides){
    d.hull.sheet([row(q,-1.68),row(q,-.16),row(q,0)],C.shadow)
    d.hull.sheet([rib(q,-1.68),rib(q)],C.ink)
    const edge=span(30,t=>front(2*t-1,q,-.11))
    d.frame.sweep(edge,[0,1,0],.73,.78,C.pale)
    d.frame.sweep(row(q,-1.43),[0,1,0],.34,.64,C.steel)
    d.copper.sweep(row(q,-.69),[0,1,0],.217,.32,C.gold)
    signal.line(edge.map(p=>[shift(p,0,-.747,q*.224),shift(p,0,-.979,q*.224)]),C.amber,2.03,3.89,2.27)
  }
  for(let j=0;j<14;j++){
    const u=j*2/13-1
    d.frame.sweep(rib(u,.067),[1,0,0],j%3?.169:.314,.19,j%3?C.rim:C.steel)
    if(j===1||j===12)d.lamps.sweep(rib(u,.18),[1,0,0],.13,.123,C.ice)
  }
  // The swept outer keels hold the crown clear of the office skin.
  for(let j=0;j<6;j++){
    const v=j*.335-.86,z=front(1,v)[2]
    const top=front(1,v)
    const path=[
      [s*35.35,2.48,z],[s*37.45,8.84,z],[s*39.36,16.4,z-1.28],
      [s*39.79,26.9,z-1.88],[s*39.03,35.62,z-.96],top
    ]
    d.frame.sweep(path,[0,0,1],1.033,.686,j%2?C.rim:C.pale)
    if(j===0||j===5)d.copper.sweep(path.map(p=>shift(p,s*.43)),[0,0,1],.451,.227,C.gold)
  }
}

function cradle(site,s){
  const {d,signal}=site
  const center=s<0?[-16.49,18.64,-18.61]:[16.73,17.941,-18.49]
  const {at,polar}=lens(site,center,s<0?8.153:8.54,-s*.347,s<0?.21:.183,s,true)
  const cheek=(t,q=0)=>{
    const theta=PI*(1+t)
    return polar(1.288+q,theta,-.274)
  }
  const chain=span(36,t=>cheek(t))
  d.frame.sweep(chain,[0,0,1],2.69,.642,C.pale)
  d.copper.sweep(span(36,t=>cheek(t,.063)),[0,0,1],2.37,.291,C.gold)
  for(const q of sides){
    const band=span(18,t=>{
      const a=PI*(1.5+t*.5*q)
      return [polar(1.279,a,-.104),polar(1.301,a,-.104)]
    })
    signal.line(band,C.amber,.99,1.74,1.14)
  }
  // Plug each copper umbilical into the underside of the lens cradle.
  for(const q of sides){
    const out=polar(1.263,1.5*PI+.548*q,-.312)
    const p=arc(out,[out[0]+s*1.31,5.63,out[2]+.63],[out[0]+s*.74,6.02,-24.19],11)
    d.copper.sweep(p,[1,0,0],1.293,.976,C.gold,8)
    d.lamps.sweep(p.map(v=>shift(v,s*.643)),[1,0,0],.132,.166,C.amber)
  }
  const outer=at(1.21*s,.08,-.48)
  const arm=arc(outer,[s*34.38,21.98,-22.07],[s*37.8,42.85,-22.74],17)
  d.frame.sweep(arm,[0,0,1],1.94,.862,C.steel)
  d.copper.sweep(arm.map(p=>shift(p,s*.07,0,1.021)),[0,0,1],.204,.33,C.gold)
  d.lamps.sweep(arm.map(p=>shift(p,-s*.28,0,1.015)),[0,0,1],.093,.094,C.ice)
}

export function processors(site){
  for(const s of sides){
    lobby(site,s);wing(site,s);cradle(site,s)
  }
}
