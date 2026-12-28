import { V, TAU, PI, fillet } from '../../../render/parts.js'
import { printHardware, print, stamp } from './enamel.js'
import { alloy, pearl, champagne, copper, navy, lead, shadow, sky, ice, warm, row, oval, rounded, sin, cos } from './fabric.js'

// Parallel-transport frames through the bends let the twin heatpipes share
// the same indexed material as the socket hardware.
function tube(k,points,r,color) {
  const path=fillet(points,5.13)
  const centres=[]
  for(const curve of path.curves){
    if(!centres.length)centres.push(curve.getPoint(0))
    const n=curve.isLineCurve3?1:5
    for(let i=1;i<=n;i++)centres.push(curve.getPoint(i/n))
  }
  let up=V(1,0,0)
  const rows=centres.map((centre,i)=>{
    const next=centres[i+1]||centre,prev=centres[i-1]||centre
    const tangent=next.clone().sub(centre).normalize().add(centre.clone().sub(prev).normalize()).normalize()
    const side=tangent.clone().cross(up).normalize()
    up=side.clone().cross(tangent)
    return row(8,t=>centre.clone().addScaledVector(up,r*cos(t*TAU)).addScaledVector(side,r*sin(t*TAU)))
  })
  k.metal.loft(rows,color)
}

// Spun electrolytic cans. The sleeve seam doubles as the polarity key on
// one side and the service indicator on the other. Keep the rolled rim at
// exactly the original crest so the diagram and roof picker stay aligned.
export function capacitor(k,x,z,r,h,variant=0) {
  const {a,kit,skin,metal,neon,main:m,detail,nearLight}=k
  const id='C'+Math.round(h*19)
  kit.solid(a,x,z,2*r,2*r,id,{circle:true,margin:1.93})
  const phase=Math.sign(x)*(Math.abs(x)<80?-.27:PI-.86*cos(variant*1.92))+.165
  const start=phase-PI/2,series=Number(h-2.21>2.38*r)
  const light=variant%2?sky:warm
  const point=(theta,y,radius)=>V(x+sin(theta)*radius,y,z+cos(theta)*radius)
  const ring=(y,radius=r)=>row(24,t=>point(start+t*TAU,y,radius))
  const arc=(angle,wide,y,radius=r,n=2)=>row(n,t=>point(angle+(t-.5)*wide,y,radius))

  // Stepped solder foot, insulating gasket, rolled lip and numbered band.
  skin.strip(ring(.035,r-.32),ring(.36,r-.14),shadow)
  metal.strip(ring(.36,r-.14),ring(.56,r+.02),champagne)
  metal.strip(ring(.56,r+.02),ring(.68,r+.02),alloy)
  skin.strip(ring(.68,r+.02),ring(1.23,r+.02),navy)
  metal.strip(ring(1.23,r+.02),ring(1.34,r-.012),champagne)
  for(const d of [0,PI]){
    const angle=phase+d
    const tint=[pearl,'#ebf4ff','#b1dbe6','#fff9e6'][variant%4]
    print([arc(angle,PI,1.34,r-.012,12),arc(angle,PI,h-.87,r,12)],k,series,tint)
    // Close inspection reveals the same west/east ID as board view.
    const address=id+(x<0?'W':'E'),width=1.51/r
    const frame=(y,scale)=>arc(angle,width*scale,y,r+.064,4)
    detail.strip(frame(.71,1.2),frame(1.19,1.2),alloy)
    detail.strip(arc(angle,width*1.13,.737,r+.075,4),arc(angle,width*1.13,1.163,r+.075,4),shadow)
    stamp(k,address,(u,v)=>point(angle+width*(u-.5),.746+.406*v,r+.089))
    for(const s of [-1,1]) {
      for(let i=0;i<8;i++) {
        const t=angle+s*(.49+i*.122)
        const part=(height,offset)=>arc(t,.046,height,r+offset,1)
        detail.strip(part(.782,.028),part(1.13,.028),lead)
        if(i===0 || (i===1&&variant%3))nearLight.strip(part(.851,.041),part(1.068,.041),light)
      }
    }
    const rail=angle-PI/2
    const side=(y,w,dr)=>arc(rail,w,y,r+dr)
    const top=h-.88
    metal.strip(side(1.34,.381,.041),side(top,.381,.041),d?lead:alloy)
    detail.strip(side(1.34,.297,.051),side(top,.297,.051),d?navy:pearl)
    if(d===0){
      const n=Math.ceil((top-1.52)/1.26)
      for(let j=0;j<n;j++){
        const y=1.48+(j+.5)*(top-1.6)/n
        detail.strip(side(y-.069,.184,.062),side(y+.069,.184,.062),navy)
      }
    }else{
      for(let j=0;j<8;j++){
        const y=1.73+.186*j
        const lamps=j<3+variant%5
        const strip=lamps?nearLight:detail
        strip.strip(side(y,.147,.066),side(y+.083,.147,.066),lamps?light:lead)
      }
    }
  }
  // Crimped shoulder and recessed burst disc with two stamped scores.
  metal.strip(ring(h-.87),ring(h-.717,r+.076),lead)
  metal.strip(ring(h-.717,r+.076),ring(h-.588,r+.076),alloy)
  neon.strip(ring(h-.588,r+.076),ring(h-.505,r+.076),light)
  metal.strip(ring(h-.505,r+.076),ring(h-.069,r*.86),alloy)
  metal.strip(ring(h-.069,r*.86),ring(h+.059,r*.806),champagne)
  metal.strip(ring(h+.059,r*.806),ring(h-.123,r*.754),lead)
  metal.cap(ring(h-.123,r*.754),pearl)
  for(const rot of [.17,.17+PI/2])m.box('chip',lead,x,h-.114,z,r*1.44,.057,.14,rot)
}

