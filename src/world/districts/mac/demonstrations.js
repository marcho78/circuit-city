import * as T from 'three/webgpu'
import {vec2,vec3,uv,texture,positionWorld,smoothstep,uniform,mix} from 'three/tsl'
import {TAU} from '../../../render/parts.js'
import {smooth,clamp} from '../../layout.js'
import {Fabric} from './fabric.js'

const duration=6
function rig(s,id){
  const pivot=new T.Group(),root=new T.Group()
  pivot.name=id==='sound'?'Acoustic diaphragm':'Variable aperture'
  pivot.add(root);s.a.root.add(pivot)
  return {
    pivot,root,
    mesh:new Fabric(root,s.f.finishes,pivot.name),
    position(x,y,z){pivot.position.set(x,y,z);root.position.set(-x,-y,-z)},
    start:-Infinity,phase:uniform(0),gain:uniform(0)
  }
}

// Two independent, deterministic exhibits. Apply the sound animation only
// inside the waveform and the light animation only inside the diffraction
// disc. The adjacent product graphics, artwork titles and labels stay still.
function display(map,sound,light){
  const m=new T.MeshBasicNodeMaterial({name:'Live exhibitions'})
  const pos=uv(),px=pos.x.mul(2).fract(),py=pos.y.sub(.375).mul(1.6)
  const right=pos.x.step(.5)
  const mask=smoothstep(.139,.346,py).mul(smoothstep(.544,.745,py).oneMinus())
  const soundMask=mask.mul(right.oneMinus()).mul(sound.gain)
  const t=sound.phase,a=px.mul(15).sub(t.mul(7.2)),b=px.mul(24).add(t.mul(4.52))
  const wave=a.sin().mul(.042).add(b.sin().mul(.032)).mul(soundMask)
  const offset=vec2(px.sub(.625).mul(1.6),py.sub(.494))
  const r=offset.length()
  const lightMask=smoothstep(.273,.43,r).oneMinus().mul(right).mul(light.gain)
  const theta=light.phase.mul(2.47).add(r.mul(16).sub(light.phase.mul(4.63)).sin().mul(.47))
  const twist=vec2(offset.x.mul(theta.cos()).sub(offset.y.mul(theta.sin())),offset.x.mul(theta.sin()).add(offset.y.mul(theta.cos())))
  const delta=twist.sub(offset).mul(lightMask).mul(vec2(.3125,.625))
  const tc=pos.add(delta).add(vec2(0,wave))
  const base=texture(map,tc).rgb.mul(1.39)
  const pulse=a.sin().mul(.5).add(.5).pow(3).mul(soundMask)
  const lens=r.mul(40).sub(light.phase.mul(10)).cos().mul(.5).add(.5).pow(2).mul(lightMask)
  const glow=vec3(1,.19,.073).mul(pulse).add(vec3(.15,.71,1).mul(lens))
  m.colorNode=base.mul(pulse.add(lens).mul(1.57).add(1)).add(glow.mul(.41))
  return m
}

function cove(s,sound,light){
  // Locally addressable light strips, in the ceiling and on each demo unit.
  const m=new T.MeshBasicNodeMaterial({name:'Spectral coves',side:T.DoubleSide})
  const x=positionWorld.x.sub(s.a.b.x)
  const right=x.step(0)
  const level=mix(sound.gain,light.gain,right)
  const clock=mix(sound.phase,light.phase,right)
  const band=x.mul(.85).sub(clock.mul(6.3)).sin().mul(.5).add(.5)
  const tone=mix(vec3(1,.19,.048),vec3(.17,.65,1),right)
  m.colorNode=mix(vec3(1,.65,.33).mul(1.95),tone.mul(band.mul(5.3).add(1.6)),level)
  return m
}

export function demonstrations(s,map) {
  const sound=rig(s,'sound'),light=rig(s,'light')
  s.demos={sound,light}
  s.f.finishes.poster=display(map,sound,light)
  s.f.finishes.response=cove(s,sound,light)
  s.a.activateLab=(time,lab)=>{
    if((lab!=='sound'&&lab!=='light')||!Number.isFinite(time))return false
    s.demos[lab].start=time
    return true
  }
  s.tick.push(time=>{
    for(const target of [sound,light]){
      const d=clamp(time-target.start,0,duration)
      target.gain.value=smooth(0,.39,d)*smooth(duration,duration-.62,d)
      target.phase.value=d
    }
    const t=sound.phase.value,l=light.phase.value
    sound.pivot.scale.y=1+sound.gain.value*(.176*Math.sin(t*10.4)+.086*Math.sin(t*16.8))
    light.pivot.rotation.y=l===duration?0:smooth(0,duration,l)*TAU
    light.pivot.scale.x=light.pivot.scale.z=1-.084*light.gain.value*(.64+.36*Math.cos(l*3))
  })
}
