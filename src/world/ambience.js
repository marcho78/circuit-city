import * as T from 'three/webgpu'
import {rotate,uniform,cameraPosition,positionWorld,float,smoothstep,vec3,vec4,uv,mix,normalWorld,materialColor,texture as sample} from 'three/tsl'
import {PI,TAU,group,Batch,V,raw,mat,mesh,shapes,canvas,texture,plane,ring,pipe} from '../render/parts.js'
import {random,allBoards,boardMounts,clamp,smooth,mod} from './layout.js'
import {addHorizon} from './horizon.js'

const stripLights=['#f4a764','#e3ebff','#70cbff','#fcaa67']
function surfaceGrid() {
  const rng=random(4720)
  const map=texture(canvas(1024,1024,(c,w,h)=>{
    c.fillStyle='#101e2d';c.fillRect(0,0,w,h)
    c.lineWidth=1
    for(let i=0;i<32;i++){
      c.strokeStyle=i%4===0?'#1f374a':'#192b3a'
      const x=i*32+.5
      c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()
      c.beginPath();c.moveTo(0,x);c.lineTo(w,x);c.stroke()
      for(let j=0;j<32;j++)if((i+j)%4===0){
        const y=j*32+.5
        c.strokeStyle='#31516b';c.beginPath();c.moveTo(x-5,y);c.lineTo(x+5,y);c.moveTo(x,y-5);c.lineTo(x,y+5);c.stroke()
      }
    }
    for(let i=0;i<3100;i++){
      c.fillStyle=rng()>.84?'#ffffff16':'#03091279'
      c.fillRect(rng()*w,rng()*h,1+rng()*3,1)
    }
    for(let i=0;i<50;i++){
      const x=rng()*w,y=rng()*h
      c.strokeStyle='#a0e7ff13';c.beginPath();c.moveTo(x,y);c.lineTo(x+rng()*120,y+rng()*60);c.stroke()
    }
  }),true,8)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(14,14)
  return map
}
function farCity(world) {
  // Beyond the board edges, radio masts and stepped distant silhouettes.
  // Windows are independent of the fogged opaque pass, like runway lights in mist.
  const rng=random(7253)
  const set=new Batch(world.scene,world.m,'Backplane')
  const hull=raw('Distant profile','#141929',.75,{fog:false,transparent:true,depthWrite:false})
  const lights=raw('Distant office lights','#ffffff',.64,{fog:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const dark=raw('Far mezzanine','#211c2a',.87,{fog:false,transparent:true,depthWrite:false})
  const shore=raw('Distant embankment','#132137',.73,{fog:false,transparent:true,depthWrite:false})
  const edge=raw('Reflections along the quay','#ffffff',.42,{fog:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const banks=random(421)
  // A continuous bevelled rim grounds the skyline against the workbench.
  // The top of each segment meets the lower frontage of the office blocks.
  for(let i=0;i<152;i++){
    const a=i*TAU/152,u=Math.cos(a),v=Math.sin(a),rot=PI*.5-a
    const t=-25+banks()*7,r=813+8*banks()
    set.box(shore,'#fff',180+u*(r+124),(t-110)*.5,-144+v*(r+124),48,t+110,250,rot)
    for(let j=-3;j<=3;j++){
      const x=180+u*r-v*j*5.69,z=-144+v*r+u*j*5.69
      const y=t-(banks()>.5?1.4:3.6)
      if(banks()<.63)set.box(edge,stripLights[i%4],x,y,z,3.06+banks()*2,.74,4.12,rot)
    }
  }
  for(let i=0;i<280;i++){
    const a=(i+rng())/280*TAU,d=840+rng()*245
    const x=180+Math.cos(a)*d,z=-144+Math.sin(a)*d
    const height=12+Math.pow(rng(),3)*63*(1+Math.sin(a*13)**4*.69)
    const radius=6+13*rng(),t=height-37
    const m=rng()>.51?hull:dark
    const rot=PI*.5-a
    const pad=radius*.87
    const levels=height>59?3:2
    for(let j=0;j<levels;j++){
      const upper=t-height*(Math.pow(j/levels,1.22))
      const w=radius*(1.03+j*.49)
      set.box(m,'#fff',x,(upper-78)*.5,z,w,upper+78,w*.78,rot)
      if(rng()<.35){
        set.box(lights,stripLights[i%4],x,upper-2.24,z,w,1.03,w*.79,rot)
      }
    }
    if(height>53&&rng()>.34){
      const u=height*.12+rng()*16
      set.cyl(m,'#fff',x,t+u*.5,z,.53,u,'pin')
      set.cyl(lights,'#ff3e12',x,t+u,z,1.29,1.69,'pin')
    }
    for(let j=0;j<10;j++){
      const q=(rng()-.5)*pad
      const y=t-3-rng()*height*.78
      const length=1.3+Math.pow(rng(),4)*pad
      set.box(lights,stripLights[(i+j)%4],x+q*Math.cos(rot),y,z-q*Math.sin(rot),length,.9+rng(),1.2,rot)
    }
  }
  world.horizon=set.flush(false)
  world.horizon.children.forEach(o=>{o.renderOrder=o.material===lights||o.material===edge?-3:o.material===shore?-5:-4})
  const haze=new T.MeshBasicNodeMaterial({name:'Low mist',color:'#30415c',transparent:true,depthWrite:false,side:T.BackSide,fog:false})
  const visibility=uniform(1)
  haze.opacityNode=smoothstep(float(-34),float(36),positionWorld.y).oneMinus().mul(visibility).mul(.62)
  const mist=mesh(world.horizon,new T.CylinderGeometry(797,789,160,128,1,true),haze,180,-40,-144,false)
  mist.renderOrder=-2
  return height=>{
    const a=1-smooth(31,131,height)
    lights.opacity=.29*a;hull.opacity=.19*a;dark.opacity=.15*a
    visibility.value=a;shore.opacity=a*.59;edge.opacity=a*.25
    world.horizon.visible=height<131
  }
}
function glowSprite(){
  return texture(canvas(96,96,(c,w,h)=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    for(const [t,o] of [[0,1],[.13,.61],[.29,.21],[.55,.049],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+o+')')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }))
}
function particles(world) {
  const n=world.hires?1600:690,rng=random(1512)
  const p=new T.InstancedMesh(shapes.card,raw('Fibre dust','#ffe5a8',1.21,{map:world.glowMap,transparent:true,blending:T.AdditiveBlending,opacity:.52,depthWrite:false}),n)
  p.renderOrder=3;p.frustumCulled=false;world.scene.add(p)
  const data=[]
  for(let i=0;i<n;i++) {
    const size=.038+rng()**3*.22
    data.push([rng()*148,rng()*64,rng()*148,size,rng()*6,1+rng()])
  }
  const obj=new T.Object3D()
  return time=>{
    const {camera}=world,c=camera.position
    p.visible=c.y<130&&world.quality!=='low'
    if(!p.visible)return
    obj.quaternion.copy(camera.quaternion)
    for(let i=0;i<n;i++){
      const [x,y,z,r,ph,v]=data[i]
      const u=mod(x+time*.42*v-c.x,148)-74
      const w=mod(z+Math.cos(ph+time*.33)*2-c.z,148)-74
      obj.position.set(c.x+u,mod(y+.18*time*v,64),c.z+w)
      obj.scale.setScalar(r*(.78+.22*Math.sin(ph+time*2)))
      obj.updateMatrix();p.setMatrixAt(i,obj.matrix)
    }
    p.instanceMatrix.needsUpdate=true
  }
}
function tableLights(world) {
  const root=group(world.scene,'Lamps under PCBs')
  const glow=raw('Desk reflections','#ffffff',.28,{transparent:true,blending:T.AdditiveBlending,depthWrite:false,map:world.glowMap})
  const shade=raw('Board shadows','#070908',.1,{transparent:true,depthWrite:false,opacity:.76,map:world.glowMap})
  const all=new Batch(root,world.m,'Light pools')
  for(const b of allBoards) {
    for(const [u,v,r] of boardMounts(b)){
      const x=b.x+u,z=b.z+v
      all.put('card',shade,'#fff',x,-35.05,z,28*r,28*r,1,0,0,-PI/2)
      all.put('card',shade,'#fff',x,-34.98,z,16*r,16*r,1,0,0,-PI/2)
    }
    for(let k=0;k<4;k++){
      const a=k*TAU/4
      const x=b.x+Math.cos(a)*(b.w/2-15),z=b.z+Math.sin(a)*(b.d/2-11)
      all.put('card',glow,b.light,x,-35.2,z,b.w*1.1,b.d*1.26,1,0,0,-PI/2)
    }
  }
  all.flush(false)
}
function fanGobo(world){
  const y=4.917
  // A soft shadow from the overhead cooling fan. The hub is off-platform.
  const mask=texture(canvas(512,512,(c,w,h)=>{
    c.translate(w/2,h/2)
    c.filter='blur(9px)'
    c.fillStyle='#000'
    for(let i=0;i<8;i++){
      c.rotate(TAU/8);c.beginPath();c.moveTo(0,0)
      c.bezierCurveTo(2,-78,42,-194,129,-205)
      c.bezierCurveTo(149,-200,157,-171,143,-161)
      c.bezierCurveTo(80,-131,58,-54,0,0)
      c.fill()
    }
  }),false)
  const m=new T.MeshBasicNodeMaterial({name:'Fan shadow',depthWrite:false,transparent:true,color:'#000408',opacity:.43})
  const theta=uniform(0)
  const xy=positionWorld.xz.sub(new T.Vector2(2,-2.8)).div(26)
  const u=rotate(xy,theta).add(.5)
  m.opacityNode=sample(mask,u).a.mul(.4)
  const top=plane(world.areas[0].root,m,0,y,7.25,37.98,10.5,0,-PI/2)
  top.renderOrder=1;world.gobo=top
  return time=>{theta.value=time*.593}
}
export function addAmbience(world){
  world.glowMap=glowSprite()
  const desk=new T.MeshStandardNodeMaterial({name:'Workbench',map:surfaceGrid(),roughness:.44,metalness:.43,transparent:true})
  const fromCentre=positionWorld.xz.sub(new T.Vector2(180,-144)).length()
  const aerial=smoothstep(float(120),float(338),cameraPosition.y)
  desk.opacityNode=mix(smoothstep(615,1170,fromCentre),smoothstep(920,2220,fromCentre),aerial).oneMinus()
  const floor=mesh(world.scene,shapes.box,desk,180,-37,-144,false)
  floor.renderOrder=-6
  floor.scale.set(5200,3,5200)
  const horizon=farCity(world),perimeter=addHorizon(world);tableLights(world)
  const updateParticles=particles(world),fanShadow=fanGobo(world)
  return t=>{
    const y=world.camera.position.y
    updateParticles(t);fanShadow(t)
    horizon(y)
    perimeter.root.visible=!world.inspecting&&!world.inMap
    if(perimeter.root.visible)perimeter(t)
  }
}
