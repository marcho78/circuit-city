// One mesh per finish per viewing distance. The geometry helpers work in local
// board metres, with the boulevard along +X and the two lenses looking south.
import * as T from 'three/webgpu'
import {mat,raw,canvas,texture,group,TAU} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {Loft,span} from '../dgx/draft.js'

export const C={
  night:'#0b1520',shadow:'#121d29',ink:'#172a37',smoke:'#32435a',rim:'#778c9f',
  steel:'#a8bccc',pale:'#deebed',white:'#f8f4e8',pearl:'#decfaf',bronze:'#a56534',gold:'#e7a551',
  blue:'#2778c1',ice:'#73e4ff',lamp:'#c6edff',amber:'#ffb43e',sun:'#ffe0a2',hot:'#ff7b31'
}
export const sides=[-1,1]
export {Loft,span,rim,outline,shift,arc,plate,uvLength} from '../dgx/draft.js'

// Each workstation faces the glass. The test charts stay readable at street
// level without adding geometry or a separate material to individual rooms.
function workspace(c,rect,id,power){
  const a=id%3===0?'#f9b764':id%3===1?'#84f4df':'#80cdf8'
  const x=5+id%4*5, y=59+id%3*2
  const w=32+id%2*5
  rect(1,89,62,22,'#06132771')
  rect(3,89,58,1.2,'#a4c1df88')
  rect(x+w/2-1.2,y+20,2.4,88-y-20,'#192736')
  rect(x+w/2-6,86,12,1,'#1a2837')
  rect(1,87,62,2.7,'#132332')
  rect(x,y,w,21,'#0b1722')
  rect(x+.93,y+1,w-1.86,18.7,'#0e2131')
  if(power){
    const source=c.createRadialGradient(x+w/2,y+12,1,x+w/2,y+12,29)
    source.addColorStop(0,a+'3d');source.addColorStop(1,a+'00')
    rect(1,32,62,64,source)
    c.save();c.translate(x+1.6,y+1.7)
    c.lineCap='round'
    c.lineWidth=.72;c.strokeStyle=a
    const line=(...p)=>{
      c.beginPath();c.moveTo(p[0],p[1])
      for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
      c.stroke()
    }
    if(id%3===0){
      for(let i=0;i<3;i++){
        c.beginPath();c.arc(10,9,7-i*2,i*.7,Math.PI*(1.8+i*.03));c.stroke()
      }
      line(10,10,15,5,20,5,23,2)
      for(let i=0;i<4;i++)rect(20,8+i*2,5+i%2*3,.87,a)
    }else if(id%3===1){
      line(2,15,9,6,10,2);line(19,15,13,6,13,2)
      line(10,15,11,11);line(11,9,11.6,6)
      rect(6,9,3.52,2.41,'#ffa252');rect(13,6,2.4,1.6,'#f1ffc2')
      for(let i=0;i<5;i++)rect(21,3+i*2.6,4+(i*3)%5,.78,a)
    }else{
      const m=Array.from({length:22},(_,i)=>[i+1,9+Math.cos(.25*i)*3+Math.sin(.47*i)*4])
      line(...m.flat())
      for(let i=1;i<8;i++)rect(3*i,13-.5*(i%4),1.54,3+.5*(i%4),a+'c0')
      rect(25,2,2,3,'#ffba60')
    }
    c.restore()
    rect(x+2,y+19.6,1.68,.65,a)
    rect(x-1,89,w+1,.51,a+'b7')
  }
  if(id%2===0){
    const desk=x>10?6:53
    rect(desk-2,81,6,6,'#1d2c35')
    rect(desk-1,78,4,3,'#536a78')
    rect(desk+.6,79,1.2,9,'#152234')
  }
}

