import * as T from 'three/webgpu'
import {PI,TAU,canvas,texture,mesh,shapes} from '../../render/parts.js'
import {random,smooth} from '../layout.js'
import {surfaces} from './surfaces.js'

// A local HDR probe for the cab's paint. Tall windows, a clear section of
// sky and continuous bands of the overpass give the curved panels something
// to reflect even on the shadowed side of a street. One prefiltered texture
// is shared by paint, wheels and glass. No point lights enter the scene.
function arcade(){
  const w=512,h=256,data=new Float32Array(w*h*4)
  const rng=random(135)
  const windows=Array.from({length:90},()=>[rng(),rng(),rng()])
  for(let y=0;y<h;y++){
    const pitch=(y/h-.5)*PI
    const floor=smooth(-.31,-.07,pitch)
    const roof=smooth(.03,.65,pitch)
    for(let x=0;x<w;x++){
      const a=(x/w-.5)*TAU
      const c=Math.cos(a),s=Math.sin(a)
      const i=(y*w+x)*4
      const [u,v,k]=windows[Math.min(89,Math.floor(x/w*90))]
      const e=.75+.19*Math.sin(a*4)+.05*Math.sin(a*6)
      const night=smooth(.17,.56,pitch)
      let r=.16+floor*.17+roof*.058,g=.168+floor*.15+roof*.237,b=.205+floor*.178+roof*.65
      if(pitch<e&&pitch>-.05){
        const pane=x/w*90%1>.16&&(pitch*10)%1>.094
        const t=pane?.052+.24*v:.014
        r=t*.69;g=t*.81;b=t
        if(pane&&u>.615&&pitch<k*.77+.09){
          r+=u*1.93;g+=u*1.46;b+=u*1.03
        }
      }
      const lamp=(pmin,pmax,falloff)=>{
        if(pitch<pmin||pitch>pmax)return 0
        return Math.min(1,(pitch-pmin)/falloff,(pmax-pitch)/falloff)
      }
      const wrap=Math.max(0,1-c*c)
      const panel=lamp(.27+.06*c,.51+.08*c,.026)*Math.max(.09,wrap)
      const long=lamp(e-.13,e-.083,.01)
      const ground=lamp(-.22,-.166,.008)
      const rim=lamp(.062,.085,.006)
      const blue=lamp(.612,.998,.025)*Math.max(0,1-9*(c-.63)**2)
      const strip=lamp(1.04,1.183,.011)*Math.min(1,Math.abs(s)*2)
      const key=lamp(.84,1.39,.04)*Math.max(0,1-23*(c+.64)**2)
      const shop=lamp(.112,.30,.03)*Math.max(0,1-30*(c+.25)**2)
      const warm=panel*3.29+long*6.62+ground*.817+rim*1.96+strip*2.7+key*2.25
      const cool=blue*4.45+night*.17+lamp(.08,.166,.01)*1.23
      data[i]=r+warm+cool*.55+shop*1.85
      data[i+1]=g+warm*.857+cool*.79+shop*4.81
      data[i+2]=b+warm*.706+cool+shop*5.78
      data[i+3]=1
    }
  }
  const probe=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  probe.name='Gold Loop • colonnade reflections'
  probe.mapping=T.EquirectangularReflectionMapping
  probe.magFilter=probe.minFilter=T.LinearFilter
  probe.needsUpdate=true
  return probe
}

