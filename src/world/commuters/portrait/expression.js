import * as T from 'three/webgpu'
import {attribute,vec2,vec3,mix,float,smoothstep} from 'three/tsl'
import {gaussian} from './sculpt.js'
import {smooth} from '../../layout.js'

// A blend shape measured in millimetres. It moves the lips, skin and
// nasolabial fold together. The cheek lifts under the lower lid and the
// dimple moves out slightly, leaving the nostrils and jaw anchored.
export function faceMotion(geometry,cornea){
  const {position,dye,swatch}=geometry.attributes
  const smile=new T.Float32BufferAttribute(new Float32Array(position.count*3),3)
  const iris=new T.Float32BufferAttribute(new Float32Array(position.count*3),3)
  for(let i=0;i<position.count;i++){
    const point=cornea.get(i)
    if(point){
      iris.setXYZ(i,point[0],point[1],1+point[2])
      continue
    }
    if(!swatch.getX(i)||position.getZ(i)<.036)continue
    const x=position.getX(i)*1000,y=position.getY(i)*1000
    const d=Math.abs(x),side=Math.sign(x)
    const corner=gaussian(d-23,y-87,14,16)
    const smileLine=gaussian(d-28,y-95,6,14)
    const cheek=gaussian(d-38,y-122,20,16)
    const chin=gaussian(d,y-63,28,15)
    const lift=side<0?1:.88
    smile.setXYZ(i,side*(.00309*corner+.00076*cheek),
      (.00413*corner+.00235*cheek)*lift-.00043*chin,
      .0015*cheek-.00126*smileLine-.00094*corner)
    // Shallow bounce from under the jaw, occlusion at the hairline and
    // around the edge of the mouth, where flat albedo can look waxy.
    const occlusion=1-.134*smileLine-.13*gaussian(d-20,y-80,13,9)-.12*(1-smooth(50,85,y))
    dye.setXYZ(i,dye.getX(i)*occlusion,dye.getY(i)*occlusion,dye.getZ(i)*occlusion)
  }
  geometry.setAttribute('smile',smile)
  geometry.setAttribute('cornea',iris)
}

// Track the iris in the eye's own curved aperture. Subpixel falloff on the
// pupil, limbus and two reflections keeps them stable in a moving close-up.
export function eyes(ink,expression){
  const eye=attribute('cornea','vec3')
  const p=eye.xy.sub(expression.yz)
  const r=p.length()
  const inside=(radius,softness)=>smoothstep(radius-softness,radius+softness,r).oneMinus()
  const speck=(x,y,size)=>smoothstep(size*.26,size,p.sub(vec2(x,y)).length()).oneMinus()
  const white=vec3(.58,.534,.499)
  const shade=float(1).sub(smoothstep(1.29,2,eye.z).mul(.53))
  const iris=ink.mul(smoothstep(2.1,4.48,r).mul(1.3).add(.92))
  const pupil=mix(iris,vec3(.005,.006,.008),inside(2.46,.32))
  const ring=mix(vec3(.013,.012,.016),pupil,inside(5.11,.28))
  const glints=speck(-1.67,1.65,1.49).mul(1.6).add(speck(2.94,-.66,.91).mul(.71))
  const surface=mix(white,ring,inside(5.87,.37)).mul(shade).add(vec3(.83,.92,1).mul(glints))
  return mix(ink,surface,eye.z.min(1))
}
