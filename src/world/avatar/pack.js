// Hero courier pack "Relay". A pearl hard shell rides a soft deep-blue body,
// with brass hardware and a tiny glowing board city set into the shell: the
// city's own tram loop runs round a miniature motherboard of chips.
//
// Built in the CHEST mount space in metres: +X left, +Y up, +Z into the
// wearer and -Z out of the back. The back panel follows the measured jacket
// back (anatomy.js archetype 2, bind pose, widthScale .99) with 3.5 mm
// clearance, inside Neon's envelope |x|<=0.144, y in [-0.205,+0.158]. The
// straps are rigid children of the same mount, laid on Neon's seven measured
// stations and lifted 3 mm off the jacket. Everything is static and merged
// into three draws: soft goods, pearl and brass, and light.
import * as T from 'three/webgpu'
import enamel from '../../brand/enamel.json' with {type:'json'}
import {attribute,vertexColor,uv,texture,bumpMap,time,positionWorld,vec3,float,mix,smoothstep,fract,pow,uniform,color} from 'three/tsl'

const TAU=Math.PI*2
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const hex=c=>new T.Color(c)
function rng(seed){
  return()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}

const INK=hex('#0d162e'),BLUE=hex('#1f3168'),MESH=hex('#121a31'),RUBBER=hex('#14181e')
const PEARL=hex('#ede6d8'),IVORY=hex('#e8dece'),BRASS=hex('#cfa055'),MASK=hex('#0a2c2a')
const GOLD=hex('#dbb062'),COPPER=hex('#bf7d4e'),GRAPHITE=hex('#1b2128'),SLATE=hex('#2b323a')

// Body footprint, profile and the measured surfaces it sits between.
const Y_TOP=.158,Y_BOT=-.205,YC=(Y_TOP+Y_BOT)/2,HB=(Y_TOP-Y_BOT)/2,HALF_W=.140
const RC=.016,RO=.028,QM=.040,BULGE=.0022,CLEAR=.0035
const jacketBack=y=>.0180-.0061*smooth(-.04,-.21,y)+.0235*smooth(.095,.175,y)**1.3
const contactZ=(x,y)=>jacketBack(y)+4*Math.max(0,Math.abs(x)-.05)**2-CLEAR
const outerZ=(x,y)=>-.0868+.62*x*x+.0135*smooth(0,.17,y)**1.5-.003*smooth(-.05,-.21,y)

// A closed polyline sampled by arc length, with smoothed outward normals
// (counter-clockwise curves in the XY plane).
function loop(points,span){
  const n=points.length,len=new Float64Array(n+1)
  for(let k=1;k<=n;k++){const a=points[k-1],b=points[k%n];len[k]=len[k-1]+Math.hypot(b[0]-a[0],b[1]-a[1])}
  const total=len[n],e=span/total
  const at=s=>{
    const L=(s-Math.floor(s))*total
    let lo=0,hi=n
    while(hi-lo>1){const m=(lo+hi)>>1;if(len[m]<=L)lo=m;else hi=m}
    const a=points[lo],b=points[(lo+1)%n],f=(L-len[lo])/((len[lo+1]-len[lo])||1)
    return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]
  }
  const normal=s=>{
    const a=at(s-e),b=at(s+e),dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1
    return [dy/l,-dx/l]
  }
  return {at,normal,total}
}
function filleted(corners,r,steps){
  const out=[],n=corners.length
  for(let i=0;i<n;i++){
    const P=corners[i],A=corners[(i+n-1)%n],B=corners[(i+1)%n]
    const la=Math.hypot(A[0]-P[0],A[1]-P[1]),lb=Math.hypot(B[0]-P[0],B[1]-P[1])
    const d1=[(A[0]-P[0])/la,(A[1]-P[1])/la],d2=[(B[0]-P[0])/lb,(B[1]-P[1])/lb]
    const half=Math.acos(clamp(d1[0]*d2[0]+d1[1]*d2[1],-1,1))/2
    const t=r/Math.tan(half),h=r/Math.sin(half)
    const bl=Math.hypot(d1[0]+d2[0],d1[1]+d2[1]),c=[P[0]+(d1[0]+d2[0])/bl*h,P[1]+(d1[1]+d2[1])/bl*h]
    const a0=Math.atan2(P[1]+d1[1]*t-c[1],P[0]+d1[0]*t-c[0])
    let da=Math.atan2(P[1]+d2[1]*t-c[1],P[0]+d2[0]*t-c[0])-a0
    while(da>Math.PI)da-=TAU
    while(da<-Math.PI)da+=TAU
    for(let k=0;k<=steps;k++){const a=a0+da*k/steps;out.push([c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)])}
  }
  return out
}

// Softly squared footprint, rounder over the shoulders and squarer at the base.
const FOOT=loop(Array.from({length:2048},(_,k)=>{
  const a=k/2048*TAU,c=Math.cos(a),s=Math.sin(a),e=s>0?2.7:3.6
  const t=Math.sign(s)*Math.abs(s)**(2/e)
  return [HALF_W*Math.sign(c)*Math.abs(c)**(2/e)*(1-.05*t),YC+HB*t]
}),.0012)
// Height of the footprint's top edge above x (used by the handle and straps).
const TOP_EDGE=(()=>{
  const pts=[]
  for(let k=0;k<=400;k++){const p=FOOT.at(.25*k/400);pts.push(p)}
  return x=>{
    const X=Math.abs(x)
    for(let k=1;k<pts.length;k++){
      const a=pts[k-1],b=pts[k]
      if((a[0]-X)*(b[0]-X)<=0)return a[1]+(b[1]-a[1])*((X-a[0])/((b[0]-a[0])||1))
    }
    return Y_TOP
  }
})()

// The board-city window: a chamfered octagon like the city's own boards.
const YW=.012,WA=.062,WB=.072,WCH=.024
const WIN=loop(filleted([[WA,YW+WB-WCH],[WA-WCH,YW+WB],[-WA+WCH,YW+WB],[-WA,YW+WB-WCH],
  [-WA,YW-WB+WCH],[-WA+WCH,YW-WB],[WA-WCH,YW-WB],[WA,YW-WB+WCH]],.007,10),.0005)
const winSDF=(x,y)=>{const X=Math.abs(x),Y=Math.abs(y-YW);return Math.max(X-WA,Y-WB,(X+Y-(WA+WB-WCH))/Math.SQRT2)}

