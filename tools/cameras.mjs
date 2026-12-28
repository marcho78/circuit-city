import {launch} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
const b=await launch()
try{
  const [width,height]=(process.env.SIZE||'995x560').split('x').map(Number)
  const p=await b.newPage({viewport:{width,height}})
  await p.routeWebSocket('**/*',()=>{})
  p.on('pageerror',e=>console.log(e.stack.slice(0,2000)))
  const out=process.env.OUT||'work/qa/route'
  await mkdir(out,{recursive:true})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/?qa')
  await p.waitForFunction(()=>window.circuit,null,{timeout:40000})
  await p.evaluate(async ()=>{
    const lens=await import('/src/play/lens.js')
    const {trainAt}=await import('/src/world/layout.js')
    const {world,game:{pilot}}=window.circuit
    window.probe=(which,time,roll=0)=>{
      let v
      if(which==='dive'){v=lens.dive(time,world.camera.aspect);time=11.7+(time-1)*lens.diveDuration}
      else if(which==='compute'){
        world.areas[3].dispatchCompute(10)
        v=lens.computeLens(time);time+=10
      }else {
        pilot.carriage=trainAt(time,0)
        pilot.cameraIndex=['chase','front','cabin'].indexOf(which)
        pilot.rideYaw=roll
        v=pilot.view(time)
      }
      lens.setLens(world.camera,v)
      world.tick(time)
      world.render()
      return world.renderer.domElement.toDataURL('image/jpeg',.95)
    }
  })
  const args=process.argv.slice(2)
  for(const input of args){
    const [type,...times]=input.split(':')
    for(const t of times){
      const data=await p.evaluate(([type,t])=>window.probe(type,...t.split(',').map(Number)),[type,t])
      await writeFile(out+'/'+type+t+'.jpg',Buffer.from(data.split(',')[1],'base64'))
    }
    console.log(type,times.length)
  }
}finally{await b.close()}
