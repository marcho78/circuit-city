import {launch} from '../browser.mjs'
import {mkdir} from 'node:fs/promises'
export const root=process.env.CC_OUT||'work/cycles/live'
export const poses={
  high:[[392,482,315],[155,0,-151],49,75],
  middle:[[16,197,154],[0,9,-16],50,80],
  street:[[0,6.54,7.75],[0,18.47,-39],69,124]
}
export async function visit(run,output=root){
  await mkdir(output,{recursive:true})
  const browser=await launch(process.env.GPU||'gl')
  try{
    const p=await browser.newPage({viewport:{width:1200,height:675}})
    await p.routeWebSocket('**/*',()=>{})
    p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log(m.type(),m.text().slice(0,160))})
    p.on('pageerror',e=>console.log('error',e.message.slice(0,270)))
    await p.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/?qa&'+(process.env.OPTS||''))
    await p.waitForFunction(()=>window.circuit!==undefined,null,{timeout:45000})
    async function pose(label,values){
      await p.evaluate(async setup=>{
        const {world,pose}=window.circuit
        for(let i=0;i<2;i++){await new Promise(r=>requestAnimationFrame(r));pose(...setup)}
        world.scene.updateMatrixWorld(true)
        world.camera.updateMatrixWorld()
      },values)
      await p.screenshot({path:output+'/'+label+'-three.png'})
    }
    return await run(p,pose)
  }finally{await browser.close()}
}
