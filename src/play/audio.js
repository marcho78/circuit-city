import {boardAt,boards,clamp,smooth,mod,STEP} from '../world/layout.js'

const tracks=[['Night Relay',0],['Gold Line',118],['Afterglow',220]]
const assets={footsteps:'wav',station:'webm',motor:'webm'}
const effects={compute:.67,petals:1.8,light:1.3,sound:.68,wave:.88,pickup:.75,latch:1.4,orbit:2,vision:4.7}
const base=(import.meta.env?.BASE_URL||'/')+'audio/'
// The train arrives 16 seconds into a single 28-second recording.
export const stationOffset=time=>mod(time+16,STEP)
export const stationDrift=(elapsed,time)=>mod(elapsed-stationOffset(time)+STEP/2,STEP)-STEP/2

// Use the listener's position instead of the active district name. A bridge
// can hear both shores. The station and turbine follow the listener's ears.
export function soundscape({x,y,z,yaw=0,inside=false,flying=false},fans=[]){
  const air=smooth(7,88,y),street=(1-air)*(inside?.28:1)
  const near=(a,b,d)=>1-smooth(a,b,d)
  const pan=(dx,dz)=>.76*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(8,Math.hypot(dx,dz))
  const id=boardAt(x,z).id
  let d=Infinity,stationPan=0,fan=0,fanPan=0
  for(const b of boards){
    const dx=clamp(x,b.x-22,b.x+22)-x,dz=b.z-z
    const dist=Math.hypot(dx,dz,y-6)
    if(dist<d){d=dist;stationPan=pan(dx,dz)}
  }
  for(const f of fans){
    const dx=f.x-x,dz=f.z-z
    const level=near(11,68,Math.hypot(dx,dz,(f.y-y)*.67))
    if(level>fan){fan=level;fanPan=pan(dx,dz)}
  }
  const harbor=near(62,162,Math.hypot(x-360,z+288))
  const garden=near(73,163,Math.hypot(x-360,z))
  return {
    avenue:[street*(.35-.105*garden-.1*harbor)],
    station:[near(6,68,d)*street*6.1,stationPan],
    fan:[street*(.45*fan+(['dgx','halo'].includes(id)?.16:0)),fanPan],
    wind:[.058+.24*air+(flying?.11:0)+(id==='orbit'?.12*street:0)],
    garden:[street*.33*garden],
    water:[street*.91*harbor],
  }
}

