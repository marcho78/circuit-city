// Shared with the existing sign atlas. Two half-sleeves and a vent plate
// occupy the bottom 384 px. Component IDs use the 1024 × 128 px above.
import { random } from '../../layout.js'

const numerals='0123456789CEWJUVRM'
const base=1664,white='#eef3ec',ink='#081827',gold='#f4c37e',blue='#9edbf5'

function tile(c,left,width,draw){
  c.save()
  c.translate(left,base)
  c.beginPath()
  c.rect(0,0,width,384)
  c.clip()
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  function type(text,x,y,size,color=white,bold=false){
    c.fillStyle=color
    c.font=bold?'800 '+size+'px "Barlow Condensed"':'500 '+size+'px "IBM Plex Mono"'
    c.fillText(text,x,y)
  }
  function screw(x,y,r){
    for(const [offset,radius,color] of [[1,r,'#bfd0db'],[-1,r,ink],[0,r*.74,'#8399a2']]){
      c.beginPath();c.arc(x,y+offset,radius,0,Math.PI*2)
      c.fillStyle=color;c.fill()
    }
    c.save();c.translate(x,y);c.rotate(.87)
    rect(ink,-r*.55,-r*.13,1.1*r,.26*r)
    c.restore()
  }
  draw(rect,type,screw)
  const rng=random(23+left)
  for(let j=0;j<7400;j++){
    const color=j%3?'#d2edff10':'#0a152c20'
    const length=rng()**4
    rect(color,rng()*width,rng()*384,1+46*length,.32+rng()*.61)
  }
  c.restore()
}

function jacket(c,series){
  tile(c,768*series,768,(rect,type)=>{
    const finish=series?'#204c65':'#244671'
    rect(finish,0,0,768,384)
    // Dark rolled edges and warm foil rules above the electrical marking.
    const shade=c.createLinearGradient(0,0,0,384)
    for(const [t,color] of [[0,'#011026dd'],[.085,'#719ab717'],[.3,'#2b497f08'],[.78,'#07203340'],[1,'#000815db']])
      shade.addColorStop(t,color)
    rect(shade,0,0,768,384)
    for(const y of [38,322]) {
      rect('#89afc76b',0,y,768,1)
      rect('#102639',0,y+2,768,2)
    }
    const accent=series?blue:gold
    rect('#0d233767',32,0,80,384)
    rect('#10243586',661,0,75,384)
    for(const x of [31,109,655,733]) {
      rect('#b4d6e07a',x,0,2,384)
      for(let i=0;i<41;i++)rect('#cfede891',x-2,10+i*9,i%5===0?10:5,1.3)
    }
    // The tall and squat cans have their own print dies. Keep a wide, quiet
    // shoulder on the tall sleeve for the two fine lathe cuts and witness marks.
    if(series) {
      for(let j=0;j<45;j++){
        const x=137+j*11
        rect('#c1dce256',x,57,1.3,j%5?6:14)
        rect('#132537',x+2,57,1,j%5?6:14)
      }
      for(const y of [79,91]) {
        rect('#0414289e',0,y,768,3)
        rect('#aaced862',0,y+3,768,1)
      }
    }
    c.save()
    if(series) {c.translate(0,89);c.scale(1,.69)}
    else {c.translate(0,-21);c.scale(1,1.11)}
    for(let i=0;i<21;i++){
      const x=147+17*i
      rect(i%5?blue:accent,x,303,i%5?1.2:2.1,i%5?5:12)
    }
    c.save()
    c.translate(85,288);c.rotate(-Math.PI*.5)
    type('P O L Y M E R',0,0,22,white)
    c.restore()
    c.save()
    c.translate(698,295);c.rotate(-Math.PI*.5)
    type('105°C',0,0,28,white)
    type('MG  /  02',106,0,18,blue)
    c.restore()
    rect(accent,148,87,58,6)
    type('MEMORY  GARDENS',221,97,18,blue)
    type(series?'820':'470',142,233,163,white,true)
    type('µF',391,222,70,accent,true)
    rect(blue,150,253,320,2)
    type(series?'16 V':'25 V',148,285,25,white)
    type('LOW  ESR',343,285,23,blue)
    // Printed polarized capacitor symbol above the narrow batch identifier.
    const x=562,y=152
    c.beginPath()
    c.lineWidth=2.2;c.strokeStyle=accent
    c.arc(x,y,54,0,Math.PI*2);c.stroke()
    for(const d of [-1,1]) {
      rect(white,x+9*d-2,y-21,4,42)
      rect(white,x+(d>0?10:-40),y-2,30,4)
    }
    rect(accent,x-37,y-28,15,3)
    rect(accent,x-31,y-34,3,15)
    for(let i=0;i<33;i++)rect(white,506+i*3.41,241,1+(i*7%11)*.16,25)
    type(series?'B  /  2804':'A  /  1516',504,285,18,blue)
    c.restore()
  })
}

function screen(c){
  tile(c,1536,512,(rect,type,screw)=>{
    rect('#58778a',0,0,512,384)
    rect('#adc2c9',6,5,500,3)
    rect('#263847',6,376,500,4)
    for(const x of [25,487])for(const y of [25,359])screw(x,y,11)
    rect('#233a4b',58,38,396,42)
    type('MG',80,66,20)
    type('02',405,66,19,gold)
    rect('#30495b',58,96,396,213)
    for(let i=0;i<8;i++)for(let j=0;j<3;j++) {
      const x=65+129*j,y=103+26*i
      rect('#112334',x,y,122,19)
      rect('#07172a',x,y,122,10)
      rect('#587386',x,y,122,2)
      rect('#adc5ca',x,y+18,122,2)
    }
    rect('#162935',59,331,260,5)
    for(let i=0;i<23;i++)rect(blue,59+11.62*i,338,1.5,i%5?4:10)
    for(let i=0;i<8;i++)rect(i<4?gold:'#334c60',340+14*i,328,9,16)
  })
}

export function printHardware(k){
  const c=k.ink.getContext('2d')
  c.save()
  c.textBaseline='alphabetic'
  jacket(c,0);jacket(c,1);screen(c)
  c.fillStyle='#071725';c.fillRect(1024,1536,1024,128)
  c.font='500 75px "IBM Plex Mono"';c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=white
  for(let j=0;j<numerals.length;j++)c.fillText(numerals[j],1056+j*56,1603)
  c.restore()
}

// UVs stay inside each printed blank to limit bleed at oblique angles.
export function print(rows,k,tile,color=white,flip=false) {
  const w=tile===2?512:768
  k.enamel.loft(rows,color,{u:(w-12)/2048,v:372/2048,ox:(tile*768+6)/2048,oy:6/2048,flip})
}

// The ID follows the actual curved collar. Each glyph is a pair of triangles
// batched with the existing low-level wayfinding, including mirrored addresses.
export function stamp(k,id,point,color=white) {
  const text=id.replaceAll(' ','')
  for(let i=0;i<text.length;i++){
    const glyph=numerals.indexOf(text[i])
    const row=y=>[point(i/text.length,y),point((i+1)/text.length,y)]
    k.title.loft([row(0),row(1)],color,{u:54/2048,v:102/2048,ox:(1029+glyph*56)/2048,oy:397/2048})
  }
}
