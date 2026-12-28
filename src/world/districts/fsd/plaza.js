import {PI} from '../../../render/parts.js'
import {C,plate,span,sides,arc,shift} from './atelier.js'

// Leave the clear slot through the centre as a sight line to Omarchy.
// Both pedestals feed the camera bodies at the same simulation time.
function path(site,s){
  const {d,main:m,detail:l,signal,sign,component}=site
  const x=s*11.62,z=-15.97
  component(null,x,z,9.48,2.96,null,{margin:.67})
  plate(d.hull,C.ink,x,.162,z,9.34,.324,2.82,.52,.12,3,false)
  plate(d.copper,C.gold,x,.36,z,9.12,.123,2.64,.49,.036)
  plate(d.hull,C.night,x,1.865,z,8.56,3.03,2.25,.46,.166,3)
  plate(d.frame,C.rim,x,3.44,z,9,.282,2.54,.48,.112,3)
  for(const side of sides){
    const y=1.94
    sign(s<0?0:1,x,y,z+side*1.149,7.95,2.65,side>0?0:PI)
    m.box('light',C.ice,x,3.33,z+side*1.175,7.75,.088,.092)
    for(let j=0;j<6;j++){
      l.box('copper',C.gold,x+side*4.308,.91+.402*j,z,.136,.213,1.06)
    }
  }
  const top=[s*16,7.73,-18.81]
  const path=arc([x,3.53,z],[s*12.69,5.86,z+.37],top,16)
  d.frame.sweep(path,[0,0,1],1.89,t=>1.84-.64*t,C.steel)
  d.hull.sweep(path.map(q=>shift(q,0,0,.934)),[0,0,1],.24,1.02,C.shadow)
  for(const q of sides){
    const cable=path.map(p=>shift(p,s*q*.38,0,1.12))
    signal.line(cable.map(p=>[shift(p,-.097),shift(p,.097)]),s>0?C.ice:C.amber,.54,1.36,.92)
    d.copper.sweep(path.map(p=>shift(p,s*q*.66,0,.73)),[0,0,1],.417,.16,C.gold)
  }
  // A low pair of etched feeder traces sits flush with the walk.
  const entry=[
    [s*1.36,.048,-9.62],[s*2.88,.048,-11.14],[s*8.37,.048,-11.14],
    [s*10.91,.048,-13.68],[s*10.91,.048,z]
  ]
  for(const q of sides){
    const tracks=entry.map(p=>shift(p,s*q*.31,0,-q*.219))
    d.frame.sweep(tracks,[0,1,0],.046,.487,C.rim)
    signal.line(tracks.map(p=>[shift(p,-.114,.037,-s*.094),shift(p,.114,.037,s*.094)]),s>0?C.ice:C.amber,.08,.529,1)
  }
}

export function plaza(site){
  for(const s of sides)path(site,s)
}
