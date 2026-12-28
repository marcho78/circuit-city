import * as T from 'three/webgpu'
import {canvas,texture,mat,TAU,PI} from '../../../render/parts.js'
import {random,mix} from '../../layout.js'
import {ellipse,disk,orbitLight,platinum,gasket,pearl} from './fabric.js'
const {sin,cos}=Math

// A small spray of leaves is curved over each bough in three dimensions.
// Alpha cutouts keep a fine, backlit silhouette without a triangle per leaf.
function foliage() {
  const rng=random(4851)
  const c=canvas(256,256,(ctx,w,h)=>{
    for(let i=0;i<950;i++) {
      const a=rng()*TAU,r=Math.sqrt(rng())*.454
      const x=.5+sin(a)*r,y=.5+cos(a)*r
      const l=126+Math.floor(127*(1-y)*.68+58*rng())
      ctx.fillStyle='rgb('+l+','+l+','+Math.floor(l*.95)+')'
      ctx.beginPath()
      ctx.ellipse(x*w,y*h,2+rng()*4,4+rng()*9,a+rng()*1.7,0,TAU)
      ctx.fill()
    }
  })
  return mat('Courtyard leaves',{map:texture(c,true,2),rough:.83,metal:0,emissive:'#260f08',emissiveIntensity:.6,alphaTest:.41,side:T.DoubleSide,vertexColors:true})
}

export function plantings(s) {
  s.f.finishes.leaves=foliage()
  const rng=random(894)
  const tones=['#df7440','#b94532','#e79e44','#b84938','#cc734c']
  return function tree(x,y,z,h) {
    const {f}=s
    const tint=tones[Math.floor(rng()*tones.length)]
    const sway=(rng()-.5)*h*.12
    const trunk=(u,v)=>{
      const r=h*(.023-.017*v)
      return [x+sway*v+sin(u*TAU)*r,y+h*.73*v,z+cos(u*TAU)*r]
    }
    f.patch('stone',5,2,trunk,'#513834')
    const phase=TAU*rng()
    const small=h<4.2,count=small?8:9
    for(let i=0;i<count;i++){
      const t=(i+phase)*2.399
      const ht=i/count,rad=h*(.18+.105*rng())*(1-.72*ht)
      const u=x+sway+sin(t)*rad,v=z+cos(t)*rad
      const k=y+(.56+ht*.37+.092*rng())*h
      const base=[x+sway*(.42+.56*ht),y+h*(.28+.443*ht),z]
      f.patch('stone',3,1,(s,a)=>{
        const r=h*(.0092-a*.005)
        return [mix(base[0],u,a)+sin(TAU*s)*r,mix(base[1],k,a),mix(base[2],v,a)+cos(TAU*s)*r]
      },'#543525')
      for(let j=0;j<2;j++){
        const p=t+j*PI/2
        const w=h*(.26-.098*ht+rng()*.09)
        const d=h*(.12+.116*rng())
        f.patch('leaves',3,small?1:2,(a,b)=>{
          const xx=(a-.5)*w*1.52
          const yy=(b-.5)*d*1.26
          const twist=(b-.5)*w*.35
          return [u+cos(p)*xx+sin(p)*twist,k+yy-h*.3*(a-.5)**2,v+sin(p)*xx-cos(p)*twist]
        },tint)
      }
    }
  }
}
export function court(s){
  const {a,kit,f}=s
  const center=[0,.13,-55]
  const p=ellipse(0,-55,27,14.8)
  disk(f,'stone',88,t=>p(t,0,.128),center,'#505267')
  f.sweep('satin',88,p,[[.12,.012],[.1,.16],[-.48,.173]],platinum)
  f.patch('led',88,1,(t,v)=>p(t,-.42-v*.08,.18),'#e0c9ff')
  for(let i=1;i<8;i++) {
    f.patch('metal',88,1,(t,v)=>p(t,-i*1.7-v*.074,.152),gasket)
  }
  for(let j=-3;j<=3;j++) {
    const x=j*1.42
    a.main.box('chrome',gasket,x,.142,-55,.041,.016,28.8)
    if(Math.abs(j)===3)a.main.box('light','#e8c8a6',x,.16,-55,.066,.019,28.94)
  }
  for(const side of [-1,1]){
    for(const sign of [-1,1]){
      const x=side*18.76,z=-55+sign*4.61
      const r=3.41
      const pot=ellipse(x,z,r,r)
      kit.solid(a,x,z,r*2,r*2,undefined,{circle:true,margin:1.18})
      f.sweep('satin',24,pot,[[-.34,.13],[-.31,.39],[-.056,.46],[0,.53],[0,.73],[-.27,.798],[-.59,.814]],pearl)
      orbitLight(f,pot,24,-.29,.32,.092,'#ffd48e')
      disk(f,'stone',24,t=>pot(t,-.554,.789),[x,.789,z],'#24312c')
      s.tree(x-side*.33,.784,z,6.78+side*.64+sign*.29)
      s.tree(x+side*1.45,.784,z-sign*1.16,3.3)
      s.tree(x-side*1.35,.784,z+sign*1.09,3.82)
      a.detail.cyl('light','#ffcc90',x,.806,z,.41,.048,'pin')
    }
  }
}
