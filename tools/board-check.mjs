// DISCRETE=1 GPU=gl node tools/board-check.mjs
import {launch} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await launch()
const out=process.env.OUT||'work/qa/board'
await mkdir(out,{recursive:true})
try{
 for(const mobile of [false,true]){
  const p=await browser.newPage(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}})
  p.setDefaultTimeout(16000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack?.slice(0,560))})
  p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,530))})
  await p.routeWebSocket('**/*',()=>{})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/')
  await p.waitForFunction(()=>window.circuit?.game?.mode==='home')
  const frame=()=>p.evaluate(()=>window.circuit.game.frame(0))
  const click=async cmd=>{await p.locator('[data-cmd="'+cmd+'"]:visible,[data-inspect="'+cmd+'"]:visible').last().click();await frame()}
  const shot=async name=>{
    await p.waitForTimeout(225)
    await p.screenshot({path:out+'/'+(mobile?'mobile-':'')+name+'.png'})
  }
  const detail=()=>p.evaluate(()=>{const {inspector:i}=window.circuit.game;return [i.board.id,i.part.id,i.part.place,i.live]})
  const all=await p.evaluate(()=>window.circuit.world.islands.map(a=>({board:a.b,parts:a.parts})))
  if(!mobile)await writeFile(out+'/parts.json',JSON.stringify(all,null,1))
  for(const {board,parts} of all){
    const ids=parts.map(p=>p.id)
    if(new Set(ids).size<parts.length)console.log('Repeated identifiers',ids.filter((v,j)=>ids.indexOf(v)!==j))
    const invalid=parts.filter(c=>![c.id,c.name,c.place,c.description,c.kind,c.mark].every(Boolean)||![c.w,c.d,c.height,c.x,c.z].every(Number.isFinite))
    if(invalid.length)console.log(invalid.slice(0,2))
    assert.ok(!invalid.length)
    console.log(board.id,ids.length, 'parts')
  }
  await shot('home')
  await click('board')
  const initial=await detail()
  await shot('om')
  const stage=await p.locator('.bi-stage').boundingBox()
  const tap=async (x,z)=>{
    const scale=Math.min((stage.width-2*Math.min(stage.width*.067,stage.height*.105,48))/310,(stage.height-2*Math.min(stage.width*.067,stage.height*.105,48))/214)
    const u=stage.x+stage.width*.5+x*scale,v=stage.y+stage.height*.5+z*scale
    if(mobile)await p.touchscreen.tap(u,v);else await p.mouse.click(u,v)
    await frame()
  }
  await tap(-72,-62)
  assert.match((await detail())[2],/Turbine/)
  await click('city');await shot('om-city')
  assert.ok((await detail())[3])
  await click('hardware')
  await tap(32,-48)
  assert.equal((await detail())[1],'U116')
  await click('more');await click('more')
  await shot('om-close')
  await click('city');await shot('om-close-city')
  assert.equal((await detail())[1],'U116')
  await click('fly')
  assert.ok(await p.evaluate(()=>window.circuit.game.pilot.fly))
  await shot('om-fly')
  await p.keyboard.press('i')
  if(mobile){
    for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
      await p.setViewportSize({width,height})
      await shot('size-'+width)
    }
  }
  for(const [i,{board,parts}] of all.entries()){
    if(!parts.length||!i||mobile&&i!==3)continue
    await p.selectOption('.bi-district select',String(i))
    await frame()
    assert.equal((await detail())[0],board.id)
    await shot(board.id)
    await click('city')
    await shot(board.id+'-city')
    await click('hardware')
    await click('next');await click('previous')
    await p.selectOption('.bi-search select',String(parts.length-1))
    await click('more')
    assert.equal((await detail())[1],parts.at(-1).id)
  }
  await p.keyboard.press('Escape')
  await click('map')
  await shot('map')
  await click('go6')
  await shot('orbit-land')
  await click('guide');await shot('guide')
  assert.equal(errors.length,0)
  console.log('Passed',mobile?'phone':'desktop',initial)
  await p.close()
 }
}finally{await browser.close()}
