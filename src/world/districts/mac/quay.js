import * as T from 'three/webgpu'
import {vec2,vec3,uniform,uv,normalMap,texture as sample,reflectVector,positionWorld,smoothstep,float,mix} from 'three/tsl'
import {canvas,texture,TAU} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {roundedPlan,markRound,disk,orbitLight,lerp3,ellipse,pearl,silver,platinum,gold,gasket,violet,lamp} from './fabric.js'

const {sin,cos,sqrt,round}=Math
const lagoonZ=65.64,depth=21.83,width=84.2,radius=9.6

// A folded, closed heat pipe rises through each pool. Construct a shared
// orthonormal frame so the hairline inlays wind with the metal throughout.
function coilPath(sign,t){
  const p=TAU*t
  return new T.Vector3(
    sign*(31.3+9.57*sin(p)-1.86*(1-cos(p))),
    5.76-5.46*cos(p)+1.86*sin(2*p),
    lagoonZ+3.71*sin(p+.52)+1.68*sin(2*p))
}
function coil(s,sign) {
  const {f,a,near}=s,n=72
  const shape=[]
  for(let i=0;i<=n;i++){
    const t=i/n,p=TAU*t
    const axis=coilPath(sign,t+.0002).sub(coilPath(sign,t-.0002)).normalize()
    const x=new T.Vector3(0,0,1).cross(axis).normalize()
    x.applyAxisAngle(axis,sign*(1.02*sin(p)-.644*cos(2*p)))
    const y=axis.clone().cross(x)
    const center=coilPath(sign,t)
    const width=1.09+.437*cos(2*p-.4)
    shape.push((u,v)=>center.clone().addScaledVector(x,u*width).addScaledVector(y,v).toArray())
  }
  const strip=(fabric,key,p,q,col)=>{
    fabric.patch(key,n,1,(t,v,i)=>shape[i](...(v?q:p)),col)
  }
  // The inlays share vertices with the enclosure. This keeps the light
  // continuous even over the part of the ribbon with the tightest twist.
  const edges=[
    [-1,.284],[-.81,.284,'satin',pearl],[-.708,.284,'metal',gasket],
    [-.547,.284,'led',sign<0?lamp:violet],[-.409,.284,'metal',gasket],
    [.82,.284,'satin',pearl],[1,.127,'satin',platinum],[1,-.159,'metal',gold],
    [.88,-.278,'satin',pearl],[.704,-.278,'led',violet],[-.76,-.278,'satin',silver],
    [-1,-.115,'satin',pearl],[-1,.284,'satin',platinum]
  ]
  for(let k=1;k<edges.length;k++)strip(f,edges[k][2],edges[k-1],edges[k],edges[k][3])
  strip(near,'metal',[.413,.342],[.554,.342],gold)
  strip(near,'metal',[.1,-.352],[-.12,-.352],gold)
  for(let i=4;i<n;i+=7){
    a.detail.beam('chrome',platinum,shape[i](-.321,.295),shape[i](.793,.295),.047)
  }
  // The anchored section is submerged in the cooling fluid.
  const p=coilPath(sign,.932)
  const foot=ellipse(p.x,p.z,5.54,4.21)
  f.sweep('metal',32,foot,[[-.005,.147],[0,.571],[-.468,.7],[-.59,.706]],gold)
  disk(f,'pane',32,t=>foot(t,-.55,.708),[p.x,.708,p.z],gasket)
  orbitLight(f,foot,32,.012,.409,.096,lamp)
}

