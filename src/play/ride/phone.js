import {icon} from '../icons.js'
import {cabStops,cabRoute} from '../../world/cab/route.js'
import {nearestCabStop,itinerary,stopDistrict,stopCode,movingLens,placeAtCurb,curb,arrivalLens,emptyCab} from './journey.js'
import {clamp,random,smooth} from '../../world/layout.js'
import '../../styles/phone.css'

const choices=cabStops.map((s,i)=>'<option value="'+i+'">'+s.name+'</option>').join('')
const square=(cmd,ico,label)=>'<button class="cc-square" data-cmd="'+cmd+'" aria-label="'+label+'" title="'+label+'">'+icon(ico,19)+'</button>'
const pin=(kind,label)=>`<label class="cb-address ${kind}"><b></b><span><small>${label} · <em></em></small><select aria-label="${label}">${choices}</select></span>${icon('arrow',18)}</label>`
// The illustration is a Cycles render of the same model that arrives.
const car=`<img alt="" width="100" height="50" src="${import.meta.env.BASE_URL}models/cab.webp">`
export function phoneLayout(){
  return `<section class="cc-phone" role="dialog" aria-label="Cybercab phone" aria-modal="true">
    <button class="cb-shade" data-cmd="back" tabindex="-1" aria-label="Dismiss phone"></button>
    <div class="cb-handset">
      <div class="cb-os"><time>19:42</time><i></i><span><svg viewBox="0 0 48 12" width="48" height="12" fill="currentColor"><path d="M1 8h2v3H1zm4-2h2v5H5zm4-2h2v7h-2zm4-2h2v9h-2z"/><rect x="24" y="1.8" width="20" height="9" rx="2" fill="none" stroke="currentColor"/><rect x="26" y="3.5" width="14" height="5.5" rx="1"/><path d="M46 4h1v4h-1z"/></svg></span></div>
      <header><div><small>Gold Loop</small><h2>Cybercab</h2></div>${square('back','closer','Close phone')}</header>
      <div class="cb-route"><canvas width="700" height="368" aria-label="Six stops linked clockwise from Omarchy City to Autonomy Bay"></canvas></div>
      <div class="cb-form">
        ${pin('cb-from','Pickup')}
        ${pin('cb-to','Destination')}
        <button data-cmd="swap" aria-label="Swap stops" title="Swap stops">${icon('swap',17)}</button>
      </div>
      <div class="cb-spec">${car}<label>
        <select aria-label="Number of passengers">
          <option value="1">1 passenger</option><option value="2" selected>2 passengers</option>
        </select>${icon('arrow',16)}<small>Electric · Driverless</small>
      </label><strong></strong></div>
      <p class="cb-explain"></p>
      <button data-cmd="call" class="cc-gold">${icon('cab',23)}<span>Call Cybercab</span>${icon('arrow',19)}</button>
      <div class="cb-gesture"></div>
    </div>
  </section>
  <section class="cc-trip" aria-label="Cybercab ride">
    <header><div class="cb-line">${icon('cab',23)}<span><small>Gold Loop · Cybercab</small><b></b></span></div>
    <div>${square('soundCab','mute','Turn on sound')}${square('photo','camera','Save photo')}${square('back','closer','Close ride')}</div></header>
    <footer>
      <div class="cb-progress"><small></small><b role="status" tabindex="-1"></b><i></i></div>
      <div class="cb-actions">
        <button class="cc-action" data-cmd="seat">${icon('eye',19)}<span></span><kbd>B</kbd></button>
        <button class="cc-action" data-cmd="endCab">${icon('arrow',19)}Skip ride</button>
        <button class="cc-gold" data-cmd="use">${icon('cab',21)}<span></span><kbd>E</kbd></button>
      </div>
    </footer>
    <div class="cb-cut"></div>
  </section>`
}
function paintMap(canvas,trip){
  const g=canvas.getContext('2d'),rng=random(71477)
  g.save();g.scale(2,2)
  g.fillStyle='#0c1821';g.fillRect(0,0,350,184)
  g.fillStyle='#172936'
  for(let y=0;y<14;y++)for(let x=0;x<26;x++){
    const dx=x*15-15,dy=y*14-5
    if(dy>62&&dy<118&&dx>38&&dx<293)continue
    if(rng()<.77)g.fillRect(dx,dy,5+rng()*7,6+rng()*4)
  }
  g.fillStyle='#132431';g.fillRect(0,75,350,32)
  for(let i=0;i<5;i++){
    g.strokeStyle='#304350';g.lineWidth=.4
    g.beginPath();g.moveTo(0,80+i*4);g.lineTo(128,80+i*4);g.lineTo(140,92+i*4);g.lineTo(350,92+i*4);g.stroke()
  }
  const project=({x,z})=>[175+x*1.37,92+(z-121.375)*.637]
  g.textAlign='center';g.textBaseline='middle'
  g.font='500 10px "IBM Plex Mono"';g.fillStyle='#afc8cf'
  g.fillText('O M A R C H Y   C I T Y',175,16)
  g.fillText('A U T O N O M Y   B A Y',175,169)
  g.strokeStyle='#536471';g.lineWidth=3.4
  g.beginPath();g.roundRect(32.52,43.8,284.96,96.4,11);g.stroke()
  g.strokeStyle='#ffce56';g.lineWidth=3.4;g.lineCap='round';g.lineJoin='round'
  g.beginPath()
  for(let j=0;j<=350;j++)g.lineTo(...project(cabRoute(trip.path.start+trip.path.length*j/350)))
  g.stroke()
  const v=cabRoute(trip.path.start+trip.path.length*.48),[mx,my]=project(v)
  g.save();g.translate(mx,my);g.rotate(-v.angle)
  g.beginPath();g.moveTo(-4,-5);g.lineTo(2,0);g.lineTo(-4,5)
  g.strokeStyle='#fff3c1';g.lineWidth=2.5;g.stroke();g.restore()
  for(const [i,p] of cabStops.entries()){
    const [x,y]=project(p),sel=i===trip.i||i===trip.j
    const col=i===trip.i?'#80f7d8':i===trip.j?'#ffcb48':'#acbbbf'
    g.fillStyle='#0c1419';g.lineWidth=sel?3:1.65;g.strokeStyle=col
    g.beginPath()
    if(i===trip.j)g.roundRect(x-6,y-6,12,12,2)
    else g.arc(x,y,sel?6.5:4.25,0,Math.PI*2)
    g.fill();g.stroke()
    if(sel){g.fillStyle=col;g.beginPath();g.arc(x,y,1.7,0,Math.PI*2);g.fill()}
    g.font=(sel?'700':'500')+' 11.6px "Space Grotesk"'
    g.strokeStyle='#09151f';g.lineWidth=3
    g.strokeText(p.name,x,y+(i<3?20:-19),83)
    g.fillStyle=col;g.fillText(p.name,x,y+(i<3?20:-19),83)
  }
  g.restore()
}

