import * as T from 'three/webgpu'
import {canvas,group,mat,raw,shapes,texture,V} from '../render/parts.js'
import {Fabric,disk} from './districts/mac/fabric.js'
import {mix,nearest,PLATFORM,trackHeight,smooth} from './layout.js'

const nickel='#dfddd3',satin='#b2b7bc',gilt='#edb46c',copper='#c87941',bronze='#915233'
const steel='#5d6971',gold='#ffcd82',ivory='#fff0c9'
const {sin,cos,abs,min,max}=Math

// The underside sees amber light reflected from its pads and bronze soffit.
// Store that gradient in the material so it costs no additional scene lights.
function finishes(){
  const diffuse=texture(canvas(16,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [v,col] of [[0,'#673e25'],[.14,'#41281c'],[.45,'#1c1a1a'],[.72,'#211e19'],[.95,'#644128'],[1,'#463322']]){
      g.addColorStop(v,col)
    }
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }))
  diffuse.name='Viaduct · bounce'
  return {
    ceiling:soffit(),
    metal:mat('Viaduct · brushed nickel',{metal:.56,rough:.31,vertexColors:true,emissive:'#fff',emissiveMap:diffuse}),
    light:raw('Viaduct · inlay','#ffffff',1.85,{vertexColors:true,side:T.DoubleSide})
  }
}

// Cross sections of a folded lead, walking from the copper land to its seat.
// Each row contains elevation, fore/aft centre and half-depth, then the
// lateral offset and half-width of the two arms of the fork.
const fold=[
  [0, .78,.191,.493,.339],
  [.018,.759,.194,.493,.346],
  [.051,.627,.142,.441,.299],
  [.101,.562,.117,.375,.272],
  [.218,.494,.11,.275,.245],
  [.411,.366,.107,.214,.206],
  [.597,.273,.111,.203,.195],
  [.726,.273,.119,.233,.196],
  [.828,.333,.127,.34,.202],
  [.911,.455,.159,.518,.208],
  [.963,.593,.211,.681,.231],
  [1,.669,.287,.715,.267]
]
// Eased corners of the rolled strip. The broad faces keep a flat reflection.
const rim=[[-.68,1],[.68,1],[1,.66],[1,-.66],[.68,-1],[-.68,-1],[-1,-.66],[-1,.66],[-.68,1]]
const coarse=[[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]]

// Low chamfered slabs, including the top face. All fittings stay inside the
// original dimensions of the concrete supports and bearing plates.
function fitting(f,x,z,y,half,depth,h,col,inset=.09,slope=null){
  const p=(i,s,t)=>{
    const [u,v]=rim[i]
    const dx=u*half*s,dz=v*depth*s
    return [x+dx,y+h*t+(slope?slope(dx,dz):0),z+dz]
  }
  const bevel=1-inset
  f.patch('metal',8,1,(u,v,i)=>p(i,1,v*.61),col)
  f.patch('metal',8,1,(u,v,i)=>p(i,1-v*inset,.61+v*.39),gilt)
  disk(f,'metal',8,t=>p(8*t,bevel,1),[x,y+h,z],col)
  if(slope)disk(f,'metal',8,t=>p(8-8*t,1,0),[x,y,z],steel)
}

function lead(f,far,spec){
  const {x,z,h,half,depth,small=false,platform=false,gradient=0}=spec
  const slope=(dx,dz)=>small?-PLATFORM/25*dz:gradient*dx
  const span=small?.51:min(1.83,depth)
  const foot=min(h*.13,.129),head=min(h*.088,.165)
  const sides=small?[0]:[-1,1]
  for(const side of sides){
    const seat=z+side*(depth-span)
    const contact=seat+side*.707*span
    fitting(f,x,contact,.008,half*.99,small?.56:span*.284,foot,copper)
    const p=(row,u,v,arm)=>{
      const [t,center,r,offset,w]=row
      const a=arm?arm*offset+u*w:u*(offset+w)
      const d=side===0?v*(.229+.24*abs(t-.5)):span*(side*center+v*r)
      const pitch=slope(half*a,seat+d-z)*t**4
      return [x+half*a,mix(foot*.97,h-head*.81,t)+pitch,seat+d]
    }
    // One smooth chamfered band on each side of the central slot. A narrow
    // bronze reveal borders the recessed lamp on the outward face.
    for(const arm of [-1,1]){
      f.patch('metal',8,fold.length-1,(u,v,i,j)=>p(fold[j],...rim[i],arm),
        (u,v,i,j)=>i===2||i===7?satin:j<2?gilt:nickel)
      if(small||h<1.08)continue
      const strip=(key,col,width,rise,c1,c2)=>{
        f.patch(key,1,c2-c1,(u,v,i,j)=>p(fold[c1+j],(u-.5)*width,side*rise,arm),col,null,side<0)
      }
      strip('metal',bronze,.86,1.028,2,10)
      strip('light',platform?gold:ivory,.273,1.053,3,9)
    }
    // The distance version preserves the bent silhouette but merges the
    // two narrow arms into one stamped sheet.
    const low=[fold[0],fold[3],fold[6],fold[9],fold[11]]
    far.patch('metal',4,4,(u,v,i,j)=>{
      const q=p(low[j],...coarse[i],0)
      if(j===0)q[1]=.01
      if(j===4)q[1]+=head*.81
      return q
    },(u,v)=>v===0?copper:nickel)
  }
  const hw=small||platform?half:half*1.2
  const hd=small||platform?depth:depth*1.157
  fitting(f,x,z,h-head,hw,hd,head,gilt,.068,slope)
  if(h>1.5&&!small){
    for(const side of [-1,1]){
      f.patch('light',1,1,(u,v)=>[x+hw*(u-.5)*1.23,h-head*(.81-.193*v)+slope(hw*(u-.5)*1.23,0),z+side*(hd+.001)],gold)
      // The underside is visible at eye level. A bronze shear plate and
      // two recessed contact strips hold the two forks in a shared shoe.
      f.patch('metal',1,1,(u,v)=>[x+hw*.71*side+(u-.5)*.143,h-head-.011+slope(hw*.71*side+(u-.5)*.143,0),z+hd*(v-.5)*1.16],bronze)
      f.patch('light',1,1,(u,v)=>[x+hw*side*.71+(v-.5)*.036,h-head-.016+slope(hw*.71*side+(v-.5)*.036,0),z+(u-.5)*hd*.76],gold)
    }
  }
}

