import {TAU,PI,sin,cos,ellipse,disk,lathe,tube,shift,lerp3,orbitLight,sign,band,
  white,titanium,cyan,ice,ink,graphite,steel,brass,copper,amber,red} from './form.js'

// The vehicle is a static sculpture. The ground equipment and pad have real
// depth even at eye level. Nothing here controls the orbital camera or beam.
function vehicle(s,x,z){
  const {f,near,main,detail}=s,n=48
  const skin=(key,profile,col)=>lathe(f,key,x,z,profile,col,n)
  const point=(r,y,t)=>[x+r*sin(t*TAU),y,z+r*cos(t*TAU)]
  skin('shell',[[3.13,7.3],[3.81,8.29],[3.86,9.42],[3.68,11.17]],ink)
  skin('skin',[[3.68,11.17],[3.68,34.81],[3.58,35.46],[3.58,37.02],[3.78,38.74],[3.78,49.67]],white)
  skin('shell',[[3.69,33.19],[3.71,33.34],[3.71,38.59],[3.92,38.81],[3.93,39.11],[3.79,39.21]],graphite)
  skin('metal',[[3.77,49.66],[3.86,50.19],[4.37,51.72],[4.37,52.12],[4.29,52.47]],titanium)
  // The shroud has a round shoulder and a smooth tangent at its tip.
  const shroud=(t,h,d=0)=>{
    const theta=h*PI*.5
    return point(.013+4.282*cos(theta)*(.69+.31*cos(theta))+d,52.37+14.69*sin(theta),t)
  }
  f.patch('skin',n,18,(t,h)=>shroud(t,h),white)
  for(const tic of [.18,.68]){
    f.patch('metal',1,14,(t,h)=>shroud(tic+t*.0043,h*.98,.027),steel)
  }
  skin('shell',[[4.317,52.12],[4.317,52.8]],ink)
  skin('metal',[[3.67,11.13],[3.71,11.51],[3.71,11.83],[3.68,11.87]],steel)
  for(const y of [13.18,13.67,19.84,25.8,31.51,32.72,33.06,41,41.32,48.54,49.43]){
    const r=y<39?3.7:3.8
    lathe(near,'metal',x,z,[[r,y],[r,y+(y<14?.078:.043)]],steel,n)
  }
  for(const y of [8.87,35.14,37.86,50.37]){
    const r=y<11?3.871:y>41?3.94:3.721
    skin('led',[[r,y],[r,y+.066]],y<38?amber:ice)
  }
  // A sweep across the payload door is repeated on the launch ring below.
  for(const t of [.43,.93]){
    for(let i=0;i<3;i++){
      const width=i===0?.076:i===1?.043:.031
      const arc=(h)=>t+.085*h*h+.012*h+.001*i
      f.patch(i?'metal':'shell',2,18,(u,v)=>{
        const h=v*.43
        return shroud(arc(v)+(i*.031+u*width)*(1-v*.76),h,.028+i*.009)
      },i===1?brass:graphite)
    }
    // Short service markings, inset under the dark interstage ring.
    for(let j=0;j<9;j++){
      const phi=t+.0065*j,y=32.27-(j%4===0?.49:.1)
      near.patch('shell',1,1,(u,v)=>point(3.704,y+(32.54-y)*v,phi+u*.0029),graphite)
    }
  }
  band(s,x,z,3.817,.456,44.4,6.29,1.87,'ORBIT   07','STARLINK')
  for(let i=0;i<4;i++){
    const t=i/4+.045
    main.beam('chrome',titanium,point(3.66,10.9,t),point(3.66,33.44,t),.35,.26)
    main.beam('chrome',steel,point(3.72,37.42,t),point(3.72,50.59,t),.21,.29)
    // Tapered, folded aerodynamic fairings at the foot of the silver hull.
    const rib=(u,v)=>point(3.32+(1-v)**2*1.88+.48*sin(TAU*u),9+v*12.9,t+.038*(1-.51*v)*cos(TAU*u))
    f.patch('shell',10,7,(u,v)=>rib(u,v),ink)
    main.beam('chrome',steel,point(5.22,9.13,t),point(4.21,14.26,t),.29)
    main.beam('chrome',steel,point(4.21,14.26,t),point(3.76,20.52,t),.15)
    for(const h of [11.2,14.73,20.6,26.4,32.4,39.66,48.73]){
      detail.beam('chrome',brass,point(h>39?3.98:3.86,h,t-.012),point(h>39?3.98:3.86,h,t+.012),.076)
    }
    // Four small black panels under the white shell.
    f.patch('shell',4,1,(u,v)=>point(3.8,39.59+1.22*v,t+.044*u+.06),ink)
    for(let k=0;k<5;k++){
      detail.beam('chrome',steel,point(3.82,39.67+.22*k,t+.06),point(3.82,39.67+.22*k,t+.104),.043)
    }
  }
  for(let i=0;i<7;i++){
    const [u,,v]=point(i===0?0:1.95,0,i/6)
    lathe(f,'metal',u,v,[[.87,5.67],[.8,6.03],[.51,7.24],[.94,8.24]],graphite,14)
    lathe(near,'metal',u,v,[[.91,5.65],[.91,5.86]],copper,14)
  }
}

