import {PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {span,shift} from './draft.js'
const sides=[-1,1]

// Flat milled guide strips make a continuous six-metre public path around
// the board. Interrupt the inlays at crossings, the board ID and the screws.
function ringWalk({d}){
  const line=(point,n,markers,reverse)=>{
    for(const side of sides){
      const row=(t,h,inset,w)=>[point(t,side*2.72+inset-w,h),point(t,side*2.72+inset+w,h)]
      d.trim.sheet(span(n,t=>row(t,.038,0,.235)),C.steel,undefined,undefined,reverse)
      d.bronze.sheet(span(n,t=>row(t,.044,0,.117)),C.copper,undefined,undefined,reverse)
      for(let i=0;i<markers;i++){
        const t=(i+.5)/markers,offset=.102/markers
        d.fine.lamps.sheet([row(t-offset,.051,0,.093),row(t+offset,.051,0,.093)],
          i%4?C.amber:C.ivy,undefined,undefined,reverse)
      }
    }
  }
  for(const s of sides){
    for(const [u,v] of [[-102,-23],[-11,-8],[9,37],[51,102]]){
      line((t,q,h)=>[s*(144+q),h,u+t*(v-u)],1,Math.max(1,Math.floor((v-u)/6)),s>0)
    }
    for(const r of sides){
      for(const [u,v] of [[29,95],[113,136]]){
        line((t,q,h)=>[r*(u+t*(v-u)),h,s*(110+q)],1,Math.floor((v-u)/6),r*s<0)
      }
      line((t,q,h)=>[r*(136+Math.sin(PI*t/2)*(8+q)),h,s*(102+Math.cos(PI*t/2)*(8+q))],8,3,r*s<0)
    }
  }
}

// Contact fingers on the outside of the walk. A gently rounded spring leads
// into each dark socket with a single jade pin indicating the bank's polarity.
function terminals({d,l,kit,a},s,z){
  const profile=[[148.76,.09],[148.76,.73],[149.26,1.312],[151.86,1.312],[153.69,.66],[154.32,.046]]
  const end=q=>profile.map(([u,y])=>[s*u,y,z+q])
  const base=[end(-5.02),end(5.02)]
  d.shell.sheet(base,C.charcoal,undefined,undefined,s>0)
  for(const q of sides)d.trim.cap([...base[q>0?1:0],base[q>0?1:0][0]],C.patina,q*s>0)
  kit.solid(a,s*151.55,z,5.68,10.18,null,{margin:.57})
  for(let j=-3;j<=3;j++){
    const x=s*151.17,v=z+1.396*j
    const plate=q=>profile.slice(1).map(([u,y])=>[s*(u+.029),y+.046,v+q*.416])
    d.bronze.sheet([plate(-1),plate(1)],j===0?C.steel:C.copper,undefined,undefined,s>0)
    d.fine.trim.sheet([x-.17,x+.17].map(u=>[[u,1.377,v-.43],[u,1.377,v+.43]]),C.pale)
    l.box('light',j===-3?C.leaf:j===3?C.amber:C.ivy,s*148.735,.478,v,.071,.148,j===-3 ? .74:.175)
  }
}

// Folded cooling vanes above the low power banks at the north and south edges.
function powerBank({d,m,l,a,kit},x,z,index){
  const width=10.9
  const side=q=>[[-3.03,.15],[-3.03,1.86],[-2.44,2.66],[1.56,2.91],[3.64,1.62],[3.64,.15]]
    .map(([v,y])=>[x+q*width,y,z+v])
  const base=[side(-1),side(1)]
  d.shell.sheet(base,C.charcoal)
  for(const q of sides){
    const arr=base[q>0?1:0]
    d.trim.cap([...arr,arr[0]],C.patina,q<0)
    m.box('copper',C.copper,x+q*10.43,.267,z,2.45,.521,7.86)
  }
  m.box('chip',C.charcoal,x,.179,z+.283,21.7,.354,7.83)
  kit.solid(a,x,z+.474,23.44,9.02,'P 0'+index,{margin:1.2})
  for(let j=-5;j<=5;j++){
    const u=x+j*1.86
    const peak=3.29+Math.cos((j+index)*.499)*.31
    const arch=[[-3.399,.066],[-3.219,2.02],[-2.572,peak],[1.69,peak+.26],[3.99,1.794],[4.41,.27]]
      .map(([v,y])=>[u,y,z+v])
    const rail=q=>arch.map(p=>shift(p,q*.542))
    d.trim.sheet([rail(-1),rail(1)],j%2===0?C.steel:C.patina)
    for(const q of sides){
      const top=rail(q),lower=top.map(p=>shift(p,-q*.099,-.098))
      d.fine.trim.sheet([top,lower],C.steel,undefined,undefined,q<0)
    }
    const strip=q=>arch.map((p,i)=>shift(p,q*.166,.061,i<2?-.072:i>=4 ? .072:0))
    d.fine.bronze.sheet([strip(-1),strip(1)],C.copper)
    l.box('light',j===0?C.acid:C.amber,u,1.01,z-3.386,.528,.181,.131)
    l.box('chrome',C.pale,u,.149,z+4.24,1.42,.281,1.251)
  }
}

export function walk(site){
  ringWalk(site)
  let i=0
  for(const s of sides){
    for(const q of sides)for(const x of [26.25,72.38])powerBank(site,q*x,s*96.56,++i)
    for(const z of [-77,-48,-31,24,63,83])terminals(site,s,z)
  }
}
