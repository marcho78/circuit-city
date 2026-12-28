import * as T from 'three/webgpu'
import {V,PI,TAU,canvas,texture,mat} from '../../render/parts.js'
import {random} from '../layout.js'

// One small branch per card. A cutout preserves individual leaves in projection.
function sprig(){
  const rng=random(3189)
  return texture(canvas(256,256,c=>{
    function shoot(x,y,angle,len,n,level){
      c.save()
      c.translate(x,y);c.rotate(angle)
      const sway=(rng()-.5)*len*.23
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(sway,-len*.56,0,-len)
      c.lineWidth=level===0?3.9:1.8;c.strokeStyle=level===0?'#725139':'#847145'
      c.stroke()
      for(let i=0;i<n;i++){
        const t=(i+.26)/n,dx=sway*2*t*(1-t),dy=-len*t
        const side=(i&1)?1:-1
        if(!level){
          shoot(dx,dy,(.58+rng()*.76)*side,(62+50*rng())*(1-.51*t),9,1)
        }else{
          const radius=(.55+rng()*.55)*(1.28-.54*t)
          const tint=Math.floor(25+rng()*32+t*14)
          c.save()
          c.translate(dx,dy);c.rotate(side*(.55+rng()*.7))
          c.scale(radius,radius)
          c.beginPath();c.moveTo(0,0)
          c.bezierCurveTo(-15,-3,-12,-22,-1,-34)
          c.bezierCurveTo(7,-22,14,-6,0,0)
          c.fillStyle='hsl('+(75+Math.floor(rng()*29))+' 40% '+tint+'%)';c.fill()
          c.beginPath();c.moveTo(0,0);c.lineTo(-1,-29)
          c.strokeStyle='#d6e7ab78';c.lineWidth=1.5;c.stroke()
          c.restore()
        }
      }
      c.restore()
    }
    shoot(128,252,0,192,17,0)
  }),true,2)
}
function sapling(seed){
  const rng=random(seed),Y=V(0,1,0)
  const bark={pos:[],face:[],tint:[]},leaves={pos:[],face:[],uv:[],tint:[]}
  const seg=(p,q,r,R)=>{
    const i=bark.pos.length/3
    const t=q.clone().sub(p).normalize()
    const n=V(.95,0,.4).cross(t).normalize()
    for(let j=0;j<5;j++){
      const d=n.clone().applyAxisAngle(t,TAU*j/5)
      for(const a of [p.clone().addScaledVector(d,r),q.clone().addScaledVector(d,R)]) {
        bark.pos.push(...a.toArray())
        bark.tint.push(.22,.092,.048)
      }
      const u=i+j*2,v=i+(j+1)%5*2
      bark.face.push(u,v,u+1,u+1,v,v+1)
    }
  }
  const card=(p,angle,size,tilt,shade)=>{
    const dir=V(Math.sin(angle),0,Math.cos(angle)),j=leaves.pos.length/3
    const along=Y.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(dir,Math.sin(tilt))
    const across=V(dir.z,0,-dir.x).applyAxisAngle(along,(rng()-.5)*1.64)
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const pt=p.clone().addScaledVector(across,(u-.5)*size*1.17).addScaledVector(along,v*size)
      leaves.pos.push(...pt.toArray());leaves.uv.push(u,v)
      const lum=shade*(v?.91:.44)
      leaves.tint.push(lum,lum*.98,lum*.86)
    }
    leaves.face.push(j,j+1,j+2,j,j+2,j+3)
  }
  const base=V(0,.31,0)
  let trunk=base
  for(let i=0;i<9;i++){
    const prev=trunk
    trunk=prev.clone().add(V((rng()-.54)*.1,i===0?.61:.124+rng()*.072,(rng()-.51)*.13))
    seg(prev,trunk,i===0?.082:.053-i*.004,.051-i*.0046)
    const angle=2.4*i+rng()*.58
    const d=V(Math.sin(angle),0,Math.cos(angle))
    const len=.54+rng()*.2-.49*(i/8)**2
    const elbow=trunk.clone().addScaledVector(d,len*.48).add(V(0,.19,0))
    const end=elbow.clone().addScaledVector(d,len*.48).add(V(0,.15+rng()*.26,0))
    seg(trunk,elbow,.03,.021);seg(elbow,end,.021,.005)
    for(let j=0;j<4;j++){
      const theta=angle+(j%2?1:-1)*(.77+rng()*.94)
      const spread=.19+rng()*.11
      const from=elbow.clone().lerp(end,j*.32)
      const tip=from.clone().add(V(Math.sin(theta)*spread,.11+rng()*.19,Math.cos(theta)*spread))
      seg(from,tip,.012,.004)
      card(from,theta,.48+rng()*.18,.48+rng()*.81,.85+rng()*.61)
      card(tip,theta+(rng()-.5)*3,.28+rng()*.3,.53+rng()*1.64,1+rng()*.45)
      card(tip,theta+PI,.42,.35+rng(),1.07)
    }
  }
  for(let j=0;j<22;j++){
    const a=TAU*j/22
    card(V(Math.sin(a)*.34,.37,Math.cos(a)*.34),a,.26+rng()*.11,rng()*1.36,1.02)
  }
  const bake=({pos,tint,face,uv})=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
    if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(face);g.computeVertexNormals()
    return g
  }
  return [bake(bark),bake(leaves)]
}
function stock(){
  const map=sprig()
  const leaves=mat('Courtyard • olive leaves',{metal:.015,rough:.82,vertexColors:true,side:T.DoubleSide,map,emissiveMap:map,emissive:'#797952',emissiveIntensity:.6,alphaTest:.35})
  const wood=mat('Courtyard • branches',{metal:.06,rough:.82,vertexColors:true})
  return {leaves,wood,trees:[sapling(256),sapling(5617)]}
}
export function garden(a,x,y,z,rng,size=1){
  const {trees,leaves,wood}=a.saplings??=stock()
  const l=a.detail,s=size*(.8+rng()*.4),angle=rng()*TAU
  const [branch,leaf]=trees[Math.floor(rng()*trees.length)]
  // The street trees sit in a dark ceramic pot with a brass band and an inset uplight.
  const terrace=y>.27
  const surface=terrace?y:.002
  const type=terrace?'pin':'cyl'
  l.cyl('rubber','#1f2527',x,surface+.054*s,z,.55*s,.109*s,type)
  l.cyl('chrome','#495454',x,surface+.19*s,z,.586*s,.246*s,type)
  l.cyl('copper','#ddac68',x,surface+.307*s,z,.598*s,.045*s,type)
  l.cyl('rubber','#291c18',x,surface+.338*s,z,.555*s,.025*s,type)
  if(!terrace){
    l.cyl('secondary','#93897d',x,.09*s,z,.56*s,.029*s)
    a.solids.push({x,z,circle:true,w:1.17*s,d:1.17*s})
  }
  l.put(branch,wood,'#fff',x,surface,z,s,s,s,angle)
  l.put(leaf,leaves,rng()>.43?'#f8e9b2':'#d3f4e4',x,surface,z,s,s,s,angle)
}
