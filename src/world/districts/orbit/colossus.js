import {T,TAU,PI,sin,cos,abs,mix,lerp3,shift,roundedPlan,disk,orbitLight,sign,
  white,titanium,cyan,ice,ink,graphite,blue,steel,brass,copper,amber} from './form.js'

// Four floors of parallel training cabinets. The aisles follow a continuous
// plan which broadens at the shoulders and rolls up towards the east corner.
function training(s,x,z){
  const {f,near}=s,n=80
  function surface(u,v,d=0,dy=0){
    const a=sin(TAU*u),b=cos(TAU*u),k=(abs(a)**3.52+abs(b)**3.52)**(-1/3.52)
    const shoulder=1+sin(PI*v)*.109-.118*v
    const p=(17.34*shoulder+d)*a*k,q=(14.42*shoulder+d)*b*k
    const twist=.346*v
    return [x+4.91*v*v+p*cos(twist)+q*sin(twist),
      5.83+v*(28.55+6.74*a+5.65*b)+dy,
      z+1.76*v+q*cos(twist)-p*sin(twist)]
  }
  const level=(v,d=0,h=0)=>(t,out,y)=>surface(t,v,d+out,h+y)
  for(let i=0;i<4;i++){
    const v=i/4
    const arc=level(v)
    const floor=(u,h,d)=>surface(u,v+h/4,d)
    f.patch('servers',n,2,(t,h)=>floor(t,h,-1.32),white,(t,h)=>[t*11,h])
    f.patch('clear',n,2,(t,h)=>floor(t,h,-.16),'#5289ad')
    f.sweep('metal',n,arc,[[-1.5,-.12],[.19,-.19],[.42,.18],[-.95,.28]],steel)
    f.sweep('skin',n,arc,[[.05,-.41],[1.49,-.086],[1.64,.26],[1.48,.41],[.04,.52]],white)
    orbitLight(f,arc,n,1.68,.033,.089,i===2?amber:ice)
    const top=level(v+.25)
    orbitLight(f,top,n,-.69,-.66,.142,amber)
    for(let k=0;k<18;k++){
      if((k+i)%3===1)continue
      const start=k/18+.0031
      const color=(i+k)%3?'#ffb361':'#ffc78a'
      // Warm service galleries occupy a few rack aisles at each level.
      near.patch('led',5,1,(u,h)=>floor(start+.028*u,.689+h*.058,-.76),color)
      for(let j=0;j<3;j++){
        near.patch('led',1,1,(u,h)=>floor(start+.014*j+.0011*u,.18+h*.51,-.76),color)
      }
    }
    near.sweep('shell',n,top,[[-.11,-1.11],[.02,-.94],[-.087,-.75]],graphite)
    for(let j=0;j<56;j++){
      const t=j/56
      const key=j%7===0
      const w=key?.00273:.00082
      const batch=key?f:near
      batch.patch('metal',1,2,(u,h)=>floor(t+(u-.5)*w,h,.004),key?titanium:steel)
      if(key){
        batch.patch('led',1,2,(u,h)=>floor(t+.00041*(u-.5),.18+.68*h,.031),i%2?amber:cyan)
      }else{
        near.patch('shell',1,2,(u,h)=>floor(t+w*.5,h,-1.39+u*1.36),blue,null,true)
      }
    }
  }
  // White load-bearing blades pass around the exterior like the blades of a
  // turbine. Deep chamfered hollows let the glass and training racks show.
  for(const start of [.016,.25,.491,.73]){
    const blade=(u,v,d=0)=>{
      const bow=sin(PI*v)
      const t=start+.128*v-.045*bow+u*(.036+.077*bow**2)
      return surface(t,v,1.65+2.41*bow+.94*sin(u*PI)+d,(v-.48)*2.28)
    }
    for(const end of [0,1]){
      f.patch('skin',1,20,(u,v)=>blade(end,v,-2.23+u*2.23),titanium,null,end===1)
      f.patch('skin',4,1,(u,v)=>blade(u,end,-2.23+v*2.23),white,null,end===0)
    }
    f.patch('skin',6,20,(u,v)=>blade(u,v),white)
    f.patch('metal',2,20,(u,v)=>blade(.175+u*.139,v,.069),steel)
    f.patch('led',1,20,(u,v)=>blade(.196+u*.026,v,.114),ice)
    near.patch('metal',1,20,(u,v)=>blade(.804+u*.012,v,.04),steel)
    for(let i=0;i<10;i++){
      near.patch('metal',4,1,(u,v)=>blade(.39+u*.336,.34+.0207*i+v*.0089,.041),graphite)
    }
  }
  const cap=level(1)
  f.sweep('skin',n,cap,[[-1.44,-.39],[1.96,-.021],[2.33,.13],[2.17,1.25],[1.62,1.69],[-.14,1.72],[-.61,.91]],white)
  orbitLight(f,cap,n,2.25,.75,.119,cyan)
  f.sweep('metal',n,cap,[[-.63,.97],[-1.82,.36],[-2.07,.24]],graphite)
  const top=(t,v)=>lerp3(cap(t,-2,.29),[x+4.91,34.54,z+1.76],v)
  f.patch('solar',n,1,(t,v)=>top(t,v*.9999),white,(u,v,i,j,p)=>[p[0]/14,p[2]/9.2])
  for(let i=0;i<16;i++){
    const t=i/16
    s.main.beam('chrome',steel,shift(top(t,0),0,.066,0),shift(top(t,.978),0,.066,0),.12,.112)
  }
}

