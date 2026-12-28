import {PI,TAU} from '../../../render/parts.js'
import {C,span,shift,plate,rim,uvLength,sides} from './atelier.js'

// The bus connector is a walk-through arcade. Each inner gold contact and
// light guide continues over the ceiling and back down the opposite jamb.
function gate(site,s){
  const {component,d,detail:l,signal}=site
  const x=s*100.18,z=31.03,h=s>0?11.67:9.58,light=s>0?C.ice:C.amber
  component('J 0'+(s>0?2:1),x,z,18.86,23.91,{height:h+1.28,dz:1.83,roofScale:.483},{pass:true})
  for(const q of sides){
    const u=x+q*7.21
    component(null,u,z,4.49,24.06,null,{margin:.81})
    plate(d.hull,C.shadow,u,.289,z,4.33,.578,23.88,.981,.125,3,false)
    plate(d.frame,C.steel,u,.63,z,4.16,.168,23.66,.903,.076,3)
    const glass=[rim(u,.713,z,1.789,11.32,1.23),rim(u,3.883,z,1.93,11.57,1.52)]
    d.window.sheet(glass,C.pale,uvLength(glass[0],1.56),[.375,.5])
    plate(d.hull,C.ink,u,3.949,z,4.29,.492,23.822,.981,.126,3)
    d.lamps.sheet([3.847,3.929].map(y=>rim(u,y,z,2.154,11.939,.981,3)),light)
    for(let i=0;i<10;i++){
      const v=z-10.267+i*2.282
      const contact=[[x+q*9.18,.29,v],[x+q*8.86,1.16,v],[x+q*9.281,3.84,v],[x+q*8.48,5.39,v]]
      d.copper.sweep(contact,[0,0,1],.771,.346,i%2?C.bronze:C.gold)
      d.frame.sweep(contact.map(p=>shift(p,q*.19)),[0,0,1],.233,.143,C.pale)
      l.box('chrome',C.steel,x+q*8.88,.14,v,.941,.276,1.24)
    }
  }
  const frame=(v,expand=0)=>{
    const y=h-.52+.891*Math.cos(v*.127)
    const section=[
      [6.76,3.968],[6.36,5.22],[5.311,y-2],[3.46,y-1.471],[2.79,y-1.416]
    ]
    const point=([u,w],k)=>[x+k*(u+expand),w+expand*.756,z+v+u*.127]
    return [...section.map(p=>point(p,-1)),...section.reverse().map(p=>point(p,1))]
  }
  const outer=(v)=>frame(v,1.37)
  const inner=(v)=>frame(v,-.31)
  const roof=span(12,t=>outer(24*t-12))
  d.photovoltaic.sheet(roof,C.white,uvLength(roof[0],1.39),span(12,t=>t*1.17))
  d.enamel.sheet(span(12,t=>inner(24*t-12)),C.ink)
  for(const q of sides){
    d.hull.sheet([inner(q*12),outer(q*12)],C.shadow)
    const curb=span(12,t=>outer(t*24-12)[q===1?9:0])
    const lip=span(12,t=>inner(t*24-12)[q===1?9:0])
    d.hull.sheet([curb,lip],C.smoke)
    d.copper.sweep(curb,[0,1,0],.292,.33,C.gold)
    const path=span(12,t=>outer(t*24-12)[q===1?6:3])
    d.frame.sweep(path,[0,1,0],.15,.224,C.pale)
    const front=frame(q*12.08,1.31)
    d.frame.sweep(front,[0,0,1],.48,.59,C.steel)
    d.copper.sweep(frame(q*12.19,.94),[0,0,1],.161,.116,C.gold)
    d.frame.sweep(frame(q*12.06,-.17),[0,0,1],.39,.318,C.rim)
    for(let i=0;i<9;i++){
      const a=front[i],b=front[i+1]
      const n=Math.ceil(Math.hypot(...a.map((v,k)=>v-b[k]))/1.11)
      for(let j=0;j<n;j++){
        const p=a.map((v,k)=>v+(b[k]-v)*(j+.5)/n)
        l.box('chip',C.ink,p[0],p[1],p[2]+q*.217,.185,.184,.098)
        l.box('chrome',C.pale,p[0],p[1],p[2]+q*.274,.109,.109,.039,0,.75)
      }
    }
    for(const side of sides){
      const post=[[x+side*7.057,3.78,z+q*10.68],[x+side*7.53,4.52,z+q*11.37],front[side<0?0:9]]
      d.frame.sweep(post,[1,0,0],1.06,.63,C.rim)
      d.copper.sweep(post.map(p=>shift(p,side*.542)),[1,0,0],.124,.36,C.gold)
    }
    d.lamps.sweep(frame(q*12.21,.71),[0,0,1],.179,.143,light)
  }
  for(let j=0;j<12;j++){
    const v=-11.71+j*2.129
    const arch=frame(v,-.54)
    const rib=[[x-5.237,.61,z+v*.948],[x-5.241,3.34,z+v*.948+.32],...arch,
      [x+5.241,3.34,z+v*.948+.32],[x+5.237,.61,z+v*.948]]
    d.copper.sweep(rib,[0,0,1],.714,.372,C.gold)
    d.frame.sweep(frame(v,1.36),[0,0,1],.34,j%3?.216:.294,j%3?C.rim:C.pale)
    const track=frame(v,-.845)
    signal.line(track.map(p=>[shift(p,0,0,-.087),shift(p,0,0,.074)]),light,.61+j*.19,1.27+j*.19,1.19)
    for(let i=0;i<8;i++){
      const u=x+(i-3.5)*1.227
      l.box('chip',j%2?'#1c3045':C.ink,u,.012,z+v,1.201,.024,2.101)
    }
    for(const q of sides){
      l.box('chrome',C.steel,x+q*4.167,.028,z+v,.29,.056,1.95)
      l.box('light',light,x+q*4.167,.066,z+v,.074,.051,.951)
    }
  }
  for(const q of sides){
    d.copper.sweep([[x+q*3.794,.048,z-14.71],[x+q*3.794,.048,z+14.71]],[0,1,0],.068,.106,C.gold)
  }
}

