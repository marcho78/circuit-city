import {PI,TAU} from '../../../render/parts.js'
import {mix} from '../../layout.js'
import {ellipse,roundedPlan,inscription,disk,lerp3,orbitLight,pearl,platinum,silver,gold,gasket,ink,violet,lamp} from './fabric.js'
import {components} from './registry.js'
const {sin,cos}=Math

// Use vertices where the profile bends. Only one subdivision is needed
// along the straight portion of a port or package.
function section(plan,count) {
  const n=count/4
  return (t,d,y)=>{
    const k=Math.floor(t*4),q=(t*4-k)*n
    return plan((k*2+(q<n-1?q/(n-1):1+q-(n-1)))/8,d,y)
  }
}

function receptacle(s,sign,z,number){
  const {f,a,near}=s,x=sign*124.88,y=4.24
  const outer=section(roundedPlan(0,0,18.18,8.26,3.91),32)
  const tab=section(roundedPlan(0,0,11.66,1.18,.41),16)
  const shell=(p,t,d,u)=>{
    const [width,,height]=p(t,d,0)
    return [x+sign*u,y+height,z-sign*width]
  }
  const slot=(t,d,u)=>shell(outer,t,d,u)
  const paddle=(t,d,u)=>shell(tab,t,d,u)
  s.kit.solid(a,x-sign*6.88,z,13.78,16.78,'USB-C '+number,{margin:1.62})
  // A single milled section turns the capsule shell back into a deep socket.
  f.sweep('satin',32,slot,[[0,-13.72],[0,-.57],[-.25,-.132],[-.61,0],[-1.17,0],[-1.43,-.186],[-1.61,-.69]],pearl,true)
  f.sweep('metal',32,slot,[[-1.54,-.68],[-1.49,-2.16],[-1.66,-2.47],[-1.71,-9.46]],'#5a5d68',true)
  f.patch('pane',32,1,(t,v)=>lerp3(slot(t,-1.68,-9.43),[x-sign*9.43,y,z],v*.99999),gasket,null,true)
  f.patch('satin',32,1,(t,v)=>lerp3(slot(t,0,-13.72),[x-sign*13.72,y,z],v*.99999),silver)
  f.sweep('stone',16,paddle,[[0,-9.61],[0,-1.87],[-.16,-1.65]],gasket,true)
  f.patch('stone',16,1,(t,v)=>lerp3(paddle(t,-.16,-1.65),[x-sign*1.65,y,z],v*.99999),gasket,null,true)
  for(let i=0;i<12;i++)for(const dir of [-1,1]){
    const n=i===0||i===11||i===3||i===8
    const b=z+.864*(i-5.5),u=x-sign*(n?5.61:5.98)
    a.main.box('copper','#f8bc6d',u,y+dir*.602,b,n?6.44:5.63,.093,n?.6:.47)
  }
  for(const u of [-11.63,-3.32]){
    f.patch('metal',32,1,(t,v)=>slot(t,.022,u-.103*v),gasket)
  }
  // The board-facing side reads as a power station with screened vents,
  // machined feet and an etched identifier.
  const serial=inscription(s,472,132,(c,w,h)=>{
    c.fillStyle='#192238';c.fillRect(0,0,w,h)
    c.fillStyle='#e7d6ff';c.font='500 36px "IBM Plex Mono",monospace'
    c.fillText('PORT   0'+number,232,44)
    c.fillStyle='#e5b784';c.font='500 24px "IBM Plex Mono",monospace'
    c.fillText('USB-C  /  POWER DELIVERY',232,96,424)
  })
  const rear=(u,v,y0,h,d=0,w=9.6)=>[x-sign*(13.736+d),y0+h*v,z+sign*(u-.5)*w]
  f.patch('grille',1,1,(u,v)=>rear(u,v,1.38,5.5),'#636f82',(u,v)=>[u*5,v*3])
  f.patch('type',1,1,(u,v)=>rear(u,v,3.48,1.48,.023,5.26),pearl,serial)
  for(const r of [-.38,-1.04])near.patch('metal',32,1,(u,v)=>slot(u,r-.083*v,-13.75),gasket)
  for(const b of [-1,1])a.detail.box('copper',gold,x-sign*13.76,y+1.05*b,z,.046,.069,5.51)
  for(const dir of [-1,1]){
    a.main.box('copper',gold,x-sign*6.84,.35,z+dir*6.45,10.46,.67,1.98)
    a.main.box('light',lamp,x-sign*13.84,3.94,z+dir*5.16,.126,4.82,.122)
    for(let j=0;j<6;j++){
      const pos=x-sign*(4.61+j*1.03)
      near.patch('metal',1,1,(u,v)=>[pos+(u-.5)*.41*dir*sign,y+(v-.5)*2.46,z+dir*8.982],gasket,null,sign===-1)
    }
  }
}

