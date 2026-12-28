import {raw,texture,canvas} from '../../../render/parts.js'
import {Loft} from './draft.js'
import {C} from './finish.js'

// One emissive artwork atlas for the whole station, module wayfinding, and colonnades.
export function signage(d){
  const g=new Loft(),slots={}
  const w=1536,h=1280
  const atlas=canvas(w,h,c=>{
    function plate(name,x,y,width,height,draw){
      c.save();c.translate(x,y)
      c.fillStyle='#08121c';c.fillRect(0,0,width,height)
      slots[name]=[x+2,y+2,width-4,height-4]
      draw();c.restore()
    }
    function text(s,x,y,p,ink=C.white,display=false,align='left',maxWidth=w){
      c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle'
      c.font=display?'700 '+p+'px "Barlow Condensed",sans-serif':'500 '+p+'px "IBM Plex Mono",monospace'
      c.fillText(s,x,y,maxWidth)
    }
    function rule(x,y,width,height,ink=C.leaf){
      c.fillStyle=ink;c.fillRect(x,y,width,height)
    }
    function arrow(x,y,size,flip){
      c.save();c.translate(x,y);c.scale(flip?-size:size,size)
      c.strokeStyle=C.acid;c.lineWidth=.13;c.beginPath()
      c.moveTo(-.6,0);c.lineTo(.45,0);c.moveTo(.1,-.38);c.lineTo(.48,0);c.lineTo(.1,.38);c.stroke()
      c.restore()
    }
    plate('gateway',0,0,1536,320,()=>{
      text('COMPUTE EXCHANGE',767,135,201,C.white,true,'center',1460)
      text('DGX DISTRICT    /    NVIDIA DGX H100',767,264,44,C.acid,false,'center')
      for(let i=0;i<8;i++)for(let x of [35,1361])rule(x+i*18,253,9,23,i%2===0?C.ivy:C.acid)
    })
    for(let i=0;i<8;i++)plate(i,i%4*384,320+192*Math.floor(i/4),384,192,()=>{
      text('0'+(i+1),22,79,131,C.acid,true)
      text('GPU',168,53,56,C.white,true)
      text('SXM  /  H100',168,109,26,'#d0e4e0')
      for(let j=0;j<8;j++)rule(25+j*42,155,37,9,i===j?C.acid:C.patina)
    })
    plate('platform',0,704,768,160,()=>{
      text('04',26,74,103,C.acid,true)
      rule(155,18,2,124,C.steel)
      text('COMPUTE EXCHANGE',186,57,72,C.white,true,'left',560)
      text('LINE 01    /    OMARCHY CENTRAL',185,119,26,C.amber)
    })
    plate('route',768,704,768,160,()=>{
      text('01',18,75,108,C.amber,true)
      rule(124,18,2,124,C.steel)
      rule(148,72,573,7,C.amber)
      const stops=['DGX','OMARCHY','WINDOWS','MAC']
      for(let i=0;i<4;i++){
        const x=200+i*155
        c.fillStyle=i?C.white:C.acid
        c.beginPath();c.arc(x,75,i?10:15,0,2*Math.PI);c.fill()
        c.fillStyle=C.black
        c.beginPath();c.arc(x,75,5,0,2*Math.PI);c.fill()
        text(stops[i],x,34,32,i?C.white:C.acid,true,'center')
        text(['HERE','NEXT','02','03'][i],x,118,23,i?C.amber:C.acid,false,'center')
      }
      arrow(738,75,27,false)
    })
    for(let i=0;i<4;i++)plate('switch'+(i+1),i%2*768,1024+128*Math.floor(i/2),768,128,()=>{
      text('0'+(i+1),24,62,88,C.acid,true)
      rule(133,18,2,92,C.patina)
      text('NVSWITCH',162,65,83,C.white,true)
      for(let j=0;j<8;j++){
        rule(543+j*24,28,10,34,j%4===i?C.acid:C.steel)
      }
      text('LINK HALL',540,88,26,C.amber)
    })
    plate('west',0,864,768,160,()=>{
      arrow(69,80,71,true)
      text('WEST BANK',146,57,77,C.white,true)
      text('01   /   02   /   05   /   06',146,121,30,C.acid)
    })
    plate('east',768,864,768,160,()=>{
      arrow(697,80,71,false)
      text('EAST BANK',41,57,77,C.white,true)
      text('03   /   04   /   07   /   08',41,121,30,C.acid)
    })
  })
  const map=texture(atlas,true,8);map.name='Compute Exchange wayfinding'
  return {
    sign(name,x,y,z,width,height,yaw=0){
      const [sx,sy,sw,sh]=slots[name],s=Math.sin(yaw),c=Math.cos(yaw)
      const corners=o=>[[x-c*width/2,y+o,z+s*width/2],[x+c*width/2,y+o,z-s*width/2]]
      g.sheet([corners(-height/2),corners(height/2)],'#ffffff',[sx/w,(sx+sw)/w],[1-(sy+sh)/h,1-sy/h])
    },
    finish(){
      const m=raw('DGX · wayfinding','#fff',1.17,{map})
      g.publish(d.fabric,m,m.name,false)
    }
  }
}