// Shell outline: the footprint inset 33 mm, looked up by angle round the
// window centre so the shell's rings run cleanly from the window to its rim.
const SHELL_IN=.033
const RIM=(()=>{
  const n=1440,rows=[]
  for(let k=0;k<n;k++){
    const s=k/n,F=FOOT.at(s),N=FOOT.normal(s),x=F[0]-N[0]*SHELL_IN,y=F[1]-N[1]*SHELL_IN
    rows.push({a:Math.atan2(y-YW,x),x,y,nx:N[0],ny:N[1]})
  }
  rows.sort((p,q)=>p.a-q.a)
  const mixRim=(A,B,t)=>{
    const nx=A.nx+(B.nx-A.nx)*t,ny=A.ny+(B.ny-A.ny)*t,l=Math.hypot(nx,ny)
    return {x:A.x+(B.x-A.x)*t,y:A.y+(B.y-A.y)*t,nx:nx/l,ny:ny/l}
  }
  return th=>{
    const last=rows[n-1],first=rows[0]
    if(th<=first.a||th>=last.a){
      const t=((th<first.a?th+TAU:th)-last.a)/(first.a+TAU-last.a)
      return mixRim(last,first,t)
    }
    let lo=0,hi=n-1
    while(hi-lo>1){const m=(lo+hi)>>1;if(rows[m].a<=th)lo=m;else hi=m}
    return mixRim(rows[lo],rows[hi],(th-rows[lo].a)/((rows[hi].a-rows[lo].a)||1))
  }
})()
function shellZ(x,y){
  const ex=x/.150,ey=(y+.012)/.205,d=Math.min(1,ex*ex+ey*ey)
  const sdf=Math.max(0,winSDF(x,y))
  return outerZ(x,y)-.0042-.0103*(1-d)**1.25-.0010*Math.exp(-(((sdf-.0035)/.0055)**2))
}
const floorZ=(x,y)=>outerZ(x,y)-.0050
function shellNormal(x,y){
  const e=.0005
  return V((shellZ(x+e,y)-shellZ(x-e,y))/(2*e),(shellZ(x,y+e)-shellZ(x,y-e))/(2*e),-1).normalize()
}

// Neon's measured jacket stations (mount space, left side; the right mirrors x).
const STATIONS=[
  {s:[.079,.129,.036],n:[.278,.281,-.919]},  // back-top, under the pack
  {s:[.106,.181,.095],n:[.574,.738,-.354]},  // shoulder crest
  {s:[.114,.162,.195],n:[.474,.650,.594]},   // front shoulder
  {s:[.111,.065,.244],n:[.429,.085,.899]},   // chest
  {s:[.123,-.037,.236],n:[.554,.005,.832]},  // lower chest
  {s:[.172,-.110,.174],n:[.944,-.014,.330]}, // side rib
  {s:[.097,-.156,.027],n:[.376,.027,-.926]}, // back-bottom, behind the pack
]

// One merged buffer: position, normal, uv, color and a four-channel surface
// attribute that the material reads per vertex.
class Mesher {
  constructor(){this.p=[];this.n=[];this.t=[];this.c=[];this.s=[];this.i=[]}
  get count(){return this.p.length/3}
  vertex(p,n,c,s,t){
    this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);this.t.push(t[0],t[1])
    this.c.push(c.r,c.g,c.b);this.s.push(s[0],s[1],s[2],s[3]??0)
  }
  // Wind each quad so its face agrees with the vertex normals.
  quads(first,cols,rows){
    const P=this.p,N=this.n,w=cols+1,a=V(),b=V(),c=V(),f=V(),e=V()
    let vote=0
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const k=first+i*w+j
      a.fromArray(P,k*3);b.fromArray(P,(k+1)*3);c.fromArray(P,(k+w)*3)
      f.crossVectors(e.subVectors(b,a),c.sub(a))
      vote+=Math.sign(f.dot(b.fromArray(N,k*3)))
    }
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const k=first+i*w+j,l=k+1,m=k+w,o=m+1
      if(vote>=0)this.i.push(k,l,m,l,o,m);else this.i.push(k,m,l,l,m,o)
    }
  }
  // A parametric patch with normals from central differences, so closed
  // seams and pole rows shade smoothly. flip turns the normals outward.
  grid(cols,rows,at,paint,{wrap=false,flip=false}={}){
    const first=this.count,e=1e-4,du=V(),dv=V()
    const A=(u,v)=>at(wrap?u-Math.floor(u):clamp(u),clamp(v))
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const u=j/cols,v=i/rows,p=A(u,v),n=V()
      for(const k of [0,5,40]){
        const vv=clamp(v+(v<.5?1:-1)*k*e)
        du.subVectors(A(u+e,vv),A(u-e,vv));dv.subVectors(A(u,vv+e),A(u,vv-e))
        n.crossVectors(du,dv)
        if(n.lengthSq()>1e-26)break
      }
      n.normalize();if(flip)n.negate()
      const {c,s,t}=paint(p,n,u,v)
      this.vertex(p,n,c,s,t)
    }
    this.quads(first,cols,rows)
  }
  // Sweep a closed profile along frames {o,t,n,b,sx,sy}.
  sweep(frames,ring,paint){
    const first=this.count
    frames.forEach((f,k)=>{
      const along=k/(frames.length-1)
      for(const q of ring){
        const p=f.o.clone().addScaledVector(f.b,q.x*f.sx).addScaledVector(f.n,q.y*f.sy)
        const n=V().addScaledVector(f.b,q.nx/f.sx).addScaledVector(f.n,q.ny/f.sy).normalize()
        const {c,s,t}=paint(p,n,along,q,f)
        this.vertex(p,n,c,s,t)
      }
    })
    this.quads(first,ring.length-1,frames.length-1)
  }
  // A rounded slab on a rounded-rectangle footprint, extruded along frame.z.
  slab(f,hw,hh,r,depth,re,paint,{arc=3,round=3,base=false,dome=0}={}){
    const ring=rrect(hw,hh,r,arc),rows=[]
    if(base)for(const l of [0,1])rows.push({l,h:0,nh:-1})
    rows.push({q:0,h:0,nq:1,nh:0})
    rows.push({q:0,h:Math.max(0,depth-re),nq:1,nh:0})
    for(let k=1;k<=round;k++){const a=k/round*Math.PI/2;rows.push({q:-re+re*Math.cos(a),h:depth-re+re*Math.sin(a),nq:Math.cos(a),nh:Math.sin(a)})}
    for(const l of [.55,0])rows.push({l,h:depth+dome*(1-l*l),nh:1,top:true})
    const first=this.count
    rows.forEach((row,k)=>{
      for(const q of ring){
        let x,y,n
        if(row.l!==undefined){
          const inset=row.top?-re:0
          x=(q.x+q.nx*inset)*row.l;y=(q.y+q.ny*inset)*row.l
          n=V().addScaledVector(f.z,row.nh)
          if(row.top&&dome)n.addScaledVector(f.x,x/hw*dome*4).addScaledVector(f.y,y/hh*dome*4).normalize()
        }else{
          x=q.x+q.nx*row.q;y=q.y+q.ny*row.q
          n=V().addScaledVector(f.x,q.nx*row.nq).addScaledVector(f.y,q.ny*row.nq).addScaledVector(f.z,row.nh).normalize()
        }
        const p=f.o.clone().addScaledVector(f.x,x).addScaledVector(f.y,y).addScaledVector(f.z,row.h)
        const {c,s,t}=paint(p,n,k/(rows.length-1),row.h/Math.max(depth,1e-6))
        this.vertex(p,n,c,s,t)
      }
    })
    this.quads(first,ring.length-1,rows.length-1)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.t,2))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('surf',new T.Float32BufferAttribute(this.s,4))
    g.setIndex(this.i)
    g.computeBoundingBox();g.computeBoundingSphere()
    return g
  }
}
function rrect(hw,hh,r,arc){
  r=Math.min(r,hw,hh)
  const pts=[]
  for(const [cx,cy,q] of [[hw-r,hh-r,0],[-hw+r,hh-r,1],[-hw+r,-hh+r,2],[hw-r,-hh+r,3]]){
    for(let k=0;k<=arc;k++){
      const a=(q+k/arc)*Math.PI/2
      pts.push({x:cx+r*Math.cos(a),y:cy+r*Math.sin(a),nx:Math.cos(a),ny:Math.sin(a)})
    }
  }
  pts.push({...pts[0]})
  return pts
}
function ringCircle(n){
  return Array.from({length:n+1},(_,k)=>{const a=k/n*TAU;return {x:Math.cos(a),y:Math.sin(a),nx:Math.cos(a),ny:Math.sin(a),u:k/n}})
}
// A soft flat band, unit width and thickness, with superelliptic edges.
function ringBand(n,ex,ey){
  const pts=Array.from({length:n+1},(_,k)=>{
    const a=k/n*TAU,c=Math.cos(a),s=Math.sin(a)
    return {x:.5*Math.sign(c)*Math.abs(c)**(2/ex),y:.5*Math.sign(s)*Math.abs(s)**(2/ey),u:k/n}
  })
  for(let k=0;k<=n;k++){
    const a=pts[(k+n-1)%n],b=pts[(k+1)%n],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1
    pts[k].nx=dy/l;pts[k].ny=-dx/l
  }
  return pts
}
// Frames along a path: normal follows up (a vector or one per point).
function frames(points,up,sx,sy,closed=false){
  const n=points.length
  return points.map((o,k)=>{
    const a=closed?points[(k+n-2)%(n-1)]:points[Math.max(0,k-1)]
    const b=closed?points[(k+1)%(n-1)]:points[Math.min(n-1,k+1)]
    const t=V().subVectors(b,a).normalize(),u=up.isVector3?up:up[k]
    const bb=V().crossVectors(t,u).normalize(),nn=V().crossVectors(bb,t).normalize()
    const f=k/(n-1)
    return {o,t,n:nn,b:bb,sx:typeof sx==='function'?sx(f):sx,sy:typeof sy==='function'?sy(f):sy}
  })
}
// A frame for a part standing on the surface: z along the normal.
function standing(o,normal,ref=V(1,0,0)){
  const z=normal.clone().normalize(),x=ref.clone().addScaledVector(z,-ref.dot(z)).normalize()
  return {o,x,y:V().crossVectors(z,x),z}
}

