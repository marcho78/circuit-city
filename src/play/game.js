import {places,createGuide,visit,nearby,engage} from './guide.js'
import * as T from 'three/webgpu'
import {Pilot} from './pilot.js'
import {createFollower} from './follow.js'
import {signalProgress} from '../world/boot-signal.js'
import {icon} from './icons.js'
import {hud} from './hud.js'
import {setLens,opening,mapLens,floatLabels,dive,diveDuration} from './lens.js'
import {hasSequence,sequence} from './encounters.js'
import {captureInput} from './input.js'
import {audioEngine} from './audio.js'
import {createStudio} from '../studio/index.js'
import {createInspector} from './board/inspect.js'
import {rideController} from './ride/phone.js'
import {boards,allBoards,boardAt,clamp,STEP,mod,schedule} from '../world/layout.js'
import {V,canvas} from '../render/parts.js'

export function preferences(){
  const defaults={quality:'auto',reduce:matchMedia('(prefers-reduced-motion:reduce)').matches,sensitivity:1,third:true,sound:true,music:.7,ambience:.8}
  try{
    const o=JSON.parse(localStorage.getItem('circuit.prefs.v1'))
    if(o&&['auto','high','medium','low'].includes(o.quality)&&typeof o.reduce==='boolean'&&Number.isFinite(o.sensitivity))Object.assign(defaults,o)
  }catch{}
  for(const key of ['third','sound'])if(typeof defaults[key]!=='boolean')defaults[key]=true
  for(const key of ['music','ambience'])defaults[key]=Number.isFinite(defaults[key])?clamp(defaults[key]):.75
  return defaults
}
function save(settings){
  try{localStorage.setItem('circuit.prefs.v1',JSON.stringify(settings))}catch{}
}
export function setupHUD(){
  const host=document.querySelector('#hud')
  const ui=hud(host,cmd=>ui.command?.(cmd))
  ui.mode('loading')
  return ui
}
export function gameEngine(world,settings,ui,options={}){
  const {renderer,camera}=world,view=renderer.domElement
  let mode='home',before='home',time=10,clock=0,diveTime=0,hidden=false,map,spot=null
  let frameId,previewList=[],initial=true,interrupted=false
  const pilot=new Pilot(world.areas),guide=createGuide(ui),follow=createFollower(world.avatar)
  const audio=audioEngine(settings,world,({enabled,track})=>{
    for(const key of ['audio','soundCab','soundSettings'])ui.toggleIcon(key,enabled?'sound':'mute',enabled?'Mute sound':'Turn on sound')
    ui.el('#cc-track').textContent=track
    ui.btn('nextTrack').disabled=!enabled
  })
  function perspective(){
    const b=ui.btn('perspective')
    b.firstElementChild.outerHTML=icon(settings.third?'eye':'walk')
    b.querySelector('span').textContent=settings.third?'First person':'Third person'
    b.title='Switch to '+b.querySelector('span').textContent.toLowerCase()+' (B)'
  }
  perspective()
  ui.btn('nextTrack').disabled=true
  const inspector=createInspector(ui,world)
  let boardFrom='walk'
  let guideFrom='walk',action=null,lift=null
  const mapTags=Array.from(ui.el('#cc-map-tags').children)
  const api={world,pilot,settings,ui,guide,audio,command,orbit,zoom,pick,resize,frame,get mode(){return mode},get time(){return time}}
  const input=captureInput(view,ui,api)
  api.interrupt=()=>{
    interrupted=true
    api.stop?.()
    input.stop()
    audio.stop()
  }
  api.inspector=inspector
  const ride=api.ride=rideController(ui,world,pilot,audio,settings,setMode)
  const player=ui.el('.cc-movie')
  // Chromium can expose H.264 through a Linux VA-API driver that loses its
  // graphics context under simultaneous WebGL use. Prefer AV1 there if the
  // browser can decode it, and serve H.264 to mobiles and older players.
  const linux=/Linux/i.test(navigator.userAgentData?.platform||navigator.platform)&&!/Android/i.test(navigator.userAgent)
  const av1=linux&&ui.video.canPlayType('video/webm; codecs="av01.0.08M.08,opus"')
  const filmURL=import.meta.env.BASE_URL+'film/circuit-city.'+(av1?'webm':'mp4')
  let screening=0
  function filmError(){
    if(mode!=='movie')return
    command('back')
    // Reset the native decoder as well as the URL for a fresh attempt.
    ui.video.removeAttribute('src')
    ui.video.load()
    ui.notice('The film could not be loaded. Try again or enter the city.',5400)
  }
  player.addEventListener('cancel',event=>{
    event.preventDefault()
    if(mode==='movie')command('back')
  })
  ui.video.addEventListener('error',()=>{if(ui.video.error)filmError()})
  let scale=1,level=world.quality
  const openers=new Map()
  function restoreFocus(previous){
    const target=openers.get(previous)
    openers.delete(previous)
    if(!target||target===document.body||!target.getClientRects().length)return false
    target.focus({preventScroll:true})
    return document.activeElement===target
  }
  function setMode(next,back=false){
    const previous=mode
    if(!back&&['phone','board','settings','guide','map'].includes(next))openers.set(next,document.activeElement)
    if(mode==='board'&&next!==mode)inspector.close()
    if(next!=='walk')hidden=false
    if(action)action.direct=false
    input.stop()
    mode=next
    world.arriving=mode==='dive'
    world.idleSignal=null
    if(!['walk','settings','phone'].includes(mode))follow.hide()
    world.inMap=mode==='map'
    ui.mode(hidden?'hidden':mode)
    if(back&&restoreFocus(previous))return
    if(mode==='home'&&back)ui.btn(previous==='phone'?'cab':previous)?.focus({preventScroll:true})
    if(mode==='dive')ui.el('.cc-dive [data-cmd=skip]').focus({preventScroll:true})
    if(mode==='walk')view.focus({preventScroll:true})
    if(mode==='settings')ui.el('.cc-settings [data-cmd=back]').focus()
    if(mode==='map')mapTags[0].focus({preventScroll:true})
  }
  function resize(){
    if(interrupted)return
    if(options.qa){world.resize();return}
    const limit=level==='low'?680000:level==='medium'?1180000:2400000
    const dpr=Math.min(devicePixelRatio,level==='low'?1:1.65)
    scale=clamp(Math.min(dpr,Math.sqrt(limit/(innerWidth*innerHeight))),.48,1.9)
    world.resize(innerWidth,innerHeight,scale)
  }
  function photo(desktop=false){
    // Re-render a desktop wallpaper at native resolution instead of enlarging pixels.
    const aspect=camera.aspect
    const framing=desktop?clamp(aspect,1.4,2.36):aspect
    const h=desktop?Math.max(1080,Math.ceil(1920/framing)):view.height
    const w=desktop?Math.max(1920,Math.ceil(h*framing)):view.width
    const c=canvas(w,h)
    const visible=world.avatar.root.visible
    try {
      if(desktop)world.avatar.root.visible=false
      if(desktop)world.resize(w,h,1)
      world.render()
      c.getContext('2d').drawImage(view,0,0)
    } finally {
      world.avatar.root.visible=visible
      if(desktop)resize()
    }
    return c
  }
  function wallpaper(){
    const c=photo()
    c.toBlob(blob=>{
      const a=document.createElement('a')
      a.download='Circuit City — '+boardAt(pilot.x,pilot.z).name+'.png'
      a.href=URL.createObjectURL(blob);a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),10000)
    },'image/png')
  }
  function onPreview(payload){
    if(!payload){previewList=[];world.preview=null;return}
    if(payload.stage==='analysis'||payload.stage==='approved')previewList=[]
    const at=previewList.length?previewList.at(-1).at+1.45:clock
    previewList.push({...payload,at,station:pilot.station})
  }
  const studio=createStudio({
    host:document.querySelector('#studio'),
    capture:async()=>photo(true),
    location:()=>boardAt(pilot.x,pilot.z).station,
    getDepartures:()=>schedule(time,pilot.station),
    onPreview,
    onApply:palette=>{
      world.applied=palette
      world.apply(palette,pilot.x,pilot.eye-1.64,pilot.z,time,initial||settings.reduce)
      if(!initial)audio.cue('wave')
      if(!initial)ui.notice(palette?'Theme applied across the city':'Original lighting restored')
    },
    onClose:()=>{
      input.stop()
      ui.mode(hidden?'hidden':'walk')
      if(!restoreFocus('studio'))view.focus({preventScroll:true})
    }
  })
  api.studio=studio
  initial=false
  function openStudio(kind){
    if(pilot.riding)return
    if(mode==='settings')setMode('walk')
    openers.set('studio',document.activeElement)
    input.stop();hidden=false;ui.mode('studio')
    studio.open(kind)
  }
  function arrive(i=0) {
    if(i<boards.length)pilot.spawn(i)
    else visit(pilot,places.find(p=>p.district===i),camera.aspect)
    setMode('walk')
    spot=nearby(pilot);ui.notice(allBoards[i].station+'  ·  '+allBoards[i].hardware,2400)
  }
  function interact(place){
    if(place.cmd==='lift'){
      const up=!pilot.upstairs
      input.stop()
      if(settings.reduce){pilot.lift(up);spot=nearby(pilot);return}
      lift={up,start:clock,changed:false}
      ui.el('.cc-lift b').textContent=up?'12   /   SKY GALLERY':'G   /   LOBBY'
      setMode('lift')
      return
    }
    if(!place.seconds){openStudio(place.cmd);return}
    if(action?.place===place&&action.end>time)return
    if(engage(world,place,time)===false)return
    action={place,start:time,end:time+place.seconds,direct:hasSequence(place.cmd),x:pilot.x,z:pilot.z,yaw:pilot.yaw,pitch:pilot.pitch}
    if(action.direct)pilot.speedX=pilot.speedZ=0
    audio.cue(place.cmd==='halo'?'petals':place.cmd)
    if(!audio.enabled&&place.cmd==='sound')ui.notice('Turn on sound to hear the test')
  }
  function showMap(){
    if(pilot.riding){pilot.spawn(pilot.station)}
    before=mode==='home'?'home':'walk'
    map={angle:.09,height:1.187,zoom:1}
    setMode('map')
  }
  function orbit(dx,dy){
    map.angle-=dx*.0043;map.height=clamp(map.height+dy*.004,.54,1.55)
  }
  function zoom(r){
    if(mode==='walk'){follow.zoomBy(r);return}
    map.zoom=clamp(map.zoom*r,.58,1.45)
  }
  function pick(x,y){
    if(mode!=='walk'||pilot.riding||studio.isOpen())return
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
    for(const [i,[u,v]] of world.callPoints.entries()){
      if(Math.hypot(u-pilot.x,v-pilot.z)<12&&ray.ray.distanceToPoint(V(u,1.53,v))<1.1){
        ride.open(mode,time,i);return
      }
    }
    if(world.reception&&ray.intersectObject(world.reception,false).some(h=>h.distance<8)){
      interact(places.find(p=>p.cmd==='lift'));return
    }
    const podium=world.areas[3].dispatchButton
    if(podium&&ray.intersectObject(podium,true).some(h=>h.distance<15)){
      interact(places.find(p=>p.cmd==='compute'));return
    }
    if(spot?.seconds&&spot.cmd!=='compute'){
      const b=allBoards[spot.district],[u,v,w]=spot.look
      if(ray.ray.distanceToPoint(V(b.x+u,v,b.z+w))<(spot.cmd==='petals'?5:3.5)){interact(spot);return}
    }
    const tower=ray.intersectObject(world.tower.mesh,false)[0]
    if(tower&&tower.distance<95){openStudio('theme');return}
    if(pilot.atPlatform&&ray.intersectObjects(world.trains.map(t=>t.root),true).some(h=>h.distance<32)){
      command('use');return
    }
    for(const site of world.sites||[]){
      const hit=ray.intersectObjects([site.face,site.door],false)[0]
      if(hit&&hit.distance<48){openStudio(site.cmd);return}
    }
  }
  function command(cmd){
    if(interrupted&&!(mode==='movie'&&cmd==='back'))return
    if(action?.direct&&cmd!=='audio'&&cmd!=='hide'&&cmd!=='screen'&&cmd!=='photo'){
      action.direct=false
      if(cmd==='back')return
    }
    if(cmd==='audio'||cmd==='soundCab'||cmd==='soundSettings'){
      audio.toggle();save(settings)
      return
    }
    if(cmd==='nextTrack'){audio.skip();return}
    if(['enter','skip','visit','part','cab','guide','map','board'].includes(cmd)||/^go[0-6]$/.test(cmd))audio.enter()
    if(mode==='phone'||mode==='cab'){
      if(mode==='cab'&&cmd==='photo'){wallpaper();return}
      ride.command(cmd);return
    }
    if(cmd==='cab'&&['walk','home'].includes(mode)){
      if(!pilot.riding)ride.open(mode,time)
      return
    }
    if(cmd==='screen'){
      try{
        const p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
        p?.catch(()=>ui.notice('Full screen is unavailable'))
      }catch{ui.notice('Full screen is unavailable')}
      return
    }
    if(mode==='board'){
      if(cmd==='back'||cmd==='board')setMode(boardFrom,true)
      if(cmd==='part'){
        inspector.fly(pilot)
        setMode('walk')
        ui.notice(inspector.part.place+'  ·  '+inspector.part.id+'  /  '+inspector.part.mark)
      }
      return
    }
    if(cmd==='board'){
      boardFrom=mode
      setMode('board')
      inspector.open(pilot)
      return
    }
    if(cmd==='back'){
      if(studio.isOpen()){studio.close();return}
      if(mode==='dive'){arrive();return}
      if(mode==='movie'){
        const current=++screening
        const restore=()=>{
          if(current===screening&&mode==='home')ui.btn('movie').focus({preventScroll:true})
        }
        ui.video.pause()
        // A native fullscreen video owns a separate entry in the browser's
        // top layer. Pop just that entry, leaving full-screen play untouched.
        const exit=document.fullscreenElement===ui.video?document.exitFullscreen():null
        player.close()
        if(interrupted)return
        audio.play();setMode('home')
        restore()
        if(exit)exit.then(restore,restore)
        return
      }
      if(mode==='walk'){
        if(hidden){hidden=false;ui.mode('walk');return}
        setMode('settings');return
      }
      if(mode==='settings'){setMode('walk',true);return}
      if(mode==='map'){setMode(before,true);return}
      if(mode==='guide'){setMode(guideFrom,true);return}
      return
    }
    if(cmd==='enter'){
      if(settings.reduce){arrive();return}
      // Land between departures, with a clear view of the tower.
      pilot.spawn(0)
      time+=mod(11.7-diveDuration-time,STEP)
      diveTime=0;setMode('dive');return
    }
    if(cmd==='skip'){arrive();return}
    if(cmd==='home'){pilot.spawn(0);setMode('home');ui.btn('enter').focus({preventScroll:true});return}
    if(cmd==='guide'){
      if(pilot.riding)pilot.spawn(pilot.station)
      guideFrom=mode
      setMode('guide')
      guide.open(pilot);return
    }
    if(mode==='guide'){
      if(cmd==='visit'){
        visit(pilot,guide.place,camera.aspect);spot=guide.place
        setMode('walk')
        if(camera.aspect>.8)ui.notice(spot.name+'  ·  '+allBoards[spot.district].name,2150)
      }
      if(cmd==='nextSite'||cmd==='prevSite')guide.step(cmd==='nextSite'?1:-1)
      if(/^site[0-9]+$/.test(cmd))guide.show(Number(cmd.slice(4)))
      return
    }
    if(cmd==='map'){showMap();return}
    if(cmd==='plus'||cmd==='minus'){zoom(cmd==='plus'?.82:1.22);return}
    if(/^go[0-6]$/.test(cmd)){arrive(Number(cmd.at(-1)));return}
    if(cmd==='movie'){
      audio.stop();setMode('movie')
      const current=++screening
      player.showModal()
      if(!ui.video.src)ui.video.src=filmURL
      ui.video.currentTime=0
      ui.video.focus({preventScroll:true})
      ui.video.play().catch(e=>{
        if(current===screening&&e.name!=='AbortError'&&e.name!=='NotAllowedError')filmError()
      })
      return
    }
    if(cmd==='reset'){arrive(pilot.station);return}
    if(cmd==='flight'){
      if(!pilot.toggleFlight())return
      input.stop();view.focus({preventScroll:true});ui.notice(pilot.fly?'Flight mode · Look to steer':'Back on foot')
      return
    }
    if(cmd==='settings'){setMode('settings');return}
    if(cmd==='hide'){hidden=!hidden;ui.mode(hidden?'hidden':'walk');return}
    if(cmd==='seat'||cmd==='perspective'){
      if(pilot.onRide)pilot.cycleCamera()
      else if(mode==='walk'&&!pilot.fly){
        settings.third=!settings.third;save(settings);perspective()
        view.focus({preventScroll:true})
      }
      return
    }
    if(cmd==='photo'){
      if(mode==='settings')setMode('walk')
      wallpaper();return
    }
    if(cmd==='use'){
      if(spot&&!pilot.riding){interact(spot);return}
      const result=pilot.board(time)
      if(result==='away')ui.notice('Go to a platform to ride · R to return')
      if(result==='go')ui.notice('On board · Change view with B')
      if(result==='wait')ui.notice('Next tram reserved · Fast-forwarding')
      if(result==='cancel')ui.notice('Waiting cancelled')
      return
    }
    if(['theme','clinic','workshop'].includes(cmd))openStudio(cmd)
  }
  ui.command=command
  function setting(id,key){
    const e=ui.el('#'+id)
    if(e.type==='checkbox')e.checked=settings[key]
    else e.value=settings[key]
    e.addEventListener(e.type==='range'?'input':'change',()=>{
      settings[key]=e.type==='checkbox'?e.checked:e.type==='range'?Number(e.value):e.value
      save(settings)
      if(key==='music'||key==='ambience')audio.mix()
      if(key==='quality'){
        level=settings.quality==='auto'?(innerWidth<800?'medium':'high'):settings.quality
        world.quality=level;world.light.key.castShadow=level!=='low'
        renderer.shadowMap.enabled=level!=='low'
        resize()
      }
    })
  }
  setting('reduceMotion','reduce');setting('sensitivity','sensitivity');setting('graphics','quality')
  setting('music','music');setting('ambience','ambience')
  ui.video.addEventListener('ended',()=>{if(mode==='movie')command('back')})
  ui.el('#tech').textContent=(renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2')+'  /  Three.js r'+T.REVISION
  document.addEventListener('fullscreenchange',()=>ui.toggleIcon('screen',document.fullscreenElement?'reduce':'expand',document.fullscreenElement?'Exit full screen':'Full screen'))
  window.addEventListener('resize',resize)
  document.addEventListener('visibilitychange',()=>{
    if(interrupted)return
    if(document.hidden)audio.stop()
    else if(mode!=='movie')audio.play()
  })
  function frame(dt){
    let motion
    const paused=mode==='settings'||mode==='movie'||mode==='phone'
    if(paused)return
    if(mode==='board'){
      const pose=inspector.draw()
      // Freeze the world clock, especially if inspecting while on a train.
      if(pose&&inspector.live){
        setLens(camera,pose)
        world.tick(time);world.render()
      }
      return
    }
    clock+=dt
    const fastForward=pilot.wait!==null&&!settings.reduce
    time+=dt*(fastForward?3.5:1)
    if(mode==='cab'){
      input.read(dt)
      setLens(camera,ride.frame(dt,time))
    }
    if(mode==='lift'){
      const t=clock-lift.start
      if(!lift.changed&&t>=.34){
        pilot.lift(lift.up)
        lift.changed=true
        setLens(camera,pilot.view(time))
      }
      if(t>=.94){lift=null;setMode('walk')}
    }
    if(mode==='walk'&&!studio.isOpen()){
      if(pilot.ride(time)==='arrive')ui.notice('Arrived at '+boards[pilot.station].station)
      pilot.walk(dt,input.read(dt),settings.reduce,settings.third)
      spot=nearby(pilot)
    }
    if(mode==='dive'){
      diveTime+=dt
      const f=clamp(diveTime/diveDuration)
      const end=f>.60?follow.update(pilot,dt,time,camera.aspect,settings.third,true).view:null
      const prior=camera.position.y
      setLens(camera,dive(f,camera.aspect,end))
      if(signalProgress(prior)<1&&signalProgress(camera.position.y)>=1)audio.ignite()
      ui.descent(f)
      ui.host.style.setProperty('--dive',100*f+'%')
      if(f>=1)arrive()
    }
    if(mode==='guide')setLens(camera,guide.pose(camera))
    if(mode==='home'){
      setLens(camera,opening(camera,settings.reduce?0:clock))
      if(!settings.reduce)world.idleSignal=mod(clock,7.3)/3.38
    }
    if(mode==='map'){
      setLens(camera,mapLens(camera,map))
      floatLabels(camera,mapTags)
    }
    if(mode==='walk'){
      if(action?.direct&&(time>=action.end||studio.isOpen()||pilot.fly||pilot.riding||
        Math.hypot(pilot.x-action.x,pilot.z-action.z)>.04||Math.abs(pilot.yaw-action.yaw)+Math.abs(pilot.pitch-action.pitch)>.012))action.direct=false
      if(action?.direct||pilot.fly||pilot.onRide||studio.isOpen()){
        follow.hide()
        setLens(camera,action?.direct?sequence(action.place.cmd,time-action.start,settings.reduce,camera.aspect):pilot.view(time))
      }else{
        const state=follow.update(pilot,dt,time,camera.aspect,settings.third,settings.reduce)
        setLens(camera,state.view)
        motion=state.motion
      }
      const progress=spot&&action?.place===spot&&action.end>time?Math.max(1,Math.round((time-action.start)/spot.seconds*100)):0
      if(!studio.isOpen())ui.status(pilot,time,spot,progress)
    }
    if(mode!=='cab')ride.traffic(dt,time)
    if(world.avatar.root.visible){
      const pack=world.avatar.pack
      pack.glow.value=1+audio.intensity()*.7
      pack.update(time)
    }
    while(previewList[0]?.at<=clock)world.preview=previewList.shift()
    world.tick(time);world.render()
    if(audio.enabled){
      const {x,y,z}=camera.position,forward=camera.getWorldDirection(V())
      audio.update(time,{x,y,z,yaw:Math.atan2(-forward.x,-forward.z),inside:mode==='cab'||pilot.onRide,flying:mode==='walk'&&pilot.fly},motion,fastForward)
    }
  }
  resize()
  setMode('home')
  if(!options.qa){
    let last=0,perf=0,n=0,checkAfter=1.75
    const loop=now=>{
      frameId=requestAnimationFrame(loop)
      const elapsed=last?Math.max(0,(now-last)/1000):0
      last=now
      if(document.hidden)return
      frame(Math.min(.1,elapsed))
      if(clock>checkAfter&&elapsed>0&&!['settings','movie','board','phone'].includes(mode)&&settings.quality==='auto'&&level!=='low'){
        perf+=Math.min(.4,elapsed);n++
        if(perf>3){
          const fps=n/perf
          if(fps<30){
            level=level==='high'?'medium':'low'
            world.quality=level;world.light.key.castShadow=level!=='low'
            renderer.shadowMap.enabled=level!=='low'
            resize()
          }
          checkAfter=clock+2;n=0;perf=0
        }
      }
    }
    api.stop=()=>cancelAnimationFrame(frameId)
    loop(performance.now())
  }
  return api
}
