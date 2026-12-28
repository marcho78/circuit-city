// Memory Gardens construction kit. Every patch of one finish shares a single
// indexed mesh, including the individually lofted curtain walls and roof ribs.
import * as T from 'three/webgpu'
import { V, TAU, mesh, group, mat, raw, canvas, texture } from '../../../render/parts.js'
import { random } from '../../layout.js'
import { offices, displays, stockrooms, COLS, FLOORS } from './glass.js'

export const alloy='#c7d8e2', pearl='#efeee5', champagne='#efbd77', copper='#d98a4c'
export const navy='#203346', shadow='#0e1d2a', lead='#586b76', sky='#56caff', ice='#abedff'
export const warm='#ffc179', ivory='#fff5da'
export const {sin,cos,pow,abs,sqrt,max}=Math
export const row=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count,i))
export const atY=(points,y)=>points.map(p=>V(p.x,p.y+y,p.z))
export const rounded=(v,p)=>Math.sign(v)*pow(abs(v),p)
export function oval(x,y,z,w,d,segments=48,p=.7,angle=0){
  const s=sin(angle),c=cos(angle)
  return row(segments,t=>{
    const u=w*.5*rounded(sin(t*TAU),p),v=d*.5*rounded(cos(t*TAU),p)
    return V(x+c*u+s*v,y,z-s*u+c*v)
  })
}
const colors=new Map()
function rgb(hex) {
  if(!hex?.isColor&&!colors.has(hex))colors.set(hex,new T.Color(hex))
  return hex?.isColor?hex:colors.get(hex)
}

// Rectangular parametric sheets. Rows may change width, camber and rotation.
export class Fabric {
  constructor(material,cast=true){
    this.material=material
    this.cast=cast
    this.p=[];this.uv=[];this.ind=[];this.rgb=[]
  }
  loft(rows,col=0xffffff,options={}){
    const {flip=false,u=1,v=1,ox=0,oy=0,distance=false,vByY=0}=options
    const cols=rows[0].length,base=this.p.length/3
    if(rows.some(row=>row.length!==cols))throw Error('Unequal patch rows in '+this.material.name)
    const steps=[0]
    if(distance) {
      for(let j=1;j<cols;j++)steps[j]=steps[j-1]+rows[0][j].distanceTo(rows[0][j-1])
    }
    const solid=typeof col==='function'?null:rgb(col)
    for(let i=0;i<rows.length;i++){
      const ty=i/(rows.length-1)
      for(let j=0;j<cols;j++){
        const tx=distance?steps[j]/steps[cols-1]:j/(cols-1)
        const p=rows[i][j],c=solid||rgb(col(tx,ty,p,i,j))
        this.p.push(p.x,p.y,p.z)
        this.rgb.push(c.r,c.g,c.b)
        this.uv.push(ox+tx*u,oy+(vByY?p.y*vByY:ty*v))
        if(i===0||j===0)continue
        const a=base+(i-1)*cols+j-1,b=a+cols
        if(flip)this.ind.push(a,b+1,a+1,a,b,b+1)
        else this.ind.push(a,a+1,b+1,a,b+1,b)
      }
    }
  }
  strip(a,b,col,flip=false){this.loft([a,b],col,{flip})}
  cap(pts,col,flip=false){
    const base=this.p.length/3,c=rgb(col)
    const centre=pts.slice(0,-1).reduce((acc,p)=>acc.add(p),V()).divideScalar(pts.length-1)
    for(const p of [centre,...pts]){
      this.p.push(p.x,p.y,p.z)
      this.rgb.push(c.r,c.g,c.b)
      this.uv.push((p.x-centre.x)/12+.5,(p.z-centre.z+p.y-centre.y)/12+.5)
    }
    for(let j=1;j<pts.length;j++){
      if(flip)this.ind.push(base,base+j+1,base+j)
      else this.ind.push(base,base+j,base+j+1)
    }
  }
  // Arc-length tangent frames keep the mitres of the louvres continuous.
  rail(points,width,height,col,up=V(0,1,0)){
    const vs=[[],[],[],[]]
    const closed=points[0].distanceToSquared(points.at(-1))<1e-6
    for(let j=0;j<points.length;j++){
      const p=points[j],a=points[j-1]||(closed?points.at(-2):p),b=points[j+1]||(closed?points[1]:p)
      const tangent=b.clone().sub(a).normalize()
      const horizontal=tangent.clone().cross(up).normalize(),vertical=horizontal.clone().cross(tangent)
      const w=(typeof width==='function'?width(j/(points.length-1)):width)*.5
      const h=(typeof height==='function'?height(j/(points.length-1)):height)*.5
      for(let k=0;k<4;k++)vs[k].push(p.clone().addScaledVector(horizontal,k<2?w:-w).addScaledVector(vertical,k===0||k===3?-h:h))
    }
    for(let i=0;i<4;i++)this.strip(vs[i],vs[(i+1)%4],col)
    if(!closed) {
      this.strip([vs[3][0],vs[0][0]],[vs[2][0],vs[1][0]],col)
      this.strip([vs[0].at(-1),vs[3].at(-1)],[vs[1].at(-1),vs[2].at(-1)],col)
    }
  }
  plinth(pts,height,col,lid=true) {
    const upper=atY(pts,height)
    this.strip(pts,upper,col)
    if(lid){this.cap(upper,col);this.cap(pts,col,true)}
    return upper
  }
  flush(root,name) {
    if(!this.p.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.ind)
    g.computeVertexNormals()
    mesh(root,g,this.material,0,0,0,this.cast).name=name
    this.p=this.uv=this.rgb=this.ind=null
  }
}

