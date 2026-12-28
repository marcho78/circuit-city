import {V,TAU,PI,oval,row,sin,cos,abs,
  ink,black,carbon,iron,copper,brass,gold,nickel,pearl,wine,garnet,warm,amber,fire} from './atelier.js'

// The shop exhibits magnified memory modules on low timber pedestals.
// They face both promenades, with visible gold edge contacts at eye level.
function exhibit({l,detail},x,z,side,index){
  const skin=index%4===0?'#23594d':'#62252f'
  const at=(dx,y,d)=>V(x+dx,y,z+side*d)
  const box=(m,c,a,b,d,w,h,t)=>l.box(m,c,x+a,b,z+d*side,w,h,t)
  const etch=(a,b,d,w,h,c)=>{
    const edge=y=>[at(a-w*.5,y,d),at(a+w*.5,y,d)]
    detail.strip(edge(b),edge(b+h),c)
  }
  box('structure','#955539',0,1.03,0,1.721,.727,.475)
  box('chip',ink,0,.622,0,1.576,.158,.352)
  box('light',amber,0,.662,.187,1.524,.031,.032)
  box('chrome',nickel,0,1.449,0,1.894,.102,.583)
  box('chip',carbon,0,1.556,0,1.441,.113,.346)
  for(const d of [-.55,.55])box('chrome',gold,d,1.671,-.063,.051,.223,.056)
  box('chip',skin,0,1.834,0,1.332,.372,.056)
  for(let j=0;j<6;j++){
    const dx=(j-2.5)*.206
    box('chip',ink,dx,1.866,.055,.149,.18,.064)
    etch(dx-.022,1.876,.089,.08,.012,nickel)
    etch(dx-.029,1.844,.089,.067,.009,iron)
    for(let n=-1;n<=1;n++)etch(dx+n*.064,1.652,.032,.047,.065,gold)
  }
  for(const h of [1.731,1.982])etch(0,h,.032,1.27,.012,brass)
  etch(-.44,1.226,.24,.566,.083,nickel)
  etch(-.49,1.251,.244,.346,.021,carbon)
  box('light',warm,0,3.85,-.08,1.52,.062,.196)
}

// Two occupied front galleries and two low packages behind the towers.
function gallery(k,s){
  const {a,solid,main:m,metal,enamel,pulse,glass,mirror,rooms,plaque,tree}=k
  const x=24.67*s,z=13,w=18.24,d=6.61
  const id=s<0?'M01':'M02'
  solid(a,x,z,w,d,id)
  const edge=(h,dr=0)=>oval(x,h,z,w+dr,d+dr,28,.31)
  enamel.plinth(edge(.018),.436,carbon)
  metal.plinth(edge(.425,-.38),.129,brass)
  rooms([edge(.557,-3.62),edge(4.126,-3.62)],19,1,pearl,{oy:s<0?.25:.625})
  glass.strip(edge(.54,-.924),edge(4.02,-.924),'#aac5e6')
  enamel.plinth(edge(3.934,-.794),.242,black)
  const shade=(u,v,h=0)=>{
    const dx=(u-.5)*(w+.36)
    const lift=1.05+.92*sin(PI*u*1.63+(s<0?.89:-1.19))
    const y=4.25+lift+sin(PI*v)*(.66+.29*cos(u*TAU))+s*(.25-v*.53)
    return V(x+dx,y+h,z+(v-.5)*(d+.39+.5*sin(u*PI)))
  }
  const rib=(u,h=0)=>row(6,v=>shade(u,v,h))
  const lip=(v,h=0)=>row(22,u=>shade(u,v,h))
  mirror.loft(row(22,u=>rib(u)),s>0?iron:black)
  for(let i=0;i<=22;i++){
    const u=i/22
    if(i%2===0){
      metal.rail(rib(u,.052),.178,.222,i%4?brass:nickel,V(1,0,0))
    }else{
      enamel.strip(rib(u-.012,.04),rib(u+.012,.04),wine)
    }
  }
  for(const sign of [-1,1]){
    const v=sign>0?1:0
    const top=lip(v,-.367)
    const base=top.map(p=>V(p.x,4.074,z+sign*(d/2-.512)))
    rooms([base,top],23,.5,pearl,{oy:.25})
    enamel.strip(top,lip(v,-.108),s>0?garnet:wine)
    metal.strip(lip(v,-.108),lip(v),copper)
    pulse.rail(lip(v,-.231),.106,.066,s>0?amber:fire)
    const front=z+sign*(d/2-.412)
    for(let j=-5;j<=5;j++){
      const u=x+j*1.447
      m.box('chrome',brass,u,2.219,front,.094,3.39,.139)
      m.box('copper',gold,u,.263,front+sign*.349,.581,.426,.404)
      if(j&&j%2===0)exhibit(k,u+Math.sign(j)*.723,front-sign*.842,sign,j)
    }
    const centre=x+s*1.79
    const plaqueLine=y=>[V(centre-sign*3.34,y,front+sign*.316),V(centre+sign*3.34,y,front+sign*.316)]
    m.box('chip',ink,centre,3.36,front+sign*.138,6.793,.986,.328)
    plaque([plaqueLine(2.903),plaqueLine(3.819)],'SHARED MEMORY',s<0?'01    /    COPPER ARCADE':'02    /    AMBER ARCADE')
    const end=sign>0?1:0
    metal.strip(rib(end,-.411),rib(end),nickel)
    const face=rib(end,-.397)
    const bottom=face.map(q=>V(q.x-sign*.595,4.05,q.z))
    enamel.strip(face,bottom,wine)
    for(const delta of [-1,1]){
      const u=x+sign*(w/2-.54)
      m.box('chrome',copper,u,2.28,z+delta*1.82,.231,3.51,.28)
    }
    tree(x+sign*7.64,.51,z,2.68)
  }
}

