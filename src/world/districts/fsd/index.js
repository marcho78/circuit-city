import {residents} from './residents.js'
import {hardware} from './hardware.js'
import {promenade} from './promenade.js'
import {campus} from './campus.js'
import {lobbyEntry,paving} from './entrance.js'
import {signage} from './signs.js'
import {plaza} from './plaza.js'
import {atelier} from './atelier.js'
import {sequence} from './vision.js'
import {processors} from './processors.js'

export default function fsd(world,a,{solid}){
  a.customStation=true;a.customSign=true;a.skipFill=true;a.skipPorts=true
  const site=atelier(a,solid)
  const labels=signage(site)
  site.sign=labels.sign
  site.signal=sequence(site)
  site.entry=s=>lobbyEntry(site,s)
  processors(site)
  paving(site)
  plaza(site)
  campus(site)
  promenade(site)
  hardware(site)
  residents(world,site)
  labels.finish()
  site.signal.publish()
  site.finish()
  return true
}
