import {T,Fabric,PI,TAU,sin,cos,lerp3,tube,disk,ellipse,roundedPlan,orbitLight,band,sign,
  white,titanium,graphite,blue,ink,brass,copper,ice,cyan,amber,steel} from './form.js'

// The four memory packages are tapered, louvred vessels. Twin white side
// fairings rise to cradle the solar deck, with the fins exposed on both ends.
function memory(s,x,z,h,id){
  const {f,near,main,detail}=s,n=40
  const hull=roundedPlan(x,z,14.6,28,5.6)
  const scalar=(t,v,d=0,y=0)=>{
    const [u,,q]=hull(t,d+.85*sin(PI*v)-.95*v,0)
    return [u,1.12+v*(h-4.42+.144*(z-q))+y,q-2.82*v*v]
  }
  const cap=(t,d,y)=>scalar(t,1,d,y)
  f.sweep('metal',n,hull,[[-.29,.01],[0,.196],[0,.49],[-.61,.69],[-.61,1.19],[0,1.29]],brass)
  f.patch('glass',n,6,(t,v)=>scalar(t,v),blue)
  f.sweep('skin',n,cap,[[.28,-.35],[1.31,.31],[1.41,.69],[.7,1.38],[-1.16,1.41],[-1.54,.95]],white)
  orbitLight(f,cap,n,1.34,.74,.078,ice)
  f.patch('solar',n,1,(t,v)=>lerp3(cap(t,-1.43,.973),[x,h-2.33,z-2.82],v*.999),white,
    (u,v,i,j,p)=>[(p[0]-x)/10,(p[2]-z)/6.7])
  for(let i=0;i<11;i++){
    const k=(i+1)/12
    const arc=(t,d,y)=>scalar(t,k,d,y)
    const batch=i%3?near:f
    batch.sweep('metal',n,arc,[[-.045,-.117],[.44,0],[.44,.09],[-.09,.14]],i%3?steel:titanium)
    if(i%3===1)orbitLight(near,arc,n,.061,.228,.079,(i+Number(id))%2?ice:amber)
  }
  for(let j=0;j<4;j++){
    const panel=(u,v,d=0)=>scalar(.004+j*.25+.091*u+.062*v,v,.54+.55*sin(PI*u)+d)
    f.patch('skin',5,8,(u,v)=>panel(u,v),white)
    f.patch('metal',2,8,(u,v)=>panel(.23+u*.19,v,.057),graphite)
    f.patch('led',1,8,(u,v)=>panel(.28+u*.056,v,.088),ice)
    for(let i=0;i<7;i++){
      near.patch('shell',1,1,(u,v)=>panel(.46+u*.31,.12+.0255*i+.012*v,.05),blue)
    }
  }
  for(const side of [-1,1]){
    const x0=x+side*7.29
    for(let j=0;j<8;j++){
      const z0=z-6.72+j*1.91
      main.box('chrome',copper,x0,.49,z0,1.06,.76,.77)
      detail.box('light',j%4===0?amber:cyan,x0+side*.54,.54,z0,.081,.109,.43)
    }
  }
  for(const w of [-2,2])main.box('chrome',brass,x+w,3.66,z+14.11,.331,.43,2.4)
  sign(s,x,3.66,z+15.43,7.14,1.33,'MEMORY   '+id,'TRAINING DATA',1)
  s.record('M-'+id,'memory','Training memory','Memory Hall '+id,
    'Working memory holds the data and intermediate results needed by processors during training.',
    x,z,14.6,28,h,{radius:5.6,dz:-2.82,roofScale:.54})
}

// One rotating rotor mesh per bank. The blade profile changes continuously
// in both angle of attack and chord. It reads from the top or between vents.
function rotor(s,x,y,z,rate){
  const spin=new T.Group()
  spin.name='Thermal rotor'
  spin.position.set(x,y,z)
  s.a.root.add(spin)
  s.world.fans.push({spin,rate})
  const f=new Fabric(spin,s.f.finishes,'Thermal rotor')
  const hub=ellipse(0,0,2.43,2.43)
  f.sweep('skin',32,hub,[[-.19,-1.48],[0,-.71],[-.11,.09],[-.47,.42],[-.81,.49]],titanium)
  disk(f,'skin',32,t=>hub(t,-.78,.49),[0,.49,0],graphite)
  f.sweep('skin',32,hub,[[-.68,.441],[-.79,.54],[-.89,.536]],brass)
  const twist=Math.sign(rate)
  for(let i=0;i<15;i++){
    const blade=(u,v,d=0)=>{
      const r=2.22+7.61*v
      const a=TAU*(i/15+u*(.062-.014*v)+twist*(.095*v**1.7-.043*v))
      return [r*sin(a),-.74+twist*.64*(u-.47)*(1+v)+.26*sin(u*PI)+d,r*cos(a)]
    }
    f.patch('skin',4,7,(u,v)=>blade(u,1-v),i%5===0?brass:titanium)
    f.patch('skin',1,7,(u,v)=>blade(0,v,-u*.23),steel)
    f.patch('skin',1,7,(u,v)=>blade(.051*u,1-v,.017),graphite)
  }
  f.flush()
}

