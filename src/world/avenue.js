import * as T from 'three/webgpu'
import {cabStops,cabRoute,cabLength} from './cab/route.js'
import {canvas,texture,mesh,mat,printed,group,PI} from '../render/parts.js'
import {random} from './layout.js'

const brass='#d7983f',silver='#a8b2b0',ink='#17252d'
function roadPrint(){
  return texture(canvas(1024,256,(g,w,h)=>{
    const rng=random(3918),data=g.createImageData(w,h)
    for(let i=0;i<w*h;i++){
      const y=Math.floor(i/w),x=i%w
      const grit=16*(rng()+rng()-1)
      const tracks=Math.cos(y*.051)
      const stagger=x%256<2?-11:0
      const value=grit+tracks*3+stagger
      data.data.set([38+value,49+value,59+value,255],i*4)
    }
    g.putImageData(data,0,0)
    g.fillStyle='#060d16'
    g.fillRect(0,0,w,21);g.fillRect(0,h-21,w,21)
    for(const s of [1,-1]){
      const y=s>0?0:h
      g.fillStyle='#cb9650';g.fillRect(0,y+2*s,w,4*s)
      g.fillStyle='#f7deaa';g.fillRect(0,y+17*s,w,3*s)
      for(let k=0;k<18;k++){
        g.fillStyle=k%3===0?'#f8cb66':'#5e625e'
        g.fillRect(k*w/18+6,y+9*s,35,s*4)
      }
      for(let k=0;k<4;k++){
        g.strokeStyle='#626b70';g.lineWidth=1.85
        g.beginPath();g.arc(k*256+10,y+30*s,3,0,PI*2);g.stroke()
        for(let j=0;j<6;j++)g.fillRect(k*256+172+j*5,y+26*s,1.5,9*s)
      }
    }
    // Arrowheads repeat with the pitch of the electrical contacts.
    for(let i=0;i<2;i++){
      const x=470+36*i
      g.strokeStyle='#ead9ad';g.lineWidth=6
      g.beginPath();g.moveTo(x-26,90);g.lineTo(x+1,128);g.lineTo(x-26,166);g.stroke()
    }
  }),true,8)
}
function roadway(world){
  const xyz=[],uv=[],faces=[],batches=[]
  const metres=14.42,steps=Math.ceil(cabLength/.68)
  for(let j=0;j<=steps;j++){
    const s=j/steps*cabLength,p=cabRoute(s)
    const dx=Math.sin(p.angle),dz=Math.cos(p.angle)
    const k=xyz.length/3
    for(const offset of [-1.564,1.564]){
      xyz.push(p.x+dx*offset,.011,p.z+dz*offset)
      uv.push(s/metres,offset<0?1:0)
    }
    if(!j)continue
    // Cable bridges have their own gold guide strips and inlaid roadbed.
    const mid=cabRoute((j-.5)*cabLength/steps)
    if(mid.z>(mid.x<0?90:107)&&mid.z<138)continue
    faces.push(k-2,k-1,k,k-1,k+1,k)
    if(!(j%12))batches.push(p)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces);geo.computeVertexNormals()
  const map=roadPrint()
  map.wrapS=T.RepeatWrapping
  const surface=mat('Gold Loop • carbon inlay',{map,rough:.49,metal:.49,polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-1})
  mesh(world.scene,geo,surface,0,0,0,false)
  for(const q of batches){
    const a=q.z<130?world.areas[0]:world.fsd
    for(const edge of [-1,1]){
      const x=q.x+Math.sin(q.angle)*edge*1.44,z=q.z+Math.cos(q.angle)*edge*1.44-a.b.z
      a.detail.box('light','#f7b14e',x,.038,z,.87,.018,.032,q.angle)
    }
  }
}
function stand(a,q,i){
  const m=a.main,l=a.detail
  const sign=i<3?1:-1
  const x=q.x-3.77*sign,z=q.z-a.b.z+3.51*sign
  const code='G0'+(i+1)
  a.solids.push({x,z,w:.78,d:.47})
  m.round('copper',brass,x,.077,z,.84,.13,.55)
  m.round('chip',ink,x,1.175,z,.62,2.27,.29)
  for(const dx of [-1,1]){
    m.round('chrome',silver,x+dx*.327,1.321,z,.072,2.58,.34)
    l.box('light','#ffbb63',x+dx*.364,1.963,z,.014,1.05,.091)
    l.box('copper',brass,x+dx*.363,.601,z,.025,.83,.14)
    for(let j=0;j<7;j++)l.box('rubber','#091315',x+dx*.365,.43+.071*j,z,.03,.03,.18)
  }
  m.round('copper',brass,x,2.42,z,.759,.48,.35)
  m.round('light','#ffd171',x,2.675,z,.63,.04,.19)
  const p=group(a.detail.root,'Cybercab call point '+code,x,0,z)
  for(const side of [-1,1]){
    printed(p,'Cybercab × '+q.name,384,960,(g,w,h)=>{
      g.fillStyle='#111e26';g.fillRect(0,0,w,h)
      g.fillStyle='#ffbc39';g.fillRect(0,0,w,252)
      g.textAlign='center';g.font='800 180px "Barlow Condensed"';g.fillStyle='#101b23'
      g.fillText(code,192,190)
      g.font='800 76px "Barlow Condensed"';g.fillStyle='#f8f5e5';g.fillText('CYBERCAB',192,364,331)
      g.font='500 31px "IBM Plex Mono"';g.fillStyle='#ffbf51';g.fillText('G O L D   L O O P',192,427,311)
      g.fillStyle='#ffffff42';g.fillRect(29,476,323,3)
      g.font='700 54px "Space Grotesk"';g.fillStyle='#f7fcff'
      const names=q.name.split(' ')
      g.fillText(names[0],192,565,342);g.fillText(names[1],192,621,342)
      g.font='500 35px "IBM Plex Mono"';g.fillStyle='#83fbe6'
      g.fillText('CALL A CAB',192,855)
      g.strokeStyle='#79f7dd';g.lineWidth=7;g.beginPath()
      g.roundRect(169,695,47,85,8);g.stroke();g.fillRect(184,764,17,4)
      g.fillStyle='#ffffff2e';g.fillRect(29,914,323,3)
    },0,1.78,side*.184,.673,1.7,side<0?PI:0,0,.84)
    for(let j=0;j<7;j++)l.box('chrome',silver,x,.27+j*.079,z+side*.153,.43,.014,.022)
  }
  // G01 fits between the call point and C627, just behind the metal curb.
  const compact=i===0,cz=q.z-a.b.z,mx=compact?q.x-1.5:q.x
  const width=compact?3.30:5.69,studs=compact?4:7
  l.round('chip','#152630',mx,.022,cz+sign*(compact?3.32:3.164),width,.037,compact?1.73:2.044)
  l.box('light','#ffc457',mx,.057,cz+sign*(compact?2.493:2.266),width-.17,.019,.056)
  for(let j=-studs;j<=studs;j++)for(const v of [2.57,2.73]){
    l.cyl('copper',brass,mx+j*.345,.054,cz+sign*v,.047,.022,'pin')
  }
  printed(a.detail.root,'Pickup '+code,768,112,(g,w,h)=>{
    g.fillStyle='#14252e';g.fillRect(0,0,w,h)
    g.font='500 73px "IBM Plex Mono"';g.textAlign='center'
    g.fillStyle='#efc580';g.fillText(code+'   /   PICKUP',w/2,83)
  },mx,.061,cz+sign*3.51,compact?2.94:4.12,compact?.422:.592,sign>0?0:PI,-PI/2,.91)
  return [x,z+a.b.z]
}
export function addAvenue(world){
  roadway(world)
  world.callPoints=cabStops.map((p,i)=>stand(i<3?world.areas[0]:world.fsd,p,i))
}
