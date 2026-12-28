// Build lossless meshopt GLBs from the architectural and vehicle exports.
// node tools/models/pack.mjs --out work/packing/models
import assert from 'node:assert/strict'
import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bakeCabAO} from './cab-ao.mjs'

const EXT='EXT_meshopt_compression'
const source=fileURLToPath(new URL('../../art/claude/out/',import.meta.url))
const cab=process.env.CAB_SOURCE?resolve(process.env.CAB_SOURCE):
  fileURLToPath(new URL('../../art/claude/cab/',import.meta.url))
const names=['tower','tram','station','cab']
const align=n=>Math.ceil(n/4)*4
const bytes=array=>new Uint8Array(array.buffer,array.byteOffset,array.byteLength)
const words=array=>new Uint32Array(array.buffer,array.byteOffset,array.byteLength/4)
const indices=(array,width)=>width===2?
  new Uint16Array(array.buffer,array.byteOffset,array.byteLength/2):words(array)

function readGLB(file){
  assert.equal(file.readUInt32LE(0),0x46546c67,'Expected binary glTF')
  assert.equal(file.readUInt32LE(4),2)
  assert.equal(file.readUInt32LE(8),file.length)
  assert.equal(file.readUInt32LE(16),0x4e4f534a)
  const end=20+file.readUInt32LE(12)
  const json=JSON.parse(file.toString('utf8',20,end))
  assert.equal(file.readUInt32LE(end+4),0x004e4942)
  assert.equal(file.readUInt32LE(end)+end+8,file.length)
  return {json,bin:file.subarray(end+8)}
}

function writeGLB(json,bin){
  const data=Buffer.from(JSON.stringify(json))
  const end=20+align(data.length)
  const glb=Buffer.alloc(end+8+bin.length)
  glb.writeUInt32LE(0x46546c67,0)
  glb.writeUInt32LE(2,4)
  glb.writeUInt32LE(glb.length,8)
  glb.writeUInt32LE(end-20,12)
  glb.writeUInt32LE(0x4e4f534a,16)
  data.copy(glb,20)
  glb.fill(32,20+data.length,end)
  glb.writeUInt32LE(bin.length,end)
  glb.writeUInt32LE(0x004e4942,end+4)
  bin.copy(glb,end+8)
  return glb
}

// These Blender files have one tightly packed stream per accessor. Reject
// exports with a different layout instead of silently dropping any data.
function streamsFor(json,bin){
  const streams=new Map()
  for(const [id,a] of json.accessors.entries()){
    const v=json.bufferViews[a.bufferView]
    assert(!v.byteStride&&!v.buffer&&!v.extensions&&!a.sparse&&!a.byteOffset)
    const stride=v.byteLength/a.count
    assert(Number.isInteger(stride)&&stride>0)
    const offset=v.byteOffset||0
    const raw=bin.subarray(offset,offset+v.byteLength)
    assert.equal(raw.length,v.byteLength)
    streams.set(id,{a,raw,stride})
  }
  assert.equal(new Set(json.accessors.map(a=>a.bufferView)).size,streams.size)
  return streams
}

// Some station parts share one index accessor. Treat those parts as a
// single unit so every participating attribute gets exactly the same map.
function groupsFor(json,streams){
  const groups=new Map(),owners=new Map()
  for(const mesh of json.meshes)for(const p of mesh.primitives){
    assert((p.mode??4)===4&&!p.targets&&p.indices!=null,'Expected indexed triangles')
    const group=groups.get(p.indices)||{ids:new Set(),blend:false}
    const stream=streams.get(p.indices)
    assert([5123,5125].includes(stream.a.componentType)&&stream.a.type==='SCALAR')
    assert(stream.a.count%3===0&&[2,4].includes(stream.stride))
    for(const id of Object.values(p.attributes)){
      assert(!owners.has(id)||owners.get(id)===p.indices,'Attribute shared by different index streams')
      owners.set(id,p.indices)
      const {a,stride}=streams.get(id)
      assert(stride%4===0&&stride<=256)
      group.count??=a.count
      assert.equal(a.count,group.count)
      group.ids.add(id)
    }
    if(json.materials[p.material]?.alphaMode==='BLEND')group.blend=true
    groups.set(p.indices,group)
  }
  assert.equal(groups.size+owners.size,streams.size,'Unexpected non-mesh accessor')
  return groups
}