function platform(s,x,z){
  const {f,near,main,detail}=s,n=72
  const edge=ellipse(x,z,14.61,14.61)
  f.sweep('metal',n,edge,[[-.21,0],[0,.21],[0,.52],[-.37,.69],[-4.92,.69]],titanium)
  f.sweep('shell',n,edge,[[-.99,.68],[-1.32,1.16],[-1.32,2.56],[-2.26,3.28],[-6,3.28],[-6.52,3.02]],graphite)
  f.sweep('metal',n,edge,[[-1.43,2.78],[-1.51,3.03],[-1.72,3.36],[-2.54,3.36]],brass)
  f.sweep('skin',n,edge,[[-6.51,2.96],[-6.85,3],[-7.14,3.65],[-7.41,3.74],[-11.6,3.74]],titanium)
  orbitLight(f,edge,n,-1.29,1.09,.117,amber)
  orbitLight(f,edge,n,-7.075,3.51,.139,amber)
  orbitLight(f,edge,n,-1.307,2.48,.073,amber)
  orbitLight(f,edge,n,-3.65,3.38,.127,amber)
  for(let i=0;i<36;i++){
    const t=i/36
    const mark=i%3===0
    main.box('chrome',steel,...edge(t,-1.18,1.96),.34,1.89,.49,t*TAU)
    detail.box('chip',ink,...edge(t+.012,-1.31,1.98),.66,.82,.14,t*TAU)
    for(let j=0;j<4;j++)detail.box('chrome',titanium,...edge(t+.012,-1.235,1.68+.19*j),.53,.049,.085,t*TAU)
    main.box('light',mark?amber:ice,...edge(t,-2.59,3.51),mark?.69:.21,.19,.22,t*TAU)
    near.patch('metal',2,1,(u,v)=>edge(t+u*.00169,-2.61-3.4*v,3.31),titanium)
    if(mark){
      main.beam('chrome',copper,edge(t,-7.14,3.67),edge(t,-9.79,7.87),.78,.94)
      main.beam('light',amber,edge(t,-6.76,3.92),edge(t,-8.98,7.55),.126)
      detail.beam('chrome',brass,edge(t,-7.79,3.76),edge(t,-9.79,6.61),.33)
      main.box('chip',ink,...edge(t,-9.84,7.87),.88,.87,2.11,t*TAU)
      detail.box('light',amber,...edge(t,-8.78,7.87),.65,.09,.17,t*TAU)
    }
  }
  disk(f,'shell',n,t=>edge(t,-11.46,3.72),[x,3.72,z],ink)
  band(s,x,z,13.84,.47,2.02,9.12,1.31,'PAD   07','PAYLOAD SERVICE',amber)
  band(s,x,z,13.84,.09,2.02,9.12,1.31,'PAD   07','PAYLOAD SERVICE',amber)
  s.record('PAD-07','port','Payload interface','Launch Apron',
    'The pad stands in for an output port. A static launch vehicle carries the payload above its docking ring.',
    x,z,29.22,29.22,67.06,{circle:true,priority:1,mark:'PAD',roofScale:.33})
}

