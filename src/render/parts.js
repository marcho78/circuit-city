import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {uniform,positionWorld,vec3,mix,smoothstep,float,materialColor} from 'three/tsl'

export const PI=Math.PI,TAU=2*PI
export const V=(...a)=>new T.Vector3(...a)
export const color=c=>new T.Color(c)
export function mat(name,parameters){
  const {base='#ffffff',rough=.5,metal=.28,...props}=parameters
  const m=new T.MeshStandardMaterial({name,color:base,roughness:rough,metalness:metal,...props})
  return m
}
export function raw(name,c,intensity=1,props={}) {
  return new T.MeshBasicMaterial({name,color:color(c).multiplyScalar(intensity),...props})
}
export function palette(){
  const wave={
    origin: uniform(V(0,0,0)),radius:uniform(-8), previous:uniform(color('#56ffde')),
    next:uniform(color('#56ffde')), back:uniform(color('#ffb03f')), amber:uniform(color('#ffb03f')),
    active:uniform(0),wasActive:uniform(0),
    start:-1, running:false,
  }
  // Each surface sees the same travelling front, including tall buildings.
  const dist=positionWorld.sub(wave.origin).mul(vec3(1,.7,1)).length()
  const d=wave.radius.sub(dist)
  const t=smoothstep(float(-3),float(3),d)
  const rise=float(1).sub(smoothstep(float(0),float(4),d.abs()))
  function light(name,warm,gain){
    const m=new T.MeshBasicNodeMaterial({name})
    const a=warm ? wave.back : wave.previous,b=warm ? wave.amber : wave.next
    m.colorNode=mix(a,b,t).mul(rise.mul(4).add(gain)).mul(materialColor)
    m.userData.tint=warm?'secondary':'accent'
    m.userData.gain=gain
    return m
  }
  const m={
    structure:mat('Porcelain & dark polymer',{rough:.55,metal:.27}),
    chip:mat('Silicon carbide',{rough:.47,metal:.53}),
    chrome:mat('Brushed aluminium',{rough:.285,metal:.86}),
    copper:mat('Pipes & gold plate',{rough:.235,metal:.84}),
    glass:mat('Smoked glass',{rough:.125,metal:.59}),
    rubber:mat('Soft rubber',{rough:.84,metal:.035}),
    print:raw('Markings','#ffffff',.82),
    light:raw('Interior lamps','#ffffff',2.25),
    bright:raw('Signal bulbs','#ffffff',5.2),
    accent:light('CC_ACCENT',false,2.45), secondary:light('CC_AMBER',true,2.6),
  }
  function apply(p,x,y,z,time,instant=false){
    wave.origin.value.set(x,y,z)
    wave.wasActive.value=wave.active.value
    wave.active.value=p?1:0
    wave.previous.value.copy(wave.next.value)
    wave.back.value.copy(wave.amber.value)
    wave.next.value.set(p?.accent||'#56ffde')
    wave.amber.value.set(p?.secondary||'#ffb03f')
    for (const c of [wave.next.value,wave.amber.value]) {
      const f=Math.max(c.r,c.g,c.b)
      if(f>0&&f<.66)c.multiplyScalar(.66/f)
    }
    wave.start=time
    wave.radius.value=instant?1200:0
    wave.running=!instant
  }
  function update(time) {
    if(!wave.running)return
    const dt=Math.max(0,time-wave.start)
    wave.radius.value=dt*12+dt*dt*4.6
    if(wave.radius.value>1000)wave.running=false
  }
  return {m,wave,apply,update}
}
export const shapes={
  box:new T.BoxGeometry(),round:new RoundedBoxGeometry(1,1,1,1,.065),
  soft:new RoundedBoxGeometry(1,1,1,2,.24),
  cyl:new T.CylinderGeometry(.5,.5,1,24),
  drum:new T.CylinderGeometry(.5,.5,1,64),
  pin:new T.CylinderGeometry(.5,.5,1,8),ball:new T.SphereGeometry(.5,10,8),
  card:new T.PlaneGeometry(),
}
const dummy=new T.Object3D(),tmpColor=color('white'),tmpMatrix=new T.Matrix4()
export function mesh(parent,g,m,x=0,y=0,z=0,shadow=true) {
  const o=new T.Mesh(g,m)
  o.position.set(x,y,z);o.castShadow=shadow;o.receiveShadow=true;parent.add(o)
  return o
}
export function group(parent,name,x=0,y=0,z=0){
  const o=new T.Group();o.name=name;o.position.set(x,y,z);parent.add(o)
  return o
}
export class Batch {
  constructor(parent,materials,name='Hardware'){
    this.root=parent?group(parent,name):null
    this.m=materials; this.sets=new Map()
  }
  put(shape,material,col,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    const m=this.m[material]||material,g=shapes[shape]||shape
    const k=g.id+'-'+m.id
    if(!this.sets.has(k)) this.sets.set(k,{g,m,matrices:[],colors:[]})
    const {matrices,colors}=this.sets.get(k)
    dummy.rotation.set(rx,ry,rz,'YXZ')
    dummy.scale.set(w,h,d);dummy.position.set(x,y,z)
    dummy.updateMatrix();dummy.matrix.toArray(matrices,matrices.length)
    tmpColor.set(col??0xffffff).toArray(colors,colors.length)
    return this
  }
  box(...args){return this.put('box',...args)}
  round(...args){return this.put('round',...args)}
  cyl(mat,c,x,y,z,r,h,n='cyl'){return this.put(n,mat,c,x,y,z,r*2,h,r*2)}
  beam(mat,c,a,b,w,d=w,shape='box'){
    const [x,y,z]=a,[u,v,q]=b
    const dx=u-x,dy=v-y,dz=q-z
    return this.put(shape,mat,c,(x+u)/2,(y+v)/2,(z+q)/2,Math.hypot(dx,dy,dz),w,d,Math.atan2(-dz,dx),Math.atan2(dy,Math.hypot(dx,dz)))
  }
  absorb(source,transform=null){
    if(!source?.sets?.size)return this
    let matrix=null
    if(transform){
      if(transform.isObject3D){transform.updateMatrix();matrix=transform.matrix}
      else matrix=transform
    }
    for(const [k,{g,m,matrices,colors}] of source.sets){
      if(!this.sets.has(k))this.sets.set(k,{g,m,matrices:[],colors:[]})
      const dst=this.sets.get(k)
      const count=matrices.length/16
      for(let i=0;i<count;i++){
        const off=i*16
        if(matrix){
          tmpMatrix.fromArray(matrices,off).premultiply(matrix)
          tmpMatrix.toArray(dst.matrices,dst.matrices.length)
        }else{
          for(let j=0;j<16;j++)dst.matrices.push(matrices[off+j])
        }
      }
      for(let i=0;i<colors.length;i++)dst.colors.push(colors[i])
    }
    source.sets.clear()
    return this
  }
  flush(shadow=true) {
    for(const {g,m,matrices,colors} of this.sets.values()){
      const n=matrices.length/16
      if(!n)continue
      const o=new T.InstancedMesh(g,m,n)
      o.name=m.name;o.instanceMatrix.array.set(matrices)
      o.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3)
      o.castShadow=shadow&&!m.isMeshBasicMaterial&&!m.isMeshBasicNodeMaterial
      o.receiveShadow=true
      o.computeBoundingBox()
      o.computeBoundingSphere()
      this.root.add(o)
    }
    this.sets.clear()
    return this.root
  }
}
// Bend a round conductor along a path of tangent-continuous corners.
export function fillet(points,radius=1) {
  const pts=points.map(p=>V(...p)),path=new T.CurvePath()
  let prev=pts[0]
  for(let i=1;i<pts.length-1;i++) {
    const p=pts[i],v0=pts[i-1].clone().sub(p),v1=pts[i+1].clone().sub(p)
    const r=Math.min(radius,v0.length()*.48,v1.length()*.48)
    const a=v0.setLength(r).add(p),b=v1.setLength(r).add(p)
    path.add(new T.LineCurve3(prev,a));path.add(new T.QuadraticBezierCurve3(a,p,b));prev=b
  }
  path.add(new T.LineCurve3(prev,pts.at(-1)))
  return path
}
export function pipe(root,points,r,m,bend=1,n=12) {
  const path=fillet(points,bend)
  return mesh(root,new T.TubeGeometry(path,Math.max(32,points.length*12),r,n,false),m)
}
export function canvas(w,h=w,paint){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  if(paint)paint(c.getContext('2d'),w,h)
  return c
}
export function texture(c,srgb=true,aniso=4){
  const t=new T.CanvasTexture(c)
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=aniso
  return t
}

