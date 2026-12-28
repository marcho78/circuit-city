import * as T from 'three/webgpu'
import {smooth,STOP} from './layout.js'

// Dimensions from art/claude/tram.py in the GLB's local coordinates. Each
// carriage section has one pair of plug doors and one step on each side.
const centers=[-4.9,0,4.9],half=.68,sides=[1,-1],lift=.116
// The first three bones carry the sections. The next six per section are
// left panel, step, right panel on +Z, then the same sequence on −Z.
const boneId=(section,side,part)=>3+section*6+(side<0?3:0)+part+1

export function doorRig(sections){
  const bones=[]
  for(const [i,section] of sections.entries())for(const side of sides){
    for(const part of [-1,0,1]){
      const joint=new T.Bone()
      joint.name=section.name+(side>0?' +Z ':' −Z ')+['Left leaf','Step','Right leaf'][part+1]
      joint.matrixAutoUpdate=false
      section.add(joint)
      bones.push(joint)
    }
  }
  function align({at,angle,local:t}){
    // All platforms face world +Z. The train reverses heading on the far side.
    const active=at>=0?Math.sign(Math.cos(angle)):0
    const plug=.132*smooth(.10,.28,t)*(1-smooth(STOP-.42,STOP-.20,t))
    const slide=.707*smooth(.28,1.18,t)*(1-smooth(STOP-1.32,STOP-.42,t))
    // The suspended saloon dips at the foot of each ramp. Keep the tread
    // raised against the floor in motion, then lower it before extending.
    const drop=lift*smooth(.10,.25,t)*(1-smooth(STOP-.35,STOP-.20,t))
    const step=.57*smooth(.25,.60,t)*(1-smooth(STOP-.70,STOP-.35,t))
    let i=0
    for(let j=0;j<3;j++)for(const side of sides){
      for(let part=-1;part<=1;part++){
        const joint=bones[i++]
        if(side===active)joint.matrix.makeTranslation(part*slide,part?0:-drop,side*(part?plug:step))
        else joint.matrix.identity()
        joint.matrixWorldNeedsUpdate=true
      }
    }
  }
  return {bones,align}
}

// Clip a convex polygon in position/normal space. Vertices exactly on a
// plane stay in both halves and get distinct rigid bindings at the seam.
function clip(polygon,axis,plane,sign){
  const out=[]
  let a=polygon[polygon.length-1]
  if(!a)return out
  for(const b of polygon){
    const lo=sign*(a[axis]-plane),hi=sign*(b[axis]-plane)
    if(lo*hi<0){
      const t=lo/(lo-hi)
      out.push(a.map((v,i)=>v+t*(b[i]-v)))
    }
    if(hi>=0)out.push(b)
    a=b
  }
  return out
}

// Keep hardware in the same GLB material batches. The six doorways each
// need a short reveal, inner panel, rubber seal and a two-level threshold.
// z is measured outwards on either side. dz slopes a cap with the glazing.
function hardware(material,i,s,box){
  const step=boneId(i,s,0)
  switch(material){
    case 'CC_Paint_Graphite':
      box(-1,-.68,.68,.303,.364,1.398,1.575)
      box(-1,-.685,.685,2.535,2.60,1.502,1.55)
      break
    case 'CC_Titanium':
      box(-1,-.678,.678,.345,.367,1.31,1.671)
      box(step,-.668,.668,.129,.176,.89,1.415)
      break
    case 'CC_Interior_Panel':
      // Matte tread insert reduces glare directly under a passenger's shoes.
      box(step,-.65,.65,.175,.179,.92,1.355)
      break
    case 'CC_Print_Amber':
      box(-1,-.646,.646,.366,.37,1.607,1.644)
      box(step,-.638,.638,.175,.182,1.355,1.396)
      break
    case 'CC_Rubber':
      box(-1,-.687,.687,.219,.305,1.431,1.497)
      for(const z of [1.41,1.459,1.508,1.557])box(-1,-.567,.567,.366,.371,z,z+.015)
      for(const z of [1.106,1.161,1.216,1.271,1.326])box(step,-.643,.643,.177,.182,z,z+.014)
      break
    case 'CC_AMBER':
      box(step,-.597,.597,.175,.181,1.4,1.411)
      break
  }
  for(const e of [-1,1]){
    const leaf=boneId(i,s,e)
    switch(material){
      case 'CC_Interior_Panel':
        box(leaf,e*.012,e*.661,.393,1.193,1.541,1.57)
        break
      case 'CC_Titanium':
        box(leaf,e*.005,e*.014,.411,1.158,1.616,1.62)
        break
      case 'CC_Paint_Graphite':
        box(-1,e*.673,e*.693,.141,.307,1.315,1.423)
        box(step,e*.62,e*.673,.143,.17,.762,.918)
        // Static door jamb closes the end of the armrest and inner skin.
        box(-1,e*.6625,e*.705,.366,1.209,1.428,1.583)
        box(-1,e*.6625,e*.712,1.204,2.543,1.534,1.606,-.034)
        box(leaf,e*.003,e*.662,.375,.409,1.542,1.605)
        box(leaf,e*.003,e*.662,1.165,1.208,1.537,1.601)
        box(leaf,e*.003,e*.662,2.504,2.532,1.534,1.578)
        box(leaf,e*.641,e*.66,1.202,2.525,1.579,1.612,-.034)
        break
      case 'CC_Rubber':
        // The leading faces separate as the doors slide. No stretched seam.
        box(leaf,0,e*.016,.38,1.204,1.538,1.619)
        box(leaf,0,e*.016,1.204,2.531,1.577,1.612,-.034)
        box(leaf,e*.646,e*.662,.393,1.196,1.54,1.603)
        break
      case 'CC_AMBER':
        box(leaf,-e*.001,e*.004,.468,1.119,1.565,1.582)
        break
    }
  }
}

