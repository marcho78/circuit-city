import {raw,mesh,plane,shapes,canvas,texture,PI} from '../render/parts.js'
import {mod,STEP} from './layout.js'

// The rail driver and someone crossing the line have opposite signals.
// Paint one shared set of dotted LED lenses. Animation swaps finished lenses
// without uploading a new canvas on every frame.
function lens(walk,phase=0){
  const mask=canvas(128,128,c=>{
    c.lineWidth=11;c.strokeStyle=c.fillStyle='#fff';c.lineCap='round';c.lineJoin='round'
    const trace=(...points)=>{
      c.beginPath()
      for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
      c.stroke()
    }
    if(walk){
      c.beginPath();c.arc(73,24,11,0,2*PI);c.fill()
      c.lineWidth=18;trace(69,46,59,74);c.lineWidth=11
      const s=Math.cos(phase*PI*.25)
      trace(67,43,63-17*s,50,60-26*s,65)
      trace(66,45,68+11*s,57,69+22*s,61)
      trace(59,73,58-10*s,94,53-22*s,109)
      trace(59,71,65+15*s,84,69+18*s,109)
    }else{
      c.beginPath();c.roundRect(39,54,60,55,19);c.fill()
      trace(44,66,44,31);trace(60,63,60,19)
      trace(76,61,76,24);trace(92,62,92,36)
      c.lineWidth=15;trace(53,98,24,62)
    }
  })
  const src=mask.getContext('2d').getImageData(0,0,128,128).data
  const map=texture(canvas(128,128,c=>{
    c.fillStyle='#0a111a';c.fillRect(0,0,128,128)
    for(let x=2;x<128;x+=4)for(let y=2;y<128;y+=4){
      const live=src[(y*128+x)*4+3]>72
      c.fillStyle=live?(walk?'#61ffe1':'#ff3c21'):'#14202a'
      c.beginPath();c.arc(x,y,live?1.84:1.38,0,2*PI);c.fill()
    }
  }))
  return raw(walk?'Crossing • walk':'Crossing • stop','#fff',3.24,{map})
}
export function crossingSignals(world){
  const b=world.areas[0].main,amber='#ffc068',al='#8a9aa3',black='#0f1720'
  const wait=lens(false),go=Array.from({length:8},(_,i)=>lens(true,i))
  const rail=raw('Tram signal','#ff160b',3.4)
  const indicators=[]
  for(const s of [-1,1]) {
    const x=-46.68,z=s*3.24
    b.cyl('chrome',al,x,1.57,z,.076,3.14)
    b.cyl('chip',black,x,.2,z,.17,.4)
    b.cyl('copper',amber,x,.44,z,.13,.088)
    b.cyl('chrome',al,x,2.62,z,.15,.13)
    b.cyl('chip',black,x,1.24,z,.099,.69)
    for(const y of [1,1.5])b.cyl('light',amber,x,y,z,.108,.041)
    b.round('chrome',al,x,3.12,z,.481,.908,.785)
    b.round('chip',black,x,3.12,z,.504,.866,.763)
    b.round('chip',black,x-.101,3.55,z,.87,.062,.845)
    for(const edge of [-1,1])b.box('chrome','#7b8791',x+.26,3.13,z+.349*edge,.058,.811,.035)
    const lamp=mesh(world.scene,shapes.ball,rail,x-.256,3.15,z,false)
    lamp.scale.set(.096,.407,.407)
    indicators.push(plane(world.scene,wait,x+.258,3.124,z,.677,.677,PI/2))
    // Secondary display turned toward pedestrians on the opposite curb.
    const u=x+.382,v=z-s*.219
    b.round('chip',black,u,2.27,v,.657,.698,.231)
    b.box('copper',amber,u,2.59,v,.64,.046,.259)
    b.box('chrome',al,x+.133,2.27,z-s*.132,.27,.135,.257)
    indicators.push(plane(world.scene,wait,u,2.27,v-s*.119,.586,.586,s<0?0:PI))
    b.cyl('chrome',al,x,1.09,z,.13,.245)
    b.round('light','#ffca69',x+.127,1.089,z,.02,.118,.118)
  }
  return time=>{
    const step=mod(time,STEP),stop=step>=17.6&&step<=22.46
    rail.color.set(stop?'#ff180a':'#2bff87').multiplyScalar(4.6)
    const material=stop?go[Math.floor(step*11)%8]:wait
    for(const face of indicators)face.material=material
  }
}
