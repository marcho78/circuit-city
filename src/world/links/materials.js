import * as T from 'three/webgpu'
import {mix,positionWorld,smoothstep,uniform,uv,vec3} from 'three/tsl'
import {mat,raw,texture,canvas,TAU} from '../../render/parts.js'
import {boards,allBoards,fsdBoard,orbitBoard,random} from '../layout.js'
import {roadFinish} from './gold.js'

export const ivory='#f2e8d4',brass='#e4b170',bronze='#9e5b37',graphite='#141f29',amber='#ffb75c'
export const steel='#a6b7c6',nickel='#d9dfdf',gold='#fab565'
const names=['OMARCHY','WINDOWS','MAC','DGX','AMD HALO','AUTONOMY BAY','STARLINK PORT']
const printRows=Math.ceil(allBoards.length/2)
const stations=[...boards,fsdBoard,boards[0],orbitBoard,fsdBoard]
export const paintUV=(i,u,v)=>[(i%2+u)*.5,1-(Math.floor(i/2)+1-v)/printRows]
export function signUV(station,road,right,u,v){
  const row=road?boards.length+(station===0?1:0):station===5?7:station
  return [(right?.506:.006)+u*.487,1-(row+.009+(1-v)*.982)/stations.length]
}

function repeat(c,srgb=true,aniso=8){
  const map=texture(c,srgb,aniso)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Eight large, replaceable anti-slip panels. The recessed screw heads,
// roller marks and fine ridges are drawn at walking scale.
function walkway(){
  const rng=random(17182),w=1536,h=512
  const c=canvas(w,h,(c,w,h)=>{
    const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
    fill(0,0,w,h,'#0a131e')
    const pw=w/4,ph=h/2
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const y=j*ph,x=i*pw
      const g=c.createLinearGradient(x,y,x+pw,y+ph)
      g.addColorStop(0,'#333e4d');g.addColorStop(.43,i%2?'#48535d':'#414c55');g.addColorStop(.94,'#2e3845')
      c.beginPath();c.roundRect(x+2,y+2,pw-4,ph-4,9)
      c.fillStyle=g;c.fill()
      c.strokeStyle='#75859474';c.lineWidth=1.22;c.stroke()
      fill(x+3,y+6,2.4,ph-12,'#66788658')
      fill(x+pw-6,y+12,2.1,ph-24,'#141a285c')
      for(let a=0;a<39;a++)for(let b=0;b<22;b++){
        const u=x+24+a*8.8,v=y+27+b*9.7
        fill(u,v,5.2,2,'#0e182346')
        fill(u,v+2,5.2,.94,'#c0d4e546')
      }
      for(const x0 of [x+11,x+pw-11])for(const y0 of [y+14,y+ph-14]){
        c.beginPath();c.arc(x0,y0,4.5,0,TAU)
        c.strokeStyle='#909eaa';c.lineWidth=1.4;c.stroke()
        c.fillStyle='#1a222c';c.fill()
        fill(x0-2,y0-.79,4,1.5,'#83888a')
      }
    }
    for(let j=0;j<90000;j++){
      fill(rng()*w,rng()*h,rng()*3,1,rng()>.43?'#faf6ed11':'#02071024')
    }
    for(let i=0;i<190;i++)fill(rng()*w,rng()*h,142*rng(),.73,'#cfb09718')
    // Enamel edge lines and a subtle pool of light below the handrail.
    for(const dir of [0,1]) {
      const y=dir?h:0,s=dir?-1:1
      const g=c.createLinearGradient(0,y,0,y+s*96)
      g.addColorStop(0,'#e68b3268');g.addColorStop(1,'#e98c3400')
      fill(0,y,w,s*96,g)
      fill(0,y+s*14,w,s*2.8,'#dfae6a')
      fill(0,y+s*25,w,s*1.8,'#d2d3c3a4')
      for(let i=0;i<24;i++) {
        fill(i*64+4,y+s*17,4.5,s*5.1,'#dfe4d4')
        fill(i*64+12,y+s*17,4.5,s*5.1,'#dfe4d4')
      }
    }
  })
  const map=repeat(c)
  const relief=repeat(canvas(384,128,(ctx,w,h)=>{
    ctx.fillStyle='#bbb';ctx.fillRect(0,0,w,h)
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      ctx.fillStyle='#606060'
      ctx.fillRect(i*96,0,1.7,h);ctx.fillRect(0,j*64,w,1.5)
      ctx.fillStyle='#dedede'
      for(let a=0;a<39;a++)for(let b=0;b<22;b++)ctx.fillRect(i*96+6+a*2.2,j*64+6.75+b*2.425,1.35,1)
    }
  }),false,4)
  return mat('Flex · etched walkway',{map,roughnessMap:relief,bumpMap:relief,bumpScale:.014,rough:.73,metal:.28,vertexColors:true})
}
function amberFilm(){
  const rng=random(612)
  const map=repeat(canvas(1024,256,(ctx,w,h)=>{
    const bands=ctx.createLinearGradient(0,0,0,h)
    for(const [p,c] of [[0,'#ae531f'],[.19,'#ef8b34'],[.62,'#b85c1c'],[1,'#ffc769']])bands.addColorStop(p,c)
    ctx.fillStyle=bands;ctx.fillRect(0,0,w,h)
    for(let j=0;j<16;j++){
      ctx.fillStyle=j%3===0?'#5e301b81':'#ffa3244c'
      ctx.fillRect(0,16*j,w,4)
      ctx.fillStyle='#ffda86b6';ctx.fillRect(0,16*j+6,w,1.66)
    }
    for(let i=0;i<2400;i++){
      ctx.fillStyle=rng()>.5?'#ffecb014':'#5b18091c'
      ctx.fillRect(rng()*w,rng()*h,rng()*76,1)
    }
  }))
  return mat('Flex · amber polyimide',{map,metal:.39,rough:.28,emissive:'#d67739',emissiveMap:map,emissiveIntensity:.11,vertexColors:true})
}
function packets(world){
  const m=new T.MeshBasicNodeMaterial({name:'Flex · running signals',side:T.DoubleSide})
  const time=world.signalTime??=uniform(0),wave=world.wave
  // Each lane has its own direction, delay and velocity. The shared simulation
  // clock makes movement repeatable when seeking through the film.
  const golden=smoothstep(11,12,uv().y)
  const lane=uv().y.sub(golden.mul(16))
  const d=uv().x.sub(time.mul(lane.mul(.64).add(9.85))).add(lane.mul(6.8))
  const cycle=d.div(26.2).fract()
  const peak=cycle.sub(.76).abs()
  const head=smoothstep(0,.031,peak).oneMinus()
  const tail=smoothstep(.46,.76,cycle).mul(smoothstep(.754,.786,cycle).oneMinus())
  const repeat=smoothstep(0,.013,cycle.sub(.838).abs()).oneMinus()
  const dist=positionWorld.sub(wave.origin).mul(vec3(1,.7,1)).length()
  const t=smoothstep(-3,3,wave.radius.sub(dist))
  const copper=mix(vec3(1,.46,.07),mix(wave.back,wave.amber,t),.41)
  const band=mix(mix(wave.previous,wave.next,t),copper,golden)
  m.colorNode=band.mul(head.mul(2.54).add(tail.mul(1.86)).add(repeat.mul(1.25)).add(.47)).add(vec3(1,.85,.62).mul(head).mul(.73))
  return m
}
function graphics() {
  // The tram and Gold Loop each have an Omarchy terminus.
  const w=2048,h=256*stations.length
  const c=canvas(w,h,(c,w,h)=>{
    const cw=w/2,ch=h/stations.length
    c.textAlign='left';c.textBaseline='middle'
    for(let i=0;i<stations.length;i++)for(const dir of [-1,1]){
      const station=stations[i]
      c.save();c.translate(dir>0?cw:0,i*ch)
      c.fillStyle='#101d28';c.fillRect(0,0,cw,ch)
      c.fillStyle=station.light;c.fillRect(18,13,cw-36,6)
      c.font='500 90px "IBM Plex Mono",monospace'
      c.fillText(station.zone,32,130)
      c.fillRect(180,53,2,154)
      c.fillStyle='#f9f2df';c.font='600 76px "Space Grotesk",sans-serif'
      c.fillText(station.station,211,111,619)
      c.font='500 30px "IBM Plex Mono",monospace';c.fillStyle=amber
      const line=i<boards.length?'01   /   AMBER LINE':i<6?'GOLD LOOP':'ORBITAL WALK'
      c.fillText(line+'    ·    '+station.name.toUpperCase(),214,188,611)
      c.lineWidth=14;c.lineCap='round';c.lineJoin='round';c.strokeStyle=station.light
      c.beginPath();c.moveTo(924-dir*48,129);c.lineTo(924+dir*48,129)
      c.moveTo(924,78);c.lineTo(924+dir*48,129);c.lineTo(924,180);c.stroke()
      c.restore()
    }
  })
  return raw('Flex · platform directions','#fff',1.46,{map:texture(c,true,8)})
}
function overview(links){
  // Left and right are reversed when reading from the opposite handrail.
  const w=768,h=160
  const c=canvas(w*2,h*links.length,ctx=>{
    ctx.textBaseline='middle'
    for(const [i,link] of links.entries())for(const reverse of [0,1]){
      ctx.save();ctx.translate(w*reverse,h*i)
      ctx.fillStyle='#0f1b25';ctx.fillRect(0,0,w,h)
      ctx.textAlign='center';ctx.fillStyle=ivory
      ctx.font='600 23px "Space Grotesk",sans-serif'
      ctx.fillText('YOU ARE HERE',384,39,139)
      ctx.font='500 21px "IBM Plex Mono",monospace';ctx.fillStyle=amber
      ctx.fillText((link.road?'GOLD LOOP ':'BRIDGE ')+(link.code||String(i+1).padStart(2,'0')),384,124)
      const dot=(x,r,col)=>{
        ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,80,r,0,TAU);ctx.fill()
      }
      for(const dir of [-1,1]){
        const id=(reverse?-dir:dir)>0?link.end:link.start
        const station=allBoards[id],x=384+dir*318
        ctx.textAlign=dir<0?'left':'right'
        ctx.font='600 36px "Space Grotesk",sans-serif'
        ctx.fillStyle=station.light
        ctx.fillText(station.zone+'  '+names[id],x+5*dir,39,203)
        ctx.fillRect(x,77,-dir*309,6)
        for(let j=1;j<5;j++)ctx.fillRect(384+j*63*dir,73,2,14)
        dot(x,10,station.light);dot(x,5,'#091824')
        ctx.fillStyle=ivory;ctx.font='500 24px "IBM Plex Mono",monospace'
        ctx.fillText((link.to-link.from)/2+' m',x+5*dir,124)
        ctx.beginPath();ctx.moveTo(x+dir*38,80)
        ctx.lineTo(x+dir*20,67);ctx.lineTo(x+dir*20,93);ctx.fill()
      }
      dot(384,20,amber);dot(384,13,'#0d1720');dot(384,7,'#fff')
      ctx.restore()
    }
  })
  return raw('Flex · bridge map','#fff',1.34,{map:texture(c,true,8)})
}