// Procedural maps in physical scale. Weave tile is 24 mm. Channels: ripstop,
// webbing rib, moulded stipple and spacer mesh heights.
function weaveMap(){
  const n=256,data=new Uint8Array(n*n*4),r=rng(91)
  const wave=(u,v,fu,fv,ph)=>Math.sin(TAU*(u*fu+v*fv)+ph)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=(i+.5)/n,v=(j+.5)/n,k=(j*n+i)*4,noise=r()
    const tx=u*64,ty=v*64,fx=tx%1,fy=ty%1,over=(Math.floor(tx)+Math.floor(ty))&1
    const yarn=over?Math.sin(Math.PI*fx)**.7:Math.sin(Math.PI*fy)**.7
    const gx=Math.min(u*4%1,1-u*4%1)*n/4,gy=Math.min(v*4%1,1-v*4%1)*n/4
    const grid=Math.max(Math.exp(-((gx/1.7)**2)),Math.exp(-((gy/1.7)**2)))
    const rip=.30+.40*yarn+.32*grid+.06*noise
    const rib=.5+.36*wave(u,v,3,30,0)+.08*wave(u,v,9,60,1.3)+.06*noise
    const stip=.55+.16*wave(u,v,7,5,.4)*wave(u,v,-4,9,2.1)+.12*wave(u,v,23,17,.8)+.12*(noise-.5)
    const hx=u*12,hy=v*12*1.1547,row=Math.floor(hy),cx=(hx+(row&1)*.5)%1-.5,cy=hy%1-.5
    const mesh=smooth(.18,.27,Math.hypot(cx,cy*.9))*.85+.1*noise
    data[k]=clamp(rip)*255;data[k+1]=clamp(rib)*255;data[k+2]=clamp(stip)*255;data[k+3]=clamp(mesh)*255
  }
  return dataTexture(data,n,'Courier pack weave')
}
// Fine orange peel on the moulded shell, tile 30 mm.
function peelMap(){
  const n=128,data=new Uint8Array(n*n*4)
  const w=[[3,5,.2],[7,-4,1.7],[11,13,.4],[-17,9,2.9],[23,29,1.1],[31,-19,.7]]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/n,v=j/n,k=(j*n+i)*4
    let h=.5
    for(const [a,b,p] of w)h+=Math.sin(TAU*(u*a+v*b)+p)*.09
    data[k]=data[k+1]=data[k+2]=clamp(h)*255;data[k+3]=255
  }
  return dataTexture(data,n,'Courier pack shell peel')
}
function dataTexture(data,n,name){
  const t=new T.DataTexture(data,n,n,T.RGBAFormat)
  t.name=name;t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
  return t
}

// The route light follows the city's theme wave when the world provides it.
function accentNode(world){
  const w=world?.wave
  if(!w?.next)return color('#56ffde')
  const dist=positionWorld.sub(w.origin).mul(vec3(1,.7,1)).length()
  return mix(w.previous,w.next,smoothstep(float(-3),float(3),w.radius.sub(dist)))
}
function materials(world,maps,gain){
  const accent=accentNode(world)
  const surf=attribute('surf','vec4')
  // Soft goods: per-vertex roughness, sheen and weave choice, bump from the
  // same weave so stitching scale stays physical.
  const soft=new T.MeshPhysicalNodeMaterial({name:'Courier pack • woven deep blue',roughness:.75,metalness:0,sheen:1,sheenRoughness:.5})
  const k=surf.z,weave=texture(maps.weave,uv())
  const w1=smoothstep(.5,.9,k).mul(float(1).sub(smoothstep(1.1,1.5,k)))
  const w2=smoothstep(1.5,1.9,k).mul(float(1).sub(smoothstep(2.1,2.5,k)))
  const w3=smoothstep(2.5,2.9,k)
  const h=weave.r.mul(float(1).sub(w1).sub(w2).sub(w3)).add(weave.g.mul(w1)).add(weave.b.mul(w2)).add(weave.a.mul(w3))
  soft.colorNode=vertexColor().rgb.mul(h.mul(.30).add(.84))
  soft.roughnessNode=surf.x.add(h.mul(.10)).sub(.05)
  soft.normalNode=bumpMap(h,float(.7))
  soft.sheenNode=vec3(.22,.28,.46).mul(surf.y)
  soft.emissiveNode=vertexColor().rgb.mul(.05)
  // Pearl shell, brass and the board city share one physical material.
  const hard=new T.MeshPhysicalNodeMaterial({name:'Courier pack • pearl shell & brass',roughness:.34,metalness:0,
    clearcoat:1,clearcoatRoughness:.12,iridescence:1,iridescenceIOR:1.3,iridescenceThicknessMinimum:160,iridescenceThicknessMaximum:420})
  hard.colorNode=vertexColor().rgb
  hard.roughnessNode=surf.x
  hard.metalnessNode=surf.y
  hard.clearcoatNode=surf.z.mul(.9)
  hard.iridescenceNode=surf.z.mul(.24)
  hard.normalNode=bumpMap(texture(maps.peel,uv()).r.mul(surf.z),float(.07))
  hard.emissiveNode=accent.mul(surf.w).mul(.6).add(vertexColor().rgb.mul(surf.z).mul(.035))
  // Route light: two light packets circle the tram loop like trams.
  const glow=new T.MeshBasicNodeMaterial({name:'Courier pack • route light'})
  const head=fract(surf.z.sub((world.signalTime??time).mul(.085)))
  const packets=pow(head,float(18)).add(pow(fract(head.add(.5)),float(18)))
  glow.colorNode=accent.mul(surf.x.add(surf.y.mul(packets).mul(2.3))).mul(gain)
  return {soft,hard,glow}
}

