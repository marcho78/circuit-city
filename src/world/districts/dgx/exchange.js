import {PI,TAU,group,raw,mat} from '../../../render/parts.js'
import {Loft,span,arc,plate,shift} from './draft.js'
import {C} from './finish.js'

const sides=[-1,1]
const tilt=-.184
const baseZ=-31.4
const middle=13.82
const radius=12.51
const rotorY=17.62

const zAt=y=>baseZ+(y-middle)*tilt
// A split, backwards-raked arch opens the whole boulevard underneath it.
function gateway({d,m,l,kit,a,sign,signal}){
  const guide=(s,t,r=0,z=0)=>{
    const angle=t*PI/2
    const y=middle+Math.sin(angle)*(radius+r)
    return [s*Math.cos(angle)*(radius+r),y,zAt(y)+z]
  }
  const arcLine=(s,r,z)=>span(18,t=>guide(s,t,r,z))
  for(const s of sides){
    const hx=s*12.85,hz=zAt(2)
    kit.solid(a,hx,hz,5.28,7.35,null,{margin:2})
    plate(d.shell,C.basalt,hx,.5,hz,5.3,1,7.3,.95,.16)
    plate(d.trim,C.pale,hx,1,hz,5.22,.16,7.12,.93)
    plate(d.shell,C.charcoal,hx,2.25,hz,4.74,2.4,6.62,.86)
    plate(d.bronze,C.copper,hx,3.51,hz,4.9,.24,6.8,.85)
    for(let j=0;j<8;j++){
      const z=hz+(j-3.5)*.61
      l.box('chrome',C.steel,hx-s*2.43,2.31,z,.28,1.86,.34)
      l.box('light',j%3?C.ivy:C.amber,hx-s*2.58,2.93,z,.086,.24,.2)
    }
    const pylon=(r,z)=>[[s*(radius+r),3.4,zAt(3.4)+z],...arcLine(s,r,z)]
    // The main arch is flanked by companion leaves and a green inlay.
    d.shell.sweep(pylon(0,0),[0,0,1],4.7,2.27,C.charcoal)
    d.trim.sweep(pylon(1.17,0),[0,0,1],5.05,.38,C.steel)
    d.bronze.sweep(pylon(-1.19,0),[0,0,1],4.94,.46,C.copper)
    for(const face of sides){
      d.trim.sweep(pylon(.18,face*2.39),[0,0,1],.31,.77,C.pale)
      d.shell.sweep(pylon(-.858,face*2.433),[0,0,1],.237,.37,C.shadow)
      const left=pylon(-.97,face*2.562),right=pylon(-.741,face*2.562)
      signal.strip(left.map((p,i)=>[p,right[i]]),C.acid,1.07,.192,1.144,s*face<0)
      d.trim.sweep(pylon(1.56,face*1.89),[0,0,1],.37,.74,C.steel)
    }
    // Keyed fasteners and separately articulated cooling shoes around the crown.
    for(let i=0;i<13;i++){
      const t=(i+.5)/13
      const p=guide(s,t,1.57),a0=s*t*PI/2
      m.box('chip',C.basalt,...p,.64,1.28,3.48,0,a0)
      l.box('chrome',C.steel,...guide(s,t,1.91),.18,1.04,2.73,0,a0)
      l.box('copper',C.bronze,...guide(s,t,-.343,2.44),1.28,.174,.21,0,a0)
      if(i%2===0)m.box('light',i===6?C.amber:C.ivy,...guide(s,t,.77,2.53),.28,1.01,.21,0,a0)
    }
    const cable=[
      [s*11.33,3.32,zAt(3.32)+.43],
      [s*10.12,8.33,zAt(8.33)+.43],
      [s*9.69,14.33,zAt(14.33)+.43],
      [s*8.32,19.65,zAt(19.65)+.43],
      [s*4.82,24.56,zAt(24.56)+.43]
    ]
    for(let i=0;i<3;i++){
      d.bronze.sweep(cable.map(v=>shift(v,i*.37*s,0,-i*.56)),[0,0,1],.26,.26,i===1?C.bronze:C.copper,7)
    }
    // Buttress extends back to the tower hall, away from the pedestrian opening.
    const kick=arc([s*16.12,.19,-36.24],[s*14.8,11,-35.88],[s*13,16.48,zAt(16.48)],7)
    d.trim.sweep(kick,[0,0,1],2.28,t=>1.8-t*.94,C.patina)
    m.box('chip',C.basalt,s*16.1,.53,-36.2,2.45,1.06,2.93)
    m.box('copper',C.copper,s*16.1,1.08,-36.2,2.38,.13,2.86)
    kit.solid(a,s*16.1,-36.2,2.45,2.93,null,{margin:1.2})
    // Inset pressure consoles with directional signs at pedestrian height.
    l.box('chip',C.black,hx,2.31,hz+3.35,4.22,1.02,.13)
    sign(s===1?'east':'west',hx,2.31,hz+3.424,4.06,.86)
  }
  // Carry both legends beyond the spindle mount so the sign reads from either approach.
  const y=8.87,z=zAt(y)-.35
  plate(d.shell,C.black,0,y,z,23.83,4.13,5.84,.71,.129)
  plate(d.trim,C.steel,0,y+2.08,z,24.07,.17,6.25,.86,.06)
  plate(d.bronze,C.copper,0,y-2.14,z,24.22,.23,6.11,.79,.075)
  for(const s of sides){
    sign('gateway',0,y,z+s*2.943,21.62,4,s<0?PI:0)
    m.box('light',C.leaf,0,y-2.13,z+s*3.079,22.21,.093,.105)
    l.box('light',C.amber,0,y-2.374,z+s*2.45,21.37,.071,.097)
    for(let i=0;i<9;i++)l.box('chrome',C.patina,s*11.93,y,z+(i-4)*.44,.114,3.246,.151)
  }
  for(let i=-8;i<=8;i++) {
    m.box('chrome',C.patina,i*1.36,y-2.27,z,1.18,.19,6.191)
    l.box('light',i%3===0?C.amber:C.mint,i*1.36,y-2.373,z,.83,.067,.466)
  }
}

