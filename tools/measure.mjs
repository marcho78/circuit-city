import {launch,adapter} from './browser.mjs'
const browser=await launch()
const frames=Number(process.env.N||105)
try{
const p=await browser.newPage({viewport:{width:+process.env.W||1440,height:+process.env.H||900}})
await p.routeWebSocket('**/*',()=>{})
p.on('pageerror',e=>console.error(e.message))
p.on('console',m=>{if(m.type()==='error')console.log('ERROR',m.text().slice(0,900))})
const start=Date.now()
await p.goto('http://127.0.0.1:5180/?qa&'+(process.env.OPTS||''))
await p.waitForFunction(()=>window.circuit!==undefined,null,{timeout:27000})
console.log('ready',Date.now()-start,await adapter(p))
for(const shot of (process.argv.length===2?['home','walk','wide']:process.argv.slice(2))){
 const stats=await p.evaluate(async({shot,frames,sync})=>{
 const {world,game,pose}=window.circuit
 const {renderer}=world,rt=renderer.backend
 const pixels=new Uint8Array(4)
 const ticks=[],begin=performance.now()
 let last=begin
 const frame=async i=>{
  await new Promise(r=>requestAnimationFrame(r))
  if(shot==='home')game.frame(1/60)
  else if(shot==='walk')pose([0,6.54,7.7],[Math.sin(i*.015)*16,15,-39],68,12+i*.025)
  else if(shot==='street')pose([-40+i*.035,1.7,42],[40,3,44],68,3+i*.025)
  else pose([142+i*.08,316,200],[180,0,-144],59,i*.025)
  if(sync&&rt.gl)rt.gl.readPixels(0,0,1,1,rt.gl.RGBA,rt.gl.UNSIGNED_BYTE,pixels)
  const now=performance.now();if(i>12)ticks.push(now-last);last=now
 }
 for(let i=0;i<frames;i++)await frame(i)
 ticks.sort((a,b)=>a-b)
 const fps=1000/(ticks.reduce((a,b)=>a+b,0)/ticks.length)
 const info=renderer.info
 return {fps:fps.toFixed(1),median:ticks[Math.floor(.5*ticks.length)].toFixed(1),p95:ticks[Math.floor(.95*ticks.length)].toFixed(1),triangles:info.render.triangles,drawCalls:info.render.drawCalls,backend:rt.constructor.name,samples:renderer.samples,size:[renderer.domElement.width,renderer.domElement.height],quality:world.quality}
 },{shot,frames,sync:process.env.SYNC==="1"})
 console.log(shot,stats)
}
}finally{await browser.close()}