const SOFT_FABRIC=[.74,1,0,0],SOFT_WEBBING=[.62,.8,1,0],SOFT_RUBBER=[.88,0,2,0],SOFT_MESH=[.86,.3,3,0]
const BRASS_SURF=s=>[.27,1,0,s||0]

function buildBody(m,detail){
  // Profile rows from the back-panel centre round to the outer-face centre.
  const rows=[]
  for(const l of [0,.3,.6,.85])rows.push({cap:'in',l})
  for(const q of [-QM,-.028,-RC])rows.push({ring:'in',q})
  for(let k=1;k<=5;k++)rows.push({arc:'in',a:Math.PI/2*(1-k/5)})
  for(let k=1;k<=6;k++)rows.push({wall:k/7})
  for(let k=0;k<=7;k++)rows.push({arc:'out',a:-Math.PI/2*k/7})
  for(const q of [-.034,-QM])rows.push({ring:'out',q})
  for(const l of [.85,.6,.3,0])rows.push({cap:'out',l})
  const point=(row,u)=>{
    const F=FOOT.at(u),N=FOOT.normal(u),at=q=>[F[0]+N[0]*q,F[1]+N[1]*q]
    let p,q
    if(row.cap){
      const E=at(-QM),x=E[0]*row.l,y=YC+(E[1]-YC)*row.l
      q=-QM-(1-row.l)*.09
      p=V(x,y,row.cap==='in'?contactZ(x,y)+.0018*(1-row.l*row.l):outerZ(x,y)-.0016-.003*(1-row.l*row.l))
    }else if(row.ring){
      q=row.q;const [x,y]=at(q)
      p=V(x,y,row.ring==='in'?contactZ(x,y):outerZ(x,y)-.0016*smooth(-.03,-QM,q))
    }else{
      const ci=at(-RC),zc=contactZ(ci[0],ci[1]),co=at(-RO),zo=outerZ(co[0],co[1])
      let z
      if(row.arc==='in'){q=-RC+RC*Math.cos(row.a);z=zc-RC+RC*Math.sin(row.a)}
      else if(row.wall!==undefined){q=BULGE*Math.sin(Math.PI*row.wall);z=zc-RC+(zo+RO-zc+RC)*row.wall}
      else{q=-RO+RO*Math.cos(row.a);z=zo+RO+RO*Math.sin(row.a)}
      const [x,y]=at(q);p=V(x,y,z)
    }
    p.row=row;p.q=q
    return p
  }
  const n=rows.length-1
  // Approximate arc length down the profile at the top edge, for the weave.
  const dist=[0]
  for(let i=1;i<=n;i++)dist.push(dist[i-1]+point(rows[i],.25).distanceTo(point(rows[i-1],.25)))
  m.grid(Math.round(112*detail),n,(u,v)=>{
    const f=v*n,i=Math.min(n-1,Math.floor(f)),a=point(rows[i],u),b=point(rows[i+1],u),w=f-i
    const p=a.clone().lerp(b,w);p.row=w<.5?a.row:b.row;p.q=a.q+(b.q-a.q)*w;p.d=dist[i]+(dist[i+1]-dist[i])*w
    return p
  },(p,nn,u)=>{
    const back=smooth(.3,.8,nn.z),base=smooth(-.168,-.182,p.y)*(1-back)
    const c=BLUE.clone().lerp(MESH,back).lerp(RUBBER,base)
    let ao=.58+.42*smooth(0,.03,contactZ(p.x,p.y)-p.z)
    const outer=p.row.ring==='out'||p.row.cap==='out'||(p.row.arc==='out'&&p.q<-.016)
    if(outer)ao*=1-.5*Math.exp(-(((p.q+.033)/.0055)**2))
    if(p.row.cap==='out')ao*=.4
    ao*=.84+.16*smooth(Y_BOT,Y_TOP,p.y)
    c.multiplyScalar(ao)
    const s=back>.5?SOFT_MESH:base>.5?SOFT_RUBBER:SOFT_FABRIC
    return {c,s,t:[u*FOOT.total/.024,p.d/.024]}
  },{wrap:true,flip:true})
}

function buildShell(m,detail){
  const RE=.0022,RR=.0032
  const rows=[]
  const col=u=>{const W=WIN.at(u),Nw=WIN.normal(u),O=RIM(Math.atan2(W[1]-YW,W[0]));return {W,Nw,O}}
  const edgeZ=c=>shellZ(c.W[0]+c.Nw[0]*RE,c.W[1]+c.Nw[1]*RE)
  const tag=(p,part,f)=>{p.part=part;p.f=f;return p}
  rows.push(c=>tag(V(c.W[0]-c.Nw[0]*.0008,c.W[1]-c.Nw[1]*.0008,floorZ(c.W[0],c.W[1])+.0004),'wall',0))
  for(const f of [.4,.75,1])rows.push(c=>{const z0=floorZ(c.W[0],c.W[1]),z1=edgeZ(c)+RE;return tag(V(c.W[0],c.W[1],z0+(z1-z0)*f),'wall',f)})
  for(let k=1;k<=4;k++){
    const a=Math.PI*(1+k/8)
    rows.push(c=>{const q=RE+RE*Math.cos(a);return tag(V(c.W[0]+c.Nw[0]*q,c.W[1]+c.Nw[1]*q,edgeZ(c)+RE+RE*Math.sin(a)),'edge',k/4)})
  }
  const rings=Math.round(14*Math.max(.7,detail))
  for(let k=1;k<=rings;k++){
    const w=k/rings
    rows.push(c=>{
      const ax=c.W[0]+c.Nw[0]*RE,ay=c.W[1]+c.Nw[1]*RE,bx=c.O.x-c.O.nx*RR,by=c.O.y-c.O.ny*RR
      const x=ax+(bx-ax)*w,y=ay+(by-ay)*w
      return tag(V(x,y,shellZ(x,y)),'top',w)
    })
  }
  for(let k=1;k<=4;k++){
    const a=-Math.PI/2+Math.PI/2*k/4
    rows.push(c=>{
      const zr=shellZ(c.O.x-c.O.nx*RR,c.O.y-c.O.ny*RR),q=-RR+RR*Math.cos(a)
      return tag(V(c.O.x+c.O.nx*q,c.O.y+c.O.ny*q,zr+RR+RR*Math.sin(a)),'rim',k/4)
    })
  }
  for(const f of [.5,1])rows.push(c=>{
    const z0=shellZ(c.O.x-c.O.nx*RR,c.O.y-c.O.ny*RR)+RR,z1=outerZ(c.O.x,c.O.y)+.0012
    return tag(V(c.O.x,c.O.y,z0+(z1-z0)*f),'side',f)
  })
  const n=rows.length-1
  m.grid(Math.round(150*detail),n,(u,v)=>{
    const c=col(u),f=v*n,i=Math.min(n-1,Math.floor(f)),a=rows[i](c),b=rows[i+1](c),w=f-i
    const p=a.clone().lerp(b,w);p.part=w<.5?a.part:b.part;p.f=a.part===b.part?a.f+(b.f-a.f)*w:(w<.5?a.f:b.f)
    return p
  },(p)=>{
    let ao=1,spill=0
    if(p.part==='wall'){ao=.48+.52*p.f;spill=.5*(1-p.f)}
    else if(p.part==='edge')ao=.97
    else if(p.part==='top')ao=1-.07*Math.exp(-((p.f/.1)**2))-.06*smooth(.8,1,p.f)
    else if(p.part==='rim')ao=.9
    else ao=.84-.34*p.f
    return {c:PEARL.clone().multiplyScalar(ao),s:[.34,0,1,spill],t:[p.x/.03,p.y/.03]}
  },{wrap:true})
}

