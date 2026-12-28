import {canvas,texture,mat,raw,plane} from '../../../render/parts.js'
import {random,smooth} from '../../layout.js'
import {T,V,PI,TAU,Z,group,radial,arc,turn,Fabric,row,oval,sin,cos,abs,
  ink,carbon,black,iron,gold,copper,brass,bronze,nickel,garnet,wine,amber,warm,fire,cyan} from './atelier.js'

// The top and underside share the same custom die artwork. Dense memory
// arrays flank sixteen little logic blocks and a fan of gold routing lanes.
function silicon(){
  const rng=random(39540)
  const map=texture(canvas(1024,1024,(c,w,h)=>{
    const box=(color,x,z,u,v)=>{c.fillStyle=color;c.fillRect(x,z,u,v)}
    const edge=(color,x,z,u,v,d=1)=>{c.strokeStyle=color;c.lineWidth=d;c.strokeRect(x,z,u,v)}
    box('#1a182a',0,0,w,h)
    edge('#e2b670',19,19,986,986,8)
    for(let side=0;side<4;side++){
      c.save();c.translate(512,512);c.rotate(side*PI/2);c.translate(-512,-512)
      for(let i=0;i<76;i++){
        const x=63+12*i
        box(i%3?'#d88a47':'#ffdeb4',x,27,6,18+(i%3)*4)
        box('#713336',x+1,29,3,9)
      }
      for(let i=0;i<11;i++){
        const p=65+i*5
        c.strokeStyle=i%4?'#af694b':'#ffce69';c.lineWidth=2
        c.beginPath();c.moveTo(326+i*16,55);c.lineTo(326+i*16,p)
        c.lineTo(376+i*16,p+50);c.lineTo(376+i*16,208);c.stroke()
      }
      c.restore()
    }
    // Split gate arrays are separated by two wider clock lanes.
    for(let i=0;i<16;i++){
      const x=225+146*(i%4),z=225+146*Math.floor(i/4)
      box('#7c443c',x-3,z-3,141,141)
      box(i%3?'#8d3340':'#bd4a2c',x,z,133,133)
      edge('#f9c577',x+3,z+3,127,127,3)
      for(let j=0;j<8;j++){
        const u=x+9+60*(j%2),v=z+10+29*Math.floor(j/2)
        box(rng()<.4?'#28273b':'#632c43',u,v,56,25)
        for(let n=0;n<9;n++){
          box(n%3?'#df8247':'#fbd49f',u+2+n*6,v+2,2,7+12*rng())
          box('#bb8672',u+2+n*6,v+21,3,2)
        }
      }
    }
    for(let i=0;i<4;i++){
      c.save();c.translate(512,512);c.rotate(i*PI/2);c.translate(-512,-512)
      for(const x0 of [77,575])for(let j=0;j<5;j++){
        const x=x0+j*74
        box('#1d2635',x,70,68,124)
        edge('#ad7253',x,70,68,124,2)
        for(let p=0;p<16;p++)for(let u=0;u<3;u++){
          box(rng()>.44?'#e7915d':'#7fb3b3',x+4+21*u,76+p*7,8+11*rng(),4)
        }
        edge('#f6ba5f',x+4,74,59,114)
      }
      c.restore()
    }
    const shine=c.createLinearGradient(0,0,w,h)
    shine.addColorStop(0,'#68e0c333');shine.addColorStop(.41,'#ffd38119')
    shine.addColorStop(.76,'#cf512c3d');shine.addColorStop(1,'#956cd842')
    box(shine,0,0,w,h)
  }),true,8)
  map.name='Halo • die routing'
  return mat('Halo • wafer under glass',{map,emissive:'#ffe7cd',emissiveMap:map,emissiveIntensity:1,metal:.53,rough:.207})
}

