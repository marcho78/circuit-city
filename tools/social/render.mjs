// Render the raw film plates in independent sections, one GPU at a time.
// Re-run the same command after an interruption. Each section begins at a cut
// so the simulated crowd and followers start with the same history.
import {spawnSync} from 'node:child_process'
import {open,readdir,mkdir,readFile,stat,writeFile,rename} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {cuts,rate,length} from './camera.mjs'

const {ROOT='work/social',ASPECT='wide',SAMPLES='48',SHUTTER='.42',
  GPU='gl',DISCRETE='1',FROM='0',UNTIL=String(length),FORCE=''}=process.env
const sizes={wide:'3840x2160',portrait:'2160x3840'}
const aspects=ASPECT==='both'?['wide','portrait']:[ASPECT]
const edit=[0,14,30.875,40,52,67.25,80,89.875,98.375,112,124.5,136.5,141.875,154,167.5,length]
if(!edit.every(t=>t===length||cuts.some(c=>c.at===t)))throw Error('A capture section must start at a cut')
if(!(Number(SAMPLES)>0&&Number(SHUTTER)>0&&Number(SHUTTER)<=1))throw Error('Check shutter')
if(!aspects.every(a=>a in sizes)||!(+FROM>=0&&+FROM<+UNTIL&&+UNTIL<=length))throw Error('Check ASPECT and range')
const paths=['tools/browser.mjs','tools/social/camera.mjs','tools/social/direct.mjs',
  'tools/social/capture.mjs','tools/film/story.mjs','art/film/theme.json','package-lock.json']
for(const base of ['src','public/models']){
  for(const f of (await readdir(base,{recursive:true})).sort()){
    const path=join(base,f)
    if((await stat(path)).isFile())paths.push(path)
  }
}
const fingerprint=createHash('sha256')
for(const path of paths)fingerprint.update(path).update(await readFile(path))
const revision=fingerprint.digest('hex')
const pad=i=>String(i).padStart(6,'0')
async function valid(out,a,b,size){
  const [w,h]=size.split('x').map(Number)
  for(let i=a;i<b;i++){
    const path=join(out,pad(i)+'.png')
    const file=await open(path,'r').catch(()=>null)
    if(!file)return false
    try{
      const len=(await file.stat()).size
      if(len<2000)return false
      const data=Buffer.alloc(32)
      await file.read(data,0,24,0)
      await file.read(data,24,8,len-8)
      if(data.readUInt32BE(0)!==0x89504e47||data.readUInt32BE(16)!==w||data.readUInt32BE(20)!==h||
        data.toString('hex',24)!=='49454e44ae426082')return false
    }finally{await file.close()}
  }
  return true
}
for(const aspect of aspects){
  const size=sizes[aspect],out=join(ROOT,'master-'+size)
  await mkdir(join(out,'log'),{recursive:true})
  for(const [index,t] of edit.slice(0,-1).entries()){
    const to=edit[index+1]
    if(t>=+UNTIL||to<=+FROM)continue
    const start=Math.round(t*rate),end=Math.round(to*rate)
    const info={start,end,size,samples:+SAMPLES,shutter:+SHUTTER,revision}
    const receipt=join(out,'log',pad(start)+'.json')
    const prev=JSON.parse(await readFile(receipt,'utf8').catch(()=>'null'))
    if(!FORCE&&prev&&Object.keys(info).every(k=>info[k]===prev[k])&&await valid(out,start,end,size)){
      console.log('Verified existing',aspect,start,end)
      continue
    }
    // Write a receipt after checking the last file, never at the start.
    const env={...process.env,DISCRETE,GPU,SIZE:size,OUT:out,SAMPLES,SHUTTER,FORMAT:'png',
      START:String(start),END:String(end),STOPS:'',STEP:'1',FORCE:'1'}
    for(let attempt=1;attempt<=3;attempt++){
      const stamp=Date.now()
      console.log(new Date(stamp).toISOString(),'Rendering',aspect,t,to,attempt)
      const job=spawnSync(process.execPath,['tools/social/capture.mjs'],{env,stdio:'inherit',timeout:90*60*1000})
      if(job.status===0&&await valid(out,start,end,size)){
        const done={...info,seconds:(Date.now()-stamp)/1000,completed:new Date().toISOString()}
        await writeFile(receipt+'.partial',JSON.stringify(done,null,2)+'\n')
        await rename(receipt+'.partial',receipt)
        console.log('Checked',aspect,end,'of',rate*length,done.seconds+'s')
        break
      }
      if(attempt===3||job.signal==='SIGINT')throw job.error||Error('Capture stopped at '+t+' s, '+aspect)
      console.warn('Retrying section',t,job.status,job.signal)
    }
  }
  console.log('Finished requested range',aspect,FROM,UNTIL)
}