function accumulator(s,x,z,r,h,code) {
  const {f,a,near}=s
  const n=r>4?32:20
  s.kit.solid(a,x,z,2*r,2*r,code,{circle:true,margin:2.14})
  const shell=ellipse(x,z,r,r)
  const skirt=h*.26,head=h-1.87
  f.sweep('satin',n,shell,[[-.17,.025],[-.08,.196],[0,.39],[-.4,.53],[-.79,skirt-.12],[-.23,skirt+.15],[.04,skirt+.49]],pearl)
  orbitLight(f,shell,n,-.267,.467,.096,lamp)
  // The ground level is a dark perforated skirt behind radial copper fins.
  f.patch('grille',n,1,(u,v)=>shell(u,-.24,.56+v*(skirt-.37)),silver,(u,v)=>[u*n*.68,v*2])
  for(let j=0;j<n;j+=2){
    const a0=TAU*j/n
    const [u,,v]=shell(j/n,-.066,0)
    a.main.box('copper',gold,u,skirt*.5+.38,v,.263,skirt-.243,.469,a0)
    if(j%4===0)a.detail.box('light',lamp,u+.21*sin(a0),skirt*.5+.39,v+.21*cos(a0),.088,skirt-.39,.097,a0)
  }
  // A one-piece electroformed shell is drawn in at the waist. A stripe of
  // ceramic interrupts the glass at the cathode, mirrored by a roof mark.
  const body=(u,v,d=0)=>{
    const taper=-.29*sin(PI*v)-.53*v+.02
    return shell(u,d+taper,mix(skirt+.38,head+.068,v))
  }
  f.patch('studios',n,4,(u,v)=>body(u,v),pearl,(u,v)=>[u,v*(r>4?.375:.25)])
  for(const [start,w] of [[.047,.098],[.244,.162],[.583,.14],[.83,.076]]){
    f.patch('satin',6,4,(u,v)=>body(start+u*w,v,.121),pearl)
    for(const dir of [0,1])f.patch('metal',1,4,(u,v)=>body(start+dir*w,v,u*.22-.085),platinum,null,dir===1)
    if(w>.132){
      near.patch('metal',1,4,(u,v)=>body(start+.013+u*.014,v,.158),platinum)
      for(let i=0;i<3;i++){
        near.patch('metal',1,1,(u,v)=>body(start+w*.46+u*w*.22,.295+i*.192+.035*v,.196),gasket)
      }
    }
  }
  f.sweep('satin',n,shell,[[-.57,head-.24],[-.247,head-.026],[-.198,h-.86],[-.481,h-.29],[-.92,h-.041],[-1.18,h]],silver)
  orbitLight(f,shell,n,-.211,h-1.23,.11,violet)
  disk(f,'pane',n,t=>shell(t,-1.16,h-.022),[x,h-.022,z],'#323553')
  f.patch('metal',n,1,(t,v)=>shell(t,-1.33-.13*v,h+.016),gold)
  a.main.box('chrome',silver,x,h+.068,z,r*.89,.096,.204)
  if(x>0)a.main.box('chrome',silver,x,h+.082,z,.205,.09,r*.86)
}
function heatSpreader(s,x,z,w,d,h) {
  const {f,a}=s,n=16
  const rim=section(roundedPlan(x,z,w,d,1.88),n)
  s.kit.solid(a,x,z,w,d,'VR '+roundId(x,z),{margin:1.8})
  f.sweep('metal',n,rim,[[-.31,.03],[0,.32],[0,.54],[-.32,.74]],gold)
  f.patch('grille',n,1,(u,v)=>rim(u,-.32,mix(.49,h-.85,v)),platinum,
    (u,v,i,j,p)=>[(p[0]+p[2])*.65,v*h*.51])
  f.sweep('satin',n,rim,[[-.39,h-.96],[0,h-.73],[0,h-.34],[-.33,h-.065],[-1.17,h]],silver)
  orbitLight(f,rim,n,.018,h-.66,.094,violet)
  disk(f,'pane',n,t=>rim(t,-1.13,h-.042),[x,h-.042,z],ink)
  const count=Math.floor((d-2.8)/1.61)
  for(let i=0;i<count;i++){
    const z0=z+(i-(count-1)/2)*1.61
    const rise=h+.35+1.24*sin(PI*(i+.5)/count)
    a.main.box('chrome',platinum,x,rise-.164,z0,w-.84,.34,.38)
    for(const sign of [-1,1]){
      const u=x+sign*(w/2-.59)
      a.main.box('chrome',silver,u,(rise+.29)/2,z0,.38,rise-.29,.399)
      a.detail.box('copper',gold,x+sign*w/2,1.49,z0,.417,2.37,.385)
      if(i%3===0)a.detail.box('light',lamp,u+sign*.22,rise-.59,z0,.085,.74,.23)
    }
  }
}
function roundId(x,z){
  return (x<0?'W':'E')+Math.round(z+60)
}

