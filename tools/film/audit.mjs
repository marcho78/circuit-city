// Inspect the actual decoded movie, including every frame, rather than
// trusting only the MP4/WebM duration. Requires ffmpeg and ffprobe on PATH.
import {spawnSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {edits} from './story.mjs'
import {reels} from './path.mjs'
import {windowGone} from './ending.mjs'
import assert from 'node:assert/strict'

const path=process.argv[2]
if(!path)throw Error('Usage: node tools/film/audit.mjs filename')
const fps=24,n=reels.film*fps
function run(bin,args){
  const result=spawnSync(bin,args,{maxBuffer:32*1024*1024})
  if(result.status!==0)throw result.error||Error(result.stderr.toString().slice(-1000))
  return result
}
const probe=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path]).stdout)
const [video,audio,subtitles]=probe.streams
const ff=['-nostdin','-hide_banner','-nostats','-xerror','-i',path]
const rgb=run('ffmpeg',[...ff,'-v','error','-an','-sn','-map','0:v:0',
  '-vf','scale=48:27:flags=area','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
const stride=48*27*3
assert.equal(rgb.length,n*stride)
assert.equal(video.r_frame_rate,fps+'/1')
assert.equal(video.color_space,'bt709')
assert.equal(video.color_primaries,'bt709')
assert.equal(video.color_transfer,'bt709')
assert.equal(audio.channels,2)
assert.equal(Number(audio.sample_rate),48000)
assert.ok(Math.abs(Number(probe.format.duration)-reels.film)<.025)
const cues=text=>text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&s!=='WEBVTT')
if(subtitles){
  assert.equal(subtitles.tags.language,'eng')
  assert.equal(subtitles.disposition.hearing_impaired,1)
  const track=run('ffmpeg',[...ff,'-v','error','-map','0:s:0','-f','webvtt','-']).stdout.toString()
  const norm=text=>cues(text).map(s=>s.replace(/(^| )00:(\d\d:\d\d\.\d+)/g,'$1$2'))
  assert.deepEqual(norm(track),norm(await readFile('public/film/en.vtt','utf8')))
}
const changes=[],black=[],duplicates=[]
const cuts=new Set(edits.map(([start])=>start*fps))
for(let i=0;i<n;i++){
  let delta=0,level=0
  for(let j=i*stride;j<(i+1)*stride;j++){
    if(i)delta+=(rgb[j]-rgb[j-stride])**2
    level+=rgb[j]
  }
  const rms=Math.sqrt(delta/stride)/255
  if(i>0&&i<windowGone*fps&&delta===0)duplicates.push(i)
  if(i<89.43*fps&&level/stride<5)black.push(i)
  changes.push({i,rms:+rms.toFixed(4)})
}
const peaks=changes.filter(c=>!cuts.has(c.i)).sort((a,b)=>b.rms-a.rms).slice(0,8)
const crest=changes.slice(246,261).map(c=>c.rms)
const ebu=run('ffmpeg',[...ff,'-vn','-sn','-map','0:a:0','-af','ebur128=peak=true','-f','null','-']).stderr.toString().split('Summary:').at(-1)
const integrated=Number(ebu.match(/I:\s*(-?[.\d]+) LUFS/)[1])
const peak=Number(ebu.match(/Peak:\s*(-?[.\d]+) dB/)[1])
// Compare (L+R)/2 against average channel power in the widest part of the
// music. A good stereo peak reading alone cannot detect phase cancellation.
const pcm=run('ffmpeg',[...ff,'-v','error','-ss','70','-t','14','-map','0:a:0','-f','f32le','-']).stdout
const step=4800 // 100 ms at 48 kHz
assert.equal(pcm.length,140*step*8)
let sum=0,stereo=0,worst=0
const blocks=[]
for(let offset=0;offset<pcm.length;offset+=step*8){
  let m=0,s=0
  for(let i=offset;i<offset+step*8;i+=8){
    const l=pcm.readFloatLE(i),r=pcm.readFloatLE(i+4)
    m+=((l+r)/2)**2
    s+=(l*l+r*r)/2
  }
  sum+=m
  stereo+=s
  blocks.push({m,s})
  if(blocks.length===4){
    const window=blocks.reduce((v,b)=>({m:v.m+b.m,s:v.s+b.s}),{m:0,s:0})
    worst=Math.max(worst,10*Math.log10(window.s/window.m))
    blocks.shift()
  }
}
const monoLossDb={mean:+(10*Math.log10(stereo/sum)).toFixed(2),worst400ms:+worst.toFixed(2)}
console.log(JSON.stringify({path,size:probe.format.size,seconds:probe.format.duration,
  width:video.width,height:video.height,frames:n,fps,codec:video.codec_name,audio:audio.codec_name,
  captions:subtitles?.codec_name||'external',integrated,peak,monoLossDb,black,duplicates,peaks,crest},null,2))
assert.ok(monoLossDb.mean<3 && worst<5,'The closing score loses too much power in mono')
assert.deepEqual(black,[])
assert.deepEqual(duplicates,[])
assert.ok(Math.max(...crest)<.11)
assert.ok(peak<-.4&&Math.abs(integrated+16)<1)
