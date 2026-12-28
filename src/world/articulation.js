import * as T from 'three/webgpu'
import {doorRig,splitDoors} from './tram-doors.js'
import {pathAt,smooth} from './layout.js'

// Wheelset centres measured from the exported rolling stock. Stationing is
// horizontal arc length, so the offsets contract slightly on the inclined rail.
export const pivots=[-7.15,0,7.15]
const axleHalf=.9,hinge=2.85
export function carriageFrame(s,offset){
  const mid=pathAt(s+offset*.5)
  const t=s+offset*Math.cos(mid.slope)
  const p=pathAt(t)
  const delta=axleHalf*Math.cos(p.slope)
  const a=pathAt(t-delta),b=pathAt(t+delta)
  return halfway(a,b)
}
function halfway(a,b){
  const dx=b.x-a.x,dz=b.z-a.z
  return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,z:(a.z+b.z)*.5,
    angle:Math.atan2(-dz,dx),slope:Math.atan2(b.y-a.y,Math.hypot(dx,dz))}
}
function joint(q,d){
  const h=d*Math.cos(q.slope)
  return {x:q.x+h*Math.cos(q.angle),y:q.y+d*Math.sin(q.slope),z:q.z-h*Math.sin(q.angle)}
}
// The centre cabin is suspended between bellows. Aim along the chord joining
// them, so that the floor meets both sections even at the top of an incline.
export function carriageFrames(s){
  const tail=carriageFrame(s,pivots[0]),cab=carriageFrame(s,pivots[2])
  const middle=halfway(joint(tail,-hinge-pivots[0]),joint(cab,hinge-pivots[2]))
  return [tail,middle,cab]
}

function bindSections(mesh){
  const {geometry}=mesh
  if(geometry.hasAttribute('skinWeight'))return
  const doors=splitDoors(mesh)
  const p=geometry.attributes.position
  const bones=new T.Uint16BufferAttribute(new Uint16Array(p.count*4),4)
  const weights=new T.Float32BufferAttribute(new Float32Array(p.count*4),4)
  for(let i=0;i<p.count;i++){
    if(doors?.[i]>=0){
      bones.setX(i,doors[i]);weights.setX(i,1);continue
    }
    const x=p.getX(i)
    const end=smooth(2.58,3.12,Math.abs(x))
    bones.setXYZW(i,1,x<0?0:2,0,0)
    weights.setXYZW(i,1-end,end,0,0)
  }
  geometry.setAttribute('skinIndex',bones)
  geometry.setAttribute('skinWeight',weights)
}
export function articulate(model,tram){
  const bones=pivots.map((offset,i)=>{
    const o=new T.Bone()
    o.name=['Tail','Saloon','Cab'][i]
    o.matrixAutoUpdate=false
    model.add(o);return o
  })
  const neutral=new T.Matrix4()
  const doors=doorRig(bones),joints=[...bones,...doors.bones]
  const skeleton=new T.Skeleton(joints,joints.map(()=>neutral.clone()))
  const meshes=[]
  model.traverse(o=>{if(o.isMesh)meshes.push(o)})
  for(const o of meshes){
    // All Blender submeshes are exported in the same coach frame.
    bindSections(o)
    const skin=new T.SkinnedMesh(o.geometry,o.material)
    skin.bind(skeleton,neutral)
    skin.name=o.name;skin.castShadow=o.castShadow;skin.receiveShadow=o.receiveShadow
    o.geometry.computeBoundingSphere()
    skin.boundingSphere=o.geometry.boundingSphere.clone()
    skin.boundingSphere.radius+=2.5
    o.parent.add(skin)
    o.removeFromParent()
  }
  tram.sections=bones
  tram.doors=doors
  const inverse=new T.Matrix4(),offset=new T.Matrix4(),r=new T.Euler(0,0,0,'YXZ')
  tram.align=()=>{
    tram.root.updateMatrix()
    inverse.copy(tram.root.matrix).invert()
    const frames=carriageFrames(tram.pose.s)
    doors.align(tram.pose)
    for(let j=0;j<3;j++){
      const p=frames[j],o=bones[j]
      o.matrix.makeRotationFromEuler(r.set(0,p.angle,p.slope,'YXZ'))
      o.matrix.setPosition(p.x,p.y,p.z)
      offset.makeTranslation(-pivots[j],0,0)
      o.matrix.multiply(offset).premultiply(inverse)
      o.matrixWorldNeedsUpdate=true
    }
  }
}
