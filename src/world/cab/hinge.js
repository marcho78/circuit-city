import {MathUtils, Vector3} from 'three/webgpu'
import cab from '../../../art/claude/cab/cab.json' with {type:'json'}

const {axis, pivot, thetaOpen} = cab.doors.R
const direction = new Vector3()

// The door starts with a short outboard latch release. Its lift axis then
// pitches forward, keeping the lower trailing corner clear of the raked jamb.
// Use the already eased cab animation fraction so closing retraces the same arc.
export function setCurbDoor(node, easedOpenFraction) {
  const t = MathUtils.clamp(easedOpenFraction, 0, 1)
  const angle = thetaOpen * t
  const degrees = MathUtils.radToDeg(angle)
  const release = MathUtils.smoothstep(degrees, 0, 6)
  const retract = MathUtils.smoothstep(degrees, 0, 15)
  const pitch = MathUtils.smoothstep(degrees, 0, 25)
  const travel = 1 - MathUtils.smoothstep(degrees, 66, MathUtils.radToDeg(thetaOpen))

  // Absolute cab-local coordinates prevent drift on reversals or film scrubs.
  node.position.set(
    pivot[0] - .015 * retract * travel,
    pivot[1] + .012 * release * travel,
    pivot[2] + .032 * release * travel
  )
  direction.set(axis[0], axis[1], axis[2] * pitch).normalize()
  node.quaternion.setFromAxisAngle(direction, angle)
}
