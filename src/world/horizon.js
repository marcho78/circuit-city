// A second, much dimmer depth plane beyond the playable circuit. A complete
// card is an instance, including the copper, cooling vanes and edge contacts.
import * as T from 'three/webgpu'
import {attribute,cameraPosition,float,mix,normalWorld,positionWorld,smoothstep,step,texture as sample,uniform,uv,vec2,vec3} from 'three/tsl'
import {group,canvas,texture,TAU,PI,raw,Batch} from '../render/parts.js'
import {smooth,random} from './layout.js'

// Stacks are relative to the centre of the four main districts. Each record
// gives X, Z, relief bias, in-plane degrees, footprint scale and height scale.
const stacks=[
  [
    [-553,-148,-17,88, .95,1.2],[555,188,-22,268,.84,.87],
    [-131,-563,-15,0,1.05,.86],[232,586,-13,181,.78,.82],
    [-21,911,-7,-2,1.26,1.21],[697,-621,25,89,.86,1.32],
    [-902,-34,32,181,1.05,.89],[-445,-926,18,92,1.2,1.3],
    [1307,-99,-11,88,1.21,1.6]
  ],
  [
    [-563,196,-22,94,.83,1.26],[578,-164,-13,92,.92,1.47],
    [248,-526,-19,-3,.91,1.32],[-178,609,-19,179,.96,.97],
    [-788,366,3,88,.91,1.21],[838,185,12,91,.91,1.45],
    [  67,-875,12,178,1.29,1.83],[-981,-716,18,0,1.34,1.88],
    [665,941,11,182,1.44,1.5],[-1404,150,22,86,1.31,1.71]
  ],
  [
    [-549,-577,-14,-1,.87,1.2],[594,558,-14,4,.98,.85],
    [-521,562,10,89,.98,1.29],[435,-917,-19,91,1.08,1.02],
    [-939,-319,-15,179,1.01,1.21],[1017,-457,10,90,1.42,1.45],
    [1235,599,18,4,1.25,1.6],[-624,1053,-17,1,1.43,1.21],
    [-45,-1274,22,182,1.33,1.63]
  ]
]

// The case skirt meets the workbench 2 cm below its upper face.
const base=17.5,deskY=-35.52
const black=0x080f1d,slate=0x182538,navy=0x203647,iron=0x385162,steel=0x71899c
const gold=0xad7241,brass=0x765336,amber=0xffbb78,teal=0x76dcef
const polygon=(x,z,w,d,r)=>{
  w*=.5;d*=.5
  return [[x-w+r,z-d],[x+w-r,z-d],[x+w,z-d+r],[x+w,z+d-r],
    [x+w-r,z+d],[x-w+r,z+d],[x-w,z+d-r],[x-w,z-d+r]]
}
const loop=(n,f)=>Array.from({length:n},(_,i)=>f(i*TAU/n,i))
const circle=(x,z,r,n=22)=>loop(n,t=>[x+r*Math.cos(t),z+r*Math.sin(t)])

