import { arcade } from './arcade.js'
import * as T from 'three/webgpu'
import { V, TAU, PI, printed, canvas, texture, raw, mesh } from '../../../render/parts.js'
import { alloy,pearl,champagne,navy,shadow,lead,sky,ice,warm,row,oval,rounded,sin,cos } from './fabric.js'

function socket(k,s){
  const {a,kit,skin,metal,neon,main:m,l,tree}=k
  const x=s*27,z=-59
  kit.solid(a,x,z,36.35,41.61,'CPU '+(s<0?'01':'02'))
  // Machined corners and interleaved contact fingers are still legible to an
  // aerial camera. Near the ground they form a recessed retail colonnade.
  const pad=(w,d,y)=>oval(x,y,z,w,d,32,.33)
  skin.plinth(pad(35.2,40.6,.02),.6,shadow)
  metal.plinth(pad(34.95,40.05,.64),.29,champagne)
  arcade(k,x,z,s<0?0:1)
  skin.plinth(pad(35.7,40.6,5.64),.64,navy)
  metal.plinth(pad(36.14,40.85,6.28),.21,alloy)
  metal.strip(pad(35.72,40.64,5.71),pad(36.14,40.89,6.28),lead)
  neon.strip(pad(35.82,40.75,5.81),pad(35.91,40.789,5.92),warm)
  for(const side of [-1,1]){
    for(let i=0;i<11;i++){
      const u=(i-5)*2.91,v=z+u
      const plate=[V(x+side*15.77,5.35,v),V(x+side*16.91,5.25,v),V(x+side*17.24,4.92,v),V(x+side*17.51,.69,v),V(x+side*18.18,.132,v)]
      metal.rail(plate,.42,.39,champagne,V(1,0,0))
      l.box('copper',champagne,x+side*18.09,.081,v,.69,.16,.63)
    }
    for(let i=0;i<10;i++){
      const u=x+(i-4.5)*2.97
      if(i===4||i===5)continue
      const pts=[V(u,4.92,z+side*18.18),V(u,4.82,z+side*19.23),V(u,4.42,z+side*19.71),V(u,.62,z+side*19.95),V(u,.14,z+side*20.81)]
      metal.rail(pts,.49,.44,champagne,V(0,0,1))
      l.box('copper',champagne,u,.081,z+side*20.73,.73,.16,.71)
      l.box('light',warm,u,3.61,z+side*20.07,.12,.68,.089)
    }
    for(const t of [-1,1]) {
      const u=x+side*14.95,v=z+t*17.28
      m.cyl('chip',navy,u,6.78,v,1.15,.62,'pin')
      m.cyl('chrome',alloy,u,7.14,v,.91,.14,'pin')
      l.box('chip',shadow,u,7.22,v,1.14,.051,.29,.77)
    }
    {
      const t=side,v=z+20.1*t
      const sign=t>0?warm:sky
      m.box('chrome',lead,x,4.42,v,7.31,.26,3.89)
      l.box('light',sign,x,4.33,v+2*t,6.89,.084,.074)
    }
    const u=x+side*13.96
    skin.plinth(oval(u,6.48,z+10.7,3.3,10,18,.7),.68,lead)
    for(let j=0;j<3;j++)tree(u,7.07,z+7.4+j*3,2.84+j*.34)
  }
  printed(k.near,'CPU arcade',768,102,(c,w,h)=>{
    c.fillStyle='#141c22';c.fillRect(0,0,w,h)
    c.fillStyle='#f9e3c4';c.textAlign='center';c.font='600 63px "Space Grotesk"'
    c.fillText(s<0?'GALLERY    01':'PAVILION    02',384,74)
  },x,4.92,z+20.3,7.35,.91,0,0,1.3)
}

