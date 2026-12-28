import {allBoards as boards,boardAt,mod,walkHeight} from '../world/layout.js'
import {icon} from './icons.js'

// Each entry anchors a real place. The visit, proximity checks and live preview
// all use the same board-local coordinates.
export const places=[
  {district:0,cmd:'theme',name:'Theme Studio',action:'Make a theme',
    text:'Take a palette from the view, check the departure board and watch the city change color. Take the theme home to Omarchy.',
    foot:[0,49.8],look:[0,3.05,60],camera:[-13,9,42],target:[0,7,64]},
  {district:0,cmd:'clinic',name:'Crash Clinic',action:'Investigate a crash',
    text:'Follow a simulated failure from the first log entry to a safe repair. Three cases are waiting at the diagnostic desk.',
    foot:[-33,43.35],look:[-33,3.33,35],camera:[-27,2.41,46.14],target:[-33,3.04,37.1]},
  {district:0,cmd:'workshop',name:'Plugin Workshop',action:'Build a widget',
    text:'Design a departure board that follows the Amber Line clock. Choose a stop and layout, then save your own working widget.',
    foot:[33,43.35],look:[33,3.33,35],camera:[26,2.32,46.14],target:[33,3.04,37.1]},
  {district:1,cmd:'petals',name:'Glasshouse',action:'Open the flower',
    text:'A mechanical flower holds one petal for each of the 24 memory modules. Wake it and see how the light travels through the garden.',
    foot:[-26.9,61.8],look:[-26.9,7,74],camera:[-26.9,3,61.1],target:[-26.9,6.4,74],radius:9,seconds:8},
  {district:2,cmd:'sound',name:'Sound Lab',action:'Test the speakers',
    text:'Step into the walnut gallery and send a signal through the speaker array. Turn on sound to hear the system come alive.',
    foot:[-61,33.6],look:[-61,2.02,26],camera:[-59.4,1.75,33.95],target:[-61.75,2,26.7],radius:8,seconds:6},
  {district:2,cmd:'light',name:'Light Room',action:'Open the iris',
    text:'Run a lens test at Silicon Quay. Watch the light split across the displays or fly above the water to see the aperture turn.',
    foot:[60,33.6],look:[60,2.02,26],camera:[58.61,1.77,33.98],target:[60.92,2.1,26.7],radius:8,seconds:6},
  {district:3,cmd:'compute',name:'Compute Exchange',action:'Run compute',
    text:'Send a visual workload through the eight linked GPU towers. Follow the pulse from the platform rotor into the cooling fins.',
    foot:[-4.51,7.36],look:[0,12.4,-32],camera:[.5,6.62,7.92],target:[0,11.72,-32],radius:3.19,seconds:8},
  {district:0,cmd:'lift',name:'Sky Gallery',action:'Lift to Sky Gallery',
    text:'Visit the reception desk at Omarchy Tower. Take the lift to the twelfth floor and make a wallpaper from the terrace.',
    foot:[.38,-29.52],look:[-.14,2.07,-34],camera:[-8.05,53.7,-22],target:[.58,50,-31],radius:3.95},
  {district:4,cmd:'halo',name:'Halo Pavilion',action:'Open the crown',
    text:'Step under the copper crown of AMD Ryzen AI Halo. Watch 16 fins unfold, one for each CPU core in its Ryzen AI Max+ 395.',
    foot:[0,11],look:[0,8,-3],camera:[5,28,32],target:[0,6.91,-3],radius:9,seconds:8},
  {district:5,cmd:'vision',name:'Vision Plaza',action:'Trace a signal',
    text:'See a pair of Tesla FSD processors light up in parallel. The yellow Cybercab stops on the boulevard behind you.',
    foot:[0,-4],look:[0,14,-30],camera:[-6.2,4.41,11.43],target:[0,16.4,-21.51],radius:9,seconds:8},
  {district:6,cmd:'orbit',name:'Orbital Exchange',action:'Follow the uplink',
    text:'Send a pulse from the SpaceX AI campus through a Starlink terminal. Follow it through the satellite network and back to the city.',
    foot:[0,-46],look:[-5,14,20],camera:[-8,27,-61],target:[-6,20,19],radius:9,seconds:11},
]
const terrace={...places.find(p=>p.cmd==='lift'),action:'Lift to lobby'}
function point(place,[x,y,z]){
  const b=boards[place.district]
  return [x+b.x,y,z+b.z]
}
const portraitFoot={
  clinic:[-33,48.23],workshop:[33,48.23],sound:[-61,38.61],light:[60,38.61],lift:[.12,-28.49],
}
export function visit(pilot,place,aspect=1.6){
  const [fx,fz]=aspect<.8&&portraitFoot[place.cmd]||place.foot
  const [x,,z]=point(place,[fx,0,fz])
  const [u,y,v]=point(place,place.look)
  pilot.spawn(place.district<4?place.district:place.district===6?1:0)
  pilot.x=x;pilot.z=z
  pilot.floor=walkHeight(x,z)
  pilot.eye=pilot.floor+1.64
  pilot.yaw=Math.atan2(x-u,z-v)
  pilot.pitch=Math.atan2(y-pilot.eye,Math.hypot(x-u,z-v))
}
export function nearby(pilot){
  if(pilot.fly||pilot.riding)return null
  if(pilot.upstairs)return terrace
  const b=boardAt(pilot.x,pilot.z),i=boards.indexOf(b),x=pilot.x-b.x,z=pilot.z-b.z
  return places.find(p=>p.district===i&&Math.hypot(p.foot[0]-x,p.foot[1]-z)<(p.radius||6.44))
}
export function engage(world,place,time){
  const a=world.islands[place.district]
  if(place.cmd==='halo')return a.activateHalo(time)
  if(place.cmd==='vision')return a.triggerVision(time)
  if(place.cmd==='orbit')return a.linkOrbit(time)
  if(place.cmd==='compute')return a.dispatchCompute(time)
  if(place.cmd==='petals')return a.bloomMemory(time)
  return a.activateLab(time,place.cmd)
}
export function guideLayout(){
  return `<section class="cc-guide" aria-label="City guide">
    <header><span>${icon('map',21)} City guide</span><button data-cmd="back" class="cc-square" aria-label="Close city guide">${icon('closer',24)}</button></header>
    <nav aria-label="Landmarks">${places.map((place,i)=>{
      const b=boards[place.district]
      return `<button data-cmd="site${i}" style="--tint:${b.light}"><i></i><span><small>${b.name}</small>${place.name}</span>${icon('arrow',17)}</button>`
    }).join('')}</nav>
    <article>
      <div class="cc-pager">
        <button data-cmd="prevSite" class="cc-square" aria-label="Previous place">${icon('arrow')}</button>
        <small id="cc-guide-index"></small>
        <button data-cmd="nextSite" class="cc-square" aria-label="Next place">${icon('arrow')}</button>
      </div>
      <div aria-live="polite">
        <small id="cc-guide-district"></small>
        <h2></h2><p></p>
      </div>
      <button data-cmd="visit" class="cc-gold">${icon('pin',19)} Visit on foot ${icon('arrow',21)}</button>
    </article>
  </section>`
}
export function createGuide(ui){
  const container=ui.el('.cc-guide')
  const index=ui.el('#cc-guide-index'),name=ui.el('.cc-guide h2')
  const detail=ui.el('.cc-guide p'),district=ui.el('#cc-guide-district')
  const buttons=Array.from(container.querySelectorAll('nav button'))
  let current=0
  function show(i){
    current=mod(i,places.length)
    const place=places[current],b=boards[place.district]
    container.style.setProperty('--tint',b.light)
    for(let j=0;j<buttons.length;j++)buttons[j].setAttribute('aria-pressed',String(current===j))
    index.textContent=String(current+1).padStart(2,'0')+' / '+String(places.length).padStart(2,'0')
    district.textContent=b.name+'   /   '+b.hardware
    detail.textContent=place.text
    name.textContent=place.name
  }
  return {
    get place(){return places[current]},
    show,step(d){show(current+d)},
    open(pilot){
      const currentPlace=nearby(pilot)||places.find(p=>boards[p.district]===boardAt(pilot.x,pilot.z))
      show(places.findIndex(p=>p.cmd===currentPlace.cmd))
      container.querySelector('[data-cmd=visit]').focus({preventScroll:true})
    },
    pose(camera){
      const place=places[current]
      const portrait=camera.aspect<.91,widest=camera.aspect>1.31
      const eye=point(place,place.camera),aim=point(place,place.target)
      const dx=aim[0]-eye[0],dz=aim[2]-eye[2],d=Math.hypot(dx,dz)
      if(widest){
        // Leave room for the list to the left and the details at the bottom.
        aim[0]+=.185*dz;aim[2]-=.185*dx
      }
      aim[1]-=d*(portrait?.32:.098)
      return {p:eye,look:aim,fov:portrait?82:({halo:59,vision:68,orbit:61})[place.cmd]||62}
    }
  }
}
