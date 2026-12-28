import {PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {arc,plate,span,shift} from './draft.js'

const sides=[-1,1]
const floor=4.9

// The platform is an open slot between two folded wings. Their tips turn
// upward to meet the same rake and brass detailing as the cooling towers.
function canopy({d,m,l,kit,a,sign},s){
  const pt=(q,t,h=0)=>{
    const fan=4.43+.87*t+.54*Math.sin(PI*t)
    const x=s*(11.14+q*fan)
    const z=10.56-7.17*t+.23*Math.sin(PI*t)+q*q*(.29*t-.13)
    const y=9.36+1.43*t*t+q*q*(1.26+.62*t)+.21*q*t-.21*Math.sin(PI*t)
    return [x,y+h,z]
  }
  const row=(t,h)=>span(16,r=>pt(2*r-1,t,h))
  const path=(q,h)=>span(8,t=>pt(q,t,h))
  const sheet=(surface,h,col,under=false)=>{
    surface.sheet(span(8,t=>row(t,h)),col,undefined,undefined,under?s>0:s<0)
  }
  sheet(d.glass,.07,'#24454b')
  sheet(d.shell,-.21,C.charcoal,true)
  // A continuous brass leading edge with a recessed light under the lip.
  for(const q of sides){
    d.trim.sweep(path(q,-.05),[1,0,0],.41,.49,C.pale)
    d.lamps.sweep(path(q,-.288),[1,0,0],.125,.104,C.acid)
  }
  for(const t of [0,1]){
    const dir=t?-1:1
    d.trim.sweep(row(t,-.043),[0,0,1],.41,.52,C.steel)
    const strip=(z,h)=>row(t,h).map(v=>shift(v,0,0,z*dir))
    d.bronze.sweep(strip(.074,.21),[0,0,1],.293,.135,C.copper)
    d.lamps.sweep(strip(.207,-.097),[0,0,1],.058,.097,t?C.amber:C.acid)
  }
  for(let i=-4;i<=4;i++){
    const q=i*.2
    const metal=i%2===0?C.steel:C.patina
    d.fine.trim.sweep(path(q,.105),[1,0,0],.155,.16,metal)
    d.fine.trim.sweep(path(q,-.242),[1,0,0],.191,.14,metal)
    if(i%2===0){
      d.fine.lamps.sweep(path(q,-.31).slice(1,-1),[1,0,0],.093,.075,C.amber)
      d.fine.bronze.sweep(path(q,.186),[1,0,0],.111,.071,C.copper)
    }
  }
  // Each column carries a long forward cantilever and a short rear fork.
  for(const q of sides){
    const x=s*(11.14+q*3.47)
    const foot=[x,floor,10.12]
    const knee=[x-.11*s*q,7.17,9.97]
    const head=pt(q*.76,.906,-.24)
    const bow=arc(knee,[x,8.47,9.66],head,8)
    const support=[foot,...bow]
    const crutch=arc([x,7.31,9.95],[x,9.18,10.38],pt(q*.92,.073,-.21),5)
    d.trim.sweep(support,[1,0,0],.45,t=>.63-.37*t,C.pale)
    d.bronze.sweep(crutch,[1,0,0],.39,.45,C.copper)
    for(const k of sides){
      const points=support.map(p=>shift(p,k*.221,0,0))
      d.fine.shell.sweep(points,[1,0,0],.07,.218,C.shadow)
      d.fine.lamps.sweep(points.map(p=>shift(p,k*.032,0,0)),[1,0,0],.035,.096,C.acid)
    }
    l.box('light',C.amber,x,6.29,9.801,.11,1.56,.072)
    plate(d.fine.shell,C.basalt,x,5.18,10.12,.856,.56,.98,.196,.054,3)
    plate(d.fine.bronze,C.copper,x,5.50,10.12,.811,.095,.93,.181,.033,3)
    kit.solid(a,x,10.12,.89,1.0,null,{margin:.2})
  }
  for(const face of sides){
    const z=face===1?10.16:4.41,y=face===1?8.07:9.13
    const x=s*11.14
    m.box('chip',C.shadow,x,y,z,5.96,1.358,.245)
    sign('platform',x,y,z+face*.146,5.73,1.211,face===1?0:PI)
    sign('route',x,y,z-face*.146,5.73,1.211,face===1?PI:0)
    for(const q of sides){
      const u=x+q*2.39
      l.box('chrome',C.steel,u,y+1.1,z,.127,.97,.144)
      l.box('copper',C.copper,u,y+.76,z,.19,.17,.207)
      l.box('chrome',C.pale,x,y+q*.657,z,5.99,.055,.27)
    }
    l.box('light',C.amber,x,y-.668,z,4.76,.074,.089)
  }
}

function seating({d,l,kit,a},s){
  const x=s*11.14
  const frame=d.fine
  const point=(u,y,z)=>[x+u,y,z]
  // A continuous kick rail ties the three folded seats to their pedestals.
  plate(frame.shell,C.basalt,x,5.073,9.28,4.85,.311,.53,.196,.065,3)
  l.box('light',C.amber,x,5.092,8.998,4.56,.061,.09)
  for(let i=-1;i<=1;i++){
    const u=i*1.573
    const rail=[[5.28,8.864],[5.37,8.891],[5.417,8.988],[5.395,9.278],[5.359,9.423],
      [5.45,9.55],[5.78,9.66],[5.95,9.678]]
    const strip=rail.map(([y,z])=>point(u,y,z))
    frame.shell.sweep(strip,[1,0,0],1.52,.121,'#334549')
    for(const f of sides){
      const edge=strip.map(p=>shift(p,f*.744))
      frame.bronze.sweep(edge,[1,0,0],.056,.148,C.copper)
      l.box('chrome',C.steel,x+u+f*.52,5.266,9.33,.11,.225,.28)
    }
    for(let j=-3;j<=3;j++){
      l.box('structure',C.patina,x+u+j*.176,5.71,9.57,.14,.424,.057,0,0,.28)
    }
  }
  for(let j=0;j<4;j++){
    const u=(j-1.5)*1.573
    frame.trim.sweep([point(u,5.2,9.21),point(u,5.57,9.068),point(u,5.63,9.123),point(u,5.63,9.55)],[1,0,0],.113,.107,C.pale)
  }
  kit.solid(a,x,9.307,4.978,.973,null,{margin:.25})
}

export function station(site){
  for(const s of sides){
    canopy(site,s)
    seating(site,s)
  }
}
