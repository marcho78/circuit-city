// Make a compact conform of the original, lossless city pictures with no
// further rendering or video transcoding. Links stay under the working tree.
import {mkdir,readlink,rename,stat,symlink} from 'node:fs/promises'
import {dirname,join,relative} from 'node:path'
import {length,picture} from './trailer.mjs'
import {rate} from './camera.mjs'
const {ASPECT='wide',ROOT='work/social',RENDER='social'}=process.env
const review=RENDER==='review'
if(!['both','wide','portrait'].includes(ASPECT)||!['review','social'].includes(RENDER))throw Error('Invalid edition')
const frameName=i=>String(i).padStart(6,'0')+(review?'.jpg':'.png')
for(const aspect of ASPECT==='both'?['wide','portrait']:[ASPECT]){
  const size=aspect==='wide'?(review?'1920x1080':'3840x2160'):(review?'1080x1920':'2160x3840')
  const from=join(ROOT,(review?'revised-':'master-')+size)
  const to=join(ROOT,'trailer-'+(review?'review-':'master-')+size)
  await mkdir(to,{recursive:true})
  for(let frame=0;frame<length*rate;frame++){
    const src=join(from,frameName(picture(frame,rate)))
    const dest=join(to,frameName(frame)),path=relative(to,src)
    if((await stat(src)).size<1900)throw Error('Empty '+src)
    try{await symlink(path,dest)}
    catch(e){
      if(e.code!=='EEXIST')throw e
      const previous=await readlink(dest)
      if(previous===path)continue
      if(dirname(previous)!==dirname(path))throw Error('Unexpected frame link '+dest)
      const tmp=dest+'.link-'+process.pid
      await symlink(path,tmp)
      await rename(tmp,dest)
    }
  }
  console.log(length*rate,'original pictures in',to)
}
