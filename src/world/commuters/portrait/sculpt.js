import * as T from 'three/webgpu'
import {V,TAU,PI} from '../../../render/parts.js'
import {clamp} from '../../layout.js'

// Dimensions here are millimetres relative to the neck pivot. Independent
// patches share a mesh and material. The swatch selects skin, hair or a fixed
// accessory color, with an optional offset that closes the eyelids.
export const fixed=0,skin=1,hair=2
const ivory=new T.Color()
export const tint=(c,g=1)=>new T.Color(c).multiplyScalar(g)
export class Sculpt {
  constructor(){
    this.points=[];this.colors=[];this.slots=[];this.indices=[]
  }
  point(p,c,slot=0,blink=0){
    this.points.push(p.x*.001,p.y*.001,p.z*.001)
    const col=c?.isColor?c:ivory.set(c)
    this.colors.push(col.r,col.g,col.b)
    this.slots.push(slot===skin?1:0,slot===hair?1:0,blink*.001)
  }
  patch(cols,rows,at,flip=false){
    const first=this.points.length/3
    for(let i=0;i<=rows;i++){
      for(let j=0;j<=cols;j++){
        at(j/cols,i/rows,j,i)
        if(!i||!j)continue
        const k=first+i*(cols+1)+j,p=k-cols-2
        if(flip)this.indices.push(p,k-1,p+1,p+1,k-1,k)
        else this.indices.push(p,p+1,k-1,p+1,k,k-1)
      }
    }
  }
  oval(pos,radii,c,slot=fixed,n=9,h=5,euler=null){
    const [rx,ry,rz]=radii,origin=V(...pos)
    this.patch(n,h,(u,v)=>{
      const a=u*TAU,b=PI*(v-.5),d=Math.cos(b)
      const p=V(rx*Math.sin(a)*d,ry*Math.sin(b),rz*Math.cos(a)*d)
      if(euler)p.applyEuler(euler)
      this.point(p.add(origin),c,slot)
    })
  }
  // A smooth taper swept in the plane perpendicular to the curve. Projecting
  // the previous section onto the new plane avoids twist at inflections.
  strand(points,radii,c,slot=fixed,n=6,flat=1,reference=V(0,0,1),blink=null) {
    const source=points.map(p=>p.isVector3?p:V(...p))
    const [a,b]=[V(),V()]
    let side=reference.clone()
    this.patch(n,source.length-1,(u,v,j,i)=>{
      if(!j){
        const dir=V().subVectors(source[Math.min(i+1,source.length-1)],source[Math.max(i-1,0)]).normalize()
        if(Math.abs(side.dot(dir))>.995)side.set(1,0,0)
        side.addScaledVector(dir,-side.dot(dir)).normalize()
        a.copy(side);b.crossVectors(dir,side)
      }
      const r=Array.isArray(radii)?radii[i]:radii
      const p=source[i].clone().addScaledVector(a,r*flat*Math.cos(u*TAU)).addScaledVector(b,r*Math.sin(u*TAU))
      this.point(p,typeof c==='function'?c(u,v):c,slot,blink?.[i]||0)
    })
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    g.setAttribute('dye',new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('swatch',new T.Float32BufferAttribute(this.slots,3))
    g.setIndex(this.indices);g.computeVertexNormals()
    return g
  }
}
export function interpolate(table,t){
  let i=1
  while(i+1<table.length&&table[i][0]<t)i++
  const a=table[i-1],b=table[i],f=clamp((t-a[0])/(b[0]-a[0]))
  return a.slice(1).map((v,j)=>v+(b[j+1]-v)*f)
}
export const gaussian=(x,y,rx,ry)=>Math.exp(-((x/rx)**2+(y/ry)**2))
export const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
