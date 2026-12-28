import {smooth} from '../../layout.js'
import {T,V,PI,TAU,Z,group,radial,arc,turn,geometry,Fabric,row,oval,sin,cos,abs,
  ink,carbon,black,iron,gold,copper,brass,bronze,nickel,ruby,garnet,wine,amber,warm,fire} from './atelier.js'

// A pair of Y-shaped yokes transfers the load at each corner. Their broad
// copper cheek plates narrow where the two prongs meet the upper bearing.
function yoke(k,theta){
  const {solid,a,metal,enamel,mirror,pulse,ribbon,detail,main,l}=k
  const c=radial(theta,13.17,0)
  solid(a,c.x,c.z,4.64,4.64,null,{circle:true,strength:.85})
  const plate=(r,y)=>oval(c.x,y,c.z,r*2,r*2,24,1)
  enamel.plinth(plate(2.32,.058),.32,carbon)
  metal.plinth(plate(2.25,.376),.15,brass)
  enamel.plinth(plate(1.75,.49),.45,black)
  pulse.strip(plate(1.76,.665),plate(1.76,.718),fire)
  metal.strip(plate(1.79,.842),plate(1.54,1.05),nickel)
  const base=plate(1.54,1.05)
  mirror.cap(base,iron)
  for(let i=0;i<20;i++){
    const t=TAU*i/20
    l.box('chip',i%5?carbon:copper,c.x+1.731*sin(t),.602,c.z+1.731*cos(t),.19,.136,.068,t)
    if(i%2===0)l.cyl('chrome',nickel,c.x+1.389*sin(t),1.077,c.z+1.389*cos(t),.089,.059,'pin')
  }
  for(const side of [-1,1]){
    const tip=(u,v=0,d=0)=>{
      const f=1-cos(u*PI/2)
      const radius=13.11+d+(.39*sin(PI*u)-.16*u)
      const angle=theta+side*(.021+.246*f)+v/radius
      return radial(angle,radius,.99+u*5.39)
    }
    const ring=u=>row(10,t=>{
      const width=.52-.27*sin(PI*u)+.22*u
      return tip(u,cos(TAU*t)*width,sin(TAU*t)*(1.23-.65*sin(PI*u)))
    })
    enamel.loft(row(14,u=>ring(u)),(x,y)=>new T.Color(wine).lerp(new T.Color(ruby),y*.48))
    for(const d of [-1,1]){
      const edge=(v,j=0)=>row(14,u=>tip(u,v*(.52-.27*sin(PI*u)+.22*u),d*(1.23-.65*sin(PI*u)+j)))
      const up=V(sin(theta),0,cos(theta))
      metal.rail(edge(-.57,-.118),.13,.22,brass,up)
      metal.rail(edge(.57,-.118),.13,.22,brass,up)
      pulse.rail(edge(0,.006),.072,.088,side===1?amber:fire,up)
    }
    for(const d of [-1,1]){
      const ridge=row(14,u=>tip(u,d*(.52-.27*sin(PI*u)+.22*u),0))
      metal.rail(ridge,.497,.164,nickel,V(cos(theta),0,-sin(theta)))
    }
    metal.strip(ring(.014),ring(.091),brass)
    const top=tip(1)
    main.cyl('chrome',copper,top.x,6.276,top.z,.91,.14,'cyl')
    for(const dir of [-1,1]){
      const bars=t=>tip(t,dir*.14,1.203-.65*sin(t*PI))
      detail.rail(row(5,u=>bars(.126+u*.23)),.036,.047,nickel)
    }
  }
  // A timber seat wraps around the copper base.
  for(let i=0;i<3;i++){
    const r=1.878+i*.148
    const edge=h=>arc(r,h,18,c.z,theta-.89,theta+.89,c.x)
    enamel.rail(edge(.58),.139,.089,i%2?'#c28662':'#986043')
    if(i===2)ribbon.rail(edge(.483),.038,.021,warm)
  }
}

