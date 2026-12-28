import {clamp,mod,allBoards,boardAt} from '../../world/layout.js'
import {icon} from '../icons.js'
import {paintPart,boardPaint} from './art.js'
import {projection,constrain,flyToPart} from './geometry.js'
import '../../styles/board.css'

function small(cmd,sign,title){
  return '<button class="cc-square" data-inspect="'+cmd+'" aria-label="'+title+'" title="'+title+'">'+icon(sign,18)+'</button>'
}
export function inspectionLayout(){
  const districts=allBoards.map((b,i)=>'<option value="'+i+'">'+b.zone+'  /  '+b.name+'</option>').join('')
  return `<section class="cc-board" role="dialog" aria-modal="true" aria-label="Board view">
   <header>
    <div class="bi-brand">${icon('chip',26)}<b>Board view</b></div>
    <div class="bi-district">
      ${small('prevBoard','arrow','Previous board')}
      <select aria-label="Choose a board">${districts}</select>
      ${small('nextBoard','arrow','Next board')}
    </div>
    <div class="bi-layer" aria-label="Select layer">
     <button data-inspect="hardware" aria-pressed="true">${icon('chip',17)}Hardware</button>
     <button data-inspect="city" aria-pressed="false">${icon('city',17)}City</button>
    </div>
    <button class="cc-square" data-cmd="back" aria-label="Close board view" title="Close (Esc)">${icon('closer')}</button>
   </header>
   <div class="bi-stage">
     <canvas class="bi-base" aria-hidden="true"></canvas><canvas class="bi-overlay" aria-label="Interactive board. Drag to pan, scroll or pinch to zoom. Choose a component with the arrow keys." tabindex="0" style="outline:revert;outline-offset:-3px"></canvas>
   </div>
   <div class="bi-controls">
      <span class="bi-legend">Select a component <em>·</em> Drag to pan</span>
      <div>${small('less','minus','Zoom out')}<output>1.0×</output>${small('more','plus','Zoom in')}${small('fit','fit','Fit board')}</div>
   </div>
   <aside>
     <div class="bi-heading"><small>Board <span></span></small><strong></strong></div>
     <div class="bi-search">
       <small id="part-list-title">Components</small><small class="bi-count"></small>
       <div>${small('previous','arrow','Previous component')}<select aria-labelledby="part-list-title"></select>${small('next','arrow','Next component')}</div>
     </div>
     <div class="bi-specimen"><canvas width="520" height="272"></canvas></div>
     <div class="bi-detail" aria-live="polite">
       <small><i></i><span></span></small>
       <h2></h2><h3></h3><p></p>
     </div>
     <button class="cc-gold bi-fly" data-inspect="fly">${icon('fly',19)}Fly to building ${icon('arrow',20)}</button>
     <div class="bi-note">Illustrative hardware layout</div>
   </aside>
  </section>`
}
function focusBox(g,p,c,color,w,h,hover=false){
  const dx=Math.max(p.w*.5+4,10),dy=Math.max(p.h*.5+4,10)
  if(p.x+dx<0||p.x-dx>w||p.y+dy<0||p.y-dy>h)return
  const l=Math.min(14,dx*.67,dy*.72)
  g.save()
  g.fillStyle=color+'12';g.fillRect(p.x-dx,p.y-dy,dx*2,dy*2)
  g.lineWidth=hover?1.6:2.4;g.strokeStyle=color;g.lineCap='round'
  g.shadowColor='#08131a';g.shadowBlur=2.6
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const x=p.x+dx*sx,y=p.y+dy*sy
    g.beginPath();g.moveTo(x-l*sx,y);g.lineTo(x,y);g.lineTo(x,y-l*sy);g.stroke()
  }
  const text=c.id+'   '+c.mark
  g.font='500 12px "IBM Plex Mono", monospace'
  const b=Math.ceil(g.measureText(text).width+22)
  const x=clamp(p.x,b*.5+5,w-b*.5-5)
  let y=p.y-dy>39?p.y-dy-23:p.y+dy+23
  y=clamp(y,16,h-16)
  g.beginPath();g.moveTo(x,y);g.lineTo(p.x,y>p.y?p.y+dy:p.y-dy);g.stroke()
  g.shadowBlur=8
  g.fillStyle=color
  g.beginPath();g.roundRect(x-b*.5,y-12,b,24,5);g.fill()
  g.shadowBlur=0;g.fillStyle='#08131b';g.textAlign='center';g.textBaseline='middle'
  g.fillText(text,x,y+.7)
  g.restore()
}
function prepare(canvas,r){
  const d=Math.min(2,window.devicePixelRatio||1)
  const w=Math.round(r.width*d),h=Math.round(r.height*d)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d')
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,r.width,r.height)
  return g
}
const preferred=['U001','CPU 01','SOC-03',null,'APU 05',null,null]
export function createInspector(ui,world){
  const container=ui.el('.cc-board'),el=s=>container.querySelector(s)
  const base=el('.bi-base'),overlay=el('.bi-overlay'),stage=el('.bi-stage')
  const tabs=el('.bi-layer'),specimen=el('.bi-specimen canvas')
  const district=el('.bi-district select'),parts=el('.bi-search select')
  const state={city:false,zoom:1,panX:0,panY:0}
  const cache=new Map(),pointers=new Map()
  let active=false,a,c,index=-1,hover,valid=false,underlay=false,rect,frame,grab=null
  const need=(rebuild=true)=>{valid=false;if(rebuild)underlay=false}
  function layer(city){
    state.city=city;hover=null
    if(state.zoom>1)center()
    container.classList.toggle('is-city',city)
    for(const b of tabs.children)b.setAttribute('aria-pressed',String((b.dataset.inspect==='city')===city))
    need()
  }
  function fit(){state.zoom=1;state.panX=state.panY=0;need()}
  function center(){
    if(!c||!rect||state.zoom<=1)return
    const {scale}=projection(a,rect,state,[innerWidth,innerHeight])
    state.panX=-(c.x+(state.city?c.dx||0:0))*scale
    state.panY=-(c.z+(state.city?c.dz||0:0))*scale;need()
  }
  function select(part,recenter=false){
    c=part;hover=null
    const i=a.parts.indexOf(c)
    el('.bi-count').textContent=i+1+' / '+a.parts.length
    parts.value=String(i)
    el('.bi-detail small span').textContent=c.id+'  /  '+c.mark
    el('.bi-detail h2').textContent=c.place
    el('.bi-detail h3').textContent=c.name
    el('.bi-detail p').textContent=c.description
    const g=specimen.getContext('2d')
    g.clearRect(0,0,520,272)
    const s=Math.min(360/c.w,215/c.d)
    paintPart(g,c,260,136,c.w*s,c.d*s)
    cache.set(a.b.id,c)
    if(recenter)center()
    need(false)
  }
  function districtAt(i){
    index=mod(i,allBoards.length);a=world.islands[index]
    // An unfinished art module during development can have no parts yet.
    if(!a.parts.length&&world.islands.some(q=>q.parts.length))return districtAt(index+1)
    container.style.setProperty('--board',a.b.light)
    world.inspecting=a
    district.value=String(index)
    el('.bi-heading small span').textContent=a.b.zone
    el('.bi-heading strong').textContent=a.b.hardware
    parts.replaceChildren(...a.parts.map((p,k)=>new Option(p.id+'  ·  '+p.place,String(k))))
    fit()
    select(cache.get(a.b.id)||a.parts.find(q=>q.id===preferred[index])||a.parts[0])
  }
  function redraw(){
    if(valid)return frame.pose
    rect=stage.getBoundingClientRect()
    if(!rect.width||!rect.height)return null
    constrain(a,rect,state)
    frame=projection(a,rect,state,[innerWidth,innerHeight])
    const {scale,ox,oy,w,h}=frame
    el('output').textContent=state.zoom.toFixed(1)+'×'
    if(!state.city&&!underlay){
      const g=prepare(base,rect)
      g.translate(ox,oy);g.scale(scale,scale)
      boardPaint(g,a,scale)
      underlay=true
    }
    const g=prepare(overlay,rect)
    if(state.city){
      // Leave the live rendered district unobstructed inside its milled edge.
      g.fillStyle='rgba(3,12,20,.76)'
      g.beginPath();g.rect(0,0,w,h)
      for(const [i,[x,z]] of a.b.polygon.entries()){
        const u=ox+x*scale,v=oy+z*scale
        if(i===0)g.moveTo(u,v);else g.lineTo(u,v)
      }
      g.closePath();g.fill('evenodd')
    }
    focusBox(g,frame.bounds(c),c,'#ffc05e',w,h)
    if(hover&&hover!==c)focusBox(g,frame.bounds(hover),hover,'#a3fff1',w,h,true)
    valid=true
    return frame.pose
  }
  function zoom(factor,u,v){
    if(!frame)return
    const z=clamp(state.zoom*factor,1,14)
    const {w,h}=frame
    const k=z/state.zoom
    state.panX=(u-w*.5)*(1-k)+state.panX*k
    state.panY=(v-h*.5)*(1-k)+state.panY*k
    state.zoom=z;hover=null;need()
  }
  function step(n){select(a.parts[mod(a.parts.indexOf(c)+n,a.parts.length)],true)}
  function press(cmd){
    if(cmd==='previous'||cmd==='next')step(cmd==='previous'?-1:1)
    if(cmd==='prevBoard'||cmd==='nextBoard')districtAt(index+(cmd==='prevBoard'?-1:1))
    if(cmd==='hardware'||cmd==='city')layer(cmd==='city')
    if(cmd==='less'||cmd==='more'){
      const p=frame.bounds(c)
      zoom(cmd==='less'?1/1.55:1.55,clamp(p.x,0,frame.w),clamp(p.y,0,frame.h))
      center()
    }
    if(cmd==='fit')fit()
    if(cmd==='fly')ui.command('part')
  }
  container.addEventListener('click',e=>{
    const target=e.target.closest('[data-inspect]')
    if(target)press(target.dataset.inspect)
  })
  district.addEventListener('change',()=>districtAt(Number(district.value)))
  parts.addEventListener('change',()=>select(a.parts[Number(parts.value)],true))
  container.addEventListener('keydown',e=>{
    if(e.target.matches('select')||e.altKey||e.ctrlKey||e.metaKey)return
    const key={ArrowLeft:'previous',ArrowRight:'next',ArrowUp:'previous',ArrowDown:'next',Equal:'more',Minus:'less',Digit0:'fit',KeyL:state.city?'hardware':'city'}[e.code]
    if(key){e.preventDefault();press(key)}
  })
  function local(e){return {x:e.clientX-rect.left,y:e.clientY-rect.top}}
  function gesture(){
    const [p,q]=pointers.values()
    if(!q)return {...p,d:0}
    return {x:(p.x+q.x)*.5,y:(p.y+q.y)*.5,d:Math.hypot(p.x-q.x,p.y-q.y)}
  }
  overlay.addEventListener('pointerdown',e=>{
    if(e.button!==0||!frame)return
    pointers.set(e.pointerId,local(e));overlay.setPointerCapture(e.pointerId)
    grab={...gesture(),distance:pointers.size>1?100:0}
  })
  overlay.addEventListener('pointermove',e=>{
    if(!frame)return
    const p=local(e)
    if(!pointers.has(e.pointerId)){
      const next=frame.hit(p.x,p.y)
      if(next!==hover){hover=next;need(false)}
      overlay.style.cursor=next?'pointer':state.zoom>1?'grab':'crosshair'
      return
    }
    pointers.set(e.pointerId,p)
    const end=gesture(),dx=end.x-grab.x,dy=end.y-grab.y
    if(end.d&&grab.d)zoom(end.d/grab.d,grab.x,grab.y)
    state.panX+=dx;state.panY+=dy
    grab={...end,distance:grab.distance+Math.hypot(dx,dy)}
    hover=null;overlay.style.cursor='grabbing';need()
  })
  function release(e){
    if(!pointers.delete(e.pointerId))return
    const p=local(e)
    if(!pointers.size&&grab.distance<7&&e.type==='pointerup'){
      const chosen=frame.hit(p.x,p.y)
      if(chosen)select(chosen)
    }
    if(pointers.size)grab={...gesture(),distance:100}
    overlay.style.cursor='crosshair'
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])overlay.addEventListener(type,release)
  overlay.addEventListener('pointerleave',()=>{hover=null;need(false)})
  overlay.addEventListener('wheel',e=>{
    e.preventDefault()
    const p=local(e);zoom(Math.exp(clamp(-e.deltaY*.00185,-.53,.53)),p.x,p.y)
  },{passive:false})
  new ResizeObserver(()=>{if(active)need()}).observe(stage)
  return {
    open(pilot){
      active=true;rect=stage.getBoundingClientRect()
      const selected=boardAt(pilot.x,pilot.z)
      districtAt(allBoards.indexOf(selected))
      layer(false)
      overlay.focus({preventScroll:true})
      redraw()
    },
    draw:redraw,
    close(){active=false;world.inspecting=null;pointers.clear();hover=grab=null},
    get live(){return state.city},
    get part(){return c},
    get board(){return a.b},
    fly(pilot){flyToPart(pilot,a,c)},
  }
}