function processor(k,s) {
  const {metal,skin,neon,mirror,main:m,tree}=k
  socket(k,s)
  const h=s<0?48.8:41.7,base=6.5
  const n=44
  // An asymmetric rounded-square heat spreader lengthens into a gently
  // twisting curtain wall. Its raised outside edge scoops up the sky.
  function pt(t,r,inset=0,y=0) {
    const theta=t*TAU,twist=s*(r*.74-.19)
    const waist=1-.137*sin(PI*r)
    const rx=(14.72-r*r*2.73)*waist+inset
    const rz=(17.3-r*r*4.42)*waist+inset
    const u=rounded(sin(theta),.59+.29*r)*rx
    const v=rounded(cos(theta),.59+.29*r)*rz
    const x=s*(27-4.01*r*r),z=-59+3.76*sin(r*PI*.75)
    const dx=u*cos(twist)+v*sin(twist),dz=v*cos(twist)-u*sin(twist)
    const crest=(dx*.27*s-dz*.274)*r**4
    return V(x+dx,base+r*h+crest+y,z+dz)
  }
  const ring=(r,i=0,y=0)=>row(n,t=>pt(t,r,i,y))
  const tiers=s<0?15:13
  const surfaces=row(tiers,r=>ring(r))
  k.rooms(surfaces,62,tiers,(u,v)=>new T.Color('#e9f7ff').multiplyScalar(.55+v*.49),{oy:s>0?.25:0})
  for(let j=1;j<tiers;j++){
    const q=j/tiers
    const ledge=j===3||j===tiers-3
    const inner=ring(q,.025,-.21),outer=ring(q,ledge?1.59:.27,-.226)
    const top=ring(q,ledge?1.71:.33,ledge?.33:.075)
    metal.strip(inner,outer,lead)
    skin.strip(outer,top,ledge?pearl:lead)
    if(ledge){
      metal.strip(top,ring(q,.03,.351),champagne)
      neon.strip(ring(q,1.608,-.227),ring(q,1.641,-.121),sky)
      k.glazing.strip(ring(q,1.582,.317),ring(q,1.612,1.217),'#9bddf3')
      metal.strip(ring(q,1.628,1.217),ring(q,1.627,1.303),alloy)
      for(let i=0;i<18;i++){
        const t=(i+.24)/18
        const p=pt(t,q,1.04,.37)
        if(i%3!==0)tree(p.x,p.y,p.z,1.72+.51*sin(i),true)
        k.cluster(p.x,p.y+.51,p.z,2.29,1.07,1.97)
      }
    }
  }
  for(let j=0;j<n;j++){
    const t=j/n
    const prominent=j%4===0
    if(prominent) {
      const path=row(11,r=>pt(t,r,.58))
      const dir=V(sin(t*TAU+s*.24),0,cos(t*TAU+s*.24))
      metal.rail(path,.34,r=>.38+r*.33,champagne,dir)
      neon.rail(row(8,r=>pt(t,.33+r*.67,.98)),.075,.06,sky,dir)
    } else {
      const p=row(10,r=>pt(t,r,.16))
      const q=row(10,r=>pt(t+.00144,r,.156))
      metal.strip(q,p,alloy)
    }
  }
  // Rising fan of sunshades around each open crown.
  const bottom=ring(1,.19,-.09),crest=ring(1,.44,2.13)
  metal.strip(bottom,crest,alloy)
  neon.strip(ring(1,.355,1.27),ring(1,.405,1.65),ice)
  mirror.strip(crest,ring(1,-1.92,1.74),navy)
  metal.strip(ring(1,-1.92,1.74),ring(1,-2.08,.64),champagne)
  mirror.cap(ring(1,-2.08,.64),'#436887')
  for(let i=0;i<16;i++){
    const t=(i+.5)/32
    metal.rail([pt(t,1,-2,1.88),pt(1-t,1,-2,1.88)],.22,.38,lead)
  }
  for(const i of [0,.25,.5,.75]){
    const p=pt(i,1,.19,2.19)
    m.cyl('bright','#ff5033',p.x,p.y,p.z,.104,.33,'pin')
  }
}

function interchange(k){
  const {metal,skin,neon,tree,main:m,l}=k
  const span=t=>(t-.5)*37
  const arc=t=>17.18+sin(PI*t)*1.9
  const z=(t,b)=>-50+sin(PI*t)*4.25+b
  const edge=(b,h)=>row(18,t=>V(span(t),arc(t)+h,z(t,b)))
  for(const s of [-1,1]){
    const outside=edge(s*2.94,-.06)
    metal.rail(outside,.38,.72,pearl)
    neon.rail(edge(s*3.15,.02),.071,.126,warm)
    k.rooms([edge(s*2.31,.18),edge(s*2.31,3.52)],21,1,'#fcf3d9',{flip:s<0})
    metal.rail(edge(s*2.92,3.81),.53,.61,champagne)
    neon.rail(edge(s*3.2,3.92),.089,.089,sky)
    for(let i=1;i<15;i++){
      const t=i/15
      const arm=(u,h)=>[span(u),arc(u)+h,z(u,s*2.73)]
      m.beam('chrome',alloy,arm(t,.12),arm(t+.066,3.74),.19,.19)
      l.beam('chrome',alloy,arm(t,3.74),arm(t+.066,.12),.076,.076)
    }
    skin.strip(edge(s*2.87,4.013),edge(s*2.87,4.62),lead,s<0)
    skin.strip(edge(s*2.87,4.62),edge(s*.94,4.62),navy,s<0)
    skin.strip(edge(s*.94,4.015),edge(s*.94,4.62),lead,s>0)
    neon.strip(edge(s*2.9,4.46),edge(s*2.9,4.56),warm,s<0)
    for(let j=0;j<13;j++){
      const t=.202+.05*j
      if(j%2)tree(span(t),arc(t)+4.53,z(t,1.7*s),2.14+.71*cos(j*1.13))
      k.cluster(span(t),arc(t)+4.93,z(t,1.74*s),2.69,1.32,2.11)
    }
  }
  skin.strip(edge(-2.96,-.16),edge(2.96,-.16),navy)
  skin.strip(edge(2.97,4.04),edge(-2.97,4.04),lead)
  for(const side of [-1,1]){
    neon.strip(edge(side*2.133-.057,-.173),edge(side*2.133+.057,-.173),ice)
    metal.strip(edge(side*1.2-.21,-.178),edge(side*1.2+.21,-.178),champagne)
  }
}