function buildFloor(m,detail){
  m.grid(Math.round(96*detail),9,(u,v)=>{
    const W=WIN.at(u),l=1-(1-v)**1.6,x=W[0]*l,y=YW+(W[1]-YW)*l
    return V(x,y,floorZ(x,y))
  },(p)=>{
    const inside=-winSDF(p.x,p.y),r=Math.hypot(p.x,p.y-YW)
    const ao=.42+.58*smooth(0,.011,inside)
    const spill=.85*Math.exp(-(((inside-.0065)/.0045)**2))+.35*Math.exp(-((r/.014)**2))
    const grain=.94+.06*Math.sin(p.x*1900+Math.sin(p.y*1300)*2)
    return {c:MASK.clone().multiplyScalar(ao*grain),s:[.5,0,0,spill],t:[p.x/.03,p.y/.03]}
  },{wrap:true})
}

// The tiny board city: an SoC with a pearl tower, memory rows, side chips,
// corner packages, pearl bars, passives and gold buses running out to the
// glowing tram loop.
function buildCity(hard,glow){
  const down=V(0,0,-1),frame=(x,y,lift=0)=>({o:V(x,y,floorZ(x,y)-lift),x:V(-1,0,0),y:V(0,1,0),z:down})
  const chip=(x,y,w,h,d,c,s,lift=0,re=.0005)=>hard.slab(frame(x,YW+y,lift),w/2,h/2,Math.min(w,h)*.12,d,re,(p,n,row,hh)=>({
    c:c.clone().multiplyScalar(.62+.38*hh),s,t:[p.x/.03,p.y/.03]}),{arc:2,round:2})
  const graphite=[.42,.15,0,0],lid=[.3,1,0,0],pearlChip=[.36,0,.55,.15]
  // SoC, heat spreader and tower.
  chip(0,0,.022,.022,.0022,GRAPHITE,graphite)
  chip(0,0,.0165,.0165,.0008,GOLD,lid,.0022,.0003)
  chip(0,0,.0074,.0074,.0058,PEARL,[.34,0,.7,.35],.0030,.0011)
  const ring=(cx,cy,z,r,tube,c,s,mesher=hard,seg=20)=>{
    const pts=Array.from({length:seg+1},(_,k)=>{const a=k/seg*TAU;return V(cx+r*Math.cos(a),cy+r*Math.sin(a),z)})
    mesher.sweep(frames(pts,down,tube,tube,true),ringCircle(6),()=>({c,s,t:[0,0]}))
  }
  ring(0,YW,floorZ(0,YW)-.0088,.0031,.0006,hex('#ffffff'),[1.9,0,0,0],glow)
  for(const sx of [-1,1]){
    for(const x of [-.016,-.0055,.0055,.016])chip(x,sx*.026,.0042,.0105,.0016,SLATE,graphite)
    for(const y of [.009,-.009])chip(sx*.031,y,.010,.0085,.0024,GRAPHITE,graphite)
    for(const y of [.009,-.009])chip(sx*.031,y,.0064,.0052,.0006,COPPER,[.32,1,0,0],.0024,.0003)
    for(const y of [.036,-.036])chip(sx*.030,y,.0075,.0075,.0030,GRAPHITE,graphite)
    for(const y of [.036,-.036])chip(sx*.030,y,.0050,.0050,.0005,GOLD,lid,.0030,.0002)
    chip(0,sx*.047,.026,.0065,.0018,PEARL,pearlChip)
    chip(sx*.042,sx*.024,.0035,.006,.0013,SLATE,graphite)
    chip(sx*-.042,sx*.024,.0035,.006,.0013,SLATE,graphite)
  }
  // Passives: tiny two-tone blocks in street gaps.
  const r=rng(17),boxes=[[0,0,.0125,.0125],[0,.026,.022,.0065],[0,-.026,.022,.0065],[.031,0,.0065,.0135],[-.031,0,.0065,.0135],
    [.030,.036,.0045,.0045],[-.030,.036,.0045,.0045],[.030,-.036,.0045,.0045],[-.030,-.036,.0045,.0045],[0,.047,.0145,.0045],
    [0,-.047,.0145,.0045],[.042,.024,.0029,.0042],[-.042,.024,.0029,.0042],[.042,-.024,.0029,.0042],[-.042,-.024,.0029,.0042]]
  let placed=0
  for(let tries=0;tries<400&&placed<34;tries++){
    const x=(r()-.5)*.098,y=(r()-.5)*.118,rot=r()<.5,w=rot?.0016:.0009,h=rot?.0009:.0016
    if(winSDF(x,YW+y)>-.0112)continue
    if(boxes.some(([bx,by,hw,hh])=>Math.abs(x-bx)<hw+.0016&&Math.abs(y-by)<hh+.0016))continue
    boxes.push([x,y,w/2+.0006,h/2+.0006])
    chip(x,y,w,h,.0006,r()<.3?COPPER:SLATE,r()<.3?[.35,.9,0,0]:graphite,0,.00015)
    if(r()<.22)glowDot(glow,x,YW+y,floorZ(x,YW+y)-.0007,.00045)
    placed++
  }
  // Gold buses: parallel traces with 45 degree bends, flat on the mask.
  const trace=pts=>{
    const P=pts.map(([x,y])=>V(x,YW+y,floorZ(x,YW+y)-.00022))
    for(let k=1;k<P.length;k++){
      const a=P[k-1],b=P[k],d=V().subVectors(b,a),len=d.length(),side=V(-d.y,d.x,0).normalize().multiplyScalar(.0003)
      const first=hard.count
      for(const [p,o] of [[a,-1],[a,1],[b,-1],[b,1]])hard.vertex(p.clone().addScaledVector(side,o),V(0,0,-1),GOLD,[.28,1,0,.04],[0,0])
      hard.i.push(first,first+1,first+2,first+1,first+3,first+2)
      if(len<1e-6)hard.i.length-=6
    }
  }
  for(const sx of [-1,1]){
    for(let k=-4;k<=4;k++)trace([[k*.0023,sx*.0113],[k*.0023,sx*.0205]])
    for(let k=0;k<4;k++){const y=.0035+k*.0024;trace([[sx*.0113,y],[sx*.0258,y]]);trace([[sx*.0113,-y],[sx*.0258,-y]])}
    for(let k=0;k<3;k++){const y=.006+k*.0026;trace([[sx*.0362,y],[sx*.044,y],[sx*.0494,y+.0054]]);trace([[sx*.0362,-y],[sx*.044,-y],[sx*.0494,-y-.0054]])}
    for(let k=0;k<3;k++){const o=k*.0024;trace([[sx*(.0338+o),.0398-o],[sx*(.0398+o),.0458-o]]);trace([[sx*(.0338+o),-.0398+o],[sx*(.0398+o),-.0458+o]])}
    for(let k=-3;k<=3;k++)trace([[k*.0028,sx*.0502],[k*.0028,sx*.0545]])
    for(let k=0;k<3;k++){const x=.0126+k*.0024;trace([[sx*x,.0205],[sx*x,.0168],[sx*(x+.004),.0128]])}
  }
}
function glowDot(glow,x,y,z,r,base=1.6){
  glow.slab({o:V(x,y,z),x:V(-1,0,0),y:V(0,1,0),z:V(0,0,-1)},r,r,r,r*.4,r*.35,()=>({c:hex('#ffffff'),s:[base,0,0,0],t:[0,0]}),{arc:2,round:2})
}

