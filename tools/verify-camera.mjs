// Sample the live exterior Pilot camera in metres along the track.
// DISCRETE=1 STEP=1 node tools/verify-camera.mjs
// FROM=330 TO=410 STEP=.25 WIDE=1 node tools/verify-camera.mjs --json
// DISCRETE=1 STEP=.5 WIDE=1 SWEEP=48 node tools/verify-camera.mjs --strict
import {launch} from './browser.mjs'

const options={
  step:Number(process.env.STEP||1),
  from:Number(process.env.FROM||0),
  to:process.env.TO===undefined?null:Number(process.env.TO),
  wide:process.env.WIDE==='1',
  yaw:Number(process.env.YAW||0),
  pitch:Number(process.env.PITCH||0)
}
if(options.step<=0||!Object.values(options).every(v=>v===null||typeof v==='boolean'||Number.isFinite(v))){
  throw Error('Use finite metre offsets and a positive STEP')
}

async function verify({step,from,to,wide,yaw,pitch}){
  const {world}=window.circuit
  const [{Pilot},layout,{carriageFrames}]=await Promise.all([
    import('/src/play/pilot.js'),import('/src/world/layout.js'),import('/src/world/articulation.js')
  ])
  const {circuit,pathAt,trainAt,distance,LOOP,STEP,STOP,nearest,boards,mod}=layout
  const start=performance.now()
  const pilot=new Pilot(world.areas)
  pilot.startRide(0,0)
  pilot.rideYaw=yaw
  pilot.ridePitch=pitch
  if(to===null)to=circuit
  if(to<from)to+=circuit
  if(to<from||to-from>circuit+.001)throw Error('Choose a continuous interval within one loop')

  // Invert the actual schedule, including the pedestrian hold. This supplies
  // reproducible QA times even on the accelerating sections of the line.
  function timeAt(s){
    const stop=distance.findIndex(d=>Math.abs(d-s)<.00001)
    if(stop>=0)return stop*STEP+STOP/2
    let low=0,high=LOOP
    for(let i=0;i<27;i++){
      const mid=(low+high)/2
      if(trainAt(mid,0).s<s)low=mid
      else high=mid
    }
    return (low+high)/2
  }
  function carPoint(frames,section,h,side=0){
    const q=frames[section+1]
    const u=2.35*section,c=Math.cos(q.angle),r=Math.sin(q.angle)
    const along=u*Math.cos(q.slope)-h*Math.sin(q.slope)
    return [q.x+along*c+r*side,q.y+u*Math.sin(q.slope)+h*Math.cos(q.slope),q.z-along*r+c*side]
  }

  // Keep only 4 m by 2 m by 4 m cells traversed by a ray. DDA gives a
  // conservative set even at edges. Triangle bounds get a 1 mm expansion.
  const cells=new Map()
  const key=(x,y,z)=>x+y*2048+z*4194304
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  let rays=0
  function ray(name,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const length=Math.hypot(dx,dy,dz)
    if(!Number.isFinite(length))throw Error('Invalid Pilot.view ray '+name)
    if(length<1e-7)return null
    const cell=[Math.floor(a[0]/4),Math.floor(a[1]/2),Math.floor(a[2]/4)]
    const end=[Math.floor(b[0]/4),Math.floor(b[1]/2),Math.floor(b[2]/4)]
    const sign=[],next=[],delta=[]
    for(let j=0;j<3;j++){
      low[j]=Math.min(low[j],a[j],b[j])
      high[j]=Math.max(high[j],a[j],b[j])
      const size=j===1?2:4,d=b[j]-a[j]
      sign[j]=Math.sign(d)
      delta[j]=size/Math.abs(d)
      next[j]=cell[j]===end[j]?Infinity:((cell[j]+(d>0?1:0))*size-a[j])/d
    }
    const bins=[]
    while(true){
      const id=key(...cell)
      if(!cells.has(id))cells.set(id,[])
      bins.push(cells.get(id))
      const j=next[0]<=next[1]?(next[0]<=next[2]?0:2):(next[1]<=next[2]?1:2)
      if(next[j]===Infinity)break
      cell[j]+=sign[j]
      next[j]=cell[j]===end[j]?Infinity:next[j]+delta[j]
    }
    return {name,a,b,dx,dy,dz,length,bins,id:++rays}
  }
  const samples=[]
  const offsets=new Set([from,to])
  for(let i=1;from+i*step<to;i++)offsets.add(from+i*step)
  for(const d of distance){
    const next=d+Math.ceil((from-d)/circuit)*circuit
    if(next>from&&next<to)offsets.add(next)
  }
  for(const offset of [...offsets].sort((a,b)=>a-b)){
    const s=mod(offset,circuit),time=timeAt(s),track=pathAt(s)
    pilot.carriage={...trainAt(time,0),...track,s}
    const {p,look}=pilot.view(time)
    if(!look)throw Error('Pilot did not return an exterior camera')
    const frames=carriageFrames(s)
    const tests=[ray('aim',p,look),ray('center',p,carPoint(frames,0,2.17)),
      ray('cab',p,carPoint(frames,1,2.26)),ray('tail',p,carPoint(frames,-1,2.26)),
      ray('roof',p,carPoint(frames,0,3.81))]
    if(wide)for(const section of [-1,0,1])for(const side of [-1,1])for(const h of [.74,3.43]){
      const tag=['tail','mid','cab'][section+1]+(side>0?'-R':'-L')+(h>2?'-top':'-base')
      tests.push(ray(tag,p,carPoint(frames,section,h,side*1.37)))
    }
    if(samples.length)tests.push(ray('eye sweep',samples.at(-1).eye,p))
    samples.push({offset,time,eye:p,track,tests:tests.filter(Boolean)})
  }

  // Spatially index static world triangles, with instance transforms baked.
  // Force traversal of nearby detail and loaded station models independently
  // of which district happened to be in view when the QA page opened.
  const ignored=new Set(world.trains.map(t=>t.root))
  const required=new Set(world.areas.map(a=>a.detail.root))
  const models={}
  for(const model of ['station','tower']){
    const heroes=world.heroModels?.[model]||[]
    models[model]=heroes.length?'GLB':'proxy'
    for(const hero of heroes)required.add(hero)
    if(heroes.length)for(const proxy of world.proxies[model])ignored.add(proxy)
  }
  world.scene.updateMatrixWorld(true)
  const modelMatrix=world.camera.matrixWorld.clone(),instance=modelMatrix.clone()
  let vertices=new Float64Array(0),indexed=0
  function indexGeometry(o,label){
    const g=o.geometry,pos=g.attributes.position
    if(!pos)return
    const index=g.index?.array
    const start=g.drawRange.start,end=Math.min(index?.length??pos.count,start+g.drawRange.count)
    if(vertices.length<pos.count*3)vertices=new Float64Array(pos.count*3)
    if(!g.boundingBox)g.computeBoundingBox()
    const bounds=g.boundingBox.clone()
    for(let inst=0;inst<(o.isInstancedMesh?o.count:1);inst++){
      if(o.isInstancedMesh){
        o.getMatrixAt(inst,instance)
        modelMatrix.multiplyMatrices(o.matrixWorld,instance)
      }else modelMatrix.copy(o.matrixWorld)
      bounds.copy(g.boundingBox).applyMatrix4(modelMatrix)
      if(bounds.min.y>high[1]||bounds.max.y<low[1]||
         bounds.min.x>high[0]||bounds.max.x<low[0]||bounds.min.z>high[2]||bounds.max.z<low[2])continue
      const m=modelMatrix.elements
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        vertices[i*3]=m[0]*x+m[4]*y+m[8]*z+m[12]
        vertices[i*3+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
        vertices[i*3+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
      }
      for(let i=start;i<end;i+=3){
        const a=3*(index?index[i]:i),b=3*(index?index[i+1]:i+1),c=3*(index?index[i+2]:i+2)
        const ay=vertices[a+1],by=vertices[b+1],cy=vertices[c+1]
        const y0=Math.min(ay,by,cy),y1=Math.max(ay,by,cy)
        if(y0>high[1]||y1<low[1])continue
        const ax=vertices[a],bx=vertices[b],cx=vertices[c]
        const az=vertices[a+2],bz=vertices[b+2],cz=vertices[c+2]
        const x0=Math.floor((Math.min(ax,bx,cx)-.001)/4),x1=Math.floor((Math.max(ax,bx,cx)+.001)/4)
        const z0=Math.floor((Math.min(az,bz,cz)-.001)/4),z1=Math.floor((Math.max(az,bz,cz)+.001)/4)
        let triangle
        for(let y=Math.floor((y0-.001)/2);y<=Math.floor((y1+.001)/2);y++){
          for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
            const bin=cells.get(key(x,y,z))
            if(!bin)continue
            if(!triangle){
              triangle={ax,ay,az,ux:bx-ax,uy:by-ay,uz:bz-az,vx:cx-ax,vy:cy-ay,vz:cz-az,
                label,instance:o.isInstancedMesh?inst:null,face:i/3,last:0}
              indexed++
            }
            bin.push(triangle)
          }
        }
      }
    }
  }
  function walk(o,path){
    if(ignored.has(o)||(!o.visible&&!required.has(o))||o.isSkinnedMesh||
       o.name==='Commuters'||o.name==='Amber Line • passengers')return
    const names=o.name?[...path,o.name]:path
    if(o.isMesh&&o.material.visible!==false&&o.material.opacity!==0&&o.material.name!=='Fibre dust'){
      const suffix=o.material.name&&o.material.name!==o.name?[o.material.name]:[]
      indexGeometry(o,[...names,...suffix].join(' / ')||o.type)
    }
    for(const child of o.children)walk(child,names)
  }
  walk(world.scene,[])
  const built=performance.now()

  // Two-sided Möller–Trumbore on a finite segment, in world coordinates.
  // No object allocations in the hot path. The stamp avoids testing a face
  // twice when the segment crosses more than one of its grid cells.
  function intersection(r,t){
    const px=r.dy*t.vz-r.dz*t.vy,py=r.dz*t.vx-r.dx*t.vz,pz=r.dx*t.vy-r.dy*t.vx
    const det=t.ux*px+t.uy*py+t.uz*pz
    if(Math.abs(det)<1e-10)return -1
    const x=r.a[0]-t.ax,y=r.a[1]-t.ay,z=r.a[2]-t.az
    const u=(x*px+y*py+z*pz)/det
    if(u<0||u>1)return -1
    const qx=y*t.uz-z*t.uy,qy=z*t.ux-x*t.uz,qz=x*t.uy-y*t.ux
    const v=(r.dx*qx+r.dy*qy+r.dz*qz)/det
    if(v<0||u+v>1)return -1
    return (t.vx*qx+t.vy*qy+t.vz*qz)/det
  }
  const ranges=[],lastRange=new Map()
  let blocked=0,blockedRays=0,tests=0
  const round=n=>Math.round(n*1000)/1000
  for(let i=0;i<samples.length;i++){
    const {offset,track,time,eye,tests:segments}=samples[i]
    const groups=new Map()
    for(const segment of segments){
      let hit=false
      for(const bin of segment.bins)for(const tri of bin){
        if(tri.last===segment.id)continue
        tri.last=segment.id
        tests++
        const f=intersection(segment,tri)
        if(f<0||f>1)continue
        hit=true
        const group=groups.get(tri.label)||{probes:new Set(),nearest:Infinity}
        group.probes.add(segment.name)
        const sweep=segment.name==='eye sweep'
        const dist=sweep?0:f*segment.length
        if(dist<group.nearest){
          const pos=segment.a.map((v,j)=>v+(segment.b[j]-v)*f)
          const board=boards[nearest(pos[0],pos[2])]
          group.nearest=dist
          const contact=sweep?samples[i-1].offset*(1-f)+offset*f:offset
          const car=sweep?pathAt(contact):track
          group.at={s:round(contact),seconds:round(sweep?timeAt(mod(contact,circuit)):time),probe:segment.name,distance:round(dist),
            camera:(sweep?pos:eye).map(round),train:[car.x,car.y,car.z].map(round),target:segment.b.map(round),
            hit:pos.map(round),district:board.id,localHit:[pos[0]-board.x,pos[1],pos[2]-board.z].map(round),
            instance:tri.instance,face:tri.face}
        }
        groups.set(tri.label,group)
      }
      if(hit)blockedRays++
    }
    if(groups.size)blocked++
    for(const [label,group] of groups){
      let r=lastRange.get(label)
      if(!r||r.last!==i-1){
        r={object:label,from:round(offset),samples:0,probes:new Set(),closest:group.at}
        ranges.push(r)
        lastRange.set(label,r)
      }
      r.last=i;r.to=round(offset);r.samples++
      for(const name of group.probes)r.probes.add(name)
      if(group.nearest<r.closest.distance)r.closest=group.at
    }
  }
  for(const r of ranges){r.probes=[...r.probes];delete r.last}
  return {route:round(circuit),from,to:round(to),step,wide,yaw,pitch,models,stations:distance.map(round),
    samples:samples.length,rays,blocked,blockedRays,cells:cells.size,indexed,tests,
    indexMs:Math.round(built-start),rayMs:Math.round(performance.now()-built),ranges}
}

