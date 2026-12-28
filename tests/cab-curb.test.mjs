import assert from 'node:assert/strict'
import test from 'node:test'
import {cabStops} from '../src/world/cab/route.js'
import {arrivalLens,curb,emptyCab,itinerary,movingLens,placeAtCurb} from '../src/play/ride/journey.js'
import {Pilot} from '../src/play/pilot.js'

test('Clock Terrace leaves C627 clear during pickup, inspection and exit',()=>{
  const plan=itinerary(0,4)
  const guest=new Pilot([])
  placeAtCurb(guest,0)
  assert.deepEqual([guest.x,guest.z],[-65.5,49.85])
  // Near corner of the plated terminal, rounded out to include its trim.
  function clear({p:[x,,z]}){
    assert.ok(Math.hypot(Math.max(0,-63.68-x),Math.max(0,49.01-z))>.26)
  }
  for(const aspect of [320/844,390/844,.72,.94,1.6,2.33]){
    for(let n=0;n<=100;n++){
      const t=plan.ready*n/100,remaining=cabStops[0].s-plan.pickup(t).s
      clear(arrivalLens(0,t,plan.approach.duration,aspect,0,0,0,remaining))
    }
    for(let n=0;n<=32;n++)for(let k=0;k<=20;k++){
      const yaw=-.13+1.63*n/32
      clear(arrivalLens(0,plan.ready,plan.approach.duration,aspect,yaw,0,k/20))
    }
  }
})

test('The vacated cab reserves only the curb-side door sweep and releases it at the latch',()=>{
  for(const i of cabStops.keys()){
    const car=emptyCab(i)
    assert.equal(car.contains(...curb(i)),false)
    assert.equal(car.contains(...curb(i,0,-1.65)),false)
    assert.equal(car.contains(...curb(i,1.78,1.8)),false)
    assert.equal(car.contains(...curb(i,0,2.32)),false)
    for(let n=0;n<=20;n++){
      if(n)car.advance(.1)
      assert.ok(car.state.door>0)
      for(const x of [-.98,0,1.45])for(const z of [1.25,1.65,2.25])
        assert.ok(car.contains(...curb(i,x,z)))
    }
    car.advance(.27)
    assert.equal(car.state.door,0)
    assert.equal(car.state.speed,0)
    assert.equal(car.contains(...curb(i,0,1.65)),false)
    assert.ok(car.contains(...curb(i,0,.95)))
  }
})

test('The low exterior cameras stay off the Omarchy pedestrian lane at full left lock',()=>{
  for(const view of [2,3]){
    const {p}=movingLens(null,cabStops[1].s,view,-1.61,-.68,2.39)
    assert.ok(p[2]-44.03>.5)
  }
})
