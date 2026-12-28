// One flat upload for static hosting and a separate self-contained local player.
import {readdir,readFile,mkdir,writeFile,rename,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {zipSync} from 'fflate'

const site={}
async function collect(dir,relative=''){
  for(const item of await readdir(dir,{withFileTypes:true})){
    if(item.name.startsWith('.'))continue
    const name=relative+item.name
    const source=join(dir,item.name)
    if(item.isDirectory())await collect(source,name+'/')
    else if(item.isFile()){
      const level=/\.(mp3|mp4|webm|woff2?|webp)$/.test(name)?0:6
      site[name]=[await readFile(source),{level}]
    }
  }
}
for(const name of ['index.html','film/en.vtt','film/circuit-city.mp4','film/circuit-city.webm',
  'trailer.html','tour.html','films/player.js','films/player.css',
  'films/circuit-city-tour-social.mp4','films/circuit-city-trailer-social.mp4',
  'models/cab.glb','models/station.glb','models/tower.glb','models/tram.glb','notices/credits.txt',
  'api/studio/status.json','notices/omarchy.txt','audio/city-radio.mp3','audio/footsteps.wav','sky/launch.webp','sky/launch-mobile.webp',
  ...['garden','avenue','fan','wind','water'].map(id=>'audio/'+id+'.mp3'),
  ...['station','motor','compute','petals','light','sound','wave','pickup','latch','orbit','vision'].map(id=>'audio/'+id+'.webm')]){
  const file=await stat('dist/'+name)
  if(!file.isFile()||!file.size)throw Error('Incomplete build, missing '+name)
}
await collect('dist')
await mkdir('renders',{recursive:true})
async function publish(kind,files){
  const file='renders/circuit-city-'+kind+'.zip'
  await writeFile(file+'.partial',zipSync(files))
  await rename(file+'.partial',file)
  console.log(file,Object.keys(files).length,'files,',(await stat(file)).size,'bytes')
}
await publish('static',site)
const archive=Object.fromEntries(Object.entries(site).map(([name,data])=>['Circuit City/site/'+name,data]))
for(const name of ['play.mjs','START-HERE.txt']){
  archive['Circuit City/'+name]=await readFile(new URL('./'+name,import.meta.url))
}
await publish('browser',archive)
