import { gardens } from './win/gardens.js'
import { thermal } from './win/thermal.js'
import { hardware } from './win/hardware.js'
import { library } from './win/library.js'
import { glasshouse } from './win/glasshouse.js'
import { market } from './win/market.js'
import { station,wayfinding } from './win/station.js'
import { memory } from './win/memory.js'
import { gardenKit } from './win/fabric.js'
import { addPlanting } from './win/planting.js'
import { processors } from './win/processors.js'

// The Memory Gardens district is laid out in the local coordinates of its
// paired processor sockets and runs on the same transit clock as Omarchy.
export default function district(world,a,kit) {
  a.skipFill=true
  a.skipPorts=true
  a.customSign=true
  a.customStation=true
  const k=gardenKit(world,a,kit)
  addPlanting(k)
  processors(k)
  memory(k)
  station(k)
  wayfinding(k)
  market(k)
  glasshouse(k)
  library(k)
  hardware(k)
  thermal(k)
  gardens(k)
  k.finish()
  return true
}
