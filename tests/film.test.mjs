import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {edits,story,cabAt,cue} from '../tools/film/story.mjs'
import {reels} from '../tools/film/path.mjs'
import {revealAt,windowGone} from '../tools/film/ending.mjs'
import {allBoards,schedule} from '../src/world/layout.js'
import {satellite} from '../src/world/orbital.js'
import {setLens} from '../src/play/lens.js'

const fps=24
const duration=reels.film
const frame=i=>story((i+.5)/fps)
const read=relative=>readFile(new URL('../'+relative,import.meta.url),'utf8')

test('the 90-second film has frame-aligned edits, finite optics and an opening view of all seven boards',()=>{
  assert.equal(duration*fps,2160)
  for(const [start] of edits)assert.ok(Number.isInteger(start*fps))
  const camera=new PerspectiveCamera(51,16/9,.04,4000)
  for(let i=0;i<duration*fps;i++){
    const v=frame(i)
    assert.ok([...v.p,...v.look,...v.dir,v.blur,v.roll,...v.lock].every(Number.isFinite))
    assert.ok(v.fov>0&&v.fov<135&&v.focus>0&&v.range>0)
    assert.equal(story((i+.01)/fps).shot,story((i+.99)/fps).shot)
    if(i===24){
      setLens(camera,v)
      assert.ok(camera.position.y>800)
      assert.equal(allBoards.length,7)
      for(const b of allBoards){
        const p=new Vector3(b.x,0,b.z).project(camera)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1,b.name)
      }
    }
  }
})

test('the crane clears the first satellite continuously and keeps the relay in frame',()=>{
  const camera=new PerspectiveCamera(53,16/9,.04,4000)
  let prev,rot
  for(let i=240;i<276;i++){
    const t=(i+.5)/fps,pose=frame(i)
    setLens(camera,pose)
    if(prev){
      const angle=camera.quaternion.angleTo(prev.q)*180/Math.PI
      assert.ok(angle<5,'abrupt turn at '+i)
      if(rot!==undefined)assert.ok(Math.abs(angle-rot)<1,'tilt discontinuity at '+i)
      assert.ok(camera.position.distanceTo(prev.p)<7,'position discontinuity at '+i)
      rot=angle
    }
    if(i>=246&&i<=264){
      const relay=new Vector3(...satellite(1,t-cue.port)).project(camera)
      assert.ok(Math.abs(relay.x)<.26&&Math.abs(relay.y)<.75&&Math.abs(relay.z)<1)
    }
    prev={q:camera.quaternion.clone(),p:camera.position.clone()}
  }
})

test('both passengers board before moving and departure boards refer to two successive trams',()=>{
  assert.equal(cabAt(16.5).speed,0)
  assert.equal(cabAt(16.5).door,1)
  for(let i=411;i<459;i++){
    const state=cabAt((i+.5)/fps)
    assert.equal(frame(i).shot,'Passengers')
    assert.equal(state.passengers,2)
    assert.equal(state.door,0)
    assert.ok(state.speed>0)
  }
  const dep=t=>schedule(story(t).time,0)
  assert.deepEqual(dep(50.5).slice(0,2).map(x=>x.seconds),[3,31])
  for(const t of [55.5,66.5,71.5,77.5])assert.equal(t+dep(t)[0].seconds,81.5)
})

test('the final desktop matches the exported theme, and captions stay inside the edit',async()=>{
  const plate=JSON.parse(await read('art/film/desktop/browser.json'))
  const palette=JSON.parse(await read('art/film/theme.json'))
  assert.equal(plate.theme,palette.slug)
  assert.equal(plate.accent,palette.accent)
  const {slot,browser:{rect},size}=plate
  assert.ok(revealAt<cue.desktop&&cue.desktop<windowGone&&windowGone<duration)
  assert.equal(slot.width*size[1],slot.height*size[0])
  assert.ok(slot.x>=rect.x&&slot.x+slot.width<=rect.x+rect.width)
  assert.ok(slot.y>=rect.y&&slot.y+slot.height<=rect.y+rect.height)
  const vtt=await read('public/film/en.vtt')
  const seconds=t=>t.split(':').reduce((s,v)=>60*s+Number(v),0)
  const cues=[...vtt.matchAll(/^([\d:.]+) --> ([\d:.]+)\n([^\n]+)/gm)]
  let last=0
  for(const [,a,b] of cues){
    assert.ok(seconds(a)>=last&&seconds(b)>seconds(a)&&seconds(b)<=duration)
    last=seconds(b)
  }
  assert.equal(cues.filter(c=>!c[3].startsWith('[')).map(c=>c[3]).join(' '),palette.intent)
})
