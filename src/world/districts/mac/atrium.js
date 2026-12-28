import {TAU,PI,canvas,texture,mat} from '../../../render/parts.js'
import {random,mix} from '../../layout.js'
import {ellipse,orbitLight,shift,lerp3,disk,inscription,markOval,pearl,platinum,silver,gold,gasket,ink,violet,lamp} from './fabric.js'
const {sin,cos,abs}=Math
const loop=ellipse(0,-55,38.8,24.45)
const N=112

// Move the floor plates up at the two pedestrian gates. Their terraces step
// out where the ring is widest, leaving a continuous shaded public arcade.
const sill=t=>5.35+2.15*cos(TAU*t)**4+.42*sin(2*TAU*t)
const depth=t=>5.7+1.61*sin(TAU*t)**2+.33*(1-cos(TAU*t))+.31*sin(3*TAU*t)
function storey(t,level) {
  const u=TAU*t,k=level/3
  return sill(t)+k*(6.6+11.55*sin(u)**2+3.45*(1-cos(u))+1.96*sin(u)-.82*sin(3*u))
}
function width(t,k) {
  return depth(t)+.56*sin(TAU*t*2+k*.84)+.57*sin(k*PI/3)
}
const at=(t,d,y,side=1)=>loop(t,d*side,y)
const roseGold='#c88e67'

function galleries(s){
  const {a,f,near}=s
  // Continuous silver fascias, shadow breaks, polished bevels and soffits.
  for(let k=0;k<=3;k++){
    const cap=k===3,base=k===0,thickness=cap?.94:base?.81:.48
    const half=thickness/2
    for(const side of [-1,1]){
      const edge=(t,d,y)=>at(t,width(t,k)+d,storey(t,k)+y,side)
      f.sweep('satin',N,edge,[
        [-1.13,-half],[-.22,-half,'#9d938b'],[.02,-half+.135,platinum],
        [.04,half-.106,pearl],[-.105,half,silver],[-1.18,half,platinum]
      ],pearl,side===-1)
      if(cap||base) {
        orbitLight(f,edge,N,.053,-half+.142,.09,cap?violet:'#ffddab')
        f.patch('metal',N,1,(t,v)=>edge(t,.053,half-.18+.054*v),gasket,null,side===-1)
      } else {
        near.patch('metal',N,1,(t,v)=>edge(t,.043,-.12+.077*v),silver,null,side===-1)
      }
      if(cap){
        const parapet=(t,d,y)=>edge(t,d-.39,y+half)
        f.sweep('satin',N,parapet,[[0,-.04],[0,.35],[-.28,.39],[-.32,-.06]],pearl,side===-1)
      }
      if(k===3)continue
      readingRoom(s,k,side)
      // Angled blades moving from floor to floor shade the curtain wall.
      for(let j=0;j<N;j++) {
        const t=j/N
        if(side===-1&&j%2)continue
        const l=loop(t,(width(t,k)-.91)*side,storey(t,k))
        const h=loop(t,(width(t,k+1)-.91)*side,storey(t,k+1))
        const n=j%4===0
        const w=n?.22:.074
        const delta=loop(t+.0005,0,0),q=loop(t-.0005,0,0)
        const theta=Math.atan2(q[2]-delta[2],delta[0]-q[0])
        const batch=n?a.main:a.detail
        batch.box('chrome',n?pearl:platinum,(l[0]+h[0])*.5,(l[1]+h[1])*.5,(l[2]+h[2])*.5,
          w,h[1]-l[1],n?.56:.26,theta,0,Math.atan2((h[2]-l[2])*cos(theta)+(h[0]-l[0])*sin(theta),h[1]-l[1]))
      }
    }
    if(cap||base){
      const top=(t,v)=>loop(t,(1-2*v)*(width(t,k)-1.135),storey(t,k)+(cap?half:-half))
      f.patch(cap?'satin':'wood',N,1,top,cap?'#9ba7ba':pearl,cap?null:(u,v)=>[u*64,v*3],!cap)
      for(let j=-3;j<=3;j++){
        const row=(t,d,y)=>loop(t,j*.96+d,storey(t,k)+(cap?half:-half)+y)
        if(base) {
          near.patch('led',N,1,(t,v)=>row(t,v*.058,-.025),'#cca67c',null,true)
        }else{
          f.patch('metal',N,1,(t,v)=>row(t,v*.089,.035),platinum)
        }
      }
    }
  }
}

