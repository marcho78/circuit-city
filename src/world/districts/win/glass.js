import * as T from 'three/webgpu'
import { canvas, texture, mat, TAU } from '../../../render/parts.js'
import { random } from '../../layout.js'

// Paint a row of adjacent rooms. Faces share their lighting, exposed mullions,
// reflected floor slabs and blind tracks, but have distinct sightlines indoors.
export const COLS=32, FLOORS=12
export function offices() {
  const r=random(7012)
  const lit=canvas(COLS*64,FLOORS*128,(c,w,h)=>{
    c.fillStyle='#04192a';c.fillRect(0,0,w,h)
    function rect(ink,x,y,w,h) {
      c.fillStyle=ink;c.fillRect(x,y,w,h)
    }
    function gradient(x,y,d,top,middle,bottom) {
      const g=c.createLinearGradient(x,y,x,y+d)
      g.addColorStop(0,top);g.addColorStop(.5,middle);g.addColorStop(1,bottom)
      return g
    }
    function books(x,y,n) {
      for(let j=0;j<n;j++){
        rect('#02101c7a',x,y+j*10,32,10)
        for(let t=1;t<29;t+=2+r()*3)rect(r()>.5?'#fdac6046':'#dcf5ff50',x+t,y+2+j*10,1+r()*1.7,7)
        rect('#0b2334bd',x,y+9+j*10,32,1.4)
      }
    }
    function plant(x,y,h){
      rect('#0c2331cb',x-.9,y-h,1.5,h)
      rect('#1e2930de',x-6,y-12,12,12)
      for(let j=0;j<18;j++){
        c.beginPath()
        const dx=(r()-.5)*14,dy=r()*h*.55
        c.ellipse(x+dx,y-h+dy,2,3+r()*6,dx*.18,0,TAU)
        c.fillStyle=r()>.6?'#113c39c9':'#0e242eb5';c.fill()
      }
    }
    function screen(x,y,w){
      rect('#0b1c2de9',x,y,w,14)
      rect(r()>.58?'#3383aa90':'#061520b5',x+1,y+1,w-2,12)
      rect('#112235f1',x+w*.5-1.3,y+14,2.6,4)
      rect('#112235d6',x+w*.5-5,y+17,10,1)
    }
    function chair(x,y){
      rect('#03101ce9',x-6,y-18,12,20);rect('#03101ce9',x-7,y-1,16,4)
      rect('#03101ce9',x-1,y,2,9);rect('#03101ce9',x-6,y+9,12,1.7)
      rect('#b3d8d222',x-5,y-17,10,13)
    }
    for(let j=0;j<FLOORS;j++) {
      let shade,level,blind,wood
      for(let i=0;i<COLS;i++) {
        c.save()
        c.translate(i*64,j*128)
        if(i===0||r()>.57) {
          level=r()
          shade=level<.24?'#0c2643':level<.48?'#164664':level<.65?'#285476':level<.75?'#5d9db6':level<.82?'#b3dceb':level<.92?'#dc9a62':'#f4e2c4'
          blind=r()<.45?r()**1.8*21:0
          wood=r()<.29
        }
        const dark=level<.46
        rect(shade,0,0,64,118)
        rect(gradient(0,0,116,'#001827af','#00000019','#041524db'),0,0,64,116)
        c.beginPath();c.rect(0,0,64,116);c.clip()
        // Partition shadows, bookshelves and task lights beyond the desks.
        const partition=(r()-.5)*50
        rect('#04152350',9+partition,22,3,66)
        if(wood)for(let n=0;n<8;n++)rect('#432b244b',n*4+partition+19,22,1.7,71)
        if(r()<.27)books(12+partition,43,4)
        else if(r()<.55) {
          const x=8+r()*19,y=40+r()*16
          rect('#0514299e',x,y,21,14);rect('#84d3f250',x+1,y+1,19,12)
          for(let n=0;n<5;n++)rect('#8ecaf688',x+3,y+4+n*1.6,4+r()*13,.63)
        }
        if(!dark) {
          rect('#fff1c24a',0,20,64,1.3)
          if(r()<.8){
            const x=r()*18
            rect('#fbefd765',x,9,36,5.8);rect('#fdfee4dd',x,10,36,2.3)
            rect('#ffffff7d',x+12,16,32,1.4)
          }else{
            const x=r()*49+8
            rect('#001625b0',x,0,1.1,29)
            rect('#001625cd',x-8,24,16,4);rect('#ffe5ae',x-7,28,14,2.1)
            rect(gradient(0,27,43,'#fff6c769','#e2a95821','#f6c65a00'),x-10,30,20,43)
          }
        }
        if(r()<.64){
          const y=78+r()*7
          rect('#061621dc',1,y,64,3)
          rect('#031322b3',6,y+2,2,24);rect('#031322b3',56,y+2,2,24)
          if(r()<.79)screen(r()*18,y-18,17+r()*9)
          if(r()<.27)screen(39+r()*6,y-18,18)
          if(r()>.5)chair(28+r()*24,96)
          if(r()>.75)plant(52,y,29)
        }else if(r()<.6) {
          plant(9+r()*42,104,49+r()*14)
        }else{
          rect('#0f2131d8',14+partition,80,43,22)
          rect('#0a1929e5',18+partition,91,36,4)
          rect('#132334db',1,101,64,4)
        }
        rect('#bfdeff40',0,0,1,108)
        for(let n=0;n<blind;n++){
          rect('#061123ae',1,5+n*4.2,62,2.15)
          rect('#97c4db44',1,7+n*4.2,62,.79)
        }
        rect('#011122bf',0,0,1.9,116)
        rect('#98bed080',2,0,1,111)
        rect('#01182b',0,108,64,8)
        c.restore()
        rect('#062134',i*64,j*128+116,64,12)
        rect('#75aacf6e',i*64,j*128+117,64,1)
      }
    }
  })
  const map=texture(lit,true,4)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.name='Memory Gardens • office interiors'
  return mat('Sapphire vision glass',{map,metal:.52,rough:.174,emissiveMap:map,emissive:'#fff',emissiveIntensity:.85,vertexColors:true})
}

