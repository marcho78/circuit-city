// Typeset after resolving the 3D samples. Coordinates are 1920 x 1080 design units.
import {allBoards,clamp,smooth} from '../../src/world/layout.js'
import {omarchyWord} from '../../src/brand/omarchy.js'

const cream='#fff9ec', amber='#ffb74f'
const display='"Barlow Condensed"', mono='"IBM Plex Mono"'
const chapters=[
  [8,11.5,'orbit','Starlink Port','SpaceX AI · Starlink'],
  [11.5,14,'fsd','Autonomy Bay','Tesla FSD · Cybercab'],
  [19.125,21.5,'win','Memory Gardens','Windows · HP Z8'],
  [21.5,24.5,'mac','Silicon Quay','Mac · Apple Silicon'],
  [24.5,27.125,'dgx','Compute Exchange','NVIDIA DGX H100'],
  [27.125,29.5,'halo','Halo Pavilion','AMD Ryzen AI Halo'],
  [38.5,42,'om','Omarchy City','Dell XPS 15'],
]
const ramp=(a,b,t,attack=.22,release=.26)=>smooth(a,a+attack,t)*(1-smooth(b-release,b,t))
function drawText(g,text,x,y,size,color,font=display,tracking=0){
  g.font=(font===display?800:500)+' '+size+'px '+font
  g.letterSpacing=tracking+'px'
  g.fillStyle=color
  g.fillText(text,x,y)
  return g.measureText(text).width
}
function shade(g,x,y,w,h,strong){
  g.save()
  g.translate(x,y)
  g.scale(w,h)
  const shadow=g.createRadialGradient(0,0,0,0,0,1)
  shadow.addColorStop(0,'rgba(2,8,15,'+strong+')')
  shadow.addColorStop(.41,'rgba(2,8,15,'+(strong*.69)+')')
  shadow.addColorStop(1,'rgba(2,8,15,0)')
  g.fillStyle=shadow
  g.fillRect(-1,-1,2,2)
  g.restore()
}

function trace(g,points,t,width,radius,ink){
  if(t<=0)return
  g.save()
  g.strokeStyle=ink
  g.lineWidth=width
  g.lineCap='butt'
  g.lineJoin='round'
  const distances=points.map(([x,y],i)=>i?Math.hypot(x-points[i-1][0],y-points[i-1][1]):0)
  const len=distances.reduce((a,b)=>a+b)
  let remaining=clamp(t)*len
  g.beginPath()
  g.moveTo(...points[0])
  let end
  for(let i=1;i<points.length;i++){
    const f=clamp(remaining/distances[i])
    end=points[i].map((p,k)=>points[i-1][k]+(p-points[i-1][k])*f)
    g.lineTo(...end)
    remaining-=distances[i]
    if(remaining<=.00001)break
  }
  g.stroke()
  g.beginPath()
  g.arc(end[0],end[1],radius,0,Math.PI*2)
  g.shadowColor=ink
  g.shadowBlur=radius*1.7
  g.fillStyle=t<1?cream:'#0b1620'
  g.fill()
  g.stroke()
  g.restore()
}
function title(g,t){
  const opacity=ramp(.22,3.65,t,.56,.64)
  if(opacity===0)return
  g.globalAlpha=opacity
  shade(g,233,546,683,623,.86)
  const rise=13*(1-smooth(.3,1.11,t))
  g.translate(103,336+rise)
  g.shadowColor='#0009'
  g.shadowBlur=12
  const track=4.4
  trace(g,[[3,-6],[58,-6]],smooth(.2,.76,t),2.8,4,amber)
  drawText(g,'FOLLOW THE LIGHT',80,2,23,amber,mono,track)
  const size=180
  const w=drawText(g,'CIRCUIT',-3,169,size,cream,display,-4.3)
  g.globalAlpha=opacity*smooth(.38,.81,t)
  const x=drawText(g,'CITY',-3,311,size,amber,display,-4.3)+14
  const span=w-x-9
  g.shadowBlur=0
  for(const [n,base,endHeight,dx,offset] of [[0,241,190,0,.82],[1,269,228,49,.91],[2,296,266,18,1]]){
    const bend=x+span*(.375+.066*n)
    trace(g,[[x,base],[bend,base],[bend+base-endHeight,endHeight],[x+span-dx,endHeight]],smooth(offset,offset+.53,t),5,7.5,amber)
  }
}

function corner(g){
  const shadow=g.createLinearGradient(0,0,740,456)
  shadow.addColorStop(0,'rgba(2,8,15,.76)')
  shadow.addColorStop(.21,'rgba(2,8,15,.61)')
  shadow.addColorStop(.6,'rgba(2,8,15,.23)')
  shadow.addColorStop(1,'rgba(2,8,15,0)')
  g.fillStyle=shadow
  g.fillRect(0,0,1100,1080)
  g.shadowColor='#000c'
  g.shadowBlur=7*g.canvas.width/1920
}
function place(g,t,[start,end,id,name,hardware]){
  const board=allBoards.find(b=>b.id===id)
  const amount=ramp(start,end,t,.185,.237)
  g.globalAlpha=amount
  corner(g)
  g.translate(97,89+(1-smooth(start,start+.28,t))*5)
  if(id==='om'){
    omarchyWord(g,0,18,195,cream)
    drawText(g,'CITY',207,39,57,cream,display,-.37)
  }else drawText(g,name.toUpperCase(),-1,39,57,cream,display,-.37)
  trace(g,[[1,70],[42,70]],smooth(start,start+.32,t),3,4.1,board.light)
  drawText(g,hardware,62,80,29,board.light,mono,.45)
}

export function titles(g,t){
  g.save()
  g.scale(g.canvas.width/1920,g.canvas.height/1080)
  g.textBaseline='alphabetic'
  g.globalAlpha=1
  g.fillStyle='#030914'
  if(t<.39){g.globalAlpha=(1-smooth(.0,.39,t))*.92;g.fillRect(0,0,1920,1080)}
  if(t<4.35)title(g,t)
  const chapter=chapters.find(([a,b])=>t>=a&&t<b)
  if(chapter)place(g,t,chapter)
  if(t>=47.4&&t<=49.9){
    g.globalAlpha=ramp(47.4,49.9,t,.42,.54)
    corner(g)
    trace(g,[[99,93],[145,93]],smooth(47.4,47.94,t),2.6,4,amber)
    drawText(g,'RENDERED IN THE BROWSER',166,101,23,cream,mono,1.68)
  }
  if(t>89.43){
    g.globalAlpha=smooth(89.43,89.955,t)
    g.fillStyle='#020408'
    g.fillRect(0,0,1920,1080)
  }
  g.restore()
}
