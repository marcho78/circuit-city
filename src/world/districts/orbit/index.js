import {plaza} from './plaza.js'
import {crew} from './crew.js'
import {power} from './power.js'
import {works} from './works.js'
import {launch} from './launch.js'
import {colossus} from './colossus.js'
import {form} from './form.js'
import {arrays} from './array.js'
export {antenna} from './registry.js'

export default function orbit(world,a,{solid}){
  a.skipFill=true
  a.skipPorts=true
  a.customSign=true
  a.customStation=true
  const s=form(world,a,solid)
  arrays(s)
  colossus(s)
  launch(s)
  works(s)
  power(s)
  plaza(s)
  crew(world,a)
  s.f.flush()
  s.near.flush()
  let start=-Infinity
  a.linkOrbit=time=>{start=time;return true}
  a.updateDistrict=time=>{
    const t=time-start
    s.age.value=t>=0&&t<11.25?t:-12
    s.clock.value=time
  }
  return true
}
