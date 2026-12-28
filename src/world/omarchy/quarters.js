import {garden} from './garden.js'
import * as T from 'three/webgpu'
import {PI,TAU,V,mesh,shapes,raw,mat,ring,pipe,printed,texture,canvas} from '../../render/parts.js'
import {clamp,random,mix,smooth} from '../layout.js'
import {loft,finishKit} from './shell.js'
const shell='#bec7c6',champagne='#c6aa81',brass='#df9b52',bronze='#895638',charcoal='#26343e',navy='#0f1a23',ice='#bce5ed',cobalt='#3b6673'
const wrap=(i,n)=>((i%n)+n)%n

function plinth(a,k,shape,n,base,theme,rng,wide=false) {
  const scale=wide?.92:.8
  const outside=shape.at(base+.2,1.022)
  const foot=shape.at(.11,.9)
  k.stone.band(shape.at(.026,.9),foot,'#737778')
  k.ink.band(foot,shape.at(.42,.895),navy)
  k.frame.band(shape.at(.33,.91),shape.at(.46,.91),champagne)
  k.ink.cap(shape.at(.41,.9),charcoal)
  // Deep-set atrium. Mechanical leads curve down into grounded bronze sockets.
  const lobby=shape.at(.42,scale),top=shape.at(base,scale+.03)
  k.glass.band(lobby,top,'#b9e5df',Math.round(shape.width/1.53)/20,.5,1/12)
  k.stone.cap(outside,'#544033',false)
  const lights=shape.at(base-.18,.91)
  k.lumen.band(lights,shape.at(base-.094,.91),'#ffd79d')
  k.frame.band(shape.at(base,.98),outside,theme)
  k.ink.band(outside,shape.at(base+.61,1.018),charcoal)
  k.frame.band(shape.at(base+.61,1.018),shape.at(base+.71,.97),shell)
  k.ink.cap(shape.at(base+.71,.97),navy)
  const step=n>=40?3:4
  const landing=shape.at(.26,1.055)
  const arc=[landing,shape.at(.38,1.046),shape.at(.57,.983),shape.at(1.09,.953),shape.at(base-.61,.953),shape.at(base-.21,.977),shape.at(base+.08,1.02)]
  for(let i=0;i<n;i+=step){
    const p=landing[i]
    const axis=landing[(i+1)%n].clone().sub(landing[wrap(i-1,n)]).normalize()
    const path=arc.map(r=>r[i])
    k.frame.milled(path,.272,.446,i%4===0?brass:theme,axis)
    const rot=Math.atan2(-axis.z,axis.x)
    a.detail.round('copper',brass,p.x,.09,p.z,.856,.17,1.28,rot)
    a.detail.round('chrome',shell,p.x,.196,p.z,.597,.155,.882,rot)
    if(i%2===0){
      const q=lights[i]
      a.detail.cyl('light','#ffdeb3',q.x,base-.22,q.z,.19,.11,'pin')
    }
  }
}
function tower(a,k,solid,opts){
  const {x,z,w,d,h,kind='petal',seed=1,twist=.16,lean=0,tilt=0,theme=champagne,code='U'+seed,tiers=0,fins=0,glow='strip',spire=false}=opts
  const rng=random(seed*578),tall=h>=29,base=tall?4.6:3.64
  const floors=Math.max(1,Math.round((h-base-1)/3.38)),fh=(h-base-1)/floors
  const n=(w+d>42||tall)?48:32
  const shape=loft({x,z,w,d,kind,n,seed})
  const soft=['lens','petal','oval'].includes(kind)
  const footprint=solid(a,x,z,w*1.033,d*1.034,code,{circle:soft&&Math.abs(w-d)<3})
  plinth(a,k,shape,n,base,theme,rng)
  const shift=rng()*TAU
  const scale=r=>1-(tiers?Math.floor(r*(tiers+.12))*.087:0)-.11*r+.043*Math.sin(PI*r*1.34+shift)
  function profile(j,offset=0,drop=0,snap=false){
    const t=clamp(j/floors),s=scale(snap?Math.min(.999,t+.001):t)
    return shape.at(base+.71+j*fh+drop,s,twist*t,lean*t,0,offset,tilt*t**2,shift)
  }
  const widths=Math.round(shape.width/1.65)/20,lines=[],ribRows=[]
  for(let j=0;j<floors;j++){
    const t=j/floors,step=tiers&&scale(t)-scale((j+1)/floors)>.065
    const y=base+.71+j*fh
    const bottom=profile(j,-.38),top=profile(j+1,-.38,-.38)
    // Setbacks keep the curtain wall vertical along the face of each terrace.
    const flare=step?.98:.14
    const outward=profile(j+1,flare,-.35)
    k.glass.band(bottom,top,'#ffffff',widths,j/12,1/12,'#e1edff',seed*.071)
    k.ink.band(top,outward,'#152029')
    k.frame.band(outward,profile(j+1,flare,-.214),theme)
    k.ink.band(profile(j+1,flare,-.214),profile(j+1,flare-.09,-.072),charcoal)
    k.frame.band(profile(j+1,flare-.09,-.072),profile(j+1,-.38,.022),theme)
    if(!(j%4)&&h>12)k[glow].band(profile(j+1,flare+.015,-.214),profile(j+1,flare+.015,-.14),'#c6c6b6')
    const paneLo=profile(j,-.328),paneHi=profile(j+1,-.33,-.34)
    for(let l=0;l<n;l+=2) {
      const p=paneLo[l],q=paneHi[l]
      const c=kind==='wafer'?charcoal:theme
      a.detail.beam('chrome',c,p.toArray(),q.toArray(),.103,.135)
    }
    if(step&&j<floors-1) {
      const terrace=profile(j+1,flare-.1,.05)
      for(let t=1;t<n;t+=8){
        const p=terrace[t]
        garden(a,p.x,p.y,p.z,rng,.61)
      }
    }
    lines.push(profile(j,.14))
    ribRows.push(profile(j,.26))
  }
  const cap=profile(floors,.37)
  ribRows.push(profile(floors,.46))
  if(fins){
    for(let j=0;j<n;j+=fins){
      const r=shift>PI?-1:1
      const col=j%3===0?brass:theme
      const pts=ribRows.map((row,i)=>row[wrap(j+(tall&&kind==='petal'?Math.floor(i*.51)*r:0),n)])
      k.frame.sweep(pts,tall?.27:.18,tall?.26:.19,col,V(1,0,.09))
      if(j%9===0){
        const edge=pts.map(p=>p.clone().addScaledVector(V(p.x-x,0,p.z-z).normalize(),.16))
        k[glow].sweep(edge,.097,.088,'#bcc5c6',V(1,0,0))
      }
    }
  }
  const high=profile(floors,.32,tall?1.22:.77)
  const lid=profile(floors,-.1,tall?1.43:1)
  k.ink.band(profile(floors,-.41),cap,charcoal)
  k.ink.band(cap,high,navy)
  k.frame.band(high,lid,theme)
  k.ink.cap(lid,'#263139')
  k[glow].band(profile(floors,.38,.136),profile(floors,.38,.29),tall?'#fffff3':'#b3b6ad')
  // A stepped die, heat-spreader lip, ceramic inlay and raised wafer.
  const crest=shape.at(h+1.16+Math.abs(tilt),.56,twist,lean)
  k.frame.band(profile(floors,-1.75,.75),crest,theme)
  k.ink.cap(crest,'#1a2c38')
  if(tall){
    const upper=shape.at(h+2.08+Math.abs(tilt),.49,twist,lean)
    k.ink.band(crest,upper,charcoal)
    k.frame.cap(upper,theme)
    const inner=shape.at(h+2.23+Math.abs(tilt),.42,twist,lean)
    k.frame.band(upper,inner,theme)
    k.ink.cap(inner,'#172932')
  }
  const y=h+(tall?2.38:1.3)+Math.abs(tilt)
  footprint.roof={height:y+(spire?7.69:.687),lean,twist,spire,tiers}
  const m=a.main
  if(spire) {
    const tx=x+lean
    for(let j=-1;j<=1;j++){
      const height=Math.max(2.5,7.4-Math.abs(j)*4.51)
      m.cyl('chrome',theme,tx+j*1.6,y+height/2,z,.12,height,'pin')
      m.cyl('bright',j?'#ff613c':'#ffb257',tx+j*1.6,y+height,z,.138,.24,'pin')
    }
    for(let j=1;j<=3;j++)m.cyl('chrome',champagne,tx,y+j*.56,z,1.2-j*.21,.18)
  } else {
    const size=Math.min(w,d)*.195
    for(let j=-2;j<=2;j++)m.round('chrome',j===0?brass:theme,x+lean+j*size*.29,y+.29,z,size*.14,.64,d*.24,twist)
  }
  return {profile,floors,shape}
}
function dome(a,k,solid){
  const x=0,z=75,r=13.36
  const shape=loft({x,z,w:26,d:26,kind:'oval',n:48,seed:70})
  solid(a,x,z,26.5,26.5,'U204',{circle:true})
  plinth(a,k,shape,48,4.52,brass,random(127),true)
  const skin=(i,delta=0,dy=0)=>{
    const t=i/9,r=.895+.285*Math.sin(t*PI)-.52*t*t
    return shape.at(5.15+t*24.5+dy,r,.1*t,0,0,delta)
  }
  for(let j=0;j<9;j++){
    const lo=skin(j),hi=skin(j+1,0,-.11)
    k.glass.band(lo,hi,'#cefbff',2.6,j/12,1/12)
    k.frame.band(hi,skin(j+1),champagne)
  }
  for(let j=0;j<48;j+=2){
    for(const s of [-1,1]){
      const path=[]
      for(let t=0;t<=9;t++){
        path.push(skin(t,.24)[wrap(j+t*s,48)])
      }
      k.frame.sweep(path,.167,.212,s<0?champagne:shell,V(1,0,0))
      if(j%12===0)k.trace.sweep(path.map(p=>p.clone().addScaledVector(V(p.x,0,p.z-z).normalize(),.139)),.075,.083,'#d2edff',V(1,0,0))
    }
  }
  for(const j of [0,3,6,9]){
    const q=skin(j,1),p=skin(j,.28)
    k.frame.band(p,q,shell)
    k.ink.band(q,skin(j,1,.39),charcoal)
    k.strip.band(skin(j,1.02,.24),skin(j,1.02,.38),'#fff')
    k.frame.band(skin(j,1,.39),skin(j,.01,.46),champagne)
  }
  const collar=skin(9,.23,1.33)
  k.ink.band(skin(9,0),collar,navy);k.frame.cap(collar,brass)
  a.main.cyl('glass','#2f5260',x,31.3,z,3.77,1.1)
  a.main.cyl('accent','#d4dfdf',x,31.9,z,3.28,.17)
  for(let i=0;i<4;i++){
    const y=5.28+i*1.29
    k.stone.band(shape.at(y,.95+i*.039),shape.at(y+.46,.99+i*.039),'#65777d')
  }
}
function ribbonBridge(a,k,ax,az,ay,bx,bz,by,bend,rise,w){
  const center=new T.CatmullRomCurve3([V(ax,ay,az),V(mix(ax,bx,.32),mix(ay,by,.32)+rise,mix(az,bz,.32)+bend),V(mix(ax,bx,.72),mix(ay,by,.72)+rise*.81,mix(az,bz,.72)+bend*.64),V(bx,by,bz)])
  const points=center.getSpacedPoints(32)
  const tangent=points.map((p,i)=>center.getTangentAt(i/32))
  const line=(offset,h)=>points.map((p,i)=>p.clone().add(V(-tangent[i].z*offset,h,tangent[i].x*offset)))
  k.ink.sweep(points,w,.57,charcoal)
  for(let s of [-1,1]){
    k.frame.sweep(line(s*w/2,.26),.18,.51,champagne)
    k.strip.sweep(line(s*(w/2+.114),.27),.081,.104,'#ffffe6')
    k.frame.sweep(line(s*w/2,1.49),.12,.113,shell)
    const q=line(w*s/2,.45)
    for(let j=0;j<q.length;j+=2)a.detail.cyl('chrome',shell,q[j].x,q[j].y+.52,q[j].z,.058,1.03,'pin')
  }
}
export function districtArchitecture(world,a,solid) {
  const k=finishKit(world,a)
  const add=(x,z,w,d,h,seed,features={})=>tower(a,k,solid,{x,z,w,d,h,seed,...features})
  // Mismatched pairs bracket the cooling turbines. Each has its own elevation.
  add(-32,-46,16,24,37,115,{kind:'petal',twist:.84,tilt:2.04,lean:-.9,fins:4,theme:champagne,spire:true})
  add(32,-48,16,23,49,116,{kind:'wing',twist:-.42,tilt:3.31,lean:1.64,theme:shell,fins:6,glow:'trace',tiers:2})
  add(-28,-80,26,17,19,210,{kind:'lens',theme:brass,fins:4})
  add(27,-79,24,18,31,211,{kind:'oval',theme:champagne,tiers:2,fins:6,glow:'trace'})
  add(-66,-26,31,11,11,125,{kind:'wafer',theme:bronze})
  add(67,-26,29,11,14,126,{kind:'shield',theme:charcoal,fins:4})
  add(-121,-50,15,26,31,224,{kind:'shield',twist:.18,tiers:2,fins:4,glow:'trace'})
  add(122,-50,15,26,19,225,{kind:'wing',twist:-.13,theme:brass})
  add(-123,-16,21,10,10,165,{kind:'wafer',theme:champagne})
  add(124,-16,21,10,12,166,{kind:'lens',theme:champagne})
  add(-120,33,19,20,20,167,{kind:'petal',theme:shell,tilt:1.3,fins:4})
  add(120,33,18,20,29,168,{kind:'oval',theme:brass,twist:-.27,tilt:.93,tiers:2})
  // The southern promenade links creative workshops to a latticed public hall.
  add(-68,23,27,21,20,305,{kind:'lens',twist:.22,tilt:1.26,fins:4,theme:bronze,tiers:1})
  add(67,23,27,21,29,306,{kind:'wing',twist:-.36,tilt:2.11,lean:-2.32,theme:champagne,tiers:2,glow:'trace',fins:6})
  add(-33,26,19,15,14,319,{kind:'wafer',twist:.01,theme:brass})
  add(33,26,19,15,19,320,{kind:'shield',twist:-.18,theme:shell,tiers:1})
  add(-34,69,29,25,22,322,{kind:'wing',twist:.49,theme:shell,tilt:1.44,fins:4,tiers:1})
  add(36,69,27,26,32,323,{kind:'petal',twist:.82,theme:champagne,tilt:2.5,glow:'trace',fins:3,spire:true})
  add(-83,66,21,21,12,330,{kind:'shield',theme:charcoal})
  add(83,65,20,23,24,331,{kind:'oval',theme:shell,tiers:2,fins:4})
  dome(a,k,solid)
  ribbonBridge(a,k,-34,71,10,0,75,13,5.6,2.3,2.63)
  ribbonBridge(a,k,0,75,13,36,69,19,-4,1.29,2.63)
  ribbonBridge(a,k,32,26,11,67,22,14,-4,1.85,2.46)
  ribbonBridge(a,k,-67,24,12,-33,26,9,5,1.48,2.48)
  ribbonBridge(a,k,32,-50,24,27,-80,19,0,1.25,3.08)
  const rng=random(795)
  for(let sign of [-1,1]) {
    for(let i=0;i<7;i++)garden(a,sign*(11+i*2.6),.09,52+rng()*.83,rng,1.22+rng()*.73)
    for(let i=0;i<5;i++)garden(a,sign*(43+i*2.3),.09,36.8+rng()*.26,rng,.92+rng()*.41)
  }
  k.finish()
}
