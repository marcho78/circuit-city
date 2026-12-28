// CPU-only graphics pass. Render each static overlay once and hard link
// repeats in the image sequence. No video decode or chroma subsampling here.
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile,link,rename,stat} from 'node:fs/promises'
import {createServer} from 'node:http'
import {existsSync} from 'node:fs'
import {unzipSync} from 'fflate'
import * as tour from './graphics.mjs'
import * as trailer from './trailer.mjs'
import {faces} from './type.mjs'
import {subtitleTrack} from './captions.mjs'
import {rate,length as fullLength} from './camera.mjs'
import {credit} from './signature.mjs'
const short=process.env.EDITION==='trailer'
const {stillKey}=short?trailer:tour
const length=short?trailer.length:fullLength
const {SIZE='1920x1080',ROOT='work/social',INS=existsSync('art/social/inserts/manifest.json')?'art/social/inserts':'work/neon/social',LAYER='type',START='0',END=String(length*rate),
  OUT=ROOT+'/'+(short?'trailer-':'')+LAYER+'-'+SIZE,FORCE='',PREVIEW='',FORMAT='jpg'}=process.env
const [w,h]=SIZE.split('x').map(Number)
const tall=w<h
if(!['type','all','dialogue'].includes(LAYER))throw Error('Invalid LAYER')
const manifest=JSON.parse(await readFile(INS+'/manifest.json','utf8'))
if(manifest.totalBoardParts!==418)throw Error('Unverified board inventory')
const assets=new Map()
function add(key,source,mime){assets.set('/'+key,[source,mime])}
for(const f of ['captions','graphics','trailer','type','signature'])add('tools/social/'+f+'.mjs','tools/social/'+f+'.mjs','text/javascript')
add('tools/social/guide.json','tools/social/guide.json','application/json')
add('src/brand/omarchy.svg','src/brand/omarchy.svg','image/svg+xml')
for(const [, ,file] of faces)add(file,file,'font/woff2')
for(const items of Object.values(manifest.sets)){
  for(const {id,path} of items)add(id,INS+'/'+path.split('/').slice(-2).join('/'),'image/png')
}
for(const [id,name] of [['prompt','end-prompt'],['answer','end-answer'],['terminal','end']]){
  add(id,'art/film/desktop/'+name+'.png','image/png')
}
const archive=unzipSync(await readFile('renders/omarchy-central-cobalt-night.zip'))
add('wallpaper',Buffer.from(Object.entries(archive).find(([f])=>f.endsWith('.jpg'))[1]),'image/jpeg')
const frameName=i=>String(i).padStart(6,'0')
const server=createServer(async(req,res)=>{
  try{
    if(req.url==='/'){
      res.setHeader('Content-Type','text/html;charset=utf-8')
      return res.end('<!doctype html><link rel="icon" href="data:,"><title>Tour plates</title>')
    }
    let row=assets.get(req.url)
    if(PREVIEW&&/^\/still\/\d{6}$/.test(req.url)){
      row=[PREVIEW+req.url.slice(6)+'.'+FORMAT,'image/'+(FORMAT==='jpg'?'jpeg':FORMAT)]
    }
    if(!row){res.writeHead(404);return res.end('not found')}
    res.setHeader('Content-Type',row[1])
    res.end(typeof row[0]==='string'?await readFile(row[0]):row[0])
  }catch(e){console.error(String(e));res.writeHead(500);res.end('unavailable')}
})
await mkdir(OUT,{recursive:true})
const args=process.argv.slice(2)
const frames=args.length?args.flatMap(t=>t.split(',').map(s=>Math.round(+s*rate))):
  Array.from({length:+END-START},(_,i)=>+START+i)
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync('/usr/bin/google-chrome-stable')?'/usr/bin/google-chrome-stable':undefined),
  headless:true,args:['--disable-gpu','--disable-dev-shm-usage']})
try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const page=await browser.newPage({viewport:{width:980,height:800}})
  page.on('pageerror',e=>console.error(String(e)))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.goto('http://127.0.0.1:'+server.address().port+'/')
  await page.evaluate(async({w,h,layer,still,short})=>{
    const {compose}=await import(short?'/tools/social/trailer.mjs':'/tools/social/graphics.mjs')
    const surface=document.createElement('canvas')
    surface.width=w;surface.height=h
    const g=surface.getContext('2d',{willReadFrequently:true})
    async function image(id){
      const img=new Image()
      img.src='/'+id
      await img.decode()
      return img
    }
    const paint=await compose(image)
    window.drawPlate=async(t,id)=>{
      g.clearRect(0,0,w,h)
      if(still)g.drawImage(await image('still/'+id),0,0,w,h)
      const boxes=paint(g,t,layer)
      return {boxes,data:surface.toDataURL(still?'image/jpeg':'image/png',.963).split(',')[1]}
    }
  },{w,h,layer:LAYER,still:!!PREVIEW,short})
  const start=performance.now(),labels=[],seen=new Map()
  const duration=()=>((performance.now()-start)/1000).toFixed(1)
  for(const [idx,i] of frames.entries()){
    const t=(i+.5)/rate,id=frameName(i),target=OUT+'/'+id+(PREVIEW?'.jpg':'.png')
    const key=PREVIEW?id:stillKey(t,LAYER,tall)
    // Rename a new inode even on a partial rerun. Other hard links keep their contents.
    const prior=seen.get(key)
    if(!FORCE&&await stat(target).catch(()=>false)){
      if(!prior)seen.set(key,target)
      continue
    }
    if(prior&&prior!==target){
      const temp=target+'.link-'+process.pid
      await link(prior,temp)
      await rename(temp,target)
      continue
    }
    const r=await page.evaluate(([t,id])=>window.drawPlate(t,id),[t,id])
    labels.push({i,...r.boxes})
    if(!r.data)throw Error('Failed plate '+id)
    await writeFile(target+'.partial',Buffer.from(r.data,'base64'))
    await rename(target+'.partial',target)
    seen.set(key,target)
    if(seen.size%150===0||idx===0)console.log(id,key,seen.size,idx+1,duration()+'s')
  }
  await writeFile(OUT+'/boxes.json',JSON.stringify(labels))
  await writeFile(OUT+'/en.srt',subtitleTrack(false,short?trailer.lines:undefined))
  await writeFile(OUT+'/en.vtt',subtitleTrack(true,short?trailer.lines:undefined))
  console.log('Total',frames.length,'distinct',seen.size,duration()+'s',credit)
}finally{await browser.close();server.close()}
