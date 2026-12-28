// DISCRETE=0 GPU=gl node tools/tour-check.mjs
// Uses fresh Playwright profiles and the ordinary development entry point.
// Stop only its RAF loop, then step the public game clock between real inputs.
import assert from 'node:assert/strict'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {launch,adapter} from './browser.mjs'
import {Pilot,validPoint} from '../src/play/pilot.js'
import {places} from '../src/play/guide.js'
import {boards,allBoards,onBoard,walkHeight,mod,STEP,STOP} from '../src/world/layout.js'

const out=process.env.OUT||'work/tour'
const url='http://127.0.0.1:'+(process.env.PORT||5180)+'/'
const station=i=>[boards[i].x,boards[i].z+8]
const crossings=[
  // [board, board, link number, near gate, far gate]. Gates are two metres
  // inside each board and well away from the central tram track.
  [0,1,1,[153,6],[217,6]],
  [1,2,4,[459,-121],[459,-192]],
  [2,3,2,[237,-282],[153,-282]],
  [3,0,3,[-99,-171],[-99,-105]],
  [0,3,5,[0,-105],[0,-171]],
  [3,2,2,[153,-282],[237,-282]],
  [2,1,6,[360,-201],[360,-121]],
  [1,0,1,[217,6],[153,6]]
]

// Breadth-first search on a one-metre grid. Check intermediate heights and
// clearance, including the transition between each ramp and its platform.
function route(areas,i,from,to){
  const board=boards[i],key=(x,z)=>z*2048+x
  const first={x:from[0],z:from[1]},queue=[first],seen=new Set([key(...from)])
  for(let k=0;k<queue.length;k++){
    const u=queue[k]
    if(u.x===to[0]&&u.z===to[1]){
      const path=[]
      for(let q=u;q;q=q.prev)path.push([q.x,q.z])
      return path.reverse()
    }
    const y=walkHeight(u.x,u.z)
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const x=u.x+dx,z=u.z+dz,id=key(x,z)
      if(seen.has(id)||!onBoard(board,x,z))continue
      if(!validPoint(areas,x,z,y,.55)||!validPoint(areas,x-.5*dx,z-.5*dz,y,.55))continue
      seen.add(id);queue.push({x,z,prev:u})
    }
  }
  throw Error('No route across '+board.name+' from '+from+' to '+to)
}

function traverse(solids){
  const areas=boards.map((b,i)=>({b,solids:solids[i]}))
  const pilot=new Pilot(areas),legs=[],points=[[pilot.x,pilot.floor,pilot.z]]
  let distance=0,steps=0
  function move([x,z]){
    const dx=x-pilot.x,dz=z-pilot.z,len=Math.hypot(dx,dz)
    if(len<1e-6)return
    const n=Math.ceil(len*8)
    for(let j=0;j<n;j++){
      assert.ok(pilot.tryMove(dx/n,dz/n),'Pilot blocked near '+[pilot.x,pilot.floor,pilot.z]+' towards '+[x,z])
      if((j+1)%8===0||j===n-1)points.push([pilot.x,pilot.floor,pilot.z])
    }
    distance+=len;steps+=n
  }
  for(const [a,b,bridge,from,to] of crossings){
    const start=distance
    assert.equal(pilot.station,a)
    assert.ok(pilot.atPlatform)
    for(const point of route(areas,a,station(a),from))move(point)
    move(to)
    for(const point of route(areas,b,to,station(b)))move(point)
    move([boards[b].x,boards[b].z+7.75])
    assert.ok(pilot.atPlatform)
    assert.equal(pilot.station,b)
    legs.push({from:boards[a].station,to:boards[b].station,bridge,metres:distance-start})
  }
  return {steps,metres:distance,legs,points}
}

// Browser tests use the same event handlers as the public app. Reading one
// frame after input lets mode-dependent buttons and the camera catch up.
async function frame([dt,count]){
  const {game:g,world}=window.circuit,p=g.pilot
  const {validPoint}=await import('/src/play/pilot.js')
  for(let i=0;i<count;i++)g.frame(dt)
  return {
    t:g.time,mode:g.mode,station:p.station,platform:p.atPlatform,guide:g.guide.place.cmd,
    fly:p.fly,ride:p.onRide,wait:p.wait,exit:p.exiting,seat:p.cameraIndex,
    x:p.x,z:p.z,y:p.eye,floor:p.floor,yaw:p.yaw,pitch:p.pitch,
    upstairs:p.upstairs,valid:validPoint(p.areas,p.x,p.z,p.floor),
    camera:world.camera.position.toArray(),use:g.ui.use.querySelector('span').textContent,
    drag:document.querySelector('#view').classList.contains('drag'),
    stick:g.ui.el('.cc-pad i').style.transform
  }
}

