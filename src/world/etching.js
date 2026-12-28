import * as T from 'three/webgpu'
import {texture as sample,uv,float,mix,smoothstep,uniform,bumpMap} from 'three/tsl'
import {packageFor} from './silicon.js'
import {boardRoutes,restoreRoutes} from './etch-cache.js'
import routes from './board-routes.json' with {type:'json'}
import {boardMounts,random} from './layout.js'

// High-altitude copper layer. Each board gets one painted layer in the top
// face's UV space: gold buses routed between the real package edges at 45
// degrees, pin escapes, via fences, passives, fiducials and a guard ring.
// Board units are metres, x east and z south, origin at the board centre.

const DX=[1,1,0,-1,-1,-1,0,1],DZ=[0,1,1,1,0,-1,-1,-1],SQ=Math.SQRT2
const STEP=[1,SQ,1,SQ,1,SQ,1,SQ]
const GOLD=['#e7bb62','#e0ad55','#eac570','#d9a24e'],SILK='#dbe7df',DRILL='#071012'

class Grid{
  constructor(b,g){
    this.g=g;this.W=Math.ceil(b.w/g)+2;this.H=Math.ceil(b.d/g)+2
    this.x0=-b.w/2-g;this.z0=-b.d/2-g
    const n=this.n=this.W*this.H
    this.hard=new Uint8Array(n);this.owner=new Int16Array(n).fill(-1)
    this.used=new Uint8Array(n);this.cost=new Float32Array(n).fill(1)
    this.edge=new Float32Array(n)
  }
  // Eight headings per cell. Cached boards can draw all the fine detail
  // without allocating a second grid for the router's search history.
  prepareSearch(){
    const n=this.n
    this.clear=new Float32Array(n)
    this.G=new Float32Array(n*8);this.seen=new Uint32Array(n*8);this.done=new Uint32Array(n*8)
    this.came=new Int32Array(n*8);this.gen=0
  }
  x(i){return this.x0+(i+.5)*this.g}
  z(j){return this.z0+(j+.5)*this.g}
  i(x){return Math.floor((x-this.x0)/this.g)}
  j(z){return Math.floor((z-this.z0)/this.g)}
  rect(x0,z0,x1,z1,fn){
    const {g,W,H}=this
    const i0=Math.max(0,Math.ceil((x0-this.x0)/g-.5)),i1=Math.min(W-1,Math.floor((x1-this.x0)/g-.5))
    const j0=Math.max(0,Math.ceil((z0-this.z0)/g-.5)),j1=Math.min(H-1,Math.floor((z1-this.z0)/g-.5))
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)fn(j*W+i,i,j)
  }
  segment(ax,az,bx,bz,r,fn){
    const dx=bx-ax,dz=bz-az,L=dx*dx+dz*dz||1e-9
    this.rect(Math.min(ax,bx)-r,Math.min(az,bz)-r,Math.max(ax,bx)+r,Math.max(az,bz)+r,(k,i,j)=>{
      const px=this.x(i)-ax,pz=this.z(j)-az
      const t=Math.max(0,Math.min(1,(px*dx+pz*dz)/L)),ex=px-t*dx,ez=pz-t*dz
      if(ex*ex+ez*ez<=r*r)fn(k,i,j)
    })
  }
  line(pts,r,fn){for(let k=1;k<pts.length;k++)this.segment(...pts[k-1],...pts[k],r,fn)}
  free(pts,r,self=-2){
    let ok=true
    this.line(pts,r,k=>{if(this.used[k]||(this.hard[k]&&this.owner[k]!==self))ok=false})
    return ok
  }
  // Chamfer distance in metres from every seed cell.
  distance(out,seed){
    const {W,H,g}=this,d=g*SQ,BIG=1e9
    for(let k=0;k<this.n;k++)out[k]=seed(k)?0:BIG
    for(let j=1;j<H;j++)for(let i=1;i<W-1;i++){
      const k=j*W+i;let v=out[k];if(!v)continue
      v=Math.min(v,out[k-1]+g,out[k-W]+g,out[k-W-1]+d,out[k-W+1]+d);out[k]=v
    }
    for(let j=H-2;j>=0;j--)for(let i=W-2;i>0;i--){
      const k=j*W+i;let v=out[k];if(!v)continue
      v=Math.min(v,out[k+1]+g,out[k+W]+g,out[k+W+1]+d,out[k+W-1]+d);out[k]=v
    }
  }
}

class Heap{
  constructor(){this.k=new Float64Array(4096);this.v=new Int32Array(4096);this.n=0}
  push(key,val){
    if(this.n===this.k.length){
      const k=new Float64Array(this.n*2),v=new Int32Array(this.n*2)
      k.set(this.k);v.set(this.v);this.k=k;this.v=v
    }
    let i=this.n++
    while(i>0){const p=(i-1)>>1;if(this.k[p]<=key)break;this.k[i]=this.k[p];this.v[i]=this.v[p];i=p}
    this.k[i]=key;this.v[i]=val
  }
  pop(){
    const top=this.v[0],key=this.k[--this.n],val=this.v[this.n]
    let i=0
    for(;;){
      let c=2*i+1;if(c>=this.n)break
      if(c+1<this.n&&this.k[c+1]<this.k[c])c++
      if(this.k[c]>=key)break
      this.k[i]=this.k[c];this.v[i]=this.v[c];i=c
    }
    this.k[i]=key;this.v[i]=val
    return top
  }
}

