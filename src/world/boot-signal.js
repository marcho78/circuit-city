import * as T from 'three/webgpu'
import {shapes,raw,V} from '../render/parts.js'
import {clamp,mix,smooth} from './layout.js'

// J03, beneath the west cooler, along the -17 m trace, up to the U001
// socket. The shot is driven by height so wider and taller crops agree.
const path=[[-144,-14],[-138,-8],[-110,-8],[-101,-17],[-15,-17],[-7,-25.0]]
const edges=path.slice(1).map(([x,z],i)=>Math.hypot(x-path[i][0],z-path[i][1]))
const length=edges.reduce((a,b)=>a+b)
export const signalProgress=y=>Math.log(649/Math.max(y,1))/Math.log(649/286)

export function bootSignal(world){
  const ink=raw('Current • J03 to U001','#fff',1,{
    map:world.glowMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false
  })
  const halo=new T.InstancedMesh(shapes.card,ink,96)
  halo.frustumCulled=false
  halo.instanceMatrix.setUsage(T.DynamicDrawUsage)
  halo.renderOrder=4
  halo.visible=false
  world.scene.add(halo)
  const matrix=new T.Matrix4(),scale=V(),color=new T.Color()
  let next=0
  function light(x,y,z,w,h,hex,gain){
    if(gain<=0)return
    matrix.makeRotationX(-Math.PI/2).scale(scale.set(w,h,1)).setPosition(x,y,z)
    halo.setMatrixAt(next,matrix)
    halo.setColorAt(next++,color.set(hex).multiplyScalar(gain))
  }
  function point(s){
    let i=0
    while(s>edges[i]&&i<edges.length-1)s-=edges[i++]
    const a=path[i],b=path[i+1],t=clamp(s/edges[i])
    return [mix(a[0],b[0],t),mix(a[1],b[1],t)]
  }
  return ()=>{
    const {y}=world.camera.position
    const u=world.arriving?signalProgress(y):world.idleSignal
    const active=Number.isFinite(u)&&u>0&&u<1.67
    halo.visible=active
    world.ignition.value=active&&world.arriving?(u-1.02)*348:-90
    if(!active)return
    next=0
    const d=u*length
    for(let i=0;i<64;i++){
      const s=d-i*.78
      if(s<0||s>length)continue
      const [x,z]=point(s)
      const gain=1-i/64
      light(x,1.69,z,4.9,4.9,'#ff9a2d',1.68*gain**1.8)
    }
    const [x,z]=point(d)
    const surge=smooth(.93,1.025,u)*(1-smooth(1.05,1.27,u))
    const head=smooth(0,.064,u)*(1-smooth(.98,1.04,u))
    light(x,1.76,z,31,31,'#ffa24c',1.21*head)
    light(x,1.76,z,36,5.4,'#ffd78a',2.91*head)
    light(x,1.79,z,10,10,'#fff7d5',6.8*head)
    const height=world.arriving?Math.max(8.2,68*(1-.915*world.hardware)+1.16):8.2
    light(0,height,-39,78,78,'#63efd1',surge*.58)
    light(0,height,-39,77,6,'#93ffea',surge*1.14)
    light(0,height,-39,14,14,'#f4fff9',surge*2.15)
    halo.count=next
    halo.visible=next>0
    if(next){
      halo.instanceMatrix.needsUpdate=true
      halo.instanceColor.needsUpdate=true
    }
  }
}