// Chamfered service cassette. A louver projects in front of each punched
// strip, so even a grazing view picks up the metal return and its shadow.
function cassette(k,point,w,h,id) {
  const {metal,skin,detail,nearLight}=k
  const p=(u,v,d)=>point(w*(u-.5),h*(v-.5),d)
  const frame=(inset,d)=>{
    const end=1-inset
    return [[inset,inset],[end,inset],[end,end],[inset,end],[inset,inset]].map(([u,v])=>p(u,v,d))
  }
  const back=frame(-.048,-.32),lip=frame(-.048,.102),inner=frame(-.017,.18)
  skin.strip(back,lip,navy)
  metal.strip(lip,inner,alloy)
  skin.strip(inner,frame(0,.154),shadow)
  print([[p(0,0,.154),p(1,0,.154)],[p(0,1,.154),p(1,1,.154)]],k,2,pearl)
  const lettering=id.replaceAll(' ','').length*.083*h/w
  stamp(k,id,(u,v)=>p(.5+(u-.5)*lettering,.812+.101*v,.166),ice)
  for(let j=0;j<8;j++){
    const v=.742-j*.07
    detail.strip([p(.103,v-.01,.199),p(.897,v-.01,.199)],
      [p(.103,v,.157),p(.897,v,.157)],alloy)
  }
  for(let j=0;j<3;j++){
    const u=.668+j*.028
    nearLight.strip([p(u,.087,.162),p(u+.015,.087,.162)],
      [p(u,.123,.162),p(u+.015,.123,.162)],j?warm:ice)
  }
}

