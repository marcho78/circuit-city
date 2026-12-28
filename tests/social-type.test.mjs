import {test} from 'node:test'
import assert from 'node:assert/strict'
import {paintType,safeArea,captionBand,HOOK} from '../tools/social/type.mjs'

// A recording 2D context with rough font metrics: enough to check layout logic,
// timing and canvas state without a browser.
function context(width,height){
  const log=[]
  let depth=0, maxDepth=0
  const g={
    canvas:{width,height},log,
    font:'10px sans-serif',letterSpacing:'0px',fillStyle:'#000',strokeStyle:'#000',globalAlpha:1,
    get depth(){return depth},get maxDepth(){return maxDepth},
    save(){depth++;maxDepth=Math.max(maxDepth,depth);log.push('save')},
    restore(){depth--;log.push('restore')},
    measureText(text){
      const size=Number(/([\d.]+)px/.exec(this.font)[1]), track=parseFloat(this.letterSpacing)||0
      const width=text.length*(size*.5+track)
      return {width,actualBoundingBoxLeft:0,actualBoundingBoxRight:width,
        actualBoundingBoxAscent:size*(/[bdfhklt]/.test(text)?.74:.7),actualBoundingBoxDescent:/[gjpqy,]/.test(text)?size*.2:0}
    },
    fillText(text,x,y){log.push(['fillText',text,Math.round(x),Math.round(y)])},
    strokeText(text){log.push(['strokeText',text])},
    createLinearGradient(){return {addColorStop(){}}},
    createRadialGradient(){return {addColorStop(){}}},
  }
  for(const name of ['setTransform','translate','scale','fillRect','beginPath','rect','clip','moveTo','lineTo','arc','closePath','fill','stroke','roundRect'])
    g[name]=(...a)=>log.push([name,...a.map(v=>typeof v==='number'?Math.round(v*100)/100:v)])
  return g
}
const sizes=[[1080,1920],[3840,2160]]
const ids=['om','win','mac','dgx','halo','fsd','orbit']
const cues=[
  {kind:'hook',duration:87/24,title:HOOK.toUpperCase(),align:'center'},
  ...ids.map((id,i)=>({kind:'district',id,index:i+1,duration:3,align:'top'})),
  {kind:'feature',title:'Ride the Amber Line',sub:'Four stations',align:'top',duration:2.5},
  {kind:'feature',title:'Walk the copper streets',align:'top',duration:2.5},
  {kind:'end',duration:4},
]

test('draws nothing outside its window or for an unknown kind',()=>{
  for(const [w,h] of sizes)for(const cue of cues){
    for(const time of [-.01,cue.duration+.01,NaN]){
      const g=context(w,h)
      assert.deepEqual(paintType(g,{...cue,time}),[])
      assert.equal(g.log.length,0)
    }
  }
  const g=context(1080,1920)
  assert.deepEqual(paintType(g,{kind:'credits',time:1,duration:3}),[])
  assert.equal(g.log.length,0)
})

test('every cue paints cleanly at every moment and leaves the context balanced',()=>{
  for(const [w,h] of sizes)for(const cue of cues)for(let i=0;i<=24;i++){
    const g=context(w,h), time=cue.duration*i/24
    assert.doesNotThrow(()=>paintType(g,{...cue,time}),cue.kind+' at '+time)
    assert.equal(g.depth,0,cue.kind+' left saves open at '+time)
  }
})

test('the hook is complete and legible on its first frame',()=>{
  for(const [w,h] of sizes){
    const g=context(w,h)
    const boxes=paintType(g,{...cues[0],time:0})
    const text=g.log.filter(e=>e[0]==='fillText').map(e=>e[1]).join(' ')
    assert.equal(text,'WHAT IF YOU COULD WALK INSIDE YOUR COMPUTER?')
    assert.equal(boxes.filter(b=>b.role.startsWith('hook')).length,3)
  }
})

test('chapter and feature type stays in the safe area and out of the caption band',()=>{
  for(const [w,h] of sizes){
    const s=safeArea(w,h), band=captionBand(w,h), tol=w*.004
    for(const cue of cues.filter(c=>c.kind==='district'||c.kind==='feature')){
      const boxes=paintType(context(w,h),{...cue,time:cue.duration/2})
      assert.ok(boxes.length>=2,cue.kind+' drew '+boxes.length+' boxes')
      for(const b of boxes){
        const where=cue.kind+' '+(cue.id||cue.title)+' '+b.role+' at '+w+'x'+h
        assert.ok(b.x>=s.x-tol&&b.x+b.w<=s.x+s.w+tol,where+' leaves the safe width')
        assert.ok(b.y>=s.y-tol&&b.y+b.h<=s.y+s.h+tol,where+' leaves the safe height')
        assert.ok(b.y+b.h<=band.y,where+' enters the caption band')
      }
    }
  }
})

test('the caption band matches the agreed heights',()=>{
  assert.deepEqual([captionBand(1080,1920).y,captionBand(1080,1920).y+captionBand(1080,1920).h].map(Math.round),[1325,1555])
  assert.deepEqual([captionBand(3840,2160).y,captionBand(3840,2160).y+captionBand(3840,2160).h].map(Math.round),[1728,2009])
})

test('the end card invites without inventing an address',()=>{
  for(const [w,h] of sizes){
    const g=context(w,h)
    paintType(g,{kind:'end',duration:4,time:3})
    const text=g.log.filter(e=>e[0]==='fillText').map(e=>e[1]).join(' | ')
    assert.match(text,/Explore all seven boards/)
    assert.match(text,/Play in your browser/)
    assert.doesNotMatch(text,/https?:|www\.|\.(com|io|app|dev|net|org)\b/i)
  }
})

test('all seven end-card lights stay clear of the phone controls',()=>{
  for(const [w,h] of [[720,1280],[1080,1920],[2160,3840]]){
    const g=context(w,h),s=safeArea(w,h)
    const boxes=paintType(g,{kind:'end',duration:4,time:3})
    const row=boxes.find(b=>b.role==='end-lights')
    assert.ok(row.h>0&&row.x+row.w<=s.x+s.w-w*.013)
    const lights=g.log.filter(a=>a[0]==='arc'&&Math.abs(a[2]-row.y-row.h/2)<.01&&Math.abs(a[3]-row.h/2)<.01)
    assert.equal(lights.length,7)
  }
})

test('frames are pure in the canvas size and cue',()=>{
  for(const [w,h] of sizes)for(const cue of cues){
    const a=context(w,h), b=context(w,h)
    paintType(a,{...cue,time:cue.duration*.37})
    paintType(b,{...cue,time:cue.duration*.37})
    assert.deepEqual(a.log,b.log)
  }
})
