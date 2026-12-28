import {PI,TAU} from '../../../render/parts.js'
import {PLATFORM} from '../../layout.js'
import {inscription,pearl,platinum,silver,gold,gasket,violet} from './fabric.js'

const {sqrt,sin,cos,abs}=Math
const span=16.94
function height(x,z) {
  return 10.69+1.17*cos(x*PI/13.4)+.034*(z-7)**2-.113*(z-7)+.19*sin(x*PI/9)
}
function chord(u,v,y=0,scale=1) {
  const t=sin((u-.5)*PI)
  const x=span*scale*t
  const z=7+(v-.5)*7.91*scale*sqrt(1-t**8)
  return [x,height(x,z)+y,z]
}

function wing(s) {
  const {a,f,near}=s,n=56
  const uv=(u,v,i,j,p)=>[p[0]*.48,p[2]*.66]
  f.patch('wood',n,6,(u,v)=>chord(u,v),pearl,uv)
  f.patch('satin',n,6,(u,v)=>chord(u,v,.49,.986),pearl,null,true)
  for(const side of [0,1]){
    const rim=(t,out,y)=>chord(t,side,y,1+out)
    f.sweep('satin',n,rim,[[0,0],[.002,.061,silver],[.002,.373,pearl],[-.014,.49,pearl]],pearl,side===0)
    f.patch('led',n,1,(t,v)=>rim(t,.003,.119+v*.066),violet)
    f.patch('metal',n,1,(t,v)=>rim(t,.0025,.197+v*.068),platinum,null,side===0)
    for(let i=0;i<2;i++){
      near.patch('metal',n,1,(u,v)=>chord(u,i*.225+.04+side*.675+v*.029,-.041,.949),gasket)
      near.patch('led',n,1,(u,v)=>chord(u,i*.225+.045+side*.675+v*.019,-.051,.949),'#ffd192')
    }
  }
  // Thin-film PV ribbons, tucked into the aluminium skin of the shelter.
  for(let k=0;k<5;k++){
    const cell=(u,v,y=0)=>chord(u,.036+.187*k+v*.162,.535+y,.908)
    f.patch('pane',n,1,(u,v)=>cell(u,v),k%2===0?'#262e51':'#282f48',null,true)
    for(let i=2;i<28;i++) {
      const x=i/28
      a.detail.beam('chrome',platinum,cell(x,0,.017),cell(x,1,.017),.033,.029)
    }
  }
}
function column(s,x) {
  const {a,kit,f}=s,z=9.89
  const y=PLATFORM
  kit.solid(a,x,z,.72,.82,undefined,{strength:.26})
  a.main.cyl('copper',gold,x,y+.19,z,.399,.38,'pin')
  a.main.cyl('light','#ffe4ac',x,y+.399,z,.352,.053,'pin')
  const tip=abs(x)<12?1:-1
  for(const v of [0,1]) {
    // A continuous arc rises from a single copper pad into two tapered arms.
    const q=v===0?4.39:9.94
    const end=x+Math.sign(x)*tip*(v?-.1:.49)
    const leg=(u,t,extra=0)=>{
      const arc=1-cos(t*PI/2),lift=sin(t*PI/2)
      const a=x+(end-x)*arc,b=z+(q-z)*arc
      const width=(.251-.073*sin(PI*t)+extra)*(v===0?1.06:1)
      return [a+sin(u*TAU)*width,y+.3+(height(end,q)-y-.124)*lift+arc*cos(u*TAU)*width,b+cos(u*TAU)*width*(1-arc)]
    }
    f.patch('satin',8,9,(u,t)=>leg(u,t),v===1?platinum:pearl)
    if(v===0)f.patch('led',1,9,(u,t)=>leg(.469+.062*u,t,.015),'#ffcd90')
  }
}

function seat(s,x){
  const {a,kit,f}=s,y=PLATFORM,z=9.44,width=4.45
  kit.solid(a,x,z,width,1.02,undefined,{strength:.28})
  // Folded veneer on a slim cantilever, with a recessed pool of light below.
  const plane=(t,d,h)=>[x+(t-.5)*width,y+h,z+d]
  f.sweep('satin',1,plane,[[-.44,.311],[.33,.311],[.51,.54],[.59,1.03],[.51,1.09],[.405,1.07],[.345,.6],[.269,.527],[-.424,.505],[-.51,.461],[-.51,.373],[-.44,.311]],silver)
  for(const sign of [-1,1]) {
    a.detail.box('chrome',platinum,x+sign*1.61,y+.174,z,.142,.35,.75)
    a.detail.box('light','#ffd3ac',x+sign*1.61,y+.114,z,.147,.061,.77)
  }
  for(let j=0;j<4;j++){
    a.detail.box('structure','#ab623c',x,y+.534,z-.357+j*.182,width,.062,.162)
    a.detail.box('structure','#c18051',x,y+.635+j*.119,z+.317+j*.018,width,.098,.062,0,0,.125)
  }
  for(const i of [-1,0,1]){
    const d=x+i*2.11
    a.detail.beam('chrome',platinum,[d,y+.69,z-.398],[d,y+.78,z+.32],.071)
    a.detail.box('chrome',platinum,d,y+.611,z-.396,.073,.232,.082)
  }
}
function directionSigns(s) {
  const {f,a}=s
  const route=inscription(s,896,150,(c,w,h)=>{
    c.fillStyle='#121923';c.fillRect(0,0,w,h)
    c.fillStyle='#ffbf69';c.font='500 68px "IBM Plex Mono",monospace'
    c.fillText('01',72,78)
    c.fillRect(140,28,3,94)
    c.font='600 58px "Space Grotesk",sans-serif';c.fillStyle='#f0efe9'
    c.fillText('Compute Exchange',457,77,568)
    c.lineWidth=10;c.strokeStyle='#ffbf67'
    c.beginPath();c.moveTo(863,75);c.lineTo(784,75);c.moveTo(815,42);c.lineTo(782,75);c.lineTo(815,108);c.stroke()
  })
  const welcome=inscription(s,896,150,(c,w,h)=>{
    c.fillStyle='#141929';c.fillRect(0,0,w,h)
    c.fillStyle=violet;c.font='500 68px "IBM Plex Mono",monospace'
    c.fillText('03',72,78)
    c.fillRect(140,28,3,94)
    c.font='600 71px "Space Grotesk",sans-serif';c.fillStyle=pearl
    c.fillText('Silicon Quay',404,73)
    c.fillStyle='#eadcff';c.font='500 46px "IBM Plex Mono",monospace'
    c.fillText('M A C',767,78)
  })
  for(const sign of [-1,1]){
    const x=11.35*sign,z=8.79,w=4.66,h=.781,y=7.99
    a.main.round('chip',gasket,x,y,z,w+.25,h+.21,.223)
    for(const dir of [-1,1]) {
      f.patch('type',1,1,(u,v)=>[x+w*dir*(u-.5),y+(v-.5)*h,z+.116*dir],pearl,dir<0?welcome:route)
      const d=x+dir*1.74
      a.main.beam('chrome',platinum,[d,y+.351,z],[d,height(d,z)+.01,z],.071)
    }
    a.main.box('light','#ffcb82',x,y-.493,z,3.71,.025,.134)
  }
}

export function canopy(s) {
  s.a.customStation=true
  wing(s)
  for(const sign of [-1,1]){
    column(s,7.83*sign)
    column(s,14.59*sign)
    seat(s,11.34*sign)
  }
  directionSigns(s)
}
