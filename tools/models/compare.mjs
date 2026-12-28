// Run with Vite serving the project. All loader changes stay inside this tab.
// DISCRETE=1 node tools/models/compare.mjs --packed work/packing/models
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {launch} from '../browser.mjs'

const {values}=parseArgs({options:{
  packed:{type:'string'},out:{type:'string',default:'work/packing/report'},
  repeat:{type:'string',default:'9'}
}})
if(!values.packed)throw Error('Usage: compare.mjs --packed DIRECTORY [--out REPORT_DIRECTORY] [--repeat 9]')
const repeat=Number(values.repeat)
assert(Number.isSafeInteger(repeat)&&repeat>=0)
const out=resolve(values.out)
const original=fileURLToPath(new URL('../../art/claude/out/',import.meta.url))
const names=['tower','tram','station']
const viewport={width:1280,height:800}
const poses={
  platform:[[0,6.54,7.8],[0,15,-39],62,12],
  concourse:[[11.97,6.54,7.55],[1.78,7.57,.28],63,2.43],
  curve:[[478.66,12.3,6.7],[454.72,1.82,-6.9],52,11.84],
  facade:[[39,39,7],[0,36,-39],59,4],
  lobby:[[5,1.64,-20],[0,4,-35],68,1]
}
const files={source:{},packed:{}}
for(const name of names){
  files.source[name]=await readFile(join(original,name+'.glb'))
  files.packed[name]=await readFile(join(values.packed,name+'.glb'))
}
const report={viewport,bytes:{},poses:{}}
for(const name of names)report.bytes[name]={source:files.source[name].length,packed:files.packed[name].length}
await mkdir(out,{recursive:true})

// Measure parsing of preloaded bytes, including embedded PNG decode. Load one
// GLB at a time and alternate variant order. Exclude one warm-up per variant.
async function benchmark({names,repeat}){
  const {GLTFLoader,MeshoptDecoder}=window.__modelQA
  await MeshoptDecoder.ready
  const buffers={},loads={},variants=['source','packed']
  for(const variant of variants){
    buffers[variant]={}
    loads[variant]={}
    for(const name of names){
      buffers[variant][name]=await fetch('/__qa/'+variant+'/'+name+'.glb').then(r=>r.arrayBuffer())
      loads[variant][name]=[]
    }
  }
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  for(let run=0;run<=repeat;run++){
    for(const variant of run%2?variants.toReversed():variants)for(const name of names){
      const start=performance.now()
      const model=await loader.parseAsync(buffers[variant][name],'')
      const ms=performance.now()-start
      if(run)loads[variant][name].push(ms)
      const images=new Set()
      model.scene.traverse(o=>{
        if(!o.isMesh)return
        o.geometry.dispose()
        for(const value of Object.values(o.material))if(value?.isTexture){
          images.add(value.image)
          value.dispose()
        }
        o.material.dispose()
      })
      for(const image of images)image?.close?.()
    }
  }
  const result={}
  for(const name of names){
    const pair=result[name]={}
    for(const v of variants){
      const runs=loads[v][name].sort((a,b)=>a-b)
      pair[v]={medianMs:+runs[Math.floor(runs.length/2)].toFixed(2),runs:runs.map(n=>+n.toFixed(2))}
    }
  }
  return result
}

async function compare([a,b]){
  async function decode(src){
    const file=await fetch('data:image/png;base64,'+src).then(r=>r.blob())
    const img=await createImageBitmap(file)
    const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d')
    ctx.drawImage(img,0,0)
    img.close()
    return ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data
  }
  const before=await decode(a),after=await decode(b)
  if(before.length!==after.length)throw Error('Mismatched dimensions')
  let changed=0,over2=0,over16=0,peak=0,error=0,lit=0
  for(let i=0;i<before.length;i+=4){
    let delta=0
    for(let c=i;c<i+3;c++){
      const d=Math.abs(before[c]-after[c])
      error+=d*d
      delta=Math.max(delta,d)
    }
    if(before[i]||before[i+1]||before[i+2])lit++
    if(delta)changed++
    if(delta>2)over2++
    if(delta>16)over16++
    peak=Math.max(peak,delta)
  }
  const pixels=before.length/4
  if(lit<pixels*.05)throw Error('Empty source frame')
  return {pixels,changed,over2,over16,peak,rmse:+Math.sqrt(error/(pixels*3)).toFixed(5)}
}

