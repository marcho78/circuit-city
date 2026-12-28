import test from 'node:test'
import assert from 'node:assert/strict'
import {rate, length as total, frameAt} from '../tools/social/camera.mjs'
import {closeTime as credit} from '../tools/social/signature.mjs'
import {length,closeTime,cuts,picture,lines,speech,titles} from '../tools/social/trailer.mjs'
import {captions,subtitleTrack} from '../tools/social/captions.mjs'
import {allBoards} from '../src/world/layout.js'
import {trailerChapters} from '../tools/social/chapters.mjs'

test('the trailer is an exact 45-second edit with no generated in-between frames',()=>{
  assert.equal(length*rate,1080)
  const source=Array.from({length:length*rate},(_,i)=>picture(i,rate))
  assert.equal(new Set(source).size,source.length)
  assert.ok(source.every(i=>Number.isInteger(i)&&i>=0&&i<total*rate))
  assert.ok(source.every((f,i)=>!i||f>source[i-1]),'The streaming encoder must be able to read the edit in source order')
  assert.equal(picture(0),0)
  assert.equal(picture(closeTime*rate),credit*rate)
  assert.equal(source.at(-1),total*rate-1)
  for(const [j,c] of cuts.entries()){
    const end=cuts[j+1]?.at??length
    assert.ok(Number.isInteger(c.at*rate)&&c.at<=end-1)
    for(let i=c.at*rate;i<end*rate;i++){
      assert.equal(source[i],c.from*rate+(i-c.at*rate))
    }
  }
})

test('each trailer title matches its district in both cuts',()=>{
  for(const [i,c] of trailerChapters.entries()){
    assert.ok(cuts.some(s=>s.at===c.at))
    assert.ok(c.at<=c.still&&c.still<(trailerChapters[i+1]?.at??length))
  }
  const names=titles.filter(([,,c])=>c.kind==='district')
  assert.deepEqual(names.map(([,,c])=>c.id),allBoards.map(b=>b.id))
  for(const [at,end,title] of names) for(const ratio of [16/9,9/16]){
    for(let f=at*rate;f<end*rate;f++){
      assert.equal(allBoards[frameAt(picture(f,rate),ratio).d].id,title.id)
    }
  }
  assert.equal(titles[0][0],0)
  assert.equal(titles.at(-1)[0],closeTime)
  assert.equal(titles.at(-1)[1],length)
})

test('the short edit uses complete recorded phrases with the same caption timing',()=>{
  for(const [index,cue] of lines.entries()){
    const original=captions.find(c=>c.start===cue.original)
    assert.equal(original.text,cue.text)
    assert.ok(Math.abs(cue.end-cue.start-(original.end-original.start))<.001)
    assert.ok(cue.end<=(lines[index+1]?.start??length))
  }
  for(const [index,cue] of speech.entries()){
    assert.ok(cue.at+cue.until-cue.from+.08<(speech[index+1]?.at??length))
    assert.ok(/[.!?]$/.test(cue.words.at(-1).text))
  }
  assert.equal(subtitleTrack(false,lines).match(/ --> /g).length,lines.length)
})