// The tram loop: a light pipe on the mask, nodes at the chamfers, and the
// route that leaves the city across the shell to a brass terminal.
function addEmblem(hard){
  // Official Omarchy U+E900, inlaid in the pearl shell. The hard-surface
  // batch already carries enamel, so the badge needs no extra draw call.
  const unit=.042/1024
  for(const [left,bottom,right,top] of enamel){
    const w=(right-left)*unit,h=(top-bottom)*unit
    hard.grid(Math.ceil(w/.004),Math.ceil(h/.004),(u,v)=>{
      const x=-.045-(left-512)*unit-u*w
      const y=-.115+(bottom-512)*unit+v*h
      return V(x,y,shellZ(x,y)-.00052)
    },()=>({c:INK,s:[.39,.22,.78,0],t:[0,0]}))
  }
}
function buildLights(hard,glow,soft,detail){
  const segs=Math.round(160*detail),loopPts=[]
  for(let k=0;k<=segs;k++){
    const s=k/segs,W=WIN.at(s),N=WIN.normal(s),x=W[0]-N[0]*.0065,y=W[1]-N[1]*.0065
    const p=V(x,y,floorZ(x,y)-.0015);p.s=s;loopPts.push(p)
  }
  glow.sweep(frames(loopPts,V(0,0,-1),.0015,.0015,true),ringCircle(8),(p,n,along)=>({c:hex('#ffffff'),s:[1,1,along,0],t:[0,0]}))
  for(const s of [1/16,5/16,9/16,13/16].map(f=>f+.0)){
    const k=nearestOnLoop(loopPts,s),p=loopPts[k]
    const pts=Array.from({length:19},(_,i)=>{const a=i/18*TAU;return V(p.x+.0034*Math.cos(a),p.y+.0034*Math.sin(a),p.z-.0003)})
    hard.sweep(frames(pts,V(0,0,-1),.0008,.0008,true),ringCircle(6),()=>({c:BRASS,s:BRASS_SURF(.5),t:[0,0]}))
    glowDot(glow,p.x,p.y,p.z-.0004,.0021,2.1)
  }
  // Bezel: a brass line along the window's top edge.
  const bez=[]
  for(let k=0;k<=segs;k++){
    const s=k/segs,W=WIN.at(s),N=WIN.normal(s),x=W[0]+N[0]*.0011,y=W[1]+N[1]*.0011
    bez.push(V(x,y,shellZ(W[0]+N[0]*.0022,W[1]+N[1]*.0022)-.0006))
  }
  hard.sweep(frames(bez,V(0,0,-1),.00125,.00125,true),ringCircle(6),()=>({c:BRASS,s:BRASS_SURF(),t:[0,0]}))
  // Piping welt where the shell meets the soft body.
  const pipe=[]
  for(let k=0;k<=segs;k++){
    const O=RIM(-Math.PI+k/segs*TAU),x=O.x+O.nx*.0013,y=O.y+O.ny*.0013
    pipe.push(V(x,y,outerZ(x,y)-.0004))
  }
  soft.sweep(frames(pipe,V(0,0,-1),.0019,.0019,true),ringCircle(6),(p,n,along)=>({c:INK,s:SOFT_WEBBING,t:[along*40,0]}))
  // Route: leaves the city below the window, jogs 45 degrees, ends at a terminal.
  const path=[[.026,-.069],[.026,-.095],[.050,-.119],[.050,-.134]]
  const dense=[]
  for(let k=1;k<path.length;k++){
    const a=path[k-1],b=path[k],len=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.max(2,Math.ceil(len/.0012))
    for(let i=k===1?0:1;i<=m;i++){const t=i/m;dense.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}
  }
  const smoothPath=dense.map((p,i)=>{
    if(i===0||i===dense.length-1)return p
    let x=0,y=0,c=0
    for(let j=Math.max(0,i-3);j<=Math.min(dense.length-1,i+3);j++){x+=dense[j][0];y+=dense[j][1];c++}
    return [x/c,y/c]
  })
  const onShell=(lift)=>smoothPath.map(([x,y])=>V(x,y,shellZ(x,y)).addScaledVector(shellNormal(x,y),lift))
  const ups=smoothPath.map(([x,y])=>shellNormal(x,y))
  hard.sweep(frames(onShell(.0002),ups,.0046,.0006),ringBand(12,8,2),()=>({c:INK.clone().multiplyScalar(.7),s:[.5,0,0,.45],t:[0,0]}))
  glow.sweep(frames(onShell(.0001),ups,.0012,.0012),ringCircle(8),()=>({c:hex('#ffffff'),s:[1.25,0,0,0],t:[0,0]}))
  for(const [x,y,big] of [[.026,-.069,0],[.050,-.1385,1]]){
    const n=shellNormal(x,y),o=V(x,y,shellZ(x,y))
    hard.slab(standing(o.clone().addScaledVector(n,-.0003),n),big?.0042:.0030,big?.0042:.0030,big?.0042:.0030,.0011,.0007,
      ()=>({c:BRASS,s:BRASS_SURF(),t:[0,0]}),{arc:4,round:2})
    glowDot(glow,o.x+n.x*.0011,o.y+n.y*.0011,o.z+n.z*.0011,big?.0022:.0015,2)
  }
  // Four brass screws hold the shell.
  for(const a of [.62,2.52,-2.52,-.62]){
    const O=RIM(a),x=O.x-O.nx*.0095,y=O.y-O.ny*.0095,n=shellNormal(x,y)
    hard.slab(standing(V(x,y,shellZ(x,y)).addScaledVector(n,-.0002),n),.0021,.0021,.0021,.0007,.0006,
      (p,nn,row,hh)=>({c:BRASS.clone().multiplyScalar(.75+.25*hh),s:BRASS_SURF(),t:[0,0]}),{arc:3,round:2,dome:.0005})
  }
}
function nearestOnLoop(pts,s){
  let best=0,d=1
  pts.forEach((p,k)=>{const e=Math.min(Math.abs(p.s-s),1-Math.abs(p.s-s));if(e<d){d=e;best=k}})
  return best
}