// A continuous slatted timber gallery behind the first row of glass.
// Copper plotter drawings are built into the illuminated wall panels.
export function displays(){
  const r=random(956)
  const lit=canvas(2048,512,(c,w,h)=>{
    const gradient=(a,b,d,e,...colors)=>{
      const g=c.createLinearGradient(a,b,d,e)
      colors.forEach((x,i)=>g.addColorStop(i/(colors.length-1),x))
      return g
    }
    const varnish=gradient(0,0,0,512,'#181b1e','#c88e58','#7b4e39','#493327','#191a1d')
    c.fillStyle=varnish;c.fillRect(0,0,w,h)
    for(let i=0;i<256;i++){
      c.fillStyle=r()<.37?'#54270867':'#f7dfc232';c.fillRect(i*8,0,7,h)
      c.fillStyle='#160f1385';c.fillRect(i*8,0,1.7,h)
      c.fillStyle='#ffdfa95a';c.fillRect(i*8+2,0,1,h)
    }
    for(let j=0;j<4;j++){
      const w=386
      c.save()
      c.translate(512*j+63,63)
      const light=c.createRadialGradient(w*.5,18,26,w*.5,18,345)
      light.addColorStop(0,'#fff9bbef');light.addColorStop(1,'#ffcb8000')
      c.fillStyle=light;c.fillRect(-57,-64,w+114,h)
      c.fillStyle='#181e26';c.fillRect(-6,0,w+12,343)
      c.fillStyle=gradient(0,0,w,332,...[
        ['#448587','#102a42'],['#70bee6','#1c4494'],['#dfb164','#b45046'],['#bca4ce','#1e347a']
      ][j])
      c.fillRect(0,6,w,325)
      c.strokeStyle='#f3ecddbc';c.lineWidth=2
      c.beginPath();c.rect(0,6,w,325);c.clip()
      const draw=x=>Math.sin(x*.011+j*1.6)*Math.cos(x*.016+.9)*97
      for(let line=-21;line<=21;line++){
        c.beginPath()
        c.strokeStyle=line%4?'#ffd6a2cc':'#f4f9ff'
        for(let x=0;x<=w;x+=4)c.lineTo(x,163+line*6+draw(x+line*3))
        c.stroke()
      }
      c.fillStyle='#f4f5d0'
      c.beginPath();c.arc(96+j*53,64+j*33,20+j*6,0,TAU);c.fill()
      c.restore()
    }
    c.fillStyle='#1e2833';c.fillRect(0,0,w,38);c.fillRect(0,473,w,39)
    c.fillStyle='#f9e1b9';c.fillRect(0,32,w,5)
    c.fillStyle='#8e725b';c.fillRect(0,471,w,2)
  })
  const map=texture(lit,true,6)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.name='Copper wave gallery'
  return mat('Gallery lighting',{map,metal:.03,rough:.57,emissiveMap:map,emissive:'#ffe8c7',emissiveIntensity:.87,vertexColors:true})
}

