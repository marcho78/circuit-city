import {test} from 'node:test'
import assert from 'node:assert/strict'
import {boards,pathAt,trainAt,circuit,trackHeight,distance,walkHeight,nearest,trainDocked,STEP,PLATFORM,LOOP,STOP,schedule} from '../src/world/layout.js'
test('Every turn and bridge is continuous and stays on the circuit',()=>{
  let p=pathAt(0)
  for(let s=0;s<circuit;s+=.25){
    const next=pathAt(s)
    assert.ok(Math.hypot(next.x-p.x,next.z-p.z,next.y-p.y)<.26)
    assert.ok(Number.isFinite(walkHeight(next.x,next.z)), JSON.stringify(next))
    p=next
  }
})
test('The same simulation drives arrival, departure and ticketing',()=>{
  for(const [i,b] of boards.entries()){
    assert.equal(nearest(b.x,b.z),i)
    const p=pathAt(distance[i])
    assert.ok(Math.hypot(p.x-b.x,p.z-b.z)<1e-6)
    assert.equal(trackHeight(p.x,p.z),PLATFORM)
    assert.equal(walkHeight(p.x,p.z+7),PLATFORM)
    for(let t=-LOOP;t<LOOP;t+=.5){
      const dock=trainDocked(t,i)
      if(dock!==null){assert.equal(trainAt(t,dock).at,i); assert.ok(schedule(t,i)[0].seconds<=Math.ceil(STOP))}
      else assert.ok(![0,1,2,3].some(n=>trainAt(t,n).at===i))
    }
  }
  assert.equal(trainAt(STEP).at,1)
})
