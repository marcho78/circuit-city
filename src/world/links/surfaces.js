import * as T from 'three/webgpu'
import {mesh} from '../../render/parts.js'

// Join strips from all six cables by finish. Each edge has independent
// normals so a rolled copper edge can meet a flat face at a sharp crease.
export class Sheet {
  constructor(root,finishes) {
    this.root=root
    this.finishes=finishes
    this.parts=new Map()
    this.color=new T.Color()
  }
  add(key,n,point,tint,uv,invert){
    if(!this.parts.has(key))this.parts.set(key,{xyz:[],rgb:[],index:[],st:[]})
    const {xyz,rgb,index,st}=this.parts.get(key)
    this.color.set(tint)
    for(let i=0;i<=n;i++){
      const k=xyz.length/3
      for(let j=0;j<=1;j++){
        xyz.push(...point(i/n,j,i))
        this.color.toArray(rgb,rgb.length)
        st.push(...(uv?uv(i/n,j,i):[i/n,j]))
      }
      if(i>0){
        if(invert)index.push(k-2,k-1,k,k,k-1,k+1)
        else index.push(k-2,k,k-1,k,k+1,k-1)
      }
    }
  }
  flush() {
    for(const [key,{xyz,rgb,index,st}] of this.parts) {
      const m=this.finishes[key]
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(st,2))
      g.setIndex(index)
      g.computeVertexNormals()
      const cast=!m.transparent&&!m.isMeshBasicNodeMaterial&&!m.isMeshBasicMaterial
      const obj=mesh(this.root,g,m,0,0,0,cast)
      obj.name=m.name
      if(m.transparent)obj.renderOrder=2
    }
    this.parts.clear()
  }
}

// The local longitudinal coordinate u follows the journey. v points to the
// traveller's right, so (u, y, v) is a right-handed coordinate frame.
export function crossing(sheet,batch,link){
  const {x,z,turn}=link,c=Math.cos(turn),s=Math.sin(turn)
  const point=(u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u]
  function strip(key,n,p,color='#fff',uv=null,flip=false){
    sheet.add(key,n,(t,j,i)=>point(...p(t,j,i)),color,uv,flip)
  }
  function profile(key,u0,u1,sign,edges,color,uv) {
    for(let k=1;k<edges.length;k++){
      const from=edges[k-1],to=edges[k]
      strip(key,1,(t,j)=>{
        const [v,y]=j?to:from
        return [u0+(u1-u0)*t,y,v*sign]
      },to[2]||color,uv,sign<0)
    }
  }
  const box=(key,col,u,y,v,w,h,d)=>batch.box(key,col,...point(u,y,v),w,h,d,turn)
  const beam=(key,col,a,b,w,d=w)=>batch.beam(key,col,point(...a),point(...b),w,d)
  return {...link,trim:link.compact?1.28:4.34,point,strip,profile,box,beam}
}
