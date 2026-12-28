// Keep the 11 exact interface images used by both cuts and a lossless
// stereo print. Original Sound sessions and raw recordings stay private.
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises'
import {basename,join} from 'node:path'
import {stills} from './graphics.mjs'
const {ROOT='work/social',INS='work/neon/social',TARGET='art/social'}=process.env
const {totalBoardParts,sets}=JSON.parse(await readFile(join(INS,'manifest.json'),'utf8'))
if(totalBoardParts!==418)throw Error('Unexpected board inventory')
const dir=join(TARGET,'inserts')
const selected={totalBoardParts,sets:{}}
const ids=new Set()
for(const [kind,items] of Object.entries(sets)){
  for(const {id,path,width,height} of items){
    if(!stills.includes(id))continue
    const rel=join(kind,basename(path))
    await mkdir(join(dir,kind),{recursive:true})
    await copyFile(join(INS,rel),join(dir,rel))
    selected.sets[kind]??=[]
    selected.sets[kind].push({id,path:rel,width,height})
    ids.add(id)
  }
}
if(ids.size!==stills.length)throw Error('Missing insert')
await writeFile(join(dir,'manifest.json'),JSON.stringify(selected,null,2)+'\n')
await copyFile(join(ROOT,'tour-mix.wav'),join(TARGET,'mix.wav'))
console.log('Preserved',ids.size,'live inserts and the final stereo mix')
