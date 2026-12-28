import {V,PI} from '../../../render/parts.js'
import {alloy,pearl,champagne,navy,lead,shadow,sky,ice,warm,ivory,row,oval,atY,sin,cos,max} from './fabric.js'

function arcade(k,x,z,w,d,eave,n,name) {
  const {main:m,l,metal,neon,skin,rooms,glazing,plaque,tree,stock}=k
  // A gold-finger plinth sits below the shopfronts. The termination at one
  // end of each hall is the spring latch of the expansion slot.
  const pad=oval(x,.02,z,w+1.23,d+.96,20,.27)
  skin.plinth(pad,.51,shadow)
  metal.plinth(oval(x,.522,z,w+1.12,d+.86,20,.27),.16,champagne)
  const lever=n%2?-1:1
  const cx=x+lever*(w*.5+.12)
  const grip=oval(cx,.53,z,1.78,d*.66,12,.38)
  skin.plinth(grip,1.34,lead)
  metal.plinth(oval(cx,1.83,z,1.85,d*.68,12,.38),.19,pearl)
  l.box('light',n%2?sky:warm,cx+lever*.936,1.31,z,.057,.084,d*.43)
  const inner=oval(x,.656,z,w-3.07,d-3.52,20,.3)
  const rowID=[0,2,0,2,1,2,0][n]
  stock.loft([inner,atY(inner,3.91)],pearl,{
    ox:n*.183,oy:(2-rowID)/3+.005,distance:true,u:Math.round((w+d-6)/8),v:.323
  })
  const outer=oval(x,.674,z,w-.24,d-.44,24,.3)
  glazing.strip(outer,atY(outer,4.02),'#b4e9ff')
  skin.plinth(oval(x,4.53,z,w+.65,d+.61,20,.3),.23,navy)
  metal.plinth(oval(x,4.74,z,w+.82,d+.7,20,.3),.14,pearl)
  for(const side of [-1,1]){
    const front=z+side*d*.5
    const count=Math.round(w/2.4)
    for(let j=0;j<count;j++){
      const u=x+(j-(count-1)*.5)*(w-1.5)/count
      l.box('copper',champagne,u,.25,front+side*.51,1.31,.45,.142)
      l.box('chrome',alloy,u,2.61,front-side*.21,.083,3.85,.126)
    }
    const signX=x+side*w*(n%2?.157:-.157)
    for(let j=1;j<7;j++){
      const u=x+w*(j/7-.5)
      if(Math.abs(u-signX)<2.8)continue
      if((j+n)%3===1){
        l.cyl('chrome',lead,u,.938,front-side*1.22,.392,.595,'pin')
        tree(u,1.23,front-side*1.22,1.72+.17*sin(j+n))
      }else{
        const leg=front-side*1.13
        l.box('structure','#965839',u,1.24,leg,2.24,.92,.51)
        l.box('chrome',champagne,u,1.723,leg,2.28,.089,.62)
        l.box('light',ivory,u,3.88,leg,2.33,.057,.13)
        for(const s of [-1,1]){
          l.box('chrome',lead,u+s*.8,1.23,leg,.096,1.092,.57)
          l.box('chrome',lead,u+s*.77,4.19,leg,.044,.64,.044)
          l.box('structure',rowID===1?'#be8059':navy,u+s*.64,1.96,leg,.41,.38,.38,.18*s)
        }
      }
    }
    const face=(height,offset)=>[0,1].map(i=>V(x+(i-.5)*w,height,front+side*offset))
    rooms([row(14,u=>V(x+(u-.5)*w,4.77,front-side*.08)),row(14,u=>V(x+(u-.5)*w,eave(u)+.083,front-side*.08))],Math.round(w/1.7),1,pearl,{flip:side<0,oy:n/12})
    neon.strip(face(4.45,.19),face(4.55,.19),n%2?warm:ice,side<0)
    const line=(y,u,v)=>[V(signX-side*u,y,front+v*side),V(signX+side*u,y,front+v*side)]
    m.box('chip',navy,signX,3.92,front+side*.33,6.89,1.05,.41)
    plaque([line(3.48,3.29,.549),line(4.33,3.29,.549)],name,side<0?'#ffdcaa':'#ccedff')
    for(const dir of [-1,1]){
      m.box('copper',champagne,signX+3.38*dir,3.92,front+side*.55,.1,.95,.075)
      l.box('chrome',pearl,signX+1.49*dir,2.04,front-side*.073,.121,2.84,.163)
      l.box('copper',champagne,signX+.162*dir,1.89,front-.01*side,.075,.88,.088)
    }
    m.box('structure',lead,signX,.146,front+side*.78,4.18,.293,.66)
    m.box('structure',lead,signX,.34,front+side*.52,4.17,.306,.511)
  }
}