// 45-degree router: states are (cell, heading); a heading may change by one
// octant per step, so every bend is 45 degrees and runs stay straight.
function route(G,s0,d0,s1,d1,need,turn,budget,heap){
  const {W,hard,clear,cost,G:gs,seen,done,came}=G
  const gen=++G.gen,gi=s1%W,gj=(s1/W)|0
  const h=(c)=>{const dx=Math.abs(c%W-gi),dz=Math.abs(((c/W)|0)-gj);return (Math.max(dx,dz)+(SQ-1)*Math.min(dx,dz))*.9}
  heap.n=0
  const st0=s0*8+d0;gs[st0]=0;seen[st0]=gen;heap.push(h(s0),st0)
  let count=0
  while(heap.n){
    const st=heap.pop()
    if(done[st]===gen)continue
    done[st]=gen
    const c=st>>3,d=st&7
    if(c===s1&&d===d1){
      const path=[]
      for(let s=st;;s=came[s]){path.push(s);if(s===st0)break}
      return path.reverse()
    }
    if(++count>budget)return null
    const ci=c%W,cj=(c/W)|0,gc=gs[st]
    for(let q=0;q<3;q++){
      const nd=q===0?d:q===1?(d+1)&7:(d+7)&7
      const ni=ci+DX[nd],nj=cj+DZ[nd],nc=nj*W+ni
      if(hard[nc]||clear[nc]<need)continue
      if(nd&1&&(hard[cj*W+ni]||hard[nj*W+ci]))continue
      const ns=nc*8+nd
      if(done[ns]===gen)continue
      const ng=gc+STEP[nd]*cost[nc]+(q?turn:0)
      if(seen[ns]===gen&&ng>=gs[ns])continue
      seen[ns]=gen;gs[ns]=ng;came[ns]=st
      heap.push(ng+h(nc),ns)
    }
  }
  return null
}

function inside(poly,x,z){
  let hit=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [xi,zi]=poly[i],[xj,zj]=poly[j]
    if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)hit=!hit
  }
  return hit
}
function inset(poly,o){
  return poly.map((p,i)=>{
    const a=poly[(i+poly.length-1)%poly.length],b=poly[(i+1)%poly.length]
    const n1=normal(a,p),n2=normal(p,b),mx=n1[0]+n2[0],mz=n1[1]+n2[1],ml=Math.hypot(mx,mz)||1
    const ux=mx/ml,uz=mz/ml,k=o/Math.max(.3,ux*n1[0]+uz*n1[1])
    const q=[p[0]+ux*k,p[1]+uz*k]
    return inside(poly,q[0],q[1])?q:[p[0]-ux*k,p[1]-uz*k]
  })
}
function normal(a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [-dz/l,dx/l]}
function offsetLine(pts,o){
  return pts.map((p,i)=>{
    const n1=i>0?normal(pts[i-1],p):null,n2=i<pts.length-1?normal(p,pts[i+1]):null
    if(n1&&n2){
      const mx=n1[0]+n2[0],mz=n1[1]+n2[1],ml=Math.hypot(mx,mz)||1,ux=mx/ml,uz=mz/ml
      const k=o/Math.max(.5,ux*n1[0]+uz*n1[1])
      return [p[0]+ux*k,p[1]+uz*k]
    }
    const n=n1||n2
    return [p[0]+n[0]*o,p[1]+n[1]*o]
  })
}
function trim(pts,end,len){
  // Shorten a polyline by len at its start (end=0) or finish (end=1).
  const p=end?pts.slice().reverse():pts.slice()
  let left=len
  while(p.length>2){
    const l=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1])
    if(l>left)break
    left-=l;p.shift()
  }
  const l=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1])||1,t=Math.min(.95,left/l)
  p[0]=[p[0][0]+(p[1][0]-p[0][0])*t,p[0][1]+(p[1][1]-p[0][1])*t]
  return end?p.reverse():p
}

// Street lanes painted by the substrate (src/world/substrate.js boardTexture).
function lanes(b){
  const {w,d}=b,out=[]
  const v=(x,z,len,width)=>out.push({x0:x-width/2,x1:x+width/2,z0:z-len/2,z1:z+len/2,vertical:true,width})
  const hz=(x,z,len,width)=>out.push({x0:x-len/2,x1:x+len/2,z0:z-width/2,z1:z+width/2,vertical:false,width})
  if(b.id==='fsd'){for(const x of [-104,104])v(x,-d/4,d/2,11.4);hz(0,1,w,11.4)}
  else if(b.id==='orbit'){v(0,0,d,10);hz(0,-8,w,10)}
  else if(b.id!=='halo'){for(const x of [-104,0,104])v(x,0,d,x?7.8:9.6);for(const z of [0,44,-17])hz(0,z,w,z===0?15.5:8)}
  return out
}
// Printed legends that stay readable: boxes in board metres.
function legends(b,footprints){
  const {w,d}=b,out=[]
  const box=(x0,z0,x1,z1)=>out.push([x0,z0,x1,z1])
  if(b.id==='halo'){box(-40,-22.5,0,-17.5);box(-2,18,42,22)}
  else{
    box(-36,-d/2+2.5,36,-d/2+11.5)
    box(-34,d/2-14.5,34,d/2-9)
    box(-w/2+4,8,-w/2+10,52)
    const count=Math.min(5,Math.floor((d/2-9)/11))
    for(const s of [-1,1])box(s*(w/2-4)-2.6,-count*11-4.5,s*(w/2-4)+2.6,count*11+4.5)
  }
  for(const f of footprints||[]){
    if(!f.label)continue
    const rw=f.w/2+1,rd=f.d/2+1,h=Math.min(1.74,f.w/2)
    box(f.x-rw-1,f.z+rd+.2,f.x-rw+f.label.length*h*.66+.6,f.z+rd+2.3+h*.4)
  }
  return out
}
function leadsOf(item,vertical){
  // Mirrors the gull-wing lead placement in src/world/silicon.js packageArt.
  const {w,d}=item,length=vertical?d:w,breadth=vertical?w:d,s=Math.min(w,d)
  if(length<breadth*.56)return null
  const pin=Math.min(1.13,s*.07)
  const count=Math.max(4,Math.min(28,Math.floor((length-1.82)/(pin*1.67))))
  return {count,pitch:(length-2.1)/count,at:i=>((i+.5)/count-.5)*(length-2.1)}
}