function pool(root,disposables,back=false){
  const data=texture(canvas(384,256,(g,w,h)=>{
    const pixels=g.createImageData(w,h)
    for(let i=0;i<w*h;i++){
      const t=(i%w)/w,u=Math.floor(i/w)/h
      const d=Math.min(Math.abs(u-.384),Math.abs(u-.616))
      const edges=smooth(0,.074,t)*(1-smooth(.15,1,t))
      const strength=Math.exp(-((d/(.067+t*.186))**2))*edges
      pixels.data.set([255,255,255,Math.round(255*strength)],i*4)
    }
    g.putImageData(pixels,0,0)
  }),false)
  const material=new T.MeshBasicMaterial({name:back?'Brake reflection':'Dipped beams',
    color:back?'#ff2f1a':'#c4edff',map:data,depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  const o=mesh(root,shapes.card,material,back?-3.32:5.22,.029,0,false)
  o.rotation.set(-PI/2,0,back?PI:0)
  o.scale.set(back?3.1:7.36,back?3.9:5.99,1);o.renderOrder=2
  disposables.push(data,material)
  return material
}
export function cabFinish(root,glb,disposables){
  const probe=arcade()
  disposables.push(probe)
  const finish=surfaces(disposables)
  const tuned=new Map(),cabin=[],glass=[]
  const beams=pool(root,disposables),brake=pool(root,disposables,true)
  function coat(m){
    const name=m.name.replace(/^CC_CAB_/,'')
    if(tuned.has(m))return tuned.get(m)
    let p=m
    if(name==='Paint'||/Wheel_Gold|Aero|Gold_Cap|Disc/i.test(name)){
      const disc=name!=='Paint'
      p=new T.MeshPhysicalMaterial({
        name:m.name,color:disc?'#f7c07c':'#ffb957',emissive:disc?'#ffca87':'#ffba56',
        emissiveIntensity:disc?.062:.021,metalness:disc?.65:.75,roughness:disc?.262:.203,
        clearcoat:disc?.12:.391,clearcoatRoughness:.109,envMap:probe,envMapIntensity:disc?.513:.541,side:m.side,
      })
      disposables.push(p)
    }else if(name.startsWith('Glass')){
      const clear=name.includes('Clear')
      p.roughness=.099;p.metalness=.46
      p.color.set(clear?'#638397':'#122030')
      p.envMap=probe;p.envMapIntensity=clear?.23:.39
      p.transparent=true;p.depthWrite=false;p.opacity=clear?.278:.684
      p.side=T.DoubleSide;p.forceSinglePass=true
      glass.push({p,clear})
    }else if(name==='Carpet'){
      p.color.set('#524137');p.roughness=.89
      p.emissive.set('#ffbc7b')
      cabin.push([p,.31,.25])
    }else if(name==='Headliner'){
      p.color.set('#393737');p.roughness=.92
      p.emissive.set('#ffffff')
      cabin.push([p,.54,.63])
    }else if(/Wheel|Metal|Graphite|Tire|Rim|Black|Trim/.test(name)){
      p.envMap=probe
      p.envMapIntensity=/Tire|Graphite|Black/.test(name)?.55:1.05
      if(name==='Tire'){p.color.set('#242327');p.roughness=.687}
      if(name==='Trim'){p.color.set('#252324');p.roughness=.511;p.envMapIntensity=.39}
    }else if(name==='Pearl'){
      p.emissiveIntensity=2.04
    }else if(/Seat|Ivory|Dash|Fabric|Hide|Leather|Padding|Liner|Lining|Cushion/i.test(name)){
      if(name==='Seat'){p.color.set('#ece5d7');p.roughness=.478}
      p.emissive.copy(p.color).multiply(new T.Color('#ffe1bd'))
      cabin.push([p,.086,.115])
    }
    tuned.set(m,p)
    return p
  }
  glb.traverse(o=>{
    if(!o.isMesh)return
    o.material=Array.isArray(o.material)?o.material.map(coat):coat(o.material)
    if(!Array.isArray(o.material))finish(o,o.material)
    if(o.material?.transparent){
      o.renderOrder=o.material.name.includes('Clear')?3:4
    }
  })
  return ({door,braking,speed},inside)=>{
    for(const {p,clear} of glass)p.opacity=inside?(clear?.046:.13):(clear?.278:.684)
    for(const [p,base,lift] of cabin)p.emissiveIntensity=base+door*lift
    beams.opacity=.152+.149*smooth(0,9,speed)
    brake.opacity=braking?.32:.086
  }
}