// Three continuously lit interiors. Textured shelves sit beyond the separate
// counters, lamps, plant stands and window mullions of the PCIe market.
export function stockrooms() {
  const r=random(687)
  const lit=canvas(1536,1152,(c,w,h)=>{
    const rect=(col,x,y,s,t)=>{c.fillStyle=col;c.fillRect(x,y,s,t)}
    const circle=(col,x,y,r)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
    const metals=['#764936','#ceb07e','#8c634f','#eadaac','#b15e38']
    const books=['#44596e','#f4cd8b','#819594','#cc754e','#cdb69c','#796759','#d79d74','#b5a47a','#e6b175']
    for(let row=0;row<3;row++){
      c.save();c.translate(0,row*384)
      const steel=row===2,top=steel?'#265070':'#754230'
      rect(top,0,0,w,384)
      for(let i=0;i<12;i++){
        const x=i*128
        rect(steel?'#0b1f39':'#432b24',x+6,35,116,292)
        const menu=row===1&&i%4===1
        if(menu){
          rect('#243431',x+9,45,111,210)
          c.textAlign='center';c.font='17px "Barlow Condensed"';c.fillStyle='#ffdba5'
          c.fillText('AMBER   CAFE',x+63,77)
          for(let j=0;j<13;j++){
            rect(j%4?'#eee6ba89':'#ffde85cc',x+17,94+j*11,22+r()*38,2)
            rect('#ddcdab8e',x+92,94+j*11,17,2)
          }
        }
        for(let k=0;k<5;k++) {
          if(menu&&k!==4)continue
          const y=37+k*57
          const g=c.createLinearGradient(x,y,x,y+57)
          g.addColorStop(0,steel?'#74d6ffe8':'#ffd09fc9');g.addColorStop(.58,steel?'#34667d56':'#bd755343');g.addColorStop(1,'#06121e00')
          rect(g,x+7,y,114,57)
          if(row===0){
            let off=10
            while(off<107){
              const a=4+r()*9,b=22+r()*21
              rect(books[Math.floor(r()*books.length)],x+off,y+49-b,a,b)
              rect('#fbe6b495',x+off+1,y+51-b,a-2,2)
              rect('#4e301b80',x+off+1,y+55-b,a-2,.86)
              rect('#3e261d92',x+off,y+48-b,1.1,b)
              off+=a+.85
            }
          }else if(row===1){
            for(let j=0;j<4;j++){
              const u=x+j*26+17,v=y+22+r()*6
              const c=metals[Math.floor(r()*metals.length)]
              rect(c,u,v,18,y+51-v)
              rect('#fde0ae',u+2,v+6,14,12)
              rect('#5e3a23',u-1,v-3,19,3)
              rect('#ffeaae9f',u+1,v+1,2,y+49-v)
            }
          }else{
            for(let j=0;j<3;j++){
              const u=x+j*34+19
              rect('#041524',u,y+15,29,35)
              circle('#4b7684',u+14,y+36,10)
              circle('#112533',u+14,y+36,7.3)
              circle('#92c4c9',u+15,y+35,3.2)
              rect('#e3784c',u+4,y+19,6,2)
            }
          }
          rect('#0b1420',x+6,y+51,116,6);rect(steel?'#74979d':'#dd9c67',x+7,y+52,114,3)
          rect(steel?'#bdf1ff':'#ffe8b1',x+8,y,112,1.7)
        }
        rect('#edb97688',x+2,26,1.47,308)
        rect('#312b2c',x+7,324,114,54);rect('#c09c6f',x+28,334,24,2)
      }
      const shade=c.createLinearGradient(0,0,0,384)
      shade.addColorStop(0,'#021425bd');shade.addColorStop(.37,'#30150811')
      shade.addColorStop(.66,'#29151055');shade.addColorStop(1,'#0a1018de')
      rect(shade,0,0,w,384);rect('#e5d7b4',0,22,w,2.1);c.restore()
    }
  })
  const map=texture(lit,true,4)
  map.wrapS=T.RepeatWrapping;map.name='Books, coffee and audio'
  return mat('Market displays',{map,metal:.057,rough:.61,emissiveMap:map,emissive:'#ffedde',emissiveIntensity:1.24,vertexColors:true})
}
