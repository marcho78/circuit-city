import {root,poses,visit} from './visit.mjs'
import {writeFile} from 'node:fs/promises'
await visit(async(p,pose)=>{
 for(const [label,setup] of Object.entries(poses)){
   await pose(label,setup)
   const data=await p.evaluate(()=>{
     const {world:w}=window.circuit
     const mats={},geos={},types={},textures={},lights=[]
     let tris=0,meshes=0,ins=0,base=0,raw=0
     w.scene.traverseVisible(o=>{
       if(o.isLight)lights.push([o.type,o.intensity])
       if(!o.isMesh){types[o.type]=(types[o.type]||0)+1;return}
       const g=o.geometry,grp=o.material
       const k=g.id
       const geom={p:g.attributes.position?.count||0,t:(g.index?.count||g.attributes.position?.count||0)/3,skinned:!!o.isSkinnedMesh,groups:g.groups?.length||0}
       if(!geos[k]){base+=geom.t;raw+=geom.p*44+geom.t*12;geos[k]=geom}
       const n=o.isInstancedMesh?o.count:1
       tris+=n*geom.t;ins+=n;meshes++
       for(let m of Array.isArray(grp)?grp:[grp]){
         const texNames=[]
         for(let t of [m.map,m.emissiveMap,m.userData?.maskMap,m.bumpMap,m.roughnessMap]){
            if(!t)continue
            const img=t.image
            textures[t.id]=[t.name,img?.constructor?.name,img?.width,img?.height,t.flipY,t.colorSpace]
            texNames.push(t.id)
         }
         const a=mats[m.id]??={name:m.name,type:m.type,tri:0,obj:0,vCol:m.vertexColors,color:m.color?.toArray(),emissive:m.emissive?.toArray(),gain:m.emissiveIntensity,rough:m.roughness,metal:m.metalness,textures:texNames,op:m.opacity,trans:m.transparent}
         a.tri+=n*geom.t;a.obj++
       }
     })
     return {tris,base,raw,meshes,ins,g:Object.keys(geos).length,m:Object.keys(mats).length,tx:Object.keys(textures).length,types,lights,geos,textures,mats}
   })
   const {geos,textures,mats,...summary}=data
   await writeFile(root+'/'+label+'-inspect.json',JSON.stringify(data,null,1))
   console.log(summary)
 }
})