// Reuse one frozen scene so every angle sees the same assets and geometry.
async function sweepOrbit(page,count){
  const pitches=process.env.PITCH===undefined?await page.evaluate(async()=>{
    const {Pilot}=await import('/src/play/pilot.js')
    const pilot=new Pilot(window.circuit.world.areas)
    pilot.startRide(0,0)
    pilot.turn(0,10)
    const low=pilot.ridePitch
    pilot.turn(0,-10)
    return [low,0,pilot.ridePitch]
  }):[options.pitch]
  const result={azimuths:count,pitches,passes:0,blockedPasses:0,samples:0,rays:0,
    blocked:0,blockedRays:0,tests:0,indexMs:0,rayMs:0,ranges:[]}
  for(const pitch of pitches)for(let i=0;i<count;i++){
    const yaw=options.yaw+2*Math.PI*i/count
    const report=await page.evaluate(verify,{...options,yaw,pitch})
    if(!result.passes)for(const key of ['route','from','to','step','wide','models','stations'])result[key]=report[key]
    result.passes++
    if(report.blocked)result.blockedPasses++
    for(const key of ['samples','rays','blocked','blockedRays','tests','indexMs','rayMs'])result[key]+=report[key]
    for(const range of report.ranges)result.ranges.push({yaw,pitch,...range})
  }
  return result
}

