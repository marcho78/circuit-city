import * as T from 'three/webgpu'
import {TAU,mat,raw,mesh,canvas,texture} from '../../../render/parts.js'
import {mix,random} from '../../layout.js'

const {sin,cos,hypot}=Math
export const pearl='#f1efed', platinum='#acb8c5', silver='#d0cfdb', gold='#dba273'
export const gasket='#1c222e', ink='#162237', violet='#d9bfff', lamp='#ffcc8b'
export const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
export const shift=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z]

// Curved edges, joinery and glazing are batched by finish, irrespective of building.
// Patch coordinates run from 0 to 1 across and then up the surface.
export class Fabric {
  constructor(parent,finishes,name) {
    this.parent=parent
    this.finishes=finishes
    this.name=name
    this.buckets=new Map()
    this.tint=new T.Color()
  }
  buffer(key) {
    if(!this.buckets.has(key))this.buckets.set(key,{p:[],c:[],uv:[],index:[]})
    return this.buckets.get(key)
  }
  patch(key,nu,nv,point,tint='#ffffff',uvs=null,invert=false) {
    const {p,c,uv,index}=this.buffer(key)
    for(let j=0;j<=nv;j++){
      const v=j/nv
      for(let i=0;i<=nu;i++){
        const u=i/nu,n=p.length/3
        const q=point(u,v,i,j),col=typeof tint==='function'?tint(u,v,i,j):tint
        p.push(...q);uv.push(...(uvs?uvs(u,v,i,j,q):[u,v]))
        this.tint.set(col).toArray(c,c.length)
        if(i&&j) {
          const a=n-nu-2,b=a+1,d=n-1
          if(invert)index.push(a,d,b,b,d,n)
          else index.push(a,b,d,b,n,d)
        }
      }
    }
  }
  // Sweep a section around a plan. Each profile segment gets its own normal,
  // leaving crisp, controllable bevels on continuous curved surfaces.
  sweep(key,n,path,profile,col=pearl,invert=false) {
    for(let j=1;j<profile.length;j++) {
      const prev=profile[j-1],next=profile[j]
      this.patch(key,n,1,(t,v)=>path(t,...(v?next:prev)),next[2]||col,null,invert)
    }
  }
  flush() {
    for(const [key,{p,c,uv,index}] of this.buckets) {
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setIndex(index)
      geo.computeVertexNormals()
      const material=this.finishes[key]
      const obj=mesh(this.parent,geo,material,0,0,0,!material.isMeshBasicMaterial&&!material.isMeshBasicNodeMaterial&&!material.transparent)
      if(material.transparent)obj.renderOrder=2
      obj.name=this.name+' · '+material.name
    }
    this.buckets.clear()
  }
}

export function ellipse(x,z,rx,rz,angle=0) {
  const c=cos(angle),s=sin(angle)
  return (u,out,y)=>{
    const t=TAU*u,h=sin(t),k=cos(t),r=out/hypot(rz*h,rx*k)
    const a=h*(rx+rz*r),b=k*(rz+rx*r)
    return [x+a*c+b*s,y,z-a*s+b*c]
  }
}

export function roundedPlan(x,z,w,d,r,angle=0) {
  const hx=w/2-r,hz=d/2-r,c=cos(angle),s=sin(angle)
  // Use an eighth for each bevel and an eighth for each straight.
  return (u,out,y)=>{
    const q=(u%1)*8,corner=Math.floor(q/2),sign=corner===0||corner===3?1:-1
    const side=corner<2?1:-1,t=q-2*corner
    const arc=Math.min(t,1),k=TAU/4*(corner+arc)
    const slide=2*Math.max(t-1,0)
    const a=side*hx+sin(k)*(r+out)-(corner%2?side*hx*slide:0)
    const b=sign*hz+cos(k)*(r+out)-(corner%2?0:sign*hz*slide)
    return [x+c*a+s*b,y,z-s*a+c*b]
  }
}

export function disk(f,key,n,path,center,col) {
  const {p,c,uv,index}=f.buffer(key)
  const pole=p.length/3
  p.push(...center);uv.push(.5,.5)
  f.tint.set(col).toArray(c,c.length)
  for(let i=0;i<n;i++){
    const t=i/n
    p.push(...path(t));uv.push(.5+sin(TAU*t)*.5,.5+cos(TAU*t)*.5)
    f.tint.toArray(c,c.length)
    index.push(pole+1+i,pole+1+(i+1)%n,pole)
  }
}