// Three separate routing masks in a small common atlas. Painted contact
// shadows tie the mechanical parts to the board without a second shadow pass.
function artwork(c,k){
  const rng=random(814+k*403)
  c.save()
  c.translate(192,112+k*224)
  c.fillStyle=['#274054','#21354d','#2c324f'][k]
  c.fillRect(-192,-112,384,224)
  function stroke(points,color,weight=1){
    c.beginPath()
    for(const [x,z] of points)c.lineTo(x,z)
    c.lineWidth=weight;c.strokeStyle=color;c.stroke()
  }
  for(let i=0;i<34;i++){
    const side=i%2?1:-1,s=i%3?1:-1,x=side*(26+rng()*72),z=(rng()-.5)*116
    const turns=i%4+3
    for(let j=0;j<turns;j++){
      const t=z+j*3
      const pts=[[side*176,t],[x+side*35,t],[x,t+s*35],[x-side*33,t+s*35]]
      stroke(pts,i%7===0&&j===1?'#ac7541':i%3===0?'#654832':'#34515d',i%7===0?1.41:.94)
      const [a,b]=pts[3];c.fillStyle='#827260';c.fillRect(a-1,b-1,2,2)
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const lane=(x,y)=>[side*x,side*(y+j*3.25)]
      const track=[lane(-154,-34),lane(-125,-34),lane(-94,-3),lane(56,-3),lane(108,49),lane(158,49)]
      const path=track.map(([x,z])=>[x,z+side*k*4])
      stroke(path,'#080d18',3.2)
      stroke(path,j===1?'#e9924c':j===2?'#527684':'#955b36',j===1?1.84:1.25)
    }
    for(const mirror of [-1,1]){
      const u=mirror*130,v=side*74
      const g=c.createRadialGradient(u,v,.5,u,v,23)
      g.addColorStop(0,mirror===side?'#ed925e':'#99b9cb');g.addColorStop(1,'#12345700')
      c.fillStyle=g;c.fillRect(u-24,v-24,48,48)
    }
  }
  for(let i=0;i<32;i++){
    const x=rng()*300-150,z=rng()*168-84
    for(let j=0;j<7;j++){
      c.fillStyle='#06131d';c.fillRect(x+j*3.4,z,2.2,7)
      c.fillStyle=j%3?'#59656d':'#917464';c.fillRect(x+j*3.4,z,2.2,1.5);c.fillRect(x+j*3.4,z+5.4,2.2,1.6)
    }
  }
  for(const z of [-95,91])for(let i=0;i<66;i++){
    c.fillStyle=i%11===0?'#edaa62':'#715235';c.fillRect((i-33)*4.13,z,2.42,5)
  }
  c.restore()
  return (x,z,w,d)=>{
    c.save()
    c.translate(192+x,112+k*224+z)
    c.scale(w*.89,d*.89)
    const g=c.createRadialGradient(0,0,.3,0,0,.81)
    g.addColorStop(0,'#01060df6');g.addColorStop(.5,'#050a13d1');g.addColorStop(1,'#06111b00')
    c.fillStyle=g;c.fillRect(-1,-1,2,2)
    c.restore()
  }
}

