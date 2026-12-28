import {float,getViewPosition,mix,smoothstep,uniform,uv,vec3,vec4} from 'three/tsl'

// The same ellipsoidal front illuminates the tracks, window interiors and
// surrounding stone. Fade the spill below the boards and outside the city.
export function waveField(wave,p){
  const radius=p.sub(wave.origin).mul(vec3(1,.7,1)).length()
  const behind=wave.radius.sub(radius)
  const change=smoothstep(-2,2,behind)
  const enabled=mix(wave.wasActive,wave.active,change)
  const accent=mix(wave.previous,wave.next,change)
  const flash=behind.abs().div(radius.mul(.006).add(.91)).negate().exp()
  return {radius,behind,change,enabled,accent,flash}
}
export function illumination(world,depth,input){
  const {camera,wave}=world
  const local=getViewPosition(uv(),depth.r,uniform(camera.projectionMatrixInverse))
  const p=uniform(camera.matrixWorld).mul(vec4(local,1)).xyz
  const {behind,radius,flash}=waveField(wave,p)
  const aura=behind.sub(2.71).abs().div(radius.mul(.017).add(6)).negate().exp()
  const level=smoothstep(-4,.84,wave.radius)
  const ground=smoothstep(-5,0,p.y).mul(smoothstep(100,134,p.y).oneMinus())
  const reach=smoothstep(630,819,radius).oneMinus()
  const mask=level.mul(ground).mul(reach)
  const hot=wave.next.mul(.86).add(vec3(.13,.115,.086))
  const echo=behind.sub(7.22).abs().mul(1.63).negate().exp().mul(.125)
  const brightness=aura.mul(.165).add(flash.mul(.731)).add(echo)
  // Local bounce light picks up the surface relief instead of flattening it.
  return input.add(hot.mul(brightness).mul(mask).mul(input.mul(1.3).add(.41)))
}
