import * as T from 'three/webgpu'
import {canvas,mat,texture,PI,TAU} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {roundedPlan,markRound,disk,inscription,shift,lerp3,orbitLight,pearl,platinum,silver,gold,ink,violet,lamp} from './fabric.js'
const {sin,cos}=Math

// An alternating frit of dark, warm and cool studio windows. Each bay
// shares the same cove, drawn at the same depth behind the steel reveal.
function studioGlass() {
  const rng=random(9731),n=16,h=8
  const c=canvas(1536,1024,(ctx,w,height)=>{
    const fill=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
    fill(0,0,w,height,'#0f172b')
    for(let j=0;j<h;j++)for(let i=0;i<n;i++){
      const p=rng()
      const dark=p<.43
      const warm=p>.69
      const col=dark?'#324369':p<.69?'#7992b1':p>.85?'#ffcb8b':'#bf8360'
      ctx.save();ctx.translate(i*96,j*128)
      const g=ctx.createLinearGradient(0,6,0,122)
      g.addColorStop(0,'#141f35');g.addColorStop(.18,col);g.addColorStop(.46,col);g.addColorStop(1,'#172639')
      fill(2,5,92,109,g)
      for(const x of [2,48]) {
        fill(x,4,2.3,113,'#1a243a')
        fill(x+2.5,5,1.1,102,'#e8ecfa94')
        fill(x+4,5,5,102,'#1a203047')
        const count=Math.floor(rng()**3*21)
        for(let k=0;k<count;k++)fill(x+3,14+k*4,42,2.6,'#2223367d')
        if(rng()>.39) {
          fill(x+11,66,28,3,'#221c2cb0')
          fill(x+14,69,4,35,'#141c2caa');fill(x+34,69,2,35,'#141c2c99')
          if(rng()>.45){
            fill(x+16,49,17,12,warm?'#37283d9a':'#0a182b8a')
            fill(x+22,61,3,5,'#18253e98')
          }
        }
      }
      if(!dark)fill(8,17,78,2.6,warm?'#fff4dc':'#ceefffbe')
      fill(2,91,94,22,'#090e1b77')
      fill(0,96,96,2,'#d3ddf344')
      fill(0,115,96,5,'#8194ba')
      fill(0,121,96,2.2,'#364067')
      ctx.restore()
    }
  })
  const map=texture(c,true,6)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return mat('Unified memory studios',{map,rough:.145,metal:.53,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.66})
}

function lobby(s,x,z,sign) {
  const {f,a}=s
  const plinth=roundedPlan(x,z,19.6,34.8,6.8)
  markRound(s,x,z,19.6,34.8,6.8,sign<0?'UM-01':'UM-02')
  f.patch('glass',40,1,(t,v)=>plinth(t,0,.18+v*5.31),'#7098c4')
  f.patch('window',40,1,(t,v)=>plinth(t,-3.08,.16+v*5.31),pearl,(t,v)=>[t*2,(v+(sign<0?1:2))*.25])
  f.sweep('satin',40,plinth,[[.07,0],[.086,.33],[-.09,.39],[-3.15,.4]],silver)
  orbitLight(f,plinth,40,.092,.096,.072,lamp)
  for(let i=0;i<48;i++){
    const t=i/48
    const [u,,v]=plinth(t,.025,0)
    const wide=i%6===0
    a.main.box('chrome',wide?platinum:silver,u,2.74,v,wide?.19:.082,5.34,wide?.19:.082)
    if(i%2===0){
      const [xx,,zz]=plinth(t,-.86,0)
      a.detail.box('copper',gold,xx,2.83,zz,.271,5.08,.271)
      if(i%4===0)a.detail.box('light',lamp,xx+.096*Math.sign(xx-x),2.83,zz+.096*Math.sign(zz-z),.122,5.08,.122)
    }
  }
  // Architectural bus bars turn into large, gilded electrical contacts.
  for(const dir of [-1,1]) {
    for(let k=-3;k<=3;k++){
      const u=x+dir*10.24,v=z+k*2.57
      const box=(key,col,y,w,h,d,offset=0)=>a.main.box(key,col,u+dir*offset,y,v,w,h,d)
      box('chip',ink,.43,1.47,.85,1.23,.37)
      box('copper',gold,2.65,.48,5.18,.95)
      box('copper',gold,.25,1.99,.45,.95,.73)
      box('copper',gold,4.88,1.74,.64,.95,.77)
      a.detail.box('light',violet,u+dir*.26,2.69,v,.054,3.12,.081)
      s.kit.solid(a,u+dir*.63,v,1.89,1.2,undefined,{margin:.42})
    }
  }
  const name=inscription(s,896,152,(c,w,h)=>{
    c.fillStyle='#132137';c.fillRect(0,0,w,h)
    c.fillStyle=violet;c.font='500 52px "IBM Plex Mono",monospace'
    c.fillText(sign<0?'UM 01':'UM 02',119,79)
    c.fillRect(238,22,2,108)
    c.font='600 59px "Space Grotesk",sans-serif';c.fillStyle=pearl
    c.fillText(sign<0?'Memory Archive':'Memory Studios',561,74,590)
  })
  for(const dir of [-1,1]){
    const front=z+dir*17.74
    a.main.round('chip',ink,x,3.45,front,7.54,1.42,.43)
    f.patch('type',1,1,(u,v)=>[x+dir*(u-.5)*7.2,2.84+v*1.22,front+dir*.221],pearl,name)
    for(let i of [-1,1]){
      const xx=x+i*1.54
      a.detail.box('chrome',platinum,xx,1.63,front,.093,2.64,.116)
      a.detail.box('copper',gold,x+i*.16,1.49,front,.052,.88,.057)
      a.detail.box('glass','#283a4d',x+i*.761,1.62,front-dir*.105,1.494,2.49,.086)
    }
  }
  return plinth
}

