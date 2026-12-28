// Capture a reproducible walk in the actual game. Playback controls are the
// ordinary keyboard commands and the same orbit and zoom methods as the mouse.
// OfflineAudioContext advances in lockstep with the browser for slow captures.
import {launch} from '../browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const {PORT=5180,OUT='work/explore/walk',WIDTH=1920,FPS=30,STRIDE=1,
  OUTPUT='renders/circuit-city-walkthrough.mp4'}=process.env
const fps=Number(FPS),seconds=33,n=seconds*fps,stride=Number(STRIDE)
const browser=await launch('gl')
await mkdir(OUT,{recursive:true})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:+WIDTH,height:WIDTH*9/16}})
  const origin=new Date('2026-01-01T18:00:00Z')
  await page.clock.install({time:origin})
  await page.routeWebSocket('**/*',()=>{})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
  await page.addInitScript(seconds=>{
    // With an offline renderer the radio's stream has to be a decoded buffer.
    // The game still supplies the master, buses, levels, panning and filters.
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){
        super(2,48000*seconds,48000)
        window.sessionAudio=this
        this.loaded=0
      }
      async decodeAudioData(data){
        const sound=await super.decodeAudioData(data)
        this.loaded++
        return sound
      }
      createMediaElementSource(media){
        const source=this.createBufferSource()
        media.play=async()=>{}
        fetch(media.src).then(r=>r.arrayBuffer()).then(d=>this.decodeAudioData(d)).then(sample=>{
          source.buffer=sample
          source.start()
        })
        return source
      }
    }
  },seconds)
  await page.goto('http://127.0.0.1:'+PORT+'/?qa&webgl')
  await page.waitForFunction(()=>window.circuit,{},{timeout:70000})
  await page.evaluate(()=>{
    const {world,game}=circuit
    window.game=game
    game.command('home')
    game.frame(0)
    game.command('enter')
    game.frame(0)
  })
  await page.waitForFunction(()=>sessionAudio.loaded===10)
  // A slow readback must not make the in-game notices disappear early.
  await page.clock.pauseAt(new Date(+origin+120000))
  await page.evaluate(async ({fps,n})=>{
    const ctx=sessionAudio
    const step=i=>{
      const ready=ctx.suspend(i/fps)
      if(i===1)window.mix=ctx.startRendering()
      else ctx.resume()
      return ready
    }
    await step(1)
    const held=new Set()
    const key=(code,down)=>{
      if(held.has(code)===down)return
      if(down)held.add(code)
      else held.delete(code)
      document.querySelector('#view').dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}))
    }
    const smooth=(a,b,t)=>{
      const q=Math.max(0,Math.min(1,(t-a)/(b-a)))
      return q*q*(3-2*q)
    }
    let zoom=1
    window.advance=async i=>{
      if(i>0){
        const t=i/fps
        const g=game
        if(g.mode==='walk'){
          const ramp=(a,b)=>smooth(a,b,t)
          const yaw=Math.PI*(ramp(13,18.36)+ramp(27.05,31.78))
          const pitch=.25-.105*ramp(13.7,17.1)-.238*ramp(18.63,20.9)+.185*ramp(24.1,26.3)+.12*ramp(27.2,31.72)
          g.pilot.turn(yaw-g.pilot.yaw,pitch-g.pilot.pitch)
          const distance=1-.115*ramp(13.05,15.3)+.165*ramp(17.5,19.9)
          g.zoom(distance/zoom)
          zoom=distance
          key('KeyW',t>=18.47&&t<26.77)
          key('KeyX',t>=18.47&&t<19.32)
          key('ShiftLeft',t>=19.63&&t<23.8)
          key('KeyA',t>=26.32&&t<26.6)
          key('KeyB',i===Math.round(22.4*fps)||i===Math.round(25.05*fps))
        }
        g.frame(1/fps)
        if(i+1<n)await step(i+1)
      }
      const {world:w,pilot:p}=game
      return {i,mode:game.mode,third:game.settings.third,visible:w.avatar.root.visible,
        x:p.x,z:p.z,y:p.floor,camera:w.camera.position.toArray()}
    }
    window.finishMix=async()=>{
      await ctx.resume()
      const audio=await window.mix
      const l=audio.getChannelData(0),r=audio.getChannelData(1)
      const pcm=new Float32Array(2*audio.length)
      for(let i=0;i<audio.length;i++){
        pcm[i*2]=l[i]
        pcm[2*i+1]=r[i]
      }
      const reader=new FileReader()
      return new Promise(resolve=>{
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob([pcm]))
      })
    }
  },{fps,n})
  const path=[]
  const cdp=await page.context().newCDPSession(page)
  for(let i=0;i<n;i++){
    if(i>0)await page.clock.fastForward(Math.round(1000*i/fps)-Math.round(1000*(i-1)/fps))
    const frame=await page.evaluate(i=>advance(i),i)
    path.push(frame)
    if(i%stride===0){
      const file=OUT+'/'+String(i).padStart(5,'0')+'.png'
      // The HUD and the GPU surface are separate layers. Read the lossless
      // composited frame, leaving video compression to the final encode.
      const {data}=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,optimizeForSpeed:true})
      await writeFile(file,Buffer.from(data,'base64'))
    }
    if(i%fps===0)console.log(i/fps,frame.mode,frame.visible,frame.x.toFixed(2),frame.z.toFixed(2))
  }
  await writeFile(OUT+'/path.json',JSON.stringify(path))
  await writeFile(OUT+'/mix.f32',Buffer.from(await page.evaluate(()=>finishMix()),'base64'))
  assert.deepEqual(errors,[])
  assert.ok(path[13*fps].visible&&!path[24*fps].visible&&path.at(-1).visible)
  assert.ok(path.at(-1).z>38)
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
if(stride===1){
  const args=['-v','error','-y','-framerate',fps,'-i',OUT+'/%05d.png',
    '-f','f32le','-ar','48000','-ac','2','-i',OUT+'/mix.f32',
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,fade=in:duration=0.35,fade=out:start_time=32.25:duration=0.75',
    '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-af','afade=t=out:st=31.85:d=1.15','-c:v','libx264','-preset','medium','-crf','15.5',
    '-c:a','aac','-b:a','224k','-movflags','+faststart',
    '-metadata','title=Circuit City — A walk through Omarchy Central',OUTPUT]
  assert.equal(spawnSync('ffmpeg',args,{stdio:'inherit'}).status,0)
  console.log(OUTPUT)
}