// Recesses, two-stage tongues, real gaps around the pins, and small status
// lamps distinguish the I/O family at the perimeter from the occupied shops.
function connector(k,s,z,d,h,index) {
  const {a,kit,metal,skin,fixings,main:m,detail,plaque,nearLight}=k
  const x=s*133.07
  const id='J'+String(index+1).padStart(2,'0')
  kit.solid(a,x,z,17.19,d,id)
  const shell=(u,shrink=0)=>row(16,t=>{
    const y=(h*.5-shrink)*rounded(cos(t*TAU),.43)
    const dz=(d*.5-shrink)*rounded(sin(t*TAU),.48)
    return V(x+u,.174+h*.5+y,z+dz)
  })
  metal.loft([shell(-8.54,.46),shell(-7.77),shell(7.77),shell(8.54,.46)],index%2?lead:alloy)
  const low=oval(x,.024,z,16.17,d-.32,12,.36)
  skin.plinth(low,.65,shadow,false)
  for(const side of [-1,1]){
    const face=shell(8.54*side,.46),rim=shell(8.47*side,1.59)
    const depth=shell(5.82*side,1.69)
    const rolled=shell(8.59*side,.59),edge=shell(8.59*side,1.41)
    metal.strip(face,rolled,lead,side<0)
    metal.strip(rolled,edge,pearl,side<0)
    metal.strip(edge,rim,index%2?champagne:lead,side<0)
    skin.strip(rim,depth,shadow,side<0)
    fixings.cap(depth,'#081722',side<0)
    for(let j=0;j<(index%2?1:2);j++){
      const y=h*(index%2?.53:.37+.29*j)
      m.box('chip',index%2?'#0a4f84':navy,x+side*6.91,y,z,2.36,.71,d-4.97)
      const tongue=(u,y,w)=>[-1,1].map(v=>V(x+u*side,y,z-v*w*side))
      detail.strip(tongue(8.098,y-.343,d*.5-2.51),tongue(8.098,y-.256,d*.5-2.51),lead)
      for(let i=0;i<8;i++){
        const offset=z+(i-3.5)*(d-5.41)/8
        const bar=(u,h)=>[V(x+u*side,h,offset+.26),V(x+u*side,h,offset-.26)]
        detail.strip(bar(8.107,y-.21),bar(8.107,y+.36),champagne,side<0)
        detail.strip(bar(8.107,y+.36),bar(7.98,y+.424),pearl,side<0)
        detail.strip(bar(7.98,y+.424),bar(6.29,y+.424),champagne,side<0)
      }
    }
    for(const sign of [-1,1]){
      const u=x+side*8.604,v=z+sign*(d*.5-1.02)
      const p=(y,t)=>[V(u,y,v+side*t),V(u,y,v-side*t)]
      detail.strip(p(h*.276,.187),p(h*.74,.187),lead)
      for(let j=0;j<5;j++){
        const level=h*(.32+j*.087)
        const cut=y=>[V(u+side*.01,y,v+side*.118),V(u+side*.01,y,v-side*.118)]
        detail.strip(cut(level),cut(level+.26),shadow)
      }
      // Fasteners sit in the lower return, flush with the folded shield.
      const centre=z+sign*d*.256
      const hex=(r,offset)=>row(6,t=>V(u+side*offset,1.153+r*cos(TAU*t),centre+side*r*sin(TAU*t)))
      detail.cap(hex(.198,0),lead)
      detail.cap(hex(.136,.012),shadow)
      const rib=(t,y)=>V(u,y,z+side*sign*t)
      for(const y of [1.067,1.219]){
        const line=(t)=>[rib(1.03,t),rib(d*.238-.22,t)]
        detail.strip(line(y),line(y+.052),lead,sign>0)
      }
    }
    m.box('light',index%2?warm:sky,x+side*8.613,h-1.02,z+d*.31,.08,.178,1.39)
    if(side===-s){
      const line=y=>[V(x+side*8.605,y,z+side*1.958),V(x+side*8.605,y,z-side*1.958)]
      plaque([line(h-1.287),line(h-.535)],index%2?'LAN   /   10G':'I / O    '+(index+1))
      const threshold=(t,y,offset)=>V(x+side*(8.59+offset),1.152+y,z-side*t)
      const bed=y=>[threshold(-.96,y,.018),threshold(.96,y,.018)]
      detail.strip(bed(-.215),bed(.215),navy)
      stamp(k,id,(u,v)=>threshold(.91*(u-.5),.398*(v-.5),.025))
      const slit=y=>[threshold(-.75,y,.026),threshold(-.56,y,.026)]
      nearLight.strip(slit(-.057),slit(.057),index%2?warm:sky)
    }
  }
  for(const dir of [-1,1]){
    const panel=(u,y,offset)=>V(x+dir*u,h*.5+y+.174,z+dir*(d*.5-.095+offset))
    cassette(k,panel,5.36,3.98,id)
    for(const s of [-1,1]) {
      m.box('chip',lead,x+dir*s*4.27,h*.5+.174,z+dir*(d*.5-.22),.97,3.9,.47)
      const lip=(y,t)=>[panel(s*4.27-.48,y,t),panel(s*4.27+.48,y,t)]
      for(let i=-2;i<=2;i++){
        const y=i*.681
        detail.strip(lip(y-.102,.132),lip(y+.102,.132),shadow)
      }
    }
    skin.strip(shell(dir*6.41-.089,-.048),shell(dir*6.41+.089,-.048),navy)
    if(index%2===0)metal.strip(shell(dir*5.89-.147,-.068),shell(dir*5.89+.147,-.068),champagne)
  }
  for(let j=0;j<5;j++)m.box('chip',shadow,x+(j-2)*1.5,h+.183,z,.64,.066,d*.62)
}