// The armature has a physical axle. Eight keyed pickups rotate inside the fixed collector.
function flywheel({d,m,l,signal}){
  const z=zAt(rotorY)
  const fixedAxis=[0,0,1]
  const point=(r,t,depth=0)=>[Math.cos(t)*r,rotorY+Math.sin(t)*r,z+depth]
  for(const s of sides){
    const y=rotorY+s*7.36
    m.box('chip',C.patina,0,y,z,2.39,3.12,2.76)
    for(let i=-2;i<=2;i++)m.box('chrome',C.pale,i*.48,y,z+1.24,.17,3.08,.48)
    const strut=arc([s*10.85,10.37,z+1.34],[s*8.3,13.46,z+.72],[s*5.37,15.12,z],5)
    d.trim.sweep(strut,fixedAxis,1.41,.84,C.steel)
    const high=arc([s*10.53,19.21,z-.12],[s*8.5,19.32,z-.44],[s*5,21.05,z-.11],6)
    d.trim.sweep(high,fixedAxis,1.42,.71,C.patina)
  }
  for(const [layer,c,r,w,h,q] of [
    [d.shell,C.charcoal,6.09,2.18,.68,0],[d.bronze,C.copper,6.52,1.91,.24,0],
    [d.lamps,C.acid,5.81,2.29,.143,0],[d.trim,C.pale,6.15,.23,.16,1.23]
  ])layer.sweep(span(64,t=>point(r,t*TAU,q)),fixedAxis,w,h,c)
  for(let i=0;i<32;i++){
    const t=i*TAU/32
    m.box('chrome',i%4?C.steel:C.pale,...point(6.55,t),.95,.42,2.05,0,t)
    l.box('light',i%4?C.ivy:C.white,...point(6.47,t,1.091),.61,.115,.11,0,t)
  }
  for(let i=0;i<8;i++){
    const arc=span(10,u=>{
      const angle=(i+u*.83+.08)*TAU/8
      return [point(6.814,angle,1.153),point(6.24,angle,1.153)]
    })
    signal.strip(arc,i===0?'#d68229':'#598132',.14+i*.09,.24+i*.09,.042,true)
  }
  const rotor=group(d.fabric,'Eight-way rotor',0,rotorY,z)
  const metal=new Loft(),light=new Loft(),trim=new Loft()
  const at=(r,t,q=0)=>[Math.cos(t)*r,Math.sin(t)*r,q]
  for(let i=0;i<8;i++){
    const t=i*PI/4
    const pickup=(r,depth)=>span(8,u=>at(r,t+u*.626,depth))
    metal.sweep(pickup(4.81,0),fixedAxis,1.89,1.41,C.steel)
    light.sweep(pickup(4.98,1),fixedAxis,.145,.45,i===0?C.white:C.acid)
    trim.sweep(pickup(4.37,1.02),fixedAxis,.19,.27,C.copper)
    const blade=arc(at(1.11,t-.41),at(3.05,t-.72),at(4.48,t+.35),10)
    metal.sweep(blade,fixedAxis,1.41,t=>1.25-.68*t,C.patina)
    trim.sweep(blade.map(p=>shift(p,0,0,.732)),fixedAxis,.19,.21,C.copper)
  }
  for(const [body,c,r,w,h,depth] of [
    [metal,C.patina,1.65,2.08,.84,0],[trim,C.copper,1.32,2.38,.51,0],
    [light,C.white,1.11,2.39,.17,0],[metal,C.steel,.536,2.36,1,0]
  ])body.sweep(span(32,t=>at(r,t*TAU,depth)),fixedAxis,w,h,c)
  const iron=mat('Armature · iron',{metal:.72,rough:.31})
  metal.publish(rotor,iron,'Magnetic rotor')
  trim.publish(rotor,mat('Armature · copper',{metal:.8,rough:.27}),'Rotor contacts')
  const rotorLight=raw('Armature · data light','#fff',3.21)
  light.publish(rotor,rotorLight,'Eight data lanes',false)
  // A rear spine carries the entire cantilever on a central shaft.
  m.box('chip',C.basalt,0,rotorY,z-1.72,.71,11.94,.87)
  m.put('cyl','chrome',C.pale,0,rotorY,z-.22,1.41,3.54,1.41,0,0,PI/2)
  m.put('cyl','light',C.leaf,0,rotorY,z+1.53,1.03,.123,1.03,0,0,PI/2)
  m.put('cyl','chrome',C.pale,0,rotorY,z-2.06,1.56,.457,1.56,0,0,PI/2)
  m.put('cyl','light',C.amber,0,rotorY,z-2.29,1.047,.106,1.047,0,0,PI/2)
  return (t,advance,load)=>{
    rotor.rotation.z=t*.376+advance
    iron.emissive.setRGB(.047*load,.169*load,.031*load)
    rotorLight.color.setRGB(2.46+load*.34,2.46+load*.97,2.46+load*.26)
  }
}

export function exchange(site){
  gateway(site)
  return flywheel(site)
}