function windows(){
  const rng=random(1568)
  const atlas=canvas(1536,1536,c=>{
    c.scale(1.5,1.5)
    c.fillStyle='#071523';c.fillRect(0,0,1024,1024)
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
    for(let i=0;i<8;i++)for(let j=0;j<16;j++){
      const x=j*64,y=i*128,s=rng()
      const tone=s<.24?'#102231':s<.59?'#1a3951':s<.79?'#426383':s<.94?'#ffd192':'#d9eeff'
      const g=c.createLinearGradient(x,y,x+12,y+112)
      g.addColorStop(0,'#111821');g.addColorStop(.17,tone);g.addColorStop(.54,tone);g.addColorStop(.99,'#12222e')
      rect(x+1,y+1,62,112,g)
      if(s>.54){
        rect(x+4,y+16,57,1.5,'#ffe3a5')
        rect(x+26,y+12,22,3,'#fff0cf')
        rect(x+43,y+42,2,61,'#12243889')
      }
      if(s>.26){
        c.save();c.translate(x,y)
        rect(4,19,56,1,'#c8daea75')
        rect(4,25,56,.6,'#bad3e555')
        workspace(c,rect,11*i+7*j,s>.45)
        c.restore()
      }
      const shade=Math.floor(rng()**3*18)
      for(let j=0;j<shade;j++)rect(x+1,y+7+j*4.9,62,2,'#141b25a0')
      rect(x+61,y+3,2,109,'#c2dbea37')
      rect(x+2,y+6,.67,104,'#e6eee750')
      rect(x+2,y+109,59,1.7,'#9bb0c844')
      rect(x,y+114,64,2,'#7b9aae')
      rect(x,y+118,64,2,'#263a48')
    }
  })
  const map=texture(atlas,true,4)
  map.name='Autonomy Bay · perception lab and optical test bays'
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

function photovoltaic(){
  const rng=random(413)
  const image=canvas(512,512,c=>{
    c.fillStyle='#416175';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const x=i*64,y=j*64
      c.fillStyle=['#153852','#284963','#243f58','#21435e'][Math.floor(rng()*4)]
      c.beginPath();c.roundRect(x+.8,y+.8,62.4,62.4,5);c.fill()
      c.fillStyle='#abc4de24';for(let q=0;q<10;q++)c.fillRect(x+3,y+4+q*6,58,1)
      c.fillStyle='#8199b0';c.fillRect(x+17,y+2,1,60);c.fillRect(x+48,y+2,1,60)
    }
  })
  const map=texture(image,true,4)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Fresnel bands, scattered blue caustics and a narrow warm strip reflection.
// This artwork is projected onto a convex glass front element.
function coating(warm=false){
  const image=canvas(640,640,c=>{
    c.scale(640/768,640/768)
    c.translate(384,384)
    const g=c.createRadialGradient(0,0,0,0,0,384)
    const palette=warm?
      [[0,'#0d1021'],[.24,'#21162f'],[.35,'#693742'],[.43,'#180e1c'],[.68,'#573151'],[.81,'#2c385f'],[.94,'#743d2e'],[1,'#ffc271']]:
      [[0,'#050713'],[.29,'#051221'],[.38,'#164967'],[.46,'#07132e'],[.6,'#1a4671'],[.83,'#281758'],[.92,'#0a3247'],[1,'#3fb5c7']]
    for(const [p,col] of palette)g.addColorStop(p,col)
    c.fillStyle=g;c.fillRect(-384,-384,768,768)
    if(warm)c.rotate(1.481)
    c.globalCompositeOperation='screen'
    function highlight(x,y,r,col){
      const grad=c.createRadialGradient(x,y,0,x,y,r)
      grad.addColorStop(0,col);grad.addColorStop(.54,col+'48');grad.addColorStop(1,col+'00')
      c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2)
    }
    highlight(-158,-184,190,warm?'#ffb178':'#66caff')
    highlight(194,172,177,warm?'#e45535':'#7556db')
    highlight(217,-76,122,warm?'#a25b7e':'#1288ce')
    highlight(-191,236,109,'#ef8e5f')
    highlight(-116,-146,39,'#d0ffff')
    highlight(61,98,23,'#8bdedf')
    for(const [x,y,s,a,b,w,col] of [
      [0,0,363,.55,4.01,5,'#7ae9ff8b'],[-44,-41,211,3.97,4.94,21,'#dfedff8f'],
      [-41,-40,185,3.96,4.35,7,'#b6fbff7d'],[0,8,303,.49,1.64,14,'#7483ed71'],
      [0,0,317,1.71,2.63,6,'#ecb77875'],[0,0,252,0,TAU,2,'#84dfff5a']
    ]){
      c.strokeStyle=col;c.lineWidth=w
      c.beginPath();c.arc(x,y,s,a,b);c.stroke()
    }
  })
  return texture(image,true,4)
}
export function atelier(a,solid){
  const root=group(a.root,'Autonomy Bay • architecture')
  const close=group(a.detail.root,'Autonomy Bay • finish')
  const office=windows(),solar=photovoltaic(),coated=coating(),warm=coating(true)
  const finishes={
    frame:mat('Brushed titanium',{rough:.285,metal:.78}),
    hull:mat('Carbon shell',{rough:.38,metal:.58}),
    copper:mat('Champagne alloy',{rough:.253,metal:.77}),
    window:mat('Vision offices',{map:office,emissiveMap:office,emissive:'#fff',emissiveIntensity:.71,rough:.198,metal:.53}),
    photovoltaic:mat('Autonomy Bay • solar roof',{map:solar,rough:.174,metal:.66}),
    enamel:mat('Optical ceramic',{rough:.129,metal:.41}),
    shop:mat('Lobby glass',{rough:.149,metal:.51,transparent:true,depthWrite:false,opacity:.21}),
    citrine:mat('Amber lens coating',{map:warm,emissiveMap:warm,emissive:'#fff',emissiveIntensity:.87,rough:.092,metal:.48,transparent:true,depthWrite:false,opacity:.67}),
    glass:mat('Lens coating',{map:coated,emissiveMap:coated,emissive:'#fff',emissiveIntensity:.87,rough:.091,metal:.47,transparent:true,depthWrite:false,opacity:.65}),
    lamps:raw('Vision interior lights','#fff',2.37)
  }
  const d={root,fine:{}}
  for(const [k,m] of Object.entries(finishes)){
    m.side=T.DoubleSide;m.forceSinglePass=true
    d[k]=new Loft()
    d.fine[k]=new Loft()
  }
  function component(id,x,z,w,depth,roof,opts={}){
    solid(a,x,z,w,depth,id,{margin:1.45,...opts,roof})
  }
  function finish(){
    for(const [k,m] of Object.entries(finishes)){
      const shadow=!m.transparent&&!m.isMeshBasicMaterial
      d[k].publish(root,m,m.name,shadow)
      d.fine[k].publish(close,m,m.name,false)
    }
  }
  return {a,d,main:a.main,detail:a.detail,component,finish,coatings:[finishes.glass,finishes.citrine]}
}
