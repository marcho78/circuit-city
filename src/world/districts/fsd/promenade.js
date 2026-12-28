import * as T from 'three/webgpu'
import {PI,TAU,group,mat,raw} from '../../../render/parts.js'
import {C,Loft,plate,rim,outline,span,sides,arc,uvLength,shift} from './atelier.js'
import {marquee,walkup} from './campus.js'

// Each gallery starts with a low, glazed shopfront. A heat spreader folds up
// from that edge and rolls over the offices towards the back of the board.
function memory(site,s,j,x,z,hw,hd,height){
  const {d,component,detail:l,signal}=site
  const tint=s>0?C.ice:C.amber
  const k=1+j+(s>0?3:0)
  const surface=(u,v,h=0)=>{
    const w=.5+.5*v
    return [x+s*(hw*u*(1-.072*w)+1.49*w),
      height+2.51*u+1.14*(1-u*u)-3.16*(1-w)**2+.88*Math.sin(w*PI)+h,
      z+(hd+1.42)*v+u*2.04+u*u*.42]
  }
  const row=(v,h=0)=>span(9,t=>surface(2*t-1,v,h))
  const rail=(u,h=0)=>span(8,t=>surface(u,2*t-1,h))
  component('RAM 0'+k,x,z,hw*2+.39,hd*2+.08,
    {height:height+3.02,dx:s*2.38,dz:3.81,angle:-s*.193,roofScale:.54})
  plate(d.hull,C.shadow,x,.251,z,hw*2-.43,.502,hd*2-.16,2.31,.166,4,false)
  plate(d.frame,C.steel,x,.561,z,hw*2-.61,.193,hd*2-.33,2.28,.082,4)
  const front=z-hd+.85
  const walls=[rim(x,.632,z,hw-1.29,hd-1.09,1.88),rim(x,4.19,z,hw-1.07,hd-.67,1.61)]
  d.window.sheet(walls,C.white,uvLength(walls[0],2.11,.314*j),[.75,.875])
  plate(d.hull,C.night,x,4.241,z,hw*2+.93,.832,hd*2+.624,2.69,.23)
  plate(d.frame,C.pale,x,4.62,z,hw*2+.82,.127,hd*2+.51,2.65,.044,3)
  d.lamps.sheet([4.17,4.277].map(y=>rim(x,y,z,hw+.483,hd+.321,2.7)),tint)
  if(j===1)marquee(site,s<0?5:6,x,2.371,front-.58,8.8,-1)
  else{
    for(const q of sides){
      const u=x+q*1.23
      l.box('chrome',C.steel,u,2.191,front-.318,.19,3.27,.248)
      l.box('copper',C.gold,x+q*.236,2.13,front-.358,.084,1.13,.145)
      l.box('light',C.sun,u+q*.134,2.16,front-.434,.057,3.02,.062)
      l.box('chrome',C.rim,x+q*.619,2.399,front-.381,1.21,.059,.078)
      for(let i=0;i<6;i++)l.box('light',i%2?tint:C.sun,x+q*(.176+i*.18),2.59,front-.39,.064,.055,.042)
    }
    walkup(site,x,z-hd-.041,4.28,-1,.646)
    plate(d.frame,C.pale,x,3.727,front-.194,5.64,.232,1.39,.28,.089,2)
    l.box('light',C.sun,x,3.706,front-.89,4.87,.077,.077)
  }
  for(const side of sides){
    for(let i=0;i<8;i++){
      const v=z+hd*(i/5-.71)
      const path=[[x+side*(hw-.49),.14,v],[x+side*(hw-.06),.61,v],
        [x+side*(hw-.52),1.27,v],[x+side*(hw-.82),3.37,v],[x+side*(hw+.12),4.22,v]]
      d.copper.sweep(path,[0,0,1],.76,.45,i%3?C.bronze:C.gold)
      l.box('chrome',C.steel,x+side*(hw-.662),.198,v,1.22,.29,1.06)
    }
    for(let i=0;i<3;i++){
      const path=[[x+side*(5.17+i*1.19),.48,front-.4],[x+side*(4.75+i*1.16),2.57,front-.501],
        [x+side*(5.36+i*1.19),4.235,front-.953]]
      d.frame.sweep(path,[1,0,0],.29,.374,C.steel)
    }
  }
  const edge=outline(hw-1.37,hd-1.53,2.43,3)
  const skin=(t,delta=0)=>edge.map(([u,v])=>{
    const bottom=[x+u,4.37,z+v],top=surface(s*u/hw,v/hd,-.67)
    const point=bottom.map((a,i)=>(1-t)*a+t*top[i])
    return shift(point,delta*u/hw,0,delta*v/hd)
  })
  const storeys=j===0?2:3
  const wallsAbove=span(5,t=>skin(t))
  d.window.sheet(wallsAbove,C.white,uvLength(wallsAbove[0],1.91),span(5,t=>.5+t*.125*storeys))
  for(let i=1;i<storeys;i++){
    const q=i/storeys
    d.hull.sheet([skin(q-.022,.27),skin(q+.024,.27)],C.shadow)
    d.copper.sheet([skin(q+.024,.27),skin(q+.044,.27)],C.gold)
  }
  d.photovoltaic.sheet(span(8,t=>row(2*t-1)),C.white,span(9,t=>t*1.18),span(8,t=>1.21*t))
  d.enamel.sheet(span(8,t=>row(2*t-1,-.97)),C.ink)
  for(const q of sides){
    d.hull.sheet([row(q,-.97),row(q)],C.ink)
    d.hull.sheet([rail(q,-.97),rail(q)],C.ink)
    d.frame.sweep(row(q,-.118),[0,1,0],.411,.368,C.steel)
    d.frame.sweep(rail(q,-.343),[0,1,0],.78,.383,C.pale)
    d.copper.sweep(row(q,-.863),[0,1,0],.177,.36,C.gold)
    signal.line(row(q,-.448).map(p=>[shift(p,0,0,q*.115),shift(p,0,-.119,q*.115)]),tint,
      1.66+j*.37,2.61+j*.37,1.41)
  }
  // Standing, swept louvers return into the dark visor, with a fillet of
  // gold along the leading corner and a slim ceramic rail across each crown.
  for(let i=0;i<=8;i++){
    const u=i*.25-1
    const bottom=[x+s*u*(hw-.91),4.5,front-.27]
    const end=surface(u,-1,-.16)
    const vane=arc(bottom,shift(end,-s*.87,-1.71,.41),end,6)
    d.frame.sweep(vane,[1,0,0],i%4?.223:.417,t=>.34+t*.45,i%4?C.rim:C.pale)
    if(i%2===0)d.copper.sweep(vane.map((p,k)=>shift(p,0,0,-.172-k*.034)),[1,0,0],.167,.136,C.gold)
    d.frame.sweep(rail(u,.061),[1,0,0],i%4?.137:.281,.21,i%4?C.rim:C.steel)
    if(i%4===0)d.lamps.sweep(rail(u,.161),[1,0,0],.082,.057,tint)
    const rear=surface(u,1,-.237)
    d.frame.sweep([[bottom[0],4.48,z+hd-.55],shift(rear,-s*.37,-2.1,-.59),rear],[1,0,0],.334,.55,C.steel)
  }
}