function hall(s,sign){
  const x=sign*69.75,z=sign<0?-50.8:-55.24
  const {f,near,a}=s
  const floors=sign<0?7:9,height=floors*3.14,n=48
  const foot=lobby(s,x,z,sign)
  // Tapered, twisting ceramic vanes shadow a stack of continuous galleries.
  // The two memory banks turn away from one another as they rise.
  const tower=(t,v,d=0,y=0)=>{
    const p=TAU*t,theta=sign*(.035+.34*v**1.48)
    const sail=.41*sin(PI*v)-.32*v*v
    const u=sin(p),w=cos(p)
    const rx=11.21+2.96*sail+d,rz=18.54+.64*sin(PI*v)-2.96*v*v+d
    const a=rx*u*(1+.39*w*w),b=rz*w*(1+.272*u*u)
    const arch=(-5.32*w+3.51*sign*u+1.28*sin(2*p))*v*v
    return [x+a*cos(theta)+b*sin(theta)+sign*(4.28*v*v-1.32*sin(PI*v)),5.45+y+height*v+arch,z+b*cos(theta)-a*sin(theta)-1.72*v*v]
  }
  const lip=(t,d,y)=>tower(t,0,d,y)
  f.sweep('satin',n,lip,[[-1.23,-.53],[.77,-.44],[1.4,-.14],[1.56,.35],[1.26,.56],[-.21,.73]],pearl)
  orbitLight(f,lip,n,1.573,.154,.104,violet)
  // A ring of timber and brass above the glazed entrance.
  f.patch('wood',n,1,(t,v)=>lerp3(foot(t,-3.31,5.05),lip(t,1.13,-.31),v),pearl,(t,v)=>[t*40,v*2])
  f.patch('studios',n,floors,(t,v)=>tower(t,v),pearl,(t,v)=>[t*2.5,(v*floors+(sign<0?0:4))/8])
  for(let j=1;j<=floors;j++){
    const plate=(t,d,y)=>tower(t,j/floors,d,y)
    if(j===floors) {
      f.sweep('satin',n,plate,[[-.18,-.57],[1.03,-.53],[1.34,-.28],[1.46,.31],[1.21,.57],[.6,.73],[-1.61,.82]],pearl)
      orbitLight(f,plate,n,1.484,.061,.124,violet)
      const center=[x+sign*4.28,5.45+height+1.58,z-1.72]
      const sky=(t,r)=>lerp3(plate(t,-1.5,.8),center,r)
      disk(f,'pane',n,t=>sky(t,0),center,'#26365d')
      for(let k=0;k<4;k++) {
        f.patch('metal',n,1,(t,v)=>shift(sky(t,.085+.182*k+.021*v),0,.05,0),silver)
      }
      for(let i=0;i<24;i++){
        const t=i/24
        a.main.beam('chrome',platinum,shift(sky(t,0),0,.082,0),shift(sky(t,.73),0,.082,0),.117,.113)
      }
      f.patch('led',n,1,(t,v)=>shift(sky(t,.674+.043*v),0,.044,0),lamp)
    }else{
      const d=j%3===0?.79:.49
      f.sweep('satin',n,plate,[[-.11,-.129],[d,-.098],[d+.01,.14],[-.07,.176]],j%3===0?pearl:platinum)
      if(j%3===0)orbitLight(near,plate,n,d+.019,-.067,.048,'#e3c3a5')
    }
  }
  // Gently cambered, flared profiles read vertically as heat sink vanes and
  // turn into luminous fins around the stepped glass edge at the crown.
  for(let j=0;j<24;j++) {
    const base=j/24,wide=j%3===1
    const vane=(u,v,d=0)=>{
      const t=base+(u-.5)*(wide?.02:.007)+sign*.027*v
      return tower(t,v,d*(1+.38*sin(PI*v)))
    }
    const h=wide?1.48:.95
    f.patch('satin',1,floors,(u,v)=>vane(u,v,h),wide?pearl:silver)
    for(const u of [0,1]){
      f.patch('metal',1,floors,(t,v)=>vane(u,v,t*h),wide?platinum:'#859cb5',null,u===1)
    }
    if(wide)near.patch('led',1,floors,(t,v)=>vane(.061+.073*t,v,h+.023),lamp)
  }
}

export function memory(s){
  s.f.finishes.studios=studioGlass()
  hall(s,-1)
  hall(s,1)
}
