import * as T from 'three/webgpu'
import {uv,texture as sample,uniform,vec2,vec3,mix,smoothstep,max,sin} from 'three/tsl'
import {mat,raw,canvas,texture,TAU} from '../../../render/parts.js'
import {random} from '../../layout.js'

function repeating(image,srgb=true){
  const map=texture(image,srgb,6)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

function aluminium(){
  const rng=random(81001)
  return repeating(canvas(384,192,(c,w,h)=>{
    for(let j=0;j<h;j++){
      const level=125+Math.floor(95*rng())
      c.fillStyle='rgb('+level+','+level+','+level+')';c.fillRect(0,j,w,1)
      for(let i=0;i<5;i++){
        c.fillStyle=rng()<.5?'#fff2':'#1112'
        c.fillRect(w*rng(),j,48*rng(),.64)
      }
    }
  }),false)
}

// Copper bus bars, clipped cells, capillary conductors and tiny service dots.
function photovoltaics(){
  const rng=random(20262)
  const map=repeating(canvas(1024,768,(c,w,h)=>{
    c.fillStyle='#060e19';c.fillRect(0,0,w,h)
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      const x=w*i/12,y=j*96
      c.save();c.translate(x,y)
      const g=c.createLinearGradient(0,4,79,92)
      g.addColorStop(0,rng()<.5?'#1e406e':'#0f2d53');g.addColorStop(1,rng()<.5?'#112548':'#23295b')
      c.fillStyle=g;c.strokeStyle='#61719d';c.lineWidth=1.6
      c.beginPath();c.moveTo(8,3);c.lineTo(74,3);c.lineTo(82,11);c.lineTo(82,85)
      c.lineTo(74,93);c.lineTo(10,93);c.lineTo(3,85);c.lineTo(3,10);c.closePath();c.fill();c.stroke()
      c.fillStyle='#8bb0fa68'
      for(let y=9;y<89;y+=4.25)c.fillRect(4,y,76,.68)
      for(const x of [15,42,69]){
        c.fillStyle='#a9c5e1';c.fillRect(x,2,1.12,92)
        c.fillStyle='#9e8b72';c.fillRect(x-1,45,3.18,4)
      }
      c.restore()
    }
    c.fillStyle='#d6b288'
    for(let i=0;i<5;i++)c.fillRect(i*256,0,2.8,h)
    for(let i=0;i<5;i++)c.fillRect(0,i*192,w,2.8)
  }))
  return mat('Port · photovoltaic cells',{map,vertexColors:true,rough:.225,metal:.61,emissive:'#5074c7',emissiveMap:map,emissiveIntensity:.17})
}

function equipment(){
  const rng=random(3309)
  return repeating(canvas(1024,768,(c,w,h)=>{
    const fill=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)}
    fill(0,0,w,h,'#030912')
    for(let i=0;i<8;i++){
      const x=i*128
      fill(x+7,4,113,760,'#172334');fill(x+5,0,4,768,'#506179')
      fill(x+10,3,2,760,'#98c3d8');fill(x+115,7,4,752,'#526e8a')
      fill(x+17,21,90,6,rng()<.5?'#bef5ff':'#ffc483')
      for(let j=0;j<25;j++){
        const y=38+j*28
        fill(x+14,y,98,26,'#0b101c')
        fill(x+16,y,92,1.4,'#6695b7')
        fill(x+16,y+3,5,18,j%5===0?'#dde9ff':'#9e846c')
        for(let k=0;k<12;k++)fill(x+26+k*4.8,y+4,1.94,17,'#395273')
        for(let k=0;k<2;k++)for(let t=0;t<2;t++)fill(x+87+k*9,y+6+t*9,6,4,
          rng()<.42?'#143451':rng()<.72?'#82ecff':'#ffb557')
        if(j%4===0)fill(x+36,y+14,38,3.7,rng()<.5?'#bad5ee':'#637d95')
      }
      fill(x+21,746,78,4,'#00b3fc')
    }
  }))
}

