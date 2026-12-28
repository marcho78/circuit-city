import {mat} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {T,PI,TAU,sin,cos,white,titanium,graphite,steel,ink,brass,ice,cyan,amber,
  disk,ellipse,orbitLight} from './form.js'
import {display} from './posters.js'

function lamp(s,x,z,angle,colour){
  const {near,detail}=s
  const place=(u,y,v)=>[x+u*cos(angle)+v*sin(angle),y,z-u*sin(angle)+v*cos(angle)]
  const foot=ellipse(x,z,.257,.257)
  near.sweep('metal',12,foot,[[-.04,.01],[0,.07],[0,.21],[-.04,.36],[-.09,.42]],steel)
  orbitLight(near,foot,12,.004,.12,.064,colour)
  // A small bent mast, recessed lens and polished top plate.
  const stem=(u,v,d=0)=>{
    const r=.085+.077*(1-v)+d
    return place(sin(u*TAU)*r,.29+3.33*v,cos(u*TAU)*r+.62*v**5)
  }
  near.patch('skin',8,7,(u,v)=>stem(u,v),titanium)
  near.patch('led',1,6,(u,v)=>stem(.087*u,.21+.73*v,.012),colour)
  detail.box('chrome',steel,...place(0,3.66,.82),.399,.139,1.21,angle)
  detail.box('light',colour,...place(0,3.593,.99),.319,.091,.82,angle)
  detail.box('light',colour,...place(0,3.653,1.436),.319,.076,.041,angle)
  s.a.lamps.push({x:x+sin(angle),z:z+cos(angle),col:colour===cyan})
  s.kit.solid(s.a,x,z,.52,.52,undefined,{circle:true,margin:.58})
}

function bench(s,x,z,angle,id){
  const {near,detail}=s
  const p=(u,y,v)=>[x+u*cos(angle)+v*sin(angle),y,z-u*sin(angle)+v*cos(angle)]
  const box=(key,col,u,y,d,w,h,depth,tilt=0)=>detail.box(key,col,...p(u,y,d),w,h,depth,angle,0,tilt)
  // Warm laminated slats, brushed metal cantilever, recessed foot lamp.
  for(const i of [-1,1]){
    box('chrome',steel,i*1.03,.061,-.12,.207,.117,.84)
    box('chrome',steel,i*1.03,.28,-.02,.122,.41,.38)
    box('chrome',titanium,i*1.03,.458,.01,.162,.135,.83)
    box('chrome',titanium,i*1.03,.77,-.39,.145,.68,.132,-.23)
  }
  for(let j=0;j<7;j++){
    const col=['#dc9660','#c47948','#f3bf86'][j%3]
    if(j<5)box('chip',col,0,.56,-.249+j*.144,2.88,.096,.126)
    else box('chip',col,0,.82+(j-5)*.175,-.29-(j-5)*.042,2.88,.142,.089,-.23)
  }
  box('chip',graphite,0,.39,.06,2.29,.18,.43)
  box('light',amber,0,.374,.286,1.87,.053,.032)
  s.kit.solid(s.a,x,z,2.91,.991,undefined,{ux:cos(angle),uz:-sin(angle),margin:.81})
  s.a.lamps.push({x,z})
  if(id%2===0)planter(s,...p(2.19,0,-.1),id)
}

function planter(s,x,_,z,id){
  const {near}=s
  const rng=random(1177+id),rim=ellipse(x,z,.64,.64)
  near.sweep('skin',14,rim,[[-.18,.03],[-.11,.26],[0,.67],[0,.72],[-.08,.75]],white)
  orbitLight(near,rim,14,-.097,.328,.041,amber)
  disk(near,'shell',14,t=>rim(t,-.07,.72),[x,.72,z],ink)
  near.finishes.leaf??=mat('Port · agave',{metal:.09,rough:.61,vertexColors:true,side:T.DoubleSide})
  for(let i=0;i<36;i++){
    const theta=TAU*i*.618
    const high=.37+rng()*.83
    const reach=.94-.54*high,width=.042+.078*rng()
    const color=['#578676','#70a680','#adbd76','#415e53','#9aaf81'][i%5]
    near.patch('leaf',2,5,(u,v)=>{
      const d=(u-.5)*2*width*(.069+sin(PI*v))
      const radius=.16+reach*v**1.24
      return [x+sin(theta)*radius+d*cos(theta),
        .71+high*v+.14*sin(v*PI)-.23*v**5+.033*sin(u*PI),
        z+cos(theta)*radius-d*sin(theta)]
    },color)
  }
  s.kit.solid(s.a,x,z,1.28,1.28,undefined,{circle:true,margin:.61})
}