// The back of every room, reveal, floor and ceiling are separate curves.
// Close to the base, one can see desks and brass dividers move against the wall.
function readingRoom(s,k,side) {
  const {f,a,near}=s
  const inner=side<0
  const face=(u,v,setback=0,y=0)=>{
    const r=mix(width(u,k),width(u,k+1),v)-.98-setback
    return at(u,r,mix(storey(u,k),storey(u,k+1),v)+y,side)
  }
  const depth=3.2
  f.patch('glass',N,1,(u,v)=>face(u,v),'#a9c1e1',null,inner)
  f.patch('window',N,1,(u,v)=>face(u,v,depth),pearl,
    (u,v)=>[u*(inner?3:5)+.125*k,(v+k)*.25],inner)
  const floor=k===0?.37:.21,ceiling=k===2?.44:.21
  f.patch('stone',N,1,(u,v)=>face(u,0,v*depth,floor),'#ac927e',null,inner)
  f.patch('wood',N,1,(u,v)=>face(u,1,v*depth,-ceiling),'#ffe3be',(u,v)=>[u*48,v],!inner)
  // Thin illuminated reveals and a continuous dark guard below the windows.
  f.patch('metal',N,1,(u,v)=>face(u,0,-.018,floor+v*.19),gasket,null,inner)
  f.patch('led',N,1,(u,v)=>face(u,1,1.13+.14*v,-ceiling-.054),inner?'#d4ddff':'#ffd297')
  const count=inner?20:32
  for(let i=0;i<count;i++) {
    const t=(i+.5)/count,h=storey(t,k+1)-storey(t,k)-ceiling-floor
    if(i%2===0&&h>2.2){
      const end=i/count
      const screen=(u,v)=>face(end,v,.74+u*2.47)
      f.patch('satin',1,1,screen,gold)
      f.patch('satin',1,1,screen,platinum,null,true)
    }
    if(h<2||((i+k*2)%5===0))continue
    const desk=(u,d,y)=>face(t+(u-.5)*.012,0,d,floor+y)
    const span=(mat,col,d,y,height,depth,l=1)=>a.detail.beam(mat,col,desk(.5-l/2,d,y),desk(.5+l/2,d,y),height,depth)
    span('structure','#b3693f',1.25,.67,.124,.84)
    span('chip',ink,1.39,.31,.62,.4,.84)
    if((i+k)%3===0){
      span('glass','#607ab2',1.08,1.04,.53,.09,.48)
      span('light','#809edb',1.014,1.031,.44,.018,.42)
    }else{
      span('structure','#535679',1.82,.65,.79,.43,.42)
      span('structure','#c4d0df',1.03,.86,.24,.27,.17)
    }
    if(inner||i%3===1)continue
    const lower=(u,v)=>face(t+(u-.5)*.008,1,1.74+.17*v,-ceiling-.24)
    near.patch('led',1,1,lower,lamp)
    for(const u of [0,1])a.detail.beam('chrome',platinum,lower(u,.5),shift(lower(u,.5),0,.29,0),.026)
  }
}

function arcades(s) {
  const {f,kit,a}=s
  // Pairs of tapered electrical contacts split into structural arches. At
  // grade the entire courtyard can be entered between adjacent contacts.
  for(let i=0;i<20;i++) {
    const t=(i+.5)/20
    const [x,,z]=loop(t,0,0)
    for(const sign of [-1,1]){
      const anchor=loop(t,sign*2,0)
      if(abs(anchor[0])<5)continue
      for(const side of [-1,1]){
        const end=t+side*.021
        const branch=(u,v)=>{
          const k=TAU*u,r=.44-.18*sin(PI*v)+.29*v*v
          const f=t+(end-t)*v**2.26
          const p=loop(f,sign*(2+2.48*v*v),.38+(sill(f)-.49)*v)
          return [p[0]+sin(k)*r,p[1],p[2]+cos(k)*r]
        }
        f.patch('satin',7,5,branch,side>0?'#e9e6dd':'#c8cdd4')
      }
      const [u,,v]=anchor
      a.main.cyl('copper',roseGold,u,.32,v,.59,.64,'pin')
      a.detail.cyl('light',lamp,u,.63,v,.508,.087,'pin')
      kit.solid(a,u,v,1.23,1.23,undefined,{circle:true,margin:1.3})
    }
    if(i%2===0){
      const end=loop(t+.05,0,0)
      a.main.beam('chrome',silver,[x,.053,z],[end[0],.053,end[2]],.055,.11)
    }
  }
}

