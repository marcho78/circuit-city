import {guideLayout} from './guide.js'
import {inspectionLayout} from './board/inspect.js'
import {phoneLayout} from './ride/phone.js'
import {boards,allBoards,boardAt,mod,STEP,STOP} from '../world/layout.js'
import {icon,mark} from './icons.js'
const button=(cmd,name,label,key='')=>'<button type="button" class="cc-square" data-cmd="'+cmd+'" aria-label="'+label+'" title="'+label+(key?' ('+key+')':'')+'">'+icon(name)+'</button>'
const action=(cmd,txt,symbol,key='')=>'<button class="cc-action" data-cmd="'+cmd+'">'+icon(symbol)+'<span>'+txt+'</span>'+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const wordmark='<span class="om-word">Omarchy</span>'
const backLink='<a class="cc-origin" href="https://devsecai.sh/" aria-label="Back to devsecai.sh">'+icon('arrow',18)+'<span>devsecai<span>.sh</span></span></a>'
const sourceLink='<a href="https://github.com/marcho78/circuit-city" target="_blank" rel="noopener noreferrer">GitHub <span aria-hidden="true">↗</span></a>'
const keys=[['W A S D','Move'],['Shift','Sprint'],['Drag','Look around'],['E','Ride or interact'],['B','Change camera'],['Scroll','Follow distance'],['X','Walk slowly'],['F','Fly or land'],['Space / Q','Fly up or down'],['M / G','Board map / City guide'],['T','Theme Studio'],['C / P','Crash Clinic / Workshop'],['I','Board view'],['K','Call a Cybercab'],['V','Save a photo'],['R','Return to station'],['H','Hide interface'],['Esc','Back or pause']]
const menuButtons=[
  ['home','Title screen','home'],['map','Board map','board'],['reset','Back to station','rewind'],
  ['photo','Save wallpaper','camera'],['clinic','Crash Clinic','theme'],['workshop','Plugin Workshop','key'],
]
export function hud(host,send) {
  host.innerHTML=`
    <div class="cc-veil"></div>
    <header class="cc-bar">
      ${backLink}
      <div class="cc-locator">
        <button data-cmd="guide" class="cc-locbutton" title="City guide (G)">${mark}<span class="om-symbol" aria-hidden="true">&#xe900;</span><span><b id="place">Omarchy City</b><small id="subplace">Omarchy Central</small></span><i>${icon('arrow',16)}</i></button>
      </div>
      <div class="cc-tools">
        <button class="cc-directory" data-cmd="guide">${icon('map',18)} City guide <kbd>G</kbd></button>
        <button class="cc-square" data-cmd="cab" aria-label="Call a Cybercab" title="Call a Cybercab (K)">${icon('phone',19)}<span>Cybercab</span><kbd>K</kbd></button>
        ${button('board','chip','Board view','I')}
        ${button('map','board','Board map','M')}
        ${button('flight','fly','Fly','F')}
        ${button('audio','mute','Start sound')}
        ${button('screen','expand','Full screen')}
        ${button('settings','sliders','Controls and settings','Esc')}
      </div>
    </header>
    <div class="cc-title">
      <div class="cc-kicker"><i></i> FOLLOW THE LIGHT</div>
      <h1>CIRCUIT<br><strong>CITY</strong><svg class="cc-rays" viewBox="0 0 190 99" fill="none" aria-hidden="true"><path d="M1 49h76l38-38h60M1 67h83l30-30h26M1 85h99l22-22h40" stroke="currentColor" stroke-width="5"/><g stroke="currentColor" stroke-width="5"><circle cx="182" cy="11" r="6"/><circle cx="146" cy="37" r="6"/><circle cx="168" cy="63" r="6"/></g></svg></h1>
      <div class="cc-lead">Seven motherboards. One connected world.</div>
      <div class="cc-choices">
        <button data-cmd="enter" class="cc-gold">Enter city ${icon('arrow',22)}</button>
        <button data-cmd="movie" class="cc-watch"><span>${icon('play',16)}</span> Watch film</button>
      </div>
      <nav class="cc-films" aria-label="Videos and source">
        <a href="./trailer.html">Trailer <span>0:45</span></a>
        <a href="./tour.html">Guided tour <span>3:00</span></a>
        ${sourceLink}
      </nav>
    </div>
    <footer class="cc-homefoot">
      <button data-cmd="skip">Skip to platform ${icon('arrow',17)}</button>
      <button data-cmd="map" class="cc-caption">${icon('pin',18)} <b>${wordmark} City</b><i></i> Dell XPS 15</button>
    </footer>
    <div class="cc-dive"><div><small>ARRIVING AT</small><b>Omarchy Central</b><i></i></div>${action('skip','Skip descent','arrow','Esc')}</div>
    <div class="cc-cross"></div>
    <section class="cc-lift" role="status"><span>OMARCHY TOWER</span><b></b></section>
    <div class="cc-bottom">
      ${action('perspective','First person','eye','B')}
      <div class="cc-help"><div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</div><div>${icon('eye',17)} Drag to look</div><div class="cc-air"><kbd>Space</kbd><kbd>Q</kbd> Altitude</div></div>
      <button class="cc-use" data-cmd="use">${icon('tram',21)}<span>Take the tram</span><kbd>E</kbd></button>
      ${action('seat','Front seat','eye','B')}
      ${action('theme','Theme from view','theme','T')}
    </div>
    ${guideLayout()}
    ${inspectionLayout()}
    ${phoneLayout()}
    <div class="cc-map">
      <div class="cc-map-heading"><small>CIRCUIT CITY  /  01–07</small><b>Choose a district</b></div>
      <div id="cc-map-tags">${allBoards.map((b,i)=>`<button class="cc-tag" data-cmd="go${i}" style="--district:${b.light}"><i>${b.zone}</i><span><b>${b.name}</b><small>${b.hardware}</small></span>${icon('arrow',16)}</button>`).join('')}</div>
      <footer><div>${action('guide','City guide','map','G')}${action('board','Board view','chip','I')}</div><span>Drag to orbit · Scroll to zoom</span><div>${button('minus','minus','Zoom out')}${button('plus','plus','Zoom in')}${action('back','Back','closer','Esc')}</div></footer>
    </div>
    <div class="cc-shade" data-cmd="back"></div>
    <section class="cc-settings" role="dialog" aria-labelledby="cc-settings-title" aria-modal="true">
      <header><h2 id="cc-settings-title">Controls &amp; settings</h2>${button('back','closer','Resume')}</header>
      <div class="cc-menu">${menuButtons.map(x=>action(...x)).join('')}</div>
      <nav class="cc-exit" aria-label="Project links">${backLink}${sourceLink}</nav>
      <div class="cc-mixer">
        ${button('soundSettings','mute','Turn on sound')}
        <div><small>City radio</small><b id="cc-track" aria-live="polite">Night Relay</b></div>
        ${button('nextTrack','next','Next track')}
      </div>
      <div class="cc-preferences">
        <label>Music<input id="music" type="range" min="0" max="1" step="0.01"></label>
        <label>City sounds<input id="ambience" type="range" min="0" max="1" step="0.01"></label>
        <label>Graphics<select id="graphics" aria-label="Graphics quality"><option value="auto">Auto</option><option value="high">High</option><option value="medium">Balanced</option><option value="low">Performance</option></select></label>
        <label>Reduced motion<input id="reduceMotion" type="checkbox"></label>
        <label>Look sensitivity<input id="sensitivity" type="range" min="0.25" max="2.5" step="0.05" value="1"></label>
      </div>
      <div class="cc-keys">${keys.map(k=>`<div><kbd>${k[0]}</kbd><span>${k[1]}</span></div>`).join('')}</div>
      <small id="tech"></small>
    </section>
    <div id="notice" role="status" aria-live="polite"></div>
    <div class="cc-touch"><div class="cc-pad"><i></i></div><div class="cc-altitude">${button('rise','plus','Fly up')}${button('fall','minus','Fly down')}</div></div>
    <dialog class="cc-movie" aria-label="Circuit City film"><video playsinline controls preload="none" aria-label="Circuit City, Follow the Light"><track kind="captions" srclang="en" label="English" src="${import.meta.env.BASE_URL}film/en.vtt"></video>${button('back','closer','Close film')}</dialog>
  `
  const el=s=>host.querySelector(s)
  const btn=cmd=>el('[data-cmd="'+cmd+'"]')
  const use=btn('use'),theme=btn('theme'),call=el('#notice')
  let timer,previous=''
  host.addEventListener('click',e=>{
    const target=e.target.closest('[data-cmd]')
    if(target&&!target.disabled)send(target.dataset.cmd)
  })
  function notice(text,ms=2800){
    clearTimeout(timer)
    call.textContent=text
    call.classList.add('show')
    timer=setTimeout(()=>call.classList.remove('show'),ms)
  }
  function toggleIcon(cmd,ico,label){
    const b=btn(cmd)
    if(!b||b.getAttribute('aria-label')===label)return
    b.setAttribute('aria-label',label);b.title=label
    b.innerHTML=icon(ico)
  }
  const view=document.querySelector('#view')
  const mode=name=>{
    if(name!==host.dataset.mode)call.classList.remove("show")
    host.dataset.mode=name
    view.inert=['phone','board','settings','guide','studio'].includes(name)
    view.tabIndex=name==='walk'?0:-1
    previous=''
  }
  function status(pilot,time,spot,running=false) {
    const b=boardAt(pilot.x,pilot.z),i=b.id,at=pilot.atPlatform,ride=pilot.onRide,waiting=pilot.wait!==null
    const stop=pilot.station,here=b,next=boards[(stop+1)%4]
    const docked=mod(time,STEP)<STOP
    const info=[i,at,ride,waiting,stop,docked,pilot.exiting,pilot.fly,pilot.cameraIndex,spot?.name,running,Math.floor(time)].join('-')
    if(info===previous)return
    previous=info
    const omarchy=i==='om'&&!ride
    el('.cc-locbutton').classList.toggle('om-place',omarchy)
    if(omarchy)el('#place').innerHTML=wordmark+' City'
    else el('#place').textContent=ride?'Amber Line 01':b.name
    el('#subplace').textContent=ride?'To '+next.station:pilot.fly?'Flight · '+b.hardware:at?here.station:spot?.name||here.hardware
    host.classList.toggle('flight',pilot.fly)
    host.classList.toggle('transit',pilot.riding)
    btn('perspective').hidden=pilot.fly||ride
    theme.hidden=pilot.riding||spot?.cmd==='theme'
    btn('seat').hidden=!ride
    if(ride)btn('seat').querySelector('span').textContent=['Front seat','Carriage','Follow tram'][pilot.cameraIndex]
    toggleIcon('flight',pilot.fly?'walk':'fly',pilot.fly?'Land':'Fly')
    use.hidden=!(at||ride||spot)
    if(!use.hidden){
      const label=ride?(pilot.exiting?'Alighting at '+next.name+' · Stay on':'Exit at '+next.name)
         :waiting?'Waiting · '+Math.ceil(STEP-mod(time,STEP))+'s · Cancel'
         :spot?(running?'Playing · '+spot.name:spot.action):(docked?'Board to ':'Call tram to ')+next.name
      use.querySelector('span').textContent=label
      use.querySelector('svg').outerHTML=icon(spot?.cmd==='lift'?'arrow':spot&&!ride?'theme':'tram',21)
      use.classList.toggle('onboard',!!spot||docked&&!ride&&!waiting)
      use.disabled=!!running
      if(running)use.style.setProperty('--progress',running+'%')
      use.classList.toggle('engaged',!!running)
    }
  }
  const chapters=[['The circuit','Seven motherboards'],['Motherboard 01  /  07','Dell XPS 15'],['CPU  /  U001',wordmark+' Tower'],['Arriving at',wordmark+' Central']]
  let chapter=-1
  function descent(t){
    const i=t<.204?0:t<.426?1:t<.715?2:3
    if(chapter===i)return
    chapter=i
    el('.cc-dive small').textContent=chapters[i][0]
    el('.cc-dive b').innerHTML=chapters[i][1]
  }
  return {host,el,btn,mode,status,notice,toggleIcon,theme,descent,video:el('video'),use}
}
