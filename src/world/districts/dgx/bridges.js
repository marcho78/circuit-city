import {V,PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {span,arc,uvLength} from './draft.js'

const sides=[-1,1]

// A continuous moving frame keeps the deck level across a sagging span.
function frames(points){
  const up=V(0,1,0)
  return points.map((p,i)=>{
    const t=V(...points[Math.min(i+1,points.length-1)]).sub(V(...points[Math.max(0,i-1)])).normalize()
    const lateral=V().crossVectors(up,t).normalize()
    const h=V().crossVectors(t,lateral).normalize()
    return (x,y,z=0)=>V(...p).addScaledVector(lateral,x).addScaledVector(h,y).addScaledVector(t,z).toArray()
  })
}

function gallery({d,l,m,signal},points,start,end,long=false){
  const stations=frames(points)
  const w=long?2.43:1.91
  const edge=(x,y)=>stations.map(p=>p(x,y))
  const face=(xa,ya,xb,yb)=>stations.map(p=>[p(xa,ya),p(xb,yb)])
  const length=points.reduce((len,p,i)=>len+(i?V(...p).distanceTo(V(...points[i-1])):0),0)
  // The bronze chin and dark upper cap protect the glazed passage between.
  d.trim.sheet(face(w-.46,1.68,-w+.46,1.68),C.patina)
  if(long){
    d.shell.sweep(edge(0,1.908),[0,1,0],.32,1.31,C.charcoal)
    signal.strip(face(.263,2.081,-.263,2.081),C.ivy,start,end,4.26)
    for(const s of sides)d.bronze.sweep(edge(s*1.18,1.989),[0,1,0],.268,.268,C.copper,6)
  }
  d.shell.sheet(face(-w+.42,-1.748,w-.42,-1.748),C.charcoal)
  for(const s of sides){
    const section=(layer,c,x1,y1,x2,y2)=>{
      layer.sheet(face(x1*s,y1,x2*s,y2),c,undefined,undefined,s<0)
    }
    section(d.bronze,C.copper,w,1.22,w-.46,1.68)
    section(d.shell,C.basalt,w,.974,w,1.22)
    section(d.shell,C.charcoal,w,-1.29,w,-.867)
    section(d.trim,C.patina,w-.42,-1.748,w,-1.29)
    const low=edge(s*w,-.867),high=edge(s*w,.974)
    d.offices.sheet([low,high],'#bad4c9',uvLength(low,length/47),[0,.125],s>0)
    signal.strip(face((w+.024)*s,-1.204,(w+.024)*s,-1.004),C.acid,start,end,long?3.37:.87,s<0)
    // Parallel conduits underslung between alternating suspension shoes.
    const cable=stations.map((at,i)=>at(s*(w-.93),-1.884-(long?2.41:.92)*Math.sin(PI*i/(stations.length-1))))
    d.bronze.sweep(cable,[0,1,0],long ? .517:.364,long ? .517:.364,C.copper,7)
    d.lamps.sheet(face(.79*s,-1.781,.92*s,-1.781),C.amber,undefined,undefined,s<0)
    for(let i=1;i<stations.length-1;i++){
      const at=stations[i]
      const tone=i%4===0?C.pale:C.steel
      l.beam('chrome',tone,at(s*(w+.032),-.874),at(s*(w+.032),1.178),.115,.18)
      if(i%2===0){
        const color=i%4===0?C.ivy:C.amber
        l.beam('chip',C.basalt,at(s*(w+.114),-.848),at(s*(w+.114),1.221),.21,.247)
        l.beam('light',color,at(s*(w+.202),.739),at(s*(w+.202),1.06),.077,.175)
        const support=long?m:l
        support.beam('chrome',tone,at(s*(w-.42),-1.64),cable[i],.168,.187)
      }
    }
  }
  for(let i=1;i<stations.length-1;i+=2){
    const at=stations[i]
    if(long){
      const overhang=side=>at(side*1.42,1.977)
      for(const s of sides) l.beam('chrome',C.steel,overhang(s),at(s*1.63,1.68),.17,.27)
    }
    const part=long?m:l
    part.beam('chip',C.patina,at(-w+.29,1.708),at(w-.29,1.708),.143,.411)
    l.beam('chrome',C.pale,at(-w+.24,-1.804),at(w-.24,-1.804),.142,.22)
    l.beam('light',i%4===1?C.amber:C.ivy,at(-.59,-1.891),at(.59,-1.891),.066,.097)
  }
  // Socket collars wrap the gallery where it enters each tower.
  for(const side of sides){
    const k=side===1?2:stations.length-3
    const at=stations[k]
    const ring=[[w-.459,1.86],[-w+.459,1.86],[-w-.22,1.18],[-w-.22,-1.23],
      [-w+.36,-1.96],[w-.36,-1.96],[w+.22,-1.23],[w+.22,1.18],[w-.459,1.86]]
    const row=(z,scale)=>ring.map(([x,y])=>at(x*scale,y*scale,z))
    d.trim.sheet([row(-.51,.854),row(-.403,1),row(.403,1),row(.51,.854)],C.steel)
    d.shell.sheet([row(-.241,1.01),row(.241,1.01)],C.shadow)
    d.lamps.sheet([row(-.079,1.023),row(.079,1.023)],side<0?C.amber:C.acid)
  }
}

function feeder({d,l,signal},g,s){
  const a=[s*12.19,15.24,-33.47],b=g.at(-s*2.9,.16,13.03)
  const sweep=arc(a,[s*23.14,8.13,-42.39],b,12)
  const frame=frames(sweep)
  d.trim.sweep(sweep,[0,1,0],1.27,2.1,C.patina)
  for(const q of sides){
    d.bronze.sweep(frame.map(at=>at(q*1.038,.58)),[0,1,0],.43,.43,C.copper,7)
    signal.strip(frame.map(at=>[at(q*1.074,-.388),at(q*1.074,.17)]),C.leaf,.18,g.arrival,.706,q<0)
    for(let i=2;i<frame.length;i+=2){
      l.beam('chrome',C.pale,frame[i](q*1.07,-.57),frame[i](q*1.07,.81),.191,.107)
    }
  }
}

export function bridges(site,nodes){
  for(let bank=0;bank<2;bank++){
    for(let i=0;i<3;i++){
      const left=nodes[bank*4+i],right=nodes[bank*4+i+1]
      const alt=bank===0&&i===1 ? .618:i===1 ? .48:.37
      const a=left.at(12.74*left.front,alt,0)
      const b=right.at(-12.74*right.front,alt,0)
      const center=a.map((p,j)=>(p+b[j])/2)
      center[1]-=i===1?8.3:5.23
      center[2]+=left.front*(i===1?-6.18:3.61)
      const earlier=i===2?left:right
      const later=i===2?right:left
      const time=earlier.arrival+.08
      const path=arc(a,center,b,12)
      gallery(site,i===2?path:path.reverse(),time,later.arrival+.57)
    }
  }
  for(const s of sides){
    const north=nodes[s<0?0:3],south=nodes[s<0?4:7]
    const a=north.at(6.96*s,.758,12.72)
    const b=south.at(-6.96*s,.771,12.72)
    const route=span(32,t=>{
      const p=a.map((v,i)=>v*(1-t)+b[i]*t)
      p[0]+=s*13.26*Math.sin(PI*t)**1.77
      p[1]-=(Math.min(a[1],b[1])-18.19)*Math.sin(PI*t)
      return p
    })
    gallery(site,route,north.arrival+.39,south.arrival+.32,true)
    feeder(site,nodes[s<0?1:2],s)
  }
}