function badges(){
  const map=texture(canvas(1024,224,ctx=>{
    for(const [i,code] of ['05A','05B','07','08'].entries()){
      ctx.save();ctx.translate(i%2*512,Math.floor(i/2)*112)
      const accent=i<2?'#ff925d':gold
      ctx.fillStyle='#19222a';ctx.fillRect(0,0,512,112)
      ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.font='500 43px "IBM Plex Mono",monospace'
      ctx.fillStyle=ivory;ctx.fillText('J'+code,256,55)
      for(const side of [-1,1]){
        ctx.save();ctx.translate(256,56);ctx.scale(side,1)
        for(let j=-1;j<=1;j++){
          ctx.strokeStyle=j===0?accent:'#ac865b'
          ctx.lineWidth=j===0?8:4
          ctx.beginPath();ctx.moveTo(78,j*12);ctx.lineTo(102,j*12)
          ctx.lineTo(121,j*28);ctx.lineTo(213,j*28);ctx.stroke()
          ctx.fillStyle=accent;ctx.beginPath();ctx.arc(218,j*28,5,0,TAU);ctx.fill()
        }
        ctx.restore()
      }
      ctx.restore()
    }
  }),true,4)
  return raw('Flex · etched jumper codes','#fff',.96,{map})
}

function tactile(){
  const c=canvas(1024,128,(ctx,w,h)=>{
    const fill=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
    fill(0,0,w,h,'#1c2730')
    fill(0,6,w,116,'#c18338');fill(0,12,w,4,'#efc77e');fill(0,111,w,3,'#735129')
    for(let j=0;j<4;j++)for(let i=0;i<43;i++){
      const x=(i+.5)*w/43,y=29+j*24
      ctx.fillStyle='#754426';ctx.beginPath();ctx.arc(x,y,7.7,0,TAU);ctx.fill()
      ctx.fillStyle='#e79d42';ctx.beginPath();ctx.arc(x,y-2,6.8,0,TAU);ctx.fill()
      ctx.fillStyle='#f6cf8f';ctx.beginPath();ctx.arc(x,y-3,4.42,0,TAU);ctx.fill()
    }
    fill(w-3,0,3,h,'#593f26')
  })
  const map=repeat(c)
  return mat('Flex · tactile line',{map,metal:.15,rough:.74,bumpMap:map,bumpScale:.009,vertexColors:true})
}