// District pins follow their projected locations and intercept pointer input.
// Pick a free corridor in the live map, including clearance for a fingertip.
function mapDrag(){
  const view=document.querySelector('#view')
  const {left,top,width,height}=view.getBoundingClientRect()
  const dx=Math.min(94,width*.23),dy=dx*.36
  for(const v of [.5,.36,.64,.22,.78])for(const u of [.5,.33,.67,.2,.8]){
    const x=left+width*u-dx/2,y=top+height*v-dy/2
    const clear=[0,.25,.5,.75,1].every(t=>[[0,0],[-10,-10],[-10,10],[10,-10],[10,10]]
      .every(([a,b])=>document.elementFromPoint(x+t*dx+a,y+t*dy+b)===view))
    if(clear)return {x,y,dx,dy}
  }
  throw Error('No unobstructed drag across the map canvas')
}

function buttonIssues(){
  const boxes=[...document.querySelectorAll('#hud button,.cc-pad')]
    .filter(e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true}))
    .map(e=>{
      const {left,top,right,bottom}=e.getBoundingClientRect()
      const center=document.elementFromPoint((left+right)/2,(top+bottom)/2)
      return {cmd:e.dataset.cmd||e.className,left,top,right,bottom,hit:e.contains(center)}
    })
  const errors=[]
  for(const [i,a] of boxes.entries()){
    if(a.left<-.5||a.right>innerWidth+.5||a.top<-.5||a.bottom>innerHeight+.5)errors.push(a.cmd+' outside viewport')
    if(!a.hit)errors.push(a.cmd+' center blocked')
    for(const b of boxes.slice(i+1)){
      const x=Math.min(a.right,b.right)-Math.max(a.left,b.left)
      const y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
      if(x>1&&y>1)errors.push(a.cmd+' overlaps '+b.cmd+' by '+Math.round(x)+' × '+Math.round(y)+' px')
    }
  }
  return errors
}

async function savePhoto(page,trigger,path){
  const [download]=await Promise.all([page.waitForEvent('download'),trigger()])
  assert.match(download.suggestedFilename(),/^Circuit City .*Omarchy City\.png$/)
  await download.saveAs(path)
  const bytes=await readFile(path)
  assert.equal(bytes.subarray(1,4).toString(),'PNG')
  const result=await page.evaluate(async url=>{
    const img=new Image(),canvas=document.createElement('canvas')
    img.src=url;await img.decode()
    canvas.width=48;canvas.height=32
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,48,32)
    const data=ctx.getImageData(0,0,48,32).data,luma=[]
    for(let i=0;i<data.length;i+=4)luma.push((data[i]+data[i+1]+data[i+2])*data[i+3]/765)
    const screen=document.querySelector('#view')
    return {width:img.width,height:img.height,expected:[screen.width,screen.height],range:Math.max(...luma)-Math.min(...luma)}
  },'data:image/png;base64,'+bytes.toString('base64'))
  assert.deepEqual([result.width,result.height],result.expected)
  assert.ok(result.range>40,'Blank wallpaper')
  return result
}

