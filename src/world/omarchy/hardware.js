import * as T from 'three/webgpu'
import {PI,TAU,mat,raw,canvas,texture,printed,Batch,group} from '../../render/parts.js'
import {random} from '../layout.js'
import {Loft} from '../districts/dgx/draft.js'
const brass='#cf8b52',al='#c2cccb',shadow='#0c161f',bronze='#a26036',warm='#f9d9b2'

// The same reference designator appears at eye height, on the lid and
// under the inspector crosshair. One atlas covers the small ceramic parts.
export function ceramicMarkings(a,parts){
  if(!parts.length)return
  const n=Math.ceil(parts.length/4)
  const surface=canvas(1024,n*88,g=>{
    for(const [i,{id}] of parts.entries()){
      g.save()
      g.translate(i%4*256,Math.floor(i/4)*88)
      g.fillStyle='#18303a';g.fillRect(0,0,256,88)
      g.fillStyle='#d4e0d8';g.font='700 61px "Barlow Condensed"'
      g.fillText(id,21,65,113)
      g.fillStyle='#b2855b'
      g.fillRect(146,16,2,56)
      g.fillStyle='#e8bd8a'
      g.fillRect(168,44,28,3);g.fillRect(196,24,4,42)
      g.fillRect(207,24,4,42);g.fillRect(211,44,27,3)
      g.restore()
    }
  })
  const plates=new Loft()
  for(const [i,{x,z,w,h,d}] of parts.entries()){
    const uv=[(i%4+.018)/4,(i%4+.982)/4]
    const v=1-Math.floor(i/4)/n,vv=[v-.949/n,v-.051/n]
    const half=Math.min(.257*d,.496*h,1.015)
    for(const sign of [-1,1]){
      const u=x+sign*(w*.5+.027)
      const row=y=>[[u,y,z+sign*half],[u,y,z-sign*half]]
      plates.sheet([row(.568*h-half*.324),row(.568*h+half*.324)],'#f6f0d9',uv,vv)
    }
    const r=Math.min(.136*w,.43*d)
    const top=v=>[[x-r,h+.016,z+v],[x+r,h+.016,z+v]]
    plates.sheet([top(d*.189+r*.324),top(d*.189-r*.324)],'#fbf6de',uv,vv)
  }
  const map=texture(surface,true,8)
  plates.publish(a.root,raw('Ceramic part marks','#fff',.841,{map}),'Omarchy • ceramic terminal markings',false)
}

