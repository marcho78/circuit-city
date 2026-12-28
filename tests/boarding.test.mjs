import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {createBoarding,transferAt} from '../src/world/boarding.js'
import {buildCommuterCast,sampleCommuterState} from '../src/world/commuters/paths.js'
import {carriageFrames} from '../src/world/articulation.js'
import {doorRig} from '../src/world/tram-doors.js'
import {riders} from '../src/world/riders.js'
import {trainAt,trainDocked,PLATFORM,STEP,LOOP} from '../src/world/layout.js'
import station from '../art/claude/out/station_collision.json' with {type:'json'}
import seats from '../art/claude/out/seats.json' with {type:'json'}

const {hypot,abs,max}=Math
const people=[0,1,2,3,4]

test('The same rider stays with each train and transfers to the next service',()=>{
  // All twenty combinations of five people and four trams.
  for(let i=0;i<20;i++){
    const start=i*STEP,id=i%5
    const train=trainDocked(start,0),next=trainDocked(start+STEP,0)
    assert.equal(transferAt(start-.001,id).train,train)
    assert.equal(transferAt(start+2.84,id).train,null)
    assert.equal(transferAt(start+STEP+5.6,id).train,next)
    assert.equal(transferAt(start+STEP+LOOP-.001,id).train,next)
    for(const offset of [0,2.1,4.33,6,12,27.66]){
      const occupied=people.map(j=>transferAt(start+offset,j).train).filter(n=>n!==null)
      assert.equal(occupied.length,new Set(occupied).size)
      assert.equal(occupied.length,offset<5.53?3:4)
    }
  }
})

test('The transfer clears the ramp, platform cast, train interior, other walker and starting view',()=>{
  const actors=buildCommuterCast().filter(a=>a.id.startsWith('om-plat-'))
  const poles=seats.poles.filter(p=>abs(p.x)<1)
  for(let frame=0;frame<STEP*20*12;frame++){
    const time=frame/12
    const walkers=people.map(id=>transferAt(time,id)).filter(r=>r.train===null)
    if(walkers.length===2)assert.ok(hypot(walkers[0].x-walkers[1].x,walkers[0].z-walkers[1].z)>1.2)
    for(const {x,z} of walkers){
      if(z<2){
        assert.notEqual(trainDocked(time,0),null)
        for(const p of poles)assert.ok(hypot(p.x-x,p.z-z)>.4)
        for(const [u,v] of riders)assert.ok(hypot(u-x,v-z)>.85)
        continue
      }
      assert.ok(hypot(x,z-7.75)>1.5)
      assert.ok(z<12)
      assert.ok(abs(x-5.65)>2.4||abs(z-3.62)>.7)
      for(const a of actors){
        const other=sampleCommuterState(a,time)
        assert.ok(hypot(x-other.x,z-other.z)>.9,'Too close to '+a.id)
      }
      for(const p of station.obstructions){
        const d=p.type==='circle'?hypot(x-p.x,z-2.35-p.z)-p.r:
          hypot(max(0,p.x0-x,x-p.x1),max(0,p.z0+2.35-z,z-p.z1-2.35))
        assert.ok(d>.48,p.what)
      }
    }
  }
})

test('The rig plants shoes on the centre tread and survives seeks and a fallback model',()=>{
  const camera=new T.PerspectiveCamera(62,1.7,.1,1500)
  camera.position.set(0,7.1,11)
  camera.lookAt(0,6,1)
  const trains=Array.from({length:4},()=>({root:new T.Group(),sections:Array.from({length:3},()=>new T.Bone())}))
  const scene=new T.Scene(),world={camera,scene,trains,heroModels:{tram:trains.map(()=>({visible:true}))}}
  const boarding=createBoarding(world)
  const root=scene.getObjectByName('Amber Line • Omarchy transfer')
  boarding(1.72)
  assert.equal(root.visible,false)
  const draw=time=>{
    trains.forEach((tram,n)=>{
      const pose=trainAt(time,n),p=carriageFrames(pose.s)[1]
      tram.doors??=doorRig(tram.sections)
      tram.doors.align(pose)
      tram.root.matrix.makeRotationFromEuler(new T.Euler(0,p.angle,p.slope,'YXZ')).setPosition(p.x,p.y,p.z)
    })
    boarding(time)
    scene.updateMatrixWorld(true)
    return root.children.filter(o=>o.isSkinnedMesh&&o.visible)
  }
  const snapshot=draw(4.56).map(o=>o.matrix.toArray())
  assert.equal(snapshot.length,2)
  const landing=new Set()
  const ankle=new T.Vector3(),scale=new T.Vector3()
  const soles=new Map(),v=new T.Vector3()
  for(const id of people)for(let frame=0;frame<=6*48;frame++){
    const t=id*STEP+frame/48
    for(const mesh of draw(t)){
      const index=Number(mesh.name.split(' ').at(-1)),s=transferAt(t,index)
      const bones=mesh.skeleton.bones
      assert.equal(bones.length,24)
      if(s.z>.85&&s.z<2.65){
        const door=trains[trainDocked(t,0)].doors.bones
        const position=mesh.geometry.attributes.position
        if(!soles.has(mesh)){
          const indices=[]
          for(let i=0;i<position.count;i++)if(position.getY(i)<.025)indices.push(i)
          soles.set(mesh,indices)
        }
        for(const i of soles.get(mesh)){
          v.fromBufferAttribute(position,i)
          mesh.applyBoneTransform(i,v).applyMatrix4(mesh.matrix)
          const base=v.z>1.985?0:v.z>1.671?.182:v.z>1.31?.367:.365
          assert.ok(v.y-PLATFORM>=base-.0001,'Shoe penetrated the threshold')
          if(base===.182){
            assert.ok(door[7].matrix.elements[14]>.56,'Tread not extended')
            assert.ok(abs(door[6].matrix.elements[12])>.63,'Doorway not clear')
          }
        }
      }
      const hs=scale.setFromMatrixScale(mesh.matrix).y
      for(const f of s.feet){
        ankle.setFromMatrixPosition(bones[f.side===1?6:10].matrixWorld)
        assert.ok(hypot(ankle.x-f.x,ankle.y-PLATFORM-f.y-.09*hs,ankle.z-f.z)<.0001)
        if(f.planted&&f.z>1.68&&f.z<1.98&&abs(f.pitch)<.001){
          assert.ok(abs(f.y-.182)<.0001)
          assert.ok(abs(f.x)<.42)
          landing.add(index+' '+(f.h>1?'in':'out'))
        }
      }
    }
  }
  assert.equal(landing.size,10)
  assert.deepEqual(draw(4.56).map(o=>o.matrix.toArray()),snapshot)
})

