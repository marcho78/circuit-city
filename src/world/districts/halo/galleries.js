import {canvas,texture,raw} from '../../../render/parts.js'
import {V,PI,TAU,Fabric,oval,row,sin,cos,
  carbon,ink,iron,black,brass,copper,gold,nickel,pearl,wine,garnet,amber,warm,fire} from './atelier.js'

const west={x:-26.04,z:-3.07,w:16.09,d:18.76,id:'NPU 05',title:'AMD XDNA 2',line:'NEURAL ENGINE    /    WEST GALLERY'}
const east={x:26.14,z:-3.42,w:16.23,d:18.99,id:'GPU 05',title:'RADEON 8060S',line:'40 GRAPHICS CORES    /    EAST GALLERY'}

function dashboards(k){
  const map=texture(canvas(512,512,c=>{
    for(let i=0;i<4;i++){
      c.save();c.translate((i%2)*256,Math.floor(i/2)*256)
      c.fillStyle='#09101b';c.fillRect(0,0,256,256)
      const accent=i>1?'#ff8f4f':'#77cecf'
      c.fillStyle=accent;c.fillRect(13,14,54,8)
      c.fillStyle='#7f918f';c.fillRect(72,15,138,5)
      for(let j=0;j<12;j++){
        c.fillStyle='#172c36';c.fillRect(16,35+j*13,226,2)
        const d=43+17*cos(j*3.41+i)
        c.fillStyle=j%4?accent:'#fdcc96'
        c.fillRect(19+j*18,146-d,11,d)
      }
      for(let j=0;j<6;j++){
        c.fillStyle='#85a5ae';c.fillRect(19,168+j*12,55+j*3,5)
        c.fillStyle=j%3?'#698288':accent;c.fillRect(107,168+j*12,53+54*sin(j*2.55+i)**2,5)
      }
      c.restore()
    }
  }),true,5)
  const screens=new Fabric(raw('Halo • analysis screens','#fff',1.49,{map,vertexColors:true}),false)
  k.screen=(p,t,i)=>{
    const offset=(x,h)=>V(p.x+x*cos(t)+.074*sin(t),h,p.z-x*sin(t)+.074*cos(t))
    const line=h=>[offset(-.451,h),offset(.451,h)]
    screens.loft([line(1.666),line(2.145)],pearl,{ox:(i%2)*.5,oy:i<2?.5:0,u:.5,v:.5})
  }
  return ()=>screens.flush(k.near,'Halo • display equipment')
}

// The foot of each gallery is a pin grid. Shop windows are set well forward
// of the back wall, with real display furniture, pin lights and a lit reveal.
function gallery(k,{x,z,w,d,id,title,line}){
  const {a,solid,main:m,l,enamel,metal,glass,mirror,pulse,ribbon,rooms,plaque,tree}=k
  solid(a,x,z,w,d,id)
  const ring=(y,offset=0)=>oval(x,y,z,w+offset,d+offset,40,.43)
  enamel.plinth(ring(.034,-.07),.411,ink)
  metal.plinth(ring(.429,-.36),.125,brass)
  enamel.plinth(ring(.543,-.672),.067,carbon)
  const inner=ring(.568,-6.28),outer=ring(.634,-1.85)
  rooms([inner,ring(4.37,-6.28)],24,1,pearl,{oy:x<0?.375:.75})
  glass.strip(outer,ring(4.39,-1.85),'#b9dded')
  enamel.plinth(ring(4.276,-.814),.37,black)
  metal.strip(ring(4.603,-.699),ring(4.761,.107),copper)
  metal.strip(ring(4.76,.107),ring(4.932,.107),nickel)
  pulse.strip(ring(4.914,.121),ring(4.991,.121),x<0?amber:fire)
  mirror.plinth(ring(4.974,.099),.22,carbon)
  for(let j=0;j<40;j++){
    const t=TAU*j/40
    const p=outer[j]
    m.box('chrome',j%2?iron:brass,p.x,2.46,p.z,.088,3.76,.111,t)
    if(j%5===0&&j!==0&&j!==(x<0?10:30)){
      const q=ring(.605,-.412)[j]
      const top=ring(4.626,-.412)[j]
      metal.rail([q,q.clone().lerp(top,.71).add(V(sin(t)*.37,0,cos(t)*.37)),top],.24,.326,copper,V(sin(t),0,cos(t)))
    }
    if(j%3===1){
      const u=ring(1.056,-3.27)[j]
      l.box('structure','#945939',u.x,1.01,u.z,1.656,.849,.616,t)
      l.box('chrome',nickel,u.x,1.504,u.z,1.81,.14,.702,t)
      l.box('chip',ink,u.x,1.887,u.z,.984,.59,.125,t)
      k.screen(u,t,(x<0?0:2)+(j%2))
      l.box('light',warm,u.x,4.182,u.z,1.263,.092,.169,t)
    }
    if(j%10===6)tree(p.x-sin(t),.62,p.z-cos(t),2.74)
  }
  for(const s of [-1,1]){
    for(let j=-4;j<=4;j++){
      const u=j*1.39
      const pin=(offset,y)=>V(x+s*(w*.5+offset),y,z+u)
      metal.rail([pin(.27,.071),pin(-.02,.19),pin(-.19,.574),pin(-.56,.596)],.452,.15,gold,V(1,0,0))
      const foot=pin(.25,.091)
      l.box('copper',copper,foot.x,.115,foot.z,.703,.165,.55)
    }
    for(let j=-4;j<=4;j++){
      const u=j*1.21
      m.box('copper',copper,x+u,.29,z+s*d*.492,.624,.469,.614)
    }
  }
  // One sign faces the forecourt and the other faces the ring.
  for(const theta of [0,-Math.sign(x)*PI/2]){
    const radius=(theta===0?d:w)*.5-.41
    const at=(u,y,p)=>V(x+u*cos(theta)+p*sin(theta),y,z-u*sin(theta)+p*cos(theta))
    const edge=(y,r)=>[at(-3.32,y,r),at(3.32,y,r)]
    m.box('chip',carbon,...at(0,3.724,radius).toArray(),6.81,1.07,.44,theta)
    plaque([edge(3.232,radius+.233),edge(4.228,radius+.233)],title,line)
    ribbon.rail(edge(3.169,radius+.161),.069,.043,amber)
    for(const sign of [-1,1]){
      const leg=(y,r)=>at(3.54*sign,y,radius+r)
      metal.rail([leg(.19,.38),leg(2.93,.32),leg(4.68,.092)],.182,.19,brass,V(cos(theta),0,-sin(theta)))
    }
    for(const u of [-1.22,0,1.22]){
      const p=at(u,1.94,radius-.471)
      m.box('chrome',nickel,p.x,p.y,p.z,.106,2.79,.087,theta)
      if(u)l.box('copper',brass,...at(u*.23,1.769,radius-.369).toArray(),.043,.712,.071,theta)
    }
  }
}

