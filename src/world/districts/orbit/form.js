import * as T from 'three/webgpu'
import {TAU,PI,V} from '../../../render/parts.js'
import {Fabric,ellipse,roundedPlan,disk,markRound,inscription,lerp3,shift,orbitLight} from '../mac/fabric.js'
import {mix} from '../../layout.js'
import {finishes} from './skins.js'

export {T,Fabric,PI,TAU,mix,ellipse,roundedPlan,disk,lerp3,shift,orbitLight}
export const {sin,cos,abs}=Math
export const white='#ebeff4',titanium='#adc2d8',blue='#1a3358',graphite='#152338',ink='#091527'
export const copper='#c78255',brass='#deb478',amber='#ffc47a',cyan='#63ebff',ice='#d0edff'
export const red='#ff4c32',steel='#647792'

export function form(world,a,solid){
  const {age,clock,finishes:skins}=finishes()
  const f=new Fabric(a.root,skins,'Orbital Exchange')
  const near=new Fabric(a.detail.root,skins,'Port details')
  const s={f,near,a,world,age,clock,kit:{solid},main:a.main,detail:a.detail}
  a.orbitParts=[]
  s.record=(id,kind,name,place,description,x,z,w,d,height,extra={})=>{
    const {radius=0,circle=false,...data}=extra
    a.orbitParts.push({id,kind,name,place,description,x,z,w,d,height,priority:2,...data})
    if(radius){
      const first=a.solids.length
      markRound(s,x,z,w,d,radius,id)
      // The four white fairings on each Memory Hall project 1.2 m past its
      // plinth at eye level. Keep the original footprints for the board art.
      if(kind==='memory')for(let i=first;i<a.solids.length;i++){
        const corner=a.solids[i]
        if(corner.circle)a.solids[i]={...corner,w:corner.w+2.4,d:corner.d+2.4}
      }
    }else solid(a,x,z,w,d,id,{circle,margin:1.3,strength:.74})
  }
  return s
}

export function tube(f,key,path,r,col,n=20,k=8){
  const line=new T.CatmullRomCurve3(path.map(p=>V(...p)))
  const axes=line.computeFrenetFrames(n,false),points=line.getSpacedPoints(n)
  const sections=points.map((p,i)=>{
    return t=>p.clone().addScaledVector(axes.normals[i],r*cos(TAU*t))
      .addScaledVector(axes.binormals[i],-r*sin(TAU*t)).toArray()
  })
  f.patch(key,n,k,(t,v,i)=>sections[i](v),col)
}

export function lathe(f,key,x,z,points,col,n=32){
  f.sweep(key,n,(t,r,y)=>[x+r*sin(TAU*t),y,z+r*cos(TAU*t)],points,col)
}

export function nameplate(s,title,sub='',color=cyan){
  s.titles??=new Map()
  const code=title+' '+sub
  if(s.titles.has(code))return s.titles.get(code)
  const map=inscription(s,768,120,(c,w,h)=>{
    c.fillStyle='#0d182a';c.fillRect(0,0,w,h)
    c.fillStyle=color;c.fillRect(8,9,5,h-18);c.fillRect(w-13,9,5,h-18)
    c.fillStyle='#eefaff';c.font='700 '+(sub?59:72)+'px "Space Grotesk",sans-serif'
    c.fillText(title,384,sub?43:60,706)
    if(sub){
      c.fillStyle=color;c.font='500 23px "IBM Plex Mono",monospace'
      c.fillText(sub,384,94,698)
    }
  })
  s.f.finishes.type.name='Port · illuminated captions'
  s.titles.set(code,map)
  return map
}

// Straight signs face the negative z boulevard by default.
export function sign(s,x,y,z,w,h,title,sub='',dir=-1,color=cyan){
  const uv=nameplate(s,title,sub,color)
  s.main.box('chrome',steel,x,y,z-dir*.126,w+.22,h+.16,.23)
  s.f.patch('type',1,1,(u,v)=>[x+dir*(u-.5)*w,y+(v-.5)*h,z],white,uv)
}

// Curved type tracks the outside of the cylindrical podium glazing.
export function band(s,x,z,r,t,y,w,h,title,sub='',color=cyan){
  const map=nameplate(s,title,sub,color)
  const p=(u,v,d)=>{
    const theta=TAU*t+(u-.5)*w/r
    return [x+(r+d)*sin(theta),y+(v-.5)*h,z+(r+d)*cos(theta)]
  }
  s.f.patch('metal',24,1,(u,v)=>p(u,1.12*v-.06,-.035),steel)
  s.f.patch('type',24,1,(u,v)=>p(u,v,0),white,map)
}
