import {canvas,texture,raw} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {TAU,sin,cos,white,graphite,ink,steel,cyan,amber} from './form.js'

// Original diagram plates. Each screen has a night-sky illustration, a
// route, and one human-scale caption about the equipment in front of it.
function plates(){
  const rng=random(1227)
  const w=512,h=800
  const map=texture(canvas(w*3,h,(c)=>{
    const text=(x,y,line,style,color='#eef4f9',max=429)=>{
      c.fillStyle=color;c.font=style;c.fillText(line,x,y,max)
    }
    const mono='500 21px "IBM Plex Mono",monospace'
    const small='500 18px "IBM Plex Mono",monospace'
    const dot=(x,y,r,color)=>{
      c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill()
    }
    const line=(pts,stroke,width)=>{
      c.beginPath()
      for(const p of pts)c.lineTo(...p)
      c.lineWidth=width;c.strokeStyle=stroke;c.stroke()
    }
    const drawCrystal=(x,y,r,k,hue)=>{
      const a=[x-r,y],b=[x,y-r*.48],d=[x+r,y],e=[x,y+r*.48]
      c.fillStyle=hue
      c.beginPath();[a,b,d,e].forEach(p=>c.lineTo(...p));c.closePath();c.fill()
      line([a,b,d,e,a],k,2.8)
      line([[x-r,y+9],[x,y+r*.48+9],[x+r,y+9]],k,1.21)
    }
    for(let i=0;i<3;i++){
      const color=[cyan,amber,'#a5b8ff'][i]
      c.save();c.translate(w*i,0);c.beginPath();c.rect(0,0,w,h);c.clip()
      const sky=c.createLinearGradient(0,0,360,720)
      sky.addColorStop(0,'#061325');sky.addColorStop(.52,['#10364d','#402826','#152243'][i])
      sky.addColorStop(1,'#071020');c.fillStyle=sky;c.fillRect(0,0,w,h)
      for(let j=0;j<660;j++)dot(12+rng()*487,141+rng()*389,rng()*1.6,rng()<.5?'#abcfefa6':'#ffefbf6c')
      c.strokeStyle='#e1fdff3b';c.lineWidth=2;c.strokeRect(12,12,w-24,h-24)
      c.fillStyle=color;c.fillRect(43,45,29,9)
      text(86,57,'07   /   ORBITAL EXCHANGE',mono,color)
      text(40,124,['STARLINK','COLOSSUS','PAD   07'][i],'700 59px "Space Grotesk",sans-serif')
      if(i===0){
        // Flat-panel rays above the illuminated limb of a planet.
        const g=c.createRadialGradient(385,573,109,385,573,220)
        g.addColorStop(0,'#091728');g.addColorStop(.75,'#1763a7');g.addColorStop(.95,'#20c1f7');g.addColorStop(1,'#fff4b7')
        dot(385,573,220,g)
        for(let j=0;j<8;j++){
          c.beginPath();c.ellipse(384,575,361,74+j*19,-.81,0,TAU)
          c.strokeStyle='#afd9e571';c.lineWidth=1.19;c.stroke()
        }
        c.save();c.translate(196,295);c.rotate(-.35)
        for(const s of [-1,1]){
          c.fillStyle='#3b81be';c.fillRect(35*s,-22,99*s,44)
          c.strokeStyle='#d3f6ff';c.strokeRect(35*s,-22,99*s,44)
          for(let k=0;k<6;k++)line([[s*(35+16.5*k),-22],[s*(35+16.5*k),22]],'#e5effa',1)
        }
        c.fillStyle='#d8eeea';c.fillRect(-33,-36,66,72)
        c.fillStyle=ink;c.fillRect(-24,-24,48,48)
        for(let j=-1;j<=1;j++)line([[0,36],[j*61,253]],'#88eaff9a',2)
        dot(0,0,13,color);c.restore()
        dot(396,216,3.9,amber)
      }else if(i===1){
        for(let k=0;k<32;k++){
          const a=(k+.5)/32*TAU
          line([[256+105*sin(a),386+54*cos(a)],[256+164*sin(a),423+83*cos(a)],
            [256+291*sin(a),498+161*cos(a)]],'#ebc68978',1.87)
        }
        for(let j=3;j>=0;j--)drawCrystal(256,244+j*61,172+j*3,j?color:'#d5f5ff','#14213d')
        drawCrystal(256,244,125,color,'#63402b')
        for(const a of [-1,1])for(const b of [-1,1])drawCrystal(256+a*22+b*24,232+a*12-b*11,42,color,'#183251')
        for(let k=0;k<12;k++)dot(143+19*k,403+1.49*k,2.91,color)
      }else{
        for(let i=0;i<3;i++){
          c.beginPath();c.arc(274,389,137+19*i,0,TAU)
          c.lineWidth=2;c.strokeStyle='#a4cdfb7c';c.stroke()
        }
        c.fillStyle='#eee8de';c.beginPath();c.moveTo(238,539);c.lineTo(238,246)
        c.quadraticCurveTo(238,178,272,166);c.quadraticCurveTo(306,178,306,246)
        c.lineTo(306,539);c.closePath();c.fill()
        c.fillStyle=ink;c.fillRect(238,275,68,9);c.fillRect(238,359,68,38)
        c.fillRect(238,494,68,36)
        for(let k=0;k<7;k++){
          const y=249+k*45
          line([[137,y],[203,y+45],[137,y+45],[203,y]],[color,'#afbeda'][k%2],4)
          line([[129,y],[216,y]],'#e4c38b',5)
          if(k===1||k===3||k===6)line([[189,y],[238,y]],white,5)
        }
        line([[137,222],[137,536]],color,6);line([[203,222],[203,536]],color,6)
      }
      c.fillStyle='#071324';c.fillRect(15,536,482,249)
      c.fillStyle=color;c.fillRect(43,557,95,7)
      text(43,607,['Phased array','AI training halls','Launch apron'][i],'700 33px "Space Grotesk",sans-serif')
      const copy=[
        ['Many antenna elements steer','one beam without turning the panel.'],
        ['Processor racks share the work','of training an AI model.'],
        ['Three access arms connect the','service tower to the vehicle.']
      ][i]
      text(43,648,copy[0],mono);text(43,679,copy[1],mono)
      line([[43,709],[470,709]],'#7db2c5ad',1.3)
      text(43,752,['01    /    RADIO','02    /    COMPUTE','03    /    SERVICE'][i],small,color)
      for(let k=0;k<11;k++)dot(332+13*k,744,3.8,k%3===i?color:'#415372')
      c.restore()
    }
  }),true,8)
  return raw('Port · exhibition plates','#ffffff',1.62,{map})
}

