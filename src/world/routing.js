import * as T from 'three/webgpu'
import {positionWorld,uv,vec3,vec4,float,uniform,texture as tex,mix,smoothstep,sin} from 'three/tsl'
import {PI,TAU,mesh,canvas,texture,raw,mat,shapes,plane,printed,group,Batch} from '../render/parts.js'
import {random,smooth,mod} from './layout.js'

function line(c,pts,w,col) {
  c.lineWidth=w;c.strokeStyle=col;c.beginPath()
  for(let p of pts)c.lineTo(...p)
  c.stroke()
}
function pool(c,x,z,w,d,r,g){
  c.save();c.translate(x,z);c.scale(w,d)
  const grad=c.createRadialGradient(0,0,0,0,0,1)
  const inky=t=>'rgba('+r+','+g+',0,'+t+')'
  for(let [p,k] of [[0,1],[.16,.72],[.39,.32],[.71,.07],[1,0]])grad.addColorStop(p,inky(k))
  c.fillStyle=grad;c.fillRect(-1,-1,2,2)
  c.restore()
}
function makeLightField(area,size) {
  const {b,footprints}=area,{w,d}=b,rng=random(8568+b.seed)
  const map=texture(canvas(size,size,(c,tx,ty)=>{
    c.fillStyle='#000';c.fillRect(0,0,tx,ty)
    c.scale(tx/w,ty/d);c.translate(w/2,d/2)
    c.globalCompositeOperation='lighter'
    // Author two channels for bounced lamplight and the programmable trace.
    for(const f of footprints){
      if(f.w<5.8||f.d<5.2||f.pass)continue
      const x=f.x,z=f.z
      let v=1
      for(const s of [-1,1]){
        if(rng()<.6)v=-1
        const sx=x+v*f.w*.249
        pool(c,sx,z+s*(f.d/2+.8),f.w*.68,9,31,5)
        pool(c,x+s*f.w/2,z,f.circle?f.w*.57:6,f.d*.9,1,29)
        if(!f.circle){
          const q=f.w/2+1.63,o=f.d/2+1.55
          line(c,[[x-q,z-s*o*.7],[x-q,z+s*(o-1.1)],[x-q+1.1,z+s*o],[x-q*.47,z+s*o]],.24,'#04220c')
        }
      }
    }
    const expansion=b.id==='halo'||b.id==='fsd'||b.id==='orbit'
    if(expansion){
      for(const s of [-1,1])for(let i=0;i<3;i++){
        const q=s*(4.3+i*.53)
        const pts=b.id==='orbit'?[[-w/2,-8+q],[-10+q,-8+q],[q,-18+q],[q,-d/2]]
          :b.id==='fsd'?[[104*s,-d/2],[104*s,-8+q],[95*s,1+q],[0,1+q]]
          :[[q,-d/2],[q,-15],[q*2,-10],[q*2,10],[q,15],[q,d/2]]
        line(c,pts,i===0?.23:.16,i===0?'#822c00':'#007c56')
      }
    }
    // Parallel bundles, routed at 45 degrees around the transit corridors.
    if(!expansion)for(const s of [-1,1]){
      const a=s*w*.5
      for(const u of [-1,1]){
        for(const [i,v] of [3.93,4.53,5.13,5.73,6.33].entries()){
          const x=s*(50+v*.42)
          const pts=[[s*2,u*v],[x,u*v],[x+s*9,u*(v+9)],[a,u*(v+9)]]
          line(c,pts,.68,i%3===0?'#241100':'#001411')
          line(c,pts,i%3===0?.32:.21,i%3===0?'#932211':'#004d42')
        }
        for(let j=0;j<4;j++){
          const x=s*(3.9+j*.62),h=u*(21+1.6*j)
          const pts=[[x,u*4],[x,h],[x+12*s,h+12*u],[x+12*s,u*d/2]]
          line(c,pts,j===1?.38:.28,j%2?'#0f8965':'#462200')
        }
        for(let j=0;j<4;j++){
          const x=s*(97.4+j*.54),h=u*(37+1.36*j)
          const pts=[[x,u*4],[x,h],[x-8*s,h+8*u],[x-8*s,u*d/2]]
          line(c,pts,.33,j%2?'#671f00':'#045324')
        }
      }
      pool(c,0,s*2,57,5,57,10)
      for(let x=-w/2+4;x<w/2;x+=17){
        pool(c,x,44+s*3.7,8,6,87,9)
        pool(c,x,-17+s*3.7,7,6,5,56)
      }
      for(let z=-d/2;z<d/2;z+=14)pool(c,s*104,z,9,6,21,23)
      for(const z of [-17,44]){
        line(c,[[-w/2,z+s*3.84],[w/2,z+s*3.84]],.24,'#486553')
      }
    }
    for(const {x,z,col} of area.lamps||[])pool(c,x,z,6,6,col?6:127,col?142:27)
    for(const f of footprints){
      c.fillStyle='rgba(0,0,0,0.55)';c.globalCompositeOperation='source-over'
      c.fillRect(f.x-f.w*.5,f.z-f.d*.5,f.w,f.d)
    }
  }),false,4)
  map.name='Lamp map '+b.id
  return map
}
export function addRouting(world,a,base){
  const {b}=a
  const m=new T.MeshBasicNodeMaterial({name:'Track light '+b.id,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const size=world.quality==='low'?768:world.quality==='medium'?1024:1536
  const map=makeLightField(a,size),field=tex(map,uv())
  const time=world.signalTime??=uniform(0),wave=world.wave
  const distance=positionWorld.sub(wave.origin).length()
  const offset=wave.radius.sub(distance),fade=smoothstep(float(-2),float(2),offset)
  const front=float(1).sub(smoothstep(0,4,offset.abs()))
  const fixed=vec3(new T.Color(b.light))
  const accent=b.id==='om'?mix(wave.previous,wave.next,fade):mix(fixed,mix(fixed,wave.next,.6),fade)
  const secondary=mix(wave.back,wave.amber,fade)
  const local=positionWorld.xz.sub(new T.Vector2(b.x,b.z))
  const phase=local.x.abs().add(local.y.abs()).mul(.107).sub(time.mul(2.1))
  const pulse=smoothstep(.931,1,sin(phase))
  const lit=secondary.mul(field.r).add(accent.mul(field.g))
  const hue=lit.mul(front.mul(7).add(pulse.mul(1.87)).add(.76))
  const impact=accent.mul(front.mul(.236))
  if(b.id==='om'){
    world.ignition=uniform(-90)
    const rim=local.sub(new T.Vector2(0,-39)).length().sub(world.ignition).abs()
    const power=float(1).sub(smoothstep(0,24,rim))
    m.colorNode=hue.add(impact).add(lit.mul(power.mul(7.1)))
  }else m.colorNode=hue.add(impact)
  const o=mesh(a.root,base.geometry,m,0,.026,0,false)
  o.renderOrder=-1
  m.userData.maskMap=map
  a.radiance=o
}
