// Offline sweep of the actual v2 cab triangles. Works with unpacked or meshopt GLBs.
// node tools/models/cab-clearance.mjs public/models/cab.glb --step=.25 --side=both
// node tools/models/cab-clearance.mjs cab.glb --fixed --axis=-.61,.59,-.55 --degrees=103
// --json gives contact pairs and aperture measurements. --steer is in radians.
// --strict exits nonzero on a sampled contact. This checks the moving panel
// against the parked GLB, excluding dynamic passengers and city scenery.
// Degrees below are the *eased* opening progress times the end angle. Closing retraces it.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {Box3, Group, MathUtils, Matrix4, Ray, Triangle, Vector3} from 'three'
import cab from '../../art/claude/cab/cab.json' with {type:'json'}
import {setCurbDoor} from '../../src/world/cab/hinge.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

const {values,positionals} = parseArgs({allowPositionals:true,options:{
  step:{type:'string',default:'.5'}, side:{type:'string',default:'R'},
  axis:{type:'string'}, degrees:{type:'string'},
  fixed:{type:'boolean'}, json:{type:'boolean'}, strict:{type:'boolean'}, steer:{type:'string',default:'0'}
}})
const file = positionals[0] || 'public/models/cab.glb'
assert(values.fixed || (!values.degrees && !values.axis),'Use --fixed for custom angle or axis')
const degrees = Number(values.degrees ?? MathUtils.radToDeg(cab.doors.R.thetaOpen))
const step = Number(values.step), steer = Number(values.steer)
const axis = values.axis?.split(',').map(Number) ?? cab.doors.R.axis
assert(positionals.length<=1 && ['R','L','both'].includes(values.side), 'Use cab.glb --side=R|L|both')
assert(axis.length===3 && Number.isFinite(Math.hypot(...axis)) && Math.hypot(...axis)>0, 'Use --axis=-.73,.58,-.34')
assert(step>=.001 && step<=degrees && degrees<=180 && Math.abs(steer)<=.55, 'Check --step, --degrees and --steer')
const bin = await readFile(file)
const {scene} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),'')
for (const side of ['L','R']) scene.getObjectByName('Cab_Wheel_F'+side+'_Steer').rotation.y = steer
scene.updateMatrixWorld(true)

const v = () => new Vector3()
const round = n => Math.round(n*10000)/10000
const mm = n => Math.round(n*10000)/10
const xyz = vector => vector.toArray().map(round)

// Side reflection flips the axis as a pseudovector. Yaw is applied by the parent
// chassis after this transform, so all distances are invariant at either curb.
const sample = new Group()
function hinge(pivot, sign, d) {
  if(values.fixed) {
    const direction = new Vector3(sign*axis[0],sign*axis[1],axis[2]).normalize()
    return new Matrix4().makeRotationAxis(direction,MathUtils.degToRad(d)).setPosition(pivot)
  }
  setCurbDoor(sample,d/degrees)
  if(sign<0) {
    sample.position.z *= -1
    sample.quaternion.x *= -1
    sample.quaternion.y *= -1
  }
  sample.updateMatrix()
  return sample.matrix
}

// Each mesh vertex is transformed once per sample. Refit the bounds of the
// moving hierarchy as a unit without changing the static car or GLB.
function extract(side,pivot) {
  const sign = side==='R'?1:-1
  const glass = scene.getObjectByName('Cab_Door_'+side+'_Glass')
  const door = scene.getObjectByName('Cab_Door_'+side)
  const moving=[], fixed=[], wheels=[], pillar=[], points=[]
  const inside = (node,target) => {
    for (let p=node;p;p=p.parent) if (p===target) return true
    return false
  }
  scene.traverse(o=>{
    if(!o.isMesh) return
    const moves = inside(o,door), g = o.geometry
    const name = o.material.name.replace(/^CC_CAB_/,'')
    const label = moves ? (inside(o,glass)?'Glass.':'Door.')+name : o.name.split('_')[1]+'.'+name
    const vertices = Array.from({length:g.attributes.position.count},(_,i)=>{
      const p = v().fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld)
      if (moves) points.push({rest:p.clone().sub(pivot),p})
      return p
    })
    const indices = g.index?.array || vertices.map((_,i)=>i)
    for (let i=0;i<indices.length;i+=3) {
      const corners = [vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]]
      const face = {label,corners,tri:new Triangle(...corners),box:new Box3().setFromPoints(corners)}
      if(moves) moving.push(face)
      else if(o.name.startsWith('Cab_Wheel_')) wheels.push(face)
      else {
        fixed.push(face)
        // Include all fixed faces touching the sloping front of the aperture.
        const {min,max} = face.box
        const [lo,hi]=sign>0?[min.z,max.z]:[-max.z,-min.z]
        if(max.y>=.85 && min.y<1.36 && max.x>.15 && min.x<=1.04 &&
            hi>.55 && lo<.95 && /^(Body|Glass)\./.test(label)) pillar.push(face)
      }
    }
  })
  assert(moving.length && fixed.length && wheels.length && pillar.length,'Expected the v2 cab scene structure')
  return {points,moving,doorTree:tree(moving),bodyTree:tree(fixed),wheelTree:tree(wheels),pillarTree:tree(pillar)}
}

