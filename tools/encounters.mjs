import {launch} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
const scenes={
  halo:[.4,1.12,1.16,2.2,3.7,5,7],
  vision:[.1,1.5,2.3,3.2,4.6,6.3,7.74],
  orbit:[.2,.91,1.42,1.85,2.22,2.59,2.7,3.21,3.6,3.97,4.15,4.22,4.68,5.28,5.66,5.8,6.2,6.72,7.68,7.8,8.09,8.6,9.2,9.5,10.32],
}
const out=process.env.OUT||'work/qa/encounters'
const [width,height]=(process.env.SIZE||'1280x720').split('x').map(Number)
const b=await launch()
try{
 const p=await b.newPage({viewport:{width,height}})
 await p.routeWebSocket('**/*',()=>{})
 p.on('pageerror',e=>console.log('ERROR',e.stack.slice(0,480)))
 p.on('console',m=>{if(m.type()!=='debug')console.log(m.text().slice(0,360))})
 await p.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/?qa')
 await p.waitForFunction(()=>window.circuit,null,{timeout:32000})
 await mkdir(out,{recursive:true})
 for(const id of process.argv.slice(2).length?process.argv.slice(2):Object.keys(scenes)){
  const times=process.env.FRAMES?.split(',').map(Number)||scenes[id]
  for(const t of times){
   const result=await p.evaluate(async ([id,t,r])=>{
    const {sequence}=await import('/src/play/encounters.js')
    const {setLens}=await import('/src/play/lens.js')
    const {engage,places}=await import('/src/play/guide.js')
    const {world}=window.circuit
    engage(world,places.find(p=>p.cmd===id),20)
    const pose=sequence(id,t,r,world.camera.aspect)
    setLens(world.camera,pose)
    world.tick(20+t);world.render()
    return world.renderer.info.render.triangles
   },[id,t,!!process.env.REDUCE])
   await p.screenshot({path:out+'/'+id+'-'+String(Math.round(t*100)).padStart(4,'0')+'.png'})
   console.log(id,t,result)
  }
 }
}finally{await b.close()}