function directionPaint(){
  // Printed enamel on the paving. A compact station ID remains legible
  // when viewed from a shallow angle along the right-hand walking lane.
  const c=canvas(1024,512*printRows,(ctx,w,h)=>{
    const rng=random(1985)
    for(let i=0;i<allBoards.length;i++){
      const station=allBoards[i]
      ctx.save();ctx.translate((i%2)*512,Math.floor(i/2)*512)
      ctx.fillStyle='#e9e5d8';ctx.textBaseline='middle';ctx.textAlign='center'
      ctx.font='600 75px "Space Grotesk",sans-serif'
      ctx.fillText(names[i],260,403,428)
      ctx.fillStyle=station.light
      ctx.beginPath();ctx.moveTo(256,36);ctx.lineTo(351,147);ctx.lineTo(301,147)
      ctx.lineTo(301,229);ctx.lineTo(211,229);ctx.lineTo(211,147);ctx.lineTo(161,147);ctx.fill()
      ctx.fillStyle='#efbd74';ctx.font='500 68px "IBM Plex Mono",monospace'
      ctx.fillText(station.zone,256,308)
      for(const sign of [-1,1]){
        ctx.fillRect(256+sign*73,303,sign*84,6)
        ctx.fillRect(256+sign*87,317,sign*70,3)
      }
      ctx.restore()
    }
    ctx.globalCompositeOperation='destination-out'
    for(let i=0;i<12000;i++)ctx.fillRect(rng()*w,rng()*h,.4+3*rng(),.9)
  })
  const map=texture(c,true,8)
  return mat('Flex · direction stencils',{map,rough:.65,metal:.12,alphaTest:.45,emissive:'#e3e6ea',emissiveMap:map,emissiveIntensity:.36})
}