// Small board-edge controller with a ceramic shoulder and a contact array.
function controller(site,x,z,w,depth,h,id){
  const {component,d,detail:l}=site
  component('U 0'+id,x,z,w+.14,depth+.32,{height:h+.62,roofScale:.486})
  const slab=(part,col,y,b,dx,dz,r=.68)=>plate(part,col,x,y,z,w-dx,b,depth-dz,r,.12,3)
  slab(d.hull,C.ink,.166,.332,.18,.15)
  slab(d.frame,C.rim,.37,.16,.41,.45)
  slab(d.enamel,C.ink,h*.55,h-.31,1.72,.74,1.23)
  slab(d.frame,C.steel,h-.021,.34,1.21,.48,1.067)
  slab(d.copper,C.gold,h+.178,.16,1.39,.61,1.031)
  slab(d.hull,C.shadow,h+.366,.39,1.67,.84,.97)
  const rails=[h*.31,h*.77].map(y=>rim(x,y,z,w*.5-.776,depth*.5-.29,1.121,3))
  d.window.sheet(rails,C.white,uvLength(rails[0],1.23),[.125,.25])
  for(const q of sides)for(let i=0;i<11;i++){
    const v=z+(i-5)*depth/12.83
    const side=x+q*w/2
    const leg=[[side,.22,v],[side-q*.29,.812,v],[side-q*.58,h-.92,v],[side-q*.62,h-.054,v]]
    d.copper.sweep(leg,[0,0,1],.531,.229,i%2?C.bronze:C.gold)
    l.box('chrome',C.steel,side-q*.49,.17,v,1.12,.292,.948)
    if(i%2===0)l.box('light',i%4?C.sun:C.ice,side-q*.33,h*.5,v,.111,.413,.165)
  }
  for(let j=0;j<8;j++){
    const v=z+(j-3.5)*depth*.088
    l.box('chrome',C.rim,x,h+.546,v,w-2.687,.132,.387)
    l.box('light',j%3?C.amber:C.lamp,x+w*.238,h+.635,v,.291,.074,.146)
  }
}

function bank(site,x,z,id,alongZ=false){
  const {component,d,detail:l}=site
  const w=alongZ?4.28:14.32,depth=alongZ?14.32:4.28
  component('C 0'+id,x,z,w,depth,{height:5.51},{margin:.83})
  plate(d.hull,C.shadow,x,.216,z,w-.092,.432,depth-.092,.74,.124,3,false)
  plate(d.frame,C.steel,x,.431,z,w-.29,.186,depth-.29,.681,.062,3)
  for(let j=-1;j<=1;j++){
    const u=x+(alongZ?0:j*4.716),v=z+(alongZ?j*4.716:0)
    const h=5.31-Math.abs(j)*.718+j*.237
    const ring=(r,y)=>span(24,t=>[u+r*Math.cos(TAU*t),y,v+r*Math.sin(TAU*t)])
    const band=(part,col,...points)=>part.sheet(points.map(([r,y])=>ring(r,y)),col)
    band(d.enamel,C.smoke,[1.65,.51],[1.83,.82],[1.83,h-.397],[1.718,h-.166])
    band(d.frame,C.pale,[1.84,.689],[1.913,.828],[1.913,.916],[1.816,1.13])
    band(d.lamps,j===0?C.ice:C.amber,[1.83,1.173],[1.86,1.291])
    band(d.copper,C.gold,[1.83,h-.47],[1.883,h-.338],[1.833,h-.146],[1.684,h-.031])
    band(d.frame,C.steel,[1.771,h-.151],[1.633,h+.071],[1.418,h+.071])
    d.enamel.cap(ring(1.475,h+.045),C.rim,true)
    for(const q of sides){
      l.box('chip',C.night,u,h+.061,v,.15,.084,2.518,PI*.25*q)
      for(let i=0;i<6;i++)l.box('chrome',C.rim,u+q*1.804,1.682+i*.371,v,.131,.138,.481)
    }
  }
}

export function hardware(site){
  for(const s of sides){
    const i=s>0?2:1
    gate(site,s)
    controller(site,s*117.91,-24.43,8.31,18.61,4.67,i)
    controller(site,s*117.68,24.11,8.59,15.67,3.82,i+2)
    bank(site,s*86.75,31.62,i,true)
    bank(site,s*83.2,-49.18,i+2)
  }
}
