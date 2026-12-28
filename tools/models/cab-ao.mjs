// Offline contact shading for the uncompressed Blender cab, before meshopt packing.
// node tools/models/cab-ao.mjs work/ao/source.glb work/ao/cab.glb [--samples 128] [--strength 1]
import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Matrix3, Matrix4, Quaternion, Vector3} from 'three'

// Radius in metres, maximum loss of linear base colour. Keep the brushed gold
// reflective and let the deepest contacts live in the upholstery and trim.
const response = {
  Paint: [.26, .21], Disc: [.074, .18], Graphite: [.25, .62],
  Tire: [.085, .66], Seat: [.22, .82], Headliner: [.21, .46],
  Metal: [.12, .43], Jamb: [.13, .48], Trim: [.20, .72], Gloss_Black: [.085, .45],
}
function materialRule(mat) {
  const name = (mat.name || '').replace(/^CC_CAB_/, '')
  if ((mat.alphaMode || 'OPAQUE') !== 'OPAQUE' || mat.emissiveFactor?.some(n => n > 0) ||
      mat.emissiveTexture || mat.extensions?.KHR_materials_transmission ||
      /Glass|Display|Screen|Light_|Status|Turn_|^CC_ACCENT|^CC_AMBER/.test(name)) return null
  // The carpet gets its own material pass. Keep it as a caster under the seat base.
  return name === 'Carpet' ? [0, 0] : response[name] || [.17, .48]
}

function readGLB(file) {
  assert(Buffer.isBuffer(file) && file.toString('ascii',0,4) === 'glTF')
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.length)
  assert.equal(file.toString('ascii',16,20), 'JSON')
  const end = 20 + file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8',20,end))
  assert.equal(file.readUInt32LE(end) + end + 8, file.length)
  assert.equal(file.readUInt32LE(end+4), 0x004e4942)
  assert(json.buffers.length === 1 && !json.buffers[0].uri, 'Bake the original Blender GLB before packing')
  return {json, bin:file.subarray(end+8)}
}
function writeGLB(json, streams) {
  const bin = Buffer.concat(streams)
  json.buffers[0].byteLength = bin.length
  const raw = Buffer.from(JSON.stringify(json))
  const end = 20 + Math.ceil(raw.length/4)*4
  const glb = Buffer.alloc(end+8+bin.length, 32)
  glb.write('glTF')
  glb.writeUInt32LE(2,4)
  glb.writeUInt32LE(glb.length,8)
  glb.writeUInt32LE(end-20,12)
  glb.write('JSON',16)
  raw.copy(glb,20)
  glb.writeUInt32LE(bin.length,end)
  glb.writeUInt32LE(0x004e4942,end+4)
  bin.copy(glb,end+8)
  return glb
}

function collect(json, bin) {
  function stream(id, type) {
    const a = json.accessors[id], v = json.bufferViews[a.bufferView]
    assert(!v.buffer && !v.byteStride && !v.extensions && !a.sparse && a.type === type,
      'Expected original Blender geometry with separate attribute streams')
    const T = type === 'VEC3' ? (a.componentType === 5126 && Float32Array) :
      ({5121:Uint8Array, 5123:Uint16Array, 5125:Uint32Array})[a.componentType]
    assert(T, 'Unsupported accessor format')
    return new T(bin.buffer, bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0), a.count*(type === 'VEC3'?3:1))
  }
  const parts = [], used = new Set()
  function visit(id, parent, moving) {
    const node = json.nodes[id], name = node.name || ''
    const m = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(
      new Vector3(...(node.translation||[])), new Quaternion(...(node.rotation||[])), new Vector3(...(node.scale||[1,1,1])))
    m.premultiply(parent)
    // Partition by animated hinge or axle, including their child shells.
    const group = name.match(/^Cab_(Door_[LR]|Wheel_[FR][LR])(?:_|$)/)?.[1] || moving
    if (node.mesh != null) {
      assert(!used.has(node.mesh) && node.skin == null, 'Expected one rigid node per cab mesh')
      used.add(node.mesh)
      const normalMatrix = new Matrix3().getNormalMatrix(m)
      for (const primitive of json.meshes[node.mesh].primitives) {
        const material = json.materials[primitive.material], rule = materialRule(material)
        if (!rule) continue
        const a = primitive.attributes
        assert(!('COLOR_0' in a), 'Already coloured. Start from the original cab GLB.')
        assert((primitive.mode??4)===4 && !primitive.targets && primitive.indices!=null, 'Expected indexed triangles')
        const p = stream(a.POSITION,'VEC3'), n = stream(a.NORMAL,'VEC3')
        const indices = stream(primitive.indices,'SCALAR')
        assert(p.length === n.length && !(indices.length%3))
        const points=[], normals=[]
        for (let i=0; i<p.length; i+=3) {
          points.push(new Vector3().fromArray(p,i).applyMatrix4(m))
          normals.push(new Vector3().fromArray(n,i).applyNormalMatrix(normalMatrix))
        }
        const faces=[]
        for(let i=0; i<indices.length; i+=3) {
          const a=points[indices[i]], b=points[indices[i+1]], c=points[indices[i+2]]
          faces.push({a, ab:b.clone().sub(a), ac:c.clone().sub(a),
            center:a.clone().add(b).add(c).multiplyScalar(1/3),
            lo:a.clone().min(b).min(c), hi:a.clone().max(b).max(c)})
        }
        parts.push({name, group, primitive, material:material.name, rule, points, normals, indices, faces})
      }
    }
    for (const child of node.children || []) visit(child, m, group)
  }
  for (const id of json.scenes[json.scene??0].nodes) visit(id, new Matrix4(), 'fixed')
  return parts
}