function stationName(s){
  const {f}=s
  const width=.096
  const sign=(u,v)=>loop((u-.5)*width,6.56,7.64+v*2.44)
  const plate=inscription(s,1792,176,(ctx,w,h)=>{
    ctx.fillStyle='#11192c';ctx.fillRect(0,0,w,h)
    ctx.fillStyle=violet;ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.font='500 88px "IBM Plex Mono",monospace';ctx.fillText('03',124,92)
    ctx.fillRect(232,35,3,106)
    ctx.font='600 129px "Space Grotesk",sans-serif';ctx.fillStyle='#fff9fc'
    ctx.fillText('Silicon Quay',763,84)
    ctx.fillStyle='#e3d4ff';ctx.font='500 60px "IBM Plex Mono",monospace'
    ctx.fillText('M A C',1474,58)
    ctx.font='500 40px "IBM Plex Mono",monospace';ctx.fillText('APPLE SILICON',1474,126)
  })
  f.patch('type',18,1,sign,pearl,plate)
  for(const h of [7.64,10.08]){
    f.sweep('satin',18,(u,x,y)=>loop((u-.5)*width,6.56+x,h+y),[
      [-1.7,-.084],[.015,-.084],[.05,.048],[-1.7,.084]
    ],silver)
  }
  for(const u of [0,1])f.patch('satin',1,1,(v,w)=>loop((u-.5)*width,6.56-v*2,7.64+w*2.44),silver,null,u===0)
}

function dieGlass(){
  // Circuit lithography below a rippling dichroic coating. Colour and light
  // are separate so the polished edges remain neutral when the sun glances off them.
  const rng=random(3201),w=1536,h=1152
  const c=canvas(w,h),ctx=c.getContext('2d')
  const g=ctx.createLinearGradient(0,0,w*.78,h)
  for(const [p,col] of [[0,'#3743a2'],[.11,'#3c86b9'],[.19,'#82d8d2'],[.26,'#677cb8'],[.38,'#454281'],[.47,'#6a62b5'],[.56,'#ec9eac'],[.65,'#b26b93'],[.69,'#ba83d1'],[.73,'#8973cc'],[.9,'#3158a2'],[1,'#263467']])g.addColorStop(p,col)
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  for(let j=0;j<8;j++) {
    const x=j*192
    for(let i=0;i<42;i++) {
      ctx.fillStyle=rng()>.5?'#111d4129':'#cefbff1e'
      ctx.fillRect(x+rng()*192,0,.6+Math.pow(rng(),4)*17,h)
    }
    for(let i=0;i<5;i++) {
      const y=i*248+rng()*90
      const d=rng()>.5?1:-1
      const k0=x+96-d*67
      for(let row=0;row<8;row++){
        const u=k0+d*row*4.4,v=y+row*3
        const end=v+125+rng()*111
        ctx.strokeStyle=row%4===0?'#f5d4a0b8':'#d2f4ff69'
        ctx.lineWidth=row%4===0?1.6:.76
        ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u,v+54);ctx.lineTo(u+76*d,v+130);ctx.lineTo(u+76*d,end);ctx.stroke()
        ctx.fillStyle='#feffc6c5';ctx.beginPath();ctx.arc(u+76*d,end,2.68,0,TAU);ctx.fill()
      }
    }
    for(let i=0;i<17;i++) {
      const y=i*68
      ctx.fillStyle='#1118325a';ctx.fillRect(x,y,192,8.4)
      ctx.fillStyle='#f8e7ff55';ctx.fillRect(x,y,192,1.31)
      for(let k=0;k<23;k++)if(rng()>.34) {
        ctx.fillStyle='#ffc597ea';ctx.fillRect(x+k*8,y+4.2,5.2,2)
      }
    }
    ctx.fillStyle='#1b173c59';ctx.fillRect(x,0,6,h)
  }
  const map=texture(c,true,8)
  map.name='SOC iridescent mask'
  return mat('Dichroic crystal',{map,rough:.118,metal:.46,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.86,vertexColors:true})
}
function crystal(s) {
  const {f,a,near}=s
  f.finishes.crystal=dieGlass()
  const sideCount=8
  const corner=(i,v,out=0)=>{
    const t=TAU*(i+.5)/sideCount+v*.69-.28
    const r=10.18+2.54*sin(PI*v)+1.85*v+out
    const top=39.5-6*sin(t)+2.3*cos(t)
    return [r*sin(t),7.68+(top-7.68)*v,-55+.88*r*cos(t)]
  }
  const point=(u,v,out=0)=>{
    const i=Math.floor(u*sideCount),t=u*sideCount-i
    return lerp3(corner(i,v,out),corner(i+1,v,out),t)
  }
  for(let i=0;i<sideCount;i++) {
    const hue=['#f7f7fe','#a5bedc','#f7f1d7','#9ba4ca'][i%4]
    f.patch('crystal',3,14,(u,v)=>point((u+i)/8,v),hue,(u,v)=>[(u+i)/8,v])
    for(let j=0;j<4;j++) {
      const offset=j===0?.012:.0035
      const surface=(u,v)=>point((i+j*.25+offset*(u-.5))/8,v,.04)
      const key=j===0?'led':'metal'
      ;(j===0?f:near).patch(key,1,14,surface,j===0?'#ffeecc':'#f6eaff')
    }
    for(let k=0;k<4;k++) {
      const from=corner(i,k/4,.01)
      const to=corner(i,(k+1)/4,.01)
      a.main.beam('chrome',gold,from,to,.21,.18)
    }
  }
  const cap=(u,v)=>{
    const p=point(u,1)
    return lerp3(p,[0,39.5,-55],v)
  }
  f.patch('metal',8,1,(u,v)=>cap(u,v*.106),silver)
  f.patch('pane',8,1,(u,v)=>cap(u,.105+v*.89499),'#5a6ca2')
  f.patch('led',8,1,(u,v)=>shift(cap(u,.111+v*.017),0,.05,0),violet)
  for(let i=0;i<6;i++)f.patch('metal',8,1,(u,v)=>shift(cap(u,.166+.119*i+.014*v),0,.041,0),silver)
  for(let j=0;j<8;j++){
    const p=corner(j,1,.09),q=corner(j+1,1,.09)
    a.main.beam('chrome',pearl,p,q,.44,.35)
    a.main.beam('light',lamp,shift(p,0,.24,0),shift(q,0,.24,0),.06,.29)
  }
  for(const side of [-1,1])viaShaft(s,side)
  const base=ellipse(0,-55,11.24,9.64)
  f.sweep('satin',56,base,[[-1,6.26],[-.16,6.51],[0,6.91],[0,7.99],[-.31,8.36],[-3.94,8.39]],silver)
  disk(f,'stone',56,t=>base(t,-1,6.26),[0,6.26,-55],ink)
  orbitLight(f,base,56,.01,6.92,.15,violet)
  // Recessed luminous ceiling over the walking route.
  f.patch('wood',56,1,(t,v)=>lerp3(base(t,-1,6.245),[0,6.245,-55],v*.99999),pearl,(t,v)=>[t*32,v*2],true)
  for(let i=0;i<4;i++)f.patch('led',56,1,(t,v)=>base(t,-2-i*1.4-v*.078,6.175),lamp)
}