function antennaSkin(age,clock){
  const map=repeating(canvas(768,512,(c,w,h)=>{
    const rng=random(661)
    c.fillStyle='#112742';c.fillRect(0,0,w,h)
    for(let i=0;i<48;i++)for(let j=0;j<32;j++){
      const x=i*16+8,y=j*16+8
      c.fillStyle=rng()<.5?'#b9c9d7':'#a1b8d3'
      c.beginPath();c.roundRect(x-7.35,y-7.35,14.7,14.7,2.8);c.fill()
      c.fillStyle='#253656';c.beginPath();c.arc(x,y,4.78,0,TAU);c.fill()
      c.fillStyle='#9ac8d8';c.beginPath();c.arc(x,y,3.91,0,TAU);c.fill()
      c.fillStyle='#253556';c.fillRect(x-2.5,y-.66,5,1.32)
      if(i%6===0||j%8===0){
        c.fillStyle='#234165'
        if(i%6===0)c.fillRect(x-8,y-8,2.71,16)
        if(j%8===0)c.fillRect(x-8,y-8,16,2.71)
      }
    }
  }))
  const m=new T.MeshStandardNodeMaterial({name:'Port · flat phased array',roughness:.32,metalness:.4})
  const base=sample(map,uv()).rgb
  const d=uv().sub(.5).mul(vec2(1.42,1)).length()
  const m1=uv().x.mul(4.1).add(uv().y.mul(2.7)).sub(clock.mul(.44))
  const scan=sin(m1).mul(.5).add(.5).pow(8)
  const on=smoothstep(1.74,2.51,age).mul(smoothstep(9,9.68,age).oneMinus())
  const wave=sin(d.mul(23).add(age.mul(7.8))).mul(.5).add(.5).pow(6)
  m.colorNode=base
  m.emissiveNode=base.mul(.12).add(vec3(.02,.71,1).mul(scan.mul(.21).add(on.mul(wave.add(.44)))))
  return m
}

function racks(age,clock){
  const m=new T.MeshStandardNodeMaterial({name:'Port · training cabinets',roughness:.34,metalness:.3,side:T.DoubleSide})
  const q=uv(),base=sample(equipment(),q).rgb
  const x=q.x.mul(8).floor().div(8).fract()
  const idle=sin(x.mul(26).add(clock.mul(2))).mul(.5).add(.5).pow(6)
  const launch=age.sub(x.mul(.49)).sub(.13).abs()
  const reply=age.sub(x.oneMinus().mul(.53)).sub(10.28).abs()
  const power=smoothstep(0,.49,launch.min(reply)).oneMinus()
  m.colorNode=base
  m.emissiveNode=base.mul(power.mul(5.5).add(idle.mul(1.35)).add(.95)).add(vec3(.05,.69,.97).mul(power).mul(.39))
  return m
}

// A single age uniform controls the pulse in both directions. Attribute u is
// the distance travelled from the data halls to the centre of the antenna.
function signal(age,clock){
  const m=new T.MeshBasicNodeMaterial({name:'Port · orbital fibre',side:T.DoubleSide})
  const u=uv().x
  const out=age.sub(u.mul(1.98).add(.62))
  const back=age.sub(u.oneMinus().mul(1.55).add(9))
  const pulse=t=>smoothstep(-.17,0,t).mul(smoothstep(.02,.52,t).oneMinus())
  const a=pulse(out),b=pulse(back),both=max(a,b)
  const white=max(smoothstep(0,.075,out.abs()).oneMinus(),smoothstep(0,.075,back.abs()).oneMinus())
  const motion=sin(u.mul(25).sub(clock.mul(1.6))).mul(.5).add(.5).pow(5)
  const color=mix(vec3(.055,.66,1),vec3(1,.4,.095),b)
  m.colorNode=color.mul(both.mul(3.86).add(motion.mul(.41)).add(.62)).add(vec3(.94,1,1).mul(white).mul(3))
  return m
}

export function finishes(){
  const age=uniform(-12),clock=uniform(0),brush=aluminium()
  const finishes={
    skin:mat('Port · white composite',{rough:.47,roughnessMap:brush,metal:.34,vertexColors:true,emissive:'#0c101a'}),
    metal:mat('Port · brushed aerospace alloy',{rough:.39,roughnessMap:brush,metal:.76,vertexColors:true}),
    shell:mat('Port · carbon laminate',{rough:.49,metal:.31,vertexColors:true}),
    glass:mat('Port · smoked glass',{rough:.142,metal:.57,vertexColors:true}),
    clear:mat('Port · anti-glare glazing',{rough:.113,metal:.46,vertexColors:true,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),
    led:raw('Port · guidance','#fff',2.18,{vertexColors:true,side:T.DoubleSide}),
    solar:photovoltaics(),panel:antennaSkin(age,clock),servers:racks(age,clock),signal:signal(age,clock)
  }
  return {age,clock,finishes}
}