// Street-facing lobby. Rows of cabinets sit behind the transparent facade,
// with actual copper buswork, status lights, louvres and a service gallery.
function podium(s,x,z){
  const {f,near,main,detail}=s,n=64
  const edge=roundedPlan(x,z,35.6,30,7.6)
  f.sweep('metal',n,edge,[[-.38,.025],[0,.24],[0,.38],[-.1,.49],[-2.71,.49]],brass)
  f.patch('servers',n,1,(t,h)=>edge(t,-2.51,.42+h*4.92),white,(u,v)=>[u*10,v])
  f.patch('clear',n,1,(t,h)=>edge(t,-.34,.42+h*4.92),'#93bdd2')
  for(let i=0;i<64;i++){
    const t=i/64
    const beam=(batch,key,col,offset,w,bottom,top)=>{
      const spacing=i%16<8?.00189:.00149
      batch.patch(key,1,1,(u,v)=>edge(t+(u-.5)*spacing*w,offset,mix(bottom,top,v)),col)
    }
    beam(f,'metal',titanium,-.22,i%2?.64:1.64,.39,5.48)
    if(i%2)beam(near,'led',amber,-.19,.132,.64,3.79)
    else detail.beam('chrome',brass,edge(t,-2.47,4.49),edge(t,-.32,4.49),.093)
  }
  for(const y of [1.01,1.31,1.62,4.31,4.74]){
    near.sweep('metal',n,edge,[[-1.44,y],[-1.38,y+.049],[-1.41,y+.116]],y>4?brass:steel)
  }
  f.sweep('skin',n,edge,[[-.38,4.81],[.11,4.89],[1.48,5.2],[1.56,5.56],[1.14,5.92],[-1.49,6.11]],white)
  orbitLight(f,edge,n,1.59,5.29,.104,ice)
  disk(f,'shell',n,t=>edge(t,-1.46,6.1),[x,6.1,z],graphite)
  // The upper marquee lights the two entry wings, under a deep chamfered visor.
  for(const signZ of [-1,1]){
    const face=z+signZ*15
    main.box('chrome',brass,x,3.23,face,18.95,2.9,.46)
    sign(s,x,3.23,face+.31*signZ,18.69,2.66,'COLOSSUS','SPACEX AI    /    TRAINING CLUSTER',signZ)
    main.box('light',amber,x,1.774,face+.162*signZ,18.49,.049,.09)
    for(const u of [-1,1]){
      for(let i=0;i<7;i++){
        const x0=x+u*(10.1+i*.68),d=i*.015
        detail.box('chrome',titanium,x0,2.68,face-signZ*(i*d+.24),.12,4.7,.57,u*.33)
        detail.box('light',i<3?cyan:ice,x0,1.11,face-signZ*(i*d-.082),.07,.59,.042)
      }
    }
  }
}

