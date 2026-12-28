// Review a packed cab at the curb, including the passenger sight lines.
// Set DRAFT=1 to inspect the uncompressed export without changing the served vehicle.
import {launch} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {OUT='work/qa/cab-look',SIZE='1664x1024',DRAFT='',STOPS='1,4',OPTS='',PORT=5180}=process.env
const [width,height]=SIZE.split('x').map(Number)
const dirs={
  street:[[3.73,1.54,6.27],[0,.71,0],24.8],
  profile:[[0,1.06,7.92],[0,.75,0],22],
  curb:[[2.53,1.42,4.1],[.21,1.02,0],45.8,1],
  butterfly:[[-2.62,1.05,4.13],[-.21,1.02,0],45.8,1],
  low:[[-2.92,.711,4.76],[-.24,1.08,0],32.4,1],
  lounge:[[-.62,1.152,1.944],[.10,.804,.12],51.5,1],
  armrest:[[.15,1.127,1.861],[.083,.79,-.04],51,1],
  welcome:[[-.35,1.114,1.91],[.081,.786,-.04],51,1],
  aboard:[[-.102,1.109,1.83],[.079,.801,-.04],48.1,1],
  fabric:[[.327,1.048,1.693],[.092,.798,-.12],49.9,1],
  boarder:[[.248,1.104,1.886],[.026,.798,-.04],48.6,1],
  frontSeat:[[-.048,1.22,.388],[.6,.82,.003],50.8,1],
  cabinFront:[[.482,1.26,2.014],[.092,.71,.03],48.7,1],
  cabinRear:[[.417,1.14,1.621],[.012,.793,.112],54.3,1],
  cabinWide:[[.211,.93,1.997],[.044,.75,-.064],42.6,1],
  lamps:[[4.44,.94,2.92],[0,.62,.08],33],
  tail:[[-4.18,1.25,3.02],[0,.69,0],34],
  quarter:[[-3.98,.76,5.32],[-.18,1.044,0],28,1],
  doors:[[3.41,1.58,4.87],[.03,1.061,0],34,1],
  cabin:[[-.71,1.12,1.98],[.18,.73,.24],55,1],
  panel:[[.88,1.196,1.42],[-.18,.78,.016],49,1],
  ride:[[3.74,1.64,5.68],[.013,.805,0],27,0,2],
  rider:[[.26,1.113,2.61],[.08,.814,0],44,1,2],
  duo:[[.53,1.079,.018],[-.19,.942,0],62,0,2,'cabin'],
  duoWide:[[.644,1.063,0],[-.17,.97,0],57,0,2,'cabin'],
  duoSide:[[.429,1.015,-.057],[-.183,.954,0],68,0,2,'cabin'],
  companion:[[-.105,1.109,-.36],[-.012,1.07,.36],62,0,2,'eye'],
  solo:[[.53,1.079,.018],[-.19,.942,0],62,0,1,'cabin'],
  windscreen:[[3.77,2.12,1.13],[.045,1.01,0],19,0,2],
  pov:null,
}
const keys=process.argv.slice(2)
const browser=await launch()
const err=[]
try{
  const p=await browser.newPage({viewport:{width,height}})
  await mkdir(OUT,{recursive:true})
  p.on('pageerror',e=>{err.push(e.message);console.error(e.stack?.slice(0,360))})
  p.on('console',m=>{if(m.type()==='error'||m.text().includes('fallback active')){console.error(m.text().slice(0,450));err.push(m.text())}})
  await p.routeWebSocket('**/*',()=>{})
  if(process.env.CAB_MODEL)await p.route('**/cab.glb',route=>route.fulfill({path:process.env.CAB_MODEL,contentType:'model/gltf-binary'}))
  await p.goto('http://127.0.0.1:'+PORT+'/?qa&'+(DRAFT?'draft=cab&':'')+OPTS)
  await p.waitForFunction(()=>window.circuit,null,{timeout:45000})
  const info=await p.evaluate(async()=>{
    const {world}=window.circuit
    const {cabStops}=await import('/src/world/cab/route.js')
    const {setLens}=await import('/src/play/lens.js')
    const {cab}=world
    const glb=cab.root.getObjectByName('CybercabGLB')
    if(!glb)throw Error('Cab model did not load')
    const materials=new Set()
    let tris=0
    glb.traverse(o=>{if(o.isMesh){materials.add(o.material.name);tris+=o.geometry.index.count/3}})
    cab.root.visible=true
    window.drive=(stop,frame,hinge)=>{
      const q=cabStops[stop],time=31.72
      const sign=stop<3?1:-1
      const at=([x,y,z])=>[q.x+x*sign,y,q.z+z*sign]
      const [p,target,fov,door=0,passengers=frame?0:2,view]=frame||[]
      world.inCab=!frame||!!view
      const pose={s:q.s,speed:0,door,stop,destination:stop<3?4:1,time,passengers,firstPerson:!frame||view==='eye'}
      cab.update(pose)
      if(hinge&&door){
        const node=glb.getObjectByName('Cab_Door_R')
        node.quaternion.setFromAxisAngle(node.position.clone().fromArray(hinge).normalize(),hinge[3]*Math.PI/180*door)
      }
      setLens(world.camera,frame?{p:at(p),look:at(target),fov}:cab.view())
      world.lens.focus.value=frame?Math.hypot(...p.map((x,i)=>x-target[i])):6
      world.lens.blur.value=.67;world.lens.range.value=frame?13:56
      world.tick(time);world.render()
      return world.renderer.domElement.toDataURL('image/png').split(',')[1]
    }
    return {tris,materials:[...materials]}
  })
  console.log(info)
  const hinges=process.env.HINGES?JSON.parse(process.env.HINGES):[null]
  for(const i of STOPS.split(',').map(Number)){
    for(const [id,frame] of Object.entries(dirs)){
      if(keys.length&&!keys.includes(id))continue
      for(const [j,h] of hinges.entries()){
        const data=await p.evaluate(([stop,frame,h])=>window.drive(stop,frame,h),[i,frame,h])
        const suffix=h?'_'+String.fromCharCode(65+j):''
        await writeFile(OUT+'/'+i+'-'+id+suffix+'.png',Buffer.from(data,'base64'))
      }
    }
  }
  assert.deepEqual(err,[])
}finally{await browser.close()}
