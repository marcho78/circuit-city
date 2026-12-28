import {PI,TAU,sin,cos,white,titanium,graphite,ink,cyan,blue,ice,steel,brass,ellipse,roundedPlan,
  disk,orbitLight,tube,lerp3,band,lathe} from './form.js'
import {antenna} from './registry.js'

// Each flat panel has a milled perimeter. Only the phase
// illumination changes. All four pedestals and panels remain stationary.
function array(s,p,yaw,pitch,k,id){
  const {f,near,main,detail}=s,[x,y,z]=p
  const full=k===1
  const ca=cos(yaw),sa=sin(yaw),ct=cos(pitch),st=sin(pitch)
  function local(u,h,v){
    const a=k*u,b=k*(v*ct-h*st)
    return [x+ca*a-sa*b,y+k*(h*ct+v*st),z+sa*a+ca*b]
  }
  const rim=roundedPlan(0,0,29.4,19.48,3.61)
  const form=(t,d,h)=>local(...rim(t,d,h))
  const n=full?64:32
  f.sweep('skin',n,form,[[-3.1,-1.82],[-1.05,-1.67],[-.54,-1.53],[-.08,-.85],
    [0,-.54],[0,-.18],[-.32,.026],[-1.24,.036],[-1.47,-.09]],white)
  f.sweep('metal',n,form,[[-1.38,.025],[-1.68,.02],[-1.78,-.12]],graphite)
  const back=(u,v)=>{
    const [a,,b]=rim(u,-3.095,0)
    return [a*(1-v),-1.807-.56*v,b*(1-v)]
  }
  f.patch('solar',n,1,(u,v)=>local(...back(u,v*.9999)),titanium,(u,v)=>{
    const [a,,b]=back(u,v)
    return [a/17,b/11]
  },true)
  f.patch('panel',n,1,(u,v)=>{
    const [a,,b]=rim(u,-1.63,0)
    return local(a*(1-v*.99999),0,b*(1-v*.99999))
  },white,(u,v)=>{
    const [a,,b]=rim(u,-1.63,0)
    return [.5+a*(1-v)/26.4,.5+b*(1-v)/16.9]
  })
  orbitLight(f,form,n,.01,-.421,.105,ice)
  f.patch('signal',n,1,(t,v)=>form(t,-.74-.13*v,.057),white,(t,v)=>[.958+.042*cos(t*TAU),v])
  for(const side of [-1,1]){
    for(let j=-3;j<=3;j++) {
      const c=j*2.94
      near.patch('metal',4,1,(u,v)=>local(c+.07*v,-1.824-.35*cos(u*PI/2),side*(2.37+u*4.28)),titanium,null,side<0)
    }
    for(const [b,h] of [[3.84,-2.1],[-3.84,-2.1]]){
      main.beam('chrome',steel,local(.82*side,-3.23,0),local(9.46*side,h,b),.42*k,.64*k)
    }
    main.beam('light',cyan,local(11.6*side,-1.74,-5),local(11.6*side,-1.74,5),.09*k)
    if(full)for(let i=0;i<22;i++){
      const v=(i-10.5)*.462
      detail.beam('chip',ink,local(side*14.656,-.43,v),local(side*14.408,-1.07,v),.094,.19)
    }
  }
  const deck=full?6.84:1.1
  const baseZ=z+(full?1.83:.71)
  const stem=ellipse(x,baseZ,3.78*k,3.78*k)
  const radius=full?10.17:3.96
  const plinth=ellipse(x,baseZ,radius,radius)
  f.sweep('metal',n,plinth,[[-.11,.03],[0,.31],[-.083,.54],[-1.31,.57]],brass)
  if(full){
    f.patch('servers',n,1,(u,v)=>plinth(u,-1.86,.43+v*4.99),white,(u,v)=>[u*5.55,v])
    f.patch('clear',n,1,(u,v)=>plinth(u,-.78,.46+v*4.96),'#7ec2e8')
    for(let i=0;i<48;i++){
      const p=plinth(i/48,-.67,2.95)
      main.box('chrome',titanium,...p,i%4?.097:.317,5.29,.33,i/48*TAU)
      if(i%4===0)detail.box('light',cyan,...plinth(i/48,-.472,2.2),.055,2.64,.041,i/48*TAU)
    }
    f.sweep('skin',n,plinth,[[-.81,4.81],[.69,4.96],[1.17,5.34],[1.11,5.99],[.14,6.46],[-2.92,6.82]],white)
    orbitLight(f,plinth,n,1.18,5.43,.147,cyan)
    band(s,x,baseZ,9.93,.5,3.67,13.94,1.96,'STARLINK','01    /    PHASED ARRAY')
    for(const d of [-1,1])band(s,x,baseZ,9.93,d*.043,2.71,4.39,1.1,d<0?'UPLINK':'DOWNLINK')
  }else{
    f.sweep('skin',32,plinth,[[-.47,.5],[-.31,.88],[-.69,1.07]],white)
  }
  disk(f,'metal',n,t=>plinth(t,full?-2.88:-.63,deck),[x,deck,baseZ],steel)
  f.sweep('skin',n,stem,[[0,deck],[-.22*k,deck+k*1.14],[-1.3*k,deck+k*1.9],[-1.93*k,y-5.2*k],[-1.53*k,y-3.49*k]],white)
  for(let j=0;j<3;j++){
    orbitLight(f,stem,n,-.09*k,deck+.16*k+.26*j*k,.078*k,cyan)
  }
  const crown=local(0,-3.25,0)
  for(const side of [-1,1]){
    // The load paths flare apart under the cantilevered antenna.
    const foot=[x+side*1.72*k,deck+.31,baseZ]
    const arch=(t,v,d=0)=>{
      const aim=local(7.74*side,-1.77,1.24)
      const q=lerp3(foot,aim,v)
      return [q[0]+side*k*(-1.65*sin(v*PI)+(.72+.32*v+d)*sin(TAU*t)),q[1],
        q[2]+k*((1.27-.71*v+d)*cos(TAU*t)+.46*sin(PI*v))]
    }
    f.patch('skin',12,7,(u,v)=>arch(u,v),white,null,side<0)
    near.patch('metal',2,7,(u,v)=>arch(.481+.038*u,v,.023),blue,null,side<0)
    f.patch('signal',2,7,(u,v)=>arch(.495+.01*u,v,.043),white,(u,v)=>[.74+v*.21,u])
    main.beam('chrome',brass,local(2.7*side,-2.51,-3),crown,.45*k)
  }
  lathe(f,'metal',crown[0],crown[2],[[2.43*k,crown[1]-1.26*k],[2.57*k,crown[1]-.54*k],[1.73*k,crown[1]+.9*k]],steel,24)
  if(full){
    for(let i=0;i<12;i++) {
      const t=i/12
      tube(near,'metal',[plinth(t,-3.82,6.89),stem(t,.48,7.12),stem(t,-1.54,10.04),stem(t,-1.69,12.37)],.086,i%3?steel:brass,9,5)
    }
  }
  s.record('PA-'+id,'connector','Starlink phased array',full?'Orbital Exchange':'Terminal '+id,
    full?'The flat panel steers a radio beam electronically. Start a link to see the signal leave Colossus.':
      'Many small antenna elements work together to track a moving satellite without turning the panel.',
    x,baseZ,radius*2,radius*2,y+k*9.74*st,{circle:true,priority:full?1:2,mark:'ARRAY',dx:-sa*ct*3*k,dz:-baseZ+z+ca*ct*3*k})
}

export function arrays(s){
  array(s,antenna,.29,.745,1,'01')
  array(s,[-24,10.63,-35],2.61,.81,.48,'02')
  array(s,[-46,12.3,-42],2.76,.58,.54,'03')
  array(s,[-68,10.43,-35],3.55,.69,.48,'04')
}
