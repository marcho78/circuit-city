import * as T from 'three/webgpu'
import {canvas,texture,mat,raw,group,mesh,V,TAU,PI} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {Fabric,row,oval} from '../win/fabric.js'
import {addPlanting} from '../win/planting.js'

export {T,V,PI,TAU,Fabric,row,oval,group,mesh}
export const {sin,cos,abs,sqrt}=Math
export const Z=-3
export const carbon='#202333',ink='#100e1a',iron='#435363',black='#291828'
export const brass='#e39e61',gold='#f5c787',copper='#d16b3d',bronze='#9a472a',nickel='#dbc6b8'
export const garnet='#831e2b',ruby='#ce3a24',wine='#56182a',pearl='#f4e5cd',green='#54868b'
export const amber='#ff9a4e',fire='#ff4920',warm='#ffe5af',cyan='#a7ffff'

export const radial=(a,r,h,z=Z,x=0)=>V(x+r*sin(a),h,z+r*cos(a))
export const arc=(r,h,n=64,z=Z,a=0,b=TAU,x=0)=>row(n,t=>radial(a+(b-a)*t,r,h,z,x))
export function turn(f,profile,col,n=64,z=Z,a=0,b=TAU,x=0){
  const rings=profile.map(([r,y])=>arc(r,y,n,z,a,b,x))
  for(let i=1;i<rings.length;i++)f.strip(rings[i-1],rings[i],Array.isArray(col)?col[i-1]:col)
}
export function geometry(f){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(f.p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(f.rgb,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(f.uv,2))
  g.setIndex(f.ind)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

function brushing(){
  const rng=random(395)
  const map=texture(canvas(512,256,(c,w,h)=>{
    for(let j=0;j<h;j++){
      const y=165+rng()*63
      c.fillStyle='rgb('+y+','+y+','+y+')'
      c.fillRect(0,j,w,1)
      for(let i=0;i<10;i++){
        c.fillStyle=rng()<.5?'#ffffff1e':'#462b2722'
        c.fillRect(rng()*w,j,33+rng()*138,.71)
      }
    }
  }),false,4)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Each bay has a rear wall, separate office lights, blinds and a frame.
// At ground level the back wall sits behind actual furniture and glazing.
function windows(){
  const r=random(1615)
  const map=texture(canvas(1536,1024,(c,w,h)=>{
    const rect=(col,x,y,a,b)=>{c.fillStyle=col;c.fillRect(x,y,a,b)}
    const colors=['#223348','#8b472f','#434353','#192a3c','#784644','#263951','#a46f53','#4b505b']
    for(let j=0;j<8;j++)for(let i=0;i<24;i++){
      c.save();c.translate(64*i,128*j)
      const lit=r()>.52,blind=r()**3*85
      rect(colors[Math.floor(r()*colors.length)],0,0,64,128)
      const g=c.createLinearGradient(0,0,0,128)
      g.addColorStop(0,'#150d23df');g.addColorStop(.23,lit?'#ffeeafae':'#79afc648')
      g.addColorStop(.74,lit?'#d88c625b':'#32455d80');g.addColorStop(1,'#0f142b')
      rect(g,0,0,64,128)
      if(lit)rect('#ffdda3',11,20,40,3.3)
      const u=3+r()*13
      rect('#151b2bb0',u,42,41,35)
      for(let k=0;k<7;k++)rect(k%3===1?'#fcaf7166':'#768aac66',u+3,45+k*4,4+r()*32,1.2)
      if(r()<.6){
        rect('#151221ec',4,81,58,4)
        for(const t of [9,52])rect('#14101ade',t,85,2.4,25)
        const v=r()*31+4
        rect('#1b1826',v,75,16,23);rect('#151522',v+1.4,99,18,3)
        rect('#151522',v+6,96,4,17);rect('#18111b',v,111,18,2.1)
      }else{
        for(let k=0;k<4;k++){
          rect('#251925a8',8,77+k*9,47,9)
          for(let n=0;n<9;n++)rect(n%3?'#c178637c':'#9eb4c360',10+n*4.8,77+k*9,2+r(),6.4)
        }
      }
      rect('#050f17cd',0,0,64,8)
      for(let y=7;y<blind;y+=3.6)rect('#31252cb8',0,y,64,2.6)
      rect('#090c19ee',0,117,64,11);rect('#d697688f',0,116,64,1.4)
      rect('#140f1bcc',0,0,4,128);rect('#dec5a9ad',4,0,1.1,128)
      rect('#e1d1ae40',54,7,1,110)
      c.restore()
    }
  }),true,5)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.name='Halo • occupied bays'
  return mat('Halo • smoked ruby curtain wall',{map,metal:.48,rough:.17,vertexColors:true,
    emissive:'#ffe4d4',emissiveMap:map,emissiveIntensity:.88,side:T.DoubleSide})
}

function marquees(parent){
  const atlas=canvas(1536,1024),ctx=atlas.getContext('2d')
  const map=texture(atlas,true,8),labels=new Map()
  map.name='Halo • porcelain lettering'
  const sheet=new Fabric(raw('Halo • signs','#fff',1.57,{map,side:T.DoubleSide}),false)
  function plaque(rows,title,hint,flag='#ff7044'){
    const key=title+hint
    if(!labels.has(key)){
      const i=labels.size
      if(i>=16)throw Error('Halo signage atlas overflow')
      labels.set(key,i)
      ctx.save();ctx.translate(i%2*768,Math.floor(i/2)*128)
      ctx.fillStyle='#140f1b';ctx.fillRect(0,0,768,128)
      ctx.fillStyle=flag;ctx.fillRect(11,14,3,100);ctx.fillRect(754,14,3,100)
      ctx.fillStyle='#f7e6d6';ctx.font='800 74px "Barlow Condensed", sans-serif'
      ctx.textBaseline='middle';ctx.textAlign='center'
      ctx.fillText(title,384,50,710)
      ctx.fillStyle=flag;ctx.font='500 25px "IBM Plex Mono", monospace'
      ctx.fillText(hint,384,103,713)
      ctx.restore();map.needsUpdate=true
    }
    const i=labels.get(key)
    sheet.loft(rows,0xffffff,{u:764/1536,v:124/1024,ox:(i%2*768+2)/1536,oy:1-(Math.floor(i/2)*128+126)/1024})
  }
  return {plaque,finish:()=>sheet.flush(parent,'Porcelain signage')}
}

export function atelier(world,a,solid){
  const root=group(a.root,'Halo Pavilion')
  const near=group(a.detail.root,'Halo • promenade')
  const satin=brushing()
  const metal=mat('Halo • drawn copper',{metal:.76,rough:.375,bumpMap:satin,bumpScale:.0022,roughnessMap:satin,vertexColors:true,side:T.DoubleSide})
  const enamel=mat('Halo • kiln fired garnet',{metal:.43,rough:.302,vertexColors:true,side:T.DoubleSide})
  const mirror=mat('Halo • smoked metal',{metal:.75,rough:.147,vertexColors:true,side:T.DoubleSide})
  const ribbon=raw('Halo • porcelain light','#fff',2.14,{vertexColors:true,side:T.DoubleSide})
  const pulse=raw('Halo • optical bus','#fff',1.51,{vertexColors:true,side:T.DoubleSide})
  const glass=mat('Halo • cast glass',{metal:.66,rough:.113,vertexColors:true,transparent:true,
    opacity:.31,depthWrite:false,side:T.DoubleSide})
  glass.forceSinglePass=true
  const materials={metal,enamel,mirror,ribbon,pulse,glass,office:windows()}
  const k={world,a,solid,root,near,main:a.main,l:a.detail,materials}
  for(const [name,m] of Object.entries(materials))k[name]=new Fabric(m,!m.isMeshBasicMaterial&&!m.transparent)
  k.rooms=(rows,bays,floors,shade=pearl,extra={})=>k.office.loft(rows,shade,{u:bays/24,v:floors/8,distance:true,...extra})
  k.detail=new Fabric(metal,false)
  k.leaf=new Fabric(null,false)
  addPlanting(k)
  k.leaf.material.name='Halo • canopy leaves'
  k.leaf.material.map.name='Halo • leaf clusters'
  const signs=marquees(root)
  k.plaque=signs.plaque
  k.finish=()=>{
    for(const [name,m] of Object.entries(materials))k[name].flush(root,m.name)
    k.detail.flush(near,'Halo • fine metalwork')
    k.leaf.flush(root,'Halo • plantings')
    signs.finish()
  }
  return k
}
