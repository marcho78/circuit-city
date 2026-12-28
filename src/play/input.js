export function captureInput(canvas,ui,game) {
  const keys=new Set(),thumb={side:0,forward:0},pad=ui.el('.cc-pad')
  let finger=null,stick=null,tilt=null,press=0,began=0,travel=0
  const commands={KeyE:'use',KeyR:'reset',KeyM:'map',KeyG:'guide',KeyC:'clinic',KeyP:'workshop',KeyT:'theme',KeyF:'flight',KeyH:'hide',KeyV:'photo',KeyB:'seat'}
  const moves=['KeyW','KeyA','KeyS','KeyD','KeyX','Space','KeyQ','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  // The movie uses showModal(). Custom panels need to wrap at their visible
  // endpoints, including after Studio redraws or a narrow layout hides buttons.
  document.addEventListener('keydown',e=>{
    if(e.key!=='Tab'||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return
    const panel=e.target.closest?.('[aria-modal="true"],.cc-guide')
    if(!panel)return
    const tabs=[...panel.querySelectorAll('button,input,select,textarea,summary,a[href],[tabindex]')]
      .filter(el=>el.tabIndex>=0&&!el.disabled&&!el.closest('[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible')
    if(!tabs.length)return
    if(e.target===(e.shiftKey?tabs[0]:tabs.at(-1))){
      e.preventDefault()
      tabs[e.shiftKey?tabs.length-1:0].focus()
    }
  },true)
  document.addEventListener('keydown',e=>{
    if(game.studio?.isOpen()||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||e.isComposing)return
    if(e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)game.command('back')
      return
    }
    if(e.target?.matches('input,textarea,select')||e.target?.isContentEditable)return
    if(e.code==='KeyI'&&['home','walk','map','board'].includes(game.mode)){
      if(!e.repeat)game.command('board')
      e.preventDefault();return
    }
    if(e.code==='KeyK'&&['home','walk','phone'].includes(game.mode)){
      if(!e.repeat)game.command('cab')
      e.preventDefault();return
    }
    if(game.mode==='cab'){
      if(e.code.startsWith('Arrow')){keys.add(e.code);e.preventDefault();return}
      if(['KeyE','KeyB','KeyH','KeyV'].includes(e.code)){
        if(!e.repeat)game.command(commands[e.code])
        e.preventDefault()
      }
      return
    }
    if(game.mode==='home'&&e.code==='Enter'&&!e.target.closest('button,a[href]')){
      game.command('enter')
      return
    }
    if(game.mode==='dive'&&(e.code==='Space'||e.code==='Enter')){
      e.preventDefault()
      if(!e.repeat)game.command('skip')
      return
    }
    if(game.mode==='guide'){
      const cmd={ArrowUp:'prevSite',ArrowDown:'nextSite',ArrowLeft:'prevSite',ArrowRight:'nextSite',KeyG:'back'}[e.code]
      if(cmd){
        e.preventDefault()
        if(!e.repeat){
          game.command(cmd)
          if(cmd!=='back'&&e.target.closest('.cc-guide nav'))ui.el('.cc-guide nav [aria-pressed=true]').focus()
        }
      }
      return
    }
    if(game.mode==='map'){
      if(e.code==='KeyG')game.command('guide')
      if(e.code==='KeyM')game.command('back')
      if(/Digit[1-7]/.test(e.code))game.command('go'+(Number(e.code.at(-1))-1))
      return
    }
    if(game.mode!=='walk')return
    if(moves.includes(e.code)){
      if(e.code==='Space'&&e.target.closest('button'))return
      e.preventDefault();keys.add(e.code)
    }else if(commands[e.code]&&!e.repeat){
      e.preventDefault();game.command(commands[e.code])
    }
  })
  document.addEventListener('keyup',e=>keys.delete(e.code))
  const stop=()=>{
    keys.clear();thumb.side=thumb.forward=0
    finger=stick=tilt=null
    canvas.classList.remove('drag');pad.firstElementChild.style.transform=''
  }
  window.addEventListener('blur',stop)
  canvas.addEventListener('pointerdown',e=>{
    if(!['walk','map','cab'].includes(game.mode)||game.studio.isOpen()||finger||e.button!==0)return
    canvas.setPointerCapture(e.pointerId);canvas.classList.add('drag')
    finger={id:e.pointerId,x:e.clientX,y:e.clientY}
    travel=0;began=performance.now()
  })
  canvas.addEventListener('pointermove',e=>{
    if(finger?.id!==e.pointerId)return
    const dx=e.clientX-finger.x,dy=e.clientY-finger.y
    travel+=Math.abs(dx)+Math.abs(dy)
    if(game.mode==='map')game.orbit(dx,dy)
    else{
      const speed=game.settings.sensitivity*(e.pointerType==='touch'?.0056:.00345)
      if(game.mode==='cab')game.ride.turn(-dx*speed,-dy*speed)
      else game.pilot.turn(-dx*speed,-dy*speed)
    }
    finger.x=e.clientX;finger.y=e.clientY
  })
  const end=e=>{
    if(finger?.id!==e.pointerId)return
    finger=null
    canvas.classList.remove('drag')
    if(e.type==='pointerup'&&travel<7&&performance.now()-began<550)game.pick(e.clientX,e.clientY)
  }
  canvas.addEventListener('pointerup',end)
  canvas.addEventListener('pointercancel',end)
  canvas.addEventListener('wheel',e=>{
    if(game.mode!=='map'&&!(game.mode==='walk'&&game.settings.third&&!game.pilot.fly&&!game.pilot.onRide))return
    e.preventDefault();game.zoom(Math.exp(Math.max(-.25,Math.min(.25,e.deltaY*.0011))))
  },{passive:false})
  function pointStick(e){
    if(e.pointerId!==stick)return
    const b=pad.getBoundingClientRect(),x=e.clientX-(b.left+b.width/2),y=e.clientY-(b.top+b.height/2)
    const range=b.width*.32
    const d=Math.max(range,Math.hypot(x,y))
    thumb.side=x/d;thumb.forward=-y/d
    pad.firstElementChild.style.transform='translate('+x/d*range+'px,'+y/d*range+'px)'
  }
  pad.addEventListener('pointerdown',e=>{
    pad.setPointerCapture(e.pointerId);stick=e.pointerId;pointStick(e)
  })
  pad.addEventListener('pointermove',pointStick)
  pad.addEventListener('lostpointercapture',()=>{stick=null;thumb.side=thumb.forward=0;pad.firstElementChild.style.transform=''})
  for(const cmd of ['rise','fall']){
    const b=ui.btn(cmd)
    b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);tilt=cmd})
    b.addEventListener('lostpointercapture',()=>{tilt=null})
  }
  const val=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  return {stop,read(dt){
    if(game.mode==='cab'){
      game.ride.turn(val('ArrowLeft','ArrowRight')*dt*1.6,val('ArrowUp','ArrowDown')*dt*1.33)
    }else if(game.mode==='walk'){
      game.pilot.turn(val('ArrowLeft','ArrowRight')*dt*1.85,val('ArrowUp','ArrowDown')*dt*1.35)
    }
    return {side:val('KeyD','KeyA')+thumb.side,forward:val('KeyW','KeyS')+thumb.forward,up:val('Space','KeyQ')+(tilt==='rise'?1:tilt==='fall'?-1:0),fast:keys.has('ShiftLeft')||keys.has('ShiftRight'),slow:keys.has('KeyX')}
  }}
}