function sleeve(variant) {
  const r=random(724+variant)
  const tex=canvas(1024,768,(c,w,h)=>{
    c.fillStyle=['#284555','#193e42','#3f3e44','#313a57'][variant]
    c.fillRect(0,0,w,h)
    for(let j=0;j<465;j++){
      c.fillStyle=j%3===1?'#15131138':'#f7f5e712'
      c.fillRect(r()*w,0,r()*1.61,h)
    }
    for(let i=0;i<1500;i++){
      c.fillStyle=i%3?'#15131145':'#f7f5e740'
      c.fillRect(r()*w,r()*h,r()*15,.61)
    }
    c.textAlign='center'
    c.fillStyle='#94aaae';c.fillRect(104,0,83,h)
    c.fillStyle='#172631'
    for(let i=-2;i<9;i++){
      c.beginPath()
      c.roundRect(122,i*96+16,47,60,19);c.fill()
      c.fillStyle='#e3e3d0';c.fillRect(129,i*96+42,33,7)
      c.fillStyle='#172631'
    }
    c.fillStyle='#ccd4c2'
    c.font='800 82px "Barlow Condensed"'
    c.fillText(['470','820','330','270'][variant]+' µF',454,355)
    c.font='500 42px "IBM Plex Mono"'
    c.fillText(['25','16','35','16'][variant]+' V',454,414)
    c.font='500 18px "IBM Plex Mono"';c.fillText('POLYMER   /   105°C',454,464)
    c.fillRect(344,483,222,2)
    c.font='500 17px "IBM Plex Mono"';c.fillText('01    •   PC'+(781+variant),454,517)
    for(const x of [292,621,748,932]){
      c.fillRect(x,224,2,311);c.fillRect(x+5,224,1,311)
      for(let j=0;j<16;j++)c.fillRect(x+3,224+16*j,6,1)
    }
    c.save();c.translate(850,382);c.rotate(-PI*.5)
    c.font='800 49px "Barlow Condensed"';c.fillText('SOLID STATE',0,0)
    c.font='500 15px "IBM Plex Mono"';c.fillText('OM  •  CAPACITOR WORKS',0,28)
    for(let j=-26;j<=26;j++)c.fillRect(j*4,43,1+r()*2,32)
    c.restore()
    for(let i=0;i<49;i++)c.fillRect(i*21,703,12,7)
    for(let y of [199,215,556,560,566]){
      c.fillStyle='#afc1b475';c.fillRect(0,y,w,2)
    }
  })
  const map=texture(tex,true,4)
  return mat('Capacitor '+variant,{map,rough:.325,metal:.43,emissiveMap:map,emissive:'#abb9be',emissiveIntensity:.18})
}
function cans(){
  return {sleeves:[0,1,2,3].map(sleeve),body:new T.CylinderGeometry(1,1,1,40,1,true)}
}
export function capacitor(a,x,z,r,h,variant=0){
  const {main:m,detail:l}=a,n=variant%4
  const {sleeves,body}=a.cans??=cans()
  const f={x,z,w:r*2+.3,d:r*2+.3,circle:true,margin:2.5,can:{height:h+.179,variant:n}}
  a.footprints.push(f);a.solids.push(f)
  const spin=PI+.3+.18*Math.sin(z)
  m.cyl('rubber',shadow,x,.21,z,r+.24,.42)
  m.cyl('chrome','#98a3a7',x,.48,z,r+.15,.24)
  m.cyl('chip','#1a2a3a',x,1.05,z,r-.074,1.21)
  m.put(body,sleeves[n],'#fff',x,h/2+.4,z,r,h-2.259,r,spin)
  m.put('drum','chrome',al,x,h-.347,z,r*1.976,.698,r*1.976)
  m.cyl('chrome','#d4d2cb',x,h-.024,z,r*.876,.21)
  l.cyl('structure','#acadab',x,h+.065,z,r*.762,.074)
  for(let i=0;i<3;i++){
    const t=i*TAU/3+spin
    m.box('rubber','#202a33',x+Math.sin(t)*r*.362,h+.134,z+Math.cos(t)*r*.362,r*.076,.068,r*.77,t)
  }
  for(const y of [1.43,1.65,h-.69,h-1.09]){
    l.cyl('chrome',y===1.43?bronze:al,x,y,z,r+.043,.083)
  }
  m.cyl('accent','#b6c4cc',x,h-1.461,z,r+.028,.112)
  l.cyl('chrome',brass,x,h-1.48,z,r+.024,.253)
  for(let i=0;i<22;i++){
    const t=TAU*i/22,v=r-.013,dx=Math.sin(t),dz=Math.cos(t)
    l.box('chrome',al,x+dx*v,1.008,z+dz*v,.136,.89,.12,t)
    if(i%2===0)l.box('light',warm,x+dx*(v-.03),1.196,z+dz*(v-.03),.28,.051,.078,t)
  }
}
// The flash controllers terminate at the board edge. Each jack has a hollow
// sleeve with rolled lips, a suspended contact tongue and a gridded service side.
export function connectors(a,solid) {
  const {b}=a
  for(const sign of [-1,1])for(let i=0;i<3;i++){
    const x=sign*(b.w/2-10),z=i*24-67
    const id=i+1+(sign>0?3:0)
    const root=group(a.root,'J0'+id+' • packet terminal',x,0,z)
    root.rotation.y=sign*PI/2
    solid(a,x,z,16.54,18.42,'J0'+id)
    const m=new Batch(null,a.main.m)
    const l=a.detail
    const put=(shape,material,color,u,y,v,w,h,d)=>{
      l.put(shape,material,color,x+sign*v,y,z-sign*u,w,h,d,sign*PI/2)
    }
    const tone=[shadow,'#3357b2','#1d6c62'][i]
    m.round('chip',shadow,0,.45,0,17.5,.9,15.61)
    m.round('chip','#1c2b34',0,4.4,-3.74,17.8,7.62,8.38)
    m.round('chip',shadow,0,4.5,.48,17.25,7,.7)
    for(let s of [-1,1]) {
      m.round('chrome','#9fa9ab',0,4.49+s*3.52,.6,17.88,.81,16.12)
      m.round('chrome',al,0,4.49+s*3.45,8.56,17.3,.85,.25)
      m.round('chrome','#94a4ab',s*8.62,4.49,.51,.84,7.56,16.12)
      m.round('chrome',al,s*8.511,4.49,8.57,.78,7.07,.27)
      m.round('chrome','#6c777e',s*8.63,4.49,-5.66,.91,7.43,3.96)
      m.round('copper',brass,s*8.82,.42,-5.66,1.42,.72,4.36)
      m.box('rubber',shadow,s*4.57,8.435,4.84,3.5,.086,2.49)
      m.round('chrome','#6d777c',s*4.57,8.48,4.78,3.32,.058,1.76)
      for(let k=-3;k<=3;k++)put('box','rubber',shadow,s*9.11,4.67+k*.65,-5.75,.081,.27,3.12)
      m.box('chrome',al,s*8.47,4.51,-7.91,.82,7.22,.5)
      for(let k=0;k<6;k++){
        const u=s*(5.8+k*.378)
        m.box('copper',brass,u,4.34,-8.08,.14,5.24,.314)
      }
    }
    m.round('structure',tone,0,4.4,3.76,15.91,1.76,7.79)
    const n=i===2?14:8
    for(let k=0;k<n;k++){
      const u=(k-(n-1)/2)*13.42/(n-1)
      m.round('copper','#ffbf66',u,5.33,4.95,8.72/n,.17,5.58)
      m.box('copper','#d0903f',u,5.056,7.66,8.72/n,.42,.221)
      m.box('chrome',al,u,7.4,3.45,7/n,.49,4.5)
    }
    m.box('secondary','#bfa784',0,6.68,.88,14.91,.104,.14)
    m.round('chip','#16232e',0,4.47,-8.07,11.37,5.12,.41)
    m.round('chrome','#92a6ac',0,1.87,-8.22,12.41,.242,.41)
    for(let j=-6;j<=6;j++){
      put('box','structure','#3b5963',j*.796,3.78,-8.289,.687,3.12,.135)
      put('box','accent',j%3?'#495d5b':'#b89f82',j*.796,4.81,-8.42,.57,.09,.052)
      for(let k=0;k<7;k++)put('box','chip',shadow,j*.796,2.64+k*.29,-8.387,.56,.118,.143)
    }
    printed(root,'Terminal ID',768,84,(c,w,h)=>{
      c.fillStyle='#15222a';c.fillRect(0,0,w,h)
      c.textBaseline='middle';c.font='800 62px "Barlow Condensed"';c.fillStyle='#ffc26a'
      c.fillText('J0'+id,16,42)
      c.fillStyle='#e6ecdf';c.fillText('PACKET TERMINAL',135,42)
      c.font='500 25px "IBM Plex Mono"';c.fillStyle='#95ffec';c.fillText('USB   '+(i===1?'3.2':'2.0'),592,42)
    },0,6.102,-8.32,10.95,1.23,PI,0,1.21)
    a.main.absorb(m,root)
  }
}