function graphics(k){
  const {x,z}=east
  const {rooms,enamel,metal,mirror,pulse,ribbon}=k
  // Forty distinct radial louvres track the movement of the curtain wall.
  // Their upper ends project past a double-curved roof, like folded gills.
  const point=(t,u,dr=0,dh=0)=>{
    const a=t*TAU,yaw=.538*u-.271
    const phase=sin(PI*u)
    const X=(6.289-.879*phase+.317*u+dr)*sin(a)
    const Z=(7.772-.862*phase-.26*u+dr)*cos(a)
    const h=5.169+u*14.57+u*u*(-4.58*cos(a)+1.484*sin(2*a+.91)+1.42*sin(a))
    return V(x+.83*phase-.403*u+X*cos(yaw)+Z*sin(yaw),h+dh,z+1.026*sin(u*TAU)-.554*u+Z*cos(yaw)-X*sin(yaw))
  }
  const ring=(u,dr,dh)=>row(40,t=>point(t,u,dr,dh))
  rooms(row(7,u=>ring(u)),42,5,'#b3dce8',{oy:.25})
  for(let i=1;i<=6;i++){
    const u=i/7
    const w=i%3? .126:.335
    metal.strip(ring(u,.054,-.132),ring(u,w,-.166),iron)
    metal.strip(ring(u,w,-.166),ring(u,w,.044),i%3?nickel:brass)
    if(i%3===0)ribbon.strip(ring(u,w+.027,-.154),ring(u,w+.027,-.088),amber)
  }
  for(let i=0;i<40;i++){
    const t=i/40
    const r=t*TAU
    const hw=i%5===0?.00439:.00267
    const rise=.86+1.13*(.5-.5*cos(r*3.03-.9))+(i%5===0?.44:0)
    const curve=(side,fraction)=>row(16,u=>{
      const d=u*(1+.055*rise)
      const s=Math.min(1,d)
      const base=.267+(.56+.289*sin(PI*u))*fraction+.172*cos(r*5)*fraction
      const lift=Math.max(0,d-1)*16.66
      return point(t+side*hw,s,base-.485*lift,lift)
    })
    const left=curve(-1,0),right=curve(1,0),far=curve(-1,1),near=curve(1,1)
    metal.strip(left,far,i%2?copper:gold)
    metal.strip(right,near,i%2?brass:nickel)
    enamel.strip(far,near,i%5?garnet:carbon)
    metal.strip(left,right,iron)
    metal.strip([far.at(-1),near.at(-1)],[left.at(-1),right.at(-1)],brass)
    if(i%5===0)pulse.strip(curve(-.42,1.04),curve(.42,1.04),i%10?warm:fire)
  }
  metal.strip(ring(1,.136,-.18),ring(1,.219,.23),brass)
  mirror.strip(ring(1,.219,.23),ring(1,-.82,.224),iron)
  ribbon.strip(ring(1,-.837,.19),ring(1,-.884,.192),amber)
  enamel.strip(ring(1,-.82,.224),ring(1,-1.21,-.13),black)
  // A ruled upper grille follows the height of both ends of every chord.
  const top=ring(1,-1.21,-.13)
  const chord=i=>[top[i],top[40-i]]
  for(let i=1;i<19;i++)mirror.strip(chord(i),chord(i+1),i%2?iron:carbon)
  for(const j of [0,20]){
    const [p,q]=chord(j===0?1:19)
    mirror.cap([p,q,top[j],p],iron)
  }
  for(let i=1;i<20;i++){
    const [p,q]=chord(i)
    const beam=[p,q].map(v=>v.clone().add(V(0,.143,0)))
    metal.rail(beam,.268,.334,i%3?nickel:copper)
    if(i%4===0)pulse.rail(beam.map(v=>v.clone().add(V(0,.19,0))),.071,.063,amber)
  }
}

