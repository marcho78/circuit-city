import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {allBoards} from '../src/world/layout.js'
import {places} from '../src/play/guide.js'
import {setLens} from '../src/play/lens.js'
import {hardwareWeight} from '../src/world/silicon.js'
import {cameraAt,cuts,frameAt,length,rate} from '../tools/social/camera.mjs'
import {cabAt} from '../tools/film/story.mjs'
import {creator,credit,closeTime} from '../tools/social/signature.mjs'
import {captionAt,captions,subtitleTrack,balanced} from '../tools/social/captions.mjs'
import {inserts,stillKey,titles} from '../tools/social/graphics.mjs'
import {HOOK,boards} from '../tools/social/type.mjs'
import {chapters,chapterMetadata} from '../tools/social/chapters.mjs'
import guide from '../tools/social/guide.json' with {type:'json'}

const N=length*rate
test('a complete guide with an instantly readable question and visible attribution',()=>{
  assert.equal(HOOK,guide[0].words)
  assert.equal(creator,'devsec_ai')
  assert.equal(credit,'Built by x.com/devsec_ai')
  assert.equal(titles[0][0],0)
  assert.equal(titles[0][2].kind,'hook')
  assert.equal(titles.at(-1)[0],closeTime)
  assert.equal(titles.at(-1)[1],length)
  for(const [j,[a,b]] of titles.entries()){
    assert.ok(a<b&&b<=length)
    if(j>0)assert.ok(a>=titles[j-1][1])
  }
  const chapters=titles.filter(([,,t])=>t.kind==='district')
  assert.deepEqual(chapters.map(([,,t])=>t.id),allBoards.map(b=>b.id))
  assert.deepEqual(chapters.map(([,,t])=>t.index),allBoards.map((_,i)=>i+1))
  for(const [a,b,c] of chapters){
    assert.equal(c.id,allBoards[cameraAt((a+b)*.5).d].id)
    assert.ok(boards[c.id].name&&boards[c.id].sub)
  }
  for(const [, ,id] of inserts)assert.ok(id)
  for(const [i,c] of cuts.entries()){
    assert.equal(Math.round(rate*c.at),rate*c.at)
    assert.ok(c.at<(cuts[i+1]?.at??length))
  }
})

test('spoken words, captions and the full browser track stay in sync',()=>{
  for(const [i,g] of guide.entries()){
    const cues=captions.filter(c=>c.id===i)
    assert.equal(cues.map(c=>c.text).join(' '),g.words)
    assert.equal(cues[0].start,g.at)
    assert.equal(cues.at(-1).end,g.end)
    for(const cue of cues){
      assert.equal(captionAt(cue.start),cue)
      assert.ok(cue.end-cue.start>.85)
      assert.ok(cue.text.length/(cue.end-cue.start)<24,cue.text)
      assert.equal(balanced(cue.text).join(' '),cue.text)
    }
  }
  for(const [i,c] of captions.entries()){
    assert.ok(c.end<=(captions[i+1]?.start??length))
  }
  assert.ok(subtitleTrack(true).startsWith('WEBVTT\n\n00:00:00.240'))
  assert.equal(subtitleTrack().match(/ --> /g).length,captions.length)
})

test('every chapter seeks to a cut and has a still from within that chapter',()=>{
  assert.equal(chapters[0].at,0)
  const playlist=chapterMetadata(length).trim().split('[CHAPTER]\n').slice(1)
  assert.equal(playlist.length,chapters.length)
  for(const [i,c] of chapters.entries()){
    assert.ok(cuts.some(s=>s.at===c.at),c.title)
    assert.ok(c.at<=c.still&&c.still<(chapters[i+1]?.at??length))
    assert.deepEqual(playlist[i].trim().split('\n'),['TIMEBASE=1/1000','START='+c.at*1000,
      'END='+(chapters[i+1]?.at??length)*1000,'title='+c.title])
  }
  for(const p of places){
    assert.ok(chapters.some(c=>c.title===p.name||c.description.includes(p.name)),p.name)
  }
})

