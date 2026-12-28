import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {articulate,carriageFrames,pivots} from '../src/world/articulation.js'
import {boards,circuit,pathAt,STEP,STOP,trackHeight,trainAt} from '../src/world/layout.js'

const file=await readFile(new URL('../public/models/tram.glb',import.meta.url))
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
const vector=()=>new T.Vector3()
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} should equal ${b}`)
function meshes(obj){
  const out=[]
  obj.traverse(m=>{if(m.isMesh)out.push(m)})
  return out
}
const batches=items=>items.map(m=>[m.name,m.material.name]).sort()
const original=batches(meshes(scene))
function car(){
  const model=scene.clone(),root=new T.Group(),tram={root}
  root.add(model)
  articulate(model,tram)
  tram.meshes=meshes(model)
  return tram
}
function align(tram,p){
  tram.pose=p
  tram.root.position.set(p.x,p.y,p.z)
  tram.root.rotation.set(0,p.angle,p.slope,'YXZ')
  tram.align()
  tram.root.updateMatrixWorld(true)
}

test('Door leaves and steps reuse the GLB batches and keep rigid triangle boundaries',()=>{
  const a=car(),b=car()
  assert.deepEqual(batches(a.meshes),original)
  assert.equal(a.sections.length,3)
  assert.equal(a.doors.bones.length,18)
  assert.notEqual(a.doors.bones[0],b.doors.bones[0])
  const groups=new Map()
  for(const [j,m] of a.meshes.entries()){
    const g=m.geometry,idx=g.index.array
    assert.equal(g,b.meshes[j].geometry)
    assert.equal(m.material,b.meshes[j].material)
    const {skinIndex:k,skinWeight:w,position:p}=g.attributes
    assert.equal(w.count,p.count)
    for(let i=0;i<idx.length;i+=3){
      const x=k.getX(idx[i]),y=k.getX(idx[i+1]),z=k.getX(idx[i+2])
      if(Math.max(x,y,z)<3)continue
      assert.ok(x===y&&x===z&&x<21,m.name+' has a stretched triangle')
      for(let n=i;n<i+3;n++)assert.equal(w.getX(idx[n]),1)
      if(!groups.has(x))groups.set(x,new Set())
      groups.get(x).add(m.material.name)
    }
  }
  assert.equal(groups.size,18)
  for(const [i,set] of groups){
    if(i%3===1)assert.ok(set.has('CC_Print_Amber')&&set.has('CC_Titanium'))
    else for(const name of ['CC_Glass_Tint','CC_Glass_Black','CC_Rubber','CC_ACCENT_Jade','CC_Print_White']){
      assert.ok(set.has(name),'Leaf '+i+' is missing '+name)
    }
  }
})

test('The platform side opens, dwells and closes in simulation time on every train',()=>{
  const tram=car()
  // Seek across stops, including the unscheduled wait at the final crossing.
  for(let n=0;n<4;n++)for(const station of [0,2,1,3]){
    const at=(station-n)*STEP
    for(const [t,travel,plug,step,drop] of [
      [0,0,0,0,0],[.28,0,.132,undefined,.116],[.73,.3535,.132,.57,.116],
      [1.18,.707,.132,.57,.116],[5.18,.707,.132,.57,.116],[5.63,.3535,.132,.57,.116],
      [6.08,0,.132,undefined,.116],[6.30,0,0,0,0],[STOP,0,0,0,0],[20,0,0,0,0]
    ]){
      align(tram,trainAt(at+t,n))
      for(const [j,bone] of tram.doors.bones.entries()){
        const side=j%6<3?1:-1,leaf=j%3-1,active=side===(station<2?1:-1)
        const v=vector().setFromMatrixPosition(bone.matrix)
        near(v.x,active?leaf*travel:0)
        near(v.y,active&&!leaf?-drop:0)
        if(leaf||step!==undefined)near(v.z,active?side*(leaf?plug:step):0)
        else assert.ok(Math.abs(v.z)<=.57)
      }
    }
  }
})

// Intersect the actual skinned triangles, including glass. Every open doorway
// must have a single uninterrupted 1.32 m wide passage through the car side.
// For the opposing and shut doors also probe across the seam and both panes.
function checkPassages(tram,open){
  const {x,y,z}=tram.pose
  const checks=[]
  for(const s of [1,-1])for(const d of [-4.9,0,4.9]){
    const box=new T.Box3(vector().set(x+d-.66,y+.373,z+(s>0?1.27:-2)),
      vector().set(x+d+.66,y+2.532,z+(s>0?2:-1.27)))
    const clear=open&&s===1,rays=[]
    if(!clear)for(const dx of [-.63,-.31,0,.31,.63])for(const h of [.395,.71,1.02,1.14,1.196,1.8,2.51]){
      rays.push(new T.Ray(vector().set(x+d+dx,y+h,z+2*s),vector().set(0,0,-s)))
    }
    checks.push({box,clear,rays,d,s})
  }
  const tri=new T.Triangle(),hit=vector()
  for(const m of tram.meshes){
    const g=m.geometry,idx=g.index.array
    const v=Array.from({length:g.attributes.position.count},(_,i)=>m.getVertexPosition(i,vector()).applyMatrix4(m.matrixWorld))
    for(let i=0;i<idx.length;i+=3){
      tri.a=v[idx[i]];tri.b=v[idx[i+1]];tri.c=v[idx[i+2]]
      if(Math.max(Math.abs(tri.a.z-z),Math.abs(tri.b.z-z),Math.abs(tri.c.z-z))<1.27)continue
      for(const {box,clear,rays,d} of checks){
        if(!clear&&!rays.length||!box.intersectsTriangle(tri))continue
        assert.ok(!clear,m.name+' blocks door '+d+' at '+tram.pose.at)
        for(let r=rays.length-1;r>=0;r--){
          if(rays[r].intersectTriangle(tri.a,tri.b,tri.c,false,hit)&&box.containsPoint(hit))rays.splice(r,1)
        }
      }
    }
  }
  for(const {rays,d,s} of checks)assert.equal(rays.length,0,'Gap in closed door at '+d+' on side '+s)
}
test('All twelve platform openings are clear and no glass or armrest bridges the gap',()=>{
  const tram=car()
  align(tram,trainAt(0));checkPassages(tram,false)
  for(const i of boards.keys()){
    align(tram,trainAt(i*STEP+2));checkPassages(tram,true)
  }
})

test('Stowed treads clear the rail ramps and follow the same pivots as the riders',()=>{
  const tram=car(),p=vector(),corners=new Map()
  for(const m of tram.meshes){
    const {position,skinIndex}=m.geometry.attributes
    for(let i=0;i<position.count;i++){
      const id=skinIndex.getX(i)
      if(id<3||position.getY(i)>.25)continue
      const local=vector().fromBufferAttribute(position,i)
      corners.set(local.toArray().join(','),[local,m.skeleton.bones[id]])
    }
  }
  assert.equal(corners.size,24)
  let clearance=Infinity
  for(let s=0;s<circuit;s+=.5){
    align(tram,{...pathAt(s),at:-1,local:12,s})
    const frames=carriageFrames(s)
    for(const [i,body] of tram.sections.entries()){
      const f=frames[i]
      p.set(pivots[i],0,0).applyMatrix4(body.matrixWorld)
      near(p.x,f.x);near(p.y,f.y);near(p.z,f.z)
      for(const joint of body.children)assert.ok(joint.matrixWorld.equals(body.matrixWorld))
    }
    for(const [v,joint] of corners.values()){
      p.copy(v).applyMatrix4(joint.matrixWorld)
      clearance=Math.min(clearance,p.y-trackHeight(p.x,p.z))
    }
  }
  assert.ok(clearance>.04,'Tread rail clearance '+clearance)
})