function passive(s,x,z,w,d,h,variant) {
  const {f,a,near}=s,n=d<4?12:16,mid=(h+.18)*.5
  const r=Math.min(.87,.223*Math.min(d,h))
  const color=['#33394a','#504d61','#61453d','#888290'][variant%4]
  const tint=variant%2?lamp:violet
  s.kit.solid(a,x,z,w+.61,d,undefined,{margin:.93})
  // Extrude the ceramic along X. The rolled nickel ends wrap the same
  // section, rising over the ceramic and folding into a recessed face.
  const profile=section(roundedPlan(0,0,d-.24,h-.42,r),n)
  const shell=(t,out,u,side=1)=>{
    const [dz,,dy]=profile(t,out,0)
    return [x+side*u,mid+dy,z+side*dz]
  }
  f.patch('stone',n,1,(t,v)=>shell(t,0,(v-.5)*(w-1.09)),color)
  const curl=[[-.012,-.63],[.12,-.51],[.12,-.053],[.066,.091],[-.056,.173]]
  for(const sign of [-1,1]){
    const fold=(t,out,u)=>shell(t,out,w/2+u,sign)
    f.patch('satin',n,4,(t,v,i,j)=>fold(t,...curl[j]),silver)
    f.sweep('satin',n,fold,[curl[4],[-.163,.173,pearl],[-.209,.119,gasket]],silver)
    disk(f,'satin',n,t=>fold(t,-.209,.119),[x+sign*(w/2+.119),mid,z],platinum)
    near.patch('metal',n,1,(t,v)=>fold(t,.127,-.407+.068*v),variant%3?gold:gasket)
    // A narrow milled keyline and a short illuminated status mark on the
    // face. The bypass packages are non-polar, so there is no +/- marking.
    const face=(u,v,lift)=>[x+sign*(w/2+.119+lift),mid+v,z-sign*u]
    const width=d-.93
    const rise=h*.305-.264
    for(const dy of [-rise,rise]){
      near.patch('metal',1,1,(u,v)=>face((u-.5)*width,dy+v*.059,.012),gasket)
      near.patch('metal',1,1,(u,v)=>face((u-.5)*width,dy-v*.019,.014),pearl,null,true)
    }
    near.patch('led',1,1,(u,v)=>face((u-.5)*width*.19,-rise+v*.043,.024),tint)
    if(d>5)for(const k of [-1,1])for(let i=0;i<3;i++){
      const tick=k*(width*.5-.16-i*.087)
      near.patch('satin',1,1,(u,v)=>face(tick+u*.037,(v-.5)*(.34-i*.08),.012),i?ink:gold)
    }
    const u=x+sign*(w/2-.22)
    const pad=section(roundedPlan(u,z,1.02,d-.49,.195),8)
    f.sweep('metal',8,pad,[[-.064,.017],[0,.095],[-.062,.31]],variant%3?gold:platinum)
    disk(f,'metal',8,t=>pad(t,-.062,.31),[u,.31,z],silver)
    for(const k of [-1,1]){
      const dz=z+k*(d/2-.11)
      const line=(u,v,span,offset)=>[x+sign*(w/2-.77+u*span),mid+(v-.5)*(h-.42-r*2),dz+k*offset]
      near.patch('metal',1,1,(u,v)=>line(u,v,.071,0),gold,null,sign!==k)
      near.patch('metal',1,1,(u,v)=>line(u,v,-.043,.008),gasket,null,sign===k)
    }
    // Alternating electrodes on the long face pick up the geometry of a
    // multilayer capacitor. Each inlay meets only its own terminal.
    const flat=h-.42-2*r,span=w-1.60
    for(let i=-2;i<=2;i++){
      const height=mid+i*Math.min(flat*.157,.139)
      const dir=i%2?1:-1
      near.patch('satin',1,1,(u,v)=>[
        x+sign*((u-.5)*.807+dir*.097)*span,height+(v-.5)*.032,z+sign*(d/2-.112)
      ],dir===1?gold:platinum)
    }
  }
  if(variant%3!==1)a.detail.box('light',tint,x,h-.097,z,.11,.043,d*.48)
}

