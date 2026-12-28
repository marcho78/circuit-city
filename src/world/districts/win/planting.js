import * as T from 'three/webgpu'
import { canvas,texture,V,TAU,PI,raw } from '../../../render/parts.js'
import { random } from '../../layout.js'
import { sin,cos,sqrt,oval,lead } from './fabric.js'

// A spray is made of small overlapping leaf clusters with holes between the
// outer lobes. The normal of a crossed card should not relight an entire branch
// at once, so shading is baked per leaf and graded over the height of the crown.
function spray(){
  const r=random(873)
  return texture(canvas(384,384,(c,w,h)=>{
    c.translate(w*.5,h*.5)
    const leaves=[]
    for(let j=0;j<17;j++){
      const t=TAU*j/17,reach=85+r()*42
      const x=sin(t)*reach,z=cos(t)*reach
      const bx=x*.46-21+r()*40,bz=z*.6
      c.strokeStyle='#875b38';c.lineWidth=1.63
      c.beginPath();c.moveTo(0,102);c.quadraticCurveTo(bx,86,bx,bz);c.lineTo(x,z);c.stroke()
      const light=.43+r()*.32-z/960
      for(let n=0;n<141;n++){
        const a=r()*TAU,d=sqrt(r())*(25+r()*35)
        const u=x+cos(a)*d,v=z+sin(a)*d
        leaves.push([u,v,light+r()*.34-(v-z)/270,r()*PI,3+r()*5])
      }
    }
    for(let j=0;j<563;j++) {
      const t=r()*TAU,reach=sqrt(r())*112
      leaves.push([sin(t)*reach,cos(t)*reach,.28+r()*.43,r()*PI,3+r()*8])
    }
    leaves.sort((a,b)=>a[2]-b[2])
    for(const [x,y,shade,angle,len] of leaves){
      c.fillStyle='rgb('+Math.floor(shade*194)+','+Math.floor(shade*209)+','+Math.floor(shade*169)+')'
      c.beginPath();c.ellipse(x,y,len,len*.39,angle,0,TAU);c.fill()
    }
  }),true,2)
}

export function addPlanting(k){
  const {leaf,main:m,detail}=k
  const r=random(981)
  const map=spray()
  map.name='Memory Gardens • leaves'
  leaf.material=raw('External shade foliage','#fff',.74,{map,vertexColors:true,alphaTest:.328,side:T.DoubleSide})
  const greens=['#b5ca75','#73af7b','#97cb81','#9fa957','#65b187','#96b652']
  k.cluster=(x,y,z,w,h,depth,shade=greens[Math.floor(r()*greens.length)])=>{
    const yaw=TAU*r()
    for(let j=0;j<4;j++){
      const t=yaw+PI*j/4,s=sin(t),c=cos(t),pitch=.17+r()*1.11
      const u=x+(r()-.5)*w*.17,v=z+(r()-.5)*depth*.17
      const a=V(.633*w*c,0,.633*depth*s)
      const b=V(w*s*sin(pitch)*.67,h*.69*cos(pitch),-depth*c*sin(pitch)*.67)
      const p=V(u,y+(r()-.5)*h*.27,v),q=p.clone().sub(b),tall=p.clone().add(b)
      const tint=new T.Color(shade).multiplyScalar(.71+.31*r())
      const light=tint.clone().multiplyScalar(1.22),dark=tint.clone().multiplyScalar(.38)
      leaf.strip([q.clone().sub(a),q.clone().add(a)],[tall.clone().sub(a),tall.clone().add(a)],(x,y)=>y?light:dark)
    }
  }
  k.tree=(x,y,z,h,planter=false)=>{
    if(planter){
      const top=oval(x,y+.31,z,.98,.98,7,1)
      detail.strip(oval(x,y-.07,z,.82,.82,7,1),top,lead)
      detail.cap(top,'#3c3628')
    }
    const sway=(r()-.5)*h*.133,phase=TAU*r(),w=h*(.56+r()*.24)
    m.beam('structure','#7d543b',[x,y,z],[x+sway,y+h*.73,z],h*.032)
    const shade=greens[Math.floor(r()*greens.length)]
    for(let j=0;j<6;j++){
      const t=phase+j*2.41,reach=j===5?.07:.21+r()*.092
      const dx=x+sway+w*reach*cos(t),dz=z+w*reach*sin(t)
      const dy=y+h*(.545+j*.062)
      if(j<4){
        const base=V(x+sway*.52,y+h*(.31+.04*j),z)
        const tip=V(dx,dy,dz)
        const a=V(h*.012,0,h*.001),b=V(-h*.011,0,h*.011),c=V(0,0,-h*.012)
        const lower=[a,c,b,a].map(p=>base.clone().add(p))
        const upper=[a,c,b,a].map(p=>tip.clone().addScaledVector(p,.45))
        detail.strip(lower,upper,'#845738',true)
      }
      k.cluster(dx,dy,dz,w*(.48+r()*.16),h*(.31+r()*.14),w*(.43+r()*.18),shade)
    }
  }
}
