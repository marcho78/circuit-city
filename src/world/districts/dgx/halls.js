import {PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {outline,uvLength,shift} from './draft.js'

const sides=[-1,1]

// Four low switch houses hold the street edge between the main towers and
// the rail corridor. Their roofs are lifted on the side facing the gateway.
function hall({kit,a,d,m,l,signal,sign},s,front,id){
  const x=s*(front>0?53.1:48.95),z=front>0?-33.1:25.27
  const hand=-s*front
  const base=(u,y,v)=>[x+u*front,y,z+v*front]
  const ring=(y,gain,pitch=0)=>{
    const plan=outline(11.21,5.396,4.93,4)
    return plan.map(([u,v])=>base(u*gain+hand*pitch,y+hand*pitch*u*.158,v*gain))
  }
  kit.solid(a,x,z,23.96,12.57,'SW 0'+id,{margin:2.8})
  d.shell.sheet([ring(.01,1.008),ring(.64,1.008),ring(.818,.948)],C.patina)
  d.bronze.sheet([ring(.54,1.016),ring(.71,1.016)],C.copper)
  const face=[ring(.77,.971),ring(4.95,1.023)]
  d.offices.sheet(face,'#e7e3d9',uvLength(face[0],1.34,id*.25),[0,.125])
  const eave=[ring(4.814,1.009),ring(5.04,1.134),ring(5.73,1.19),ring(5.96,1.154)]
  d.trim.sheet(eave,C.steel)
  d.lamps.sheet([ring(5.09,1.144),ring(5.231,1.16)],C.amber)
  const roof=[ring(5.951,1.16),ring(6.43,.988,.19),ring(7.6,.811,.76)]
  d.glass.sheet(roof,'#173438')
  d.trim.cap(roof[2],C.patina)
  const band=[ring(6.167,1.098,.052),ring(6.308,1.043,.121)]
  const t=.591+id*.236
  signal.strip(band[0].map((v,i)=>[v,band[1][i]]),C.leaf,t,t+1.091,1.34,true)
  // The roof slats continue over the back, becoming the pins of a DIP package.
  for(let i=-4;i<=4;i++){
    const u=i*1.876
    const y=7.87+u*hand*.129,v=6.087-Math.abs(i)**3*.015
    const spine=[
      base(u,.117,-v+.57),base(u,.84,-v+.22),base(u,4.69,-v-.072),
      base(u,5.92,-v-.33),base(u+.54*hand,y-.16,-v+.93),
      base(u+.77*hand,y+.18,.53),base(u+.53*hand,y-.12,v-.98),base(u,5.858,v+.272)
    ]
    d.trim.sweep(spine,[1,0,0],.641,.364,i%2?C.pale:C.steel)
    const trace=spine.slice(3).map((p,j)=>shift(p,0,.183,front*(j===0?-.111:j===4 ? .149:0)))
    d.fine.bronze.sweep(trace,[1,0,0],.28,.128,C.copper)
    l.box('chrome',C.steel,...base(u,.112,-v+.54),1.228,.224,.862)
    l.box('light',i%3===0?C.amber:C.acid,...base(u,3.72,-v-.161),.174,1.026,.144)
  }
  // A deep sign box faces the platform. Inset doors, vertical light bars
  // and bronze fins give a close view from the tram or the promenade.
  m.box('chip',C.black,...base(0,4.086,5.614),10.34,1.615,.482)
  sign('switch'+id,...base(0,4.086,5.878),9.827,1.58,front===1?0:PI)
  m.box('glass',C.black,...base(0,1.82,5.496),4.86,2.85,.245)
  for(const q of sides){
    l.box('chrome',C.pale,...base(q*2.47,1.952,5.657),.214,2.589,.184)
    l.box('light',C.amber,...base(q*2.47,2.162,5.757),.068,1.787,.079)
    l.box('copper',C.copper,...base(q*.159,1.937,5.65),.078,.807,.126)
    l.box('light',C.ivy,...base(q*1.28,1.25,5.637),2.21,.079,.08)
    for(let j=0;j<6;j++){
      const angle=(j+.5)/6*PI
      const u=q*(6.29+5.166*Math.sin(angle)),v=5.613*Math.cos(angle)
      const path=[base(u,.045,v),base(u*1.03,.83,v),base(u*1.031,4.58,v),base(u*1.109,5.286,v*1.067)]
      d.fine.bronze.sweep(path,[Math.cos(angle),0,-q*Math.sin(angle)],.643,.25,C.copper)
    }
  }
  for(let j=-1;j<=1;j++){
    l.box('chrome',C.steel,...base(0,.225+j*.117,5.733-j*.29),5.49,.153,.309)
  }
  l.box('light',C.white,...base(0,3.273,5.656),4.89,.068,.512)
}
export function halls(site){
  let n=1
  for(const front of [1,-1])for(const s of sides)hall(site,s,front,n++)
}