function plan(world,a,S){
  const b=a.b,{w,d}=b,rng=random(b.seed*7919+5)
  const G=new Grid(b,S.g),poly=b.polygon
  // Board interior and distance from the outline.
  G.distance(G.edge,k=>!inside(poly,G.x(k%G.W),G.z((k/G.W)|0)))
  for(let k=0;k<G.n;k++)if(G.edge[k]<S.rim)G.hard[k]=1
  const items=[]
  for(const p of a.parts){
    const q=packageFor(b,p)
    if(q)items.push({id:p.id,kind:p.kind,x:p.x,z:p.z,w:q.w,d:q.d,angle:0,pkg:true,silicon:q.silicon,margin:q.silicon?1.1:2.15})
    else items.push({id:p.id,kind:p.kind,x:p.x,z:p.z,w:p.w,d:p.d,angle:p.angle||0,pkg:false,margin:1.1})
  }
  for(const f of a.footprints||[]){
    if(f.pass||items.some(q=>Math.abs(q.x-f.x)<2&&Math.abs(q.z-f.z)<2))continue
    items.push({id:'',kind:f.circle?'round':'footprint',x:f.x,z:f.z,w:f.w,d:f.d,angle:0,pkg:false,margin:1.1,circle:f.circle})
  }
  const streets=lanes(b)
  for(const r of streets)G.rect(r.x0-S.lane,r.z0-S.lane,r.x1+S.lane,r.z1+S.lane,k=>{G.hard[k]=1;G.owner[k]=-1})
  for(const [x0,z0,x1,z1] of legends(b,a.footprints))G.rect(x0,z0,x1,z1,k=>{G.hard[k]=1;G.owner[k]=-1})
  for(const [x,z,r] of boardMounts(b))G.rect(x-r-3,z-r-3,x+r+3,z+r+3,(k,i,j)=>{
    if(Math.hypot(G.x(i)-x,G.z(j)-z)<r+3){G.hard[k]=1;G.owner[k]=-1}
  })
  items.forEach((q,n)=>{
    q.n=n;q.slots=[[],[],[],[]]
    const m=q.margin,c=Math.cos(q.angle),s=Math.sin(q.angle)
    const ex=(Math.abs(c)*q.w+Math.abs(s)*q.d)/2+m,ez=(Math.abs(s)*q.w+Math.abs(c)*q.d)/2+m
    G.rect(q.x-ex,q.z-ez,q.x+ex,q.z+ez,(k,i,j)=>{
      const dx=G.x(i)-q.x,dz=G.z(j)-q.z,u=dx*c+dz*s,v=-dx*s+dz*c
      if(q.circle?Math.hypot(u,v)>q.w/2+m:Math.abs(u)>q.w/2+m||Math.abs(v)>q.d/2+m)return
      G.hard[k]=1;G.owner[k]=n
    })
  })
  return {b,w,d,G,items,streets,rng,poly,S,commits:0}
}

// An endpoint is a side of a package: 0 east, 1 south, 2 west, 3 north.
const SIDE_DIR=[0,2,4,6]
function sideFrame(q,side){
  const vertical=side===0||side===2,sign=side===0||side===1?1:-1
  return {vertical,sign,normal:vertical?[sign,0]:[0,sign],lateral:vertical?[0,1]:[1,0],
    half:(vertical?q.w:q.d)/2,span:(vertical?q.d:q.w)/2,cx:q.x,cz:q.z}
}
function sidesToward(q,t){
  const vx=(t.x-q.x)/(q.w/2+12),vz=(t.z-q.z)/(q.d/2+12)
  const ex=vx>0?0:2,ez=vz>0?1:3
  return Math.abs(vx)>Math.abs(vz)?[ex,ez]:[ez,ex]
}
function slotOn(P,q,side,t,n,source=true,busPitch=0){
  const f=sideFrame(q,side),{S}=P
  const leaded=q.pkg&&!q.silicon
  const leads=leaded&&source?leadsOf(q,f.vertical):null
  if(leaded&&!leadsOf(q,f.vertical))return null
  const pitch=leads?leads.pitch:busPitch||S.pitch
  if(leads&&(pitch<S.pitch*.82||pitch>S.pitch*1.5))return null
  const target=f.vertical?t.z-q.z:t.x-q.x
  const free=(lo,hi)=>q.slots[side].every(([a,b])=>hi+S.gap<a||lo-S.gap>b)
  const options=[]
  if(leads){
    if(leads.count<n)n=leads.count
    for(let i=0;i+n<=leads.count;i++){
      const lo=leads.at(i)-pitch/2,hi=leads.at(i+n-1)+pitch/2
      options.push({lo,hi,mid:(lo+hi)/2,first:i})
    }
  }else{
    const half=(n-1)/2*pitch+S.trace/2,limit=f.span-S.corner-half
    if(limit<0)return null
    for(let m=-limit;m<=limit+1e-6;m+=S.g/2)options.push({lo:m-half,hi:m+half,mid:m})
  }
  options.sort((x,y)=>Math.abs(x.mid-target)-Math.abs(y.mid-target))
  for(const o of options)if(free(o.lo,o.hi))return {...o,side,n,pitch,frame:f,leads}
  return null
}
function endPoint(q,slot,out){
  // Where traces start (or finish): pad ends, or under a BGA edge.
  const f=slot.frame,reach=q.silicon?-1.1:q.pkg?1.95:-.4
  const off=f.half+reach+out
  return [f.cx+f.normal[0]*off+f.lateral[0]*slot.mid,f.cz+f.normal[1]*off+f.lateral[1]*slot.mid]
}

function clearFor(P,A,B){
  const key=A.n<B.n?A.n+'|'+B.n:B.n+'|'+A.n
  if(P.clearKey===key&&P.clearAt===P.commits)return
  const {G}=P
  G.distance(G.clear,k=>G.hard[k]&&G.owner[k]!==A.n&&G.owner[k]!==B.n)
  P.clearKey=key;P.clearAt=P.commits
}
// Both the cached route and a fresh search reserve the same corridors.
function reserveBus(P,{line,hw,A,B,sa,sb,ta,tb}){
  const {G,S}=P
  G.line(line,hw+.15,k=>{if(G.owner[k]<0||(G.owner[k]!==A.n&&G.owner[k]!==B.n)){G.hard[k]=1;G.owner[k]=-1}G.used[k]=1})
  G.line(line,hw+S.gap+4,k=>{if(!G.hard[k])G.cost[k]=Math.min(G.cost[k],.72)})
  A.slots[sa].push([ta.lo,ta.hi]);B.slots[sb].push([tb.lo,tb.hi]);P.commits++
}

