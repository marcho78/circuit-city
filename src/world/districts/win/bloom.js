import * as T from 'three/webgpu'
import { V, PI, TAU, mat, raw, mesh } from '../../../render/parts.js'
import { smooth } from '../../layout.js'
import { champagne, sky, warm, ivory, row, sin, cos, abs } from './fabric.js'

// One fluted, doubly curved petal. The ribs are proper seams in its indexed
// surface. Separating their finish avoids a coplanar overlay at grazing angles.
function flowerBlade() {
  const positions=[],colors=[],body=[],veins=[]
  const cuts=[-1,-.94,-.61,-.105,-.054,.054,.105,.61,.94,1]
  const color=new T.Color()
  for(let n=0;n<=12;n++){
    const t=n/12,f=sin(PI*t)**.72
    for(let j=0;j<cuts.length;j++){
      const u=cuts[j],w=(.032+f*(.77+.44*t))*.5
      const y=(u*u*.158-abs(u)*.097)*f+.208*t*t-.146*f+u*.066*sin(PI*t)
      positions.push(u*w,y,t)
      color.set(abs(u)>.865?'#eddbac':abs(u)>.46?'#7ec8ed':abs(u)>.091?'#31578e':'#ffe39a')
      color.multiplyScalar(.41+t*.77)
      colors.push(color.r,color.g,color.b)
      if(n===0||j===0)continue
      const p=positions.length/3-1,q=p-cuts.length
      const dst=j===1||j===5||j===cuts.length-1?veins:body
      dst.push(q-1,p-1,p,q-1,p,q)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex([...body,...veins])
  geometry.addGroup(0,body.length,0);geometry.addGroup(body.length,veins.length,1)
  geometry.computeVertexNormals()
  return geometry
}

function instances(root,name,g,m,count,x,z,radius) {
  const o=new T.InstancedMesh(g,m,count)
  o.instanceMatrix.setUsage(T.DynamicDrawUsage)
  o.boundingSphere=new T.Sphere(V(x,6,z),radius)
  o.name=name
  root.add(o)
  return o
}

// DIMM edge lights and the petals share an address. Each strip is one span
// of a single dynamic color buffer, updated only during the visitor's cue.
function rimLights(root,rims) {
  const p=[],indices=[],bounds=[]
  for(const [lower,upper] of rims) {
    const start=p.length/3
    for(let i=0;i<lower.length;i++){
      const base=p.length/3
      p.push(...lower[i].toArray(),...upper[i].toArray())
      if(i>0)indices.push(base-2,base,base+1,base-2,base+1,base-1)
    }
    bounds.push([start,p.length/3])
  }
  const g=new T.BufferGeometry()
  const tint=new T.Float32BufferAttribute(new Float32Array(p.length),3)
  tint.setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',tint)
  g.setIndex(indices)
  mesh(root,g,raw('DIMM address light','#ffffff',2.25,{vertexColors:true}),0,0,0,false).name='Memory bloom • address echo'
  return (i,color)=>{
    const [from,to]=bounds[i]
    for(let n=from;n<to;n++)tint.setXYZ(n,color.r,color.g,color.b)
    if(i===bounds.length-1)tint.needsUpdate=true
  }
}

export function bloom(k,x,z,water) {
  const {a,root,metal,rims}=k
  const setRim=rimLights(root,rims)
  const enamel=mat('Iridescent petals',{rough:.255,metal:.56,emissive:'#1c6684',emissiveIntensity:.27,vertexColors:true,side:T.DoubleSide})
  const fibre=raw('Gold veins','#ffcc86',2.34,{side:T.DoubleSide})
  const blades=instances(root,'Memory bloom • 24 petals',flowerBlade(),[enamel,fibre],24,x,z,8.6)
  const dust=instances(root,'Memory bloom • pollen',new T.IcosahedronGeometry(1),raw('Pollen',ivory,4.1),48,x,z,14)
  const pollen=[]
  for(let i=0;i<24;i++){
    const angle=i*TAU*.381966
    const r=.29+.79*i/24,h=7.68-1.89*i/24+.22*sin(3.38*i)
    const stalk=row(4,t=>V(x+sin(angle+t*.71)*(.18+r*t*t),3.77+(h-3.77)*t,z+cos(angle+t*.71)*(.18+r*t*t)))
    metal.rail(stalk,.052,.048,champagne,V(sin(angle),0,cos(angle)))
    pollen.push(stalk.at(-1))
  }
  const temp=new T.Object3D(),color=new T.Color()
  const tint=[new T.Color('#c7f0ff'),new T.Color('#ddf0ed'),new T.Color('#ffeecc')]
  const gold=new T.Color('#ffb747'),blue=new T.Color(sky),white=new T.Color('#fff3d2')
  function update(t) {
    const opening=smooth(.14,2.97,t)*(1-smooth(5.08,7.95,t))
    enamel.emissiveIntensity=.27+opening*.49
    water.emissiveIntensity=.58+opening*1.46
    fibre.color.set('#ffc472').multiplyScalar(1.64+opening*2.15)
    for(let i=0;i<24;i++){
      const n=i<12?0:i<20?1:2
      const u=n===0?i/12:n===1?(i-12)/8:(i-20)/4
      const theta=TAU*u+n*.34
      const time=t-i*.069
      const phase=smooth(.18,1.83,time)*(1-smooth(4.83,6.38,time))
      const highlight=smooth(.09,.66,time)*(1-smooth(1.21,3.57,time))
      const radial=.68-n*.174
      const pitch=1.006+n*.19-phase*(1.112-.195*n)
      temp.position.set(x+radial*sin(theta),3.91+n*.422,z+radial*cos(theta))
      temp.rotation.set(-pitch,theta+.27-.15*phase,.24-.18*phase,'YXZ')
      temp.scale.set(2.49-.25*n+.46*phase,2.42,5.09-.47*n)
      temp.updateMatrix()
      blades.setMatrixAt(i,temp.matrix)
      color.copy(tint[n]).lerp(white,highlight)
      blades.setColorAt(i,color)
      color.copy(blue).lerp(gold,phase*.86).lerp(white,highlight).multiplyScalar(1+highlight*2.37)
      setRim(i,color)
      temp.position.copy(pollen[i])
      temp.rotation.set(.12*sin(i),theta,-.13)
      temp.scale.set(.084,.198+.11*highlight,.084)
      temp.updateMatrix()
      dust.setMatrixAt(i,temp.matrix)
      dust.setColorAt(i,color.set(i%3?warm:ivory))
      const p=smooth(.39,5.89,time),r=1+sin(PI*p)*3.7,phi=theta+p*PI*1.66
      temp.position.set(x+sin(phi)*r,5.73+11.1*p,z+cos(phi)*r)
      const size=.081*sin(PI*p)+.0002
      temp.scale.set(size,size*1.99,size)
      temp.updateMatrix()
      dust.setMatrixAt(i+24,temp.matrix)
      dust.setColorAt(i+24,color.set(i%2?sky:warm))
    }
    for(const obj of [blades,dust]){
      obj.instanceMatrix.needsUpdate=true
      obj.instanceColor.needsUpdate=true
    }
  }
  // Absolute time keeps a replay deterministic even across a camera cut.
  let started=-Infinity,last=0
  a.bloomMemory=time=>{started=time;last=-1}
  a.updateDistrict=time=>{
    const t=time-started
    const frame=t>0&&t<8?t:0
    if(frame===last)return
    last=frame;update(frame)
  }
  update(0)
}