async function run(browser,mobile,report){
  const size=mobile?{width:390,height:844}:{width:1280,height:768}
  const name=mobile?'phone':'desktop'
  const context=await browser.newContext({viewport:size,hasTouch:mobile,isMobile:mobile,
    deviceScaleFactor:1,acceptDownloads:true,reducedMotion:'no-preference'})
  const page=await context.newPage(),cdp=await context.newCDPSession(page)
  await page.routeWebSocket('**/*',()=>{})
  page.setDefaultTimeout(12500)
  const log=report[name]={passed:[],failures:[],errors:[],layout:[]}
  page.on('pageerror',e=>log.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')log.errors.push(m.text().slice(0,240))})
  const shot=async tag=>{
    // A browser can composite the new HUD over the preceding 3D frame.
    // Present the same game time again, then let the compositor catch up.
    await page.evaluate(async()=>{
      const next=()=>new Promise(r=>requestAnimationFrame(r))
      await next()
      window.circuit.game.frame(0)
      await next();await next()
    })
    await page.screenshot({path:join(out,name+'-'+tag+'.png')})
  }
  const tick=(dt=.033,count=1)=>page.evaluate(frame,[dt,count])
  const button=cmd=>page.locator('button[data-cmd="'+cmd+'"]:visible').last()
  const act=async cmd=>{
    if(mobile){
      await button(cmd).tap()
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)))
    }else await button(cmd).click()
    return tick()
  }
  const key=async code=>{await page.keyboard.press(code);return tick()}
  const hold=async (code,n=4)=>{
    await page.keyboard.down(code)
    try{return await tick(.075,n)}finally{await page.keyboard.up(code)}
  }
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,
    touchPoints:points.map(([x,y],id)=>({x,y,id:id+1,radiusX:3,radiusY:3,force:.6}))})
  const center=async locator=>{
    const b=await locator.boundingBox()
    assert.ok(b,'Missing touch target')
    return [b.x+b.width/2,b.y+b.height/2]
  }
  const phase=async target=>{
    const {t,wait}=await tick(0)
    return tick(mod(target-t,STEP)/(wait===null?1:3.5))
  }
  function platform(s,i){
    assert.equal(s.mode,'walk')
    assert.ok(s.valid&&s.platform&&!s.upstairs&&!s.fly&&!s.ride&&s.wait===null,'Unusable platform '+JSON.stringify(s))
    assert.equal(s.station,i)
    assert.ok(Math.abs(s.x-boards[i].x)<.1&&Math.abs(s.z-boards[i].z-7.75)<.1)
  }
  async function test(label,fn){
    try{
      await fn()
      log.passed.push(label)
      console.log(name,'pass',label)
    }catch(e){
      log.failures.push({label,error:e.stack.slice(0,900)})
      console.error(name,'FAIL',label,e.message.slice(0,340))
      await shot('failed-'+label).catch(()=>{})
      // Recover through the interface so subsequent tests remain meaningful.
      await touch('touchCancel').catch(()=>{})
      const state=await tick(1)
      if(state.mode==='map'||state.mode==='guide'||state.mode==='settings')await key('Escape')
      await key('KeyM');await key('Digit1')
    }
  }
  async function layout(label){
    const issues=await page.evaluate(buttonIssues)
    log.layout.push({label,issues})
    if(issues.length){
      console.warn(name,label,issues)
      await shot('layout-'+label)
    }
  }
  async function viewport(width,height){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    await tick()
  }
  try{
    await page.goto(url)
    await page.waitForFunction(()=>!!window.circuit,null,{timeout:45000})
    await page.evaluate(async()=>{
      const {game,world}=window.circuit
      game.stop()
      await Promise.all([world.ready,world.skyReady])
    })
    log.adapter=await adapter(page)
    log.backend=await page.evaluate(()=>window.circuit.world.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2')
    await tick(0)
    platform(await act('skip'),0)
    await shot('platform')
    await test('tram',async()=>{
      const use=()=>mobile?act('use'):key('KeyE')
      const seat=()=>mobile?act('seat'):key('KeyB')
      await phase(STOP+3)
      assert.equal((await use()).wait,0)
      assert.equal((await use()).wait,null)
      assert.equal((await use()).wait,0)
      const departure=await phase(.3)
      assert.ok(departure.ride&&departure.exit)
      assert.equal(departure.seat,0)
      await phase(16.8)
      await shot('follow')
      for(const [i,label] of [[1,'front'],[2,'carriage'],[0,'follow']]){
        const s=await seat()
        assert.equal(s.seat,i)
        assert.ok(s.ride&&s.camera.every(Number.isFinite))
        if(i)await shot(label)
      }
      await layout('on-tram')
      if(!mobile){
        assert.equal((await use()).exit,false)
        const stay=await phase(.95)
        assert.ok(stay.ride&&!stay.exit&&stay.station===1)
        const requested=await use()
        assert.ok(requested.exit&&requested.ride,'Exit at Mac alighted the rider at Windows')
        await phase(12)
        await shot('curve')
        await phase(17)
        await shot('east-bridge')
      }
      const arrival=await phase(1.2)
      platform(arrival,mobile?1:2)
      assert.equal(arrival.seat,0)
      assert.match(arrival.use,/Board to/)
      await shot('alighted')
    })

    await test('movement',async()=>{
      const start=await tick()
      if(mobile){
        const [x,y]=await center(page.locator('.cc-pad'))
        const thumb=[x+32,y]
        await touch('touchStart',[x,y])
        await touch('touchMove',thumb)
        await touch('touchStart',thumb,[248,397])
        await touch('touchMove',thumb,[305,428])
        const moved=await tick(.075,4)
        assert.ok(moved.x>start.x+.75&&Math.abs(moved.yaw-start.yaw)>.17&&moved.stick,'Dual-touch move and look failed')
        await shot('dual-touch')
        await touch('touchEnd')
        await tick(.075,5)
        await touch('touchStart',[x,y+30])
        await tick(.075,2)
        await touch('touchCancel')
      }else{
        const moved=await hold('KeyD')
        assert.ok(moved.x>start.x+.75)
        const turned=await hold('ArrowLeft',2)
        assert.ok(turned.yaw>start.yaw+.1)
        await page.mouse.move(618,363);await page.mouse.down()
        await page.mouse.move(755,411,{steps:3});await page.mouse.up()
        const look=await tick()
        assert.ok(look.yaw<turned.yaw-.3&&look.pitch<turned.pitch-.1)
        await page.keyboard.down('KeyS')
        await tick(.075,3)
        assert.equal((await key('Escape')).mode,'settings')
        await page.keyboard.up('KeyS')
        assert.equal((await key('Escape')).mode,'walk')
      }
      const stopped=await tick(.075,6),later=await tick(.075,3)
      assert.ok(!later.drag&&!later.stick&&later.valid)
      assert.ok(Math.hypot(later.x-stopped.x,later.z-stopped.z)<.02,'Input still moving after release')
    })

    await test('flight',async()=>{
      if(mobile){await act('settings');await act('reset')}
      else await key('KeyR')
      const airborne=await act('flight')
      assert.ok(airborne.fly)
      await layout('flight')
      const altitude=async up=>{
        if(!mobile){
          await hold(up?'Space':'KeyQ')
        }else{
          await touch('touchStart',await center(button(up?'rise':'fall')))
          await tick(.075,4)
          await touch('touchEnd')
        }
        const released=await tick()
        const after=await tick(.05,2)
        assert.ok(after.fly&&Math.abs(released.y-after.y)<.001,'Altitude input stayed active or toggled flight')
        return after.y
      }
      const y=await altitude(true)
      assert.ok(y>airborne.y+5,'Cannot ascend')
      await shot('flight')
      assert.ok((await altitude(false))<y-5,'Cannot descend')
      const landed=await (mobile?act('flight'):key('KeyF'))
      platform(landed,airborne.station)
      const launch=await (mobile?act('flight'):key('KeyF'))
      if(mobile){
        const [x,y]=await center(page.locator('.cc-pad'))
        await touch('touchStart',[x,y-33])
        await tick(.075,5)
        await touch('touchEnd')
      }else await hold('KeyW',5)
      const forward=await tick()
      assert.ok(forward.fly&&forward.z<launch.z-7,'Flight steering failed')
      const down=await (mobile?act('flight'):key('KeyF'))
      assert.ok(!down.fly&&down.valid,'Landing left the pilot inside a solid')
    })

    await test('map-travel',async()=>{
      log.destinations=[]
      for(let i=allBoards.length-1;i>=0;i--){
        const map=await (mobile?act('map'):key('KeyM'))
        assert.equal(map.mode,'map')
        assert.equal(await page.locator('#cc-map-tags button:visible').count(),allBoards.length)
        if(i===boards.length-1){
          await shot('map')
          const {x,y,dx,dy}=await page.evaluate(mapDrag)
          if(mobile){
            // Settle at the end of the orbit. Chromium suppresses the next
            // synthetic click immediately following a high-velocity flick.
            await touch('touchStart',[x,y])
            for(const t of [.24,.67,.91,1])await touch('touchMove',[x+dx*t,y+dy*t])
            // This is a real physical hold, independent of the game clock.
            await page.waitForTimeout(145)
            await touch('touchEnd')
          }else{
            await page.mouse.move(x,y);await page.mouse.down()
            await page.mouse.move(x+dx,y+dy);await page.mouse.up()
          }
          const orbit=await tick()
          assert.ok(Math.abs(map.camera[0]-orbit.camera[0])>8&&!orbit.drag,'Map did not orbit')
          await layout('orbit')
          const zoom=await act('plus')
          log.orbit={drag:{x,y,dx,dy},before:map.camera,after:orbit.camera,zoom:zoom.camera}
          assert.ok(zoom.camera[1]<orbit.camera[1],JSON.stringify(log.orbit))
        }
        const digit=!mobile&&i%2===0,b=allBoards[i]
        const s=await (digit?key('Digit'+(i+1)):act('go'+i))
        if(i<boards.length)platform(s,i)
        else{
          // The additional districts land at their landmark, off the tram line.
          assert.ok(s.mode==='walk'&&s.valid&&!s.fly&&!s.ride&&onBoard(b,s.x,s.z),'Invalid arrival at '+b.name)
          assert.equal(s.use,places.find(p=>p.district===i).action)
        }
        log.destinations.push({board:b.id,input:digit?'Digit'+(i+1):mobile?'tap':'click',x:s.x,z:s.z})
      }
    })

    await test('lift-photo',async()=>{
      let guide=await (mobile?act('guide'):key('KeyG'))
      const liftIndex=places.findIndex(p=>p.cmd==='lift')
      assert.ok(liftIndex>=0,'Sky Gallery is missing from the guide')
      if(mobile){
        for(let i=0;i<places.length&&guide.guide!=='lift';i++)guide=await act('prevSite')
      }else guide=await act('site'+liftIndex)
      assert.equal(guide.guide,'lift')
      assert.equal(await page.locator('.cc-guide h2').textContent(),places[liftIndex].name)
      const lobby=await act('visit')
      assert.match(lobby.use,/Sky Gallery/)
      const lift=async up=>{
        await (mobile?act('use'):key('KeyE'))
        const s=await tick(.5,2)
        assert.equal(s.mode,'walk')
        assert.equal(s.upstairs,up)
        assert.ok(s.valid&&s.station===0)
        return s
      }
      const top=await lift(true)
      assert.ok(top.y>45)
      await shot('gallery')
      if(!mobile){
        const edge=await hold('KeyW',7)
        assert.ok(edge.upstairs&&edge.valid&&edge.z-top.z<.55,'Walked through gallery balustrade')
      }else await act('settings')
      log.photo=await savePhoto(page,()=>mobile?act('photo'):key('KeyV'),join(out,name+'-wallpaper.png'))
      assert.ok((await lift(false)).y<4)
    })

    await test('layout',async()=>{
      if(mobile){await act('map');await act('go0')}
      else await key('KeyR')
      const sizes=mobile?[[390,844],[844,390],[360,740],[320,568],[568,320]]:[[1152,640],[1280,768]]
      for(const [w,h] of sizes){
        await viewport(w,h)
        await layout('platform-'+w)
        await act('map')
        await layout('map-'+w)
        await act('minus');await act('minus')
        await layout('zoom-out-'+w)
        await act('back')
      }
      await viewport(size.width,size.height)
      assert.deepEqual(log.layout.filter(t=>t.issues.length),[])
    })
    if(!mobile)await test('walk-network',async()=>{
      const solids=await page.evaluate(()=>window.circuit.world.areas.map(a=>a.solids))
      const {points,...walk}=traverse(solids)
      report.walk=walk
      await writeFile(join(out,'path.json'),JSON.stringify(points))
      console.log('continuous platform circuit',walk.metres,'m',walk.steps,'Pilot.tryMove calls')
      // A ray through the middle of capacitor C31 must hit each test height.
      const control=Array.from({length:20},(_,i)=>[330+i,0,-262.87])
      const positive=await page.evaluate(sweep,control)
      walk.controlHits=positive.length
      assert.ok(positive.some(h=>h.height===1.64)&&positive.some(h=>h.height===.88),'Sweep missed C31')
      const hits=await page.evaluate(sweep,points)
      walk.meshIntersections=hits.length
      await writeFile(join(out,'intersections.json'),JSON.stringify(hits,null,2))
      assert.deepEqual(hits.slice(0,4),[],'Static geometry crosses walk. See intersections.json')
    })
  }finally{
    await context.close()
  }
}