export function rideController(ui,world,pilot,audio,settings,setMode){
  const phone=ui.el('.cc-phone'),panel=ui.el('.cc-trip')
  const get=s=>panel.querySelector(s)
  const from=phone.querySelector('.cb-from select'),to=phone.querySelector('.cb-to select')
  const close=get('[data-cmd=back]'),act=get('[data-cmd=use]'),cam=get('[data-cmd=seat]'),skip=get('[data-cmd=endCab]')
  const current=get('.cb-progress'),status=current.querySelector('b'),cut=get('.cb-cut')
  const car=world.cab
  let plan,phase='idle',elapsed=0,viewpoint=0,yaw=0,pitch=0,state,lastKey,source='walk'
  const partySelect=phone.querySelector('.cb-spec select')
  const names=['Passenger seat','Both seats','Follow cab','Front view']
  let party=2
  let leaving=null,inside=0,entryPose=null
  pilot.vehicleAt=(x,z)=>leaving?.contains(x,z)
  function updateRequest(start,end){
    from.value=String(start);to.value=String(end)
    plan=itinerary(start,end)
    const d=Math.round(plan.duration)
    const distance=Math.round(Math.hypot(pilot.x-cabStops[start].x,pilot.z-cabStops[start].z))
    const here=source==='walk'&&distance<=9&&!pilot.fly
    phone.querySelector('.cb-from em').textContent=stopDistrict(start)
    phone.querySelector('.cb-to em').textContent=stopDistrict(end)
    phone.querySelector('.cb-spec strong').textContent=d<60?d+' sec':Math.floor(d/60)+'m '+d%60+'s'
    phone.querySelector('.cb-explain').textContent=here?'Your cab will pull up at this curb.':source==='walk'?'Meet your cab at '+stopCode(start)+' · '+distance+' m away':'Meet your cab in '+stopDistrict(start)+'.'
    phone.querySelector('[data-cmd=call] span').textContent=here?'Call Cybercab':'Go to pickup & call'
    paintMap(phone.querySelector('canvas'),plan)
  }
  from.onchange=()=>{
    const i=Number(from.value),j=Number(to.value)
    updateRequest(i,i===j?plan.i:j)
  }
  to.onchange=()=>{
    const j=Number(to.value),i=Number(from.value)
    updateRequest(i===j?plan.j:i,j)
  }
  const map=phone.querySelector('canvas')
  map.addEventListener('click',e=>{
    const r=map.getBoundingClientRect()
    const u=((e.clientX-r.left)/r.width*350-175)/1.37,v=((e.clientY-r.top)/r.height*184-92)/.637+121.375
    const j=nearestCabStop(u,v),q=cabStops[j]
    if(j!==plan.i&&Math.abs(q.x-u)<32&&Math.abs(q.z-v)<45)updateRequest(plan.i,j)
  })
  function open(mode,time,stop=null){
    source=mode
    const i=stop??(mode==='home'?1:nearestCabStop(pilot.x,pilot.z))
    updateRequest(i,i<3?4:1)
    phase='phone'
    phone.querySelector('time').textContent='19:'+String((42+Math.floor(time/60))%60).padStart(2,'0')
    setMode('phone')
    phone.querySelector('[data-cmd=call]').focus({preventScroll:true})
  }
  function command(cmd){
    if(phase==='phone'){
      if(cmd==='back'||cmd==='cab'){phase='idle';setMode(source,true);return}
      if(cmd==='swap')updateRequest(plan.j,plan.i)
      if(cmd==='call'){
        party=partySelect.value==='1'?1:2
        get('.cb-line small').textContent='Cybercab · '+(party===2?'2 passengers':'1 passenger')
        leaving=null
        elapsed=0;phase='approach';state=plan.pickup(0)
        yaw=pitch=viewpoint=inside=0;lastKey=entryPose=null
        car.root.visible=true
        placeAtCurb(pilot,plan.i)
        audio.cue('pickup')
        ui.toggleIcon('soundCab',audio.enabled?'sound':'mute',audio.enabled?'Mute sound':'Turn on sound')
        setMode('cab');refresh()
      }
      return
    }
    if(cmd==='back'||cmd==='cab'){
      // A cancelled pickup leaves the passenger on the same curb. Once
      // aboard, never strand the player between boards or inside a vehicle.
      finish(phase==='ride'||phase==='arrived'?plan.j:plan.i)
    }else if(cmd==='use'&&phase==='ready'){
      entryPose=arrivalLens(plan.i,elapsed,plan.approach.duration,world.camera.aspect,yaw,pitch,inside)
      elapsed=0;phase='ride';state=plan.travel(0)
      yaw=pitch=viewpoint=inside=0;audio.cue('latch');refresh()
    }else if(cmd==='seat'&&phase==='ready'){
      viewpoint=1-viewpoint
      if(settings.reduce)inside=viewpoint
      refresh()
    }else if(cmd==='seat'&&phase==='ride'){
      viewpoint=(viewpoint+1)%names.length;yaw=pitch=0;refresh()
    }else if(cmd==='endCab'&&phase==='ride'){
      elapsed=Math.max(elapsed,plan.duration-1.45)
      viewpoint=2;yaw=pitch=0
    }else if(cmd==='use'&&phase==='arrived')finish(plan.j)
    else if(cmd==='hide'){
      panel.classList.toggle('is-hidden')
      focusTrip()
    }
  }
  function finish(i){
    audio.quiet()
    placeAtCurb(pilot,i)
    leaving=phase==='arrived'||phase==='ready'?emptyCab(i):null
    car.root.visible=!!leaving
    panel.classList.remove('is-hidden')
    world.inCab=false;phase='idle'
    setMode('walk')
    ui.notice(cabStops[i].name+'  ·  '+stopDistrict(i))
  }
  function traffic(dt,time){
    if(!leaving)return
    const q=leaving.advance(dt,pilot)
    const {x,z}=cabRoute(q.s)
    const d=Math.hypot(world.camera.position.x-x,world.camera.position.z-z,world.camera.position.y)
    car.root.visible=d<198
    if(car.root.visible)car.update({...q,time})
    if(d<22||audio.enabled)audio.motor(q.speed,1-smooth(4,22,d))
  }
  function focusTrip(){
    if(panel.classList.contains('is-hidden'))return
    const active=document.activeElement
    if(panel.contains(active)&&active.tagName==='BUTTON'&&!active.hidden)return
    const target=phase==='approach'?status:phase==='ride'?cam:act
    target.focus({preventScroll:true})
  }
  function refresh(){
    const seconds=Math.ceil(state.remaining)
    const k=[phase,viewpoint,seconds,Math.round(state.speed*3.6)].join('/')
    const aboard=phase==='ride',waiting=phase==='approach'||phase==='ready'
    const progress=aboard?state.progress:waiting?1-state.remaining/plan.ready:1
    current.style.setProperty('--pct',progress*100+'%')
    if(k===lastKey)return
    const changed=lastKey===null||panel.dataset.phase!==phase
    lastKey=k
    const dest=cabStops[plan.j].name
    panel.dataset.phase=phase
    close.title=waiting?'Cancel pickup':'Exit at '+dest
    close.setAttribute('aria-label',close.title)
    get('.cb-line b').textContent=waiting?cabStops[plan.i].name:'To '+dest
    act.hidden=aboard||phase==='approach'
    act.querySelector('span').textContent=waiting?'Enter cab':'Step out'
    skip.hidden=!aboard
    cam.hidden=!aboard&&phase!=='ready'
    cam.querySelector('span').textContent=aboard?names[(viewpoint+1)%names.length]:viewpoint?'Exterior':'Interior'
    current.querySelector('small').textContent=aboard?Math.round(state.speed*3.6)+' km/h · '+seconds+' seconds left'
      :waiting?'Pickup  /  '+stopCode(plan.i):'Arrived  /  '+stopCode(plan.j)
    const message=phase==='approach'?seconds+'s until boarding':phase==='ready'?'Your cab is here':aboard?dest:'Welcome to '+dest
    if(status.textContent!==message)status.textContent=message
    if(changed)focusTrip()
  }
  function frame(dt,time){
    elapsed+=dt
    const incoming=phase==='approach'||phase==='ready'
    state=incoming?plan.pickup(elapsed):plan.travel(elapsed)
    if(state.arrived&&phase==='approach')phase='ready'
    if(state.arrived&&phase==='ride'){phase='arrived';audio.cue('latch')}
    const seated=phase==='arrived'||phase==='ride'&&elapsed>=.45
    world.inCab=phase==='ride'&&seated&&plan.duration-elapsed>=1.24&&viewpoint<=1
    car.update({...state,time,passengers:seated?party:0,party,firstPerson:!!world.inCab&&viewpoint===0})
    audio.motor(state.speed)
    const aspect=world.camera.aspect
    let pose
    cut.style.opacity=0
    if(incoming||phase==='arrived'){
      const target=incoming?plan.i:plan.j
      if(phase==='ready'){
        inside=clamp(inside+(viewpoint?1:-1)*dt/.84)
        pose=arrivalLens(plan.i,elapsed,plan.approach.duration,aspect,yaw,pitch,inside)
      }else{
        const track=incoming&&!settings.reduce
        const gap=track?Math.max(0,cabStops[target].s-state.s):0
        pose=arrivalLens(target,track?elapsed:8,plan.approach.duration,aspect,0,0,0,gap)
      }
    }else{
      const tail=plan.duration-elapsed
      if(elapsed<.45){
        pose=entryPose
      }else if(tail<1.24){
        pose=arrivalLens(plan.j,8,plan.approach.duration,aspect)
      }else{
        pose=movingLens(car,state.s,viewpoint,yaw,pitch,aspect)
      }
      if(!settings.reduce)cut.style.opacity=String(1-smooth(0,.32,Math.min(Math.abs(elapsed-.45),Math.abs(tail-1.24))))
    }
    refresh()
    return pose
  }
  function turn(dx,dy){
    if(phase==='ready'){
      yaw=clamp(yaw+dx,-.13,1.5)
      pitch=clamp(pitch+dy,-.36,.41)
      return
    }
    if(phase!=='ride')return
    yaw=clamp(yaw+(viewpoint?1:-1)*-dx,-1.61,1.61)
    pitch=clamp(pitch+dy,-.68,.62)
  }
  return {open,frame,traffic,command,turn,get phase(){return phase},get plan(){return plan},get state(){return state},get view(){return viewpoint},get party(){return party}}
}