function brushedMetal() {
  const r=random(16437)
  const plate=canvas(512,512,(ctx,w,h)=>{
    const pixels=ctx.createImageData(w,h)
    for(let y=0;y<h;y++){
      const band=211+16*r()+9*sin(TAU*y*17/h)
      const scratch=r()>.976
      const start=r()*w*.7,stop=start+r()*w*.25
      for(let x=0;x<w;x++){
        const i=4*(x+y*w)
        const value=band+21*(r()-.5)-(scratch&&x>start&&x<stop?47:0)
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value
        pixels.data[i+3]=255
      }
    }
    ctx.putImageData(pixels,0,0)
  })
  const brush=texture(plate,false,2)
  brush.name='Anodized stock • brushing'
  brush.wrapS=brush.wrapT=T.RepeatWrapping
  return mat('Satin anodized metal',{metal:.73,rough:.373,roughnessMap:brush,bumpMap:brush,bumpScale:.0022,vertexColors:true})
}

export function gardenKit(world,a,kit) {
  const root=group(a.root,'Memory Gardens'),near=group(a.detail.root,'Garden close detail')
  const metal=new Fabric(brushedMetal())
  const skin=new Fabric(mat('Powder coat',{metal:.34,rough:.44,vertexColors:true}))
  const mirror=new Fabric(mat('Polished glass and steel',{metal:.69,rough:.145,vertexColors:true}))
  const vision=new Fabric(offices())
  const exhibit=new Fabric(displays(),false)
  const stock=new Fabric(stockrooms(),false)
  const glazing=new Fabric(mat('Arcade curtain glass',{metal:.77,rough:.144,vertexColors:true,transparent:true,opacity:.29,depthWrite:false}),false)
  const ink=canvas(2048,2048),map=texture(ink,true,4)
  const title=new Fabric(raw('Garden lettering','#fff',1.28,{map,vertexColors:true}),false)
  // The lower three rows and two spare sign tiles share this canvas with
  // the hardware. Its enamel and embossing are lit by the actual street.
  const enamel=new Fabric(mat('Printed enamel',{map,metal:.32,rough:.39,vertexColors:true,
    bumpMap:map,bumpScale:.006,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.145}))
  const tiles=new Map()
  function plaque(rows,text,accent='#ffdfb8',flip=false){
    const stamp=text+accent
    if(!tiles.has(stamp)){
      const c=ink.getContext('2d'),n=tiles.size
      if(n>=50)throw Error('Memory Gardens lettering atlas is full')
      tiles.set(stamp,n)
      c.save()
      c.translate(n%4*512,Math.floor(n/4)*128)
      c.fillStyle='#101f2a';c.fillRect(0,0,512,128)
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=accent
      c.font='500 60px "IBM Plex Mono"'
      c.fillText(text,256,67,460)
      c.restore()
    }
    const n=tiles.get(stamp)
    title.loft(rows,0xffffff,{u:504/2048,v:120/2048,ox:(n%4*512+4)/2048,oy:1-(Math.floor(n/4)*128+124)/2048,flip})
  }
  function rooms(rows,count,floors,col=0xffffff,opts={}){
    vision.loft(rows,col,{u:count/COLS,v:floors/FLOORS,distance:true,...opts})
  }
  const neon=new Fabric(raw('Edge lighting','#ffffff',2.25,{vertexColors:true}),false)
  const detail=new Fabric(metal.material,false)
  const nearLight=new Fabric(neon.material,false)
  const fixings=new Fabric(mat('Obsidian ceramic',{metal:.37,rough:.59,vertexColors:true}))
  const leaf=new Fabric(null,false)
  function finish(){
    metal.flush(root,'Curtain wall structure');skin.flush(root,'Ceramic heat spreaders')
    enamel.flush(root,'Hardware enamel and stamped shields')
    mirror.flush(root,'Mirrored glass');vision.flush(root,'Lit interiors')
    neon.flush(root,'Facade lighting');fixings.flush(root,'Socket ceramic')
    detail.flush(near,'Steel detail');nearLight.flush(near,'Garden lighting')
    leaf.flush(root,'Planting beds')
    title.flush(near,'Wayfinding and unit IDs')
    exhibit.flush(root,'Gallery interiors')
    stock.flush(root,'Market stalls')
    glazing.flush(root,'Ground floor glazing')
  }
  return {world,a,kit,root,near,main:a.main,l:a.detail,metal,skin,mirror,vision,neon,fixings,detail,nearLight,leaf,finish,rooms,glazing,plaque,exhibit,stock,ink,title,enamel}
}