// A compact, stackless BVH. On a missed box, jump to the next sibling subtree.
function buildTree(faces) {
  const nodes=[]
  function split(items) {
    const lo=new Vector3(Infinity,Infinity,Infinity), hi=lo.clone().negate()
    for (const f of items) {lo.min(f.lo); hi.max(f.hi)}
    const node={lo,hi,end:0,leaf:null}
    nodes.push(node)
    if(items.length <= 6) node.leaf=items
    else {
      const v=hi.clone().sub(lo), axis=v.x>=v.y&&v.x>=v.z?'x':v.y>=v.z?'y':'z'
      items.sort((a,b)=>a.center[axis]-b.center[axis])
      const mid=items.length>>1
      split(items.slice(0,mid))
      split(items.slice(mid))
    }
    node.end=nodes.length
  }
  split(faces)
  return nodes
}

function firstHit(tree, o, d, limit) {
  const dx=d.x,dy=d.y,dz=d.z, ix=1/(dx||1e-15), iy=1/(dy||1e-15), iz=1/(dz||1e-15)
  for(let i=0; i<tree.length;) {
    const {lo,hi,end,leaf}=tree[i]
    const ax=(lo.x-o.x)*ix, bx=(hi.x-o.x)*ix
    const ay=(lo.y-o.y)*iy, by=(hi.y-o.y)*iy
    const az=(lo.z-o.z)*iz, bz=(hi.z-o.z)*iz
    if(Math.max(0,Math.min(ax,bx),Math.min(ay,by),Math.min(az,bz)) >
       Math.min(limit,Math.max(ax,bx),Math.max(ay,by),Math.max(az,bz))) {
      i=end
      continue
    }
    i++
    if (!leaf) continue
    for (let j=0; j<leaf.length; j++) {
      const {a,ab,ac}=leaf[j]
      const hx=dy*ac.z-dz*ac.y, hy=dz*ac.x-dx*ac.z, hz=dx*ac.y-dy*ac.x
      const det=ab.x*hx+ab.y*hy+ab.z*hz
      if(Math.abs(det)<1e-14) continue
      const sx=o.x-a.x, sy=o.y-a.y, sz=o.z-a.z
      const u=(sx*hx+sy*hy+sz*hz)/det
      if(u<0||u>1) continue
      const qx=sy*ab.z-sz*ab.y, qy=sz*ab.x-sx*ab.z, qz=sx*ab.y-sy*ab.x
      const v=(dx*qx+dy*qy+dz*qz)/det
      if(v<0||u+v>1) continue
      const t=(ac.x*qx+ac.y*qy+ac.z*qz)/det
      if(t>0.00012 && t<limit) limit=t
    }
  }
  return limit
}

// A deterministic cosine-weighted hemisphere, in a local frame at each vertex.
// A narrow contact lobe plus a much wider soft falloff retains the pad creases
// without darkening the entire cabin as though it were a closed room.
function hemisphere(samples) {
  return Array.from({length:samples},(_,i)=>{
    const r=Math.sqrt((i+.5)/samples), angle=i*Math.PI*(3-Math.sqrt(5))
    return new Vector3(r*Math.cos(angle), r*Math.sin(angle), Math.sqrt(1-r*r))
  })
}
function shade(p, n, rays, radius, trees) {
  const o=p.clone().addScaledVector(n,.00035)
  const x=(Math.abs(n.y)>.88 ? new Vector3(1,0,0) : new Vector3(0,1,0)).cross(n).normalize()
  const y=n.clone().cross(x), d=new Vector3()
  let sum=0
  for(const v of rays) {
    d.copy(n).multiplyScalar(v.z).addScaledVector(x,v.x).addScaledVector(y,v.y)
    let t=radius
    for(let j=0; j<trees.length; j++) t=firstHit(trees[j],o,d,t)
    const a=1-t/radius, a2=a*a
    sum+=a2*(.63+.37*a2*a)
  }
  return sum/rays.length
}

