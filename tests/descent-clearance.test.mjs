import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Box3,Group,Triangle,Vector3} from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {boards,PLATFORM} from '../src/world/layout.js'
import {Pilot} from '../src/play/pilot.js'
import {createFollower} from '../src/play/follow.js'
import {dive,diveDuration} from '../src/play/lens.js'

// Cover both the camera and its entire near plane, including between samples.
// The bounding sphere is independent of the camera's roll and aim.
function approach(aspect,third){
  const player=new Pilot(boards.map(()=>({solids:[]})))
  const follower=createFollower({root:{},pose:()=>0})
  const end=follower.update(player,0,diveDuration,aspect,third,true).view
  const path=[]
  let prev
  for(let tick=0;tick<=diveDuration*100;tick++){
    const {p,fov}=dive(tick/(diveDuration*100),aspect,end)
    const near=.082+Math.max(0,p[1]-70)*.038
    const size=near*Math.tan(fov*Math.PI/360)
    const radius=Math.hypot(near,size,aspect*size)
    const point=new Box3().setFromPoints([new Vector3(...p)]).expandByScalar(radius)
    if(prev)path.push({tick,box:prev.union(point)})
    prev=point
  }
  return path
}

test('the landing clears the station roof and ribs in both perspectives on wide and tall screens',async()=>{
  const data=await readFile(new URL('../public/models/station.glb',import.meta.url))
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  const base=new Group()
  base.position.set(0,PLATFORM,2.35)
  base.add(scene)
  base.updateMatrixWorld(true)
  // The shoulder camera stops just outside the canopy. Include a metre
  // around the station when selecting the nearby parts of its path.
  const station=new Box3().setFromObject(base).expandByScalar(1)
  const sweeps=[]
  for(const aspect of [390/844,9/16,16/10,16/9,21/9])for(const third of [false,true]){
    const path=approach(aspect,third).filter(({box})=>box.intersectsBox(station))
    assert.ok(path.length,'The approach must reach the platform')
    // Only station faces close to this path need triangle tests.
    const bounds=path.reduce((b,s)=>b.union(s.box),new Box3())
    sweeps.push({aspect,third,path,bounds})
  }
  const tri=new Triangle(),face=new Box3()
  let faces=0
  scene.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material.name==='CC_Figure')return
    const {index,attributes:{position}}=mesh.geometry
    const vertex=(v,i)=>v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
    for(let i=0;i<(index?.count??position.count);i+=3){
      vertex(tri.a,i)
      vertex(tri.b,i+1)
      vertex(tri.c,i+2)
      faces++
      face.setFromPoints([tri.a,tri.b,tri.c])
      for(const {aspect,third,path,bounds} of sweeps){
        if(!bounds.intersectsBox(face))continue
        for(const {box,tick} of path)if(box.intersectsBox(face)&&box.intersectsTriangle(tri)){
          assert.fail(mesh.name+' intersects the camera at '+tick/100+'s, aspect '+aspect+', third person '+third)
        }
      }
    }
  })
  assert.ok(faces>1000,'Expected the complete station model')
})