test('Third-person clearance protects camera and hero from transfer riders ONLY while avatar.root.visible',()=>{
  const camera=new T.PerspectiveCamera(62,1.6,.1,1500)
  const trains=Array.from({length:4},()=>({root:new T.Group(),sections:Array.from({length:3},()=>new T.Bone())}))
  const scene=new T.Scene()
  const avatarRoot=new T.Group()
  avatarRoot.visible=false
  avatarRoot.position.set(0,PLATFORM,7.75)
  scene.add(avatarRoot)
  const world={camera,scene,trains,avatar:{root:avatarRoot},heroModels:{tram:trains.map(()=>({visible:true}))}}
  const boarding=createBoarding(world)
  const root=scene.getObjectByName('Amber Line • Omarchy transfer')

  const draw=time=>{
    trains.forEach((tram,n)=>{
      const pose=trainAt(time,n),p=carriageFrames(pose.s)[1]
      tram.doors??=doorRig(tram.sections)
      tram.doors.align(pose)
      tram.root.matrix.makeRotationFromEuler(new T.Euler(0,p.angle,p.slope,'YXZ')).setPosition(p.x,p.y,p.z)
    })
    boarding(time)
    scene.updateMatrixWorld(true)
    return root.children.filter(o=>o.isSkinnedMesh&&o.visible)
  }

  // At t=10.035, transfer 0 stands at display (4.32, 7.33). Park camera 0.45 m away looking toward hero.
  camera.position.set(3.92,PLATFORM+1.58,7.18)
  camera.lookAt(0,PLATFORM+1.4,7.75)
  camera.updateMatrixWorld()

  // 1. With avatar.root.visible = false, transfer 0 remains completely untouched
  const fpMeshes=draw(10.035)
  assert.ok(fpMeshes.some(m=>m.name==='Transfer · rider 0'),'First-person must keep transfer 0 untouched')
  const fpMatrices=fpMeshes.map(m=>m.matrix.toArray())

  // 2. With avatar.root.visible = true, near-lens transfer 0 is cleanly cleared
  avatarRoot.visible=true
  const tpMeshes=draw(10.035)
  assert.equal(tpMeshes.some(m=>m.name==='Transfer · rider 0'),false,'Third-person must prevent near-lens transfer blocking')

  // 3. Smooth avoidance when hero stands along transfer 0's return promenade (z~10.2, x~0.6, t~15..20s)
  const targetSample=transferAt(17.4,0)
  avatarRoot.position.set(targetSample.x,PLATFORM,targetSample.z)
  camera.position.set(targetSample.x,PLATFORM+1.8,targetSample.z-3.8)
  camera.lookAt(targetSample.x,PLATFORM+1.4,targetSample.z)
  camera.updateMatrixWorld()
  const pos=new T.Vector3()
  for(let t=15.0;t<=19.5;t+=.05){
    for(const m of draw(t)){
      if(m.name!=='Transfer · rider 0')continue
      pos.setFromMatrixPosition(m.matrix)
      const dHero=hypot(pos.x-avatarRoot.position.x,pos.z-avatarRoot.position.z)
      assert.ok(dHero>=.67,`Transfer 0 overlapped hero at t=${t.toFixed(2)} (d=${dHero.toFixed(2)}m)`)
      assert.ok(pos.z>=3.24&&pos.z<=11.76,`Deflected transfer left safe platform deck (z=${pos.z.toFixed(2)})`)
    }
  }

  // 4. Disabling third-person immediately restores exact nominal matrices
  avatarRoot.visible=false
  camera.position.set(3.92,PLATFORM+1.58,7.18)
  camera.lookAt(0,PLATFORM+1.4,7.75)
  camera.updateMatrixWorld()
  assert.deepEqual(draw(10.035).map(m=>m.matrix.toArray()),fpMatrices)
})