function routeBus(P,net,heap,stats){
  const {G,S}=P,{a:A,b:B}=net
  const tried=new Set()
  clearFor(P,A,B)
  for(const n0 of [net.n,Math.ceil(net.n*.6),3]){
    if(n0<3||tried.has(n0))continue
    tried.add(n0)
    for(const sa of sidesToward(A,B))for(const sb of sidesToward(B,A)){
      const ta=slotOn(P,A,sa,B,n0);if(!ta)continue
      const n=ta.n,tb=slotOn(P,B,sb,A,n,false,ta.pitch);if(!tb)continue
      const hw=(n-1)/2*ta.pitch+S.trace/2,need=hw+S.gap+S.g*.3
      if(stats.searches>=S.searches)return null
      const cell=(q,slot)=>{
        const f=slot.frame
        for(let o=q.margin+S.g*.6;o<q.margin+S.g*4;o+=S.g*.5){
          const x=f.cx+f.normal[0]*(f.half+o)+f.lateral[0]*slot.mid,z=f.cz+f.normal[1]*(f.half+o)+f.lateral[1]*slot.mid
          const c=G.j(z)*G.W+G.i(x)
          if(!G.hard[c]&&G.clear[c]>=need)return c
        }
        return -1
      }
      const c0=cell(A,ta),c1=cell(B,tb)
      if(c0<0||c1<0){stats.blocked++;continue}
      const path=route(G,c0,SIDE_DIR[sa],c1,(SIDE_DIR[sb]+4)&7,need,S.turn,S.budget,heap)
      stats.searches++
      if(!path)continue
      // Cell centres to a polyline, shifted so traces land on exact lead positions.
      const pts=[]
      for(let k=0;k<path.length;k++){
        const c=path[k]>>3,dir=path[k]&7,next=path[k+1]
        if(k===0||k===path.length-1||(next!==undefined&&(next&7)!==dir))pts.push([G.x(c%G.W),G.z((c/G.W)|0)])
      }
      const fa=ta.frame,shiftA=ta.mid-(fa.vertical?pts[0][1]-A.z:pts[0][0]-A.x)
      for(const p of pts){p[0]+=fa.lateral[0]*shiftA;p[1]+=fa.lateral[1]*shiftA}
      const fb=tb.frame,last=pts[pts.length-1]
      const endB=fb.vertical?[fb.cx+fb.normal[0]*(fb.half+(B.silicon?-1.1:B.pkg?B.margin+.4:-.4)),last[1]]
        :[last[0],fb.cz+fb.normal[1]*(fb.half+(B.silicon?-1.1:B.pkg?B.margin+.4:-.4))]
      const startA=fa.vertical?[fa.cx+fa.normal[0]*(fa.half+(A.silicon?-1.1:A.pkg?1.95:-.4)),pts[0][1]]
        :[pts[0][0],fa.cz+fa.normal[1]*(fa.half+(A.silicon?-1.1:A.pkg?1.95:-.4))]
      const past=fb.vertical?(last[0]-B.x)*fb.normal[0]:(last[1]-B.z)*fb.normal[1]
      const goal=fb.half+(B.silicon?-1.1:B.pkg?B.margin+.4:-.4)
      const line=[startA,...pts,...(past-goal>.3?[endB]:[])].filter((p,k,arr)=>!k||Math.hypot(p[0]-arr[k-1][0],p[1]-arr[k-1][1])>.05)
      reserveBus(P,{line,hw,A,B,sa,sb,ta,tb})
      return {line,n,pitch:ta.pitch,hw,A,B,sa,sb,ta,tb,viaEnd:!B.silicon&&B.pkg,tier:net.tier}
    }
  }
  return null
}

function nets(P){
  const ends=P.items.filter(q=>!q.angle&&(q.pkg||q.kind==='connector'||q.kind==='slot'))
  const out=[],seen=new Set(),dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
  const add=(p,q,n,tier)=>{
    const key=p.n<q.n?p.n+'|'+q.n:q.n+'|'+p.n
    if(seen.has(key))return
    seen.add(key);out.push({a:p,b:q,n,tier,length:dist(p,q)})
  }
  const reach=P.S.reach
  for(const h of ends.filter(q=>q.silicon)){
    const near=ends.filter(q=>q!==h).sort((p,q)=>dist(h,p)-dist(h,q)).slice(0,8)
    for(const q of near)if(dist(h,q)<reach*1.35)add(h,q,q.kind==='memory'?10:q.silicon?9:q.kind==='slot'?9:7,0)
  }
  for(const p of ends){
    if(p.kind==='connector'){
      const q=ends.filter(o=>o.kind!=='connector').sort((u,v)=>dist(p,u)-dist(p,v))[0]
      if(q&&dist(p,q)<reach)add(q,p,5,1)
      continue
    }
    for(const q of ends.filter(o=>o!==p&&o.kind!=='connector').sort((u,v)=>dist(p,u)-dist(p,v)).slice(0,3))
      if(dist(p,q)<reach*.9)add(p,q,p.silicon||q.silicon?7:5,1)
  }
  return out.sort((p,q)=>p.tier-q.tier||p.length-q.length)
}

