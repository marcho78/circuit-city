import {memory} from './memory.js'
import {galleries} from './galleries.js'
import {smooth} from '../../layout.js'
import {atelier} from './atelier.js'
import {crown} from './crown.js'
import {core} from './core.js'
import {plaza} from './plaza.js'

export default function halo(world,a,{solid}){
  a.skipFill=true
  a.skipPorts=true
  a.customSign=true
  a.customStation=true
  const k=atelier(world,a,solid)
  const blades=crown(k),die=core(k),floor=plaza(k)
  galleries(k)
  memory(k)
  k.finish()
  // Absolute time keeps film cuts, repeats and live activation in agreement.
  let start=-Infinity,last=-1
  a.activateHalo=time=>{start=time;last=-1}
  a.updateDistrict=time=>{
    const elapsed=time-start
    const t=elapsed>0&&elapsed<8?elapsed:0
    if(t===last)return
    last=t
    const open=smooth(.16,3.04,t)*(1-smooth(4.82,7.94,t))
    k.materials.pulse.color.setRGB(1,.96,.9).multiplyScalar(1.48+1.68*open)
    blades(t,open)
    die(t,open)
    floor(t)
  }
  a.updateDistrict(0)
  return true
}