function bank(k,s){
  const {a,solid,main:m,metal,enamel,pulse,mirror}=k
  const x=s*24.75,z=-16.87,w=17.88,d=4.29
  solid(a,x,z,w,d,s<0?'M03':'M04')
  const band=(y,dr)=>oval(x,y,z,w+dr,d+dr,24,.43)
  enamel.plinth(band(.027,0),.53,black)
  metal.plinth(band(.54,-.27),.17,brass)
  enamel.strip(band(.697,-.4),band(2.19,-.22),garnet)
  pulse.strip(band(1.93,-.19),band(2.07,-.19),amber)
  mirror.strip(band(2.18,-.19),band(2.91,-1.08),iron)
  enamel.cap(band(2.91,-1.08),carbon)
  for(let j=-6;j<=6;j++){
    const dx=1.176*j,y=3.24+.32*cos(j*.55+s)
    const section=offset=>[V(x+dx+offset,.661,z+1.929),V(x+dx+offset,2.24,z+2.041),
      V(x+dx+offset,y,z+1.28),V(x+dx+offset,y,z-1.28),
      V(x+dx+offset,2.24,z-2.041),V(x+dx+offset,.661,z-1.929)]
    metal.strip(section(-.13),section(.13),j%3?copper:nickel)
    for(const sign of [-1,1])m.box('copper',gold,x+dx,.261,z+sign*2.13,.746,.412,.316)
  }
}

function port(k,s,n,id){
  const {a,solid,main:m,metal,enamel,mirror,pulse,detail}=k
  const x=38.81*s,z=n*3.58,w=5.843,d=5.625
  solid(a,x,z,w,d,id)
  enamel.plinth(oval(x,.014,z,w,d,16,.44),.476,carbon)
  const end=(u,r)=>row(20,t=>{
    const a=t*TAU
    const q=Math.sign(cos(a))*abs(cos(a))**.691
    return V(x+u*s*(w*.5-.062),1.818+(1.396-r)*sin(a),z+(d*.5-r)*q)
  })
  metal.loft([end(-1,.23),end(-.88,0),end(.88,0),end(1,.23)],n<0?iron:nickel)
  for(const side of [-1,1]){
    const mouth=end(side,.416),back=end(side*.42,.523)
    metal.strip(end(side,.23),mouth,brass)
    enamel.strip(mouth,back,black)
    mirror.cap(back,ink)
    m.box('chip',n<0?garnet:iron,x+s*side*1.853,1.814,z,1.27,.217,3.254)
    for(let i=0;i<12;i++){
      const v=z+(i-5.5)*.249
      const plate=(u,h)=>[V(x+s*side*u,h,v-.073),V(x+s*side*u,h,v+.073)]
      for(const face of [-1,1]){
        const h=1.814+face*.119
        detail.strip(plate(1.421,h),plate(2.431,h),gold)
        detail.strip(plate(2.431,h),plate(2.516,1.814+face*.036),gold)
      }
    }
    pulse.strip(end(side*.452,.578),end(side*.452,.622),n===1?amber:fire)
    pulse.strip(end(side*.712,-.042),end(side*.733,-.042),n===1?amber:fire)
  }
}

function capacitor(k,s,n,id){
  const {a,solid,main:m,enamel,mirror,metal,ribbon}=k
  const x=s*38.51,z=n*11.085,r=1.91,h=n<0?4.31:3.623
  solid(a,x,z,r*2,r*2,id,{circle:true})
  const band=(y,u=0)=>oval(x,y,z,2*r+u,2*r+u,20,1)
  enamel.plinth(band(.02),.41,carbon)
  metal.plinth(band(.41,-.135),.136,brass)
  enamel.strip(band(.54,-.176),band(h-.537,-.176),n<0?carbon:wine)
  ribbon.strip(band(h-.575,-.147),band(h-.493,-.147),amber)
  metal.strip(band(h-.49,-.119),band(h,-.406),nickel)
  mirror.cap(band(h,-.41),iron)
  for(let i=0;i<3;i++)m.box('chrome',nickel,x,h+.041,z,2.426,.09,.123,i*PI/3)
}

export function memory(k){
  let id=0
  for(const side of [-1,1]){
    gallery(k,side)
    bank(k,side)
    for(const sign of [-1,1]){
      id++
      port(k,side,sign,'J0'+id)
      capacitor(k,side,sign,'C0'+id)
    }
  }
}