// Advance from (x,z) along an octant until any cell across the swept width is taken.
function march(G,x,z,dir,len,r,self=-2){
  const ux=DX[dir]/STEP[dir],uz=DZ[dir]/STEP[dir],nx=-uz,nz=ux,h=Math.min(.5,G.g)
  let t=0
  for(;t+h<=len;t+=h){
    const px=x+ux*(t+h),pz=z+uz*(t+h)
    for(let o=-r;o<=r+1e-6;o+=h){
      const i=G.i(px+nx*o),j=G.j(pz+nz*o)
      if(i<1||j<1||i>=G.W-1||j>=G.H-1)return t
      const k=j*G.W+i
      if(G.used[k]||(G.hard[k]&&G.owner[k]!==self))return t
    }
  }
  return t
}
function along(p,dir,t){return [p[0]+DX[dir]/STEP[dir]*t,p[1]+DZ[dir]/STEP[dir]*t]}

// Buses that leave unused lead runs and flow into the open field, turning at
// 45 degrees and dropping to inner layers through staggered vias.
function grow(P,paint,stats){
  const {G,S,items,rng}=P
  let made=0
  for(const q of items){
    if(!q.pkg)continue
    for(let side=0;side<4&&made<S.grow;side++){
      const f=sideFrame(q,side),leads=q.silicon?null:leadsOf(q,f.vertical)
      if(!q.silicon&&!leads)continue
      const pitch=leads?leads.pitch:S.pitch
      if(pitch<S.pitch*.78||pitch>S.pitch*1.6)continue
      const count=leads?leads.count:Math.floor((f.span*2-3.2)/pitch)
      const at=i=>leads?leads.at(i):((i+.5)/count-.5)*(f.span*2-3.2)
      const busy=i=>q.slots[side].some(([lo,hi])=>at(i)>lo-pitch*.75&&at(i)<hi+pitch*.75)
      for(let i=0;i<count;){
        while(i<count&&busy(i))i++
        let j=i;while(j<count&&!busy(j))j++
        if(j-i>=3){
          const n=Math.min(j-i,3+Math.floor(rng()*6)),first=i+Math.floor(rng()*(j-i-n+1))
          const lo=at(first)-pitch/2,hi=at(first+n-1)+pitch/2,mid=(lo+hi)/2
          const hw=(n-1)/2*pitch+S.trace/2,r=hw+S.gap*.6
          const d0=SIDE_DIR[side],base=f.half+q.margin+.2
          const s0=[f.cx+f.normal[0]*base+f.lateral[0]*mid,f.cz+f.normal[1]*base+f.lateral[1]*mid]
          const l1=march(G,...s0,d0,3+rng()*9,r,q.n)
          if(l1>=1.5){
            const p1=along(s0,d0,l1),turn=rng()<.5?1:-1
            let best=null
            for(const tt of [turn,-turn]){
              const d1=(d0+tt+8)&7,l2=march(G,...p1,d1,5+rng()*12,r,q.n)
              if(l2<3)continue
              const p2=along(p1,d1,l2),d2=rng()<.6?d0:(d0+2*tt+8)&7
              const l3=march(G,...p2,d2,10+rng()*40,r,q.n)
              const total=l1+l2+l3
              if(!best||total>best.total)best={total,pts:[p1,p2,along(p2,d2,l3)],l3}
            }
            if(best&&best.total>=9){
              const start=[f.cx+f.normal[0]*(f.half+(q.silicon?-1.1:1.95))+f.lateral[0]*mid,f.cz+f.normal[1]*(f.half+(q.silicon?-1.1:1.95))+f.lateral[1]*mid]
              const line=[start,s0,...best.pts].filter((p,k,arr)=>!k||Math.hypot(p[0]-arr[k-1][0],p[1]-arr[k-1][1])>.4)
              G.line(line,hw+.15,k=>{if(G.owner[k]!==q.n){G.hard[k]=1;G.owner[k]=-1}G.used[k]=1})
              q.slots[side].push([lo,hi])
              const color=GOLD[made%GOLD.length]
              for(let k=0;k<n;k++){
                let pts=offsetLine(line,(k-(n-1)/2)*pitch)
                if(k%2)pts=trim(pts,1,S.stagger)
                const e=pts[pts.length-1]
                paint.trace(pts,S.trace,color);paint.via(e[0],e[1],S.via,color)
              }
              made++;stats.traces+=n
            }
          }
        }
        i=j
      }
    }
  }
  stats.grown=made
}

// Paint primitives collected during layout, then flushed in layer order.
function painter(){
  const L={tent:[],clear:[],gold:[],drill:[],silk:[],text:[]}
  return {
    L,
    trace(pts,width,color,tier='gold'){
      if(tier==='tent')L.tent.push({pts,width,color})
      else{L.clear.push({pts,width:width+.62});L.gold.push({pts,width,color})}
    },
    via(x,z,r,color=GOLD[0],tented=false){
      if(tented){L.tent.push({circle:[x,z,r],color});L.drill.push({circle:[x,z,r*.36],tent:true});return}
      L.clear.push({circle:[x,z,r+.34]});L.gold.push({circle:[x,z,r],color});L.drill.push({circle:[x,z,r*.44]})
    },
    pad(x,z,w,d,color=GOLD[1]){L.clear.push({rect:[x,z,w+.5,d+.5]});L.gold.push({rect:[x,z,w,d],color})},
    body(x,z,w,d,color){L.silk.push({rect:[x,z,w,d],color})},
    ring(pts,width,color){L.clear.push({pts,width:width+.6,closed:true});L.gold.push({pts,width,color,closed:true})},
    text(s,x,z,h,rot=0,align='left'){L.text.push({s,x,z,h,rot,align})},
    outline(x,z,w,d,width=.16){L.silk.push({stroke:[x,z,w,d],width})}
  }
}

function search(P,stats){
  P.G.prepareSearch()
  const heap=new Heap(),buses=[]
  for(const net of nets(P)){
    const bus=routeBus(P,net,heap,stats)||routeBus(P,{...net,a:net.b,b:net.a},heap,stats)
    if(bus)buses.push(bus)
  }
  return buses
}