export function audioEngine(settings,world,notify=()=>{}){
  let context,master,city,music,radio,meter,active=false,unlocked=false
  const spectrum=new Uint8Array(12)
  let current=0,lastFoot=-1,step=0,latest=null,request=0,skipTimer
  let motorGain=0,motorRate=1,latestScene,stationTime=0,stationStart=0
  const loops={},buffers=new Map(),fans=[],transients=new Set()
  const volume=(param,value,seconds=.09)=>{
    param.setTargetAtTime(value,context.currentTime,seconds)
  }
  function bus(parent,level=0){
    const node=context.createGain()
    node.gain.value=level;node.connect(parent)
    return node
  }
  function buffer(id){
    if(!buffers.has(id)){
      const ext=assets[id]||(Object.hasOwn(effects,id)?'webm':'mp3')
      buffers.set(id,fetch(base+id+'.'+ext).then(r=>{
        if(!r.ok)throw Error(r.status)
        return r.arrayBuffer()
      }).then(b=>context.decodeAudioData(b)).catch(()=>{buffers.delete(id);return null}))
    }
    return buffers.get(id)
  }
  function voice(sample,output,gain,pan=0){
    const node=context.createBufferSource(),level=bus(output,gain)
    const panner=context.createStereoPanner()
    node.buffer=sample;panner.pan.value=pan
    node.connect(panner);panner.connect(level)
    node.onended=()=>{transients.delete(node);node.disconnect();panner.disconnect();level.disconnect()}
    return {node,level,panner}
  }
  function loop(id,sample){
    if(!sample)return
    const q=loops[id]=voice(sample,city,0)
    q.node.loop=true
    let offset=0
    if(id==='station'){
      offset=stationOffset(stationTime)
      stationStart=context.currentTime-offset
    }
    q.node.start(0,offset%sample.duration)
    applyScene()
  }
  function applyScene(){
    if(!latestScene)return
    for(const [id,[gain,pan=0]] of Object.entries(latestScene)){
      const q=loops[id]
      if(!q)continue
      volume(q.level.gain,gain,.24)
      volume(q.panner.pan,pan,.13)
    }
    const motor=loops.motor
    if(motor){
      volume(motor.level.gain,motorGain)
      volume(motor.node.playbackRate,motorRate)
    }
  }
  function mix(){
    if(!context)return
    volume(city.gain,settings.ambience,.031)
    volume(music.gain,settings.music*(latest?.48:.91),latest?.092:.27)
  }
  function announce(){notify({enabled:active,track:tracks[current][0]})}
  function init(){
    const Engine=window.AudioContext||window.webkitAudioContext
    if(!Engine)return false
    context=new Engine({latencyHint:'interactive'})
    const limiter=context.createDynamicsCompressor()
    limiter.threshold.value=-5;limiter.knee.value=5;limiter.ratio.value=12
    limiter.attack.value=.005;limiter.release.value=.22
    limiter.connect(context.destination)
    master=bus(limiter,0);city=bus(master);music=bus(master)
    radio=new Audio()
    radio.loop=true;radio.src=base+'city-radio.mp3'
    context.createMediaElementSource(radio).connect(music)
    radio.addEventListener('timeupdate',()=>{
      if(skipTimer)return
      const i=tracks.findLastIndex(([,start])=>radio.currentTime>=start)
      if(i>=0&&current!==i){current=i;announce()}
    })
    meter=context.createAnalyser()
    meter.fftSize=1024;meter.smoothingTimeConstant=.72
    meter.minDecibels=-72;meter.maxDecibels=-9
    music.connect(meter)
    for(const {spin} of world.fans){
      const p=spin.getWorldPosition(spin.position.clone())
      p.y/=1-.915*(world.hardware||0)
      fans.push(p)
    }
    for(const id of ['avenue','wind','station','water','fan','garden','motor']){
      buffer(id).then(sample=>loop(id,sample))
    }
    buffer('footsteps')
    buffer('wave')
    mix()
    return true
  }
  function start(){
    if(!settings.sound||document.hidden)return
    if(!context&&!init())return
    unlocked=active=true
    context.resume().catch(()=>{})
    radio.play().catch(()=>{})
    volume(master.gain,.93,.14);announce()
  }
  function quiet(){
    request++
    if(latest){latest.node.stop();latest=null;mix()}
    motorGain=0
    if(loops.motor)volume(loops.motor.level.gain,0,.035)
  }
  function stop(){
    if(!context)return
    active=false;quiet()
    for(const node of transients)node.stop()
    transients.clear()
    lastFoot=-1
    radio.pause()
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.value=0
    context.suspend().catch(()=>{})
  }
  function skip(){
    if(!active)return
    clearTimeout(skipTimer)
    current=(current+1)%tracks.length
    announce()
    volume(music.gain,0,.03)
    skipTimer=setTimeout(()=>{
      radio.currentTime=tracks[current][1]+(current===0?0:3.8)
      skipTimer=null
      mix()
    },125)
  }
  function footfall(speed,phase,floor){
    if(speed<.33||phase==null){lastFoot=-1;return}
    const half=Math.floor(mod(phase+.028,1)*2)
    if(lastFoot===half)return
    lastFoot=half
    const ix=(step++*5+Math.floor(step/8)*2)%8
    const at=context.currentTime
    buffer('footsteps').then(sample=>{
      // Discard stale steps if the first download runs behind the player.
      if(!sample||!active||context.currentTime-at>.09||lastFoot!==half)return
      const q=voice(sample,city,.45+.26*clamp(speed/6),half?.15:-.15)
      q.node.playbackRate.value=(floor>2?1.055:.95)+.02*(ix%4)
      transients.add(q.node)
      q.node.start(0,ix*.25,.249)
    })
  }
  return {
    get enabled(){return active},
    get track(){return tracks[current][0]},
    intensity(){
      if(!active||!settings.music||settings.reduce)return 0
      meter.getByteFrequencyData(spectrum)
      return Math.pow((spectrum[1]+spectrum[2]+spectrum[3])/765,3)
    },
    enter(){if(!active)start()},
    play(){if(unlocked)start()},
    toggle(){settings.sound=!active;if(active){stop();announce()}else start();return active},
    stop,quiet,mix,skip,
    async ignite(){
      if(!active)return
      const n=request,sample=await buffer('wave')
      if(!sample||!active||n!==request||!world.arriving)return
      const q=voice(sample,city,.79)
      transients.add(q.node)
      q.node.start(0,0,5)
    },
    motor(speed,gain=1){
      if(!active)return
      motorGain=speed>.1?gain*(1.85+4.7*clamp(speed/15)):0
      motorRate=clamp(.68+.054*speed,.68,1.75)
    },
    async cue(id){
      if(!active||!Object.hasOwn(effects,id))return
      const n=++request,sample=await buffer(id)
      if(!sample||!active||request!==n)return
      latest?.node.stop()
      const q=latest=voice(sample,city,effects[id])
      q.node.addEventListener('ended',()=>{if(q===latest){latest=null;mix()}})
      q.node.start();mix()
    },
    update(time,listener,motion,fastForward=false){
      if(!active)return
      stationTime=time
      latestScene=soundscape(listener,fans)
      // Never pitch up or repeatedly restart a tram while skipping the wait.
      // At normal speed crossfade to a fresh playhead after a pause or skip.
      if(fastForward)latestScene.station[0]*=.12
      const q=loops.station
      if(q&&!fastForward&&Math.abs(stationDrift(context.currentTime-stationStart,time))>.44){
        volume(q.level.gain,0,.045)
        q.node.stop(context.currentTime+.27)
        loop('station',q.node.buffer)
      }
      applyScene()
      footfall(motion?.speed??0,motion?.phase,motion?.floor)
    }
  }
}