const report={}
await mkdir(out,{recursive:true})
const browser=await launch(process.env.GPU||'gl')
try{
  for(const mobile of [false,true]){
    await run(browser,mobile,report)
  }
}finally{
  await browser.close()
  await writeFile(join(out,'results.json'),JSON.stringify(report,null,2))
}
if([report.desktop,report.phone].some(r=>r.failures.length||r.errors.length))process.exitCode=1
function sweep(points){
  const {world}=window.circuit
  const vec=()=>world.camera.position.clone()
  const cells=new Map(),hits=new Map()
  const key=(x,z)=>x+z*2048,bin=x=>Math.floor(x/4)
  const ignored=new Set(world.trains.map(t=>t.root))
  // The route starts at the player. Its head, straps and jacket move too.
  if(world.avatar)ignored.add(world.avatar.root)
  const forced=new Set(world.areas.map(a=>a.detail.root))
  for(const name of ['station','tower']){
    const real=world.heroModels?.[name]||[]
    for(const r of real)forced.add(r)
    if(real.length)for(const r of world.proxies[name])ignored.add(r)
  }
  // Place both eye and chest rays along the route. Each segment is at
  // most a metre long and only touches a small number of four-metre cells.
  for(let i=1;i<points.length;i++)for(const h of [1.64,.88]){
    const origin=vec().fromArray(points[i-1]),end=vec().fromArray(points[i])
    origin.y+=h;end.y+=h
    const ray={origin,dir:vec().subVectors(end,origin),i,h}
    const x0=bin(Math.min(origin.x,end.x)),x1=bin(Math.max(origin.x,end.x))
    const z0=bin(Math.min(origin.z,end.z)),z1=bin(Math.max(origin.z,end.z))
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const k=key(x,z)
      if(!cells.has(k))cells.set(k,[])
      cells.get(k).push(ray)
    }
  }
  const a=vec(),b=vec(),c=vec(),p=vec(),q=vec(),t=vec()
  const matrix=world.camera.matrixWorld.clone(),local=matrix.clone()
  function intersect({origin,dir}){
    p.crossVectors(dir,c)
    const det=b.dot(p)
    if(Math.abs(det)<1e-8)return -1
    t.subVectors(origin,a)
    const u=t.dot(p)/det
    if(u<0||u>1)return -1
    q.crossVectors(t,b)
    const v=dir.dot(q)/det
    if(v<0||u+v>1)return -1
    return c.dot(q)/det
  }
  function scan(o,name){
    const g=o.geometry,attr=g.attributes.position,index=g.index?.array
    if(!attr)return
    const stop=Math.min(index?.length??attr.count,g.drawRange.start+g.drawRange.count)
    if(!g.boundingBox)g.computeBoundingBox()
    const box=g.boundingBox.clone()
    for(let instance=0;instance<(o.isInstancedMesh?o.count:1);instance++){
      if(o.isInstancedMesh){o.getMatrixAt(instance,local);matrix.multiplyMatrices(o.matrixWorld,local)}
      else matrix.copy(o.matrixWorld)
      box.copy(g.boundingBox).applyMatrix4(matrix)
      if(box.min.y>6.7||box.max.y<.79)continue
      let near=false
      for(let x=bin(box.min.x);x<=bin(box.max.x)&&!near;x++)for(let z=bin(box.min.z);z<=bin(box.max.z);z++){
        if(cells.has(key(x,z))){near=true;break}
      }
      if(!near)continue
      for(let i=g.drawRange.start;i<stop;i+=3){
        a.fromBufferAttribute(attr,index?index[i]:i).applyMatrix4(matrix)
        b.fromBufferAttribute(attr,index?index[i+1]:i+1).applyMatrix4(matrix)
        c.fromBufferAttribute(attr,index?index[i+2]:i+2).applyMatrix4(matrix)
        if(Math.min(a.y,b.y,c.y)>6.7||Math.max(a.y,b.y,c.y)<.79)continue
        const x0=bin(Math.min(a.x,b.x,c.x)),x1=bin(Math.max(a.x,b.x,c.x))
        const z0=bin(Math.min(a.z,b.z,c.z)),z1=bin(Math.max(a.z,b.z,c.z))
        b.sub(a);c.sub(a)
        for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          const rays=cells.get(key(x,z))
          if(!rays)continue
          for(const ray of rays){
            const d=intersect(ray)
            if(d<0||d>1)continue
            const point=ray.origin.clone().addScaledVector(ray.dir,d).toArray().map(v=>+v.toFixed(2))
            hits.set([name,...point].join('|'),{name,instance,point,height:ray.h,step:ray.i})
          }
        }
      }
    }
  }
  function visit(o,label=''){
    if(ignored.has(o)||!o.visible&&!forced.has(o)||o.isSkinnedMesh||o.name==='Commuters'||o.name==='Amber Line • passengers')return
    const name=o.name?(label?label+' / ':'')+o.name:label
    if(o.isMesh&&o.material.visible!==false&&o.material.opacity!==0&&o.material.name!=='Fibre dust')scan(o,name)
    for(const c of o.children)visit(c,name)
  }
  world.scene.updateMatrixWorld(true)
  visit(world.scene)
  return [...hits.values()]
}
