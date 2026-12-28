// Exercise the upload ZIP with no application server and no outbound requests.
// Every response (including the status declaration) must be a file in the ZIP.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {strFromU8,unzipSync} from 'fflate'
import {launch} from '../browser.mjs'

const {OUT='work/release/static',GPU='gl',PREFIX='/gallery/circuit-city/'}=process.env
const site=unzipSync(await readFile('renders/circuit-city-static.zip'))
assert.ok(site['index.html'])
assert.equal(JSON.parse(strFromU8(site['api/studio/status.json'])).aiConfigured,false)
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.woff':'font/woff','.woff2':'font/woff2','.glb':'model/gltf-binary','.webp':'image/webp',
  '.mp3':'audio/mpeg','.webm':'audio/webm','.wav':'audio/wav','.json':'application/json','.vtt':'text/vtt'}
const errors=[],served=new Set()
const server=createServer((req,res)=>{
  const path=req.url.split('?')[0]
  const key=path.slice(PREFIX.length)||'index.html'
  if(!path.startsWith(PREFIX)||req.method!=='GET'||!Object.hasOwn(site,key)){
    errors.push([req.method,path])
    return res.writeHead(404).end()
  }
  served.add(key)
  const body=site[key]
  return res.writeHead(200,{'Content-Type':types[extname(key)]||'application/octet-stream',
    'Content-Length':body.length,'X-Content-Type-Options':'nosniff'}).end(body)
})
await mkdir(OUT,{recursive:true})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+PREFIX
const browser=await launch(GPU)
try{
  // Observe actual cold requests without routing, which disables Chromium's
  // HTTP cache. Phones should request only the portrait loading image.
  for(const [width,height,name] of [[1440,900,'launch'],[390,844,'launch-mobile']]){
    const splash=await browser.newPage({viewport:{width,height}})
    const images=[]
    splash.on('request',r=>{
      if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push([r.method(),r.url()])
      if(r.url().includes('/sky/launch'))images.push(r.url())
    })
    try{
      const shot=splash.waitForResponse(base+'sky/'+name+'.webp',{timeout:12000})
      await splash.goto(base,{waitUntil:'commit'})
      const res=await shot
      assert.equal(res.status(),200)
      await res.finished()
      await splash.locator('#boot').waitFor({state:'visible'})
      await splash.screenshot({path:OUT+'/'+name+'.png'})
      assert.deepEqual(images,[base+'sky/'+name+'.webp'])
    }finally{await splash.close()}
  }
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}})
  const cmd=id=>page.locator('button[data-cmd="'+id+'"]:visible').first().click()
  const stage=id=>page.waitForSelector('#hud[data-mode="'+id+'"]',{timeout:65000})
  await page.route(/^https?:/,route=>{
    const req=route.request()
    if(req.url().startsWith(base))return route.continue()
    errors.push([req.method(),req.url()])
    return route.abort()
  })
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await stage('home')
  assert.ok(await page.evaluate(async()=>{
    const faces=await document.fonts.load('400 36px "Omarchy Emblem"','\ue900')
    return faces.length>0&&faces.every(f=>f.status==='loaded')
  }))
  await cmd('enter');await stage('dive');await cmd('skip');await stage('walk')
  await page.waitForTimeout(800)
  const status=page.waitForResponse(base+'api/studio/status.json')
  await page.keyboard.press('t')
  assert.equal((await (await status).json()).aiConfigured,false)
  await page.getByText('LOCAL ONLY',{exact:true}).waitFor()
  assert.equal(await page.isChecked('[data-ccs-ai-optin]'),false)
  for(const k of ['Night','Daylight']){
    await page.getByRole('button',{name:k,exact:true}).click()
    await page.click('[data-ccs-capture]')
    await page.waitForSelector('[data-ccs-approve]')
    await page.screenshot({path:OUT+'/'+k+'-review.png'})
    await page.click('[data-ccs-approve]')
    const next=page.waitForEvent('download')
    await page.click('[data-ccs-download-zip]')
    const file=await next
    const name=OUT+'/'+k+'.zip'
    await file.saveAs(name)
    const theme=unzipSync(await readFile(name))
    const find=suffix=>theme[Object.keys(theme).find(path=>path.endsWith(suffix))]
    const colors=strFromU8(find('/colors.toml'))
    const wall=find('.jpg')
    assert.ok(colors.includes('accent')&&colors.match(/#[\da-f]{6}/ig)?.length>12)
    assert.ok(wall.length>15000)
    assert.deepEqual(Array.from(wall.subarray(0,3)),[255,216,255])
    console.log(k,file.suggestedFilename(),colors.match(/accent\s*=.+/i)?.[0],wall.length,'bytes of wallpaper')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(920)
    if(k==='Night')await page.keyboard.press('t')
  }
  for(const file of ['models/cab.glb','models/station.glb','models/tower.glb','models/tram.glb',
    'audio/city-radio.mp3','audio/footsteps.wav','api/studio/status.json'])assert.ok(served.has(file),file)
  assert.deepEqual(errors,[])
  const result={path:PREFIX,errors,files:[...served].sort()}
  await writeFile(OUT+'/requests.json',JSON.stringify(result,null,2))
  console.log('PASS',PREFIX,served.size,'static files, both themes exported, no external requests or POST')
}finally{
  if(errors.length)console.error(errors.slice(0,8))
  await browser.close();server.close()
}