for(const aspect of [16/9,9/16]){
  const tall=aspect<1
  const frames=Array.from({length:N},(_,i)=>frameAt(i,aspect))
  const cam=new PerspectiveCamera(60,aspect,.01,3100)
  test('camera and shutter remain inside the intended shot, aspect '+aspect,()=>{
    for(const [i,f] of frames.entries()){
      assert.ok([...f.p,...f.look,f.focus,f.fov,f.blur,f.roll,f.range,f.time].every(Number.isFinite))
      assert.ok(f.fov>5&&f.fov<120&&f.focus>.1&&f.range>0)
      assert.ok(f.t-.23/rate>=f.at&&f.t+.23/rate<f.end)
      assert.ok(cameraAt(f.t,aspect).shot===f.shot)
      if(f.t>=closeTime)assert.ok(stillKey(f.t,'type',tall).startsWith('f'))
    }
    const start=cameraAt(0,aspect),end=cameraAt(length,aspect)
    for(const k of ['p','look'])assert.ok(new Vector3(...start[k]).distanceTo(new Vector3(...end[k]))<.005)
    assert.ok(Math.abs(start.fov-end.fov)<.0001&&Math.abs(start.roll-end.roll)<.0001)
  })
  test('every board goes from a legible package to the city and down to street level, aspect '+aspect,()=>{
    for(const [d,board] of allBoards.entries()){
      const local=frames.filter(f=>f.d===d)
      const aerial=local.filter(f=>f.hardware&&f.t<closeTime)
      const weight=aerial.map(f=>hardwareWeight(f.p[1]))
      assert.equal(weight[0],1,board.id)
      assert.equal(weight.at(-1),0,board.id)
      assert.ok(weight.filter(a=>a>0&&a<1).length>=rate*1.5)
      assert.ok(weight.every((v,i)=>!i||v<=weight[i-1]+.00001),board.id)
      assert.ok(local.some(f=>!f.cockpit&&!f.hardware&&f.p[1]<3),board.name)
    }
  })
  test('the actual target of every playable guide entry is on camera for at least a second, aspect '+aspect,()=>{
    for(const place of places){
      const b=allBoards[place.district]
      const target=new Vector3(...place.target).add(new Vector3(b.x,0,b.z))
      const visible=frames.filter(f=>{
        if(f.d!==place.district||f.cockpit||f.hardware)return false
        setLens(cam,f)
        if(cam.position.distanceTo(target)>52)return false
        const p=target.clone().project(cam)
        return p.z>-1&&p.z<1&&Math.abs(p.x)<.85&&Math.abs(p.y)<.85
      })
      assert.ok(visible.length>=rate,place.name)
    }
    const duo=frames.filter(f=>f.shot==='Passengers')
    assert.ok(duo.length>=2*rate)
    assert.ok(duo.every(f=>f.shotRef==='Passengers'&&f.base>=17.125&&f.base<19.125&&
      (f.cab??cabAt(f.base)).passengers===2))
    assert.ok(frames.some(f=>f.shot==='The route'&&f.cab?.passengers===2&&f.cockpit))
    assert.equal(new Set(frames.filter(f=>f.avatar).map(f=>f.shot)).size,8)
  })
  test('one continuous orbit ends with all seven board outlines inside the image, aspect '+aspect,()=>{
    const handoff=frames.findIndex(f=>f.shot==='All seven')
    const before=frames[handoff-1],after=frames[handoff]
    assert.ok(new Vector3(...before.p).distanceTo(new Vector3(...after.p))<2.4)
    assert.ok(Math.abs(after.time-before.time-1/rate)<.001)
    const end=frames.filter(f=>f.shot==='All seven').slice(-rate+2)
    for(const f of end){
      setLens(cam,f)
      for(const b of allBoards)for(const dx of [-.5,.5])for(const dz of [-.5,.5]){
        const p=new Vector3(b.x+dx*b.w,0,b.z+dz*b.d).project(cam)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1&&Math.abs(p.z)<1,b.id+' at '+f.t)
      }
    }
  })
  test('the orbital crane passes the courier before hiding the model, aspect '+aspect,()=>{
    const start=frames.findIndex(f=>f.shot==='Orbital Exchange')
    const end=frames.findIndex(f=>f.shot==='Uplink')
    const first=frames[start],last=frames[end-1]
    assert.ok(first.avatar&&last.avatar)
    assert.ok(first.p[2]<first.avatar.z-2.8)
    assert.ok(last.p[2]>last.avatar.z+4&&last.p[1]>7)
    for(const [i,f] of frames.slice(start,end).entries()){
      const {x,z,floor}=f.avatar
      const head=new Vector3(x,floor+1.83,z)
      assert.ok(head.distanceTo(new Vector3(...f.p))>1.7)
      // The portrait lens opens 22 degrees during the lift, the wide lens
      // only nine. Check the change in magnification and its smoothness.
      if(i>0){
        const previous=frames[start+i-1].fov
        const magnification=Math.tan(previous*Math.PI/360)/Math.tan(f.fov*Math.PI/360)
        assert.ok(Math.abs(1-magnification)<.025)
        if(i>1)assert.ok(Math.abs(f.fov-2*previous+frames[start+i-2].fov)<.22)
      }
    }
  })
}
