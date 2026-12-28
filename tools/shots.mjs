import {launch} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
export const port=process.env.PORT||5180
export const setups={
  high:[[392,482,315],[155,0,-151],49],
  wide:[[126,108,132],[0,0,-15],53],
  down:[[0,275,12],[0,0,0],55],
  platform:[[0,6.54,7.8],[0,15,-39],62,12],
  track:[[-54,2.3,6],[12,10,-7],68,20],
  fan:[[-38,34,-17],[-75,7,-58],60],
  main:[[4,1.73,42],[39,8,39],68],
  hero:[[-82,59,107],[1,18,-24],55],
  mac:[[412,88,-185],[360,0,-316],61],
  dgx:[[-75,125,-168],[0,0,-288],61],
  windows:[[445,89,125],[345,0,-22],61],
}
const b=await launch()
try{
  const size=(process.env.SIZE||'1440x900').split('x').map(Number)
  const p=await b.newPage({viewport:{width:size[0],height:size[1]}})
  // Freeze this review's modules while the team edits the city on disk.
  await p.routeWebSocket('**/*',()=>{})
  p.on('console',m=>{if(!['debug'].includes(m.type()))console.log(m.type(),m.text().slice(0,1450))})
  p.on('pageerror',e=>console.log('ERROR',e.stack.slice(0,2550)))
  const start=Date.now()
  await p.goto('http://127.0.0.1:'+port+'/?qa&'+(process.env.OPTS||''))
  await p.waitForFunction(()=>window.circuit!==undefined,null,{timeout:45000})
  console.log('time',Date.now()-start)
  const out=process.env.OUT||'work/qa'
  await mkdir(out,{recursive:true})
  for(const spec of process.argv.slice(2)){
    const [id,name]=spec.includes('=[')?spec.split('='):[null,spec]
    const stats=await p.evaluate(async setup=>{
      const {world,pose}=window.circuit
      for(let i=0;i<2;i++){
        await new Promise(r=>requestAnimationFrame(r));pose(...setup)
      }
      return [world.renderer.backend.constructor.name,world.renderer.info.render.calls,world.renderer.info.render.triangles]
    },setups[name]||JSON.parse(name))
    const file=id||(name.startsWith('[')?'custom':name)
    await p.screenshot({path:out+'/'+file+'.png'})
    console.log(file,stats)
  }
}finally{await b.close()}