// Shop signs, floors and facade atlases are drawn once in logical pixels.
// Downsample the completed static maps before their first GPU upload on
// smaller devices. Leave the canvases behind live displays connected.
export function fitAtlases({scene,quality,hires}){
  const limit=quality==='low'?896:quality==='medium'?1536:0
  if(!limit||hires)return
  const visited=new Set()
  function fit(t){
    if(!t?.isCanvasTexture||t.userData.live||t.version!==1||visited.has(t))return
    visited.add(t)
    const src=t.image
    const k=limit/Math.max(src.width,src.height)
    if(k>=1||Math.min(src.width,src.height)<512)return
    const out=canvas(Math.round(src.width*k),Math.round(src.height*k))
    const ctx=out.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(src,0,0,out.width,out.height)
    t.image=out
    t.needsUpdate=true
  }
  function resize(m){
    fit(m.map);fit(m.emissiveMap);fit(m.bumpMap);fit(m.roughnessMap)
  }
  scene.traverse(o=>{
    if(Array.isArray(o.material))o.material.forEach(resize)
    else if(o.material)resize(o.material)
  })
}
export function ring(root,m,x,y,z,r,tube=.09,n=96) {
  const o=mesh(root,new T.TorusGeometry(r,tube,6,n),m,x,y,z,false)
  o.rotation.x=-PI/2;return o
}
export function plane(root,m,x,y,z,w,h,rotY=0,rotX=0){
  const o=mesh(root,shapes.card,m,x,y,z,false)
  o.scale.set(w,h,1);o.rotation.set(rotX,rotY,0,'YXZ');return o
}
export function printed(root,name,w,h,paint,x,y,z,width,height,rotY=0,rotX=0,gain=1,transparent=false){
  const c=canvas(w,h,paint),map=texture(c)
  if(!paint)map.userData.live=true
  const m=raw(name,'#fff',gain,{map,transparent,depthWrite:!transparent})
  const o=plane(root,m,x,y,z,width,height,rotY,rotX)
  return {mesh:o,canvas:c,ctx:c.getContext('2d'),map}
}
