// Capture evaluated Three.js geometry, poses, instance attributes and procedural
// textures from the dev scene. Geometry is shared between sampled camera poses.
import {open,writeFile} from 'node:fs/promises'
import {root,poses,visit} from './visit.mjs'

await visit(async(page,pose)=>{
  const file=await open(root+'/world.bin','w')
  const textures=new Set()
  try{
    await page.exposeFunction('__ccwrite',async(id,encoded)=>{
      const bytes=Buffer.from(encoded,'base64')
      if(id<0)await file.writeFile(bytes)
      else{
        if(!Number.isInteger(id)||textures.has(id))throw Error('Unexpected texture id')
        textures.add(id)
        await writeFile(root+'/map-'+id+'.png',bytes)
      }
    })
    await page.evaluate(async()=>{
      const {world}=window.circuit
      const {V}=await import('/src/render/parts.js')
      const ordinary=(await import('/src/world/omarchy/shell.js')).curtainGlass()
      const out={version:1,frames:{},geos:[],textures:[],sky:{}}
      const chunks=[],geometryKeys=new Map(),imageKeys=new Map()
      let offset=0
      function append(array){
        const pointer=[offset,array.length]
        chunks.push(new Uint8Array(array.buffer,array.byteOffset,array.byteLength))
        offset+=array.byteLength
        return pointer
      }
      function pack(attr,n=attr.itemSize,limit=attr.count){
        if(!attr.isInterleavedBufferAttribute&&attr.array.constructor===Float32Array&&attr.itemSize===n)
          return append(attr.array.slice(0,n*limit))
        const values=new Float32Array(n*limit)
        for(let i=0;i<limit;i++)for(let k=0;k<n;k++)values[i*n+k]=attr.getComponent(i,k)
        return append(values)
      }
      const encode=array=>array.toBase64?.()||btoa(Array.from(array,b=>String.fromCharCode(b)).join(''))
      for(const key of ['environment','background']){
        const source=world.scene[key],{data,width,height}=source.image
        out.sky[key]={width,height,flip:source.flipY,pixels:append(data)}
      }
      async function map(t){
        if(!t?.image)return null
        const key=t.id+'-'+t.version
        if(imageKeys.has(key))return imageKeys.get(key)
        const img=t.image,id=out.textures.length
        const info={name:t.name,id,flip:t.flipY,srgb:t.colorSpace==='srgb',repeat:t.repeat.toArray(),offset:t.offset.toArray(),size:[img.width,img.height]}
        imageKeys.set(key,id)
        out.textures.push(info)
        let c=img
        if(!img.toBlob){
          c=document.createElement('canvas');c.width=img.width;c.height=img.height
          c.getContext('2d').drawImage(img,0,0)
        }
        const png=await new Promise(r=>c.toBlob(r,'image/png'))
        await window.__ccwrite(id,encode(new Uint8Array(await png.arrayBuffer())))
        return id
      }
      function nodeTexture(node){
        const seen=new Set(),todo=[node]
        while(todo.length&&seen.size<256){
          const x=todo.shift()
          if(!x||seen.has(x)||typeof x!=='object')continue
          seen.add(x)
          if(x.isTexture)return x
          for(const k of Object.keys(x))if(!k.startsWith('_')&&typeof x[k]==='object')todo.push(x[k])
        }
      }
      function geometry(o,label){
        const g=o.geometry,K=g.attributes
        const skinned=o.isSkinnedMesh
        const key=skinned?'skin:'+o.id+':'+label:g.id+'-'+K.position.version
        if(geometryKeys.has(key))return geometryKeys.get(key)
        const id=out.geos.length
        geometryKeys.set(key,id)
        const size=K.position.count,G={size}
        if(skinned){
          const p=V(),q=V(),n=V()
          const verts=new Float32Array(size*3),norm=new Float32Array(size*3)
          for(let i=0;i<size;i++){
            p.fromBufferAttribute(K.position,i)
            q.copy(p).add(n.fromBufferAttribute(K.normal,i))
            o.applyBoneTransform(i,p).toArray(verts,i*3)
            o.applyBoneTransform(i,q).sub(p).normalize().toArray(norm,i*3)
          }
          G.pos=append(verts);G.norm=append(norm)
        }else{
          G.pos=pack(K.position,3)
          if(K.normal)G.norm=pack(K.normal,3)
        }
        if(K.uv)G.uv=pack(K.uv,2)
        if(K.color)G.color=pack(K.color,3)
        if(K.dye&&K.swatch){G.color=pack(K.dye,3);G.swatch=pack(K.swatch,3)}
        if(g.index)G.indices=append(Uint32Array.from(g.index.array))
        out.geos.push(G)
        return id
      }
      async function material(m){
        const glass=m.name==='Double glazed curtain wall'
        const src=glass?ordinary:m
        const col=src.color?.toArray()??[1,1,1]
        const a={name:m.name,type:src.type,color:col,opacity:m.opacity,transparent:m.transparent,metal:src.metalness,
          rough:src.roughness,alpha:m.alphaTest,emissive:src.emissive?.toArray(),gain:src.emissiveIntensity,
          map:await map(src.map||(m.name==='Live exhibitions'?nodeTexture(m.colorNode):null)),
          emap:await map(src.emissiveMap),rmap:await map(src.roughnessMap),bump:src.bumpScale,
          side:m.side,vertex:!!(glass||m.vertexColors||m.colorNode),intensity:m.userData?.gain}
        const pcb=world.areas.find(area=>area.radiance.material.name==='Track light '+m.name.split('Solder mask ')[1])
        if(pcb){
          a.mask=await map(pcb.radiance.material.userData.maskMap)
          a.board=pcb.b
        }
        return a
      }
      window.__capture=async(label)=>{
        const c=world.camera,scene=world.scene
        const frame=out.frames[label]={
          camera:c.matrixWorld.toArray(),fov:c.fov,time:world.time,mist:world.mist.value,env:scene.environmentIntensity,
          back:scene.backgroundIntensity,rotation:scene.backgroundRotation.y,lights:[],mats:{},objects:[],
          accent:world.wave.previous.value.toArray(),warm:world.wave.back.value.toArray()
        }
        const meshes=[]
        scene.traverseVisible(o=>{
          if(o.isDirectionalLight){
            frame.lights.push({direction:o.position.clone().sub(o.target.position).normalize().toArray(),power:o.intensity,rgb:o.color.toArray()})
          }
          if(o.isHemisphereLight)frame.hemisphere={upper:o.color.toArray(),lower:o.groundColor.toArray(),power:o.intensity}
          if(o.isMesh)meshes.push(o)
        })
        for(const o of meshes){
          const g=o.geometry,A=g.attributes
          if(!A.position?.count||o.count===0)continue
          const list=Array.isArray(o.material)?g.groups.map(q=>[o.material[q.materialIndex],q]):[[o.material,g.drawRange]]
          for(const [m,bounds] of list){
            if(!m?.visible||m.opacity<=.001||m.name.startsWith('Track light ')||['Board shadows','Fan shadow','Commuter contact shadow','Desk reflections','Fibre dust'].includes(m.name))continue
            if(!frame.mats[m.id])frame.mats[m.id]=await material(m)
            const def={name:o.name||o.parent.name,id:o.id,geo:geometry(o,label),material:m.id,transform:o.matrixWorld.toArray(),
              first:bounds.start,count:Number.isFinite(bounds.count)?bounds.count:null}
            if(o.isInstancedMesh){
              def.instances=pack(o.instanceMatrix,16,o.count)
              if(o.instanceColor)def.ink=pack(o.instanceColor,3,o.count)
              if(A.skinInk&&A.hairInk){def.skin=pack(A.skinInk,3,o.count);def.hair=pack(A.hairInk,3,o.count)}
            }
            frame.objects.push(def)
          }
        }
        return [frame.objects.length,out.geos.length,out.textures.length,Math.round(offset/1048576)]
      }
      window.__flush=async()=>{
        const block=new Uint8Array(1536*1024)
        let used=0
        for(const array of chunks){
          let off=0
          while(off<array.byteLength){
            const amount=Math.min(array.byteLength-off,block.byteLength-used)
            block.set(array.subarray(off,off+amount),used)
            used+=amount;off+=amount
            if(used===block.byteLength){await window.__ccwrite(-1,encode(block));used=0}
          }
        }
        if(used)await window.__ccwrite(-1,encode(block.subarray(0,used)))
        return out
      }
    })
    const chosen=process.argv.slice(2)
    for(const [label,setup] of Object.entries(poses)){
      if(chosen.length&&!chosen.includes(label))continue
      await pose(label,setup)
      console.log(label,'[batches, geometry, textures, cumulative MiB]',await page.evaluate(label=>window.__capture(label),label))
    }
    const data=await page.evaluate(()=>window.__flush())
    await writeFile(root+'/world.json',JSON.stringify(data))
  }finally{await file.close()}
})