export function orbitLight(f,path,n,out,bottom,height,col=violet,invert=false) {
  f.patch('led',n,1,(t,v)=>path(t,out,bottom+v*height),col,null,invert)
}

export function markOval(a,kit,x,z,rx,rz,label) {
  // Approximate the curved footing with overlapping strips, not a large invisible box.
  const n=8
  for(let i=0;i<n;i++){
    const t=(i+.5)/n*2-1
    const w=rx*2*Math.sqrt(1-t*t)
    kit.solid(a,x,z+t*rz,w,rz*2/n+.06,undefined,{margin:1.05,strength:.45})
  }
  if(label)kit.solid(a,x,z,rx*1.88,rz*1.94,label,{pass:true,strength:.08})
}

// All shop and wayfinding graphics share one texture. The drawings are made
// once in logical pixels. A one-pixel gutter keeps glyphs off adjoining signs.
export function inscription(s,w,h,draw) {
  if(!s.lettering){
    const atlas=canvas(2048,2048),map=texture(atlas,true,8)
    s.f.finishes.type=raw('Quay inscriptions','#fff',1.44,{map})
    s.lettering={ctx:atlas.getContext('2d'),x:1,y:1,row:0}
  }
  const layout=s.lettering,{ctx}=layout
  if(layout.x+w+1>2048){
    layout.x=1;layout.y+=layout.row+2;layout.row=0
  }
  const {x,y}=layout
  if(y+h+1>2048)throw new Error('Inscription atlas full')
  ctx.save()
  ctx.translate(x,y)
  ctx.beginPath();ctx.rect(-1,-1,w+2,h+2);ctx.clip()
  ctx.fillStyle=ink;ctx.fillRect(-1,-1,w+2,h+2)
  ctx.textBaseline='middle';ctx.textAlign='center'
  draw(ctx,w,h)
  ctx.restore()
  layout.x+=w+2;layout.row=Math.max(layout.row,h)
  return (u,v)=>[(x+w*u)/2048,1-(y+h*(1-v))/2048]
}

// Maple slats alternate with small, darker acoustic joints. Grain follows
// the length of the soffit. The same finish appears in the station and shops.
function timber() {
  const rng=random(9631)
  const c=canvas(512,512,(ctx,w,h)=>{
    for(let j=0;j<8;j++){
      const y=j*64
      const g=ctx.createLinearGradient(0,y,0,y+64)
      for(const [p,col] of [[0,'#5e3929'],[.07,'#523327'],[.12,'#efd0a4'],[.26,'#d59056'],[.85,'#c98553'],[1,'#aa693a']])g.addColorStop(p,col)
      ctx.fillStyle=g;ctx.fillRect(0,y,w,64)
      for(let i=0;i<146;i++){
        ctx.fillStyle=rng()>.5?'#5f331f16':'#ffe3b821'
        ctx.fillRect(rng()*w,y+7+rng()*54,188*rng(),2*rng())
      }
    }
  })
  const map=texture(c,true,8)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return mat('Maple slats',{map,metal:.06,rough:.57,emissive:'#ffe4b9',emissiveMap:map,emissiveIntensity:.27,vertexColors:true})
}

