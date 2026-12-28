import * as T from 'three/webgpu'
import {V,TAU,Batch,group,mat,mesh,ring,raw,printed} from '../../render/parts.js'

const titanium='#96a5ae',graphite='#263342',core='#0b141d',gilt='#d68d3a'
// Sample a pitched airfoil along its radius. The round leading edge opens
// towards the shroud, while the thinner tail drops down into the inlet.
function blade(r,dir) {
  const g=new T.BufferGeometry(),v=[],clr=[],ind=[]
  const sections=14,profile=[
    [-.54,1.08,'#c0cad5'],[-.536,1.15,'#f9ded4'],[-.507,1.21,'#ced3d0'],
    [-.43,1.2,'#73808b'],[-.3,1.11,'#697888'],[-.11,.89,'#536575'],
    [.12,.42,'#4a5666'],[.32,-.19,'#364959'],[.51,-1.06,'#35414a'],
    [.52,-1.13,'#738393'],[.46,-1.13,'#343b49'],[.085,-.19,'#252e3b'],
    [-.36,.67,'#2b303f'],[-.52,.943,'#707784']
  ]
  const n=profile.length
  for(let i=0;i<=sections;i++){
    const f=i/sections
    for(const [j,[u,y,c]] of profile.entries()){
      const length=r*(.217+.655*f)+.19*Math.sin((u+.5)*Math.PI)
      const a=(f*f*.77-f*.31+u*(.424-.092*f+.064*Math.sin(Math.PI*f)))*dir
      v.push(Math.sin(a)*length,y*(.53+.68*f)+.29*Math.sin(f*Math.PI),Math.cos(a)*length)
      const color=new T.Color(c)
      if(!i)color.multiplyScalar(.23)
      if(i===sections)color.lerp(new T.Color('#ebae68'),.72)
      clr.push(...color.toArray())
      if(i){
        const p=(i-1)*n+j,q=(i-1)*n+(j+1)%n
        if(dir===1)ind.push(p,p+n,q,q,p+n,q+n)
        else ind.push(p,q,p+n,q,q+n,p+n)
      }
    }
  }
  for(let j=1;j<n-1;j++){
    const p=n*sections
    if(dir===1)ind.push(p,p+j+1,p+j)
    else ind.push(p,p+j,p+j+1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(clr,3))
  g.setIndex(ind);g.computeVertexNormals()
  return g
}
function lathe(root,material,x,y,z,points,n=96){
  return mesh(root,new T.LatheGeometry(points.map(([r,h])=>new T.Vector2(r,h)),n),material,x,y,z,false)
}
function label(c,w,h,id){
  c.translate(w/2,h/2)
  c.fillStyle='#111a23'
  c.beginPath();c.arc(0,0,249,0,TAU);c.fill()
  c.lineWidth=2;c.strokeStyle='#b3bfd2'
  c.beginPath();c.arc(0,0,233,0,TAU);c.stroke()
  c.lineWidth=5
  for(let i=0;i<80;i++){
    c.rotate(TAU/80);c.fillStyle=i%10?'#839097':'#dfb665'
    c.fillRect(-1.8,206,3.6,i%10?7:18)
  }
  c.textAlign='center'
  c.font='800 87px "Barlow Condensed"'
  c.fillStyle='#ffbf54'
  c.fillText('AX / 0'+id,0,10)
  c.fillStyle='#c9d1d2'
  c.font='500 21px "IBM Plex Mono"'
  c.fillText('6.8 W      DC 12 V',0,49)
  c.fillText('BRUSHLESS MOTOR',0,78)
  for(let j=-20;j<=20;j++)c.fillRect(j*4.4,96,j%3===0?3:1.5,36)
  c.lineCap='round'
  c.strokeStyle='#e6eacb'
  for(let j=0;j<4;j++){
    c.beginPath();c.moveTo(-53,-152+12*j)
    c.bezierCurveTo(-13,-183+12*j,16,-124+12*j,53,-152+12*j);c.stroke()
  }
}
export function impeller(world,a,x,z,r,dir,solid){
  const {root,main:m,detail:l}=a,y=14,id=dir<0?1:2
  solid(a,x,z,2*r,2*r,'FAN 0'+id,{circle:true})
  const rim=world.fanRim??=mat('Milled intake',{base:'#90a0ac',metal:.89,rough:.26})
  const enamel=world.fanPaint??=mat('Cooling shroud',{base:'#283643',metal:.6,rough:.337})
  const alloy=world.fanAlloy??=mat('Impeller • brushed alloy',{vertexColors:true,metal:.82,rough:.295})
  // Black inner well, perforated screen and concentric conductors below it.
  m.cyl('chip',graphite,x,4.81,z,r-.68,9.62,'drum')
  m.cyl('rubber',core,x,9.68,z,r-.36,.22,'drum')
  for(const k of [11.4,18.8])ring(root,world.m.accent,x,9.83,z,k,.12)
  for(let i=0;i<54;i++){
    const t=TAU*i/54
    l.box('chip','#324255',x+Math.sin(t)*14.7,10.04,z+Math.cos(t)*14.7,.62,.36,16.2,t)
  }
  // Turned inner and outer lips. The inside of the air passage falls into shade.
  lathe(root,enamel,x,0,z,[[r-4,.14],[r-1,.16],[r-.5,.49],[r-.5,11.87],[r,12.04],[r,14.43],[r-.56,15.31],[r-2,15.31],[r-2.6,14.81],[r-2.6,10.68],[r-2.83,9.66]])
  lathe(root,rim,x,0,z,[[r+.06,13.83],[r+.25,14.04],[r+.25,15.24],[r-.12,15.62],[r-.83,15.62],[r-1,15.31],[r-2,15.31],[r-2.03,15.71],[r-2.28,15.71],[r-2.78,15.19],[r-2.78,13.94]])
  ring(root,world.m.accent,x,15.42,z,r-1.5,.109)
  ring(root,rim,x,11.73,z,r-.24,.36)
  ring(root,world.m.secondary,x,3.34,z,r-.18,.094)
  ring(root,rim,x,.71,z,r-.38,.35)
  for(let i=0;i<84;i++){
    const t=TAU*i/84,s=Math.sin(t),c=Math.cos(t)
    const X=R=>x+R*s,Z=R=>z+R*c,R=r-.29
    m.box('chrome',i%3?'#70808a':'#b1b2ad',X(R),6.17,Z(R),.37,10.72,.91,t)
    if(i%3===0){
      l.box('copper','#e9b059',X(R+.1),10.26,Z(R+.1),.53,.71,1.17,t)
      m.box('light','#ffdfa4',X(R+.33),9.52,Z(R+.33),.58,.24,.71,t)
      l.cyl('rubber',core,X(r-.34),15.67,Z(r-.34),.31,.12,'pin')
      l.cyl('chrome',titanium,X(r-.34),15.78,Z(r-.34),.206,.14,'pin')
      l.box('rubber',core,X(r-.34),15.86,Z(r-.34),.24,.032,.055,t+.9)
    }
    if(i%7===0){
      m.box('chrome',graphite,X(r+.28),14.61,Z(r+.28),1.83,1.48,.13,t)
      for(let k=-1;k<=1;k++)l.box('copper',gilt,X(r+.4),14.61+k*.31,Z(r+.4),1.45,.185,.21,t)
    }
  }
  const spin=group(root,'Impeller',x,y,z)
  world.fans.push({spin,rate:dir*1.38})
  const b=new Batch(spin,world.m,'Rotating assembly')
  const wing=blade(r,dir)
  for(let i=0;i<11;i++)b.put(wing,alloy,'#fff',0,-.58,0,1,1,1,i*TAU/11)
  const hub=r*.25
  lathe(spin,rim,0,0,0,[[hub*.78,-4.28],[hub,-3.09],[hub,1.09],[hub*.98,1.41],[hub*.9,1.59],[hub*.71,1.62],[hub*.67,1.46]],64)
  b.cyl('copper','#be723a',0,-.48,0,hub+.052,.33,'drum')
  b.cyl('chip',core,0,1.36,0,hub*.714,.43,'drum')
  ring(spin,world.m.secondary,0,1.62,0,hub*.858,.076,64)
  for(let i=0;i<9;i++){
    const t=TAU*i/9,dx=Math.sin(t)*hub*.773,dz=Math.cos(t)*hub*.773
    b.cyl('rubber',core,dx,1.64,dz,.28,.1,'pin')
    b.cyl('chrome',titanium,dx,1.71,dz,.18,.14,'pin')
  }
  b.flush(false)
  printed(spin,'Motor label',512,512,(c,w,h)=>label(c,w,h,id),0,1.586,0,hub*1.42,hub*1.42,0,-Math.PI*.5,.81,true)
}