function pool(){
  const map=texture(canvas(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [v,a] of [[0,.79],[.14,.58],[.42,.26],[.83,.025],[1,0]])g.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }))
  return raw('Viaduct · reflected light','#ffae60',.36,{map,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
}

// Pressed ceiling panels include a pair of recessed amber lamps. Their
// reflection falls off over the alloy grooves and pools on the paving below.
function soffit(){
  const map=canvas(512,512),emission=canvas(512,512)
  const c=map.getContext('2d'),e=emission.getContext('2d')
  const rr=(ctx,col,x,y,w,h,r)=>{
    ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
  }
  rr(c,'#232426',0,0,512,512,0)
  rr(c,'#5f5951',3,3,506,506,16)
  rr(c,'#383b40',7,7,498,498,14)
  rr(e,'#160f09',0,0,512,512,0)
  for(let i=0;i<16;i++){
    const x=17+i*30.1
    rr(c,'#1d2024',x,20,27,472,11)
    rr(c,i%3===1?'#866951':'#725e4e',x+3,21,22,469,8)
    rr(c,'#c89963',x+4,26,3.1,458,2)
    rr(c,'#614733',x+20,26,4,458,2)
  }
  for(const y of [69,443]){
    const g=e.createRadialGradient(256,y,14,256,y,211)
    g.addColorStop(0,'#8b6239');g.addColorStop(.49,'#442814');g.addColorStop(1,'#23090200')
    rr(e,g,0,0,512,512,0)
    rr(c,'#aca08c',132,y-18,248,36,14)
    rr(c,'#1e232b',137,y-14,238,28,11)
    rr(c,'#f5dbb8',158,y-6,196,12,6)
    rr(e,'#ffcf8a',158,y-6,196,12,6)
    for(const x of [146,366])rr(c,'#bdb8a9',x-3,y-3,6,6,3)
  }
  const tile=image=>{
    const t=texture(image,true,6)
    t.wrapS=t.wrapT=T.RepeatWrapping
    return t
  }
  return mat('Viaduct · fluted soffit',{map:tile(map),metal:.51,rough:.38,emissive:'#fff',
    emissiveMap:tile(emission),emissiveIntensity:1.84})
}

function ceiling(f,b){
  const level=x=>trackHeight(b.x+x,b.z)
  // The stepped lip follows the actual elevation at the track samples.
  const beam=(start,end)=>{
    const n=Math.ceil((end-start)/.81)
    const q=(t,y,z)=>{
      const x=mix(start,end,t)
      return [x,level(x)+y,z]
    }
    f.patch('ceiling',n,1,(t,v)=>q(t,-.508,(v-.5)*3.899),nickel,
      (t,v)=>[(mix(start,end,t)+1.98)/3.96,v])
    for(const side of [-1,1]){
      const profile=[[-.477,2.02],[-.523,2.02,gilt],[-.556,1.986,gilt],
        [-.561,1.885,bronze],[-.499,1.863,steel]]
      for(let i=1;i<profile.length;i++){
        const prev=profile[i-1],next=profile[i]
        f.patch('metal',n,1,(t,v)=>{
          const [y,z]=v?next:prev
          return q(t,y,z*side)
        },next[2],null,side===1)
      }
    }
  }
  beam(-36.1,36.1)
  // Undersides of the platform and all three approach ramps.
  f.patch('ceiling',1,1,(u,v)=>[38*(u-.5),PLATFORM-.815,2+v*10.5],nickel,(u,v)=>[u*9.5,v*3])
  for(const side of [-1,1]){
    f.patch('ceiling',1,1,(u,v)=>[side*(18.96+u*16.19),PLATFORM-.468-u*4.408,2+10.5*v],
      nickel,(u,v)=>[u*4,v*3],side<0)
  }
  f.patch('ceiling',1,1,(u,v)=>[(u-.5)*10.12,PLATFORM-.492-v*4.38,12.461+22.327*v],
    nickel,(u,v)=>[u*3,v*5.49])
}

function details(a,rail,finishes,wash){
  const farRoot=group(a.root,'Viaduct · low detail')
  const f=new Fabric(a.detail.root,finishes,'Platform fittings')
  const far=new Fabric(farRoot,finishes,'Distant')
  ceiling(f,a.b)
  const add=(spec)=>{
    lead(f,far,spec)
    if(spec.h<1.25)return
    const {x,z,depth,small}=spec
    a.detail.put('card',wash,'#ffedd8',x,.041,z,small?2.94:3.92,depth*2+.57,1,0,0,-Math.PI/2)
  }
  for(const p of rail)add({
    x:p.x-a.b.x,z:p.z-a.b.z,h:p.y-.451,half:.53,depth:1.69,
    gradient:Math.tan(p.slope)*cos(p.angle)
  })
  for(let i=-4;i<=4;i++)add({x:i*4,z:7,h:PLATFORM-.766,half:.67,depth:4.45,platform:true})
  for(const side of [-1,1])for(let k=1;k<=5;k++){
    const h=PLATFORM*(1-k/6)
    add({x:4*side,z:12.5+25*k/6,h:h-.395,half:.5,depth:.62,small:true})
  }
  f.flush()
  far.flush()
  return ()=>{farRoot.visible=!a.detail.root.visible}
}

export function viaduct(world,piers){
  const palette=finishes(),wash=pool()
  const supports=world.areas.map((a,i)=>details(a,piers.filter(p=>nearest(p.x,p.z)===i),palette,wash))
  return ()=>{for(const update of supports)update()}
}

// A diffuse halo and pin-sharp, rounded core. The asymmetric profile uses
// the same texture at each speed so a paused tram keeps two steady lights.
function streak(moving){
  const w=256,h=64
  const map=texture(canvas(w,h,c=>{
    const pixels=c.createImageData(w,h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=(i+.5)/w,y=(j+.5)/h-.5,n=(j*w+i)*4
      const dx=x-(moving?.675:.5)
      const radius=moving?(dx<0?.39:.106):.362
      const d=(dx/radius)**2+(y/(moving?.113:.227))**2
      const light=Math.exp(-d*1.49)*.96+.113*Math.exp(-d*.308)
      const a=light*smooth(0,moving?.29:.13,x)*smooth(0,.13,1-x)*smooth(0,.12,.5-abs(y))
      pixels.data[n]=pixels.data[n+1]=pixels.data[n+2]=255
      pixels.data[n+3]=Math.round(min(1,a)*255)
    }
    c.putImageData(pixels,0,0)
  }),true,4)
  return raw(moving?'Signal trails':'Marker lenses',moving?'#fff':'#ffe3b0',moving?4.61:2.46,
    {map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true})
}

export function markerLenses(batch){
  const marker=shapes.card.clone().rotateX(-Math.PI/2),material=streak(false)
  return (x,y,z,angle,slope)=>batch.put(marker,material,'#fff',x,y-.038,z,1,.02,.186,angle,slope)
}

export function pulses(world,count){
  const trails=new T.InstancedMesh(shapes.card,streak(true),count)
  trails.frustumCulled=false
  trails.name='Signal trails'
  trails.instanceMatrix.setUsage(T.DynamicDrawUsage)
  world.scene.add(trails)
  const m=new T.Matrix4(),p=V(),long=V(),across=V(),eye=V(),scale=V()
  for(let i=0;i<count;i++)trails.setColorAt(i,new T.Color(i%5===0?'#ff655d':i%4?'#ffc464':'#59ecff'))
  return {
    place(i,x,y,z,angle,slope,side){
      p.set(x,y,z)
      const dir=i<2?1:side
      long.set(dir*cos(angle)*cos(slope),dir*sin(slope),-dir*sin(angle)*cos(slope))
      eye.copy(world.camera.position).sub(p).normalize()
      across.crossVectors(eye,long)
      const width=across.length()
      if(width<.001)across.set(0,1,0)
      across.normalize()
      long.crossVectors(across,eye)
      const h=i<2?.68:.49
      // The platform is always on the world +Z side. Taper passing signals
      // before the waiting area, preserving the far rail and two tail lights.
      const fade=i>=2&&side*cos(angle)>0?smooth(17,25,min(abs(x),abs(x-360))):1
      scale.set(fade*max(h*.34,(i<2?2.23:1.71)*width),fade*h,1)
      m.makeBasis(long,across,eye).scale(scale).setPosition(p)
      trails.setMatrixAt(i,m)
    },
    flush(){trails.instanceMatrix.needsUpdate=true}
  }
}
