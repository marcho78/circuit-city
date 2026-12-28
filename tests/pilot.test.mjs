import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Pilot,solidOverlap,validPoint} from '../src/play/pilot.js'
import {boards,PLATFORM,walkHeight} from '../src/world/layout.js'
const mocks=boards.map(()=>({solids:[]}))
test('Walk straight off each station via the south ramp without falling',()=>{
  const player=new Pilot(mocks)
  for(let i=0;i<4;i++){
    player.spawn(i)
    for(let k=0;k<420;k++)player.walk(1/60,{forward:-1})
    assert.equal(player.floor,0)
    assert.ok(player.z>boards[i].z+43)
  }
})
test('Ride, wait for a train and step off at the next station',()=>{
  const p=new Pilot(mocks)
  p.spawn(1)
  assert.equal(p.board(11),'wait')
  p.ride(28.07)
  assert.equal(p.onRide,true)
  p.ride(33)
  assert.equal(p.station,1)
  p.ride(41)
  assert.equal(p.ride(56.8),'arrive')
  assert.equal(p.station,2)
  assert.equal(p.riding,false)
  assert.equal(p.atPlatform,true)
})
test('Scheduling the next stop while stationary after staying aboard does not alight early',()=>{
  const p=new Pilot(mocks)
  p.board(1);p.board(2)
  p.ride(23);p.ride(30)
  assert.equal(p.station,1)
  p.board(30)
  assert.notEqual(p.ride(30.1),'arrive')
  assert.equal(p.ride(57),'arrive')
  assert.equal(p.station,2)
})
test('Cannot fall into a gap between islands, pass walls or walk through railings',()=>{
  assert.equal(validPoint(mocks,182,-81,0),false)
  assert.equal(validPoint(mocks,182,4,0),true)
  assert.equal(validPoint(mocks,9,12.23,PLATFORM),false)
  assert.equal(solidOverlap({x:6,z:3,w:4,d:4,circle:true},7.9,4.9,.25),false)
  assert.equal(solidOverlap({x:6,z:3,w:4,d:4},7.9,4.9,.25),true)
  const p=new Pilot(mocks)
  p.toggleFlight();p.x=190;p.z=41;p.toggleFlight()
  assert.equal(p.fly,false)
  assert.equal(p.atPlatform,true)
})