function fibre(s){
  const path=[[29,13.14,16],[25,12,9.5],[17,11.82,7.6],[0,13.45,8],[-12.6,11.78,8.85],
    [-21,10.63,11.94],[-26,11.96,17.2],[-26,15,19],[-26,21.36,19]]
  // Parallel transport a single elliptical profile along the centreline.
  // The filaments, collars and jacket must stay concentric through both bends.
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
  const n=80
  const points=curve.getSpacedPoints(n),axis=points.map((_,i)=>curve.getTangentAt(i/n))
  const up=Array(n+1)
  up[n/2]=new T.Vector3(0,1,0).projectOnPlane(axis[n/2]).normalize()
  for(const step of [-1,1]){
    for(let i=n/2+step;i>=0&&i<=n;i+=step){
      const turn=new T.Quaternion().setFromUnitVectors(axis[i-step],axis[i])
      up[i]=up[i-step].clone().applyQuaternion(turn)
    }
  }
  const front=axis.map((t,i)=>t.clone().cross(up[i]))
  function cable(i,t,r=0){
    return points[i].clone().addScaledVector(up[i],sin(t*TAU)*(1.46+r))
      .addScaledVector(front[i],cos(t*TAU)*(.946+r)).toArray()
  }
  const strip=(key,t,w,r,k,col)=>s.f.patch(key,n,k,(u,v,i)=>cable(i,t+w*(v-.5),r),col)
  strip('shell',.5,1,0,28,graphite)
  for(const side of [0,.5]){
    strip('skin',side+.25,.37,.041,12,white)
    for(const j of [-1,1])strip('metal',side+j*.064,.01,.061,1,brass)
    for(const j of [-1,0,1]){
      s.f.patch('signal',n,2,(u,v,i)=>cable(i,side+j*.037+(v-.5)*(j?.017:.028),.033),
        white,(u,v)=>[u,v])
    }
  }
  // Layered strain relief around the two terminal glands.
  for(const from of [9,64]){
    for(const [key,start,stop,r,col] of [['skin',0,3,.145,white],['metal',0,1,.17,titanium],
      ['led',1,2,.18,cyan],['metal',3,4,.17,brass]]){
      s.f.patch(key,stop-start,24,(u,v,i)=>cable(from+start+i,v,r),col)
    }
    for(const k of [from,from+4]){
      s.f.patch('metal',1,24,(u,v)=>cable(k,v,.18*u),steel,null,k!==from)
    }
  }
  // A narrow keel doubles as a wayfinding totem clear of the boulevard.
  for(const x of [-6.44,6.44]){
    s.main.box('chrome',steel,x,11.66,8,.25,2.01,.62)
    s.main.box('light',ice,x,11.05,7.534,.093,.63,.31)
  }
  sign(s,0,10.38,7.31,14.74,2.12,'ORBITAL EXCHANGE','07    /    STARLINK PORT')
  sign(s,0,10.38,8.72,14.74,2.12,'ORBITAL EXCHANGE','07    /    STARLINK PORT',1)
  s.main.box('chip',ink,0,10.38,8,14.75,2.14,1.26)
  s.main.box('light',cyan,0,9.281,8,13.86,.051,.92)
}

export function colossus(s){
  const x=31,z=26
  training(s,x,z)
  podium(s,x,z)
  fibre(s)
  s.record('AI-01','gpu','AI training cluster','Colossus',
    'Rows of GPUs train AI models together. Watch their signal cross the suspended fibres to the Starlink panel.',
    x,z,35.6,30,44.92,{radius:7.6,priority:1,mark:'AI',dx:4.92,dz:2.15})
}
