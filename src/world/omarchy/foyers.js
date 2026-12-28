import * as T from 'three/webgpu'
import {TAU,PI,group,mesh,mat,raw,canvas,texture,plane,printed,shapes,Batch,V,ring} from '../../render/parts.js'
import {smooth,random,schedule,clamp} from '../layout.js'
const gold='#d0a66d',steel='#7b8e98',ink='#0d1b24',ceramic='#e4dfcf',teak='#915234'
const programs=[
  {x:0,z:60.98,s:-1,cmd:'theme',hi:'#ffbf60',name:'Theme Studio',sub:'Viewfinder   /   Omarchy themes',key:'T'},
  {x:-33,z:34.51,s:1,cmd:'clinic',hi:'#ff9d80',name:'Crash Clinic',sub:'Diagnostics   /   Simulation',key:'C'},
  {x:33,z:34.51,s:1,cmd:'workshop',hi:'#6bfede',name:'Plugin Workshop',sub:'Transit tools   /   Live departures',key:'P'},
]
const type=(c,s,x,y,size,fill,style=0,align='left')=>{
  c.font=style===0?'700 '+size+'px "Barlow Condensed"':'500 '+size+'px "IBM Plex Mono"'
  c.textAlign=align;c.fillStyle=fill;c.fillText(s,x,y)
}
function galleryFloor(){
  return mat('Inlaid gallery stone',{rough:.27,metal:.33,map:texture(canvas(768,320,(c,w,h)=>{
    const r=random(853)
    c.fillStyle='#27333b';c.fillRect(0,0,w,h)
    for(let x=0;x<w;x+=48)for(let y=0;y<h;y+=40){
      c.fillStyle='rgba(225,236,215,'+(.14+r()*.09)+')'
      c.fillRect(x+1,y+1,47,39)
    }
    c.globalCompositeOperation='screen'
    for(let i=0;i<6;i++){
      const x=(i+.5)*w/6,y=h*.36
      const g=c.createRadialGradient(x,y,0,x,y,132)
      g.addColorStop(0,'#ffd796a2');g.addColorStop(.49,'#ffbe6750');g.addColorStop(1,'#ffa84400')
      c.fillStyle=g;c.fillRect(0,0,w,h)
    }
  }),true,8)})
}
function artwork(site,i){
  const {hi}=site
  return raw('Interior light print '+i,'#fff',1.125,{map:texture(canvas(768,336,(c,w,h)=>{
    c.fillStyle=ink;c.fillRect(0,0,w,h)
    const rng=random(63+i)
    for(let k=0;k<19;k++){
      c.strokeStyle=k%6===0?hi:'#31586b';c.lineWidth=k%6===0?4:2
      c.beginPath();c.moveTo(0,95+11*k);c.lineTo(91+k*3,95+11*k)
      c.lineTo(158+k*3,28+11*k);c.lineTo(w,28+11*k);c.stroke()
    }
    c.fillStyle='#08131bea';c.fillRect(143,62,482,215)
    type(c,'0'+(i+1)+'   /   OMARCHY',171,111,21,hi,1)
    type(c,['CHOOSE A PALETTE','FAULT ANALYSIS','LINE 01   /   API'][i],171,180,52,ceramic)
    type(c,['View  ▸  Check  ▸  Apply','Local simulation','Widget editor'][i],171,235,23,hi,1)
    c.fillStyle=hi
    for(let j=0;j<36;j++)c.fillRect(19+j*20,302+8*rng(),8,2.4)
  }))})
}
function cabinet(l,x,z,side,hi,n){
  l.round('chip',ink,x,1.52,z,.59,3,3.1)
  for(let i=0;i<6;i++) {
    l.box('chrome',gold,x+side*.23,.28+i*.446,z,.39,.055,3.03)
    for(let j=0;j<6;j++){
      const y=.55+.446*i,t=z+(j-2.5)*.45
      l.round(n===0?'structure':'chip',n===0?[hi,ceramic,teak,steel,'#437b6f'][(j+i)%5]:steel,x+side*.29,y-.055,t,.22,.32,.38)
      l.box('light',j%3?hi:'#ffd679',x+side*.411,y,t,.029,.029,n===0?.27:.075)
    }
  }
}
function canopy(l,n,hi){
  // Brass fins continue over the sidewalk, a different section at each entrance.
  const curve=(x,z)=>4.64+.048*z+(.014*x*x)+(n===1?-.32:1)*.28*Math.cos(x*.57+z*.19)
  for(let i=-11;i<=11;i++){
    const x=i*.57,sag=curve(x,.08),rim=curve(x,5.29),drip=curve(x,5.62)
    const edge=i===-11||i===11
    l.beam('chrome',i%2===0?gold:steel,[x,sag,0],[x,rim,5.34],edge?.34:.223,.134)
    l.beam('chip',n===0?teak:ink,[x,sag+.182,-.1],[x,rim+.182,5.32],.157,.582)
    l.beam('chrome',gold,[x,rim,5.19],[x,drip+.12,5.65],.114,.178)
    if(i%3===0)l.beam('light','#ffd7a5',[x,sag-.094,.2],[x,rim-.12,5.24],.07,.059)
    if(i!==11){
      l.beam('chrome',gold,[x,drip+.16,5.68],[x+.57,curve(x+.57,5.62)+.16,5.68],.178,.21)
      l.beam('light',hi,[x,drip+.071,5.74],[x+.57,curve(x+.57,5.62)+.071,5.74],.047,.12)
    }
  }
}
function desks(l,hi,n) {
  for(const s of [-1,1]){
    const x=s*3.52
    l.round('structure',n===1?ceramic:teak,x,.53,1.81,2.55,1.03,.78)
    l.round('chrome',gold,x,1.04,1.81,2.72,.096,.93)
    l.box('light',hi,x,.86,2.205,2.36,.048,.04)
    l.box('chrome',steel,x,1.25,1.73,.08,.38,.12)
    l.round('chip',ink,x,1.62,1.69,1.14,.68,.112)
    l.box('glass','#29505b',x,1.62,1.752,1.06,.57,.03)
    for(let j=0;j<5;j++)l.box('light',j%2?hi:'#f4cd87',x-.17,1.79-j*.078,1.773,.46-j*.036,.019,.012)
    l.cyl('chrome',steel,x+s*.27,.32,2.69,.057,.59,'pin')
    l.cyl('rubber',ink,x+s*.27,.079,2.69,.27,.095)
    l.cyl('structure',n===0?gold:'#418077',x+s*.27,.66,2.69,.279,.128)
    l.cyl('chrome',steel,x,3.51,1.76,.026,1.81,'pin')
    l.cyl('copper',gold,x,2.67,1.76,.31,.264)
    l.cyl('light','#ffe4aa',x,2.522,1.76,.29,.067)
  }
}
function place(world,a,site,n,mats){
  const {x,z,s,name,hi,cmd}=site,rot=s<0?PI:0
  const root=group(a.root,name,x,0,z);root.rotation.y=rot
  const m=new Batch(null,world.m),l=new Batch(null,world.m)
  // Glazed shopfront with physical shelving, service desk and a recessed entry.
  m.round('chip','#233039',0,2.29,.02,12.09,4.58,.58)
  m.round('copper',gold,0,.044,2.38,12.21,.081,4.97)
  plane(root,mats.paving,0,.092,2.47,12.08,4.72,0,-PI/2)
  m.round('chrome',steel,0,2.67,.32,5.39,2.45,.092)
  plane(root,artwork(site,n),0,2.67,.376,5.18,2.27)
  for(let side of [-1,1]){
    const u=side*5.9
    m.box('chrome',gold,u,2.18,2.3,.18,4.36,4.62)
    m.box('chip',ink,u,2.22,2.3,.22,4.39,4.41)
    for(let j=0;j<17;j++){
      const depth=.153+.08*Math.sin(.21+j*.42)
      const z=.29+j*.252
      m.box('chrome',j%3?gold:steel,u+side*.147,2.087,z,depth,4.013,.056,side*.243)
      if(j%4===2)l.box('light','#ffd49b',u+side*.131,2.25,z+.077,.022,3.79,.028)
    }
    m.round('chrome',gold,u,2.23,4.61,.33,4.42,.37)
    m.box('light',hi,u,2.27,4.815,.061,3.67,.043)
    m.round('chip',ink,side*3.57,.29,4.41,4.59,.39,.3)
    m.box('chrome',gold,side*3.57,.51,4.41,4.59,.094,.36)
    m.box('chrome',steel,side*1.37,1.99,4.45,.117,3.72,.14)
    m.box('copper',gold,side*3.72,2.03,4.45,.058,3.81,.067)
    l.box('copper',gold,side*3.62,3.1,4.45,4.49,.056,.061)
    plane(root,mats.glazing,side*3.565,2.08,4.4,4.36,3.2)
    cabinet(l,side*5.41,2.26,-side,hi,n)
    for(let j=0;j<7;j++)l.box('structure',side<0?steel:teak,side*(2.82+j*.31),2.27,.388,.161,4.14,.18)
    for(let j=0;j<5;j++)l.box('light',hi,side*(1.49+j*.29),.103,4.75,.22,.016,.053)
    a.solids.push({x:x+side*3.71,z:z+s*2.31,w:4.67,d:4.69})
  }
  a.solids.push({x,z:z+s*.58,w:3.05,d:1.61})
  a.lamps.push({x,z:z+s*4.3,col:n===2})
  // Tactile strip goes dark in the centre to frame the doorway.
  m.box('chrome',steel,0,.068,4.9,2.6,.135,.47)
  m.box('light',hi,0,.146,4.88,2.32,.015,.051)
  m.round('chip',ink,0,4.098,4.48,12.31,1.255,.351)
  m.box('chrome',gold,0,3.462,4.58,12.1,.082,.25)
  m.box('light','#ffe1b3',0,3.403,4.51,11.3,.041,.14)
  const sign=printed(root,name+' marquee',1536,144,(c,w,h)=>{
    c.fillStyle='#09131b';c.fillRect(0,0,w,h)
    c.fillStyle=hi;c.fillRect(8,6,142,132)
    type(c,'0'+(n+1),79,113,112,'#0a1923',0,'center')
    type(c,name.toUpperCase(),w/2,100,n===2?73:83,ceramic,0,'center')
    type(c,site.sub.toUpperCase(),w/2,127,19,hi,1,'center')
    type(c,'OM',1417,94,61,hi,0,'center')
    type(c,'SOUTH',1417,118,18,'#c9d6d6',1,'center')
  },0,4.091,4.661,12.03,1.132,0,0,1.23)
  canopy(l,n,hi)
  desks(l,hi,n)
  const greet=printed(root,name+' terminal',512,250,(c,w,h)=>{
    c.fillStyle=ink;c.fillRect(0,0,w,h)
    c.strokeStyle=hi;c.lineWidth=5;c.strokeRect(6,6,w-12,h-12)
    type(c,'0'+(n+1)+'   /   OMARCHY',w/2,64,23,hi,1,'center')
    type(c,name.toUpperCase(),w/2,146,63,ceramic,0,'center')
    type(c,'E   /   OPEN',w/2,208,29,hi,1,'center')
  },0,1.34,1.61,1.59,.788,0,0,1.2)
  m.round('chrome',steel,0,1.34,1.52,1.68,.87,.146)
  m.round('copper',gold,0,.57,1.49,.4,1.028,.4)
  m.box('light',hi,0,.57,1.701,.097,.51,.034)
  world.sites.push({x,z:z+3.81*s,y:1.64,name,cmd,face:sign.mesh,door:greet.mesh})
  a.main.absorb(m,root);a.detail.absorb(l,root)
}
export function addFoyers(world,a){
  const paving=galleryFloor()
  const glazing=new T.MeshPhysicalMaterial({
    name:'Gallery glazing',color:'#80c8d3',metalness:.72,roughness:.12,clearcoat:.65,
    transparent:true,opacity:.225,depthWrite:false,side:T.DoubleSide
  })
  for(let i=0;i<programs.length;i++)place(world,a,programs[i],i,{paving,glazing})
}
