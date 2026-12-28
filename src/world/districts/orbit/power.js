import {TAU,PI,sin,ellipse,roundedPlan,disk,band,tube,lerp3,orbitLight,
  white,titanium,graphite,blue,ink,brass,copper,ice,cyan,amber,steel} from './form.js'

// A receiver and packet switch share a stepped foundation at the entrance
// from Autonomy Bay. The fins project beyond the glazing to shade the racks.
function exchange(s,x,z){
  const {f,near,main,detail}=s,n=48
  const rim=ellipse(x,z,14.68,14.68)
  f.sweep('metal',n,rim,[[-.26,.03],[0,.21],[0,.49],[-1.62,.67]],brass)
  f.patch('servers',n,1,(t,v)=>rim(t,-2.38,.44+v*4.96),white,(t,v)=>[t*8,v])
  f.patch('clear',n,1,(t,v)=>rim(t,-1.18,.44+v*4.93),'#8da8c5')
  f.sweep('skin',n,rim,[[-1.31,4.81],[.92,5.27],[1.23,5.52],[.93,6.24],[.27,6.52],[-3.99,6.94]],white)
  orbitLight(f,rim,n,1.14,5.78,.134,ice)
  for(let i=0;i<44;i++){
    const t=i/44
    main.box('chrome',titanium,...rim(t,-1.06,2.71),.139,4.91,.29,t*TAU)
    if(i%2===0)detail.box('light',amber,...rim(t,-.89,1.41),.082,1.55,.107,t*TAU)
  }
  band(s,x,z,13.99,0,3.51,12.6,1.98,'PACKET SWITCH','ORBITAL NETWORK')
  f.sweep('glass',n,rim,[[-3.88,6.71],[-4.92,9.23],[-5.73,12],[-5.88,16.64]],blue)
  for(let i=0;i<32;i++){
    const t=i/32
    const blade=(u,v)=>rim(t+v*.076,-3.9-2.21*v+.36*u+1.21*sin(v*PI),6.83+v*9.11)
    f.patch('metal',1,5,(u,v)=>blade(u,v),i%4===0?copper:titanium)
    near.patch('metal',1,5,(u,v)=>blade(u,v),titanium,null,true)
    if(i%2===0)main.beam('light',cyan,rim(t,-3.5,6.94),rim(t+.017,-2.91,8.37),.081)
  }
  f.sweep('skin',n,rim,[[-5.71,14.61],[-3.6,15.09],[-3.36,15.82],[-4.4,16.56],[-7.43,16.47]],titanium)
  orbitLight(f,rim,n,-3.41,15.71,.097,cyan)
  disk(f,'shell',n,t=>rim(t,-7.39,16.42),[x,16.42,z],ink)
  const crown=ellipse(x,z,6.16,6.16)
  f.sweep('metal',n,crown,[[0,16.3],[-.26,17.84],[-1.22,18.13]],steel)
  disk(f,'solar',n,t=>crown(t,-1.19,18.12),[x,18.12,z],white)
  for(let i=0;i<24;i++){
    detail.box('chrome',brass,...rim(i/24,-5.63,16.64),.26,.32,1.59,i/24*TAU)
  }
  s.record('SW-07','switch','Network switch','Packet Exchange',
    'A switch directs data between ports. Each rack below the curved canopy represents a separate connection.',
    x,z,29.36,29.36,18.14,{circle:true,priority:1,roofScale:.42})
}

function capacitor(s,x,z,h,index){
  const {f,near,detail}=s,n=28
  const rim=ellipse(x,z,4.23,4.23)
  f.sweep('metal',n,rim,[[-.09,.02],[0,.23],[-.16,.99],[-.34,1.27]],brass)
  f.sweep('skin',n,rim,[[-.37,1.17],[-.52,1.69],[-.52,h-3.28],[-.79,h-2.31],[-1.32,h-1.47],[-2.46,h-.89]],white)
  f.sweep('metal',n,rim,[[-2.31,h-.94],[-2.48,h-.16],[-2.77,h]],steel)
  disk(f,'shell',n,t=>rim(t,-2.7,h),[x,h,z],ink)
  for(const y of [2.01,h-4.19,h-3.64]){
    near.sweep('metal',n,rim,[[-.54,y-.051],[-.41,y],[-.41,y+.136],[-.51,y+.2]],steel)
  }
  for(let i=0;i<3;i++){
    f.patch('shell',4,1,(u,v)=>rim(i/3+.058*u,-.493,2.47+v*(h-6.81)),graphite)
    near.patch('led',1,1,(u,v)=>rim(i/3+.0039*u+.026,-.462,2.91+v*(h-8.14)),amber)
  }
  orbitLight(f,rim,n,-.396,1.43,.121,cyan)
  for(const side of [-1,1]){
    const p=x+side*.61
    detail.box('chrome',brass,p,h+.17,z,.71,.49,.49)
    detail.box('chrome',brass,p,h+.17,z,.15,.36,1.63)
  }
  s.record('C-0'+index,'capacitor','Buffer capacitor','Reserve '+index,
    'A capacitor briefly stores charge and helps the supply handle a sudden change in demand.',
    x,z,8.46,8.46,h,{circle:true,priority:3})
}

