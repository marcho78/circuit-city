import * as T from 'three/webgpu'
import {PI,TAU,mesh,mat,printed,plane,canvas,texture,Batch} from '../../render/parts.js'
import {lobbyFloor as floor,towerCenter as center,galleryHeight, galleryFront,furnishPlan} from './plan.js'
import {random} from '../layout.js'

const bronze='#c18752',light='#ffdb9a',steel='#bfcac8',jade='#64ffdb',porcelain='#fff2d2',ink='#11232b'
const face=(c,str,x,y,px,col,font='Barlow Condensed',align='center')=>{
  c.fillStyle=col;c.textAlign=align;c.textBaseline='middle'
  c.font=(font[0]==='I'?'500 ':'800 ')+px+'px "'+font+'",sans-serif'
  c.fillText(str,x,y,str==='SKY GALLERY'?430:c.canvas.width-45)
}
const mono='IBM Plex Mono'
function timber(){
  const rng=random(13)
  return texture(canvas(768,768,c=>{
    for(let i=0;i<24;i++){
      c.fillStyle=['#684436','#664330','#78503c','#7c5640'][Math.floor(rng()*4)]
      c.fillRect(i*32,0,32,768)
      c.fillStyle='#38281f';c.fillRect(i*32,0,1,768)
      for(let j=0;j<110;j++){
        c.fillStyle=rng()<.48?'#fabb6b35':'#2a191933'
        c.fillRect(i*32+rng()*31,rng()*768,.6+1.2*rng(),rng()*135)
      }
    }
  }))
}
function skyDeck(a,panels){
  // The deck clears the existing glass parapet of the second setback.
  const y=galleryHeight,b=a.main,d=a.detail
  const perimeter=[[-4.69,6.5],[-4.69,8.11]]
  for(let i=1;i<=32;i++){
    const x=-4.69*Math.cos(i*PI/32)
    perimeter.push([x,galleryFront(x)])
  }
  perimeter.push([4.69,6.5])
  const top=new T.Shape(perimeter.map(([x,z])=>new T.Vector2(x,-z)))
  const slab=new T.ExtrudeGeometry(top,{depth:.265,bevelSegments:3,bevelThickness:.049,bevelSize:.053,steps:1})
  slab.rotateX(-PI/2)
  mesh(a.root,slab,mat('Gallery • spun brass',{base:bronze,rough:.31,metal:.781}),0,y-.319,center).name='Gallery apron'
  const planks=new T.ShapeGeometry(top)
  const uvs=planks.attributes.uv
  for(let j=0;j<uvs.count;j++)uvs.setXY(j,.5+uvs.getX(j)/9.58,(uvs.getY(j)+11.2)/4.81)
  planks.rotateX(-PI/2)
  mesh(a.root,planks,mat('Terrace • oiled walnut',{map:timber(),rough:.344,metal:.208}),0,y-.001,center).name='Gallery inlay'
  for(let i=1;i<perimeter.length;i++){
    const [x,u]=perimeter[i-1],[j,w]=perimeter[i]
    const z=u+center,v=w+center
    b.beam('chrome',steel,[x,y+1.022,z],[j,y+1.022,v],.051,.089)
    b.beam('chrome',steel,[x,y+.045,z],[j,y+.045,v],.103,.09)
    b.beam('accent','#9ac9c0',[x,y-.175,z],[j,y-.175,v],.044,.147)
    panels.beam('glass','#d9f4ff',[x,y+.558,z],[j,y+.558,v],.948,.029)
    if(i%2||i===2)d.cyl('chrome',steel,x,y+.59,z,.023,.854,'pin')
    if(i%4===3)d.cyl('light',light,x*.944,y+.008,z-.26,.057,.012)
  }
  for(const s of [-1,1]){
    for(const x of [1.8,3.93])b.beam('chrome',steel,[x*s,y-2.02,center+7.89],[x*s,y-.34,center+9.57],.228,.112,'round')
    d.round('chrome',bronze,.618*s,y+1.19,center+7.17,1.22,2.4,.19)
    d.box('light',light,1.235*s,y+1.17,center+7.29,.033,2.38,.049)
  }
  d.round('chip',ink,0,y+2.61,center+7.16,2.8,.48,.265)
  printed(a.detail.root,'Tower lift • return',768,120,(c,w,h)=>{
    c.fillStyle=ink;c.fillRect(0,0,w,h)
    face(c,'SKY GALLERY',31,63,71,porcelain,'Barlow Condensed','left')
    face(c,'↓  LOBBY',728,65,40,jade,mono,'right')
  },0,y+2.61,center+7.302,2.71,.42)
}
function concierge(a,world){
  const z=center+6.03
  const b=a.detail
  // Split bronze fins spread out to hold a floating stone counter.
  b.round('chip','#302727',0,floor+.508,z,3.59,.943,.576)
  b.round('chrome',bronze,0,floor+.104,z,3.64,.158,.621)
  b.round('light',light,0,floor+.17,z,3.66,.044,.631)
  b.round('structure',porcelain,0,floor+1.035,z,3.875,.119,.76)
  b.round('chrome',bronze,0,floor+.945,z,3.757,.067,.685)
  for(let i=-17;i<=17;i++){
    b.beam('copper',i%3?bronze:'#e5b568',[i*.096,floor+.18,z+.28],[i*.104,floor+.955,z+.288],.053,.117,'round')
  }
  // Reception terminal, call key and a warm shade on the left.
  b.round('chrome',steel,-.32,1.724,z,.46,.048,.25)
  b.round('chrome',steel,-.326,1.818,z-.045,.061,.184,.042)
  b.round('chip','#283643',-.32,1.974,z,.58,.351,.045,.22,0,-.23)
  b.box('accent','#759996',-.315,1.98,z+.027,.112,.043,.008,.22,0,-.23)
  printed(a.detail.root,'Reception • elevator monitor',480,272,(c,w,h)=>{
    c.fillStyle='#0b2533';c.fillRect(0,0,w,h)
    face(c,'SKY GALLERY   /   12',24,41,26,light,mono,'left')
    for(let i=0;i<3;i++){
      c.fillStyle=i===1?'#57dabb':'#2a5760'
      c.fillRect(24,82+47*i,26,26)
      face(c,['OBSERVATION DECK','RECEPTION','PLATFORM'][i],68,96+47*i,24,porcelain,mono,'left')
    }
    c.fillStyle='#81fbe5';c.fillRect(24,h-25,402,2)
  },-.326,1.968,z-.026,.531,.295,PI+.22,.23)
  b.cyl('chrome',bronze,-1.569,1.73,z,.11,.044)
  b.cyl('chrome',bronze,-1.569,1.95,z,.017,.461)
  b.cyl('light',light,-1.569,2.17,z,.178,.127)
  b.cyl('copper',bronze,-1.569,2.245,z,.171,.036)
  b.round('chip',ink,1.03,1.91,z+.066,1.29,.4,.124)
  const card=printed(a.detail.root,'Lift directory',768,224,(c,w,h)=>{
    c.fillStyle='#081a24';c.fillRect(0,0,w,h)
    c.strokeStyle='#a7754b';c.lineWidth=4;c.strokeRect(6,6,w-12,h-12)
    face(c,'SKY GALLERY',37,81,96,porcelain,'Barlow Condensed','left')
    face(c,'12 ↑',733,80,64,jade,mono,'right')
    face(c,'LIFT   /   OBSERVATION DECK',38,171,29,'#ffd79e',mono,'left')
  },1.03,1.909,z+.131,1.244,.363)
  world.reception=card.mesh

  // Reflection and pools of spill light on the entrance floor.
  const rug=mat('Gallery • stone foyer',{metal:.37,rough:.251,map:texture(canvas(768,486,c=>{
    const rng=random(68)
    c.fillStyle='#172329';c.fillRect(0,0,768,486)
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      c.fillStyle='rgba(155,184,183,'+(.19+rng()*.028)+')'
      c.fillRect(i*64,j*61,63.5,60.5)
    }
    for(const x of [27,141,627,741]){
      c.fillStyle='#d5a56c';c.fillRect(x,0,1.52,486)
    }
    for(const x of [122,646])for(const y of [82,322]){
      const g=c.createRadialGradient(x,y,3,x,y,134)
      g.addColorStop(0,'#ffe2ae9b');g.addColorStop(1,'#c5a58700')
      c.fillStyle=g;c.fillRect(0,0,768,486)
    }
    c.fillStyle='#0e141bc6';c.fillRect(196,100,376,128)
    for(let i=0;i<6;i++){c.fillStyle='#e8ad66';c.fillRect(374,256+i*36,20,2)}
  }))})
  plane(a.detail.root,rug,0,floor+.009,center+7.056,7.66,5.1,0,-PI/2)
  // Doors with etched brass fillets + clearances around threshold.
  for(const s of [-1,1]){
    for(const dx of [-.51,0,.51])b.round('chrome',bronze,s*2.19+dx,1.91,center+4.485,.026,2.54,.039)
    b.box('light',light,s*2.19,3.223,center+4.492,1.243,.037,.044)
    b.cyl('chrome',steel,s*3.466,.77,center+7,.37,.3)
    b.cyl('secondary','#dbd0bf',s*3.466,.951,center+7,.318,.035)
    b.box('light',light,s*2.08,2.25,center+8.817,.037,3.11,.045)
    for(let i=0;i<3;i++)b.round('light',light,2.582*s,.2*i+.208,center+12.181-.303*i,4.6,.029,.049)
  }
}
function exhibition(a){
  // Light prints beside the lift diagram the copper pairs and blower bearings.
  for(let j=0;j<2;j++){
    const s=j?1:-1
    for(let k=0;k<3;k++){
      const x=(k-1)*2.36
      const z=center-4.373
      a.detail.round('copper',bronze,6.74*s,2.38,center+x,.121,2.88,2.037)
      printed(a.detail.root,'Thermal study 0'+(1+k+3*j),384,544,(c,w,h)=>{
        c.fillStyle='#0b1e2a';c.fillRect(0,0,w,h)
        for(let i=0;i<35;i++){
          c.lineWidth=i%5?1.5:3.37
          c.strokeStyle=i%4?'#80aeb6':k===1?jade:'#ffc575'
          c.beginPath()
          const t=(i+.5)*TAU/35
          c.ellipse(w*.5+22*Math.sin(t*k),239+18*Math.cos(t*j),80+k*12,156,t,0,PI*(.55+i/38))
          c.stroke()
        }
        face(c,'THERMAL STUDIES    /   0'+(1+k+3*j),w/2,472,16,porcelain,mono)
        c.strokeStyle=bronze;c.strokeRect(11,11,w-22,h-22)
      },6.81*s,2.38,center+x,1.96,2.78,s*PI/2,0,1.46)
      a.detail.round('chrome',bronze,x,2.246,z,2.231,2.968,.284)
      for(let l=0;l<10;l++){
        const h=.56+1.75*Math.sin(.238*l+.99*k)**2
        a.detail.cyl('light',l===0||l===9?jade:light,x+(l-4.5)*.203,2.18,z-.175,.048,h,'pin')
      }
    }
  }
}
export function reception(world,a){
  const wall=furnishPlan(a)
  const glass=mat('Extra-clear cast glass',{base:'#c4deee',metal:.63,rough:.097,transparent:true,opacity:.164,side:T.DoubleSide,depthWrite:false})
  const panels=new Batch(a.detail.root,{glass},'Glazing')
  for(const s of wall){
    panels.box('glass','#f6fbff',s.x,2.5,s.z,s.w,3.74,.022,Math.atan2(-s.uz,s.ux))
    panels.box('glass','#e9fffc',s.x,6.759,s.z,s.w,4.398,.022,Math.atan2(-s.uz,s.ux))
  }
  skyDeck(a,panels)
  panels.flush(false)
  concierge(a,world)
  exhibition(a)
  world.addResidents=cast=>{
    // Four attendants share the same stitched garments, hands, eyes and facial
    // rig as the travelling public. The concierge turns toward visitors.
    for(const [i,[id,x,y,z,heading,action]] of [
      [23,-1.06,floor,5.203,.21,'converse'],[6,8.39,floor,.28,-1.46,'stand'],
      [16,-5.4,4.7,6.86,1.1,'phone'],[13,6.9,4.7,5.69,.53,'stand']
    ].entries()){
      const style={...cast[id].style,bagType:'none',hasScarf:false,archetype:i>0?0:1,longCoat:!!i}
      if(i===0)Object.assign(style,{coatColor:'#236162',shirtColor:'#fff0cf',hairColor:'#40221d',skinColor:'#be8768',heightScale:1.051,longHair:true})
      cast.push({role:'resident',style,pose(t){
        const dx=world.camera.position.x-x,dz=world.camera.position.z-center-z
        const looking=i===0&&Math.abs(dx)<3&&dz>.36&&dz<6
        return {x,y,z:center+z,heading,speed:0,arcDist:0,visibilityScale:1,
          idleStyle:action,lookPitch:i===1?-.042:.035,
          lookYaw:looking?Math.max(-.55,Math.min(.55,Math.atan2(dx,dz)-heading)):.15*Math.sin(t*.638+id)}
      }})
    }
  }
}