function tree(faces) {
  const box = new Box3()
  for (const face of faces) box.union(face.box)
  if (faces.length<=6) return {box,faces}
  const {x,y,z} = box.getSize(v())
  const dim = x>y ? (x>z?'x':'z') : (y>z?'y':'z')
  faces.sort((a,b)=>a.box.min[dim]+a.box.max[dim]-b.box.min[dim]-b.box.max[dim])
  const mid = faces.length>>1
  return {box,left:tree(faces.slice(0,mid)),right:tree(faces.slice(mid))}
}
function refit(node) {
  if(!node.faces) return node.box.copy(refit(node.left)).union(refit(node.right))
  node.box.makeEmpty()
  for(const f of node.faces) node.box.union(f.box.setFromPoints(f.corners))
  return node.box
}
function gap2(a,b) {
  const x=Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x)
  const y=Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y)
  const z=Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z)
  return x*x+y*y+z*z
}

// Two-sided, finite edge/face crossings. A tangential or exactly coplanar
// touch has zero clearance but may have no transverse crossing segment.
const ray=new Ray(), hit=v()
function cuts(a,b,tri) {
  ray.origin.copy(a)
  ray.direction.subVectors(b,a)
  return ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit) &&
    hit.distanceToSquared(a)<=ray.direction.lengthSq()+1e-12
}
function crosses(a,b) {
  return cuts(a.a,a.b,b)||cuts(a.b,a.c,b)||cuts(a.c,a.a,b)
}

// For disjoint triangles the closest features are vertex/face or edge/edge.
// Edge endpoints are covered by the vertex checks, so only interior projections
// of skew lines need to be tested here.
const ab=v(), cd=v(), ac=v(), tmp=v()
function distance2(a,b) {
  let best=Infinity
  for(let i=0;i<3;i++) {
    const p=a.corners[i], q=b.corners[i]
    best=Math.min(best,b.tri.closestPointToPoint(p,tmp).distanceToSquared(p),
      a.tri.closestPointToPoint(q,tmp).distanceToSquared(q))
    ab.subVectors(a.corners[(i+1)%3],p)
    const u=ab.lengthSq()
    for(let j=0;j<3;j++) {
      const r=b.corners[j]
      cd.subVectors(b.corners[(j+1)%3],r)
      ac.subVectors(p,r)
      const w=cd.lengthSq(), f=ab.dot(cd), det=u*w-f*f
      if(det<=1e-26) continue
      const g=ab.dot(ac), h=cd.dot(ac), s=(f*h-w*g)/det, t=(u*h-f*g)/det
      if(s>0 && s<1 && t>0 && t<1)
        best=Math.min(best,ac.addScaledVector(ab,s).addScaledVector(cd,-t).lengthSq())
    }
  }
  return best
}

// Search nearer subtrees first. A hit sets the distance bound to zero while
// still allowing all overlapping face pairs to be counted.
function compare(moving,stationary,contacts) {
  let best=Infinity
  function visit(a,b) {
    if(gap2(a.box,b.box)>best || (!contacts && best===0)) return
    if(a.faces && b.faces) {
      for(const f of a.faces) for(const g of b.faces) {
        const lower=gap2(f.box,g.box)
        if(lower>best) continue
        if(lower===0 && (crosses(f.tri,g.tri)||crosses(g.tri,f.tri))) {
          best=0
          if(!contacts) return
          const key=f.label+' / '+g.label
          const record=contacts[key]??={pairs:0,minX:Infinity,maxX:-Infinity}
          record.pairs++
          record.minX=Math.min(record.minX,hit.x)
          record.maxX=Math.max(record.maxX,hit.x)
        } else if(best>0) best=Math.min(best,distance2(f,g))
      }
    } else if(!b.faces && (a.faces || b.box.getSize(tmp).lengthSq()>a.box.getSize(tmp).lengthSq())) {
      const first=gap2(a.box,b.left.box)<gap2(a.box,b.right.box)
      visit(a,first?b.left:b.right)
      visit(a,first?b.right:b.left)
    } else {
      const first=gap2(a.left.box,b.box)<gap2(a.right.box,b.box)
      visit(first?a.left:a.right,b)
      visit(first?a.right:a.left,b)
    }
  }
  visit(moving,stationary)
  return Math.sqrt(best)
}

