import {createPassengers} from './riders.js'
import {createBoarding} from './boarding.js'
import {createCommuters} from './commuters.js'
import {addStreets} from './streets.js'
import {addAmbience} from './ambience.js'
import {addModels} from './models.js'
import {addSignage} from './signage.js'
import {addTransit} from './transit.js'
import {runningLights} from './rolling-light.js'
import {boards,haloBoard,fsdBoard,orbitBoard} from './layout.js'
import {markRoofs} from './catalog.js'
import {addBlocks} from './blocks.js'
import {addSubstrate} from './substrate.js'
import {addAvenue} from './avenue.js'
import {createCab} from './cab/car.js'
import {addOrbitalNetwork} from './orbital.js'
import {assembleHardware} from './silicon.js'
import {etchBoards} from './etching.js'
import {bootSignal} from './boot-signal.js'
import {fitAtlases} from '../render/parts.js'

export function buildCity(world){
  for(const b of boards) {
    const a=addBlocks(world,b)
    world.areas.push(a)
  }
  const ambience=addAmbience(world)
  const transit=addTransit(world)
  const lights=runningLights(world)
  addSignage(world)
  addStreets(world)
  world.halo=addBlocks(world,haloBoard)
  world.fsd=addBlocks(world,fsdBoard)
  world.orbit=addBlocks(world,orbitBoard)
  const updateOrbit=addOrbitalNetwork(world)
  world.islands=[...world.areas,world.halo,world.fsd,world.orbit]
  const commuters=world.commuters=createCommuters(world)
  addAvenue(world)
  for(const a of [world.halo,world.fsd,world.orbit]){
    markRoofs(a)
    // Navigation partitions follow the tram stops. Insert an expansion's
    // obstacles in each overlapping partition, in that station's frame.
    for(const i of a===world.halo?[0,3]:a===world.orbit?[1]:[0]){
      const near=world.areas[i]
      for(const f of a.solids)near.solids.push({...f,x:f.x+a.b.x-near.b.x,z:f.z+a.b.z-near.b.z})
    }
  }
  const names=['tower','tram','station']
  const drafts=import.meta.env.DEV?(new URLSearchParams(location.search).get('draft')||'').split(','):[]
  const models=Object.fromEntries(names.map(name=>[name,(drafts.includes(name)?'/art/claude/out/':import.meta.env.BASE_URL+'models/')+name+'.glb']))
  addModels(world,models)
  const cabAsset=(drafts.includes('cab')?'/art/claude/cab/':import.meta.env.BASE_URL+'models/')+'cab.glb'
  world.cabReady=createCab(world,cabAsset).then(car=>{
    world.cab=car
    car.root.visible=false
  })
  const passengers=createPassengers(world)
  const boarding=createBoarding(world)
  fitAtlases(world)
  for(const a of world.islands){
    addSubstrate(world,a)
    a.main.flush();a.detail.flush(false)
  }
  const hardware=assembleHardware(world)
  const etch=etchBoards(world)
  const boot=bootSignal(world)
  world.tick=(time)=>{
    for(const {spin,rate} of world.fans)spin.rotation.y=time*rate
    for(const a of world.islands){
      const inspecting=world.inspecting===a
      a.detail.root.visible=inspecting||world.camera.position.distanceTo(a.root.position)<(world.hires?540:215)
      if(a.inspection)a.inspection.value=inspecting?1:0
      a.updateDistrict?.(time)
    }
    world.signalTime.value=time
    updateOrbit(time)
    ambience(time)
    transit(time)
    hardware()
    etch(world.hardware)
    boot()
    lights()
    commuters.update(time)
    world.modelLOD()
    passengers(time)
    boarding(time)
    world.repaint(time)
    world.update(time)
    world.time=time
  }
  return world
}