function gantry(s,x,z){
  const {main,detail,f,near}=s
  const y0=1.03,h=5.52,w=3.71,slot=8.7
  const nodes=[[-w,-w],[w,-w],[w,w],[-w,w]]
  const base=ellipse(x,z,6.04,6.04)
  f.sweep('metal',32,base,[[-.11,0],[0,.17],[-.16,.81],[-.51,1.09]],titanium)
  disk(f,'shell',32,t=>base(t,-.48,1.11),[x,1.11,z],ink)
  for(const [i,[dx,dz]] of nodes.entries()){
    const [ux,uz]=nodes[(i+1)%4]
    main.box('chrome',steel,x+dx,27.68,z+dz,.66,54.61,.66)
    main.box('light',red,x+dx,55.14,z+dz,.24,.34,.24)
    for(let j=0;j<9;j++){
      const y=y0+j*h
      const a=[x+dx,y,z+dz],b=[x+ux,y,z+uz]
      main.beam('chrome',titanium,a,shift(b,0,h,0),.25)
      main.beam('chrome',steel,b,shift(a,0,h,0),.29)
      main.beam('chip',graphite,a,b,.53)
      for(let k=0;k<3;k++){
        const v=(k+1)*.34
        detail.beam('chrome',k===2?brass:steel,shift(a,0,v,0),shift(b,0,v,0),.083)
      }
      detail.box('chrome',steel,...shift(lerp3(a,b,.5),0,.56,0),.13,1.17,.13)
      if(j%2)main.beam('light',amber,shift(a,0,-.32,0),shift(b,0,-.32,0),.11)
    }
  }
  for(let j=0;j<10;j++){
    const y=y0+j*h
    main.box('chip',graphite,x,y,z,slot,.48,slot)
    main.box('chrome',titanium,x,y+.19,z,slot+.08,.17,slot+.08)
    for(const side of [-1,1]){
      detail.box('light',amber,x,y+.1,z+side*4.406,6.81,.12,.17)
      detail.box('light',amber,x+side*4.406,y+.1,z,.17,.12,6.81)
    }
  }
  main.box('chrome',graphite,x,26.9,z,2.94,52.6,2.94)
  for(const dx of [-1,1]){
    main.box('light',cyan,x-1.34*dx,26.98,z-1.51,.14,49,.12)
    for(let j=0;j<3;j++){
      const x0=x+dx*(2.11+.49*j)
      lathe(f,'metal',x0,z-.39,[[.195,1.12],[.195,51.01]],j===1?copper:titanium,8)
    }
  }
  for(const [j,r] of [[3,15.81],[6,16.68],[8,16.21]]){
    const y=y0+j*h
    main.box('chip',graphite,x+r*.54,y+.34,z,r,.88,3.41)
    for(const side of [-1,1]){
      const a=[x+2,y+.69,z+1.54*side],b=[x+r,y+.69,z+1.54*side]
      for(let k=0;k<7;k++){
        const p=lerp3(a,b,k/7),q=lerp3(a,b,(k+1)/7)
        main.beam('chrome',titanium,p,shift(q,0,1.49,0),.2)
        detail.beam('chrome',steel,p,shift(p,0,1.49,0),.137)
      }
      main.beam('chrome',steel,shift(a,0,1.5,0),shift(b,0,1.5,0),.31)
      main.beam('light',amber,shift(a,0,-.49,side*.22),shift(b,0,-.49,side*.22),.14)
      main.beam('chrome',steel,shift(a,0,-5,0),lerp3(a,b,.61),.34)
      tube(near,'metal',[a,shift(lerp3(a,b,.4),0,.71,0),shift(b,0,.19,0),shift(b,3,-.38,0)],.17,copper,9,7)
    }
  }
  for(let i=0;i<2;i++){
    const p=[x-2.14+i*4.28,51.5,z]
    main.beam('chrome',titanium,p,shift(p,0,8,0),.19)
    main.box('light',red,p[0],59.5,p[2],.29,.37,.29)
  }
  sign(s,x,8.36,z-4.216,7.71,1.53,'SERVICE   07','UMBILICAL TOWER',-1,amber)
  s.record('IO-07','connector','Service umbilical','Access Tower',
    'An umbilical carries power and information across a temporary connection. The truss holds three access arms.',
    x,z,12.08,12.08,55.01,{circle:true,mark:'I/O',roofScale:.51})
}

export function launch(s){
  const x=-65.7,z=33.2
  platform(s,x,z)
  vehicle(s,x,z)
  gantry(s,x-20.58,z-.03)
}
