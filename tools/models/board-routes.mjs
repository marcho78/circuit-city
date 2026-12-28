// Serve the project with npm run dev, then run npm run pack:routes. The
// generator also checks the optimized replay at every quality setting.
import {launch} from '../browser.mjs'
import {readFile,writeFile,rename} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {PORT=5180}=process.env
const file='src/world/board-routes.json',check=process.argv.includes('--check')
const browser=await launch('gl')
try{
  const page=await browser.newPage({viewport:{width:1024,height:640}})
  await page.routeWebSocket('**/*',()=>{})
  page.on('pageerror',e=>console.error(e.message))
  await page.goto('http://127.0.0.1:'+PORT+'/?qa&webgl')
  await page.waitForFunction(()=>window.circuit,null,{timeout:75000})
  const {record,stats}=await page.evaluate(async ()=>{
    const {world}=window.circuit
    const {routeArtwork}=await import('/src/world/etching.js')
    const record={},stats=[]
    for(const area of world.islands){
      const id=area.b.id
      for(const quality of ['high','medium','low']){
        const raw=routeArtwork(world,area,quality,null)
        record[id]??=raw.record
        const baked=routeArtwork(world,area,quality,record[id])
        if(!baked.stats.cached||baked.stats.searches!==0)throw Error('Uncached '+id)
        // Exact comparison of the entire display list, including passives,
        // lettering, drill holes, strokes and every point on every route.
        if(JSON.stringify(raw.paint.L)!==JSON.stringify(baked.paint.L))throw Error('Changed artwork for '+id)
        stats.push({id,quality,traces:raw.stats.traces,searches:raw.stats.searches})
      }
    }
    return {record,stats}
  })
  assert.deepEqual(Object.keys(record),['om','win','mac','dgx','halo','fsd','orbit'])
  assert.equal(stats.length,21)
  const data=JSON.stringify(record)+'\n'
  if(check)assert.equal(data,await readFile(file,'utf8'),'Board routes changed. Run npm run pack:routes.')
  else{
    await writeFile(file+'.partial',data)
    await rename(file+'.partial',file)
  }
  console.log(stats.filter(s=>s.quality==='high'))
  console.log('PASS',stats.length,'identical displays,',data.length,'bytes')
}finally{await browser.close()}
