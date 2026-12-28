// A small lofting tool. All coordinates here are local to the Compute Exchange deck.
// Keep edges crisp across a fold and share normals along each swept surface.
import * as T from 'three/webgpu'
import {V,mesh,TAU} from '../../../render/parts.js'

const shades=new Map()
function tint(value){
  if(!shades.has(value))shades.set(value,new T.Color(value).toArray())
  return shades.get(value)
}
export function span(n,fn){return Array.from({length:n+1},(_,i)=>fn(i/n,i))}
export const shift=(p,x=0,y=0,z=0)=>[p[0]+x,p[1]+y,p[2]+z]

export class Loft {
  constructor(){
    this.pos=[];this.idx=[];this.colors=[];this.uv=[]
  }
  vertex(p,col,u,v){
    this.pos.push(...p);this.colors.push(...tint(col));this.uv.push(u,v)
  }
  sheet(rows,col,us,vs,invert=false){
    const n=rows[0].length,start=this.pos.length/3
    for(let i=0;i<rows.length;i++){
      for(let j=0;j<n;j++){
        const id=start+i*n+j
        this.vertex(rows[i][j],typeof col==='function'?col(i,j):col,us?.[j]??j/(n-1),vs?.[i]??i/(rows.length-1))
        if(i&&j){
          if(invert)this.idx.push(id-n-1,id-1,id,id-n-1,id,id-n)
          else this.idx.push(id-n-1,id,id-1,id-n-1,id-n,id)
        }
      }
    }
  }
  cap(rim,col,reverse=false){
    const k=this.pos.length/3
    for(const p of rim.slice(0,-1))this.vertex(p,col,0,0)
    for(let i=2;i<rim.length-1;i++) {
      if(reverse)this.idx.push(k,k+i,k+i-1)
      else this.idx.push(k,k+i-1,k+i)
    }
  }
  // A sweep can be a folded blade, a curved box beam, or a pipe.
  sweep(points,axis,width,depth,col,round=0){
    const path=points.map(p=>V(...p)),fixed=V(...axis).normalize(),rings=[]
    for(let i=0;i<path.length;i++){
      const p=path[i],t=V().subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]).normalize()
      const b=V().crossVectors(t,fixed).normalize(),a=V().crossVectors(b,t).normalize()
      const u=i/(path.length-1),w=typeof width==='function'?width(u):width,d=typeof depth==='function'?depth(u):depth
      const at=(x,y)=>p.clone().addScaledVector(a,x*w/2).addScaledVector(b,y*d/2).toArray()
      rings.push(round?span(round,t=>at(Math.cos(TAU*t),Math.sin(TAU*t))):
        [at(1,1),at(-1,1),at(-1,-1),at(1,-1),at(1,1)])
    }
    if(round)this.sheet(rings,col)
    else for(let i=0;i<4;i++)this.sheet(rings.map(row=>[row[i],row[i+1]]),col)
    this.cap(rings[0],col,true);this.cap(rings.at(-1),col)
  }
  publish(parent,material,name,shadow=true){
    if(!this.idx.length)return
    const geometry=new T.BufferGeometry()
    geometry.setIndex(this.idx)
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    if(material.map||material.colorNode)geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    this.idx=[];this.pos=[];this.uv=[];this.colors=[]
    geometry.computeVertexNormals()
    material.vertexColors=true
    const item=mesh(parent,geometry,material,0,0,0,shadow)
    item.name=name
    return item
  }
}

// A horizontal perimeter with filleted corners. Order is counter-clockwise from above.
export function outline(dx,dz,r,n=5){
  const out=[]
  for(let q=0;q<4;q++){
    const sx=q<2?1:-1,sz=q===0||q===3?1:-1
    for(let i=0;i<=n;i++){
      const t=(q+i/n)*Math.PI/2
      out.push([sx*(dx-r)+r*Math.sin(t),sz*(dz-r)+r*Math.cos(t)])
    }
  }
  out.push(out[0]);return out
}
export function rim(x,y,z,halfW,halfD,r,n=5){
  return outline(halfW,halfD,r,n).map(([u,v])=>[x+u,y,z+v])
}
export function plate(batch,col,x,y,z,w,h,d,r,lip=.12,n=4,bottom=true,top=true){
  // n controls roundness at the corners. The two shallow bevels catch grazing light.
  const ring=(height,offset)=>rim(x,height,z,w/2-offset,d/2-offset,r-offset,n)
  const b=y-h/2,t=y+h/2,edge=Math.min(h*.36,r*.4,lip)
  const rows=[ring(b,edge),ring(b+edge,0),ring(t-edge,0),ring(t,edge)]
  batch.sheet(rows,col)
  if(bottom)batch.cap(rows[0],col,true)
  if(top)batch.cap(rows[3],col)
}
export function uvLength(points,repeats,phase=0){
  let s=0
  const out=points.map((p,i)=>{
    if(i)s+=Math.hypot(...p.map((q,j)=>q-points[i-1][j]))
    return s
  })
  return out.map(v=>phase+repeats*v/s)
}
export function arc(a,b,c,n){
  return span(n,t=>a.map((v,i)=>v*(1-t)**2+2*t*(1-t)*b[i]+t*t*c[i]))
}