function exchanger(s,x,z,id){
  const {f,near,main,detail}=s,n=48
  const rim=ellipse(x,z,12.83,12.83)
  const y=id==='01'?11.31:15.92
  f.sweep('metal',n,rim,[[-.36,.01],[0,.12],[0,.56],[-1.71,.73],[-1.79,1.19]],brass)
  f.sweep('shell',n,rim,[[-1.69,.51],[-1.57,2.69],[-2.23,y-3.11],[-1.61,y-2.32]],graphite)
  for(let i=0;i<6;i++){
    const h=1.18+(y-4.54)*(i/6)
    orbitLight(near,rim,n,-1.49-.66*(i/6),h,.091,i%3?cyan:amber)
  }
  for(let i=0;i<60;i++){
    const t=i/60
    const arch=(u,v,d=0)=>{
      const r=-1.63+1.54*u+.63*sin(v*PI)
      return rim(t+.012*sin(v*PI)+d,r,.52+v*(y-2.29))
    }
    const batch=i%2?near:f
    batch.patch('metal',1,5,(u,v)=>arch(u,v),i%3?titanium:copper)
    batch.patch('metal',1,5,(u,v)=>arch(u,v,.0027),i%3?steel:brass,null,true)
    batch.patch('skin',1,5,(u,v)=>arch(1,v,.0027*u),i%3?white:steel)
    if(i%6===0)detail.beam('light',amber,rim(t+.005,.38,1.78),rim(t+.01,.42,3.31),.106)
  }
  f.sweep('skin',n,rim,[[-1.81,y-2.51],[.63,y-2.26],[.85,y-1.88],[.74,y-.46],[.18,y],[-1.86,y+.04],[-2.39,y-.29]],white)
  f.sweep('metal',n,rim,[[-2.36,y-.26],[-2.61,y-.58],[-2.61,y-2.87],[-2.43,y-3.17]],graphite)
  orbitLight(f,rim,n,.81,y-1.11,.19,cyan)
  disk(f,'shell',n,t=>rim(t,-2.25,y-3.04),[x,y-3.04,z],ink)
  for(let i=0;i<24;i++){
    const t=i/24
    detail.box('chrome',steel,...rim(t,-1.13,y+.04),.27,.22,.98,t*TAU)
    if(i%4===0)main.box('light',amber,...rim(t,-1.12,y+.18),.19,.103,.86,t*TAU)
  }
  band(s,x,z,13.14,.5,3.85,11.14,1.66,'THERMAL   '+id,'HEAT EXCHANGE')
  rotor(s,x,y-.57,z,id==='01'?.84:-.92)
  s.record('F-'+id,'fan','Cooling fan','Thermal Stack '+id,
    'Rotating blades move air past a bank of metal fins. Copper lines bring heat here from Colossus.',
    x,z,25.66,25.66,y+.08,{circle:true})
}

function manifold(s){
  for(const r of [-1,0,1]){
    const d=r*1.29
    const p=[[46+d,7.7,31],[54+d,8,35],[62+d,8.1,39],[76+d,9.8,39],[82+d,10.56,35],[88+d,10.36,30]]
    tube(s.f,'metal',p,.51,copper,24,10)
    for(let j=0;j<4;j++){
      const a=p[j+1],b=p[j+2]
      tube(s.near,'metal',[lerp3(a,b,.041),lerp3(a,b,.114)],.577,titanium,2,10)
    }
    const q=[[95+d,9,33],[92+d,11,43],[76+d,9.6,45],[58+d,8.6,43],[44+d,8.1,36]]
    tube(s.f,'metal',q,.49,copper,30,10)
    for(let j=0;j<4;j++){
      const a=q[j],b=q[j+1]
      tube(s.near,'metal',[lerp3(a,b,.072),lerp3(a,b,.137)],.551,steel,2,10)
    }
  }
}

export function works(s){
  for(const [i,h] of [17.4,24.1,28.2,20.7].entries())memory(s,30+i*20.6,-37.76,h,'0'+(i+1))
  exchanger(s,67,23,'01')
  exchanger(s,97,23,'02')
  manifold(s)
}