function gate(k) {
  // A floating name over the central pass-through. Each buttress sweeps
  // behind a small grove, opening the sightline through to the footbridge.
  const {metal,skin,neon,kit,a,tree}=k
  const z=-29.8
  for(const s of [-1,1]){
    const cheek=t=>V((15.2-5.65*t*t)*s,9.86*t,z-2.8+2.44*t*t)
    const bench=oval(s*15.25,.02,z-2.4,6.45,5.1,28,.66)
    skin.plinth(bench,.75,navy)
    neon.strip(oval(s*15.25,.61,z-2.4,6.48,5.14,28,.66),oval(s*15.25,.71,z-2.4,6.48,5.14,28,.66),warm)
    kit.solid(a,s*15.25,z-2.4,6.4,5.1)
    for(const j of [-1,0,1]){
      const path=row(12,t=>cheek(t).add(V(j*.59,0,-j*.38)))
      metal.rail(path,.38,t=>1.03-t*.44,pearl,V(0,0,1))
    }
    tree(s*17.25,.75,z-1.5,4.91)
    tree(s*13.6,.75,z-3.05,2.89)
    for(let j=0;j<8;j++){
      const t=j*TAU/8
      k.cluster(s*15.25+2.01*sin(t),1.14,z-2.4+1.43*cos(t),2.22,1.13,1.77)
    }
  }
  const fascia=(dx,h)=>row(26,t=>V((t-.5)*21.6,10.64+h+.52*sin(PI*t),z+dx+1.17*sin(PI*t)))
  skin.strip(fascia(.32,-1.4),fascia(.32,1.46),navy)
  skin.strip(fascia(-.72,-1.4),fascia(-.72,1.46),lead,true)
  metal.strip(fascia(-.72,-1.4),fascia(.32,-1.4),champagne)
  metal.strip(fascia(.32,1.46),fascia(-.72,1.46),pearl)
  metal.strip([fascia(-.72,-1.4)[0],fascia(.32,-1.4)[0]],[fascia(-.72,1.46)[0],fascia(.32,1.46)[0]],lead)
  metal.strip([fascia(.32,-1.4).at(-1),fascia(-.72,-1.4).at(-1)],[fascia(.32,1.46).at(-1),fascia(-.72,1.46).at(-1)],lead)
  for(const h of [-1.33,1.38])neon.rail(fascia(.36,h),.115,.083,h<0?warm:sky)
  const map=texture(canvas(1728,216,(c,w,h)=>{
    c.fillStyle='#13243a';c.fillRect(0,0,w,h)
    c.textBaseline='middle';c.textAlign='center'
    c.font='700 150px "Barlow Condensed"'
    c.letterSpacing='9px'
    c.fillStyle='#e7f7ff';c.fillText('MEMORY GARDENS',w/2,91)
    c.font='500 35px "IBM Plex Mono"';c.letterSpacing='6px';c.fillStyle='#9cdbff'
    c.fillText('WINDOWS     /     HP Z8 WORKSTATION',w/2,182)
    c.font='600 80px "IBM Plex Mono"';c.fillText('02',103,103)
    for(const i of [-1,0,1]) {
      c.beginPath();c.moveTo(1555+i*36,69);c.lineTo(1591+i*36,103);c.lineTo(1555+i*36,137)
      c.strokeStyle='#85cdfc';c.lineWidth=9;c.stroke()
    }
  }),true,8)
  map.name='Memory Gardens gateway'
  const panel=raw('Backlit station lettering','#fff',1.46,{map})
  const u=[],v=[],ind=[]
  for(const side of [1,-1]){
    const d=side>0?.35:-.75
    const top=fascia(d,1.27),bottom=fascia(d,-1.24)
    const start=v.length/3
    for(let j=0;j<top.length;j++){
      const index=side>0?j:top.length-1-j
      v.push(...bottom[index].toArray(),...top[index].toArray())
      const t=j/(top.length-1),n=start+j*2
      u.push(t,0,t,1)
      if(j)ind.push(n-2,n,n+1,n-2,n+1,n-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ind)
  mesh(k.root,g,panel,0,0,0,false).name='Memory Gardens • station identity'
}

export function processors(k){
  for(const s of [-1,1])processor(k,s)
  interchange(k);gate(k)
}