function lay(P,paint,stats,buses){
  const {G,S,items,rng,b}=P
  stats.buses=buses.length;stats.traces=0
  for(const bus of buses){
    const color=GOLD[(bus.A.n+bus.B.n)%GOLD.length]
    for(let k=0;k<bus.n;k++){
      const o=(k-(bus.n-1)/2)*bus.pitch
      let pts=offsetLine(bus.line,o)
      if(bus.viaEnd){
        if(k%2)pts=trim(pts,1,S.stagger)
        const e=pts[pts.length-1]
        paint.via(e[0],e[1],S.via,color)
      }
      paint.trace(pts,S.trace,color)
      stats.traces++
    }
  }
  grow(P,paint,stats)
  // Pin escapes on unused leads and dog-bone vias around BGA packages.
  for(const q of items){
    if(!q.pkg)continue
    for(let side=0;side<4;side++){
      const f=sideFrame(q,side),leads=q.silicon?null:leadsOf(q,f.vertical)
      if(!q.silicon&&!leads)continue
      const count=leads?leads.count:Math.floor((f.span*2-3)/S.pitch)
      for(let i=0;i<count;i++){
        const m=leads?leads.at(i):((i+.5)/count-.5)*(f.span*2-3)
        if(q.slots[side].some(([lo,hi])=>m>lo-S.pitch*.7&&m<hi+S.pitch*.7))continue
        if(rng()<.18)continue
        const r0=f.half+(q.silicon?-.8:1.95),len=(i%2?S.stagger+1.2:1.2)+(q.silicon?1.3:0)
        const p0=[f.cx+f.normal[0]*r0+f.lateral[0]*m,f.cz+f.normal[1]*r0+f.lateral[1]*m]
        const p1=[p0[0]+f.normal[0]*len,p0[1]+f.normal[1]*len]
        const probe=[[p0[0]+f.normal[0]*(q.margin+.3-r0+f.half),p0[1]+f.normal[1]*(q.margin+.3-r0+f.half)],p1]
        if(!G.free(probe,S.via+.25,q.n))continue
        G.line([p0,p1],S.via+.3,k=>{G.used[k]=1})
        paint.trace([p0,p1],S.trace*.82,GOLD[1])
        paint.via(p1[0],p1[1],S.via*.86,GOLD[1])
        stats.escapes=(stats.escapes||0)+1
      }
    }
  }
  return buses
}

