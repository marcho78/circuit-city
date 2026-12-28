// Local viewing page and companion files, kept independent of the game build.
import {readFile,writeFile,mkdir,copyFile,readdir,stat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {chapters,trailerChapters,timecode} from './chapters.mjs'
import {lines} from './trailer.mjs'
import {subtitleTrack} from './captions.mjs'
import {HOOK} from './type.mjs'
import {credit} from './signature.mjs'
import {rate} from './camera.mjs'

const preview=process.argv.includes('--preview')
const web=process.argv.includes('--web')
const hdOnly=preview||web||process.argv.includes('--hd')
const both=process.argv.includes('--both')
if(web&&(both||preview))throw Error('The public site uses the two final widescreen cuts')
const folder=web?'public/films':preview?'work/social/kit':'renders/social'
const assets=join(folder,'files')
await mkdir(assets,{recursive:true})
const save=(file,content)=>writeFile(join(folder,file),content)
const formats={}
const bytes=async f=>(await stat(f)).size
function run(bin,args){
  const r=spawnSync(bin,args.map(String),{encoding:'utf8',maxBuffer:16*1024*1024})
  if(r.status!==0)throw r.error||new Error(r.stderr.slice(-700))
  return r.stdout
}
const absolute=video=>join(folder,video)
function grab(video,time,file,width){
  const position=Math.floor(time*rate)/rate
  run('ffmpeg',['-v','error','-xerror','-nostdin','-threads','4','-y','-ss',position.toFixed(6),'-i',absolute(video),
    '-map','0:v:0','-frames:v','1','-filter_threads','3','-vf','scale='+width+':-2:flags=lanczos:out_range=full,format=yuvj444p',
    '-q:v','2',join(folder,file)])
}
for(const which of both?['wide','portrait']:['wide']){
  const tall=which==='portrait'
  const tag=tall?'-vertical':''
  const prefix='circuit-city-tour'+tag
  const social=preview?'../screening-'+which+'.mp4':prefix+'-social.mp4'
  const trailer=preview?'../trailer-review-'+which+'.mp4':'circuit-city-trailer'+tag+'-social.mp4'
  const master=hdOnly?null:prefix+'-4k.mp4'
  const cover=prefix+'-cover.jpg'
  const poster=prefix+'-opening.jpg'
  const marks={social,master,trailer,poster,cover,bytes:await bytes(absolute(social)),trailerBytes:await bytes(absolute(trailer))}
  if(master)marks.masterBytes=await bytes(absolute(master))
  formats[which]=marks
  grab(master||social,0,poster,tall?1080:1920)
  grab(master||social,178.75,cover,tall?1080:1920)
}
const validFiles=['index.html','social-post.txt']
for(const [edition,list,video,txt,subtitles] of [
  ['tour',chapters,formats.wide.master||formats.wide.social,'chapters.txt'],
  ['trailer',trailerChapters,formats.wide.trailer,'trailer-chapters.txt',lines],
]){
  for(const [j,c] of list.entries()){
    c.picture='files/'+(edition==='tour'?'':'t')+String(j+1).padStart(2,'0')+'.jpg'
    c.slug=c.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')
    grab(video,c.still,c.picture,320)
  }
  await save(txt,list.map(({at,title})=>timecode(at)+' '+title).join('\n')+'\n')
  validFiles.push(txt)
  for(const ext of ['srt','vtt']){
    const file='circuit-city-'+edition+'.en.'+ext
    await save(file,subtitleTrack(ext==='vtt',subtitles))
    validFiles.push(file)
  }
}
for(const [family,weight,name] of [['space-grotesk',500,'space'],['barlow-condensed',800,'barlow'],['ibm-plex-mono',500,'mono']]){
  const dir='node_modules/@fontsource/'+family
  await copyFile(dir+'/files/'+family+'-latin-'+weight+'-normal.woff2',join(assets,name+'.woff2'))
  await copyFile(dir+'/LICENSE',join(assets,name+'-license.txt'))
}
const copy=HOOK+'\n\nIn Circuit City, the CPU becomes a tower and copper traces become streets. Explore seven motherboards, inspect 418 parts, call a two-seat Cybercab and turn the skyline into an Omarchy theme.\n\n'+credit
await save('social-post.txt',copy+'\n')
const template=await readFile('tools/social/player.html','utf8')
const player=editions=>template.replace('/*TOUR_DATA*/',()=>JSON.stringify({tour:chapters,trailer:trailerChapters,formats:editions,track:web?'':subtitleTrack(true)}))
if(web){
  // Dedicated, shareable URLs with a single script and stylesheet. Both
  // pages work without constructing the Three.js scene or loading its assets.
  const html=player(formats)
  const [,css]=html.match(/<style>([\s\S]*?)<\/style>/)
  const [,script]=html.match(/<script>([\s\S]*?)<\/script>/)
  await save('player.js',script)
  await save('player.css',css)
  for(const cut of ['tour','trailer']){
    const short=cut==='trailer'
    const title='Circuit City · '+(short?'45-second trailer':'Three-minute tour')
    const description=short?'Watch seven motherboards rise into a city. Ride a two-seat Cybercab and follow a signal into orbit.':'Follow the copper streets through seven districts, explore Omarchy City and turn the skyline into a desktop theme.'
    const url='https://cc.devsecai.sh/'+cut
    const meta=[
      '<title>'+title+'</title>',
      '<link rel="canonical" href="'+url+'">',
      '<meta name="description" content="'+description+'">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:creator" content="@devsec_ai">',
      ...Object.entries({type:'video.other',site_name:'devsecai.sh',title,description,url,
        image:'https://cc.devsecai.sh/circuit-city.jpg','image:width':'1200','image:height':'630'})
        .map(([k,v])=>'<meta property="og:'+k+'" content="'+v+'">')
    ].join('\n')
    const page=html.replace(/<title>[\s\S]*?\n<meta name="description"[^>]+>/,meta)
      .replace('href="data:,"','href="./favicon.svg"')
      .replace('<body>','<body data-film="'+cut+'">')
      .replace('<style>'+css+'</style>','<link rel="stylesheet" href="films/player.css">')
      .replace('<script>'+script+'</script>','<noscript><a href="films/'+(short?formats.wide.trailer:formats.wide.social)+'">Watch the MP4</a></noscript>\n<script src="films/player.js"></script>')
    await writeFile('public/'+cut+'.html',page)
  }
  console.log('Built the tour and trailer pages')
  process.exit(0)
}
await save('index.html',player(formats))
for(const {social,master,trailer,poster,cover} of Object.values(formats)){
  validFiles.push(...(preview?[]:[social,master,trailer].filter(Boolean)),poster,cover)
}
validFiles.push(...(await readdir(assets)).map(n=>'files/'+n))
const sums=[]
for(const file of validFiles.sort()){
  const hash=createHash('sha256')
  for await(const data of createReadStream(join(folder,file)))hash.update(data)
  sums.push(hash.digest('hex')+'  '+file)
}
await save('SHA256SUMS',sums.join('\n')+'\n')
console.log('Catalogued',sums.length,'files in',folder)
if(!preview){
  // Share the captioned editions with a self-contained offline player.
  const portable=structuredClone(formats)
  for(const edition of Object.values(portable)){
    delete edition.masterBytes
    edition.master=null
  }
  const result=spawnSync('python3',['tools/social/bundle.py',...(both?['--both']:[])],{
    input:player(portable),encoding:'utf8',stdio:['pipe','inherit','inherit']
  })
  if(result.status!==0)throw result.error||Error('Archive check failed')
}