// Top handle, zip and pulls.
function buildTop(hard,soft){
  // Handle: a webbing loop between two brass end caps on the top wall.
  const yTop=x=>TOP_EDGE(x)+BULGE*.9
  const hz=.004,pts=[]
  for(let k=0;k<=28;k++){
    const t=k/28,x=.031*Math.cos(Math.PI*t)
    pts.push(V(x,yTop(x)+.0012+.0165*Math.sin(Math.PI*t)**.85,hz-.006*Math.sin(Math.PI*t)))
  }
  const ups=pts.map(p=>V(p.x*.6,p.y-yTop(0)+.004,0).normalize())
  soft.sweep(frames(pts,ups,.0024,.020),ringBand(14,2.2,8),(p,n,along,q)=>({c:INK.clone().multiplyScalar(.95),s:SOFT_WEBBING,t:[along*7,q.u]}))
  for(const sx of [-1,1]){
    const x=sx*.031,o=V(x,yTop(x),hz)
    hard.slab({o,x:V(1,0,0),y:V(0,0,-1),z:V(0,1,0)},.0055,.0125,.003,.0048,.0016,
      (p,n,row,hh)=>({c:BRASS.clone().multiplyScalar(.7+.3*hh),s:BRASS_SURF(),t:[0,0]}),{arc:3,round:3})
  }
  // Clamshell zip round the gusset, from low on one side over the top.
  const zipF=.46,zipPts=[],zipUps=[]
  const s0=-.07,s1=.57,n=120
  for(let k=0;k<=n;k++){
    const s=s0+(s1-s0)*k/n,F=FOOT.at(s),N=FOOT.normal(s)
    const ci=[F[0]-N[0]*RC,F[1]-N[1]*RC],co=[F[0]-N[0]*RO,F[1]-N[1]*RO]
    const zc=contactZ(ci[0],ci[1])-RC,zo=outerZ(co[0],co[1])+RO,q=BULGE*Math.sin(Math.PI*zipF)+.0007
    zipPts.push(V(F[0]+N[0]*q,F[1]+N[1]*q,zc+(zo-zc)*zipF));zipUps.push(V(N[0],N[1],0))
  }
  soft.sweep(frames(zipPts,zipUps,.0062,.0013),ringBand(12,8,2),(p,nn,along,q)=>({
    c:(Math.abs(q.x)<.22?SLATE:INK).clone(),s:Math.abs(q.x)<.22?[.45,.2,1,0]:SOFT_WEBBING,t:[along*.7/.0021,q.u]}))
  // Two brass sliders meet at the top with ivory pull tabs.
  for(const sx of [-1,1]){
    const k=Math.round(n*(.25+sx*.016-s0)/(s1-s0)),p=zipPts[k],up=zipUps[k]
    hard.slab(standing(p.clone().addScaledVector(up,.0008),up,V(0,0,1)),.0045,.0032,.0012,.0030,.0011,
      (pp,nn,row,hh)=>({c:BRASS.clone().multiplyScalar(.72+.28*hh),s:BRASS_SURF(),t:[0,0]}),{arc:3,round:2})
    const tab=[0,1,2,3,4,5,6].map(i=>p.clone().addScaledVector(up,.0042+.0006*Math.sin(i/6*Math.PI)).add(V(0,-.0004*i*i/6,-.0034*i)))
    soft.sweep(frames(tab,up,.0046,.0016),ringBand(10,6,2),(pp,nn,along,q)=>({c:IVORY,s:SOFT_WEBBING,t:[along*2,q.u]}))
    const end=tab[6]
    hard.slab(standing(end.clone().addScaledVector(up,-.0003),up,V(0,0,1)),.0026,.0034,.0011,.0022,.0009,
      ()=>({c:BRASS,s:BRASS_SURF(),t:[0,0]}),{arc:3,round:2})
  }
}

