import {bridges} from './dgx/bridges.js'
import {components} from './dgx/passives.js'
import {conductors} from './dgx/signal.js'
import {cooling} from './dgx/cooling.js'
import {drawing} from './dgx/finish.js'
import {exchange} from './dgx/exchange.js'
import {halls} from './dgx/halls.js'
import {podium} from './dgx/dispatch.js'
import {signage} from './dgx/atlas.js'
import {station} from './dgx/station.js'
import {towers} from './dgx/towers.js'
import {walk} from './dgx/walk.js'

export default function district(_world,a,kit){
  a.customStation=true;a.customSign=true;a.skipFill=true;a.skipPorts=true
  const d=drawing(a)
  const labels=signage(d)
  const signal=conductors(d)
  const site={signal,a,kit,d,m:a.main,l:a.detail,sign:labels.sign}
  const nodes=towers(site)
  a.updateDistrict=signal.connect(a,exchange(site),podium(site))
  station(site)
  bridges(site,nodes)
  halls(site)
  cooling(site)
  walk(site)
  components(site)
  labels.finish()
  signal.finish()
  d.publish()
  return true
}