function bearing(k){
  const {metal,enamel,mirror,ribbon,pulse,main,l,detail,plaque}=k
  // Outer bearing, sloping fascia and recessed soffit channels.
  turn(enamel,[[11.65,6.52],[11.53,6.84],[11.64,7.8],[11.91,8.16],
    [14.56,8.16],[14.8,7.95],[14.8,6.77],[14.45,6.39],[11.65,6.52]],
    [wine,carbon,iron,ink,garnet,garnet,carbon,wine],96)
  turn(metal,[[11.48,6.78],[11.56,6.42],[12.18,6.28],[12.38,6.51]],[brass,nickel,bronze],96)
  turn(metal,[[13.68,6.36],[13.85,6.195],[14.35,6.24],[14.68,6.55],[14.89,6.78],[14.89,6.96]],
    [bronze,brass,nickel,copper,brass],96)
  turn(metal,[[14.916,7.873],[14.916,8.028],[14.685,8.26],[13.21,8.32],[13.09,8.098]],
    [brass,nickel,copper,bronze],96)
  turn(mirror,[[11.425,6.82],[11.425,7.89],[11.74,8.13]],[black,iron],96)
  turn(mirror,[[12.35,6.508],[12.62,6.413],[13.46,6.37],[13.74,6.304]],[copper,ink,bronze],96)
  for(const [r,h,d] of [[14.935,6.93,.07],[14.938,7.87,.052],[11.36,6.84,.09],[11.39,7.78,.052]]){
    turn(ribbon,[[r,h],[r,h+d]],h<7?amber:warm,96)
  }
  for(const r of [12.72,13.35])turn(pulse,[[r,6.36],[r+.083,6.36]],r>13?warm:fire,96)
  // The bronze fingers between index marks leave two broad name panels.
  for(let i=0;i<128;i++){
    const angle=TAU*i/128
    const panel=abs(sin(angle))<.348
    const p=radial(angle,14.824,7.412)
    if(!panel){
      main.box('copper',i%4===0?gold:bronze,p.x,p.y,p.z,i%4===0?.15:.081,.84,.157,angle,.217)
      if(i%2===0){
        const a=radial(angle+.017,14.852,7.42)
        main.box('light',i%4?fire:amber,a.x,a.y,a.z,.066,i%4?.215:.549,.059,angle,.217)
      }
    }
    if(i%2===0){
      const q=radial(angle,13,6.37)
      l.box('chrome',i%8?brass:nickel,q.x,q.y,q.z,i%8?.067:.23,.091,.62,angle)
    }
    if(i%8===0){
      const t=angle+PI/16
      const q=radial(t,12.47,8.29)
      main.box('chrome',iron,q.x,q.y,q.z,2.48,.52,1.71,t)
      const v=radial(t,13.18,8.64)
      main.box('copper',gold,v.x,v.y,v.z,2.59,.21,.55,t)
      for(const side of [-1,1]){
        const pin=radial(t+side*.078,13.24,8.79)
        main.cyl('chip',carbon,pin.x,pin.y,pin.z,.143,.094,'pin')
      }
    }
  }
  for(const t of [0,PI]){
    const band=(r,y)=>arc(r,y,20,Z,t-.345,t+.345)
    metal.strip(band(14.95,7.015),band(14.95,7.868),nickel)
    plaque([band(14.961,7.04),band(14.961,7.84)],'AMD   RYZEN AI HALO','05     /     HALO  PAVILION')
    for(const h of [7.009,7.876])detail.rail(band(14.966,h),.049,.066,copper)
  }
}