const trim=['CC_Paint_Graphite','CC_Glass_Black','CC_ACCENT','CC_AMBER','CC_Rubber','CC_Print_White']
const lining=['CC_Interior_Panel','CC_Interior_Floor','CC_Titanium','CC_Print_Amber']
const faces=[
  [[0,4,6,2],[-1,0,0]],[[1,3,7,5],[1,0,0]],
  [[0,1,5,4],[0,-1,0]],[[2,6,7,3],[0,1,0]],
  [[0,2,3,1],[0,0,-1]],[[4,5,7,6],[0,0,1]]
]

// Run once per shared geometry before binding the fleet. The exterior was
// lofted with cuts at each jamb, but the glass, belt, seals, inner shell and
// armrests all span the doorway. Preserve their original positions and
// shading outside the aperture. No new Mesh or material is introduced.
export function splitDoors(mesh){
  const g=mesh.geometry
  const material=mesh.material.name.replace(/^(CC_ACCENT|CC_AMBER)_.*/,'$1')
  const body=mesh.parent.name==='Tram_Body'&&['CC_Paint_Graphite','CC_Paint_Amber','CC_ACCENT'].includes(material)
  const glass=mesh.name==='Tram_Glass_North'||mesh.name==='Tram_Glass_South'
  const inside=mesh.parent.name==='Tram_Interior'&&lining.includes(material)
  const hardwareTrim=mesh.parent.name==='Tram_Trim'&&trim.includes(material)
  const numbers=mesh.parent.name==='Tram_Decals'&&material==='CC_Print_White'
  if(!body&&!glass&&!inside&&!hardwareTrim&&!numbers)return

  const {position:p,normal:n}=g.attributes
  const vertices=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)])
  const positions=[],normals=[],indices=[],bindings=[]
  const owners=new Map()
  function vertex(v,bone){
    let memo=owners.get(bone)
    if(!memo)owners.set(bone,memo=new Map())
    if(memo.has(v))return memo.get(v)
    const i=bindings.length
    memo.set(v,i)
    positions.push(v[0],v[1],v[2])
    const l=Math.hypot(v[3],v[4],v[5])||1
    normals.push(v[3]/l,v[4]/l,v[5]/l)
    bindings.push(bone)
    return i
  }
  function emit(poly,bone=-1){
    if(poly.length<3)return
    const a=vertex(poly[0],bone)
    let b=vertex(poly[1],bone)
    for(let i=2;i<poly.length;i++){
      const c=vertex(poly[i],bone)
      indices.push(a,b,c)
      b=c
    }
  }
  const index=g.index.array
  for(let j=0;j<index.length;j+=3){
    const a=vertices[index[j]],b=vertices[index[j+1]],c=vertices[index[j+2]]
    const tri=[a,b,c]
    const x0=Math.min(a[0],b[0],c[0]),x1=Math.max(a[0],b[0],c[0])
    const section=x0+x1>5?2:x0+x1< -5?0:1
    const d=centers[section],s=a[2]>0?1:-1
    const h0=Math.min(a[1],b[1],c[1]),h1=Math.max(a[1],b[1],c[1])
    const width=Math.max(d-x0,x1-d)
    if(Math.min(s*a[2],s*b[2],s*c[2])<1.3||x1<=d-half+.00001||x0>=d+half-.00001){
      emit(tri);continue
    }
    if(inside){
      if(material==='CC_Print_Amber'||h1>1.21){emit(tri);continue}
      for(const e of [-1,1])emit(clip(tri,0,d+e*half,e))
      continue
    }
    let moving=tri
    if(glass){
      // The glazing continues above the head of the door.
      if(h0>=2.533){emit(tri);continue}
      if(h1>2.533){
        emit(clip(tri,1,2.533,1))
        moving=clip(tri,1,2.533,-1)
      }
    }else if(body){
      if(width>half+.00001||h1>1.181||h0<.329){emit(tri);continue}
      if(h1<.401)continue // replaced by the fixed threshold
    }else{
      if(material==='CC_Rubber'&&width<.0151)continue // replaced by paired seals
      if(width>.671||h0<.395||h1>1.22||material==='CC_AMBER'||(material==='CC_Rubber'&&width>.03)){
        emit(tri);continue
      }
    }
    // The original loft extends beneath the jamb seals. Inset the outside
    // edge of each moving panel so it clears the seal as it plugs out.
    moving=moving.map(v=>{
      const dx=v[0]-d,inset=(Math.abs(dx)-.62)*.3
      return inset>0?[v[0]-Math.sign(dx)*inset,...v.slice(1)]:v
    })
    for(const e of [-1,1])emit(clip(moving,0,d,e),boneId(section,s,e))
  }

  if(hardwareTrim||inside)for(const [i,d] of centers.entries())for(const s of sides){
    hardware(material,i,s,(bone,x0,x1,y0,y1,z0,z1,dz=0)=>{
      const corners=Array.from({length:8},(_,k)=>{
        const x=k&1?Math.max(x0,x1):Math.min(x0,x1),y=k&2?y1:y0
        const z=k&4?Math.max(s*z0,s*z1):Math.min(s*z0,s*z1)
        return [x+d,y+(bone===boneId(i,s,0)?lift:0),z+s*dz*(y-y0)]
      })
      for(const [order,[u,v,w]] of faces)emit(order.map(k=>[...corners[k],u,v-s*dz*w,w]),bone)
    })
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setIndex(indices)
  g.computeBoundingBox()
  return bindings
}