function hall(k,n,x,z,w,d,h,name) {
  const {a,kit,main:m,metal,mirror,neon,rooms,glazing,skin}=k
  kit.solid(a,x,z,w+1.93,d+1.43,'PCIe '+(n+1))
  const phase=1.43*n-.64
  const start=5.4+(n%3)*.425
  const eave=u=>start+.66*(.69+sin(u*PI*1.52+phase))
  const span=Math.round(w/3.51)
  arcade(k,x,z,w,d,eave,n,name)
  const pt=(u,v,dr=0)=>{
    const a=(v-.5)*PI
    const crest=h*(.84+.106*sin(PI*u)+.132*sin(PI*1.75*u+phase))
    const height=eave(u)
    const radius=d*.5+.06+dr
    return V(x+w*(u-.5),height+(max(.9,crest-height)+dr)*cos(a)**.87,z+radius*sin(a))
  }
  const arc=(u,dr=0)=>row(12,v=>pt(u,v,dr))
  const seam=(v,dr=0)=>row(span,u=>pt(u,v,dr))
  const frame=n%3===2?champagne:alloy
  // The vault is cambered both ways. Open lateral clerestories and strips
  // of enamel admit light along the entire length of the market.
  for(let j=0;j<12;j++){
    const a=seam(j/12),b=seam((j+1)/12)
    const material=j===0||j===11?metal:j<3||j>=9?glazing:j===4||j===7?skin:mirror
    const col=material===metal?frame:material===skin?(n%3?'#486879':pearl):material===glazing?'#a7e8ff':'#47778e'
    material.strip(a,b,col,true)
    if(material===glazing)glazing.strip(a,b,col)
  }
  for(const v of [.099,.901])neon.rail(seam(v,.091),.092,.092,n%2?sky:warm)
  for(let j=0;j<=span;j++){
    const u=j/span
    const end=j===0||j===span
    const rib=arc(u,.079)
    if(end||j%3===0)metal.rail(rib,end?.35:.17,end?.375:.22,frame,V(1,0,0))
    else metal.strip(arc(u-.0024,.115),arc(u+.0024,.115),alloy)
    if(j>0&&j<span){
      for(const s of [-1,1]){
        const p=s>0?rib.at(-1):rib[0]
        const h=p.y
        m.box('chrome',frame,p.x,(.68+h)*.5,p.z,.176,h-.73,.19)
        if(j%3===0)m.box('light',ivory,p.x,2.86,p.z+s*.12,.073,1.65,.063)
      }
    }
  }
  for(const side of [0,1]){
    const section=arc(side)
    const lower=section.map(p=>V(p.x,4.86,p.z))
    rooms([lower,section],Math.round(d*.71),1,'#d8eafb',{flip:side===1,oy:n/12})
    for(let j=1;j<6;j++){
      const p=section[j*2]
      m.box('chrome',alloy,p.x,(p.y+4.87)*.5,p.z,.161,p.y-4.75,.125)
    }
  }
}

export function market(k) {
  // Staggered full and half-length connectors, each housing a different hall.
  const halls=[
    [-71.9,55.61,44.85,8.18,11.51,'01    PAPER GARDEN'],
    [-68.2,70.61,37.45,8.44,15.12,'02    WORKROOMS'],
    [-76.5,85.62,35.51,9.08,18.78,'03    THE ARCADE'],
    [-71.9,100.79,44.85,8.86,12.61,'04    SOUND LAB'],
    [67.19,56.38,34.64,9.33,10.87,'05    AMBER CAFE'],
    [71.92,73.68,44.12,10.83,16.74,'06    WINTERLIGHT'],
    [71.92,92.83,44.12,12.87,11.34,'07    BOOK HALL'],
  ]
  halls.forEach((args,i)=>hall(k,i,...args))
}
