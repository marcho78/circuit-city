import {Fabric,materials} from './mac/fabric.js'
import {plantings,court} from './mac/garden.js'
import {canopy} from './mac/station.js'
import {memory} from './mac/memory.js'
import {showrooms} from './mac/showrooms.js'
import {quay} from './mac/quay.js'
import {hardware} from './mac/hardware.js'
import {meridian} from './mac/atrium.js'

export default function district(world,a,kit){
  const finishes=materials()
  const f=new Fabric(a.root,finishes,'Silicon Quay')
  const near=new Fabric(a.detail.root,finishes,'Quay details')
  const tick=[]
  const ctx={a,world,kit,f,near,tick}
  a.skipFill=true
  a.skipPorts=true
  a.customSign=true
  ctx.tree=plantings(ctx)
  meridian(ctx)
  court(ctx)
  canopy(ctx)
  memory(ctx)
  showrooms(ctx)
  quay(ctx)
  hardware(ctx)
  a.updateDistrict=time=>{for(const update of tick)update(time)}
  f.flush()
  near.flush()
  return true
}
