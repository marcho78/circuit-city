import * as T from 'three/webgpu'
import {uniform,uv,smoothstep} from 'three/tsl'
import {TAU} from '../../../render/parts.js'
import {smooth} from '../../layout.js'
import {Loft,uvLength} from './atelier.js'

export function sequence(site){
  const strips=new Loft(),updates=[]
  const progress=uniform(-2),clock=uniform(0)
  function line(rows,tint,start,stop,cycles=1){
    const k=strips.pos.length/3
    strips.sheet(rows,tint)
    const p=uvLength(rows.map(q=>q[0]),1)
    for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].length;j++){
      const dst=(k+i*rows[i].length+j)*2
      strips.uv[dst]=start+(stop-start)*p[i]
      strips.uv[dst+1]=p[i]*cycles-start*.142
    }
  }
  function publish(){
    const at=uv().x
    const pace=uv().y.sub(clock).mul(TAU).cos()
    const lead=progress.sub(at),back=progress.add(at.mul(.64)).sub(7.52)
    const rising=smoothstep(-.16,.14,lead)
    const tail=smoothstep(.04,.41,back).oneMinus()
    const charge=smoothstep(.09,.52,lead).oneMinus().mul(14)
    const release=smoothstep(-.09,.035,back).mul(10)
    const run=rising.mul(tail).mul(charge.add(release).add(2.78))
    const light=smoothstep(.85,.998,pace).mul(3.35).add(.96).add(run)
    const material=new T.MeshBasicNodeMaterial({name:'Vision • dual signal paths',side:T.DoubleSide})
    material.colorNode=light.toVec3()
    strips.publish(site.d.root,material,material.name,false)
  }
  let first=-Infinity
  site.a.triggerVision=time=>{
    if(!Number.isFinite(time)||time>=first&&time<first+8)return false
    first=time
    return true
  }
  site.a.updateDistrict=time=>{
    const t=time-first
    const elapsed=t>=0&&t<8?t:-2
    const load=smooth(.4,2.64,elapsed)*(1-smooth(5.38,7.83,elapsed))
    const shutter=smooth(1.27,2.26,elapsed)*(1-smooth(2.31,3.21,elapsed))
      +.69*smooth(4.38,4.98,elapsed)*(1-smooth(5.12,6.14,elapsed))
    const phase=TAU*smooth(.93,6.93,elapsed)
    clock.value=(time*.216+phase*3/TAU)%1
    progress.value=elapsed
    for(const m of site.coatings)m.emissiveIntensity=.91+.74*load
    for(const move of updates)move(time,elapsed,load,shutter,phase)
  }
  return {line,publish,updates}
}