function crystal(site,z){
  const pivot=group(site.d.root,'Autonomy Bay • resonator',0,0,z)
  const faces=new Loft(),seams=new Loft()
  const cyan='#42bcf1',blue='#355b9d',violet='#7661c1'
  const tip=(i,q,y,turn=0)=>[q*Math.cos(i*PI/4+turn),y,q*Math.sin(i*PI/4+turn)]
  for(let i=0;i<8;i++){
    const side=(q,y,turn=0)=>[tip(i,q,y,turn),tip(i+1,q,y,turn)]
    // Separate faces for flat facets and independent reflections.
    const a=side(.81,2.14),b=side(3.12,4.91),c=side(2.284,8.37,.37),d=side(.23,10.13,.51)
    faces.sheet([a,b],i%2?blue:violet)
    faces.sheet([b,c],(r,j)=>r===j?cyan:i%2?blue:violet)
    faces.sheet([c,d],i%2?C.ice:C.pale)
    seams.sweep([a[0],b[0],c[0],d[0]],[1,0,0],.065,.065,i%2?C.lamp:C.sun)
    seams.sweep(b,[0,1,0],.093,.063,C.ice)
  }
  faces.cap(span(8,t=>tip(t*8,.23,10.13,.51)),C.lamp,true)
  const finish=mat('Honed blue quartz',{metal:.61,rough:.109,emissive:'#175b91',
    emissiveIntensity:.53,side:T.DoubleSide})
  faces.publish(pivot,finish,finish.name)
  seams.publish(pivot,raw('Quartz edges',C.white,2.35),'Quartz edges',false)
  site.signal.updates.push((time,elapsed,load,shutter,phase)=>{
    pivot.rotation.y=.16*time+phase
    finish.emissiveIntensity=.53+.94*load+.69*shutter
  })
}

