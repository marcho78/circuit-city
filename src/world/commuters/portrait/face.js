import * as T from 'three/webgpu'
import {V,TAU,PI} from '../../../render/parts.js'
import {smooth,mix,clamp} from '../../layout.js'
import {fixed,skin,hair,tint,interpolate,gaussian as gauss,sample} from './sculpt.js'

// Vertical sections through chin, mandible, zygoma, temples and cranial vault.
// The broad front has a different curvature from the occipital half.
const slices=[
  [43,5,47,40],[46,20,86,15],[51,30,97,1],[57,39,101,-11],
  [65,47,101,-18],[72,52,99,-25],[78,55,100,-31],[84,59,102,-39],
  [89,60,101,-44],[95,62,100,-50],[99,64,99,-54],[105,66,97,-59],
  [111,68,95,-63],[117,70,94,-67],[123,72,93,-71],[131,74,92,-75],
  [137,75,92,-78],[145,75.5,92,-81],[151,75,92,-83],[158,74,94,-85],
  [165,73,96,-86],[174,73,96,-87],[188,74,95,-88],[200,74,92,-87],
  [215,71,85,-84],[232,64,73,-76],[246,53,58,-65],[257,38,40,-49],
  [265,21,22,-31],[268,4,1,-12],[268.5,.01,-5,-5.1]
]
export function headProfile(opt){
  const {width,jaw,nose,eyeY,eyeX}=opt
  function section(y) {
    let [w,z,back]=interpolate(slices,y)
    w*=width*(1+jaw*(1-smooth(58,121,y)))
    return [w,z,back]
  }
  function relief(x,y){
    const d=Math.abs(x),q=d-eyeX,l=y-eyeY
    // Eye socket, brow, malar pad and masseter.
    let z=-5.8*gauss(q,l,23,12)+4.7*gauss(q,l-15,26,8)
    z+=5.4*gauss(q-8,l+19,24,16)-2.8*gauss(d-49,y-95,16,19)
    z-=2.9*gauss(d-58,y-157,12,21)
    // Continuous nasal bridge, projecting tip, alae and the small dip below it.
    z+=nose*(11.56*gauss(x,y-139,10,29)+17.72*gauss(x,y-117,11.24,11.12))
    z+=9.8*gauss(d-11,y-112,7.1,6.8)-1.4*gauss(x,y-99,3,6)
    z+=2.23*gauss(d-4,y-99,2.8,6)
    z+=3.67*gauss(x,y-92,21,5)+4.65*gauss(x,y-82,18,5)
    z-=2.6*gauss(x,y-72,14,4)
    z+=2.7*gauss(x,y-60,22,10)
    return z
  }
  function surface(t,y){
    const [w,front,back]=section(y)
    const x=w*Math.sin(t),c=Math.cos(t),cz=(front+back)*.5
    const arc=c>0?c**.717:c
    const z=cz+arc*(front-cz)+(c>0?relief(x,y)*smooth(.04,.44,c):0)
    return V(x,y,z)
  }
  function at(x,y,lift=0){
    const w=section(y)[0]
    const p=surface(Math.asin(clamp(x/w,-1,1)),y)
    p.z+=lift
    return p
  }
  return {section,surface,at}
}
export function face(s,head,o){
  const {eyeX,eyeY}=o
  const {surface,at}=head
  const neck=[[-45,66,53,-10],[-19,58,52,-10],[7,50,52,-7],[35,47,50,-6],[77,50,52,-5],[101,53,51,-3]]
  s.patch(18,neck.length-1,(u,v,j,i)=>{
    const [y,w,d,z]=neck[i],a=u*TAU
    s.point(V(w*Math.sin(a),y,z+d*Math.cos(a)),tint('#ffeae1',.57+.2*Math.cos(a*3)+.12*v),skin)
  })
  const n=o.closeup?84:50
  const skinStart=s.points.length/3
  s.patch(n,slices.length-1,(u,v,j,i)=>{
    // Densify the front half of the mask to refine the nose, lips and eyelids.
    const q=(u-.5)*2,t=q*(1.37+Math.abs(q)**2*1.771592654)
    const p=surface(t,slices[i][0]),d=Math.abs(p.x)
    const shadow=gauss(d-eyeX,p.y-eyeY-4,27,13)*.23+gauss(d-13,p.y-109,9,5)*.18
    const fringe=o.closeup?.27*smooth(169,212,p.y)+.13*smooth(51,73,d):0
    const skinTone=tint('#fff9f4',(.58+.42*smooth(44,64,p.y))*(1-shadow)*(1-fringe))
    if(p.z>36){
      const rose=gauss(d-42,p.y-123,24,18)*.17+gauss(p.x,p.y-118,14,11)*.13
      skinTone.g*=1-rose;skinTone.b*=1-rose*.61
    }
    s.point(p,skinTone,skin)
  })
  if(o.closeup)s.skinRange=[skinStart,s.points.length/3]
  for(let side of [-1,1]){
    // Nostrils and ear shell, with a raised outer rim and concha.
    const nostril=at(side*9.7,110.2,.06)
    s.oval(nostril.toArray(),[3.48,1.475,1.57],tint('#895449',.58),skin,8,4,new T.Euler(.5,side*.38,side*.16))
    const tx=side*74*o.width
    s.oval([tx,137,4],[10.6,29.9,15.71],tint('#ffd2be'),skin,11,7,new T.Euler(-.241,0,-side*.13))
    s.oval([tx+side*8.8,139,6],[3.1,18.9,10.2],tint('#da897a',.85),skin,8,5)
    s.strand(sample(10,t=>[tx+side*(7.3+5*t),138-23*Math.cos(t*5.23),4-13*Math.sin(t*5.23)]),
      [1,1.7,2.9,3.7,3.8,4,4.2,4,3.45,1.42,.5],tint('#ffdfcd'),skin,5)
    if(o.stud)s.oval([tx+side*9.5,116,11],[3.7,3.6,3.67],tint('#ecc77c',1.3),fixed,7,5)
    eye(s,head,o,side)
  }
  lips(s,head,o)
}
function eye(s,head,o,side){
  const {eyeX,eyeY,eyeSize}=o,cx=eyeX*side
  const outline=(u,v,lift=0)=>{
    const w=u*2-1,k=Math.max(0,1-w*w)**.75
    const x=cx+side*14.6*eyeSize*w
    const base=eyeY+w*1.49-1.09*w*w
    const lo=base-(o.closeup?3.13:3.24)*k*eyeSize,hi=base+(o.closeup?5.41:5.64)*k*eyeSize
    const y=mix(lo,hi,v)
    const p=head.at(x,y,1.51+lift+k*(1.38+2.1*Math.sin(PI*v)))
    return {p,blink:y-(lo+k*.9),k}
  }
  // The sclera and iris share the curvature and blink of the lid aperture.
  const iris=tint(o.iris)
  s.patch(o.closeup?30:18,o.closeup?12:6,(u,v)=>{
    const {p,blink,k}=outline(u,v)
    if(o.closeup){
      // Geometry describes the opening under the eyelid. The iris tracks
      // the gaze independently across this surface, including mid-blink.
      s.cornea.set(s.points.length/3,[p.x-cx,p.y-eyeY-.88,v])
      s.point(p,iris,fixed,blink)
      return
    }
    const r=Math.hypot(p.x-cx+side*.7,p.y-eyeY-.9)
    const c=r<3.58?tint('#161821'):r<5.55?iris:r<6.41?tint('#2d2022'):tint('#c5bdb1',.63+k*.21)
    if(v>.95)c.multiplyScalar(.54)
    s.point(p,c,fixed,blink)
  },side<0)
  const top=sample(11,t=>outline(t,1,1.15)),lower=sample(11,t=>outline(t,0,.66))
  for(const [row,upper] of [[top,true],[lower,false]]){
    s.strand(row.map(e=>e.p),row.map(e=>(upper?1.15:.73)*e.k+.11),
      upper?tint('#27191c'):tint('#b17c65'),upper?fixed:skin,5,.62,undefined,row.map(e=>e.blink))
  }
  // Highlight attached to the iris.
  if(!o.closeup)s.patch(2,2,(u,v)=>{
    const {p,blink}=outline(.49+side*(u*2.27-3.49)/29,.57+v*.254,.57)
    s.point(p,tint('#fffcf1',1.65),fixed,blink)
  },side<0)
  const lid=sample(10,u=>{
    const {p,k}=outline(u,1)
    return head.at(p.x,p.y+2.97*k,1.17)
  })
  s.strand(lid,sample(10,t=>.041+.69*Math.sin(PI*t)),tint('#a47469'),skin,4,.51)
  const brow=sample(9,t=>{
    const x=side*(12.+t*42.4)
    const y=eyeY+14.2+Math.sin(t*PI)*5.26+o.arch*(t-.42)-3.41*t
    return head.at(x,y,1.55)
  })
  s.strand(brow,[1.71,2.55,2.98,3.23,3.31,3.26,2.83,1.94,1.21,.21].map(d=>d*o.brows),tint('#c8b2a4',.67),hair,6,.57)
}
function lips(s,head,o){
  const high=o.closeup,masculine=o.id<4
  const seam=t=>high?86.61+(o.smile*.54-.63)*t*t-.22*Math.cos(t*7.5):86.2+o.smile*t*t+.7*Math.sin(Math.abs(t)*5)
  for(const side of [-1,1]){
    const base=high?(masculine?side===1?tint('#bc9d96'):tint('#ecbcb8'):
      side===1?tint('#be857e'):tint('#eaaba9')):side===1?tint('#c17f74'):tint('#e6b7ad')
    s.patch(22,5,(u,v)=>{
      const a=u*2-1,t=Math.abs(a),x=a*22.5,w=Math.max(0,1-t*t)**.83
      const d=side>0?4.22+1.9*gauss(t-.29,0,.24,1):6.23
      const y=seam(a)+side*v*w*d*(high&&masculine?.88:1)
      // Ease the outer edge back under the cheek so the lip has a continuous
      // profile when the passenger turns towards the window.
      const relief=.87-2.21*v**5+w*(1.58*(1-v)+Math.sin(PI*v)*2.3)
      s.point(head.at(x,y,relief),base,skin)
    },side<0)
  }
  s.strand(sample(16,t=>{
    const a=t*2-1
    return head.at(22.64*a,seam(a),1.04+1.68*(1-a*a))
  }),sample(16,t=>.19+Math.sin(PI*t)*(high?.43:.56)),tint(high?'#71443f':'#70352f'),skin,5)
}