export function regulator(k,x,z,w,d,h,id) {
  const {a,kit,skin,metal,main:m,neon,rooms,detail,nearLight}=k
  kit.solid(a,x,z,w,d,id)
  const pad=(y,s=0)=>oval(x,y,z,w+s,d+s,12,.44)
  skin.plinth(pad(.02),.61,shadow)
  metal.strip(pad(.62,.09),pad(.88,-.36),champagne)
  const floors=Math.max(1,Math.round((h-1)/3.18))
  rooms([pad(.84,-.52),pad(h-1.01,-.52)],Math.round((w+d)*1.31),floors,'#9ebdca',{ox:x*.239})
  skin.strip(pad(h-1.02),pad(h-.19,.06),lead)
  neon.strip(pad(h-.919,.09),pad(h-.789,.09),sky)
  metal.strip(pad(h-.19,.06),pad(h,-.78),alloy)
  skin.cap(pad(h,-.78),navy)
  for(const side of [-1,1]){
    m.box('chrome',champagne,x+side*w*.423,(h-.03)*.5,z,w*.086,h-.11,d*.89)
    const reach=(d-.52)*.5
    // Match the linear facet of the glass wall between the first two
    // superellipse samples. Vertical fins and transoms sit on this plane.
    const slope=reach*(1-Math.pow(cos(PI/6),.44))/((w-.52)*.5*Math.pow(.5,.44))
    const front=(u,y,dr)=>V(x+side*u,y,z+side*(reach-slope*Math.abs(u)+dr))
    const rail=(y,dr)=>[-.351,0,.351].map(t=>front(t*w,y,dr))
    const tx=(x<0?-1:1)*w*.147
    const width=Math.min(4.18,w*.236),height=Math.min(2.68,width*.76,h-2.25)
    const panel=(u,v,t)=>front(u+tx,1.08+height/2+v,t)
    const support=y=>[front(tx-width*.586,y,.072),front(tx+width*.586,y,.072)]
    const lintel=Math.max(1.27+height,.88+(h-1.88)/floors)
    skin.strip(support(.88),support(lintel),navy)
    for(const d of [-1,1]){
      const u=tx+width*.576*d
      const bracket=y=>[front(u-.038,y,.128),front(u+.038,y,.128)]
      detail.strip(bracket(.88),bracket(lintel),champagne)
    }
    cassette(k,panel,width,height,id+(x<0?'W':'E'))
    for(let j=0;j<floors;j++){
      const y=.88+j*(h-1.88)/floors
      metal.strip(rail(y,.139),rail(y+.114,.139),alloy)
      detail.strip(rail(y+.114,.139),rail(y+.152,.01),navy)
    }
    const blades=Math.ceil(w*.26)
    for(let j=0;j<=blades;j++) {
      const u=(j/blades-.5)*w*.696
      const y=Math.abs(u-tx)<width*.57?1.19+height:.88
      const points=offset=>[front(u-.056,y,offset),front(u+.056,y,offset)]
      const top=points(.129).map(p=>V(p.x,h-1.018,p.z))
      const foot=points(.216)
      metal.strip(foot,top,j%2?alloy:lead)
      for(const i of [0,1]) {
        const v=u+.112*(i-.5)
        detail.strip([front(v,y,-.022),foot[i]],[front(v,h-1.018,-.022),top[i]],navy,i===1)
      }
    }
    // The copper contacts wrap the corner. A small inlaid indicator makes
    // the pair visible to a pedestrian following the north service lane.
    for(const s of [-1,1]){
      const u=x+side*w*.423,v=z+s*d*.445
      const mark=(y,dr,half)=>[V(u-s*half,y,v+s*dr),V(u+s*half,y,v+s*dr)]
      detail.strip(mark(.22,.012,w*.029),mark(h-.41,.012,w*.029),lead)
      detail.strip(mark(.38,.027,w*.017),mark(h-.56,.027,w*.017),navy)
      nearLight.strip(mark(1.21,.039,.062),mark(2.24,.039,.062),warm)
    }
  }
  for(let j=-2;j<=2;j++){
    m.box('chrome',j%2?lead:alloy,x+w*j*.124,h+.18,z,w*.062,.43,d*.73)
  }
}