// Filter only immediate, short, smooth edges. No bleed from the other side
// of a cushion, a different material or a distant corner of a planar quad.
function smooth({points,normals,indices}, values) {
  const sums=new Float64Array(values.length), weights=new Float64Array(values.length)
  for(let i=0; i<indices.length; i++) {
    const a=indices[i], b=indices[i%3===2?i-2:i+1]
    const weight=Math.max(0,1-points[a].distanceToSquared(points[b])/.0016) *
      Math.max(0,normals[a].dot(normals[b])-.68)
    sums[a]+=values[b]*weight; weights[a]+=weight
    sums[b]+=values[a]*weight; weights[b]+=weight
  }
  return values.map((n,i)=>weights[i] ? n*.78 + .22*sums[i]/weights[i] : n)
}

function bake(part, trees, rays, strength) {
  const [radius, amount]=part.rule
  const casters=[trees.get(part.group)]
  // Wheels can shade the fixed body lip. Neither cabin nor door receives
  // these shadows. Wheels themselves only receive their own radial detail.
  if(part.name==='Cab_Body' && /_(Paint|Graphite)$/.test(part.material)) {
    for (const [group,tree] of trees) if(group.startsWith('Wheel_')) casters.push(tree)
  }
  const values=part.points.map((p,i)=>{
    const nearby=casters.length===1 ? casters : casters.filter(([{lo,hi}])=>
      p.x>=lo.x-radius && p.x<=hi.x+radius && p.y>=lo.y-radius && p.y<=hi.y+radius &&
      p.z>=lo.z-radius && p.z<=hi.z+radius)
    return shade(p,part.normals[i],rays,radius,nearby)
  })
  const ao=smooth(part,values)
  const bytes=Buffer.alloc(4*ao.length,255)
  for(let i=0; i<ao.length; i++) {
    const f=Math.max(0,ao[i]-.008)
    const color=Math.round(255*Math.max(.23,1-strength*amount*f))
    bytes[i*4]=bytes[i*4+1]=bytes[i*4+2]=color
  }
  return bytes
}

// A wheel only occludes itself. Reuse its result for a second axle only if
// every vertex, normal and triangle in the entire assembly matches after translation.
function sameWheel(a,b) {
  if(a.length!==b.length) return false
  const delta=a[0].points[0].clone().sub(b[0].points[0]), tmp=new Vector3()
  return a.every((p,i)=>{
    const q=b[i]
    return p.material===q.material && p.points.length===q.points.length &&
      p.indices.length===q.indices.length && p.indices.every((n,j)=>n===q.indices[j]) &&
      p.points.every((v,j)=>p.normals[j].equals(q.normals[j]) &&
        tmp.subVectors(v,q.points[j]).distanceToSquared(delta)<1e-18)
  })
}

export function bakeCabAO(file,{strength=1,samples=96}={}) {
  assert(Number.isFinite(strength) && strength>=0 && strength<=2,'Use --strength 0 to 2')
  if(!strength) return file
  assert(Number.isInteger(samples) && samples>=8 && samples<=2048,'Use --samples 8 to 2048')
  const {json,bin}=readGLB(file)
  const parts=collect(json,bin), trees=new Map(), rays=hemisphere(samples)
  const wheels=[]
  for(const group of new Set(parts.map(p=>p.group))) {
    const assembly=parts.filter(p=>p.group===group)
    trees.set(group,buildTree(assembly.flatMap(p=>p.faces)))
    if(group.startsWith('Wheel_')) {
      const match=wheels.find(q=>sameWheel(assembly,q))
      if(match) assembly.forEach((part,i)=>part.copy=match[i])
      else wheels.push(assembly)
    }
  }
  const streams=[bin]
  let offset=bin.length
  for(const part of parts) {
    if(!part.rule[0]) continue
    const bytes=part.bytes=part.copy?.bytes ?? bake(part,trees,rays,strength)
    part.primitive.attributes.COLOR_0=json.accessors.length
    json.accessors.push({bufferView:json.bufferViews.length,componentType:5121,normalized:true,count:bytes.length/4,type:'VEC4'})
    json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target:34962})
    streams.push(bytes)
    offset+=bytes.length
  }
  return writeGLB(json,streams)
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {positionals:[src,out,...extra],values}=parseArgs({allowPositionals:true,
    options:{strength:{type:'string'},samples:{type:'string'}}})
  assert(src&&out&&!extra.length&&resolve(src)!==resolve(out),
    'Usage: node tools/models/cab-ao.mjs INPUT.glb OUTPUT.glb [--strength 1] [--samples 96]')
  const source=await readFile(src)
  const t=performance.now()
  const result=bakeCabAO(source,{strength:Number(values.strength??1),samples:Number(values.samples??96)})
  await writeFile(out,result)
  console.log(JSON.stringify({out,bytes:result.length,added:result.length-source.length,seconds:(performance.now()-t)/1000}))
}