function atriumGlass() {
  // Back walls, oak niches and recessed shelves set several metres behind
  // transparent panes. Furnishings and light baffles sit in front, in 3D.
  const rng=random(503),w=2048,h=1024,c=canvas(w,h),ctx=c.getContext('2d')
  const fills=['#8fa0bc','#344a66','#70758a','#ce8654','#b88063','#f1c58e','#404961','#adb1b9']
  const box=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
  box(0,0,w,h,'#1b2736')
  for(let j=0;j<4;j++)for(let i=0;i<8;i++){
    const x=i*256,y=j*256,index=Math.floor(rng()*8)
    const light=fills[index],on=[3,4,5,7,0].includes(index)
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,256,256);ctx.clip()
    const g=ctx.createLinearGradient(0,0,0,256)
    g.addColorStop(0,'#152036');g.addColorStop(.19,light);g.addColorStop(.57,light)
    g.addColorStop(.96,'#2d3241');g.addColorStop(1,'#131e2e')
    box(0,0,256,256,g)
    // Two individual pools of ceiling light.
    for(const x of [54,191]) {
      const spot=ctx.createRadialGradient(x,68,1,x,68,108)
      spot.addColorStop(0,on?'#fff4ccac':'#a4ccff3a');spot.addColorStop(1,'#ffcfad00')
      box(0,0,256,256,spot)
    }
    box(14,35,228,4,on?'#ffead3':'#cce4ef68')
    box(8,207,240,5,'#121a293c')
    const mode=Math.floor(rng()*4)
    if(mode===0){
      for(let k=0;k<65;k++)box(k*4,43,2.1,164,'#16162a6a')
    } else if(mode===1){
      box(44,61,167,102,'#1b132341');box(46,57,163,99,'#f4ece1a3')
      box(52,63,151,87,'#283a55')
      const hue=rng()>.5?'#f89365':'#9995f2'
      ctx.strokeStyle=hue;ctx.lineWidth=1.4
      for(let k=-9;k<9;k++){
        ctx.beginPath();ctx.moveTo(54,111+k*2.1)
        ctx.bezierCurveTo(108,19+k*9,143,187-k*8,201,95+k*2.6);ctx.stroke()
      }
    } else {
      for(let k=0;k<3;k++){
        const x=k*73+18
        box(x,48,69,148,'#1f192667')
        for(let j=0;j<4;j++) {
          const y=48+j*36
          box(x+2,y,65,2.3,on?'#ffe6ae':'#ffe2cf6e')
          box(x,y+31,69,4,'#181b2acc')
          let u=x+2
          while(u<x+60){
            const a=3+rng()*8,b=9+rng()*18
            box(u,y+31-b,a,b,['#ffe9cf9a','#212238a8','#5134355d','#e1896070','#607597bb'][Math.floor(rng()*5)])
            u+=a+1
          }
        }
      }
    }
    if(rng()>.54) {
      box(9,168,117,43,'#1f253adb');box(8,162,122,6,'#ddb68fa8')
      for(let k=0;k<3;k++)box(11+k*40,172,36,34,'#fffffb30')
    }
    box(0,0,4,256,'#0b1323ac')
    box(5,0,1,256,'#dde6ff84')
    box(248,0,8,256,'#17263e59')
    ctx.restore()
  }
  const map=texture(c,true,4)
  map.name='Silicon Quay reading rooms'
  map.wrapS=map.wrapT=T.RepeatWrapping
  return mat('Library niches',{map,rough:.29,metal:.16,emissive:'#fff',emissiveMap:map,emissiveIntensity:.79,vertexColors:true})
}

export function materials() {
  return {
    satin:mat('Anodised aluminium',{metal:.54,rough:.31,vertexColors:true,emissive:'#0b0b16'}),
    metal:mat('Polished edges',{metal:.84,rough:.21,vertexColors:true}),
    stone:mat('Nacre ceramic',{metal:.2,rough:.42,vertexColors:true}),
    pane:mat('Low iron glass',{metal:.62,rough:.14,vertexColors:true}),
    led:raw('Light guides','#ffffff',2.35,{vertexColors:true,side:T.DoubleSide}),
    wood:timber(),
    glass:mat('Laminated glass',{rough:.082,metal:.54,transparent:true,opacity:.32,vertexColors:true,depthWrite:false}),
    window:atriumGlass()
  }
}

// A rounded rectangle has an exact collision decomposition. Two bars and
// four circular corners keep interaction flush with the glass.
export function markRound(s,x,z,w,d,r,label) {
  const {kit,a}=s
  kit.solid(a,x,z,w-2*r,d,undefined,{margin:.76,strength:.36})
  kit.solid(a,x,z,w,d-2*r,undefined,{margin:.76,strength:.36})
  for(const i of [-1,1])for(const j of [-1,1]){
    kit.solid(a,x+i*(w/2-r),z+j*(d/2-r),r*2,r*2,undefined,{circle:true,margin:.89,strength:.54})
  }
  if(label)kit.solid(a,x,z,w,d,label,{pass:true,strength:.04})
}