// Rigid straps on Neon's stations, mirrored for the right side.
function buildStraps(hard,soft,glow,detail){
  const sideOut=[]
  for(const sx of [1,-1]){
    const mirror=v=>V(v[0]*sx,v[1],v[2])
    const st=STATIONS.map(({s,n})=>({s:mirror(s),n:mirror(n).normalize()}))
    // Padded section: from the pack's top seam over the shoulder to the lower chest.
    const x0=.080*sx,yt=TOP_EDGE(.080)
    const root=[V(x0,yt-.012,contactZ(x0,yt-.012)-.010),V(.083*sx,yt+.002,contactZ(.083,yt)+.002)]
    const thick=[.0065,.0070,.0100,.0100,.0090,.0080],wide=[.040,.042,.052,.054,.048,.042]
    const ctrl=[...root,...[1,2,3,4].map((i,j)=>st[i].s.clone().addScaledVector(st[i].n,.003+thick[j+2]/2))]
    const norms=[V(0,.6,-.8),V(.15*sx,.7,-.7).normalize(),...[1,2,3,4].map(i=>st[i].n)]
    const curve=new T.CatmullRomCurve3(ctrl,false,'centripetal')
    const steps=Math.round(64*detail),pts=[],ups=[],wd=[],th=[]
    for(let k=0;k<=steps;k++){
      const t=k/steps,f=t*(ctrl.length-1),i=Math.min(ctrl.length-2,Math.floor(f)),w=f-i
      pts.push(curve.getPoint(t));ups.push(norms[i].clone().lerp(norms[i+1],w).normalize())
      wd.push(wide[i]+(wide[i+1]-wide[i])*w);th.push(thick[i]+(thick[i+1]-thick[i])*w)
    }
    const fr=frames(pts,ups,0,0).map((f,k)=>({...f,sx:wd[k],sy:th[k]}))
    const band=ringBand(Math.round(26*Math.max(.7,detail)),5,2.4)
    soft.sweep(fr,band,(p,n,along,q)=>{
      const inner=q.y<-.1,edge=Math.abs(q.x)>.42
      const c=(inner?MESH:edge?INK:BLUE).clone().multiplyScalar(inner?.8:1)
      return {c,s:inner?SOFT_MESH:edge?SOFT_WEBBING:SOFT_FABRIC,t:[along*curve.getLength()/.024,q.u*2]}
    })
    // Ivory piping along both edges of the padded face.
    for(const e of [-1,1]){
      const pipe=fr.map(f=>f.o.clone().addScaledVector(f.b,e*.40*f.sx).addScaledVector(f.n,.40*f.sy))
      soft.sweep(frames(pipe,fr.map(f=>f.n),.0011,.0011),ringCircle(5),()=>({c:IVORY,s:SOFT_WEBBING,t:[0,0]}))
    }
    // Brass rivets where the strap leaves the pack.
    for(const k of [Math.round(steps*.07),Math.round(steps*.13)]){
      const f=fr[k],o=f.o.clone().addScaledVector(f.n,f.sy*.46)
      hard.slab(standing(o,f.n,f.t),.0021,.0021,.0021,.0010,.0008,(p,n,row,hh)=>({c:BRASS.clone().multiplyScalar(.75+.25*hh),s:BRASS_SURF(),t:[0,0]}),{arc:3,round:2,dome:.0004})
    }
    // Ladder-lock buckle at the lower chest.
    const end=fr[fr.length-1],lift=end.sy/2+.0012
    const bo=end.o.clone().addScaledVector(end.n,lift-.0018)
    const buckle={o:bo,x:end.b.clone(),y:end.t.clone(),z:end.n.clone()}
    for(const [ox,oy,hw,hh] of [[0,.0085,.025,.0026],[0,-.0085,.025,.0026],[.0225,0,.0025,.0085],[-.0225,0,.0025,.0085],[0,0,.021,.0018]]){
      const o=bo.clone().addScaledVector(buckle.x,ox).addScaledVector(buckle.y,oy)
      hard.slab({...buckle,o},hw,hh,.0012,.0026,.0009,(p,n,row,hh2)=>({c:BRASS.clone().multiplyScalar(.7+.3*hh2),s:BRASS_SURF(),t:[0,0]}),{arc:2,round:2})
    }
    // Webbing: lower chest, round the ribs, back to a brass D-ring on the pack.
    const sA=FOOT_SIDE(sx,-.150),F=FOOT.at(sA),N=FOOT.normal(sA)
    const ringPos=V(F[0]+N[0]*.0055,F[1]+N[1]*.0055,contactZ(F[0],F[1])-.012)
    const wctrl=[st[4].s.clone().addScaledVector(st[4].n,.0042),st[5].s.clone().addScaledVector(st[5].n,.0042),
      V(ringPos.x+N[0]*.006+.018*sx,ringPos.y+.004,ringPos.z+.026),ringPos.clone()]
    const wn=[st[4].n,st[5].n,V(N[0],0,-.3).normalize(),V(N[0],N[1],0).normalize()]
    const wc=new T.CatmullRomCurve3(wctrl,false,'centripetal'),wpts=[],wups=[]
    for(let k=0;k<=40;k++){
      const t=k/40,f=t*(wctrl.length-1),i=Math.min(wctrl.length-2,Math.floor(f)),w=f-i
      wpts.push(wc.getPoint(t));wups.push(wn[i].clone().lerp(wn[i+1],w).normalize())
    }
    const web=ringBand(12,8,2)
    soft.sweep(frames(wpts,wups,.025,.0022),web,(p,n,along,q)=>({c:INK.clone(),s:SOFT_WEBBING,t:[along*wc.getLength()/.012,q.u]}))
    // Webbing tail hanging from the buckle.
    const tail=[]
    for(let k=0;k<=12;k++){
      const t=k/12,y=st[4].s.y-.012-.055*t,z=st[4].s.z+(.236-.244)*t*.2,x=st[4].s.x+.002*sx*t
      tail.push(V(x,y,z).addScaledVector(st[4].n,.0062))
    }
    soft.sweep(frames(tail,st[4].n,.025,.0022),web,(p,n,along,q)=>({c:INK.clone(),s:SOFT_WEBBING,t:[along*5,q.u]}))
    const tip=tail[12]
    hard.slab({o:tip.clone().addScaledVector(st[4].n,-.0005),x:V(1,0,0),y:V(0,1,0),z:st[4].n.clone()},.0130,.0045,.0018,.0028,.0010,
      ()=>({c:BRASS,s:BRASS_SURF(),t:[0,0]}),{arc:3,round:2})
    // D-ring and the sewn tab that holds it to the pack.
    const dn=V(N[0],N[1],0).normalize(),dpts=[]
    for(let k=0;k<=24;k++){
      const a=k/24*TAU,cx=Math.cos(a),cy=Math.sin(a)
      dpts.push(ringPos.clone().addScaledVector(V(0,1,0),.0115*cy).addScaledVector(V(0,0,1),.0075*(cx>0?cx:cx*.55)))
    }
    hard.sweep(frames(dpts,dn,.0016,.0016,true),ringCircle(7),()=>({c:BRASS,s:BRASS_SURF(),t:[0,0]}))
    const tab=[ringPos.clone().addScaledVector(dn,-.0012).add(V(0,0,-.004)),ringPos.clone().addScaledVector(dn,-.0042).add(V(0,0,-.016))]
    soft.sweep(frames([tab[0],tab[0].clone().lerp(tab[1],.5),tab[1]],dn,.020,.0024),web,(p,n,along,q)=>({c:INK,s:SOFT_WEBBING,t:[along,q.u]}))
    sideOut.push({padded:pts,webbing:wpts,chest:fr})
  }
  // Sternum strap with a round brass magnetic buckle and a route light.
  const L=sideOut[0].chest,R=sideOut[1].chest
  const pick=fr=>fr.reduce((a,f)=>Math.abs(f.o.y-.065)<Math.abs(a.o.y-.065)?f:a,fr[0])
  const fl=pick(L),fr2=pick(R)
  const a=fl.o.clone().addScaledVector(fl.b,-.012*Math.sign(fl.b.x||1)).addScaledVector(fl.n,fl.sy*.5)
  const b=fr2.o.clone().addScaledVector(fr2.b,.012*Math.sign(fr2.b.x||1)).addScaledVector(fr2.n,fr2.sy*.5)
  const ster=[]
  for(let k=0;k<=24;k++){
    const t=k/24,p=a.clone().lerp(b,t)
    p.z=Math.max(p.z,.2600+.0040*Math.sin(Math.PI*t))+.0011
    ster.push(p)
  }
  soft.sweep(frames(ster,V(0,0,1),.018,.0022),ringBand(12,8,2),(p,n,along,q)=>({c:INK,s:SOFT_WEBBING,t:[along*20,q.u]}))
  const mid=ster[12]
  hard.slab({o:mid.clone().add(V(0,0,.0004)),x:V(-1,0,0),y:V(0,1,0),z:V(0,0,1)},.0115,.0115,.0115,.0050,.0022,
    (p,n,row,hh)=>({c:BRASS.clone().multiplyScalar(.72+.28*hh),s:BRASS_SURF(),t:[0,0]}),{arc:6,round:3,dome:.0006})
  glowDot(glow,mid.x,mid.y,mid.z+.0058,.0032,1.8)
  // flip the dot to face forward: it is a symmetric lens so either face reads
  return sideOut
}
function FOOT_SIDE(sx,y){
  let best=0,d=1
  for(let k=0;k<720;k++){
    const s=k/720,p=FOOT.at(s)
    if(Math.sign(p[0])!==sx)continue
    const e=Math.abs(p[1]-y)
    if(e<d){d=e;best=s}
  }
  return best
}

// Contact data for the jacket AO bake: footprint rim at the back panel and
// both strap centrelines, in mount space.
export const PACK_CONTACT=(()=>{
  const footprint=[]
  for(let k=0;k<64;k++){const s=k/64,F=FOOT.at(s);footprint.push([+F[0].toFixed(4),+F[1].toFixed(4),+contactZ(F[0],F[1]).toFixed(4)])}
  return {footprint,stations:STATIONS}
})()

/**
 * Builds the hero courier pack on the avatar's back mount.
 * @param {T.Group} mount CHEST-following mount (+X left, +Y up, -Z out of the back)
 * @param {object} world Circuit City world (optional quality, wave)
 * @returns {{root:T.Group,update:Function,dispose:Function,glow:object}}
 */
export function createPack(mount,world={}){
  const quality=world?.quality||'high'
  const detail=quality==='low'?.6:quality==='medium'?.8:1
  const maps={weave:weaveMap(),peel:peelMap()}
  const gain=uniform(1)
  const mats=materials(world,maps,gain)
  const soft=new Mesher(),hard=new Mesher(),glow=new Mesher()
  buildBody(soft,detail)
  buildShell(hard,detail)
  addEmblem(hard)
  buildFloor(hard,detail)
  buildCity(hard,glow)
  buildLights(hard,glow,soft,detail)
  buildTop(hard,soft)
  const straps=buildStraps(hard,soft,glow,detail)
  const root=new T.Group();root.name='CourierPack'
  const shadow=quality!=='low'
  const meshes=[[soft,mats.soft,'CourierPack_Soft',shadow],[hard,mats.hard,'CourierPack_Hard',shadow],[glow,mats.glow,'CourierPack_Light',false]].map(([m,mat,name,cast])=>{
    const o=new T.Mesh(m.geometry(),mat)
    o.name=name;o.castShadow=cast;o.receiveShadow=true
    root.add(o)
    return o
  })
  root.userData.straps=straps
  mount?.add(root)
  return {
    root,
    glow:gain,
    triangles:meshes.reduce((n,o)=>n+o.geometry.index.count/3,0),
    update(){},
    dispose(){
      root.removeFromParent()
      for(const o of meshes){o.geometry.dispose();o.material.dispose()}
      maps.weave.dispose();maps.peel.dispose()
    },
  }
}