export function display(s,x,z,angle,i){
  const {detail,main}=s
  s.f.finishes.posters??=plates()
  const pos=(u,y,d=0)=>[x+u*cos(angle)+d*sin(angle),y,z-u*sin(angle)+d*cos(angle)]
  const box=(key,col,u,y,d,w,h,depth)=>detail.box(key,col,...pos(u,y,d),w,h,depth,angle)
  const color=[cyan,amber,'#c4d0ff'][i]
  main.box('chip',graphite,...pos(0,1.98),2.39,3.88,.36,angle)
  box('chrome',steel,0,.278,0,2.59,.49,.61)
  box('chrome',white,0,3.923,0,2.62,.18,.67)
  for(const side of [-1,1]){
    box('chrome',white,side*1.187,2,0,.109,3.66,.52)
    for(let j=0;j<6;j++)box('chip',graphite,side*1.24,3.13+.094*j,0,.028,.042,.31)
    box('light',color,0,.329,side*.318,2.23,.049,.023)
    box('light',color,0,3.812,side*.253,2.25,.049,.056)
    s.f.patch('posters',1,1,(u,v)=>pos((u-.5)*2.09*side,.552+v*3.217,.183*side),white,
      (u,v)=>[(i+.001+.998*u)/3,.001+.998*v])
    for(let j=0;j<5;j++)box('chrome',steel,(j-2)*.42,.206,side*.307,.054,.056,.017)
  }
  s.a.lamps.push({x:x+sin(angle),z:z+cos(angle),col:i===0})
  s.kit.solid(s.a,x,z,2.59,.62,undefined,{ux:cos(angle),uz:-sin(angle),margin:1.27})
}
