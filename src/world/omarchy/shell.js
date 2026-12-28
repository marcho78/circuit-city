import {interiorGlass} from './interior.js'
// Continuous custom lofts, swept architectural ribbons and glazed façades.
// A loop runs counter-clockwise when seen from above. Reuse its arc-length
// parametrization for the trim, window mapping and structural ribs.
import * as T from 'three/webgpu'
import {TAU,PI,V,mat,raw,mesh,canvas,texture,color} from '../../render/parts.js'
import {random,clamp,mix} from '../layout.js'

const vertical=V(0,1,0)
export function curtainGlass(){
  const r=random(732)
  const cols=20,rows=12,w=1280,h=1536
  const base=canvas(w,h),lamps=canvas(w,h)
  const c=base.getContext('2d'),e=lamps.getContext('2d')
  const solid=(ctx,t,x,y,dx,dy)=>{ctx.fillStyle=t;ctx.fillRect(x,y,dx,dy)}
  solid(c,'#233947',0,0,w,h);solid(e,'#020508',0,0,w,h)
  for(let j=0;j<rows;j++) {
    let lit=0,bright=0,tone=0,blinds=0
    for(let i=0;i<cols;i++){
      const x=i*64,y=j*128
      if(!i||r()<.39){
        lit=r()>.49
        bright=lit?.43+r()*.55:.07+r()*.112
        tone=r()>.18?(r()>.27?'#ffc782':'#ffe5b8'):'#9cdfff'
        blinds=r()<.6?r()*.65:0
      }
      for(const ctx of [c,e]){
        const glass=ctx===c
        const g=ctx.createLinearGradient(0,y,0,y+128)
        g.addColorStop(0,glass?'#0c1420':'#000104')
        g.addColorStop(.17,glass?'#253846':tone)
        g.addColorStop(.72,glass?'#435a65':tone)
        g.addColorStop(1,glass?'#0f1c24':'#000102')
        ctx.globalAlpha=glass?1:bright
        solid(ctx,g,x,y,64,128)
        ctx.globalAlpha=1
        solid(ctx,'#03090e54',x+5,y+16,2,92)
        solid(ctx,'#09141766',x+6,y+14,54,3)
        solid(ctx,'#0216236e',x,y+79,64,9)
        if(blinds){
          solid(ctx,'#16272979',x,y+10,64,blinds*100)
          for(let k=0;k<25*blinds;k++)solid(ctx,'#0b1015b9',x,y+11+k*4,64,2)
        }
        if(lit&&i%3===0)solid(ctx,'#ffefd39a',x+14,y+19,38,2.75)
        solid(ctx,'#06121a',x,y+110,64,18)
      }
      const alpha=lit?.84:.52
      for(let ctx of [e,c]){
        ctx.globalAlpha=alpha
        if((i+3*j)%5<2){
          solid(ctx,'#111b20',x,y+85,64,5)
          solid(ctx,'#1c2022',x+17,y+65,27,14)
          solid(ctx,'#162327',x+28,y+76,4,10)
          solid(ctx,'#172526',x+42,y+77,14,21)
        }else if((i+2*j)%7===2){
          ctx.fillStyle='#132128'
          ctx.beginPath();ctx.ellipse(x+24,y+55,4,5.5,0,0,TAU);ctx.fill()
          ctx.beginPath();ctx.roundRect(x+17,y+61,14,27,5);ctx.fill()
          solid(ctx,'#131b1f',x+19,y+82,10,22)
        }else{
          solid(ctx,'#101b23',x+5,y+94,49,19)
          solid(ctx,'#101b23',x+14,y+84,15,13)
        }
        ctx.globalAlpha=1
        solid(ctx,'#0b1720',x,y,2.6,128)
        solid(ctx,'#040b10cb',x,y+106,64,3)
        solid(ctx,'#728b9455',x+3,y+8,1.2,96)
      }
    }
  }
  const map=texture(base),emissiveMap=texture(lamps)
  for(const t of [map,emissiveMap])t.wrapS=t.wrapT=T.RepeatWrapping
  map.name='Frit & mullions';emissiveMap.name='Occupied interiors'
  return mat('Double glazed curtain wall',{map,emissiveMap,emissive:'#fff',emissiveIntensity:1.27,metal:.49,rough:.167})
}
export function loopShape(n,kind,w,d,seed) {
  const r=random(seed),phase=r()*TAU
  const raw=[]
  for(let j=0;j<=256;j++){
    const t=j*TAU/256,c=Math.cos(t),s=-Math.sin(t)
    let power=.76,radius=1
    if(kind==='petal'){power=1;radius=1+.122*Math.cos(3*t+phase)}
    else if(kind==='wing'){power=.61;radius=.97+.094*Math.sin(2*t+phase)}
    else if(kind==='lens'){power=1;radius=.95+.084*Math.cos(2*t)}
    else if(kind==='shield'){power=.81;radius=.96+.068*Math.sin(4*t+.13)}
    else if(kind==='wafer')power=.47
    else if(kind==='oval')power=.945
    const px=Math.sign(c)*Math.pow(Math.abs(c),power)*radius*w*.5
    const pz=Math.sign(s)*Math.pow(Math.abs(s),power)*radius*d*.5
    raw.push(V(px,0,pz))
  }
  let arc=0
  const lengths=[0]
  for(let i=1;i<raw.length;i++){
    arc+=raw[i].distanceTo(raw[i-1])
    lengths.push(arc)
  }
  const pts=[]
  let j=1
  for(let i=0;i<n;i++){
    const l=i*arc/n
    while(l>lengths[j])j++
    pts.push(raw[j-1].clone().lerp(raw[j],(l-lengths[j-1])/(lengths[j]-lengths[j-1])))
  }
  pts.lengthM=arc
  return pts
}

