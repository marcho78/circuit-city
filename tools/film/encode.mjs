// Encode both browser formats from the same RGB frames and stereo mix.
import {spawnSync} from 'node:child_process'
import {mkdir,rename,stat} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {reels} from './path.mjs'

const {FRAMES='work/film/city-v2',FORMAT='png',WIDTH=1920,FPS=24,
  MIX='art/film/mix.wav',CAPTIONS='public/film/en.vtt',START=0,END=reels.film*Number(FPS),
  OUTPUT='public/film/circuit-city.mp4',MAXRATE='',
  THREADS=12}=process.env
const webm=OUTPUT.endsWith('.webm')
const {PRESET=webm?'5':'slow',CRF=webm?'23':'16.5'}=process.env
const width=Number(WIDTH),height=width*9/16,rate=Number(FPS)
const start=Number(START),end=Number(END),n=end-start
const full=start===0&&end===reels.film*rate
const subs=full&&!webm&&process.env.SUBTITLES==='1'
if(!Number.isInteger(height/2)||!Number.isInteger(n)||start<0||n<=0)throw Error('Invalid export range or width')
const file=i=>join(FRAMES,String(i).padStart(6,'0')+'.'+FORMAT)
for(let i=start;i<end;i++)if((await stat(file(i))).size<550)throw Error('Truncated frame '+i)
const duration=(n/rate).toFixed(9)
const temp=OUTPUT+(webm?'.tmp.webm':'.tmp.mp4')
await mkdir(dirname(OUTPUT),{recursive:true})
function run(name,args,capture=false){
  const r=spawnSync(name,args,{stdio:capture?['ignore','pipe','inherit']:'inherit',encoding:'utf8'})
  if(r.status!==0)throw r.error||Error(name+' failed ('+r.status+')')
  return r.stdout
}
// Tag the actual filter output. Some ffmpeg builds inherit the PNG stream's
// unspecified transfer function even when output color flags are supplied.
const filters='scale='+width+':'+height+':in_range=full:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709,format=yuv420p,setsar=1,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
// The slow preset normally keeps five reference frames. Four let the capped
// 1080p fallback stay within Level 4.1 on older phone decoders.
const phone=!webm&&width===1920&&rate===24&&Number(MAXRATE)>0&&Number(MAXRATE)<=18600
const codec=webm?['-c:v','libsvtav1','-svtav1-params','lp='+THREADS+':tune=0','-c:a','libopus','-b:a','192k']:
  ['-c:v','libx264','-profile:v','high',...(phone?['-refs:v','4','-level:v','4.1']:[]),
    '-threads:v',THREADS,'-c:a','aac','-b:a','224k','-movflags','+faststart']
const args=['-y','-hide_banner','-v','error','-stats','-framerate',rate,'-start_number',start,'-i',join(FRAMES,'%06d.'+FORMAT),
  '-ss',(start/rate).toFixed(9),'-i',MIX,...(subs?['-i',CAPTIONS]:[]),
  '-map','0:v:0','-map','1:a:0',...(subs?['-map','2:s:0','-c:s','mov_text',
    '-metadata:s:s:0','language=eng','-metadata:s:s:0','handler_name=English (CC)','-disposition:s:0','hearing_impaired']:[]),
  '-t',duration,'-vf',filters,'-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709','-color_range','tv',
  ...codec,'-crf',CRF,'-preset',PRESET,
  '-g',rate*2,...(MAXRATE?['-maxrate',MAXRATE+'k','-bufsize',Number(MAXRATE)*2+'k']:[]),
  '-ar','48000','-metadata:s:a:0','language=eng',
  '-metadata','title=Circuit City — Follow the Light','-metadata','comment=Built in Blender and Three.js',temp]
run('ffmpeg',args.map(String))
const info=JSON.parse(run('ffprobe',['-v','error','-of','json','-count_packets','-show_entries','stream=codec_name,level,width,height,duration,nb_read_packets,r_frame_rate,sample_rate,channels,color_space,color_transfer,color_primaries,color_range:stream_tags=DURATION:format=duration,size',temp],true))
const [v,a]=info.streams
// Opus has pre-skip and padding. A packet count times 20 ms overstates
// short clips and loses the true timestamp of the last audible sample.
const audioDuration=Number(a.duration??a.tags?.DURATION?.split(':').reduce((s,t)=>s*60+Number(t),0))
console.log(info)
if(v.nb_read_packets!=n||v.width!==width||v.height!==height||v.color_space!=='bt709'||v.r_frame_rate!==rate+'/1'
  ||v.color_transfer!=='bt709'||v.color_primaries!=='bt709'||v.color_range!=='tv'
  ||v.codec_name!==(webm?'av1':'h264')||a.codec_name!==(webm?'opus':'aac')||a.sample_rate!=48000||a.channels!==2
  ||!Number.isFinite(audioDuration)||Math.abs(duration-audioDuration)>.025||Math.abs(duration-info.format.duration)>(webm?.018:.002)
  ||phone&&v.level!==41||subs&&info.streams[2]?.codec_name!=='mov_text')throw Error(OUTPUT+' failed delivery checks')
await rename(temp,OUTPUT)
console.log('Verified',OUTPUT)
