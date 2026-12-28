import {V,PI} from '../../../render/parts.js'
import {alloy,champagne,pearl,navy,shadow,lead,sky,warm,ivory,oval,atY,sin,cos} from './fabric.js'

// The curtain glass encloses a 3m-deep arcade. Each side is oriented toward
// its street, with alternating reading rooms, plinths and exhibition tables.
function gallery(k,x,z,angle,radius,entry,phase) {
  const {main:m,l,tree,detail}=k
  const s=sin(angle),c=cos(angle)
  const frame=(u,y,inset)=>[x+u*c+(radius-inset)*s,y,z-u*s+(radius-inset)*c]
  const put=(mat,color,u,y,v,w,h,d,b=l,rot=0)=>b.box(mat,color,...frame(u,y,v),w,h,d,angle+rot)
  const post=(u,y,v,rad,h,mat,col)=>l.cyl(mat,col,...frame(u,y,v),rad,h,'pin')
  const n=entry?5:6
  for(let j=-n;j<=n;j++){
    if(entry&&Math.abs(j)<2)continue
    const u=j*2.44
    put('chrome',alloy,u,3.35,.052,.067,4.72,.16)
    put('chip',lead,u+.069,3.35,.06,.046,4.72,.08)
  }
  // Lamp groups hang at different heights above the displays.
  for(let j=-2;j<=2;j++){
    const u=j*5.29
    const h=4.44+.25*sin(j*2.1+phase)
    const side=j<0?1:-1
    post(u,(5.68+h)*.5,1.8,.032,5.68-h,'chip',shadow)
    post(u,h,1.8,.59,.244,'copper',champagne)
    post(u,h-.14,1.8,.54,.06,'light',ivory)
    if(j===0&&entry){
      put('glass','#30475f',0,2.67,2.92,3.25,3.52,.26,m)
      for(const d of [-1,0,1])put('chrome',alloy,d*1.56,2.61,2.74,.071,3.3,.13)
      put('light',ivory,0,4.24,2.73,3.22,.046,.068)
      continue
    }
    switch((phase+j+4)%4){
      case 0: {
        // Small service counter and a pair of consoles.
        put('structure',lead,u,1.43,1.73,3.55,.97,1,m)
        put('chrome',champagne,u,1.95,1.73,3.67,.111,1.09)
        put('light',warm,u,1.82,1.207,3.52,.072,.056)
        for(const d of [-1,1]){
          put('structure',navy,u+.94*d,2.15,1.74,.095,.34,.096)
          put('glass','#274d71',u+.94*d,2.44,1.72,1.09,.61,.081,l,.13*d)
        }
        break
      }
      case 1: {
        // Illuminated exhibition case with stacked silicon wafers.
        put('structure',navy,u,1.55,1.55,1.57,1.24,1.4,m)
        put('light',ivory,u,2.16,1.55,1.53,.046,1.36)
        for(let n=0;n<4;n++){
          put('copper',n%2?champagne:alloy,u,2.31+n*.22,1.55,1.02,.091,1.02,l,n*.23)
          put('chip',shadow,u,2.4+n*.22,1.55,.42,.19,.42,l,n*.23)
        }
        break
      }
      case 2: {
        const p=frame(u+side*.83,1.45,1.67)
        post(u+side*.83,1.21,1.67,.53,.61,'chrome',lead)
        tree(...p,2.25+.22*side)
        break
      }
      default: {
        // Reading bench, side table and folded stacks.
        put('structure','#a7684a',u,1.3,1.56,3.15,.53,.83,m)
        put('structure','#b77153',u,1.66,1.86,3.14,.48,.25)
        post(u+side*1.93,1.34,1.4,.1,.83,'chrome',alloy)
        put('copper',champagne,u+side*1.93,1.74,1.4,.73,.1,.78)
        put('structure',pearl,u+side*1.93,1.87,1.4,.47,.14,.29,l,.4)
      }
    }
  }
  if(!entry)return
  for(const d of [-1,1]){
    put('chrome',alloy,d*2.57,2.63,-.24,.16,3.37,.47,m)
    put('copper',champagne,d*1.29,2.61,-.12,.088,3.36,.18)
    put('chrome',alloy,d*.052,2.61,-.12,.074,3.36,.18)
    put('copper',champagne,d*.29,2.28,-.21,.071,.89,.093)
    put('light',ivory,d*1.26,2.56,-.026,2.42,.026,.024)
  }
  put('chrome',alloy,0,4.23,-.31,5.38,.17,.56,m)
  put('chip',navy,0,3.97,-.44,.65,.19,.24)
  put('light',sky,.15,3.98,-.596,.093,.059,.06)
  for(let j=0;j<5;j++){
    const h=(j+1)*.158,v=-3.35+j*.35
    put('structure',lead,0,h*.5,v,7.12,h,.359,m)
    put('chrome',alloy,0,h-.031,v-.178,7.12,.048,.044)
    for(const d of [-1,1])put('light',warm,3.42*d,h-.072,v-.198,.17,.051,.045)
  }
  for(const d of [-1,1]){
    const u=3.26*d
    for(const [v,y] of [[-3.29,.14],[-1.55,.91]])put('chrome',alloy,u,y+.476,v,.078,.95,.078)
    detail.rail([V(...frame(u,1.09,-3.56)),V(...frame(u,1.09,-3.29)),V(...frame(u,1.86,-1.55)),V(...frame(u,1.86,-1.03))],.081,.075,champagne)
  }
}

export function arcade(k,x,z,index){
  const {a,kit,glazing,exhibit,metal,neon}=k
  const pad=(w,d,y)=>oval(x,y,z,w,d,40,.33)
  const base=pad(31.62,36.68,.91)
  glazing.strip(base,atY(base,4.95),'#bbecff')
  const rear=pad(25.22,30.28,.91)
  exhibit.loft([rear,atY(rear,4.83)],pearl,{u:5,distance:true,ox:index*.29})
  for(const y of [1.03,4.33,5.52])metal.strip(pad(31.75,36.81,y-.06),pad(31.75,36.81,y+.06),alloy)
  neon.strip(pad(31.83,36.86,5.39),pad(31.83,36.86,5.47),ivory)
  for(const s of [-1,1]){
    gallery(k,x,z,s<0?PI:0,18.34,true,index+(s<0?1:0))
    gallery(k,x,z,PI/2*s,15.81,false,index+(s<0?2:3))
    kit.solid(a,x,z+s*20.92,7.12,2.1)
  }
}
