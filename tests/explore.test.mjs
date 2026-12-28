import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {clearArm,createFollower,followView} from '../src/play/follow.js'
import {dive,diveDuration,setLens} from '../src/play/lens.js'
import {Pilot} from '../src/play/pilot.js'
import {soundscape,stationOffset,stationDrift} from '../src/play/audio.js'
import {boards,allBoards,boardContour,PLATFORM,smooth} from '../src/world/layout.js'
import {packageFor,hardwareWeight} from '../src/world/silicon.js'
import {signalProgress} from '../src/world/boot-signal.js'
import {story} from '../tools/film/story.mjs'

const close=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)
const pilot=()=>new Pilot(boards.map(()=>({solids:[]})))
function rig(){
  const avatar={root:{visible:false},pose(state){this.state=state;return state.distance%1}}
  const follow=createFollower(avatar)
  const p=pilot()
  const tick=(third=true,reduce=false)=>follow.update(p,1/60,0,16/9,third,reduce)
  return {avatar,follow,p,tick}
}

test('the establishing view contains all seven board outlines and the CPU stays in frame as it rises',()=>{
  for(const aspect of [390/844,9/16,1,4/3,16/9,21/9]){
    const cam=new PerspectiveCamera(50,aspect,.03,4500)
    setLens(cam,dive(0,aspect))
    assert.ok(cam.position.y>925)
    for(const board of allBoards)for(const [x,z] of boardContour(board)){
      const q=new Vector3(board.x+x,0,board.z+z).project(cam)
      assert.ok(Math.abs(q.x)<.96&&Math.abs(q.y)<.96,board.id+' at '+aspect)
    }
    let previous=Infinity,flashes=0
    for(let k=0;k<=30*diveDuration;k++){
      const view=dive(k/(30*diveDuration),aspect)
      const h=view.p[1]
      if(k<8*30)assert.ok(h<=previous)
      if(signalProgress(previous)<1&&signalProgress(h)>=1)flashes++
      previous=h
      setLens(cam,view)
      const chip=new Vector3(0,33*(1-.915*hardwareWeight(h)),-39).project(cam)
      assert.ok(Math.abs(chip.x)<.51&&Math.abs(chip.y)<.54)
    }
    assert.equal(flashes,1)
  }
})

test('the film shows hardware, an oblique rise lasting two seconds, then the full skyline before the cut',()=>{
  assert.equal(hardwareWeight(story(0).p[1]),1)
  assert.equal(hardwareWeight(story(7.99).p[1]),0)
  const heights=[]
  let changing=0
  for(let f=0;f<8*24;f++){
    const frame=story((f+.5)/24),y=frame.p[1]
    assert.equal(frame.shot,'Archipelago')
    assert.ok(y<(heights.at(-1)??Infinity))
    if(hardwareWeight(y)>0&&hardwareWeight(y)<1)changing++
    heights.push(y)
  }
  assert.ok(changing>=2*24)
  assert.ok(heights.at(-2)-heights.at(-1)<.2)
  const angle=-Math.asin(story(5.2).dir[1])*180/Math.PI
  assert.ok(angle>42&&angle<57)
})

test('the interactive landing hands off to the chosen view without a jump',()=>{
  for(const aspect of [390/844,16/9])for(const third of [true,false]){
    const {p,follow}=rig()
    const end=follow.update(p,0,10,aspect,third,false).view
    const frame=dive(1,aspect,end)
    for(const [i,value] of end.p.entries())close(frame.p[i],value)
    for(const key of ['pitch','yaw','fov'])close(frame[key],end[key])
    const before=dive(1-1/720,aspect,end)
    assert.ok(Math.hypot(...before.p.map((v,i)=>v-end.p[i]))<.02)
  }
})

test('the courier fits between the timetable and the walking controls on arrival',()=>{
  for(const aspect of [390/844,9/16,1,4/3,16/10,16/9]){
    const {p,follow}=rig(),cam=new PerspectiveCamera(50,aspect,.03,4500)
    const view=follow.update(p,0,10,aspect,true,false).view
    setLens(cam,dive(1,aspect,view))
    const screenY=h=>(1-new Vector3(p.x,p.floor+h,p.z).project(cam).y)/2
    assert.ok(screenY(1.8)>.32)
    assert.ok(screenY(0)<.795)
    assert.ok(screenY(0)-screenY(1.8)>.31)
  }
})

test('a stationary orbit keeps the jacket facing forward, and changing views preserves position',()=>{
  const {p,tick,avatar,follow}=rig()
  const start=tick().view
  assert.ok(avatar.root.visible)
  assert.ok(start.p[2]>p.z+3)
  const initial=avatar.state.yaw
  p.yaw=.5*Math.PI
  assert.ok(tick().view.p[0]>3)
  close(avatar.state.yaw,initial)
  for(let i=0;i<18;i++)tick(false)
  assert.equal(avatar.root.visible,false)
  assert.deepEqual(tick(false).view,p.view(0))
  assert.equal(tick(true,true).motion.speed,0)
  assert.ok(avatar.root.visible)
  follow.hide()
  assert.equal(avatar.root.visible,false)
  p.spawn(1)
  assert.equal(tick().motion.speed,0)
  assert.equal(avatar.state.distance,0)
  assert.equal(avatar.state.dt,0)
})

