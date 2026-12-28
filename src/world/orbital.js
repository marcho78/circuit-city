import * as T from 'three/webgpu'
import {Batch,V,TAU,PI,mat,raw,canvas,texture,group,plane,printed,shapes,mesh} from '../render/parts.js'
import {orbitBoard,clamp,smooth,random} from './layout.js'
import {antenna} from './districts/orbit/registry.js'

// Orbital distances and signal time are compressed for this exhibition.
// Control points are shared with the camera so a packet never misses a panel.
const hub=[orbitBoard.x+antenna[0],antenna[1]+.18,orbitBoard.z+antenna[2]]
export const contacts=[2.6,4.1,5.5,6.6,7.74,9]
const nodes=[hub,[307,148,157],[114,196,13],[84,146,-242],[415,173,-101],hub]
export function satellite(i,t){
  if(i<=0||i>=nodes.length-1)return hub.slice()
  const dt=t-contacts[i],p=nodes[i]
  const d=4+i*.8
  return [p[0]-d*dt,p[1]-dt*dt*.19,p[2]+(i===2?4.76:-3.7)*dt]
}
export function beamPoint(t){
  let i=0
  while(i<contacts.length-2&&t>contacts[i+1])i++
  const f=clamp((t-contacts[i])/(contacts[i+1]-contacts[i]))
  const a=satellite(i,t),b=satellite(i+1,t)
  return a.map((u,j)=>u+(b[j]-u)*f)
}
function solarBlanket(){
  const map=texture(canvas(1024,512,(c,w,h)=>{
    const r=random(5214)
    c.fillStyle='#101728';c.fillRect(0,0,w,h)
    for(let j=0;j<8;j++)for(let k=0;k<16;k++){
      const x=k*64,y=j*64
      const i=Math.floor(r()*4)
      c.fillStyle=['#3454a0','#355295','#30488a','#2f5299'][i]
      c.beginPath()
      for(const [dx,dy] of [[8,2],[56,2],[62,8],[62,56],[56,62],[8,62],[2,56],[2,8]])
        c.lineTo(x+dx,y+dy)
      c.closePath();c.fill()
      c.fillStyle='#c3d4ee79'
      c.fillRect(x+18,y+2,1.86,60);c.fillRect(x+44,y+2,1.86,60)
      c.fillStyle='#c0cfe447'
      for(let n=0;n<13;n++)c.fillRect(x+5,y+6+4.2*n,54,.65)
      c.fillStyle='#e5cfb58a';c.fillRect(x+28,y,8,2)
    }
    const g=c.createLinearGradient(82,0,814,440)
    g.addColorStop(0,'#1a398022');g.addColorStop(.45,'#6a84ff4d')
    g.addColorStop(.56,'#bd83ff5c');g.addColorStop(1,'#00539933')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }),true,8)
  return mat('Photovoltaic cell blanket',{map,rough:.271,metal:.64,emissiveMap:map,emissive:'#435692',emissiveIntensity:.45})
}
const frost='#dae3e6',nickel='#8a9193',gold='#dda54b',charcoal='#232837',night='#0e1a27'
function relay(world,root,i,solar){
  const body=group(root,'Relay '+i)
  const m=new Batch(body,world.m,'Satellite bus')
  // Chamfered electronics bus between two independent solar wings.
  m.round('structure',frost,0,0,0,10.4,.61,6.7)
  m.round('rubber',night,0,.323,0,10.17,.107,6.46)
  m.round('chrome',nickel,0,-.29,0,9.98,.38,6.25)
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      m.round('chrome',frost,s*5.05,.21,side*2.98,.41,.45,.36)
      for(let l=0;l<3;l++){
        m.cyl('copper',gold,s*(3+l*.55),.442,side*2.95,.183,.312,'pin')
      }
    }
    // Gimbal, yoke, tie rods and harness strain relief.
    m.round('chrome',nickel,s*6,.076,0,2,.39,.57)
    m.put('cyl','copper',gold,s*6.09,0,0,.826,1.59,.826,0,PI/2)
    for(const side of [-1,1]){
      m.beam('chrome',frost,[s*5.08,.06,side*2.19],[s*6.36,.04,0],.179)
      m.beam('chrome',frost,[s*6.33,.04,0],[s*7.47,.09,side*3.85],.168)
      m.box('copper',gold,s*16.1,.03,side*4.4,18.53,.166,.117)
      m.box('chrome',nickel,s*16,-.107,side*2.41,18.55,.298,.188)
    }
    for(let j=0;j<3;j++){
      const x=s*(9.982+j*6.15)
      m.round('structure',charcoal,x,.014,0,6.08,.19,8.73)
      plane(body,solar,x,.121,0,5.927,8.47,s>0?0:PI,-PI/2)
      plane(body,solar,x,-.091,0,5.926,8.47,0,PI/2)
      m.box('chrome',frost,s*(6.93+j*6.15),.03,0,.095,.217,8.85)
      for(const k of [-1,0,1])m.box('chrome',nickel,x,.145,k*2.15,6.1,.045,.032)
    }
    m.box('chrome',frost,s*25.41,.026,0,.175,.276,8.92)
    for(const side of [-1,1]){
      const x=s*2.63,z=side*1.53
      // Radiators above, broad phased arrays and a gold connector below.
      m.round('structure',frost,x,.416,z,4.62,.144,2.74)
      m.round('rubber',charcoal,x,.489,z,4.41,.069,2.51)
      for(let j=0;j<23;j++)m.box('chrome',nickel,x+j*.185-2.034,.564,z,.117,.18,2.35)
      m.round('structure','#a4b3c9',x,-.513,z,4.44,.173,2.65)
      m.round('chrome',frost,x,-.616,z,4.21,.092,2.53)
      m.box('copper',gold,x,-.686,z,3.64,.064,.106)
      m.box('light',side===1?'#92e8ff':'#ffbb61',s*4.58,-.7,z,.102,.066,2.034)
    }
    const z=s*3.452
    m.put('cyl','rubber',charcoal,0,.085,z,1.2,.844,1.2,0,0,PI/2)
    m.put('cyl','chrome',frost,0,.085,z+s*.4,1.12,.197,1.12,0,0,PI/2)
    m.put('cyl','glass','#3f7abe',0,.085,z+s*.504,.882,.102,.882,0,0,PI/2)
    m.put('cyl','bright','#64deff',0,.085,z+s*.564,.511,.06,.511,0,0,PI/2)
  }
  m.round('copper',gold,0,.61,0,3.32,.64,3.34)
  m.round('chrome',nickel,0,.9,0,3.25,.31,3.25)
  m.cyl('rubber',night,0,1.27,0,1.409,.62)
  m.cyl('chrome',frost,0,1.529,0,1.367,.302)
  m.cyl('glass','#263545',0,1.714,0,1.185,.117)
  m.cyl('light','#88faff',0,1.783,0,.74,.022)
  printed(body,'Optical terminal',896,126,(c,w,h)=>{
    c.fillStyle='#152231';c.fillRect(0,0,w,h)
    c.fillStyle='#edf4ff';c.font='800 98px "Barlow Condensed"'
    c.fillText('STARLINK',24,97)
    c.fillStyle='#ffca64';c.font='500 64px "IBM Plex Mono"'
    c.fillText('OPTICAL  /  0'+i,374,86,488)
  },0,0,3.369,8.06,.489)
  m.flush(false)
  return body
}
function orbitalGlow(){
  // The twilight sky shows even the lowest 8-bit alpha discontinuity after
  // additive blending. Store a continuous falloff down to a dark perimeter.
  const n=128,rgba=new Uint16Array(n*n*4)
  const one=T.DataUtils.toHalfFloat(1)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(i+j*n)*4,r2=((2*i+1)/n-1)**2+((2*j+1)/n-1)**2
    const value=.67*Math.exp(-37*r2)+.33*Math.exp(-9*r2)
    rgba[k]=rgba[k+1]=rgba[k+2]=one
    rgba[k+3]=T.DataUtils.toHalfFloat(value*(1-smooth(.65,.94,r2)))
  }
  const tex=new T.DataTexture(rgba,n,n,T.RGBAFormat,T.HalfFloatType)
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
}
function beacon(root,tex,color,gain){
  const m=new T.SpriteMaterial({map:tex,depthWrite:false,fog:false,transparent:true,blending:T.AdditiveBlending})
  m.color.set(color).multiplyScalar(gain)
  const o=new T.Sprite(m);o.renderOrder=5;root.add(o)
  return o
}
function ray(root,m){
  const o=mesh(root,shapes.pin,m,0,0,0,false);o.renderOrder=5
  return (a,b,width)=>{
    const d=V().subVectors(b,a),len=d.length()
    o.visible=width>.0001&&len>.001
    if(!o.visible)return
    o.position.copy(a).lerp(b,.5)
    o.scale.set(width,len,width);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize())
  }
}
function distant(world,root){
  const m=raw('Relay markers','#c9daff',1.5,{fog:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  const n=425,rng=random(896)
  const stars=new T.InstancedMesh(shapes.ball,m,n)
  const p=new T.Object3D()
  for(let i=0;i<n;i++){
    const a=TAU*rng(),b=.141+rng()*1.345,d=1185+210*rng()
    const size=.44+1.36*rng()**5
    p.position.set(180+d*Math.cos(a)*Math.cos(b),d*Math.sin(b),-60+d*Math.sin(a)*Math.cos(b))
    p.scale.setScalar(size);p.updateMatrix()
    stars.setMatrixAt(i,p.matrix)
  }
  root.add(stars)
  return fade=>{m.opacity=.76*fade}
}
export function addOrbitalNetwork(world){
  const root=group(world.scene,'Starlink • optical route')
  const solar=solarBlanket(),markers=distant(world,root)
  const common={transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}
  const linkM=raw('Network line','#39c6eb',1.8,common)
  const hotM=raw('Signal core','#ffe2ae',5.45,common)
  const edgeM=raw('Signal sheath','#ff932b',2.38,common)
  const sats=[],beacons=[],lines=[]
  const optical=orbitalGlow()
  for(let i=1;i<5;i++){
    sats[i]=relay(world,root,i,solar)
    beacons.push(beacon(root,optical,'#78dbff',2.8))
  }
  for(let i=1;i<nodes.length;i++)lines.push(ray(root,linkM))
  const band=ray(root,edgeM),core=ray(root,hotM)
  const flare=beacon(root,optical,'#ffba45',4.63)
  const dot=beacon(root,optical,'#fff3d9',10.9)
  let start=-Infinity
  const link=world.orbit.linkOrbit
  world.orbit.linkOrbit=time=>{start=time;return link(time)}
  world.relay=root
  root.visible=false
  return time=>{
    const t=time-start
    const fade=smooth(.05,1.72,t)*(1-smooth(9.48,10.93,t))
    root.visible=fade>0&&!world.inspecting&&!world.inMap
    if(!root.visible)return
    markers(fade)
    for(let i=1;i<5;i++){
      const o=sats[i],dt=t-contacts[i]
      o.position.fromArray(satellite(i,t))
      o.rotation.set(.25+.073*i-.046*dt,[0,.47,-.55,-.91,.66][i],.042*dt-.21,'YXZ')
      const glow=beacons[i-1]
      glow.position.copy(o.position);glow.position.y+=1.86
      const size=(4+14*Math.exp(-dt*dt*39))*fade
      glow.scale.setScalar(size)
    }
    linkM.opacity=.69*fade
    for(let i=0;i<lines.length;i++){
      const a=V(...satellite(i,t)),b=V(...satellite(i+1,t))
      const pct=clamp((t-contacts[i])/(contacts[i+1]-contacts[i]))
      const far=world.camera.position.distanceTo(a)
      lines[i](a,b.lerpVectors(a,b,pct),clamp(far*.0031,.187,2.35)*fade)
    }
    const strength=smooth(2.565,2.72,t)*(1-smooth(8.99,9.15,t))
    const pos=V(...beamPoint(t)),tail=V(...beamPoint(t-.134))
    // Clip the wake at a hand-off. The optical ray changes direction at the
    // spacecraft, without cutting diagonally across a corner of the network.
    for(let i=1;i<5;i++)if(t>=contacts[i]&&t<contacts[i]+.134)tail.fromArray(satellite(i,t))
    const factor=clamp(world.camera.position.distanceTo(pos)*.0105,.56,5.24)*strength
    band(tail,pos,.93*factor);core(tail,pos,.33*factor)
    dot.position.copy(pos);dot.scale.setScalar(2.77*factor)
    flare.position.copy(pos);flare.scale.setScalar(12*factor)
  }
}
