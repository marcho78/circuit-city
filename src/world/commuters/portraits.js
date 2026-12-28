import * as T from 'three/webgpu'
import {interleaveAttributes} from 'three/addons/utils/BufferGeometryUtils.js'
import {attribute,float,mix,positionLocal,vec3,normalView,positionViewDirection} from 'three/tsl'
import {Sculpt} from './portrait/sculpt.js'
import {face,headProfile} from './portrait/face.js'
import {coiffure} from './portrait/hair.js'
import {eyes,faceMotion} from './portrait/expression.js'
import {faceUV,complexionNode} from './portrait/complexion.js'
import {smooth,mod} from '../layout.js'

// Four short and four longer silhouettes share the pedestrian palette.
const profiles=[
  ['sweep',1.018,.133,1.12,149,31.2,1.01,1.13,3.1,2,'#576366',1],
  ['crop',1.06,.15,.88,146,32,.994,1.23,1.4,4.1,'#553222',-1],
  ['coil',1.008,-.015,.91,148,32.2,1.045,1,1.5,3,'#624634',1],
  ['sweep',.984,.115,1.19,148,30.5,.94,1.14,2.8,1.41,'#5b3824',-1],
  ['bob',.97,-.046,.84,146,31.4,1.075,.788,3.4,3.1,'#524239',1],
  ['knot',.989,-.11,.994,147,30.6,1.04,.79,4.1,3.65,'#377074',-1],
  ['tail',.996,-.063,.8,148,31.41,1.08,.92,3.1,4.2,'#5e3d2c',-1],
  ['coil',1.024,-.052,.88,146,32.8,1.045,.87,4.3,2.91,'#54332b',-1]
]
function sculpture(id,closeup){
  const [cut,width,jaw,nose,eyeY,eyeX,eyeSize,brows,arch,smile,iris,part]=profiles[id]
  const o={id,cut,width,jaw,nose,eyeY,eyeX,eyeSize,brows,arch,smile,iris,part,closeup,
    beard:id===3,glasses:id===0||id===5,round:id===5,stud:id>=4}
  const mask=new Sculpt(),head=headProfile(o)
  if(closeup)mask.cornea=new Map()
  face(mask,head,o);coiffure(mask,head,o)
  const geometry=mask.geometry()
  if(closeup){
    faceMotion(geometry,mask.cornea)
    faceUV(geometry,mask.skinRange,id)
    // Share one vertex buffer across the read-only facial data. Keep the
    // per-passenger inputs separate and below WebGPU's eight-buffer limit.
    const names=Object.keys(geometry.attributes)
    const channels=interleaveAttributes(names.map(k=>geometry.attributes[k]))
    names.forEach((k,i)=>geometry.setAttribute(k,channels[i]))
  }
  return geometry
}
function portraitMaterial(cabin,closeup){
  const dye=attribute('dye','vec3'),swatch=attribute('swatch','vec3')
  const skin=attribute('skinInk','vec3'),hair=attribute('hairInk','vec3')
  const blink=attribute('closing','float')
  const pigment=dye.mul(mix(mix(vec3(1),skin,swatch.x),hair,swatch.y))
  const m=new T.MeshStandardNodeMaterial({name:'Portraits • matte skin & hair',roughness:.73,metalness:.005})
  m.colorNode=pigment
  m.positionNode=positionLocal.sub(vec3(0,blink.mul(swatch.z),0))
  const front=normalView.dot(positionViewDirection).max(0)
  m.emissiveNode=pigment.mul(vec3(.93,.82,.79)).mul(front.mul(.18).add(cabin?.48:.176).add(swatch.y.mul(.19)))
  m.roughnessNode=float(.69).sub(swatch.y.mul(.135))
  if(closeup){
    const expression=attribute('expression','vec3')
    m.positionNode=m.positionNode.add(attribute('smile','vec3').mul(expression.x))
    const surface=eyes(pigment,expression).mul(complexionNode())
    const y=surface.dot(vec3(.2126,.7152,.0722))
    const dye=mix(surface,vec3(y),swatch.x.mul(.126))
    // The screen supplies a faint cool bounce. Light from the windows
    // catches the cheek and hairline and falls off across the centre.
    const rim=front.min(1).oneMinus().pow(2).mul(normalView.x.abs())
    const sky=vec3(.32,.52,.78).mul(rim).mul(swatch.x.mul(.18).add(swatch.y.mul(.224)))
    const wrap=normalView.dot(vec3(-.527,.749,.4)).add(1).mul(.5).clamp(0,1)
    const lit=vec3(.979,.941,.92).mul(wrap.mul(.329).add(.246).add(swatch.y.mul(.074)))
    m.colorNode=dye
    m.emissiveNode=dye.mul(lit).add(sky)
    m.roughnessNode=float(.761).sub(swatch.y.mul(.253))
  }
  return m
}
const n=100
// Share only the immutable face, hair and index buffers. Blink, color and
// placement belong to the individual crowd (street, reception, tram or cab).
const models=[]
function sharedProfile(i,closeup){
  const source=models[i+(closeup?profiles.length:0)]??=sculpture(i,closeup)
  const g=new T.BufferGeometry()
  for(const [name,attribute] of Object.entries(source.attributes))g.setAttribute(name,attribute)
  g.setIndex(source.index)
  return g
}
export function createPortraits(root,world){
  const closeup=!!world.closeup
  const m=portraitMaterial(world.cabin,closeup)
  const layers=[],byProfile=[]
  function createLayer(i){
    const g=sharedProfile(i,closeup)
    const buffers=[['skinInk',3],['hairInk',3],['closing',1]]
    if(closeup)buffers.push(['expression',3])
    for(const [name,size] of buffers){
      const buf=new T.InstancedBufferAttribute(new Float32Array(n*size),size)
      buf.setUsage(T.DynamicDrawUsage);g.setAttribute(name,buf)
    }
    const o=new T.InstancedMesh(g,m,n)
    o.frustumCulled=false;o.castShadow=world.quality!=='low';o.receiveShadow=true
    o.name='Portrait • '+profiles[i][0]+' '+i
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.visible=false;root.add(o)
    o.count=0
    layers.push(o)
    byProfile[i]=o
    return o
  }
  // A close-up may use only one portrait. Keep the other seven out of
  // the cab's boarding frame and share the crowd geometries as usual.
  if(!closeup)profiles.forEach((_,i)=>createLayer(i))
  const local=new T.Matrix4(),rotation=new T.Euler(0,0,0,'YXZ'),ink=new T.Color()
  let time=0
  return {
    begin(t=0){time=t;for(const o of layers)o.count=0},
    put(i,style,pose,baseMat,specific){
      const id=specific??((style.longHair?4:0)+((i+Math.floor(i/4))%4))
      const o=byProfile[id]??createLayer(id),j=o.count++,g=o.geometry
      const {neck,head}=pose
      rotation.set(head.rx,head.yaw,head.rz||0,'YXZ')
      local.makeRotationFromEuler(rotation);local.setPosition(neck.x,neck.y,neck.z)
      local.premultiply(baseMat);o.setMatrixAt(j,local)
      ink.set(style.skinColor)
      g.attributes.skinInk.setXYZ(j,ink.r,ink.g,ink.b)
      ink.set(style.hairColor)
      g.attributes.hairInk.setXYZ(j,ink.r+.009,ink.g+.006,ink.b+.004)
      const phase=mod(time+i*.789+style.phaseOffset*2,3.47+(i%7)*.383)
      const lid=smooth(0,.069,phase)*(1-smooth(.074,.18,phase))
      g.attributes.closing.setX(j,Math.max(lid,head.blink??0))
      if(closeup)g.attributes.expression.setXYZ(j,head.smile??0,head.eyeX??0,head.eyeY??0)
      return true
    },
    end(){
      let drawCalls=0,activeTriangles=0
      for(const o of layers){
        o.visible=o.count>0
        if(!o.visible)continue
        drawCalls++;activeTriangles+=o.geometry.index.count/3*o.count
        o.instanceMatrix.needsUpdate=true
        const a=o.geometry.attributes
        a.skinInk.needsUpdate=a.hairInk.needsUpdate=a.closing.needsUpdate=true
        if(closeup)a.expression.needsUpdate=true
      }
      return {drawCalls,activeTriangles}
    },
    dispose(){for(const o of layers){root.remove(o);o.dispose();o.geometry.dispose()}m.dispose()}
  }
}