function oscillator(site){
  const {d,component,detail:l,signal}=site
  const z=31.91
  component('X 01',0,z,28.94,28.94,{height:10.21,roofScale:.34},{circle:true})
  const point=(r,y,t)=>[r*Math.cos(t),y,z+r*Math.sin(t)]
  const ring=(r,y)=>span(76,t=>point(r,y,TAU*t))
  const lathe=(part,colour,...pairs)=>part.sheet(pairs.map(([r,y])=>ring(r,y)),colour)
  // A circular glazed basin cut into the plinth, level with the upper step.
  lathe(d.hull,C.shadow,[14.29,.01],[14.47,.145],[14.47,.31],[14.18,.399],[13.78,.399],[13.78,.62],[13.02,.786],[12.82,.424])
  lathe(d.frame,C.pale,[13.79,.46],[13.91,.582],[13.88,.719],[13,.739],[12.82,.611])
  lathe(d.copper,C.gold,[14.47,.23],[14.49,.271],[14.44,.34])
  lathe(d.lamps,C.ice,[13.93,.508],[13.96,.572],[13.96,.637])
  d.enamel.cap(ring(13.08,.468),'#12516a',true)
  for(let i=0;i<6;i++){
    const r=5.31+i*1.38
    lathe(d.frame,C.steel,[r,.474],[r+.17,.481])
    signal.line(span(64,t=>[point(r,.49,TAU*t),point(r+.103,.49,TAU*t)]),i%2?C.ice:C.amber,1.66+.31*i,2.27+.31*i,2)
  }
  for(let i=0;i<72;i++){
    const t=TAU*i/72
    const [x,y,v]=point(13.47,.754,t)
    l.box('chip',C.ink,x,y,v,i%6?.24:.51,.038,.155,-t)
    if(i%3===0)l.box('light',i%6?C.ice:C.amber,x,y+.021,v,.155,.034,.079,-t)
  }
  lathe(d.hull,C.smoke,[4.68,.438],[4.32,1.08],[3.66,1.28],[1.78,1.66],[1.59,2.16],[1.34,2.45])
  lathe(d.lamps,C.ice,[4.51,.75],[4.42,.932])
  lathe(d.copper,C.gold,[2.98,1.32],[2.79,1.53],[2.13,1.62])
  d.enamel.cap(ring(1.39,2.451),C.shadow,true)
  crystal(site,z)
  // Two engraved gimbal arms lean away from the crystal, like a regulator
  // over a watch movement. Their feet share a single solid metal plinth.
  for(const s of sides){
    const path=span(24,t=>{
      const a=PI*(.09+.85*t)
      return [s*(2.77+4.18*Math.sin(a)),4.392+3.71*Math.cos(a),z+s*3.27*Math.cos(a)]
    })
    d.frame.sweep(path,[0,0,1],t=>.34+1.36*t,.596,C.pale)
    d.copper.sweep(path.map(p=>shift(p,s*.231)),[0,0,1],.234,.422,C.gold)
    d.lamps.sweep(path.map((p,i)=>shift(p,0,0,-.207-i*.029)),[0,0,1],.158,.154,s>0?C.sun:C.ice)
    const tip=path[0]
    d.frame.sweep([shift(tip,0,-.17),[s*1.62,7.88,tip[2]]],[0,0,1],.454,.34,C.steel)
    d.lamps.sweep([[s*1.67,7.88,tip[2]],[s*1.31,7.88,tip[2]]],[0,0,1],.384,.234,C.amber)
    for(let i=0;i<9;i++){
      const w=11.76-i*.963
      const theta=i*.189
      const p=span(7,t=>{
        const q=theta+t*.381
        return [s*w*Math.cos(q),.417+t*(.77+i*.216),z+w*Math.sin(q)]
      })
      d.frame.sweep(p,[0,1,0],.36,.36,C.steel)
      d.lamps.sweep(p.map(v=>shift(v,0,.192)),[0,1,0],.098,.129,s>0?C.ice:C.amber)
    }
  }
  // Offset the signs on the circumference so a pedestrian on the boulevard
  // sees the pedestal and the moving crystal all the way down to the water.
  for(const s of sides){
    const yaw=(s<0?PI:0)-.71,c=Math.cos(yaw),u=Math.sin(yaw)
    const point=(x,y,v)=>[c*x+u*(v+12.18),y,z-u*x+c*(v+12.18)]
    for(const q of sides){
      const post=arc(point(q*4.27,.38,.56),point(q*3.39,1.16,.11),point(q*3.399,2.96,0),8)
      d.frame.sweep(post,[u,0,c],.59,.371,C.steel)
      d.copper.sweep(post.map(p=>shift(p,c*q*.146,0,-u*q*.146)),[u,0,c],.38,.16,C.gold)
    }
    const beam=(part,w,y,h,v,depth,colour)=>part.sweep(
      [point(-w,y,v),point(w,y,v)],[0,1,0],h,depth,colour)
    beam(d.hull,3.418,1.966,2.228,0,.39,C.shadow)
    beam(d.frame,3.56,3.152,.159,0,.686,C.pale)
    beam(d.lamps,3.095,3.087,.055,.317,.083,C.sun)
    beam(d.copper,3.48,.869,.137,0,.49,C.gold)
    site.sign(s<0?4:7,...point(0,1.966,.215),6.35,2.117,yaw)
  }
}

export function promenade(site){
  for(const s of sides){
    memory(site,s,0,s*28.79,30.08,8.92,10.19,10.18)
    memory(site,s,1,s*50.73,34.13,9.91,13.82,14.84)
    memory(site,s,2,s*73.34,31.46,9.22,10.81,12.96)
  }
  oscillator(site)
}
