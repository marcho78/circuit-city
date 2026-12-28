import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {localPlayer} from '../tools/release/play.mjs'

test('the portable player serves local assets, captions and exact seek ranges',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'circuit-player-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  await mkdir(join(dir,'film'))
  await mkdir(join(dir,'audio'))
  await mkdir(join(dir,'api/studio'),{recursive:true})
  await writeFile(join(dir,'api/studio/status.json'),'{"aiConfigured":false}')
  await writeFile(join(dir,'index.html'),'Circuit City')
  await writeFile(join(dir,'audio','station.webm'),'hum')
  await writeFile(join(dir,'audio','city-radio.mp3'),'0123456789')
  await writeFile(join(dir,'audio','footsteps.wav'),'shoe')
  await writeFile(join(dir,'film','en.vtt'),'WEBVTT\n')
  await writeFile(join(dir,'film','circuit-city.webm'),'0123456789')
  const server=localPlayer(dir)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const read=(path,options)=>fetch('http://127.0.0.1:'+server.address().port+path,options)
  assert.equal(await (await read('/?webgl')).text(),'Circuit City')
  assert.equal((await (await read('/api/studio/status')).json()).aiConfigured,false)
  const status=await read('/api/studio/status.json')
  assert.equal(status.headers.get('content-type'),'application/json')
  assert.equal((await status.json()).aiConfigured,false)
  assert.equal((await read('/api/studio/palette',{method:'POST'})).status,405)
  assert.equal((await read('/play.mjs')).status,404)
  assert.equal((await read('/audio/station.webm')).headers.get('content-type'),'audio/webm')
  assert.equal((await read('/audio/footsteps.wav')).headers.get('content-type'),'audio/wav')
  const song=await read('/audio/city-radio.mp3',{headers:{Range:'bytes=6-'}})
  assert.equal(song.status,206)
  assert.equal(song.headers.get('content-type'),'audio/mpeg')
  assert.equal(await song.text(),'6789')
  assert.match((await read('/film/en.vtt')).headers.get('content-type'),/^text\/vtt/)
  const movie='/film/circuit-city.webm'
  const head=await read(movie,{method:'HEAD'})
  assert.equal(head.headers.get('content-length'),'10')
  assert.equal(head.headers.get('accept-ranges'),'bytes')
  assert.equal(head.headers.get('content-type'),'video/webm')
  assert.equal(await head.text(),'')
  for(const [range,part,body] of [
    ['0-','0-9','0123456789'],['0-3','0-3','0123'],['5-7','5-7','567'],
    ['8-99','8-9','89'],['-3','7-9','789'],['-100','0-9','0123456789'],
  ]){
    const r=await read(movie,{headers:{Range:'bytes='+range}})
    assert.equal(r.status,206)
    assert.equal(r.headers.get('content-range'),'bytes '+part+'/10')
    assert.equal(await r.text(),body)
  }
  for(const range of ['10-','-0','-','50-55','8-1']){
    const r=await read(movie,{headers:{Range:'bytes='+range}})
    assert.equal(r.status,416)
    assert.equal(r.headers.get('content-range'),'bytes */10')
  }
})