function dress(P,paint,stats){
  const {G,S,rng,b,streets,poly,items}=P
  const put=(x,z,r)=>{
    const i=G.i(x),j=G.j(z);if(i<1||j<1||i>=G.W-1||j>=G.H-1)return false
    let ok=true
    G.rect(x-r,z-r,x+r,z+r,k=>{if(G.used[k]||G.hard[k])ok=false})
    if(ok)G.rect(x-r,z-r,x+r,z+r,k=>{G.used[k]=1})
    return ok
  }
  // Guard ring and stitching vias following the true outline and cutouts.
  const ring=inset(poly,S.ringInset)
  paint.ring(ring,S.ringWidth,GOLD[2])
  for(let i=0;i<ring.length;i++){
    const p=ring[i],q=ring[(i+1)%ring.length],l=Math.hypot(q[0]-p[0],q[1]-p[1])
    for(let t=S.ringStep*.5;t<l-1;t+=S.ringStep)paint.via(p[0]+(q[0]-p[0])*t/l,p[1]+(q[1]-p[1])*t/l,S.via*.8,GOLD[2])
  }
  // Global fiducials in three corners, an asymmetric set like a real panel.
  const corners=[[-1,-1],[1,1],[-1,1]]
  for(const [sx,sz] of corners){
    for(let t=S.fid*2.5;t<60;t+=1){
      const x=sx*(b.w/2-t),z=sz*(b.d/2-t*.92)
      const c=G.j(z)*G.W+G.i(x)
      if(G.edge[c]<S.fid*2.4||!put(x,z,S.fid*1.7))continue
      paint.L.clear.push({circle:[x,z,S.fid*2.15]})
      paint.L.gold.push({circle:[x,z,S.fid],color:GOLD[2]})
      paint.L.gold.push({arc:[x,z,S.fid*2.55,S.fid*.26],color:GOLD[3]})
      stats.fiducials=(stats.fiducials||0)+1
      break
    }
  }
  // Local fiducials across each processor's diagonal.
  for(const q of items)if(q.silicon)for(const [sx,sz] of [[-1,-1],[1,1]]){
    const x=q.x+sx*(q.w/2+S.fid*3),z=q.z+sz*(q.d/2+S.fid*3)
    if(!put(x,z,S.fid*1.4))continue
    paint.L.clear.push({circle:[x,z,S.fid*1.7]});paint.L.gold.push({circle:[x,z,S.fid*.8],color:GOLD[2]})
  }
  // Open pockets cut off by lanes carry gold surface bundles that rise and
  // dive through staggered via rows, running with the lanes where possible.
  for(let t=0,made=0;t<S.surface*14&&made<S.surface;t++){
    const x=(rng()-.5)*b.w,z=(rng()-.5)*b.d,c0=G.j(z)*G.W+G.i(x)
    if(c0<0||c0>=G.n||G.used[c0]||G.hard[c0])continue
    const n=4+Math.floor(rng()*5),hw=(n-1)/2*S.pitch+S.trace/2,r=hw+S.gap*.7
    const d0=Math.floor(rng()*4)*2,turn=rng()<.5?1:-1
    const a=march(G,x,z,d0,6+rng()*22,r);if(a<5)continue
    const p1=along([x,z],d0,a),d1=(d0+turn+8)&7,cc=march(G,...p1,d1,3+rng()*10,r)
    const p2=along(p1,d1,cc),e=cc>2?march(G,...p2,d0,4+rng()*26,r):0
    if(a+cc+e<14)continue
    const line=[[x,z],p1,...(cc>2?[p2,along(p2,d0,e)]:[])]
    G.line(line,hw+.25,k=>{G.used[k]=1})
    const color=GOLD[(made+1)%GOLD.length]
    for(let k=0;k<n;k++){
      const pts=trim(offsetLine(line,(k-(n-1)/2)*S.pitch),k%2?0:1,S.stagger)
      paint.trace(pts,S.trace,color)
      for(const e1 of [pts[0],pts[pts.length-1]])paint.via(e1[0],e1[1],S.via,color)
    }
    made++;stats.surface=made
  }
  // Via fences stitch both kerbs of every lane.
  for(const r of streets){
    for(const s of [-1,1]){
      const off=r.width/2+S.lane+S.via+.35
      const len=r.vertical?r.z1-r.z0:r.x1-r.x0,c=r.vertical?(r.x0+r.x1)/2:(r.z0+r.z1)/2
      for(let t=1.5;t<len-1.5;t+=S.fence){
        const x=r.vertical?c+s*off:r.x0+t,z=r.vertical?r.z0+t:c+s*off
        if(put(x,z,S.via+.15))paint.via(x,z,S.via*.78,GOLD[3])
      }
    }
  }
  // Passive arrays near packages: 0402 pads in rows with designators.
  let label=100+Math.floor(rng()*800)
  for(const q of items){
    if(!q.pkg&&q.kind!=='connector')continue
    const tries=q.silicon?10:5
    for(let t=0;t<tries;t++){
      const side=Math.floor(rng()*4),f=sideFrame(q,side)
      const out=f.half+q.margin+S.pitch*(2.2+rng()*5),lat=(rng()*2-1)*f.span
      const x=f.cx+f.normal[0]*out+f.lateral[0]*lat,z=f.cz+f.normal[1]*out+f.lateral[1]*lat
      const count=3+Math.floor(rng()*5),step=S.passive*2.1
      const cells=[]
      let ok=true
      for(let n=0;n<count&&ok;n++){
        const px=x+f.lateral[0]*n*step,pz=z+f.lateral[1]*n*step
        G.rect(px-S.passive*1.6,pz-S.passive*1.6,px+S.passive*1.6,pz+S.passive*1.6,k=>{if(G.used[k]||G.hard[k])ok=false;cells.push(k)})
      }
      if(!ok)continue
      for(const k of cells)G.used[k]=1
      const cap=rng()<.6
      for(let n=0;n<count;n++){
        const px=x+f.lateral[0]*n*step,pz=z+f.lateral[1]*n*step,u=S.passive
        const along=f.normal
        paint.pad(px-along[0]*u*.82,pz-along[1]*u*.82,f.vertical?u*.8:u*.9,f.vertical?u*.9:u*.8)
        paint.pad(px+along[0]*u*.82,pz+along[1]*u*.82,f.vertical?u*.8:u*.9,f.vertical?u*.9:u*.8)
        paint.body(px,pz,f.vertical?u*.95:u*.62,f.vertical?u*.62:u*.95,cap?'#b39a72':'#1c2226')
      }
      const mx=x+f.lateral[0]*(count-1)*step/2,mz=z+f.lateral[1]*(count-1)*step/2
      paint.text((cap?'C':'R')+(label++),mx+f.normal[0]*S.passive*2.4,mz+f.normal[1]*S.passive*2.4,S.passive*1.15,0,'center')
      stats.passives=(stats.passives||0)+count
    }
  }
  // Tented signal groups under the mask fill the remaining field.
  const tents=S.tents
  for(let t=0;t<tents*6&&stats.tented<tents;t++){
    const x=(rng()-.5)*b.w,z=(rng()-.5)*b.d,d0=Math.floor(rng()*8),turn=rng()<.5?1:-1
    const n=2+Math.floor(rng()*4),pitch=S.pitch*.72,hw=(n-1)/2*pitch+S.trace*.4,r=hw+.55
    const c0=G.j(z)*G.W+G.i(x)
    if(c0<0||c0>=G.n||G.used[c0]||G.hard[c0])continue
    const a=march(G,x,z,d0,3+rng()*14,r);if(a<3)continue
    const p1=along([x,z],d0,a),d1=(d0+turn+8)&7,cc=march(G,...p1,d1,2+rng()*8,r)
    const p2=along(p1,d1,cc),e=cc>1.5?march(G,...p2,d0,3+rng()*16,r):0
    if(a+cc+e<7)continue
    const line=[[x,z],p1,...(cc>1.5?[p2,along(p2,d0,e)]:[])]
    G.line(line,r,k=>{G.used[k]=1})
    for(let k=0;k<n;k++){
      const pts=offsetLine(line,(k-(n-1)/2)*pitch)
      paint.trace(pts,S.trace*.56,P.tent,'tent')
      if(rng()<.35){const e1=pts[pts.length-1];paint.via(e1[0],e1[1],S.via*.62,P.tent,true)}
    }
    stats.tented=(stats.tented||0)+1
  }
  // Test points with silk rings.
  for(let t=0,n=0;t<400&&n<S.tests;t++){
    const x=(rng()-.5)*b.w,z=(rng()-.5)*b.d
    if(!put(x,z,S.via*2.6))continue
    paint.L.gold.push({circle:[x,z,S.via*1.05],color:GOLD[0]})
    paint.L.silk.push({ring:[x,z,S.via*1.75],width:.16})
    paint.text('TP'+(10+n),x+S.via*2.1,z,S.passive*1.05)
    n++
  }
}

