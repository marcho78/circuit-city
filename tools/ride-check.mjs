import {launch} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {cabStops,cabRoute,cabLength} from '../src/world/cab/route.js'
import {validPoint} from '../src/play/pilot.js'
import {curb} from '../src/play/ride/journey.js'
const out=process.env.OUT||'work/qa/cab'
await mkdir(out,{recursive:true})
const b=await launch()
try{
 for(const mobile of [false,true]){
  const p=await b.newPage(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1440,height:900}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.stack);console.log('ERROR',e.stack?.slice(0,540))})
  p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,580))})
  p.setDefaultTimeout(21500)
  await p.routeWebSocket('**/*',()=>{})
  if(process.env.CAB_MODEL)await p.route('**/cab.glb',route=>route.fulfill({path:process.env.CAB_MODEL,contentType:'model/gltf-binary'}))
  await p.goto('http://127.0.0.1:'+(process.env.PORT||5180)+'/')
  await p.waitForFunction(()=>window.circuit)
  await p.evaluate(()=>{window.circuit.game.stop();window.circuit.game.frame(.01)})
  const frame=async(t=0)=>p.evaluate(dt=>{
    const {game:g,world}=window.circuit,r=g.ride
    g.frame(dt)
    const visible=['L','R'].filter(side=>world.cab.root.getObjectByName('Cab_Passenger_'+side)?.visible)
    return {mode:g.mode,phase:r.phase,stop:r.plan?.i,to:r.plan?.j,view:r.view,s:r.state?.s,door:r.state?.door,remaining:r.state?.remaining,x:g.pilot.x,z:g.pilot.z,rideSeconds:r.plan?.duration,valid:!!world.cab.root.getObjectByName('CybercabGLB'),party:r.party,visible}
  },t)
  const key=async k=>{await p.keyboard.press(k);return frame()}
  const click=async cmd=>{await p.locator('button[data-cmd="'+cmd+'"]:visible').last().click();return frame()}
  const shot=async (name,t=0)=>{
    const data=await frame(t)
    await p.evaluate(async()=>{
      for(let i=0;i<3;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        window.circuit.game.frame(0)
      }
    })
    await p.waitForTimeout(100)
    await p.screenshot({path:out+'/'+(mobile?'mobile-':'')+name+'.png'})
    return data
  }
  const miss=[]
  const areas=await p.evaluate(()=>window.circuit.world.areas.map(a=>({solids:a.solids})))
  for(let i=0;i<6;i++){
    const [x,z]=curb(i)
    assert.ok(validPoint(areas,x,z,0),'Curb '+i+' is inaccessible')
  }
  for(let s=0;s<cabLength;s+=.24){
    const {x,z,angle}=cabRoute(s)
    for(const dx of [-1.23,0,1.23]){
      const px=x+dx*Math.sin(angle),pz=z+dx*Math.cos(angle)
      if(!validPoint(areas,px,pz,0,.064))miss.push({s,px,pz})
    }
  }
  console.log('Vehicle bounds',miss.length,miss.slice(0,2))
  if(miss.length)await writeFile(out+'/obstacles.json',JSON.stringify(miss,null,1))
  await shot('home')
  if(!mobile)await key('k');else await click('cab')
  await shot('phone')
  assert.equal(await p.locator('.cb-spec select').inputValue(),'2')
  if(mobile){
    for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
      await p.setViewportSize({width,height});await shot('phone-'+width)
    }
  }
  assert.equal((await click('swap')).stop,4)
  assert.equal((await click('swap')).to,4)
  assert.equal((await key('Escape')).mode,'home')
  await click('skip')
  await shot('walk')
  await click('cab');await click('call')
  if(process.env.TRACK){
    let prev=0
    for(const t of [.02,.6,1.25,1.85,2.35,2.7,2.98,3.31,3.58,4.28,4.98]){
      await shot(t===2.98?'coming':'approach-'+Math.round(100*t),t-prev)
      prev=t
    }
    await frame(2.98+3.5-prev)
  }else await shot('coming',2.98)
  const ready=await shot('ready',process.env.TRACK?0:3.5)
  console.log('Pickup',ready)
  assert.ok(ready.valid,'Cybercab model required for this test')
  assert.equal(ready.phase,'ready')
  assert.equal(ready.door,1)
  assert.equal(ready.party,2)
  assert.deepEqual(ready.visible,[])
  if(mobile)await click('seat');else await key('b')
  const preview=await shot('interior',1)
  assert.equal(preview.phase,'ready')
  assert.equal(preview.view,1)
  assert.equal(preview.door,1)
  await click('seat')
  await p.evaluate(()=>window.circuit.game.ride.turn(1.12,-.22))
  const curbside=await shot('open-front',1)
  assert.equal(curbside.view,0)
  await p.evaluate(()=>window.circuit.game.ride.turn(-1.12,.22))
  if(mobile)await click('use');else await key('e')
  const boarded=await shot('inside',2.38)
  assert.equal(boarded.phase,'ride')
  assert.equal(boarded.door,0)
  assert.deepEqual(boarded.visible,['R'])
  if(mobile)await click('seat');else await key('b')
  const duo=await shot('duo',1.56)
  assert.equal(duo.view,1)
  assert.deepEqual(duo.visible,['L','R'])
  if(mobile)await click('seat');else await key('b')
  const outside=await shot('outside',2.04)
  assert.deepEqual(outside.visible,['L','R'])
  await click('seat')
  const front=await shot('front',3.8)
  assert.equal(front.view,3)
  await click('seat')
  await shot('turn',3.6)
  await shot('bridge',5.4)
  await click('seat')
  await click('seat')
  await shot('road',5.5)
  await shot('bay',9.4)
  const done=await shot('arrival',10)
  assert.equal(done.phase,'arrived')
  assert.deepEqual(done.visible,['L','R'])
  if(mobile)await click('use');else await key('e')
  const walk=await shot('exit')
  assert.equal(walk.phase,'idle')
  assert.ok(Math.abs(walk.z-curb(4)[1])<.04)
  assert.equal((await click('cab')).stop,4)
  await click('call');await click('back')
  assert.equal((await frame()).mode,'walk')
  await click('cab')
  await p.selectOption('.cb-to select','2')
  await p.selectOption('.cb-spec select','1')
  await click('call');await frame(5.99);await click('use')
  assert.deepEqual((await frame(3.5)).visible,[])
  await click('seat')
  const solo=await shot('solo',.88)
  assert.equal(solo.party,1)
  assert.deepEqual(solo.visible,['L'])
  await click('endCab');await frame(1.99)
  assert.equal((await click('use')).mode,'walk')
  assert.ok(Math.abs((await frame()).x-64)<.001)
  assert.equal(errors.length,0)
  assert.equal(miss.length,0)
  console.log('Passed',mobile?'touch':'desktop')
  await p.close()
 }
}finally{await b.close()}