function cartridge(k){
  const holder=group(k.root,'Ryzen AI Max+ 395 • floating die',0,0,Z)
  const body=new Fabric(k.materials.enamel),bevel=new Fabric(k.materials.metal)
  const light=new Fabric(k.materials.pulse,false)
  const circuit=silicon()
  const plate=(w,y,p=.37)=>oval(0,y,0,w,w,40,p)
  const base=plate(8.32,7.16)
  body.plinth(base,1.55,black)
  bevel.strip(plate(8.28,7.17),plate(8.69,7.35),gold)
  bevel.strip(plate(8.68,7.34),plate(8.683,7.53),bronze)
  light.strip(plate(8.722,7.53),plate(8.722,7.646),amber)
  for(let i=0;i<4;i++){
    const y=7.68+i*.236
    const w=8.32-i*.112
    bevel.plinth(plate(w+.21,y),.134,i%2?brass:copper)
    light.strip(plate(w+.16,y+.133),plate(w+.16,y+.191),i%2?warm:fire)
  }
  body.plinth(plate(8.06,8.58),1.67,garnet)
  bevel.plinth(plate(8.235,8.55),.159,gold)
  bevel.strip(plate(8.12,9.78),plate(7.74,10.36),copper)
  light.strip(plate(8.129,9.722),plate(8.16,9.831),warm)
  bevel.strip(plate(7.74,10.36),plate(6.625,10.36,.221),brass)
  body.plinth(plate(7.127,10.28,.214),.18,ink)
  const top=plane(holder,circuit,0,10.47,0,6.67,6.67,0,-PI/2)
  top.name='Logic cells • top'
  for(let side=0;side<4;side++){
    const a=side*PI/2
    const at=(x,y,d)=>V(x*cos(a)+d*sin(a),y,d*cos(a)-x*sin(a))
    for(let i=0;i<18;i++){
      const x=(i-8.5)*.319
      const path=dx=>[at(x+dx,8.69,4.114),at(x+dx,9.69,4.114),at(x+dx,9.77,4.067)]
      bevel.strip(path(-.071),path(.071),i%3?brass:nickel)
      if(i%3===1)light.strip(path(-.03).map(p=>p.addScaledVector(at(0,0,1),.024)),path(.03).map(p=>p.addScaledVector(at(0,0,1),.024)),fire)
    }
  }
  body.flush(holder,'Dielectric stack')
  bevel.flush(holder,'Gold bond pads')
  light.flush(holder,'Core rails')
  const low=group(k.root,'Halo • lower optical window',0,0,Z)
  const under=plane(low,circuit,0,5.986,0,5.76,5.76,0,PI/2)
  under.name='Logic cells • underside'
  const seal=new Fabric(k.materials.metal)
  seal.strip(plate(5.753,6.001,.08),plate(6.63,5.954,.225),nickel)
  seal.strip(plate(6.63,5.954,.225),plate(7.02,6.202,.31),copper)
  seal.strip(plate(7.02,6.202,.31),arc(5.122,6.244,40,0),iron)
  seal.flush(low,'Bevelled inspection window')
  const coil=new Fabric(k.materials.pulse,false)
  for(let j=0;j<3;j++){
    const w=6.794+j*.62,h=6.027+j*.066
    coil.strip(plate(w,h,.21+j*.157),plate(w+.086,h,.21+j*.157),j===1?warm:fire)
  }
  coil.flush(low,'Three die contacts')

  // The bobbin rises from a fixed plinth, exposing a stack of light guides.
  turn(k.enamel,[[5.13,6.31],[5.41,6.47],[5.41,7.29],[4.19,7.4],[4.19,8.14]],
    [bronze,ink,iron,wine],72)
  turn(k.metal,[[5.126,6.5],[5.527,6.67],[5.562,7.51],[5.357,7.64],[4.59,7.64]],
    [brass,black,brass,bronze],72)
  for(const h of [6.69,7.47])turn(k.pulse,[[5.585,h],[5.585,h+.049]],amber,72)
  turn(k.enamel,[[5.136,6.261],[5.136,5.683],[4.61,5.702],[4.57,6.16]],[black,carbon,ink],72)
  turn(k.metal,[[5.183,5.839],[5.169,5.644],[4.707,5.603],[4.598,5.744]],[copper,gold,brass],72)
  turn(k.ribbon,[[5.179,5.703],[5.179,5.772]],amber,72)
  for(const t of [0,PI]){
    const stamp=(r,h)=>arc(r,h,18,Z,t-.523,t+.523)
    k.plaque([stamp(5.218,5.772),stamp(5.218,6.396)],'RYZEN AI MAX+ 395','16  ZEN 5  CORES    /    XDNA 2')
  }
  for(let i=0;i<12;i++){
    const t=(i+.5)*TAU/12
    if(abs(sin(t))>.633){
      const p=radial(t,5.563,7.09)
      k.main.box('copper',gold,p.x,p.y,p.z,.19,.895,.127,t)
      const q=radial(t+.079,5.575,7.06)
      k.main.box('light',amber,q.x,q.y,q.z,.098,.247,.121,t)
    }
  }
  const bobbin=group(k.root,'Telescoping light guides',0,7.51,Z)
  const shaft=new Fabric(k.materials.metal),rings=new Fabric(k.materials.pulse,false)
  turn(shaft,[[2.88,0],[2.89,2.86]],ink,48,0)
  for(let i=0;i<9;i++){
    const y=.15+i*.289,r=3.18-.24*sin(i*PI/9)
    turn(shaft,[[r-.21,y],[r+.123,y+.08],[r+.14,y+.192],[r-.21,y+.211]],
      [iron,brass,bronze],40,0)
    turn(rings,[[r+.143,y+.079],[r+.144,y+.144]],i%3?fire:warm,40,0)
  }
  shaft.flush(bobbin,'Telescoping collar')
  rings.flush(bobbin,'Annular waveguides')
  return (t,open)=>{
    const rise=smooth(.87,3.48,t)*(1-smooth(4.52,7.19,t))
    holder.position.y=rise*(3.041+.133*sin(t*3.9))
    bobbin.scale.y=.13+rise*.91
    holder.rotation.y=.781+.25*open+rise*1.571
    low.rotation.y=.7854-open*.7854
    circuit.emissiveIntensity=1.16+.94*open
  }
}