function reorderVertices(raw,stride,remap){
  if(!remap)return raw
  // Copy raw words. Even signed zero and each float mantissa survive exactly.
  const src=words(raw),out=new Uint32Array(src.length)
  const lanes=stride/4
  for(let i=0;i<remap.length;i++){
    for(let j=0;j<lanes;j++)out[remap[i]*lanes+j]=src[i*lanes+j]
  }
  return bytes(out)
}

function candidate(encoder,streams,id,group,order){
  const input=streams.get(id)
  const original=indices(input.raw,input.stride)
  let remap=null,idx=original
  if(order==='strip'||order==='cache'){
    const tmp=new Uint32Array(original)
    const [map,count]=encoder.reorderMesh(tmp,true,order==='strip')
    assert.equal(count,group.count,'Export contains unreferenced vertices')
    assert.equal(map.length,count)
    remap=map
    idx=new original.constructor(tmp)
  }
  const items=[]
  let size=0
  function add(key,raw,mode){
    const {a,stride}=streams.get(key)
    // EXT requires attribute stream version 0. No filters or quantization.
    const data=encoder.encodeGltfBuffer(bytes(raw),a.count,stride,mode,0)
    items.push({key,data,mode})
    size+=align(data.length)
  }
  add(id,bytes(idx),order==='exact'?'INDICES':'TRIANGLES')
  for(const key of group.ids){
    const {raw,stride}=streams.get(key)
    add(key,reorderVertices(raw,stride,remap),'ATTRIBUTES')
  }
  return {order,items,size,remap}
}

function pack(file,encoder,exact){
  const {json,bin}=readGLB(file)
  assert(json.buffers.length===1&&!json.buffers[0].uri&&!json.extensionsUsed?.includes(EXT))
  const streams=streamsFor(json,bin),groups=groupsFor(json,streams)
  const chunks=[],orders={}
  let length=0,expanded=0
  function append(data){
    const start=length
    chunks.push(data)
    if(data.length%4)chunks.push(Buffer.alloc(align(data.length)-data.length))
    length+=align(data.length)
    return start
  }
  for(const [id,group] of groups){
    // Retain the draw order of transparent glass. For opaque parts compare
    // Blender's order with strip-oriented and cache-oriented permutations.
    const options=exact||group.blend?['exact']:['keep','strip','cache']
    const best=options.map(order=>candidate(encoder,streams,id,group,order))
      .sort((a,b)=>a.size-b.size)[0]
    orders[best.order]=(orders[best.order]||0)+1
    group.remap=best.remap
    group.exact=best.order==='exact'
    for(const {key,data,mode} of best.items){
      const {a,stride}=streams.get(key)
      const view=json.bufferViews[a.bufferView]
      const ext={buffer:0,byteOffset:append(data),byteLength:data.length,byteStride:stride,count:a.count,mode}
      Object.assign(view,{buffer:1,byteOffset:expanded,extensions:{[EXT]:ext}})
      expanded+=align(view.byteLength)
    }
  }
  for(const v of json.bufferViews)if(v.buffer===0){
    const offset=v.byteOffset||0
    v.byteOffset=append(bin.subarray(offset,offset+v.byteLength))
  }
  json.buffers[0].byteLength=length
  json.buffers.push({byteLength:expanded,extensions:{[EXT]:{fallback:true}}})
  json.extensionsUsed=[...json.extensionsUsed||[],EXT]
  json.extensionsRequired=[...json.extensionsRequired||[],EXT]
  const output=writeGLB(json,Buffer.concat(chunks,length))
  verify(file,output,groups)
  return {output,orders}
}