export function loft({x,z,w,d,kind,n=32,seed=1}) {
  const contour=loopShape(n,kind,w,d,seed)
  function at(y,scale=1,angle=0,ox=0,oz=0,inset=0,swell=0,phase=0) {
    const c=Math.cos(angle),s=Math.sin(angle)
    const pts=contour.map((p,i)=>{
      const u=p.x*(scale+inset*2/w),v=p.z*(scale+inset*2/d)
      return V(x+u*c+v*s+ox,y+swell*Math.cos(i/n*TAU+phase),z+v*c-u*s+oz)
    })
    pts.width=contour.lengthM*scale
    return pts
  }
  return {at,n,width:contour.lengthM}
}

class Surfaces {
  constructor(){this.pos=[];this.uv=[];this.tint=[];this.idx=[];this.normals=[]}
  vertex(p,uv,c){
    this.pos.push(p.x,p.y,p.z);this.uv.push(uv[0],uv[1]);this.tint.push(c.r,c.g,c.b)
    return this.pos.length/3-1
  }
  band(lo,hi,col='#ffffff',reps=1,base=0,levels=1,upper=null,shift=0,reverse=false){
    const color0=color(col),color1=upper?color(upper):color0
    for(let i=0,n=lo.length;i<=n;i++){
      const u=i/n*reps+shift
      const j=this.vertex(lo[i%n],[u,base],color0)
      this.vertex(hi[i%n],[u,base+levels],color1)
      if(!i)continue
      if(reverse)this.idx.push(j-2,j-1,j,j-1,j+1,j)
      else this.idx.push(j-2,j,j-1,j-1,j,j+1)
    }
  }
  cap(pts,col,top=true){
    const c=color(col)
    const center=pts.reduce((a,b)=>a.add(b),V()).divideScalar(pts.length)
    const centerId=this.vertex(center,[.5,.5],c)
    for(let p of pts)this.vertex(p,[p.x*.05,p.z*.05],c)
    for(let i=0,n=pts.length;i<n;i++){
      const j=centerId+1+i,k=centerId+1+(i+1)%n
      if(top)this.idx.push(centerId,j,k)
      else this.idx.push(centerId,k,j)
    }
  }
  milled(points,w,d,col,up,steps=2){
    // Radiused rectangular section with explicit corner normals. Flat faces
    // stay planar, and the reflections flow along the bent metal shoulder.
    const stroke=new T.CatmullRomCurve3(points)
    const count=(points.length-1)*steps
    const tc=color(col),radius=.158*Math.min(w,d)
    const profile=[]
    for(let corner=0;corner<4;corner++){
      const sx=corner===0||corner===3?1:-1,sy=corner<2?1:-1
      for(let j=0;j<=2;j++){
        const a=corner*PI/2+PI*j/4
        const u=Math.cos(a),v=Math.sin(a)
        profile.push([sx*(w*.5-radius)+u*radius,sy*(d*.5-radius)+v*radius,u,v])
      }
    }
    const k=profile.length
    let side
    for(let i=0;i<=count;i++){
      const p=stroke.getPoint(i/count),dir=stroke.getTangent(i/count)
      if(!i)side=dir.clone().cross(up).normalize()
      else side.addScaledVector(dir,-side.dot(dir)).normalize()
      const normal=dir.clone().cross(side).normalize()
      const start=this.pos.length/3
      for(let j=0;j<k;j++){
        const [x,y,nx,ny]=profile[j]
        const point=p.clone().addScaledVector(side,x).addScaledVector(normal,y)
        const id=this.vertex(point,[j/k,i/count],tc)
        this.normals.push([id,side.clone().multiplyScalar(nx).addScaledVector(normal,ny)])
        if(i){
          const next=start+(j+1)%k
          this.idx.push(id-k,next-k,id,id,next-k,next)
        }
      }
    }
  }
  sweep(points,w,d,col,up=vertical) {
    // Build a sweep with crisp corners, with each face getting its own normals.
    const tc=color(col),n=points.length
    let last,normal,side
    for(let i=0;i<n;i++){
      const dir=points[Math.min(i+1,n-1)].clone().sub(points[Math.max(0,i-1)]).normalize()
      side=dir.clone().cross(up)
      if(side.lengthSq()<.001)side=dir.clone().cross(V(1,0,0))
      side.normalize().multiplyScalar(w/2)
      normal=dir.clone().cross(side).normalize().multiplyScalar(d/2)
      const p=points[i]
      const corners=[p.clone().add(side).add(normal),p.clone().sub(side).add(normal),p.clone().sub(side).sub(normal),p.clone().add(side).sub(normal)]
      if(i){
        for(let f=0;f<4;f++){
          const g=(f+1)%4,j=this.vertex(last[f],[0,0],tc)
          this.vertex(last[g],[1,0],tc);this.vertex(corners[f],[0,1],tc);this.vertex(corners[g],[1,1],tc)
          this.idx.push(j,j+1,j+2,j+2,j+1,j+3)
        }
      }
      last=corners
    }
  }
  build(parent,m){
    if(!this.pos.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(this.tint,3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    for(const [i,n] of this.normals)g.attributes.normal.setXYZ(i,n.x,n.y,n.z)
    const o=mesh(parent,g,m,0,0,0,!m.isMeshBasicMaterial&&!m.isMeshBasicNodeMaterial)
    o.name=m.name
    return o
  }
}
export function finishKit(world,a){
  const mats={
    glass:interiorGlass(curtainGlass(),world),
    frame:mat('Anodized champagne ribs',{metal:.8,rough:.286}),
    stone:mat('Technical porcelain',{metal:.29,rough:.4}),
    ink:mat('Blackened titanium',{metal:.64,rough:.29}),
    fine:mat('Laser-cut screen',{metal:.72,rough:.28}),
    lumen:raw('Concourse lights','#fff',1.79),
    trace:world.m.accent.clone(),
    strip:world.m.secondary.clone(),
  }
  const kit={}
  // A separate material instance shares the room atlas and ray calculation
  // with our Blender landmark, whose glazing has no vertex tint.
  world.officeGlass=mats.glass.clone()
  world.officeGlass.name='Omarchy Central • occupied studios'
  for(const key in mats){
    const m=mats[key]
    m.vertexColors=true
    kit[key]=new Surfaces()
  }
  kit.finish=()=>{
    for(const key in mats)kit[key].build(key==='fine'?a.detail.root:a.root,mats[key])
  }
  return kit
}