// One pressed blade, expressed about its hinge. Positive Z points out of
// the crown. A shared instance transform articulates the shell and light seam.
function fin(k){
  const body=new Fabric(k.materials.enamel),trim=new Fabric(k.materials.metal)
  const guide=new Fabric(k.materials.ribbon,false)
  const pt=(u,v,d=0)=>{
    const width=2.08-.46*u-.81*u*u+.21*sin(u*PI)
    const x=v*width+2.36*u*u-.24*sin(u*PI)
    const y=.178+u*(7.69+.81*v)-.475*u**4*v*v
    const z=.09-4.993*u*u+.64*sin(u*PI)+.84*v*u+.56*sin(PI*(v+1)/2)+d
    return V(x,y,z)
  }
  // Slice the faces at material boundaries. Each copper edge and luminous
  // filament shares the exact boundary of its neighbours through the bend.
  const stops=[-1,-.864,-.797,-.495,-.432,-.045,.045,.432,.495,.797,.864,1]
  const side=(v,d)=>row(10,u=>pt(u*.985,v,d))
  const panel=(u,d)=>stops.map(v=>pt(u,v,d))
  const red=new T.Color(ruby),dark=new T.Color(wine)
  for(const back of [false,true]){
    const d=back?-.37:0
    for(let i=1;i<stops.length;i++){
      const a=stops[i-1],b=stops[i],v=(a+b)/2
      const stripe=(sheet,col)=>sheet.strip(side(a,d),side(b,d),col,!back)
      if(abs(v)>.91)stripe(trim,v>0?gold:brass)
      else if(abs(v)>.8)stripe(guide,v>0?warm:amber)
      else if(abs(v)<.04||abs(abs(v)-.46)<.01)stripe(trim,back?bronze:nickel)
      else if(back)stripe(body,(u,t)=>new T.Color('#844027').lerp(new T.Color('#e3a879'),u*.51+.29*t))
      else stripe(body,u=>dark.clone().lerp(red,.25+.59*u))
    }
    guide.strip(panel(.985,d),panel(1,d),amber,back)
  }
  for(const s of [-1,1]){
    const edge=d=>[...side(s,d),pt(1,s,d)]
    trim.strip(edge(0),edge(-.37),s===1?gold:bronze)
  }
  trim.strip(panel(1,0),panel(1,-.37),gold)
  return [body,trim,guide]
}

function kinetic(k){
  const parent=group(k.root,'Zen 5 • sixteen moving fins',0,8.28,Z)
  const goldTint=new T.Color('#ffe0b8'),redTint=new T.Color('#fb8b70')
  const groups=fin(k).map((f,i)=>{
    const o=new T.InstancedMesh(geometry(f),f.material,16)
    o.name=['Garnet vanes','Pressed bronze','Vane filaments'][i]
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.boundingSphere=new T.Sphere(V(0,4,0),20.2)
    o.castShadow=i<2;o.receiveShadow=i<2
    parent.add(o)
    return o
  })
  const temp=new T.Object3D(),col=new T.Color()
  const white=new T.Color('#ffffff')
  return (t,open)=>{
    for(let j=0;j<16;j++){
      const angle=(j+.5)*TAU/16
      const phase=t-.043*j
      const lift=smooth(.29,2.84,phase)*(1-smooth(4.71,7.29,phase))
      const flare=smooth(.11,.61,phase)*(1-smooth(1.02,2.61,phase))
      const spread=1.056*lift+.043*open*sin(phase*3.11)
      temp.position.set(11.72*sin(angle),0,11.72*cos(angle))
      temp.rotation.set(spread,angle,-.046-.161*lift,'YXZ')
      temp.updateMatrix()
      for(const o of groups)o.setMatrixAt(j,temp.matrix)
      groups[0].setColorAt(j,col.copy(white).lerp(redTint,(j%2?.22:.49)*(1-open)))
      groups[2].setColorAt(j,col.copy(goldTint).lerp(white,lift).multiplyScalar(.68+1.44*flare+.53*open))
    }
    for(const o of groups){
      o.instanceMatrix.needsUpdate=true
      if(o.instanceColor)o.instanceColor.needsUpdate=true
    }
  }
}

export function crown(k){
  for(const a of [.84,PI-.84,PI+.84,TAU-.84])yoke(k,a)
  bearing(k)
  return kinetic(k)
}
