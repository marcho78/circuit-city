import {PI,TAU} from '../../../render/parts.js'
import {C} from './finish.js'
import {span,uvLength} from './draft.js'

const sides=[-1,1]

// Four low heat exchangers mark the outer corners of the compute field.
// The heads are canted, with a recessed rotor below a raised brass collar.
function condenser({kit,a,d,l},x,z,h,id){
  const sign=Math.sign(x*z)
  const point=(y,r,t)=>{
    const k=y/h
    const theta=TAU*t
    const dx=r*Math.sin(theta),dz=r*Math.cos(theta)
    return [x+dx+k*.31,y+sign*k*(dx*.167+dz*.092),z+dz*1.09]
  }
  const ring=(y,r)=>span(24,t=>point(y,r,t))
  const core=(part,col,...profile)=>part.sheet(profile.map(([y,r])=>ring(y,r)),col)
  kit.solid(a,x,z,18.49,18.49,'HX 0'+id,{circle:true,margin:2.3})
  core(d.shell,C.basalt,[0,8.35],[.56,8.48],[1.44,8.47],[1.96,7.42])
  core(d.bronze,C.copper,[1.81,7.77],[2.17,7.43],[2.17,6.32])
  const windows=[ring(2.17,6.87),ring(h*.54,6.64),ring(h-.68,7.12)]
  d.offices.sheet(windows,'#91c2c0',uvLength(windows[0],1),[0,.25,.375])
  core(d.trim,C.steel,[h-1.08,7.09],[h-.59,7.93],[h+.17,8],[h+.53,7.71],[h+.52,5.93])
  core(d.lamps,C.ivy,[h-.26,8.008],[h-.069,8.024])
  core(d.bronze,C.copper,[h+.531,6.66],[h+.77,6.29],[h+.77,5.94],[h+.26,5.85])
  d.shell.cap(ring(h+.26,6.0),C.basalt)
  core(d.trim,C.patina,[h+.24,1.89],[h+.87,1.67],[h+1.04,1.36])
  d.trim.cap(ring(h+1.04,1.36),C.pale)
  for(let i=0;i<12;i++){
    const t=i/12
    // Skewed blades catch the sky reflection at the crown.
    d.trim.sheet(span(3,u=>[point(h+.36,1.44+u*4.16,t+.098*u),point(h+.44,1.44+u*4.16,t+.098*u+.033)]),i%2?C.steel:C.patina,undefined,undefined,true)
    const bar=span(4,u=>point(1.97+u*(h-2.43),7.43-.37*Math.sin(PI*u),t+u*.081*sign))
    d.trim.sweep(bar,[Math.cos(t*TAU),0,-Math.sin(t*TAU)],.664,.633,C.steel)
    const lamp=point(1.04,8.463,t)
    l.box('light',i%3===0?C.amber:C.ivy,...lamp,.65,.3,.24,t*TAU)
    if(i%3===0){
      const feeder=span(6,u=>point(1.26+u*(h-1.54),8.12-.34*Math.sin(PI*u),t+u*.081*sign+.039))
      d.fine.bronze.sweep(feeder,[Math.cos(t*TAU),0,-Math.sin(t*TAU)],.775,.775,C.copper,6)
    }
  }
}

// A copper winding partially encloses a graphite inductor. Its service port
// doubles as the anchor point for two sloping, suspended coolant manifolds.
function inductor({d,m,l,a,kit},x,z,id){
  const theta=t=>TAU*t
  const turn=(t,p,r=2.14)=>{
    const radius=4.25+r*Math.cos((p+.5)*TAU)
    return [x+radius*Math.sin(theta(t)),3.52+r*Math.sin((p+.5)*TAU),z+radius*Math.cos(theta(t))]
  }
  kit.solid(a,x,z,13.88,13.88,'L 0'+id,{circle:true,margin:2})
  const ring=(h,r)=>span(20,t=>[x+Math.sin(theta(t))*r,h,z+Math.cos(theta(t))*r])
  d.trim.sheet([ring(.03,6.81),ring(.84,6.81),ring(1.19,6.36)],C.patina)
  d.bronze.cap(ring(1.19,6.36),C.bronze)
  d.shell.sheet(span(12,p=>span(28,t=>turn(t,p))),C.charcoal)
  d.lamps.sheet([ring(.54,6.826),ring(.724,6.826)],C.ivy)
  for(let i=0;i<14;i++){
    const t=i/14
    const strip=span(12,p=>[turn(t+p*.027,p,2.245),turn(t+p*.027+.049,p,2.245)])
    d.bronze.sheet(strip,i%3===0?C.bronze:C.copper)
    const contact=turn(t,.26)
    l.box('chrome',C.pale,contact[0],1.266,contact[2],1.29,.35,2.72,theta(t))
    d.fine.trim.sheet(span(12,p=>[turn(t+p*.027,p,2.275),turn(t+p*.027+.007,p,2.275)]),C.pale)
  }
  m.cyl('chrome',C.pale,x,2.67,z,1.49,3.87,'pin')
  m.cyl('light',C.amber,x,4.67,z,1.23,.17,'pin')
}

function manifold({d,m,l},s,q,h,z1,z2){
  const offset=q===1?-.14:.13
  for(const r of sides){
    const line=span(12,t=>{
      const k=Math.sin(PI*t)
      const dx=123.35+r*1.32+offset*t+2.21*k
      const y=(h-2.32)*(1-t)+3.45*t+3.94*k
      return [s*dx,y,z1*(1-t)+z2*t]
    })
    const c=r===q?C.copper:C.bronze
    d.bronze.sweep(line,[1,0,0],.97,.97,c,7)
    for(let i=3;i<11;i+=2){
      const [x,y,z]=line[i]
      l.box('chip',C.charcoal,x,y,z,1.36,1.31,.81)
      l.box('light',r>0?C.amber:C.acid,x,y+.67,z,.66,.083,.16)
      if(r===1)m.box('chrome',C.pale,x-s*1.32,y,z,2.59,.47,.43)
    }
  }
}

export function cooling(site){
  let id=0
  for(const s of sides)for(const q of sides){
    const h=12.91+(q<0?1.56:0)+(s===q?1.61:0)
    const z1=q*68.27,z2=q<0?-32.73:24.89
    condenser(site,s*123.35,z1,h,++id)
    inductor(site,s*123.21,z2,id)
    manifold(site,s,q,h,z1,z2)
  }
}
