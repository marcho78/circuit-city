import assert from 'node:assert/strict'
import test from 'node:test'
import {Group, Quaternion, Vector3} from 'three/webgpu'
import cab from '../art/claude/cab/cab.json' with {type:'json'}
import {setCurbDoor} from '../src/world/cab/hinge.js'

const {axis, pivot, thetaOpen} = cab.doors.R
const near = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} differs from ${expected}`)
const at = (node, degrees) => setCurbDoor(node, degrees * Math.PI / (180 * thetaOpen))

test('curb hinge retains both artist endpoints and clamps animation overshoot', () => {
  const door = new Group()
  const open = new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), thetaOpen)
  for (const t of [1, -1, 1.1, 0]) {
    setCurbDoor(door, t)
    assert.deepEqual(door.position.toArray(), pivot)
    near(door.quaternion.angleTo(t > 0 ? open : new Quaternion()), 0, 1e-7)
  }
})

test('latch moves out before the main lift and returns gradually above the fender', () => {
  const door = new Group()
  const rest = new Vector3(...pivot)
  at(door, 6)
  const latch = door.position.clone().sub(rest)
  near(latch.z, .032)
  near(latch.y, .012)
  assert.ok(latch.x < 0 && latch.x > -.015)
  assert.ok(Math.abs(door.quaternion.z / door.quaternion.y) < Math.abs(axis[2] / axis[1]) * .2)
  at(door, 66)
  const full = door.position.clone().sub(rest)
  near(full.x, -.015)
  near(full.z, .032)
  at(door, 102)
  assert.ok(door.position.z > rest.z && door.position.z < rest.z + full.z)
})

test('opening and reverse scrubs follow the same continuous cab-local arc on both curbs', () => {
  const cabRoot = new Group(), door = new Group()
  cabRoot.add(door)
  const path = []
  for (let i=0; i<=500; i++) {
    setCurbDoor(door, i/500)
    const {position,quaternion} = door
    if (i>0) {
      const last = path.at(-1)
      assert.ok(position.distanceTo(last.position) < .0025)
      assert.ok(quaternion.angleTo(last.quaternion) < .006)
    }
    near(quaternion.angleTo(new Quaternion()), thetaOpen*i/500, 1e-7)
    path.push({position:position.clone(),quaternion:quaternion.clone()})
  }
  cabRoot.rotation.y = Math.PI
  for (let i=500; i>=0; i--) {
    setCurbDoor(door, i/500)
    const {position,quaternion} = path[i]
    assert.ok(door.position.equals(position) && door.quaternion.equals(quaternion))
    const world = door.getWorldPosition(new Vector3())
    near(world.x, -position.x)
    near(world.y, position.y)
    near(world.z, -position.z)
  }
})
