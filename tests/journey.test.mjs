import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import cabSpec from '../art/claude/cab/cab.json' with {type:'json'}
import {setLens} from '../src/play/lens.js'
import {cabRoute,cabStops,cabLength} from '../src/world/cab/route.js'
import {nearestCabStop,itinerary,tripLength,emptyCab,curb,arrivalLens,movingLens} from '../src/play/ride/journey.js'

test('The cabin camera holds both faces on narrow phones and wide screens around the entire loop',()=>{
  const up=new Vector3(0,1,0)
  const distances=[...cabStops.map(p=>p.s),...Array.from({length:96},(_,i)=>cabLength*i/96)]
  for(const aspect of [320/844,390/844,1,1.6,16/9,2.67]){
    const camera=new PerspectiveCamera(60,aspect,.045,1000)
    for(const d of distances){
      setLens(camera,movingLens(null,d,1,0,0,aspect))
      const {x,z,angle}=cabRoute(d)
      const project=v=>v.applyAxisAngle(up,angle).add(new Vector3(x,0,z)).project(camera)
      const centers=[]
      for(const side of ['L','R']){
        const head=new Vector3().fromArray(cabSpec.seats[side].occupant.headCentre)
        centers.push(project(head.clone()))
        // Include both the hairline and an allowance for head turns and breathing.
        for(const dx of [-.097,.097])for(const dy of [-.136,.136])for(const dz of [-.128,.128]){
          const v=project(new Vector3(dx,dy,dz).add(head))
          assert.ok(Math.abs(v.x)<.94&&Math.abs(v.y)<.94&&Math.abs(v.z)<1,
            `${side} face clipped at ${d}m, aspect ${aspect}`)
        }
      }
      assert.ok(Math.abs(centers[0].x+centers[1].x)<1e-6)
      assert.ok(Math.abs(centers[0].x-centers[1].x)>.50)
    }
  }
})

test('From every curb the cab can be inspected without going through a door or call post',()=>{
  for(const i of cabStops.keys()){
    const {approach,ready}=itinerary(i,(i+1)%6)
    const [x,z]=curb(i,-3.77,3.51),dir=i<3?1:-1
    for(const aspect of [320/844,390/844,1,1.6,2.333]){
      const start=arrivalLens(i,ready,approach.duration,aspect)
      const end=arrivalLens(i,ready,approach.duration,aspect,0,0,1)
      assert.ok(start.fov>=43&&start.fov<=103)
      assert.ok(end.fov>50&&end.fov<110)
      for(const yaw of [-.13,0,.73,1.5])for(const pitch of [-.36,0,.41]){
        let prev
        for(let j=0;j<=60;j++){
          const {p,look,fov}=arrivalLens(i,ready,approach.duration,aspect,yaw,pitch,j/60)
          assert.ok((p[2]-cabStops[i].z)*dir>1.82)
          assert.ok(Math.hypot(p[0]-x,p[2]-z)>.9)
          assert.ok(Math.hypot(...look.map((v,j)=>v-p[j]))>1.58)
          assert.ok(fov<110&&fov>40)
          if(prev)assert.ok(Math.hypot(...prev.map((v,j)=>v-p[j]))<.152)
          prev=p
        }
      }
    }
  }
})

test('Every Gold Loop pair starts and ends on its physical curb',()=>{
  for(const [i,s] of cabStops.entries()){
    assert.equal(nearestCabStop(...curb(i)),i)
    for(const [j,t] of cabStops.entries()){
      if(i===j)continue
      const plan=itinerary(i,j)
      const ready=plan.pickup(plan.ready)
      assert.ok(ready.arrived&&ready.door===1&&ready.speed===0)
      assert.ok(Math.abs(ready.s-s.s)<.001)
      assert.equal(plan.travel(0).s,ready.s)
      assert.equal(plan.travel(0).door,1)
      assert.ok(Math.abs(tripLength(i,j)+tripLength(j,i)-cabLength)<.001)
      let last=ready
      for(let k=1;k<plan.duration*30;k++){
        const q=plan.travel(k/30)
        assert.ok(q.s>=last.s-1e-7&&q.speed>=0&&q.speed<=15.851)
        assert.ok(!q.door||q.speed===0)
        last=q
      }
      const done=plan.travel(plan.duration+5)
      assert.ok(done.arrived&&done.speed===0&&done.door===1&&done.remaining===0)
      const end=cabRoute(done.s)
      assert.ok(Math.hypot(end.x-t.x,end.z-t.z)<.001)
    }
  }
})
test('The vacated cab closes before moving and yields at the road edge',()=>{
  for(let i=0;i<6;i++){
    const service=emptyCab(i)
    const stop=cabStops[i]
    assert.equal(service.advance(.88).door,1)
    assert.equal(service.advance(1.44).door,0)
    assert.equal(service.state.s,stop.s)
    const pedestrian={...cabRoute(stop.s+13.42),floor:0}
    let q=service.advance(9,pedestrian)
    assert.equal(q.speed,0)
    assert.ok(Math.abs(pedestrian.x-cabRoute(q.s).x)>2.62)
    assert.ok(Math.abs(q.s-stop.s-10.28)<.22)
    assert.equal(service.contains(pedestrian.x,pedestrian.z),false)
    q=service.advance(2,{...pedestrian,z:pedestrian.z+4.21})
    assert.ok(q.speed>3)
    assert.ok(service.contains(cabRoute(q.s).x,cabRoute(q.s).z))
  }
})