const browser=await launch(process.env.GPU||'gl')
const frames={}
try{
  for(const variant of ['source','packed']){
    const page=await browser.newPage({viewport})
    await page.routeWebSocket('**',()=>{})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('fallback model'))errors.push(m.text())})
    // Intercept the transformed Vite module, leaving the runtime and the
    // original Blender exports untouched. Use the decoder shipped by Three.
    await page.route('**/src/world/models.js*',async route=>{
      const response=await route.fetch()
      let body=await response.text()
      assert(body.includes('new GLTFLoader()'))
      if(!body.includes('.setMeshoptDecoder(')){
        body=body.replace('new GLTFLoader()','new GLTFLoader().setMeshoptDecoder(QADecoder)')
      }
      body+="\nimport {MeshoptDecoder as QADecoder} from '/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'\n"
      body+="window.__modelQA={GLTFLoader,MeshoptDecoder:QADecoder}\n"
      await route.fulfill({response,body})
    })
    const hits=new Set()
    await page.route(/\/(?:art\/claude\/out|models|__qa\/(?:source|packed))\/(?:station|tower|tram)\.glb(?:\?.*)?$/,route=>{
      const path=new URL(route.request().url()).pathname
      const name=path.split('/').at(-1).slice(0,-4)
      const qa=path.startsWith('/__qa/')
      if(!qa)hits.add(name)
      const body=files[qa?path.split('/')[2]:variant][name]
      return route.fulfill({body,contentType:'model/gltf-binary'})
    })
    const port=process.env.PORT||5180
    await page.goto('http://127.0.0.1:'+port+'/?qa&webgl&q=high&draft=tower,tram,station')
    try{
      await page.waitForFunction(()=>!!window.circuit,null,{timeout:45000})
    }catch(e){throw Error([e.message,...errors].join('\n'))}
    assert.equal(hits.size,3,'GLB requests were not intercepted')
    const loaded=await page.evaluate(()=>{
      const {world}=window.circuit
      const modelCounts=Object.fromEntries(Object.entries(world.heroModels||{}).map(([name,list])=>[name,list.length]))
      let skinned=0
      for(const t of world.heroModels?.tram||[])t.traverse(o=>{if(o.isSkinnedMesh)skinned++})
      return {modelCounts,skinned,backend:world.renderer.backend.constructor.name}
    })
    assert.deepEqual(loaded.modelCounts,{tower:1,tram:4,station:1},errors.join('\n'))
    assert(loaded.skinned>0,'Expected articulated tram geometry')
    report[variant]=loaded
    console.log(variant,loaded)
    for(const [name,pose] of Object.entries(poses)){
      await page.evaluate(async setup=>{
        for(let i=0;i<3;i++){
          await new Promise(r=>requestAnimationFrame(r))
          window.circuit.pose(...setup)
        }
      },pose)
      const frame=await page.screenshot({path:join(out,variant+'-'+name+'.png')})
      if(variant==='source')frames[name]=frame
      else{
        const metrics=await page.evaluate(compare,[frames[name].toString('base64'),frame.toString('base64')])
        report.poses[name]=metrics
        console.log(name,metrics)
      }
    }
    if(variant==='packed'&&repeat){
      report.parse=await page.evaluate(benchmark,{names,repeat})
      for(const [name,{source,packed}] of Object.entries(report.parse)){
        console.log(name,'median parse ms',source.medianMs,'->',packed.medianMs)
      }
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
}finally{await browser.close()}