function paintBoard(P,paint,res){
  const {b,poly}=P,{w,d}=b
  const cw=res,ch=Math.round(res*d/w)
  const c=document.createElement('canvas');c.width=cw;c.height=ch
  const g=c.getContext('2d')
  g.scale(cw/w,ch/d);g.translate(w/2,d/2)
  g.lineJoin='round';g.lineCap='round'
  const path=pts=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]))}
  g.save();path(poly);g.closePath();g.clip()
  // A deeper matte mask unifies the printed field so copper reads crisply.
  path(poly);g.closePath();g.fillStyle=P.deep;g.globalAlpha=P.S.tone;g.fill();g.globalAlpha=1
  const draw=(list,fallback)=>{
    for(const o of list){
      const color=o.color||fallback
      if(o.pts){
        if(!o.pts.length||!o.width)continue
        path(o.pts);if(o.closed)g.closePath()
        g.strokeStyle=color;g.lineWidth=o.width;g.stroke()
      }else if(o.circle){
        g.beginPath();g.arc(o.circle[0],o.circle[1],o.circle[2],0,Math.PI*2);g.fillStyle=color;g.fill()
      }else if(o.arc){
        g.beginPath();g.arc(o.arc[0],o.arc[1],o.arc[2],0,Math.PI*2);g.strokeStyle=color;g.lineWidth=o.arc[3];g.stroke()
      }else if(o.rect){
        g.fillStyle=color;g.fillRect(o.rect[0]-o.rect[2]/2,o.rect[1]-o.rect[3]/2,o.rect[2],o.rect[3])
      }else if(o.stroke){
        g.strokeStyle=color;g.lineWidth=o.width;g.strokeRect(o.stroke[0]-o.stroke[2]/2,o.stroke[1]-o.stroke[3]/2,o.stroke[2],o.stroke[3])
      }else if(o.ring){
        g.beginPath();g.arc(o.ring[0],o.ring[1],o.ring[2],0,Math.PI*2);g.strokeStyle=color;g.lineWidth=o.width;g.stroke()
      }
    }
  }
  const {L}=paint
  g.globalAlpha=.9;draw(L.tent,P.tent);g.globalAlpha=1
  g.globalAlpha=.78;draw(L.clear,P.dark);g.globalAlpha=1
  draw(L.gold,GOLD[0])
  for(const o of L.drill){g.beginPath();g.arc(o.circle[0],o.circle[1],o.circle[2],0,Math.PI*2);g.fillStyle=o.tent?P.dark:DRILL;g.fill()}
  draw(L.silk.filter(o=>o.rect),'#1c2226')
  draw(L.silk.filter(o=>!o.rect),SILK)
  g.fillStyle=SILK;g.textBaseline='middle'
  for(const t of L.text){
    g.save();g.translate(t.x,t.z);g.rotate(t.rot);g.textAlign=t.align
    g.font='600 '+t.h+'px "IBM Plex Mono",monospace';g.fillText(t.s,0,0);g.restore()
  }
  g.restore()
  return c
}

function tones(b){
  const base=new T.Color(b.mask),hsl={}
  base.getHSL(hsl)
  const css=(h,s,l)=>'#'+new T.Color().setHSL(h,Math.min(1,s),Math.min(.92,l)).getHexString()
  return {deep:css(hsl.h,hsl.s*1.05,hsl.l*.62),dark:css(hsl.h,hsl.s*.9,hsl.l*.38),tent:css(hsl.h,hsl.s*.92,hsl.l*1.34+.035)}
}

function scaleFor(b,quality){
  const small=b.id==='halo',k=small?.62:1
  return {g:small?.5:1,pitch:1.42*k,trace:.78*k,gap:.95*k,via:.84*k,stagger:1.7*k,corner:1.6*k,searches:small?40:90,grow:small?10:70,surface:small?6:30,
    rim:4.4*k,lane:.6*k,turn:7*k,budget:small?90000:60000,reach:small?60:118,ringInset:1.5*k,ringWidth:.95*k,
    ringStep:6.5*k,fid:1.25*k,fence:3.3*k,passive:.92*k,tests:small?4:14,tents:quality==='low'?60:small?30:220,tone:.34}
}

export function routeArtwork(world,a,quality,record){
  const stats={id:a.b.id,searches:0,blocked:0,tented:0}
  const P=plan(world,a,scaleFor(a.b,quality))
  Object.assign(P,tones(a.b))
  const paint=painter()
  const cached=restoreRoutes(P,record,reserveBus)
  stats.cached=!!cached
  const buses=cached??search(P,stats)
  lay(P,paint,stats,buses)
  dress(P,paint,stats)
  return {P,paint,stats,record:cached?record:boardRoutes(P,buses)}
}

export function etchBoards(world){
  const t0=performance.now(),amount=uniform(0),layers=[],stats=world.etchStats=[]
  const fresh=import.meta.env.DEV&&new URLSearchParams(location.search).has('route-board')
  const base=world.hires?3072:world.quality==='low'?896:world.quality==='medium'?1408:2048
  for(const a of world.islands){
    const t1=performance.now()
    const {P,paint,stats:s}=routeArtwork(world,a,world.quality,fresh?null:routes[a.b.id])
    const canvas=paintBoard(P,paint,Math.round(base*(a.b.id==='halo'?.5:1)))
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.name='Board etch '+a.b.id
    map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true
    const s0=sample(map,uv()),col=s0.rgb
    const gold=smoothstep(.12,.34,col.r.sub(col.b)).mul(smoothstep(.16,.38,col.r))
    const m=new T.MeshStandardNodeMaterial({name:'Board etch '+a.b.id,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})
    m.colorNode=col
    m.metalnessNode=gold.mul(.5)
    m.roughnessNode=mix(float(.86),float(.34),gold)
    m.emissiveNode=col.mul(gold.mul(.075))
    if(world.quality!=='low'){
      const h=sample(map,uv()),hg=smoothstep(.12,.34,h.r.sub(h.b)).mul(smoothstep(.16,.38,h.r))
      m.normalNode=bumpMap(hg,float(.06))
    }
    m.opacityNode=s0.a.mul(amount)
    const top=a.root.children.find(o=>o.name==='Main board '+a.b.id)
    const o=new T.Mesh(top.geometry,m)
    o.name='Board etch '+a.b.id;o.position.y=.045;o.renderOrder=-2;o.receiveShadow=true;o.visible=false
    a.root.add(o);layers.push(o)
    s.ms=Math.round(performance.now()-t1);stats.push(s)
  }
  world.etchMs=Math.round(performance.now()-t0)
  let last=-1
  return value=>{
    const v=Math.max(0,Math.min(1,value||0))
    if(v===last)return
    last=v;amount.value=v
    for(const o of layers)o.visible=v>.002
  }
}