test('a U-turn uses a bounded rotation even when starting from rest',()=>{
  const {p,follow,avatar,tick}=rig()
  tick()
  for(let i=0;i<30;i++){
    const prev=avatar.state.yaw
    p.z+=.056
    follow.update(p,1/30,i/30,16/9,true,false)
    assert.ok(Math.abs(avatar.state.yaw-prev)<=11/30+1e-6)
  }
  close(Math.cos(avatar.state.yaw),1,1e-5)
})

test('camera retracts at a wall, recovers smoothly and falls back to the pilot eye in a tight space',()=>{
  const {p,tick,avatar,follow}=rig()
  tick()
  const walls=p.areas[0].solids
  walls.push({x:0,z:p.z+2,w:5,d:.4})
  const shortened=clearArm(p,0,0,4)
  assert.ok(shortened>.3&&shortened<.45)
  assert.ok(tick().view.p[2]<p.z+1.8)
  walls[0].z=p.z+.85
  assert.deepEqual(tick().view.p,p.view(0).p)
  assert.equal(avatar.root.visible,false)
  walls.pop()
  assert.ok(tick().view.p[2]<p.z+1)
  for(let i=0;i<60;i++)tick()
  assert.ok(avatar.root.visible)
  follow.zoomBy(50)
  close(tick(true,true).view.p[2],p.z+followView(p,16/9,1.52).dz)
  follow.zoomBy(.0001)
  close(tick(true,true).view.p[2],p.z+followView(p,16/9,.57).dz)
})

test('the shoulder camera anticipates the Theme Studio jamb without jumping or entering the shop window',()=>{
  for(const fps of [24,30,60]){
    const {p,follow,avatar}=rig()
    const walls=p.areas[0].solids
    // Mirror the entrance and terminal dimensions from omarchy/foyers.js.
    for(const side of [-1,1])walls.push({x:side*3.71,z:58.67,w:4.67,d:4.69})
    walls.push({x:0,z:60.4,w:3.05,d:1.61})
    Object.assign(p,{x:0,z:58.43,floor:0,eye:1.64})
    follow.zoomBy(1.05)
    let previous
    for(let i=0;i<=5*fps;i++){
      const t=i/fps
      p.yaw=Math.PI*(1-smooth(.9,4.65,t))
      p.pitch=.092+.12*smooth(1.3,4.6,t)
      const pos=new Vector3(...follow.update(p,1/fps,t,16/9,true,false).view.p)
      if(previous)assert.ok(previous.distanceTo(pos)<8/fps,'abrupt orbit at '+t)
      if(pos.z>56.15)assert.ok(Math.abs(pos.x)<1.2)
      assert.ok(pos.z<59.42)
      assert.ok(avatar.root.visible)
      previous=pos
    }
  }
})

test('walk, jog, sprint and blocked motion use the distance the feet actually travel',()=>{
  for(const [keys,speed] of [[{slow:true},2.2],[{},3.6],[{fast:true},6.6]]){
    const {p,tick,avatar}=rig()
    tick()
    for(let i=0;i<60;i++){p.walk(1/60,{side:1,...keys},false,true);tick()}
    close(avatar.state.speed,speed,.0001)
    close(avatar.state.distance,p.x)
    close(avatar.state.yaw,Math.PI/2,.01)
    p.areas[0].solids.push({x:p.x+.57,z:p.z,w:.5,d:5})
    for(let i=0;i<30;i++){p.walk(1/60,{side:1,...keys},false,true);tick()}
    assert.equal(tick().motion.speed,0)
  }
})

test('the platform loop follows the timetable through wraparound, pauses and skipped waits',()=>{
  close(stationOffset(0),16)
  close(stationOffset(12),0)
  close(stationOffset(-17),27)
  close(stationDrift(56.03,11.98),.05)
  close(stationDrift(27.96,12.01),-.05)
  close(stationDrift(40,28),-4)
  close(stationDrift(stationOffset(31.75),31.75),0)
})

test('the listener hears the local streets, fans and shore with directional station sound',()=>{
  const listener={x:0,y:PLATFORM+1.64,z:8},fans=[{x:31,y:12,z:8}]
  const near=soundscape(listener,fans)
  const reverse=soundscape({...listener,yaw:Math.PI},fans)
  assert.ok(near.fan[0]>.22&&near.fan[1]>.6)
  close(near.fan[1],-reverse.fan[1])
  assert.ok(soundscape({...listener,yaw:Math.PI/2},fans).station[1]>.6)
  assert.equal(near.garden[0]+near.water[0],0)
  assert.ok(soundscape({...listener,x:360}).garden[0]>.3)
  assert.ok(soundscape({...listener,x:360,z:-288}).water[0]>.8)
  const high=soundscape({...listener,y:109,flying:true},fans)
  assert.equal(high.fan[0]+high.station[0]+high.avenue[0],0)
  assert.ok(high.wind[0]>near.wind[0]*5)
  const inside=soundscape({...listener,inside:true})
  close(inside.station[0],near.station[0]*.28)
})

test('physical package centers stay registered to the same district parts at board scale',()=>{
  const part={id:'U001',kind:'cpu',mark:'CPU',x:12,z:-39,w:30,d:22,height:68}
  for(const b of allBoards){
    const q=packageFor(b,part)
    assert.equal(q.x,b.x+12)
    assert.equal(q.z,b.z-39)
    assert.ok(q.h>part.height*.085)
    assert.equal(q.mark,'CPU')
    assert.equal(packageFor(b,{...part,kind:'fan'}),null)
    assert.equal(packageFor(b,{...part,kind:'slot'}),null)
  }
})
