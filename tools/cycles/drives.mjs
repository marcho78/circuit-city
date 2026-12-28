// Sample camera, atmosphere and rigid motion from the same engine as the game.
// Use the highest shot throughout, avoiding distance-based swaps during the dive.
import {readFile,writeFile} from 'node:fs/promises'
import {poses,visit} from './visit.mjs'
const root=process.env.CC_OUT||'work/cycles/motion'
const snapshot=JSON.parse(await readFile((process.env.CC_SOURCE||'work/cycles/live')+'/world.json','utf8'))
const objects=snapshot.frames.high.objects.map(({name,id,transform})=>({name,id,transform}))
const keys=Array.from({length:120},(_,i)=>{
  const t=i/119,u=t*t*(3-2*t)
  return {u,p:[392-376*u,482-285*u,315-161*u],look:[155-155*u,9*u,-151+135*u],fov:49+u,roll:0,time:75+5*t}
})
await visit(async(page,pose)=>{
  await pose('origin',poses.high)
  const data=await page.evaluate(async({objects,keys})=>{
    const {world}=window.circuit,{scene,camera}=world
    const {setLens}=await import('/src/play/lens.js')
    const {updateShadows}=await import('/src/render/stage.js')
    const query=[],seen=new Set()
    scene.traverseVisible(o=>{
      if(!o.isMesh)return
      const name=o.name||o.parent.name
      const start=o.matrixWorld.clone()
      const match=d=>!seen.has(d.id)&&d.name===name&&d.transform.every((v,i)=>Math.abs(v-start.elements[i])<1e-5)
      const d=objects.find(d=>d.id===o.id&&match(d))??objects.find(match)
      if(d)seen.add(d.id)
      if(d)query.push({o,name,id:d.id,start,inv:start.clone().invert()})
    })
    const tracks={}
    for(const [i,key] of keys.entries()){
      setLens(camera,key)
      world.tick(key.time)
      updateShadows(world)
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      Object.assign(key,{camera:camera.matrixWorld.toArray(),fov:camera.fov,env:scene.environmentIntensity,lamp:world.light.lamp.intensity,mist:world.mist.value})
      for(const {o,id,inv,start,name} of query){
        const mx=o.matrixWorld
        if(!tracks[id]&&mx.equals(start))continue
        const track=tracks[id]??={name,keyframes:[]}
        track.keyframes.push([i,mx.clone().multiply(inv).toArray()])
      }
    }
    return {keys,tracks,count:query.length}
  },{objects,keys})
  console.log(data.count,'matched mesh objects,',Object.keys(data.tracks).length,'moving.')
  console.log(Object.values(data.tracks).map(t=>t.name).join(' / '))
  for(const i of [0,59,119])console.log('Frame',i,JSON.stringify(data.keys[i]))
  await writeFile(root+'/drives.json',JSON.stringify(data))
},root)