// Reuse the inspection codes and the gallery's lettering atlas. Each
// contact is identifiable on foot as well as in the overhead viewer.
function passiveMarks(s){
  for(const {kind,priority,id,x,z,w,d,height} of components(s.a)){
    if(kind!=='capacitor'||priority!==3)continue
    const plate=inscription(s,224,68,(c,w,h)=>{
      c.fillStyle='#253246';c.fillRect(0,0,w,h)
      c.fillStyle='#b6c5da';c.font='500 37px "IBM Plex Mono",monospace'
      c.fillText(id,148,34)
      c.fillStyle='#dca574'
      for(const u of [32,45])c.fillRect(u,15,4,38)
      for(const u of [11,49])c.fillRect(u,32,21,4)
      c.fillStyle='#7b899e';c.fillRect(81,11,2,46)
    })
    const span=Math.min(1.59,d-.94)
    for(const sign of [-1,1]){
      s.near.patch('type',1,1,(u,v)=>[
        x+sign*(w/2-.305+.137),(height+.18)*.5+(v-.5)*span*.304,z-sign*(u-.5)*span
      ],pearl,plate)
    }
  }
}

function parklet(s,x,z,r,h) {
  const {a,f}=s
  s.kit.solid(a,x,z,2*r,2*r,undefined,{circle:true,margin:1.14})
  const edge=ellipse(x,z,r,r)
  f.sweep('satin',16,edge,[[-.25,.02],[-.21,.28],[-.065,.34],[0,.52],[-.34,.57]],silver)
  disk(f,'stone',16,t=>edge(t,-.33,.55),[x,.55,z],'#313b34')
  orbitLight(f,edge,16,-.196,.23,.078,lamp)
  s.tree(x,.58,z,h)
}

export function hardware(s){
  for(const sign of [-1,1]){
    const w=sign<0
    receptacle(s,sign,-59.6,w?3:1)
    receptacle(s,sign,-33.12,w?4:2)
    heatSpreader(s,sign*91.72,-49.19,8.82,29.34,w?9.91:12.18)
    heatSpreader(s,sign*116.13,22.17,9.35,18.64,w?10.4:6.42)
    heatSpreader(s,sign*116.13,62.45,9.35,18.64,w?5.7:8.43)
    accumulator(s,sign*21.16,25.13,5.84,w?14.91:17.79,w?'C31':'C32')
    accumulator(s,sign*32.57,22.47,3.94,w?10.66:8.71,w?'C33':'C34')
    accumulator(s,sign*31.49,32.71,3.07,6.51,w?'C35':'C36')
    for(let j=0;j<7;j++){
      passive(s,sign*(36.73+7.82*j),89.29,5.67,7,2.67+(j%3)*.43,j)
      if(j<5)passive(s,sign*(30.71+7.53*j),-88.75,4.86,6.28,3.7+(j%2)*1.44,j+1)
    }
    for(let j=0;j<3;j++){
      passive(s,sign*90.87,20.29+j*6.16,6.12,4.25,2.22+.6*j,j+4)
      passive(s,sign*(39.72+j*5.79),-29.3,3.57,5.74,2.03+.89*j,j+3)
      passive(s,sign*(42.61+j*5.34),-76.71,3.65,5.19,2.21+.71*j,j)
      passive(s,sign*90.9,-28.16-j*2.93,5.79,1.83,2.16,j+2)
    }
    parklet(s,sign*10.76,19.3,2.46,5.67)
    parklet(s,sign*15.59,34.23,2.75,6.31)
    parklet(s,sign*22.96,34.79,2.12,4.18)
    parklet(s,sign*22.27,-24.79,2.26,4.98)
  }
  passiveMarks(s)
}
