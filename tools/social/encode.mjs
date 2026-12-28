// One colour conversion after native RGB titles, optional resize and subtitles.
// RENDER=review, social or master. ASPECT=wide or portrait. START, END are frames.
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {pipeline} from 'node:stream/promises'
import {existsSync} from 'node:fs'
import {mkdir,readFile,rename,stat,watch,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {rate} from './camera.mjs'
import * as tour from './camera.mjs'
import * as trailer from './trailer.mjs'
import {credit,creator} from './signature.mjs'
import {subtitleTrack} from './captions.mjs'
import {chapterMetadata,chapters} from './chapters.mjs'

const env=process.env
const short=env.EDITION==='trailer'
const {length,cuts}=short?trailer:tour
const prefix=short?'trailer-':''
const {RENDER='review',ASPECT='wide',ROOT='work/social',DEST='renders/social',
  START=0,END=length*rate,MIX=short?'art/social/trailer.wav':existsSync(ROOT+'/tour-mix.wav')?ROOT+'/tour-mix.wav':'art/social/mix.wav',THREADS=10}=env
const review=RENDER==='review',master=RENDER==='master',vertical=ASPECT==='portrait'
const concurrent=env.STREAM_SECTIONS==='1'
if(short&&master)throw Error('Choose RENDER=social or review for the trailer')
const begin=Number(START),end=Number(END),n=end-begin,duration=n/rate
const full=begin===0&&end===length*rate
if(concurrent&&(review||begin!==0))throw Error('Stream the native pictures from frame zero')
if(!['master','social','review'].includes(RENDER)||!['wide','portrait'].includes(ASPECT)||
  !Number.isInteger(begin)||!Number.isInteger(end)||n<=0||begin<0||end>length*rate)throw Error('Check dimensions and range')
const insize=vertical?(review?'1080x1920':'2160x3840'):(review?'1920x1080':'3840x2160')
const outsize=master?insize:vertical?'1080x1920':'1920x1080'
const [w,h]=outsize.split('x').map(Number)
const soft=master&&full
const filename='circuit-city-'+(short?'trailer':'tour')+(vertical?'-vertical':'')+(master?'-4k':'-social')
const {FRAMES=join(ROOT,(concurrent?'':prefix)+(review?'review':'master')+'-'+insize),FORMAT=review?'jpg':'png',
  TYPE=join(ROOT,prefix+'type-'+insize),DIALOGUE=join(ROOT,prefix+'dialogue-'+outsize),
  OUTPUT=review||!full?join(ROOT,prefix+RENDER+'-'+ASPECT+'.mp4'):join(DEST,filename+'.mp4'),
  PRESET=review?'fast':'slow',CRF=review?'17':master?'14.5':'15.5',
  MAXRATE=master?'90000':review?'26000':'18000'}=env
const tracks=[[FRAMES,FORMAT],[TYPE,'png'],...(!master?[[DIALOGUE,'png']]:[])]
function run(name,args,capture=false){
  const r=spawnSync(name,args.map(String),{stdio:capture?['ignore','pipe','inherit']:'inherit',encoding:'utf8'})
  if(r.status!==0)throw r.error||Error(name+' failed ('+r.status+')')
  return r.stdout
}
const prep=await Promise.all(tracks.map(async([dir,ext],index)=>{
  if(concurrent&&index===0)return ['-threads',3,'-f','image2pipe','-framerate',rate,'-c:v','png','-i','pipe:0']
  for(let i=begin;i<end;i++){
    const p=join(dir,String(i).padStart(6,'0')+'.'+ext)
    if((await stat(p)).size<180)throw Error('Truncated plate '+p)
  }
  return ['-threads',3,'-framerate',rate,'-start_number',begin,'-i',join(dir,'%06d.'+ext)]
}))
await mkdir(dirname(OUTPUT),{recursive:true})
const srt=join(ROOT,'tour-'+ASPECT+'.srt')
const chapterFile=join(ROOT,'tour-'+ASPECT+'.ffmeta')
if(soft){
  await writeFile(srt,subtitleTrack())
  await writeFile(chapterFile,chapterMetadata(duration))
}
const tmp=OUTPUT+'.partial.mp4'
const flags='flags=lanczos+accurate_rnd+full_chroma_int'
const overlay='overlay=format=rgb:alpha=straight:shortest=1:repeatlast=0,format=rgb24'
let graph='[0:v]format=rgb24[city];[city][1:v]'+overlay
if(insize!==outsize)graph+=',scale='+w+':'+h+':'+flags+':in_range=full:out_range=full,format=rgb24'
if(!master)graph+='[title];[title][2:v]'+overlay
// Converting the dusk sky to limited-range YUV with ordinary rounding
// produces visible bands even before the codec. Dither the one conversion
// from full-range RGB, after all resizing and compositing are complete.
graph+=',format=gbrp,zscale=matrixin=gbr:rangein=full:matrix=709:range=limited:dither=error_diffusion,format=yuv420p,setsar=1,'+
  'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709[final]'
const keyframes=cuts.map(s=>s.at-begin/rate).filter(t=>t>0&&t<duration).join(',')
const args=['-nostdin','-hide_banner','-loglevel','error','-xerror','-stats','-stats_period','8','-y',
  '-filter_complex_threads',4,...prep.flat(),'-ss',(begin/rate).toFixed(9),'-i',MIX,
  ...(soft?['-i',srt,'-f','ffmetadata','-i',chapterFile,'-map_chapters',tracks.length+2]:[]),
  '-filter_complex',graph,'-map','[final]','-map',tracks.length+':a:0',
  ...(soft?['-map',(tracks.length+1)+':s:0','-c:s','mov_text','-metadata:s:s:0','language=eng','-metadata:s:s:0','handler_name=English','-disposition:s:0','0']:[]),
  '-t',duration.toFixed(9),'-c:v','libx264','-profile:v','high','-threads:v',THREADS,
  '-level:v',master?'5.1':'4.1','-refs:v',4,'-preset',PRESET,'-crf',CRF,'-g',rate*2,'-pix_fmt','yuv420p',
  ...(keyframes?['-force_key_frames',keyframes]:[]),'-maxrate',MAXRATE+'k','-bufsize',(Number(MAXRATE)*2)+'k',
  '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709','-color_range','tv',
  '-c:a','aac','-b:a',master?'320k':'256k','-ar','48000','-metadata:s:a:0','language=eng',
  // Keep all chapter durations inside MP4's sample limits when the video,
  // audio and timed text have mutually different time bases.
  '-movie_timescale',48000,'-map_metadata:g','-1','-metadata','title=Circuit City — '+(short?'45-second trailer':'Seven boards, one city'),'-metadata','artist='+creator,
  '-metadata','comment='+credit,'-movflags','+faststart',tmp]
if(concurrent){
  // Feed the encoder only after the capture process has atomically issued
  // a receipt for a whole section. Keep one encoder open across cuts.
  const directory=join(FRAMES,'log')
  const number=i=>String(i).padStart(6,'0')
  async function* pictures(){
    // The trailer uses an increasing selection of the same tour pictures.
    // Its titles, dialogue and soundtrack stay on the shorter edit clock.
    const source=k=>short?trailer.picture(k,rate):k
    for(let i=0,k=0;k<end;){
      const receipt=join(directory,number(i)+'.json')
      if(!existsSync(receipt)){
        console.log('Waiting for verified section at',i)
        const updates=watch(directory,{signal:AbortSignal.timeout(90*60*1000)})
        try{
          while(!existsSync(receipt))await updates.next()
        }finally{await updates.return()}
      }
      const ready=JSON.parse(await readFile(receipt,'utf8'))
      if(ready.start!==i||!Number.isInteger(ready.end)||ready.end<=i||ready.end>tour.length*rate||
         ready.size!==insize||ready.samples!==Number(env.SAMPLES||48)||ready.shutter!==Number(env.SHUTTER||.42)){
        throw Error('Unexpected section '+receipt)
      }
      console.log('Verified source section',i,ready.end,'at output frame',k)
      for(;k<end&&source(k)<ready.end;k++){
        const frame=source(k)
        if(!Number.isInteger(frame)||frame<i)throw Error('Invalid source frame '+frame)
        yield await readFile(join(FRAMES,number(frame)+'.png'))
      }
      i=ready.end
    }
  }
  const child=spawn('ffmpeg',args.map(String),{stdio:['pipe','inherit','inherit']})
  const [[code]]=await Promise.all([once(child,'close'),pipeline(pictures(),child.stdin)])
  if(code!==0)throw Error('ffmpeg failed ('+code+')')
}else run('ffmpeg',args)
const info=JSON.parse(run('ffprobe',['-v','error','-of','json','-count_packets','-show_entries',
  'stream=codec_name,level,width,height,duration,nb_read_packets,r_frame_rate,sample_rate,channels,color_space,color_transfer,color_primaries,color_range,pix_fmt:format=duration,size:format_tags=artist,comment:chapter=start_time,end_time:chapter_tags=title',tmp],true))
const [v,a,s]=info.streams
if(soft&&(info.chapters.length!==chapters.length||chapters.some(({at,title},i)=>{
  const entry=info.chapters[i]
  return entry.tags.title!==title||+entry.start_time!==at||+entry.end_time!==(chapters[i+1]?.at??duration)
})))throw Error('Chapter marks changed')
console.log(info)
if(v.nb_read_packets!=n||v.width!==w||v.height!==h||v.color_space!=='bt709'||v.r_frame_rate!==rate+'/1'||
   v.color_transfer!=='bt709'||v.color_primaries!=='bt709'||v.color_range!=='tv'||v.pix_fmt!=='yuv420p'||
   v.codec_name!=='h264'||v.level!==(master?51:41)||a.codec_name!=='aac'||a.sample_rate!=48000||a.channels!==2||
   Math.abs(duration-Number(a.duration))>.023||Math.abs(duration-Number(info.format.duration))>.002||
   soft&&s?.codec_name!=='mov_text'||info.format.tags.artist!==creator||info.format.tags.comment!==credit)throw Error('Delivery checks failed')
await rename(tmp,OUTPUT)
console.log('Verified',OUTPUT)