function medallion(s){
  const {near,detail}=s
  const ring=ellipse(0,-8,4.31,4.31)
  disk(near,'metal',56,t=>ring(t,0,.029),[0,.029,-8],steel)
  disk(near,'shell',56,t=>ring(t,-.14,.04),[0,.04,-8],ink)
  for(const i of [-1,1]){
    const loop=ellipse(0,-8,3.21,1.58,i*.59)
    near.sweep('metal',48,loop,[[.028,.052],[-.049,.052]],brass)
    near.sweep('led',48,loop,[[.018,.058],[-.015,.058]],i===1?ice:amber)
    const point=loop(i*.145,0,.068)
    const spot=ellipse(point[0],point[2],.194,.194)
    disk(near,'led',12,t=>spot(t,0,.064),point,i===1?cyan:amber)
  }
  disk(near,'metal',24,t=>ring(t,-3.94,.066),[0,.066,-8],brass)
  disk(near,'led',24,t=>ring(t,-4.09,.074),[0,.074,-8],cyan)
  for(let i=0;i<48;i++){
    const t=i/48
    detail.box(i%6===0?'light':'chrome',i%6===0?amber:titanium,...ring(t,-.48,.048),i%6===0?.081:.051,.014,i%6===0?.433:.215,t*TAU)
  }
}

function studs(s){
  const {detail}=s
  for(const side of [-1,1]){
    for(let z=-62;z<63;z+=4)if(Math.abs(z+8)>7){
      detail.box('chrome',steel,5.19*side,.021,z,.24,.053,.62)
      detail.box('light',z>0?cyan:amber,5.19*side,.051,z,.103,.032,.36)
    }
    for(let x=-123;x<124;x+=4)if(Math.abs(x)>7){
      detail.box('chrome',steel,x,.021,5.19*side-8,.62,.053,.24)
      detail.box('light',x>0?amber:cyan,x,.051,5.19*side-8,.36,.032,.103)
    }
  }
}

export function plaza(s){
  s.a.lamps??=[]
  medallion(s)
  studs(s)
  const places=[
    [-11.87,-29.69,PI-.64,0],[12.44,-30.73,-PI+.64,1],
    [-48.86,3.94,-PI+.46,2],[-109.36,3.37,-PI+.39,0],
    [55.24,3.91,-PI+.49,1],[-12.7,37.02,-.64,0],[14.1,47.61,.64,1]
  ]
  for(const place of places)display(s,...place)
  for(const side of [-1,1]){
    for(const z of [-59,-39,-22,7,27,53])lamp(s,side*(z===-39?16.7:9.23),z,-side*PI/2,z<0?amber:cyan)
    for(const [i,x] of [-117,-94,-65,-40,-18,20,45,72,94,116].entries()){
      lamp(s,x,-8+side*9.25,side===1?PI:0,i%2?cyan:amber)
    }
  }
  const seats=[
    [-11.23,-24.32,PI*.5],[11.66,-25.08,-PI*.5],
    [-31.23,2.81,PI],[27.19,3.09,PI],
    [52.84,-18.41,0],[-78.48,3.61,PI],
    [-15.04,33.15,PI*.5],[11.29,33.21,-PI*.5],
    [-99.27,2.71,PI],[-15.72,-51.29,0],
    [84.22,3.76,PI],[16.17,-51.29,0]
  ]
  for(const [i,seat] of seats.entries())bench(s,...seat,i)
}