// TRIANGLES can cyclically rotate the corners of a face. Canonicalize only
// those three rotations, preserving orientation and duplicate face counts.
function orientedTriangles(index,map){
  const list=[]
  for(let i=0;i<index.length;i+=3){
    let a=index[i],b=index[i+1],c=index[i+2]
    if(map){a=map[a];b=map[b];c=map[c]}
    const x=a+','+b+','+c,y=b+','+c+','+a,z=c+','+a+','+b
    list.push(x<y?(x<z?x:z):(y<z?y:z))
  }
  return list.sort()
}

function verify(input,output,groups){
  const before=readGLB(input),after=readGLB(output)
  const raw=streamsFor(before.json,before.bin)
  for(const key of Object.keys(before.json)){
    if(!['buffers','bufferViews','extensionsUsed','extensionsRequired'].includes(key)){
      assert.deepEqual(after.json[key],before.json[key])
    }
  }
  function decode(id){
    const {a,stride}=raw.get(id)
    const view=after.json.bufferViews[a.bufferView]
    const e=view.extensions[EXT]
    const data=after.bin.subarray(e.byteOffset,e.byteOffset+e.byteLength)
    const decoded=new Uint8Array(view.byteLength)
    assert.equal(e.count,a.count)
    assert.equal(e.byteStride,stride)
    MeshoptDecoder.decodeGltfBuffer(decoded,e.count,e.byteStride,data,e.mode)
    return decoded
  }
  for(const [id,group] of groups){
    const {raw:src,stride}=raw.get(id),decoded=decode(id)
    const inverse=new Uint32Array(group.count)
    if(group.remap){
      for(let i=0;i<group.count;i++)inverse[group.remap[i]]=i
      for(let i=0;i<group.count;i++)assert.equal(group.remap[inverse[i]],i,'Invalid vertex permutation')
    }
    if(group.exact)assert(Buffer.from(decoded).equals(src))
    else assert.deepEqual(orientedTriangles(indices(decoded,stride)),orientedTriangles(indices(src,stride),group.remap))
    for(const key of group.ids){
      const s=raw.get(key)
      const actual=decode(key)
      for(let i=0;i<group.count;i++){
        const original=(group.remap?inverse[i]:i)*s.stride
        for(let j=0;j<s.stride;j++){
          if(actual[i*s.stride+j]!==s.raw[original+j])throw Error('Attribute mismatch at accessor '+key)
        }
      }
    }
  }
  for(const image of before.json.images||[]){
    const data=({json,bin})=>{
      const v=json.bufferViews[image.bufferView]
      return bin.subarray(v.byteOffset,v.byteOffset+v.byteLength)
    }
    assert(data(before).equals(data(after)),'Embedded texture changed')
  }
}

const args=process.argv.slice(2)
if(args[0]!=='--out'||!args[1]||args.length>3||(args[2]&&args[2]!=='--exact')){
  throw Error('Usage: node tools/models/pack.mjs --out DIRECTORY [--exact]')
}
const out=resolve(args[1])
const encoderPath=createRequire(import.meta.url).resolve('meshoptimizer/encoder')
const {MeshoptEncoder}=await import(pathToFileURL(encoderPath))
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
await mkdir(out,{recursive:true})
assert.notEqual(await realpath(out),await realpath(source),'Keep Blender exports separate')
assert.notEqual(await realpath(out),await realpath(cab),'Keep the vehicle export separate')
const pending=[]
for(const name of names){
  const raw=await readFile(join(name==='cab'?cab:source,name+'.glb'))
  const input=name==='cab'?bakeCabAO(raw):raw
  const {output,orders}=pack(input,MeshoptEncoder,args[2]==='--exact')
  console.log(JSON.stringify({name,original:input.length,packed:output.length,
    gzipOriginal:gzipSync(input).length,gzipPacked:gzipSync(output).length,orders}))
  pending.push({name,output})
}
for(const {name,output} of pending)await writeFile(join(out,name+'.glb'),output)