const sweep=Number(process.env.SWEEP||0)
if(!Number.isSafeInteger(sweep)||sweep<0)throw Error('SWEEP must be a whole number of angles')
const port=Number(process.env.PORT||5180)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid Vite port')
const browser=await launch(process.env.GPU||'gl')
try{
  const page=await browser.newPage({viewport:{width:560,height:320}})
  await page.routeWebSocket('**',()=>{})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const params=new URLSearchParams(process.env.OPTS||'')
  if(!params.has('q'))params.set('q','low')
  if(!params.has('webgl'))params.set('webgl','')
  await page.goto('http://127.0.0.1:'+port+'/?qa&'+params)
  try{
    await page.waitForFunction(()=>!!window.circuit||document.querySelector('#loading')?.textContent.includes('3D unavailable'),null,{timeout:30000})
    if(!await page.evaluate(()=>!!window.circuit))throw Error('Could not start QA scene')
  }catch(e){
    throw Error([e.message,...errors].join('\n'))
  }
  const result=sweep?await sweepOrbit(page,sweep):await page.evaluate(verify,options)
  if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2))
  else{
    const {ranges,...summary}=result
    console.log(JSON.stringify(summary))
    for(const r of ranges){
      const c=r.closest
      if(sweep)console.log('YAW='+r.yaw+' PITCH='+r.pitch)
      console.log(r.from+'–'+r.to+' m  '+r.object+'  ['+r.probes.join(', ')+']')
      console.log('  s='+c.s+' m  t='+c.seconds+' s  '+c.probe+'  distance='+c.distance+
        ' m  camera=['+c.camera+']  hit=['+c.hit+']  '+c.district+' local=['+c.localHit+']'+
        (c.instance===null?'':'  instance='+c.instance))
    }
  }
  if(result.blocked&&process.argv.includes('--strict'))process.exitCode=1
}finally{
  await browser.close()
}