function capillaryWaves(){
  // Integer wave numbers keep the field continuous across tile boundaries.
  const n=256,size=n*n,rng=random(6852),pixels=new Uint8Array(size*4)
  const dxArr=new Float64Array(size),dyArr=new Float64Array(size)
  const sinTab=new Float64Array(n)
  for(let w=0;w<21;w++){
    const ang=rng()*TAU,m=3+w*1.38
    const a=round(cos(ang)*m),b=round(sin(ang)*m*1.47)
    const p=rng()*TAU,h=.112/(1+w*.041)
    const hc=h*cos(p),hs=h*sin(p)
    for(let k=0;k<n;k++)sinTab[k]=sin(TAU*k/n+p)
    for(let j=0;j<n;j++){
      const row=j*n
      let idx=(j*b)&255
      for(let i=0;i<n;i++){
        const s=sinTab[idx]
        dxArr[row+i]+=s*hc
        dyArr[row+i]+=s*hs
        idx=(idx+a)&255
      }
    }
  }
  for(let q=0;q<size;q++){
    const dx=dxArr[q],dy=dyArr[q],k=q*4,f=127/sqrt(1+dx*dx+dy*dy)
    pixels[k]=128+dx*f;pixels[k+1]=128+dy*f;pixels[k+2]=128+f;pixels[k+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function reflectionCards(){
  // Two depth planes represent the light from the galleries and the elevated
  // campus. Reflected rays sample the correct elevation on each, so parallax
  // and reflection angles follow the viewer without a second scene render.
  const rng=random(8051)
  const c=canvas(2048,1024,(ctx,w,h)=>{
    const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    ctx.save()
    ctx.translate(w/2,510);ctx.scale(9.6,-9.6)
    const g=ctx.createLinearGradient(-12,15,11,42)
    g.addColorStop(0,'#9b85ec');g.addColorStop(.6,'#ba8fa6');g.addColorStop(1,'#5bb5ca')
    box(-12,8,24,31,g);box(-11.4,38,22.8,.4,'#fff3d2')
    for(let x=-45;x<45;x+=.63){
      const a=x/45,h=13.7+9*a*a
      box(x,6,.65,h-6,x%3>1?'#c19272':'#3a4567')
      box(x,6,.65,.29,'#ffd1a7');box(x,h,.65,.37,'#eadeff')
      if(rng()>.58)box(x,8,.57,2.8,'#ffdab9')
    }
    for(const sign of [-1,1]){
      for(let k=0;k<22;k++){
        const x=sign*69+(k-11)*1.1
        const y=(sign>0?31:25)+sin(k/4)*3
        box(x,.5,1.12,y,'#46558c')
        for(let j=0;j<y;j+=3.2)box(x,j,1.1,2.02,rng()>.6?'#e4b188':'#6b83ac')
        if(k%3===0)box(x,.5,.25,y,'#e5e5fc')
      }
    }
    ctx.restore()
    ctx.save()
    ctx.translate(w/2,h-280);ctx.scale(9.6,-9.6)
    ctx.lineJoin='round'
    for(const sign of [-1,0,1]){
      ctx.beginPath()
      for(let i=0;i<=72;i++){
        const p=coilPath(sign,i/72),x=sign===0?p.z-lagoonZ:p.x
        if(i===0)ctx.moveTo(x,p.y)
        else ctx.lineTo(x,p.y)
      }
      ctx.lineWidth=1.7;ctx.strokeStyle='#c79c90';ctx.stroke()
      ctx.lineWidth=.54;ctx.strokeStyle=sign<0?'#ffdda8':'#dfc8ff';ctx.stroke()
    }
    ctx.restore()
    ctx.translate(w/2,h-3);ctx.scale(9.6,-9.6)
    for(const sign of [-1,1]){
      const x=sign>0?60:-61
      box(x-20,.16,40,6.9,'#5a443f')
      for(let i=-20;i<20;i+=.53){
        const h=sign>0?8.7+sin(i*.148):7.4+1.49*cos(i*.218)
        box(x+i,.3,.54,h-.3,rng()>.64?'#946345':'#b58565')
        box(x+i,h,.54,.49,'#fff0d4')
        box(x+i,h-.47,.54,.17,'#ffb164')
      }
      box(x-5,.5,10,5.67,sign>0?'#443e8e':'#933346')
      box(x-4.2,3.51,8.4,.87,'#f7cead')
      box(x-20,.36,40,.23,'#ffb980')
      for(let i=1;i<=5;i++){
        const x=i*17*sign,y=i%2?5.3:1.16
        box(x-.116,0,.232,y,'#212231')
        box(x-.337,y,.674,.391,'#ffd4a3')
        box(x-.131,y-.45,.262,.51,'#ffb657')
      }
    }
  })
  return texture(c,true,4)
}

function water(s) {
  const {x,z}=s.a.b
  const phase=uniform(0),ripples=capillaryWaves(),reflections=reflectionCards()
  const drift=vec2(phase.mul(.019),phase.mul(.008))
  const chop=sample(ripples,uv().add(drift))
  const wake=sample(ripples,uv().mul(1.69).sub(drift.yx))
  const m=new T.MeshStandardNodeMaterial({name:'Liquid cooling',roughness:.109,metalness:.64,color:'#1a4857'})
  m.normalNode=normalMap(mix(chop.xyz,wake.xyz,.44),vec2(.093,.112))
  const p=positionWorld.sub(vec3(x,0,z)),r=reflectVector
  const card=(d,offset,limit)=>{
    const ray=p.z.sub(d).div(r.z.negate().max(.001))
    const hit=p.add(r.mul(ray))
    const coord=vec2(hit.x.mul(9.6/2048).add(.5),hit.y.clamp(0,limit).mul(9.6/1024).add(offset))
    return sample(reflections,coord)
  }
  const near=card(34.54,.003,21),far=card(-31,.502,51)
  const dz=float(lagoonZ).sub(p.z),v=r.z.abs().max(.01)
  const hit=p.add(r.mul(dz.abs().div(v)))
  const reflected=sample(reflections,vec2(hit.x.mul(9.6/2048).add(.5),hit.y.clamp(0,18).mul(9.6/1024).add(280/1024)))
  const through=smoothstep(.05,.57,dz.mul(r.z)).mul(smoothstep(9,17,hit.x.abs()))
  // Use the end elevation when the viewer looks lengthwise along the pool.
  const dx=float(29.4).sub(p.x.abs()).mul(p.x.sign())
  const end=p.add(r.mul(dx.abs().div(r.x.abs().max(.01))))
  const side=sample(reflections,vec2(end.z.sub(lagoonZ).clamp(-11,11).mul(9.6/2048).add(.5),end.y.clamp(0,18).mul(9.6/1024).add(280/1024)))
  const sideWeight=smoothstep(.04,.52,dx.mul(r.x))
  const local=mix(reflected.rgb.mul(through),side.rgb.mul(sideWeight),smoothstep(.57,.83,r.x.abs()))
    .mul(smoothstep(0,.19,r.y))
  const visible=smoothstep(float(.024),float(.21),r.z.negate()).mul(smoothstep(float(-.034),float(.02),r.y))
  const subsurface=chop.r.add(wake.g).mul(.5).pow(2).mul(vec3(.021,.081,.103))
  m.emissiveNode=near.rgb.add(far.rgb.mul(near.a.oneMinus())).mul(visible).mul(.39).add(subsurface).add(local.mul(.58))
  s.tick.push(time=>{phase.value=time})
  s.f.finishes.water=m
}
function lagoon(s,sign) {
  const {f,a}=s
  const x=sign*52.4,z=lagoonZ
  const rim=roundedPlan(x,z,width,depth,radius)
  markRound(s,x,z,width,depth,radius)
  // Shallow cooling basins double as the public quay. A continuous low lip
  // and warm upper handrail read against the cool, nearly black water.
  f.sweep('satin',64,rim,[[.07,.036],[.13,.26],[-.034,.425],[-.31,.443],[-.46,.405],[-.46,.22]],silver)
  orbitLight(f,rim,64,.136,.122,.063,violet)
  f.patch('water',64,1,(t,v)=>lerp3(rim(t,-.392,.327),[x,.327,z],v*.99999),pearl,
    (u,v,i,j,p)=>[p[0]/13.5,-p[2]/11.3])
  f.patch('wood',64,1,(t,v)=>rim(t,.117+3.65*v,.081),platinum,(t,v,i,j,p)=>[p[0]*.46,p[2]*.43],true)
  f.patch('metal',64,1,(t,v)=>rim(t,3.7+.181*v,.096),gold,null,true)
  f.patch('metal',64,1,(t,v)=>rim(t,.46+.082*v,.109),gasket,null,true)
  const y=.531
  for(const dir of [-1,1]){
    for(let j=0;j<4;j++){
      const u=x+(j-1.5)*15.5,b=z+dir*depth/2
      // Slatted sitting edges, spaced for a clear flood of reflected light.
      a.main.box('chrome',platinum,u,y-.08,b,8.72,.165,.92)
      a.detail.box('light','#ffcb95',u,.372,b,8.57,.055,.926)
      for(let k=0;k<5;k++)a.detail.box('structure','#b77f57',u,y+.039,b+.172*(k-2),8.66,.088,.143)
      s.kit.solid(a,u,b,8.74,.94,undefined,{margin:.31,strength:.44})
    }
  }
}
export function quay(s){
  water(s)
  for(const sign of [-1,1]){
    lagoon(s,sign)
    coil(s,sign)
  }
}