function contactPlate(){
  const c=canvas(512,128,(ctx,w,h)=>{
    const rng=random(1982)
    const g=ctx.createLinearGradient(0,0,0,h)
    for(const [p,c] of [[0,'#a47648'],[.073,'#ffdc90'],[.13,'#cc9151'],[.2,'#ebb463'],[.85,'#f4c17b'],[.94,'#cf8c56'],[1,'#ffe2b5']])g.addColorStop(p,c)
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
    for(let j=0;j<780;j++){
      ctx.fillStyle=rng()>.36?'#c56f251c':'#fff4b61f'
      ctx.fillRect(rng()*w,rng()*h,rng()*191,.94)
    }
    for(const v of [24,104]){
      ctx.fillStyle='#ffeebb';ctx.fillRect(4,v,w-8,2)
      ctx.fillStyle='#b58551';ctx.fillRect(4,v+2,w-8,1.6)
    }
    for(const x of [42,462]){
      ctx.fillStyle='#976138';ctx.beginPath();ctx.arc(x,64,15,0,TAU);ctx.fill()
      ctx.fillStyle='#f0ca82';ctx.beginPath();ctx.arc(x,62,9,0,TAU);ctx.fill()
      ctx.fillStyle='#493225';ctx.beginPath();ctx.arc(x,61,5,0,TAU);ctx.fill()
    }
  })
  return mat('Flex · rolled contacts',{map:texture(c,true,8),rough:.306,metal:.67,vertexColors:true})
}

export function finishes(world,links){
  return {
    path:walkway(),film:amberFilm(),pulse:packets(world),sign:graphics(),tactile:tactile(),
    print:directionPaint(),pad:contactPlate(),map:overview(links),road:roadFinish(),badge:badges(),
    nickel:mat('Flex · bead blasted nickel',{metal:.69,rough:.267,vertexColors:true}),
    brass:mat('Flex · plated copper',{metal:.78,rough:.237,vertexColors:true}),
    rubber:mat('Flex · elastomer',{rough:.66,metal:.16,vertexColors:true}),
    lens:mat('Flex · conductive glazing',{rough:.133,metal:.36,transparent:true,opacity:.26,depthWrite:false,vertexColors:true,side:T.DoubleSide,forceSinglePass:true}),
    light:raw('Flex · warm line lights','#fff',2.15,{vertexColors:true,side:T.DoubleSide})
  }
}
