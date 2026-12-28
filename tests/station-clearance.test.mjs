import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Pilot,validPoint} from '../src/play/pilot.js'
import {boards,walkHeight} from '../src/world/layout.js'

const areas=boards.map(()=>({solids:[]}))
test('Station edging blocks both faces of each rail, including street-level approaches',()=>{
  for(const b of boards)for(const side of [-1,1]){
    const open=(u,v)=>{
      const x=b.x+side*u,z=b.z+v
      return validPoint(areas,x,z,walkHeight(x,z))
    }
    for(const v of [13,27.58,31.42,35,37.54]){
      assert.ok(open(4.65,v)&&open(5.7,v))
      for(const u of [4.9,5.1,5.28])assert.ok(!open(u,v))
    }
    for(const v of [2.26,12.24,12.61])assert.ok(!open(30.5,v))
    assert.ok(open(30.5,3)&&open(30.5,13))
  }
})

test('Both side ramps and the central ramp form a walkable circuit around each corner',()=>{
  for(const [i,b] of boards.entries())for(const side of [-1,1]){
    const p=new Pilot(areas)
    p.spawn(i)
    for(const [u,v] of [[0,38],[5.75,38],[5.75,13],[37.5,13],[37.5,7.75],[0,7.75]]){
      const dx=b.x+u*side-p.x,dz=b.z+v-p.z
      const n=Math.ceil(Math.hypot(dx,dz)/.125)
      for(let j=0;j<n;j++)assert.ok(p.tryMove(dx/n,dz/n),b.id+' at '+[p.x,p.z])
    }
    assert.ok(p.atPlatform)
  }
})