function battery(s,x,z,id){
  const {f,near,main,detail}=s
  const pill=roundedPlan(x,z,14.34,7.71,2.8),n=24
  f.sweep('metal',n,pill,[[-.138,.03],[0,.196],[0,.63],[-.69,.83]],copper)
  f.sweep('shell',n,pill,[[-.63,.79],[-.58,3.61],[-.34,4.02]],ink)
  for(let i=0;i<4;i++){
    const y=.93+.67*i
    near.sweep('metal',n,pill,[[-.58,y],[-.43,y+.08],[-.51,y+.36]],steel)
  }
  f.sweep('skin',n,pill,[[-.32,3.56],[.17,3.97],[.22,4.34],[-.36,4.83],[-1.43,4.94]],titanium)
  disk(f,'shell',n,t=>pill(t,-1.41,4.96),[x,4.96,z],blue)
  orbitLight(f,pill,n,.234,4.13,.083,amber)
  for(const side of [-1,1]){
    for(const u of [-3.3,3.3]){
      main.box('chrome',titanium,x+u,2.19,z+side*3.51,.317,3.07,.71)
      detail.box('light',cyan,x+u,2.51,z+side*3.899,.086,1.34,.092)
    }
    detail.box('chrome',brass,x+5.92*side,5.08,z,.54,.36,1.54)
  }
  s.record('B-'+id,'battery','Battery bank','Grid Reserve '+id,
    'The cells store energy for the cluster and support a steady supply when the load changes.',
    x,z,14.34,7.71,4.98,{radius:2.8,priority:3})
}

// A pair of low solar wings, with enough clearance to pass underneath.
// Only the two insulated footings touch the pavement.
function solar(s,x,z,id){
  const {f,near,main,detail}=s
  const r=3.19,h=7.19,w=21.43,d=13.62
  const ring=ellipse(x,z,r,r)
  f.sweep('metal',24,ring,[[-.08,.01],[0,.14],[-.07,.63],[-1.26,.95],[-1.6,4.16],[-1.36,5.19]],brass)
  f.sweep('skin',24,ring,[[-1.33,5.12],[-.98,5.74],[-1.19,h-.41]],white)
  for(let i=0;i<4;i++)orbitLight(near,ring,24,-1.37,1.18+i*.39,.078,cyan)
  const edge=roundedPlan(0,0,w,d,1.56)
  const deck=(u,a,y)=>{
    const [p,,q]=edge(u,a,0)
    return [x+p,h+y-.306*q,z+q]
  }
  f.sweep('skin',32,deck,[[-.61,-.76],[-.03,-.29],[0,-.08],[-.14,.08],[-.56,.09]],white)
  f.patch('solar',32,1,(t,v)=>lerp3(deck(t,-.56,.068),[x,h+.068,z],v*.99999),white,
    (u,v,i,j,p)=>[(p[0]-x)/(w*.58),(p[2]-z)/(d*.58)])
  disk(f,'metal',32,t=>deck(t,-.61,-.76),[x,h-.76,z],steel)
  // Reverse orientation on the underside.
  near.patch('shell',32,1,(u,v)=>lerp3(deck(u,-.61,-.77),[x,h-.77,z],v*.99999),ink,null,true)
  for(const side of [-1,1]){
    for(const q of [-3.63,3.63]){
      main.beam('chrome',steel,[x,h-1.08-.306*q,z+q],[x+9.37*side,h-1.08-.306*q,z+q],.52)
      main.beam('chrome',titanium,[x,3.96,z],[x+6.89*side,h-1.12-.306*q,z+q],.41)
      detail.beam('light',amber,[x,h-1.38-.306*q,z+q],[x+8.21*side,h-1.38-.306*q,z+q],.091)
    }
  }
  // Only the footing blocks pedestrians. Select the whole canopy overhead.
  s.record('PV-'+id,'power','Solar array','Sun Deck '+id,
    'Photovoltaic cells convert light into electrical power. The two rows double as sheltered walkways.',
    x,z,r*2,r*2,9.36,{circle:true,mark:'PV',w,d,roofScale:.455,dz:-1.67})
}

export function power(s){
  exchange(s,-99,-35)
  for(const [i,[x,z,h]] of [[-103,23,15.2],[-103,35,19.41],[-103,47,14.35],[110,-27,11.23],[110,-38,14.6]].entries()){
    capacitor(s,x,z,h,i+1)
  }
  for(let i=0;i<3;i++){
    const d=i*1.18
    tube(s.f,'metal',[[-104+d,7.51,24],[-104+d,7.89,30],[-99+d,7.98,31],
      [-94+d,7.84,31],[-89+d,7.79,33]],.369,copper,22,8)
    tube(s.f,'metal',[[-105+d,11.52,35],[-105+d,10.83,43],[-104+d,10.11,47]],.26,titanium,8,7)
  }
  for(const [i,x] of [34,52,70,88,106].entries())battery(s,x,54,'0'+(i+1))
  for(const [i,x] of [-74.7,-56.1,-37.5].entries())battery(s,x,-23.44,'0'+(i+6))
  solar(s,-25.3,48.2,'01')
  solar(s,-48,51.6,'02')
}
