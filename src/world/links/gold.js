import {RepeatWrapping} from 'three/webgpu'
import {canvas,texture,mat} from '../../render/parts.js'
import {random} from '../layout.js'

// One 15.5–16 m length, divided into four electrically isolated panels.
// Canvas +x is the direction of the cab. It always follows local +u, even
// on the southbound span, which is rotated 180 degrees from its neighbour.
export function roadFinish(){
  const rng=random(7158)
  const map=texture(canvas(1536,448,(ctx,w,h)=>{
    const fill=(x,y,a,b,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,a,b)}
    const deck=ctx.createLinearGradient(0,0,0,h)
    for(const [p,col] of [[0,'#191e22'],[.1,'#404247'],[.26,'#212831'],[.35,'#303943'],[.5,'#353b40'],
      [.65,'#333b42'],[.74,'#222c38'],[.9,'#404247'],[1,'#191e22']])deck.addColorStop(p,col)
    fill(0,0,w,h,deck)
    for(let j=0;j<4;j++){
      const edge=j*w/4
      fill(edge,0,2.1,h,'#090f14')
      fill(edge+2,0,.96,h,'#788289')
      for(const sign of [-1,1]){
        const y=h/2+sign*169
        fill(edge+14,y-5,47,10,'#171f27')
        fill(edge+15,y-4,44,2,'#b57c3e')
        for(let i=0;i<6;i++)fill(edge+17+i*7,y+1,3,3,'#c8ab74')
      }
    }
    for(const y of [0,h]){
      const sign=y===0?1:-1
      fill(0,y,w,34*sign,'#151b23')
      fill(0,y+3*sign,w,3*sign,'#c37937')
      fill(0,y+10*sign,w,14*sign,'#664020')
      fill(0,y+25*sign,w,4*sign,'#ffcb68')
      fill(0,y+37*sign,w,3*sign,'#ededae')
      for(let j=0;j<24;j++){
        const x=j*64
        fill(x,y+sign*42,28,3*sign,'#d9a45c')
        fill(x+34,y+sign*42,6,3*sign,'#e4ba77')
      }
    }
    // Directional road enamel and the matching split chevron on each end.
    ctx.save();ctx.translate(0,h*.5)
    for(const x of [188,956]){
      for(const [d,col] of [[-61,'#bb803f'],[0,'#fed774']]){
        ctx.fillStyle=col
        ctx.beginPath();ctx.moveTo(x+d-56,-61);ctx.lineTo(x+d+8,0)
        ctx.lineTo(x+d-56,61);ctx.lineTo(x+d-24,61);ctx.lineTo(x+d+42,0)
        ctx.lineTo(x+d-24,-61);ctx.fill()
      }
      for(const sign of [-1,1]){
        fill(x+75,sign*3,511,sign*2,'#c68942')
        fill(x+88,sign*7,163,sign*1.5,'#8d6c40')
        fill(x+513,sign*7,72,sign*1.5,'#8d6c40')
      }
    }
    ctx.restore()
    for(let j=0;j<26000;j++)fill(rng()*w,rng()*h,rng()*8,1,rng()<.5?'#eef4ff10':'#160d1124')
    for(let j=0;j<360;j++)fill(rng()*w,rng()*h,rng()*197,.7,'#fff3c414')
  }),true,8)
  const relief=texture(canvas(768,224,(ctx,w,h)=>{
    ctx.fillStyle='#b9b9b9';ctx.fillRect(0,0,w,h)
    for(const y of [0,1]){
      ctx.fillStyle='#787878';ctx.fillRect(0,y*(h-20),w,20)
      ctx.fillStyle='#d1d1d1';ctx.fillRect(0,y?144:51,w,29)
    }
    for(let i=0;i<4;i++){
      ctx.fillStyle='#4b4b4b';ctx.fillRect(i*w/4,0,1.5,h)
    }
    for(let i=0;i<4500;i++){
      ctx.fillStyle='#32323215';ctx.fillRect(rng()*w,rng()*h,rng()*3,.8)
    }
  }),false,4)
  map.wrapS=relief.wrapS=RepeatWrapping
  return mat('Flex · Gold Loop',{map,metal:.31,rough:.7,roughnessMap:relief,bumpMap:relief,bumpScale:.009})
}

export function motorLane(l){
  const {from,to,profile}=l
  const len=to-from,n=Math.round(len/16)
  profile('road',from,to,1,[[2.25,-.019],[-2.25,-.019]],'#fff',(u,v)=>[n*u,v])
  for(const side of [-1,1]){
    const edge=(key,x0,x1,y,c,u=from,v=to,uv)=>profile(key,u,v,side,[[x1,y],[x0,y]],c,uv)
    // Embedded in the edge strip. The two guides advance together, with
    // a second set of fixed cats' eyes still visible when a pulse has gone.
    edge('brass',1.997,2.166,-.014,'#e6a248')
    edge('pulse',2.03,2.114,-.011,'#fff',from,to,(u,v)=>[len*u,16])
    for(let i=0;i<n*6;i++){
      const u=from+len*(i+.5)/(n*6)
      edge('rubber',2.159,2.232,-.009,'#161621',u-.37,u+.37)
      edge('light',2.175,2.218,-.006,'#ffc15d',u-.225,u+.225)
    }
  }
}