function neural(k){
  const {x,z}=west
  const {enamel,metal,mirror,glass,rooms,pulse,tree,cluster}=k
  // A succession of stacked optical layers. All three terraces are rotated
  // around one vertical shaft, with their public edges opening to the south.
  const band=(u,dr=0,dh=0)=>{
    const turn=.39*sin(PI*1.41*u)-.162
    const r=oval(x-.573*sin(PI*u),5.19+u*14.88+dh,z+.929*sin(u*PI*1.63),
      12.463-1.54*u+2*dr,14.89-1.32*u+2*dr,36,.71,turn)
    for(const p of r)p.y+=u*(.221*(p.x-x)-.228*(p.z-z))
    return r
  }
  rooms(row(9,u=>band(u)),37,5,'#f0b8a1',{oy:.125})
  for(let i=0;i<=3;i++){
    const u=i/3
    const shade=i===3?.86:1.41
    const terrace=(d,h)=>band(u,shade+d,h)
    const lower=terrace(-.175,-.368),ledge=terrace(.185,.134)
    metal.strip(band(u,.11,-.46),lower,carbon)
    enamel.strip(lower,ledge,wine)
    metal.strip(ledge,terrace(.107,.374),i%2?nickel:brass)
    pulse.strip(terrace(.137,-.009),terrace(.153,.062),i%2?amber:fire)
    enamel.strip(terrace(.107,.374),band(u,.037,.38),iron)
    if(i===3)break
    const lamps=terrace(.066,1.316)
    glass.strip(terrace(.109,.37),lamps,'#b9dfef')
    metal.strip(lamps,terrace(.066,1.407),gold)
    const p=band(u,shade*.584,.36)
    for(let j=0;j<36;j++){
      const q=p[j]
      if((j+i*3)%12===2)tree(q.x,q.y,q.z,1.98+.436*cos(j),true)
      else if((j+i)%5<3)cluster(q.x,q.y+.252,q.z,1.44,.76,1.342,j%2?'#ba7d54':'#a4bc62')
    }
  }
  // The paired external bands wrap continuously around the cores.
  const spiral=(u,a,d,dr)=>{
    const t=a+u*PI*1.181
    const edge=band(u,dr)
    const slot=((t/TAU+2)%1)*36
    const j=Math.floor(slot)
    const p=edge[j].clone().lerp(edge[j+1],slot-j)
    p.y+=d
    return p
  }
  for(let i=0;i<5;i++){
    const a=i*TAU/5
    const helix=(d,dr)=>row(32,u=>spiral(u,a,d,dr))
    const r0=helix(-.378,1.572),r1=helix(.367,1.572)
    enamel.strip(r0,r1,i%2?garnet:wine)
    for(const d of [-.389,.368]){
      const outer=helix(d,1.73)
      metal.strip(helix(d,1.293),outer,i%2?brass:nickel)
      metal.rail(outer,.106,.158,i%2?gold:copper)
    }
  }
  const roof=band(1,.17,.393)
  mirror.cap(roof,black)
  metal.strip(band(1,.46,.4),band(1,.27,.556),brass)
  enamel.strip(band(1,.27,.556),band(1,.057,.262),iron)
  for(let j=0;j<7;j++){
    const p=roof[3+j*2],q=roof[33-j*2]
    metal.rail([p,q],.31,.367,j%2?copper:iron)
  }
}

export function galleries(k){
  const finish=dashboards(k)
  gallery(k,east)
  graphics(k)
  gallery(k,west)
  neural(k)
  finish()
}