function card(c,k){
  const shade=artwork(c,k),rgb=new T.Color()
  const points=[],faces=[],ink=[],coords=[]
  function vertex(p,color,strength=1,glow=0){
    points.push(...p)
    rgb.setHex(color).multiplyScalar(strength).toArray(ink,ink.length)
    if(glow===-1)coords.push(.5+p[0]/384,1-(112+k*224+p[2])/672)
    else coords.push(-1,glow)
    return points.length/3-1
  }
  function panel(a,b,c,d,color,level=1,glow=0){
    const i=vertex(a,color,level,glow)
    vertex(b,color,level,glow);vertex(c,color,level,glow);vertex(d,color,level,glow)
    faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  function cap(ring,y,col,lit=0){
    const n=points.length/3
    for(const [x,z] of ring)vertex([x,y,z],col,1,lit)
    for(let i=2;i<ring.length;i++)faces.push(n,n+i,n+i-1)
  }
  function edge(a,y,b,h,col){
    for(let j=0;j<a.length;j++){
      const i=(j+1)%a.length
      const [x,z]=a[j],[u,v]=a[i],dx=u-x,dz=v-z
      const light=.65+(-.28*dx-.32*dz)/Math.max(.01,Math.hypot(dx,dz))
      panel([x,y,z],[b[j][0],h,b[j][1]],[b[i][0],h,b[i][1]],[u,y,v],col,light)
    }
  }
  function bar(x,y,z,w,d,col,lit=0){
    const a=x-w*.5,b=x+w*.5,p=z-d*.5,q=z+d*.5
    panel([a,y,p],[a,y,q],[b,y,q],[b,y,p],col,1,lit)
  }
  function chip(x,z,w,d,y,h,top,side=slate,lip=iron){
    const b=Math.min(2,w*.15,d*.15,h*.22),radius=Math.min(5,w*.17,d*.17)
    const ring=polygon(x,z,w,d,radius),inner=polygon(x,z,w-b,d-b,radius*.88)
    edge(ring,y,ring,y+h-b,side)
    edge(ring,y+h-b,inner,y+h,lip)
    cap(inner,y+h,top)
    if(!y)shade(x,z,w,d)
  }
  function post(x,z,r,h){
    const rim=circle(x,z,r,9),upper=circle(x,z,r*.84,9)
    edge(rim,.03,rim,h-1.35,navy)
    edge(rim,h-1.35,upper,h,steel);cap(upper,h,iron)
    bar(x,h+.1,z,r,1.39,black)
    bar(x,h+.13,z+r*.35,r*.43,.81,gold,.67)
  }
  function rotor(x,z,r,h){
    const shape=[
      [1,0,black],[1,h-6,navy],[1,h-4.83,brass],[.977,h-3.13,iron],[.954,h-.6,steel],
      [.94,h,gold],[.885,h,iron],[.86,h-.91,steel],[.84,h-4.7,black]
    ]
    const rim=radius=>circle(x,z,radius*r,26)
    for(let j=1;j<shape.length;j++){
      const [p,y]=shape[j-1],[q,v,col]=shape[j]
      edge(rim(p),y,rim(q),v,col)
    }
    cap(rim(.84),h-4.7,black)
    for(let j=0;j<11;j++){
      const point=(u,s)=>{
        const t=TAU*j/11+u*(.29+.35*u)+s*(.39-.15*u)
        const p=r*(.18+.65*u)
        return [x+Math.cos(t)*p,h-3.73+s*2.83+u*.54,z+Math.sin(t)*p]
      }
      for(let i=0;i<4;i++){
        const a=i/4,b=(i+1)/4
        panel(point(a,0),point(a,1),point(b,1),point(b,0),i===3?steel:iron,.83+i*.076)
      }
    }
    for(const start of [.28,3.42]){
      const lip=(v,t)=>[x+r*v*Math.cos(start+t),h+.16,z+r*v*Math.sin(start+t)]
      for(let j=0;j<7;j++){
        const a=j*.22,b=a+.198
        panel(lip(.89,a),lip(.92,a),lip(.92,b),lip(.89,b),j===1?teal:brass,1,j===1?.8:0)
      }
    }
    post(x,z,r*.22,h+.7)
    cap(circle(x,z,r*.151,11),h+.82,brass)
    cap(circle(x,z,r*.122,11),h+.88,navy)
    cap(circle(x,z,r*.047,9),h+.96,amber,1)
    shade(x,z,r*2.25,r*2.25)
  }
  function socket(x,z,w){
    chip(x,z,w,w*.91,0,9,slate,navy,brass)
    chip(x,z,w*.86,w*.77,9,6,iron,black,steel)
    chip(x,z,w*.7,w*.6,15,3,navy,brass,gold)
    const a=w*.31
    for(let j=-3;j<=3;j++){
      const u=x+j*w*.086
      bar(u,18.1,z,w*.075,w*.49,j===0?0x579aa4:0x435369)
      bar(u,18.25,z+a*.68,w*.065,1.32,j===0?teal:brass,.53)
    }
    for(const s of [-1,1])for(let j=-6;j<=6;j++)bar(x+w*s*.465,9.11,z+j*w*.051,3.38,2.3,gold)
  }
  function fins(x,z,w,d,h,n){
    chip(x,z,w,d,0,5,black,iron,brass)
    for(let j=0;j<n;j++){
      const u=(j+.5)/n-.5,dx=x+u*w*.94,g=w/n*.33
      const peak=h*(1-.55*u*u+.17*u)
      const path=[[-.46,5],[-.46,peak*.68],[-.32,peak*.91],[.1,peak],[.37,peak*.86],[.46,peak*.48],[.46,5]]
      for(let i=1;i<path.length;i++){
        const pt=(j,s)=>[dx+s*g+path[j][1]*.11,path[j][1],z+d*path[j][0]]
        panel(pt(i-1,-1),pt(i,-1),pt(i,1),pt(i-1,1),i===3?steel:i===1||i===6?navy:iron)
      }
    }
  }
  function bus(x,z,span,hand){
    for(let i=0;i<3;i++){
      const p=(t,v)=>[x+span*t,9+Math.sin(t*PI)*13,z+hand*(32*t*t+12*Math.sin(t*PI))+i*4.8+v]
      for(let j=0;j<8;j++){
        const t=j/8,u=(j+1)/8
        panel(p(t,-1.68),p(u,-1.68),p(u,1.68),p(t,1.68),i===1?gold:brass)
      }
    }
  }

  // A laminated base, bevelled shoulder and four plated mounting holes.
  const cuts=[[[29,9],[-49,12]],[[7,13],[-12,6]],[[49,12],[-24,18]]][k]
  const border=(w,d)=>{
    const poly=polygon(0,0,w,d,16+k*5)
    for(const j of [1,0]){
      const [x,y]=cuts[j],s=j?1:-1
      poly.splice(4*j+1,0,[x+s*29,s*d/2],[x+s*22,s*(d/2-y)],[x-s*22,s*(d/2-y)],[x-s*29,s*d/2])
    }
    return poly
  }
  const rim=border(344,196),inner=border(340,192)
  // Carry the edge notches into the chassis. Matching the vertex order
  // at both ends avoids stray triangles spanning the underside of a board.
  const plinth=border(368,216),chassis=border(332,184)
  edge(plinth,-base,chassis,-9,iron);edge(chassis,-9,rim,-8,navy)
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const y=-11.13-j*2.71,span=1.02
      const v=q=>s*(92.07-(9+q)*16/(base-9))
      const x=-s*124,u=x+s*41
      panel([x,y,v(y)],[x,y+span,v(y+span)],[u,y+span,v(y+span)],[u,y,v(y)],j===0?brass:slate)
    }
  }
  edge(rim,-8,rim,-3,black);edge(rim,-3,rim,-1.7,brass)
  edge(rim,-1.7,inner,0,iron)
  const origin=points.length/3
  for(const [x,z] of inner)vertex([x,0,z],0xffffff,1,-1)
  const triangles=T.ShapeUtils.triangulateShape(inner.map(p=>new T.Vector2(...p)),[])
  for(const [a,b,c] of triangles)faces.push(origin+a,origin+c,origin+b)
  for(const s of [-1,1]){
    for(const q of [-1,1]){
      const x=144*s,z=74*q
      cap(circle(x,z,7,8),.27,gold);cap(circle(x,z,5,8),.32,black)
    }
    for(let j=-2;j<=2;j++){
      const z=23*j
      const y=k===2?18:k===1?10:6,u=s*161
      chip(u,z,22,18,0,y,iron,slate,steel)
      bar(u,y+.1,z,14,9,black)
      for(let r=-1;r<=1;r++)bar(u+s*r*3.71,y+.18,z,1.14,7.11,j===0?gold:iron,.45)
      if(Math.abs(j)===2)bar(u-8*s,y+.24,z,1.76,8,teal,1)
    }
    for(let j=0;j<15;j++){
      const x=s*(j*6.8+11)
      const [u,r]=cuts[s>0?1:0]
      const z=s*(Math.abs(x-u)<31?84-r:84)
      bar(x,.24,z,3.8,6.6,j%7?brass:amber,j%7?0:.74)
    }
  }
  if(k===0){
    rotor(-76,-8,57,23);rotor(72,18,47,18)
    fins(64,-53,110,36,31,14);fins(-52,62,81,21,18,10)
    bus(-49,-29,105,-1)
    for(let i=0;i<6;i++)post(2,21*i-48,6.3,10+i%3*3.6)
  }else if(k===1){
    socket(-43,2,106)
    for(let j=0;j<4;j++){
      const x=44+j*24,h=26+9*Math.sin(.96*j)
      chip(x,-4,18,125,0,h,iron,slate,j===2?gold:steel)
      for(let i=-3;i<=3;i++){
        bar(x,h+.14,i*15-4,10.4,11.41,black)
        bar(x+6.4,h+.19,i*15-4,1.47,9.84,i===j-2?teal:brass,.92)
      }
    }
    fins(-49,-67,110,21,20,10)
    for(let j=0;j<6;j++)post(-118,20*j-50,8.06,24-1.5*Math.abs(2-j))
  }else{
    rotor(-85,20,43,23)
    fins(51,35,134,61,51,17)
    socket(89,-48,61)
    for(let j=-2;j<=2;j++)chip(-48+j*36,-57,27,25,0,8,navy,slate,iron)
    bus(-111,37,132,-1)
    for(let j=0;j<6;j++)post(25,j*12-73,4.45,18)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('pigment',new T.Float32BufferAttribute(ink,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// A short rectangular umbra follows the base, then spreads to a softer
// penumbra on the side facing away from the low key light.
function footprint(){
  const art=canvas(160,96,c=>{
    const pixels=c.createImageData(160,96)
    for(let z=0;z<96;z++)for(let x=0;x<160;x++){
      const dx=Math.max(0,Math.abs(x-79.5)-49)
      const dz=Math.max(0,Math.abs(z-47.5)-27)
      const r=Math.max(0,Math.hypot(dx,dz)-5)
      const opacity=.63*Math.exp(-.045*r*r)+.37*Math.exp(-.016*r*r)
      const k=(x+z*160)*4
      pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=255
      pixels.data[k+3]=255*opacity
    }
    c.putImageData(pixels,0,0)
  })
  const map=texture(art,true,1)
  map.name='Case contact shadows'
  return map
}

export function addHorizon(world){
  const root=group(world.scene,'Peripheral boards',180,0,-144)
  const field=group(root,'Distant hardware')
  const board=canvas(384,672),ctx=board.getContext('2d')
  const geometry=stacks.map((_,k)=>card(ctx,k))
  const atlas=texture(board,true,2)
  atlas.name='Distant signal traces'
  const t=uniform(0)
  // During the short reveal, resolve only the frontmost surface of each
  // board against the desk. Above the transition the colour pass owns depth.
  const props={fog:false,transparent:true,side:T.DoubleSide,depthWrite:true}
  const depth=new T.MeshBasicMaterial({...props,name:'Case depth',colorWrite:false})
  const m=new T.MeshBasicNodeMaterial({...props,name:'Distant printed circuits'})
  const prepass=group(field,'Aerial dissolve')
  m.forceSinglePass=depth.forceSinglePass=true
  const radial=positionWorld.xz.sub(vec2(180,-144)).length()
  const distance=positionWorld.sub(cameraPosition).length()
  const layer=smoothstep(440,1450,radial)
  const air=smoothstep(450,1900,distance)
  const contrast=float(.48).mul(layer.mul(.84).oneMinus()).mul(air.mul(.63).oneMinus())
  const mask=step(0,uv().x)
  const pigment=mix(attribute('pigment','vec3'),sample(atlas).rgb,mask)
  const phase=positionWorld.x.mul(.041).add(positionWorld.z.mul(.035)).sub(t)
  const lamp=phase.sin().mul(.5).add(.5).pow(6).mul(uv().y).mul(mask.oneMinus())
  const view=cameraPosition.sub(positionWorld).normalize()
  const grazing=smoothstep(.16,.57,view.y)
  const sun=view.dot(vec3(-.19,-.04,.98)).max(0).pow(6)
  const twilight=mix(vec3(.036,.049,.091),vec3(.182,.103,.121),sun)
  const towardHorizon=smoothstep(.06,.42,view.y).oneMinus().mul(smoothstep(315,1400,distance))
  const haze=mix(mix(vec3(.008,.014,.023),vec3(.024,.032,.055),air),twilight,towardHorizon)
  const spec=n=>normalWorld.dot(view.add(n).normalize()).abs().pow(32)
  const glint=spec(vec3(-.79,.35,.45)).mul(vec3(.42,.22,.116))
    .add(spec(vec3(.61,.47,-.63)).mul(vec3(.1,.2,.39)))
  const finish=pigment.mul(lamp.mul(2).add(1)).add(glint.mul(pigment.mul(3).add(.16)))
  m.colorNode=mix(haze,finish.mul(attribute('boardTint','vec3')),contrast.mul(grazing.mul(.56).add(.44)))
  const shadows=new Batch(field,world.m,'Distant board shadows')
  const shade=new T.MeshBasicNodeMaterial({name:'Chassis shadow',map:footprint(),color:'#080e19',
    transparent:true,depthWrite:false,fog:false})
  const darkness=uniform(0)
  shade.opacityNode=darkness.mul(smoothstep(525,1380,distance).mul(.86).oneMinus())
  const halo=raw('Distant port lights','#ffffff',.52,{map:world.glowMap,transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending})
  const p=new T.Object3D()
  for(const [k,layouts] of stacks.entries()){
    const tints=new T.InstancedBufferAttribute(new Float32Array(layouts.length*3),3)
    geometry[k].setAttribute('boardTint',tints)
    const o=new T.InstancedMesh(geometry[k],m,layouts.length)
    o.name=['Paired blowers','Socket banks','Thermal arrays'][k]
    o.renderOrder=-4
    for(const [i,[x,z,bias,angle,size,height]] of layouts.entries()){
      // All cases meet the workbench, including the outermost, tallest ones.
      const rise=height*(1.02+bias*.004)
      p.position.set(x,deskY+base*rise,z)
      p.scale.set(size,rise,size)
      p.rotation.y=angle*PI/180
      p.updateMatrix()
      o.setMatrixAt(i,p.matrix)
      const tint=[0xaecee3,0xf0dbbb,0xdfdfee,0xcebcca][(i*3+k)%4]
      new T.Color(tint).toArray(tints.array,i*3)
      for(const side of [-1,1])for(const end of [-1,1]){
        const u=side*153,v=end*46
        const h=(k===2?18:k===1?10:6)+1.3
        const at=new T.Vector3(u,h,v).applyMatrix4(p.matrix)
        const col=side===end?amber:teal
        shadows.put('card',halo,col,at.x,at.y,at.z,34*size,32*size,1,p.rotation.y,0,-PI/2)
      }
      shadows.put('card',shade,0xffffff,x+6*size,deskY+.23,z-4*size,531*size,318*size,1,p.rotation.y,0,-PI/2)
    }
    const occluder=new T.InstancedMesh(geometry[k],depth,layouts.length)
    occluder.name=o.name+' • transition depth'
    occluder.instanceMatrix=o.instanceMatrix
    occluder.renderOrder=-4.5
    prepass.add(occluder)
    field.add(o)
  }
  shadows.flush(false).children.forEach(o=>{o.renderOrder=o.material===shade?-5:-3})
  function update(time){
    const fade=smooth(122,186,world.camera.position.y)
    field.visible=fade>0
    if(!field.visible)return
    m.opacity=fade
    prepass.visible=fade<1
    darkness.value=.51*fade
    halo.opacity=.78*fade*smooth(122,334,world.camera.position.y)
    t.value=time*1.33
  }
  update.root=root
  update(world.time||0)
  return update
}
