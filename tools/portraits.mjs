import {launch} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
const out=process.env.OUT||'work/qa/portraits'
await mkdir(out,{recursive:true})
const b=await launch()
try{
  const p=await b.newPage({viewport:{width:1120,height:544}})
  await p.routeWebSocket('**/*',()=>{})
  p.on('pageerror',e=>console.log(e.message.slice(0,350)))
  p.on('console',m=>console.log(m.text().slice(0,520)))
  await p.goto('http://127.0.0.1:5180/?qa')
  await p.waitForFunction(()=>window.circuit)
  await p.evaluate(async()=>{
    const {createPortraits}=await import('/src/world/commuters/portraits.js')
    const {world}=window.circuit
    for(const c of world.scene.children)if(!c.isLight)c.visible=false
    world.portrait=createPortraits(world.scene,world)
  })
  for(const turn of [0,.72,1.56,2.97]){
    await p.evaluate(turn=>{
      const {world,pose}=window.circuit
      const {portrait}=world
      const base=world.scene.matrix.clone()
      portrait.begin(.91)
      for(let i=0;i<8;i++){
        const slot=i>=4?4+(i+3)%4:i
        const style={
          skinColor:['#e2b494','#a66d4a','#593625','#cb926d','#e2b494','#f0ceb6','#a66d4a','#7c4c33'][slot],
          hairColor:['#382c23','#1e1b1c','#1e1b1c','#5e4330','#8b6240','#b89468','#382c23','#1e1b1c'][slot],
          longHair:i>=4,phaseOffset:.2,
        }
        base.makeTranslation((slot%4-1.5)*.387,5.57-+(slot<4?0:.355),-2)
        portrait.put(i,style,{neck:{x:0,y:0,z:0},head:{rx:0,yaw:turn}},base)
      }
      portrait.end()
      world.horizon.visible=false
      pose([0,5.52,-.41],[0,5.52,-2],27,.91)
    },turn)
    await p.screenshot({path:out+'/turn'+turn+'.png'})
  }
}finally{await b.close()}