// Clip triangles at the limits of a conservative shoulder corridor. Measuring
// only vertices misses edges which span the boundary between samples.
function clip(points,dim,direction,limit) {
  const out=[]
  for(let i=0;i<points.length;i++) {
    const p=points[i], q=points[(i+1)%points.length]
    const a=direction*p[dim]-limit, b=direction*q[dim]-limit
    if(a>=0) out.push(p)
    if((a<0)!==(b<0)) out.push(p.clone().lerp(q,a/(a-b)))
  }
  return out
}
function aperture(faces,sign) {
  let y=Infinity
  for(const face of faces) {
    if(face.box.min.x>.4 || face.box.max.x<-.4 || face.box.min.y>=y) continue
    const inX=clip(clip(face.corners,'x',1,-.4),'x',-1,-.4)
    for(const p of clip(inX,'z',sign,.58)) y=Math.min(y,p.y)
  }
  return y
}

function sweep(side) {
  const pivot=scene.getObjectByName('Cab_Door_'+side).getWorldPosition(v())
  assert(pivot.x>0, 'Expected v2 forward hinge')
  assert(pivot.distanceTo(new Vector3(...cab.doors[side].pivot))<1e-5,'GLB pivot differs from cab.json')
  const sign=side==='R'?1:-1
  const {points,moving,doorTree,bodyTree,wheelTree,pillarTree}=extract(side,pivot)
  const outline=new Box3(), ranges={}, samples=[]
  let lowWheel=Infinity, lowBody=Infinity, closestWheelAt=0, closestBodyAt=0
  let lastCrossing=null, lastBelow=null, peak=0, widestAt=0
  const marks=[0,1,2,3,4,5,6,7,10,15,20,30,40,50,60,75,90,105,degrees].filter(d=>d<=degrees)
  const steps=new Set(marks)
  for(let i=0;i*step<degrees;i++) steps.add(round(i*step))
  for(const d of Array.from(steps).sort((a,b)=>a-b)) {
    const transform=hinge(pivot,sign,d)
    for(const {rest,p} of points) p.copy(rest).applyMatrix4(transform)
    const box=refit(doorTree)
    outline.union(box)
    const width=Math.max(Math.abs(box.max.z),Math.abs(box.min.z))
    if(width>peak) {peak=width;widestAt=d}
    const contacts={}, body=compare(doorTree,bodyTree,contacts), wheel=compare(doorTree,wheelTree,contacts)
    const headroom=aperture(moving,sign)
    if(headroom<1.4) lastBelow=d
    if(wheel<lowWheel) {lowWheel=wheel;closestWheelAt=d}
    if(body<lowBody) {lowBody=body;closestBodyAt=d}
    if(Object.keys(contacts).length) lastCrossing=d
    for (const [key,c] of Object.entries(contacts)) {
      const r=ranges[key]??={first:d,last:d,poses:0,closedPairs:0,peakPairs:0,minX:Infinity,maxX:-Infinity}
      r.last=d
      r.poses++
      if(d===0) r.closedPairs=c.pairs
      r.peakPairs=Math.max(r.peakPairs,c.pairs)
      r.minX=Math.min(r.minX,round(c.minX))
      r.maxX=Math.max(r.maxX,round(c.maxX))
    }
    if(marks.includes(d)) samples.push({degrees:d,bodyMM:mm(body),wheelMM:mm(wheel),
      pillarMM:mm(compare(doorTree,pillarTree)),shoulderM:Number.isFinite(headroom)?round(headroom):null,
      pairs:Object.values(contacts).reduce((n,c)=>n+c.pairs,0)})
  }
  return {side,pivot:xyz(pivot),poses:steps.size,lastCrossing,
    bodyMM:mm(lowBody),closestBodyAt,wheelMM:mm(lowWheel),closestWheelAt,peakZ:round(peak),widestAt,
    sweep:[xyz(outline.min),xyz(outline.max)],open:[xyz(doorTree.box.min),xyz(doorTree.box.max)],
    lastBelow1_4M:lastBelow,contacts:ranges,samples}
}
const results=(values.side==='both'?['R','L']:[values.side]).map(sweep)
const report={file,profile:values.fixed?'fixed':'compound',axis,degrees,step,steer,results}
if(values.strict && results.some(r=>r.lastCrossing!==null || !(r.bodyMM>0 && r.wheelMM>0)))
  process.exitCode=1
if(values.json) console.log(JSON.stringify(report,null,2))
else {
  console.log(file,report.profile,'axis',axis,'opening',degrees,'deg, step',step,'deg, steer',steer,'rad')
  for(const {contacts,samples,...summary} of results) {
    console.log(summary)
    console.table(contacts)
    console.table(samples)
  }
}