function cooling(k,s){
  const {a,kit,main:m,metal,neon,rooms}=k
  const x=121.86*s,z=-81.62
  kit.solid(a,x,z,16.7,16.7,'HX '+(s<0?'A':'B'),{circle:true})
  const ring=(r,h)=>oval(x,h,z,r*2,r*2,24,1)
  metal.plinth(ring(8.33,.01),1.08,lead)
  rooms([ring(7.82,1.035),ring(7.82,7.91)],29,2,pearl)
  metal.plinth(ring(8.38,7.83),.66,alloy)
  neon.strip(ring(8.43,7.95),ring(8.43,8.17),warm)
  metal.plinth(ring(6.69,8.48),.34,navy)
  for(let j=0;j<10;j++){
    const theta=j*TAU/10
    m.box('copper',champagne,x+sin(theta)*7.96,4.45,z+cos(theta)*7.96,.36,7.03,.33,theta)
  }
  for(const d of [-1,1]){
    const q=d*1.46
    tube(k,[
      [s*(26.93+q),5.93,-75.11],[s*(26.93+q),12.06,-89.12-q],
      [s*(37.13+q),17.39,-104.14-q],[s*90.82,17.39,-104.14-q],
      [s*102.62,19.56,-104.14-q],[s*(121.86+q),19.56,-104.14-q],
      [s*(121.86+q),14.88,-90.37],[s*(121.86+q),8.33,-81.62]
    ],d<0?.84:1.07,copper)
    for(const v of [43,65,73,87])m.box('chrome',lead,s*v,17.36,-104.14-q,.48,2.35,2.35)
  }
  for(const u of [53.37,86.11]){
    m.box('structure',navy,u*s,11.37,-104.14,1.54,11.49,4.49)
    m.box('chrome',alloy,u*s,16.61,-104.14,2.17,.69,6.18)
    m.box('chrome',lead,u*s,18.54,-104.14,2.17,.46,6.18)
    m.box('light',warm,u*s,15.94,-101.85,.51,1.89,.08)
  }
}

export function hardware(k) {
  printHardware(k)
  const ports=[[-55.63,18.26,10.58],[-32.22,14.56,8.87],[19.23,20.86,11.23],[57.91,14.48,9.37],[81.79,20.71,11.61]]
  for(const s of [-1,1]){
    cooling(k,s)
    ports.forEach(([z,d,h],i)=>connector(k,s,z,d,h,i+(s>0?5:0)))
    for(const [i,z] of [-56,-47,-33,11.28,21.84,32.14,56,67.25,77.84,88.37].entries()){
      capacitor(k,(117.18+1.17*sin(i*3.86))*s,z,2.68+.4*sin(1.89*i),8.61+3.39*cos(i*2.31),i)
    }
    regulator(k,s*17.57,-96.85,13.41,17.19,9.37,'VRM 1')
    regulator(k,s*37.17,-96.85,12.77,12.11,7.66,'VRM 2')
    regulator(k,s*58.9,-104.13,19.31,8.76,10.82,'VRM 3')
    regulator(k,s*85.19,-104.13,19.65,8.76,7.87,'VRM 4')
    regulator(k,s*25.54,105.43,25.24,9.39,7.71,'U48')
    regulator(k,s*73.64,s>0?108.36:113.77,35.38,6.63,5.33,'U49')
    capacitor(k,s*46.33,106.82,3.07,8.72,1)
  }
}