function iris(k){
  const rotor=group(k.root,'Halo • iris',0,0,Z)
  const blades=new Fabric(k.materials.metal),accent=new Fabric(k.materials.pulse,false)
  const body=new Fabric(k.materials.enamel)
  for(let j=0;j<16;j++){
    const a=j*TAU/16
    const pt=(u,v,up=0)=>{
      const theta=a+u*.367+v*(.143-.053*u+.046*sin(u*PI))
      const radius=5.57+5.841*u
      const y=6.816+.294*u-.79*sin(PI*u)+.224*v*(1-u)+up
      return radial(theta,radius,y,0)
    }
    const side=(v,h)=>row(9,u=>pt(u,v,h))
    const seams=[-1,-.76,-.62,-.534,-.061,.061,.534,.62,.76,1]
    for(let n=1;n<seams.length;n++){
      const v=abs((seams[n-1]+seams[n])*.5)
      const band=(f,c)=>f.strip(side(seams[n-1],0),side(seams[n],0),c)
      if(v>.8)band(blades,seams[n]>0?gold:bronze)
      else if(v<.02||abs(v-.577)<.01)band(accent,v<.02?fire:seams[n]>0?warm:amber)
      else band(body,j%2?wine:garnet)
    }
    blades.strip(side(-1,.26),side(1,.26),j%2?bronze:copper)
    for(const s of [-1,1])blades.strip(side(s,0),side(s,.26),brass)
  }
  body.flush(rotor,'Underside enamel')
  blades.flush(rotor,'Forged iris links')
  accent.flush(rotor,'Iris guides')
  // A thread of independently powered beads runs along a tilted orbit.
  const count=104
  const dots=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),raw('Halo • orbit','#fff',3.31),count)
  dots.name='Halo • flux paths'
  dots.instanceMatrix.setUsage(T.DynamicDrawUsage)
  dots.boundingSphere=new T.Sphere(V(0,10,Z),15)
  k.root.add(dots)
  const helper=new T.Object3D()
  const hot=new T.Color(warm),cool=new T.Color(cyan),red=new T.Color(amber)
  for(let i=0;i<count;i++)dots.setColorAt(i,i%7===0?cool:i%4?red:hot)
  return (t,open)=>{
    const drive=smooth(.07,7.981,t)
    rotor.rotation.y=PI*.75*drive
    for(let j=0;j<count;j++){
      const n=j%4,f=(j-n)/count
      const theta=f*TAU+n*PI*.5+drive*TAU*(n%2?2:-2)
      const r=6.16+open*(.38+f*2.097)
      const h=7.708+n*.137+open*(1.28+5.1*(.5+.5*sin(theta+n*PI*.5)))
      const s=.026+open*(.02+.041*(.5+.5*sin(theta*4+j)))
      helper.position.set(r*sin(theta),h,Z+r*cos(theta))
      helper.rotation.set(0,theta,0,'YXZ')
      helper.scale.set(s*(2.68+open*1.61),s*.78,s)
      helper.updateMatrix()
      dots.setMatrixAt(j,helper.matrix)
    }
    dots.instanceMatrix.needsUpdate=true
  }
}

export function core(k){
  const move=cartridge(k),rotate=iris(k)
  return (t,open)=>{move(t,open);rotate(t,open)}
}
