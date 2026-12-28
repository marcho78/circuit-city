import * as T from 'three/webgpu'
import {texture,canvas,raw,shapes,V} from '../render/parts.js'
import {pathAt,smooth} from './layout.js'

// At circuit scale the light from a moving train reads as a signal on the
// copper. Resolve the strip into the individual headlamps on descent.
function lamp(){
  const map=texture(canvas(384,192,(g,w,h)=>{
    const texels=g.createImageData(w,h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=(i+.5)/w,y=(j+.5)/h-.5
      const dx=x-.66,tail=dx<0
      const inner=(dx/(tail?.207:.037))**2+(y/.024)**2
      const flare=(dx/(tail?.317:.103))**2+(y/.114)**2
      const burn=(dx/.058)**2+(y/.086)**2
      const a=(Math.exp(-inner)*.75+Math.exp(-flare)*.19+Math.exp(-burn)*.5)
        *smooth(0,.18,x)
      const f=Math.exp(-inner*.2)
      texels.data.set([255,113+116*f,37+148*f,255*a],(i+j*w)*4)
    }
    g.putImageData(texels,0,0)
  }))
  return raw('Amber Line • running light','#ffffff',5.01,
    {map,transparent:true,blending:T.AdditiveBlending,fog:false,depthWrite:false})
}
export function runningLights(world){
  const lights=new T.InstancedMesh(shapes.card,lamp(),world.trains.length)
  lights.frustumCulled=false
  lights.name='Amber Line • signal'
  lights.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const p=V(),long=V(),across=V(),eye=V(),scale=V(),m=new T.Matrix4(),gain=new T.Color()
  world.scene.add(lights)
  return ()=>{
    lights.visible=false
    if(world.inspecting||world.camera.position.y<11)return
    let count=0
    for(const tram of world.trains){
      const q=tram.pose
      const flux=smooth(6.5,8.2,q.local)*(1-smooth(25.38,28,q.local))
      if(flux===0)continue
      const a=pathAt(q.s+1.6)
      p.set(a.x,a.y+3.96,a.z)
      eye.copy(world.camera.position).sub(p)
      const range=eye.length()
      const intensity=flux*smooth(28,142,range)*(1-.66*smooth(326,664,range))*smooth(7,46,eye.y)
      if(intensity<=0)continue
      eye.normalize()
      long.set(Math.cos(a.angle),Math.sin(a.slope),-Math.sin(a.angle))
      across.crossVectors(eye,long)
      const width=across.length()
      if(width<.001)continue
      across.normalize()
      long.crossVectors(across,eye)
      const bend=1-Math.cos(a.angle-pathAt(q.s-9.5).angle)
      const length=38*(1-.193*smooth(.001,.14,bend))
      scale.set(Math.max(5,length*width),19,1)
      m.makeBasis(long,across,eye).scale(scale).setPosition(p)
      lights.setMatrixAt(count,m)
      lights.setColorAt(count,gain.setScalar(intensity))
      count++
    }
    lights.visible=count>0
    lights.count=count
    if(count){lights.instanceMatrix.needsUpdate=true;lights.instanceColor.needsUpdate=true}
  }
}