// Copper interconnects rise through two glass vitrines. An opaque central
// spine supports the die above, while leaving a through-route at grade.
function viaShaft(s,side) {
  const {a,kit,f,near}=s
  const x=side*8.2,z=-55
  const shaft=ellipse(x,z,2.45,6)
  markOval(a,kit,x,z,2.42,5.91)
  f.patch('glass',32,1,(t,v)=>shaft(t,0,v*7.46),'#c3e1ff')
  for(let i=0;i<16;i++){
    if(i%8===4)continue
    const [u,,v]=shaft(i/16,.02,0)
    a.main.box('chrome',silver,u,3.91,v,.099,7.56,.099)
    if(i%4===2){
      const [u,,v]=shaft(i/16,-.16,0)
      a.detail.box('light',lamp,u,3.56,v,.044,6.56,.044)
    }
  }
  for(const h of [.39,6.13]){
    f.sweep('satin',32,shaft,[[-.2,h-.21],[.17,h-.21],[.2,h+.15],[-.33,h+.24]],platinum)
    orbitLight(f,shaft,32,.221,h,.058,lamp)
  }
  disk(f,'satin',32,t=>shaft(t,0,.57),[x,.57,z],silver)
  f.patch('wood',32,1,(t,v)=>lerp3(shaft(t,0,5.956),[x,5.956,z],v*.999),pearl,(u,v)=>[u*9,v],true)
  // Central riser, cable trays and etched, backlit ID plates.
  a.main.round('chip','#28263c',x,3.51,z,2.51,6.42,4.22)
  const id=inscription(s,512,704,(c,w,h)=>{
    c.fillStyle='#111528';c.fillRect(0,0,w,h)
    const grad=c.createLinearGradient(0,0,w,0)
    grad.addColorStop(0,'#e8a483');grad.addColorStop(.4,'#d599dd');grad.addColorStop(1,'#83d4dc')
    c.fillStyle=grad;c.font='500 63px "IBM Plex Mono",monospace'
    c.fillText(side>0?'VIA B':'VIA A',256,105)
    c.fillStyle='#faf4ec';c.font='500 49px "Space Grotesk",sans-serif'
    c.fillText('Meridian Core',256,179)
    c.lineWidth=4;c.strokeStyle=grad
    for(let k=0;k<27;k++){
      const h=k*10
      c.beginPath();c.moveTo(36,286+h)
      c.bezierCurveTo(244,329-h*.15,238,697-h*.87,476,279+h);c.stroke()
    }
    c.fillStyle='#ffdab1';c.font='500 24px "IBM Plex Mono",monospace'
    c.fillText(side>0?'02    MEMORY BUS    128':'01    MEMORY BUS    128',256,625)
  })
  for(const sign of [-1,1]) {
    const centre=x+sign*1.28
    a.main.box('chrome',platinum,centre,2.62,z,.102,3.98,2.92)
    f.patch('type',1,1,(u,v)=>[centre+sign*.058,.69+v*3.85,z+sign*(.5-u)*2.8],pearl,id)
    for(let i=0;i<11;i++){
      const zz=z+(i-5)*.344
      a.detail.box('copper',i%4===1?silver:gold,x+sign*1.42,5.57,zz,.27,1.91,.22)
      if(i%3===1)a.detail.box('light',lamp,x+sign*1.54,5.44,zz,.06,1.62,.068)
    }
    // Bundles of articulated, rising conductors flank each display.
    const end=z+sign*3.81
    a.main.cyl('copper','#cc8356',x,3.4,end,.81,5.95)
    for(let k=0;k<10;k++){
      const t=k*TAU/10
      const u=x+sin(t)*1.07,v=end+cos(t)*1.21
      a.main.cyl('chrome',gold,u,3.46,v,.121,5.82,'pin')
      if(k%2)a.detail.box('light','#f1c497',u+.106*sin(t),3.37,v+.106*cos(t),.054,5.53,.054,t)
    }
    for(const h of [.68,1.43,4.71,6]){
      a.main.cyl('structure',gasket,x,h,end,1.29,.17)
      a.main.cyl('light',h<2?lamp:violet,x,h+.091,end,1.28,.029)
    }
  }
  for(let k=0;k<3;k++)near.patch('metal',32,1,(u,v)=>shaft(u,.036,4.54+k*.083+v*.018),k===0?gold:silver)
}

export function meridian(s){
  galleries(s)
  roofGarden(s)
  arcades(s)
  stationName(s)
  crystal(s)
}

function roofGarden(s) {
  const {f,a,near}=s
  const roof=(t,d,y)=>loop(t,d,storey(t,3)+.47+y)
  const perimeter=(t,d,y)=>roof(t,width(t,3)-2.9+d,y)
  const inner=(t,d,y)=>roof(t,-width(t,3)+2.9+d,y)
  for(let i=0;i<16;i++){
    const green=i%4===1||i%4===2
    const from=i/16+.003
    const top=(u,d,y)=>perimeter(from+u*.0565,d,y)
    f.sweep('satin',8,top,[[-1.68,-.05],[-1.68,.31],[-1.39,.35],[1.4,.36],[1.64,.34],[1.64,-.055]],silver,true)
    f.patch(green?'stone':'pane',8,1,(u,v)=>top(u,1.45-2.9*v,.388),green?'#294438':'#272f4c')
    if(green) {
      for(let j=0;j<4;j++){
        const [x,y,z]=top((j+.5)/4,j%2?.32:-.46,.391)
        s.tree(x,y,z,2.38+.65*sin(i+j))
      }
    }else{
      for(let j=0;j<10;j++){
        const p=top((j+.5)/10,-1.41,.416),q=top((j+.5)/10,1.41,.416)
        a.detail.beam('chrome',platinum,p,q,.044,.047)
      }
    }
  }
  // A glass rooflight and ribs cover the interior gallery, like solar collectors.
  f.sweep('metal',N,inner,[[-1.59,.028],[-1.35,.34],[1.35,.34],[1.58,.028]],silver,true)
  f.patch('pane',N,1,(t,v)=>inner(t,1.3-v*2.6,.384),'#20354b')
  for(let i=0;i<N;i++) {
    const t=i/N
    a.main.beam('chrome',platinum,inner(t,-1.37,.445),inner(t,1.37,.445),.108,.119)
  }
  near.patch('led',N,1,(t,v)=>inner(t,1.53+v*.067,.18),violet)
}
