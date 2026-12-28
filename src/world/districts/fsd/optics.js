import * as T from 'three/webgpu'
import {group,mat,PI,TAU,raw,texture,canvas,plane} from '../../../render/parts.js'
import {Loft,C,span} from './atelier.js'

// The blade tips travel in from the rim while the outer collar turns.
// Each lens draws its entire iris as one instance batch.
function iris(site,x,y,z,yaw,pitch,r,hand){
  const carrier=group(site.d.root,'Aperture spindle',x,y,z)
  carrier.rotation.set(pitch,yaw,0,'YXZ')
  const count=11,blade=new Loft(),closed=[]
  function surface(a,b,h,col){
    const rows=span(10,t=>{
      const q=.485+t*.515
      const u=(1-t)*1.12
      const point=(w,stop)=>{
        const radius=r*(q-stop*.376*(1-t))
        const angle=w+u+stop*(1-t)*.49
        return [radius*Math.cos(angle),radius*Math.sin(angle),h+.042*t]
      }
      closed.push(...point(a,1),...point(b,1))
      return [point(a,0),point(b,0)]
    })
    blade.sheet(rows,col)
  }
  surface(-.08,.035,.008,C.steel)
  surface(.035,.12,.005,C.rim)
  surface(.12,.72,0,C.smoke)
  surface(.72,.84,-.003,C.night)
  const geometry=new T.BufferGeometry()
  geometry.setIndex(blade.idx)
  geometry.setAttribute('position',new T.Float32BufferAttribute(blade.pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(blade.colors,3))
  geometry.computeVertexNormals()
  const m=mat('Optical iris',{rough:.288,metal:.69,side:T.DoubleSide,vertexColors:true})
  const blades=new T.InstancedMesh(geometry,m,count)
  blades.name='Pivoting diaphragm'
  const obj=new T.Object3D()
  carrier.add(blades)
  for(let i=0;i<count;i++){
    obj.position.z=.006*i
    obj.rotation.z=TAU*i/count
    obj.updateMatrix();blades.setMatrixAt(i,obj.matrix)
  }
  const pos=geometry.attributes.position
  pos.setUsage(T.DynamicDrawUsage)
  function animate(time,t,load,shutter,phase){
    carrier.rotation.z=hand*(phase+.083*Math.sin(time*.54))
    const iris=.899*shutter+.063*load+.032*(Math.sin(time*.76)+1)
    for(let i=0;i<blade.pos.length;i++)pos.array[i]=blade.pos[i]*(1-iris)+closed[i]*iris
    pos.needsUpdate=true
  }
  // A rotating calibration reticle becomes visible during the scan.
  const artwork=canvas(512,512,c=>{
    c.translate(256,256)
    c.lineWidth=2;c.strokeStyle='#f5faff'
    for(let i=0;i<4;i++){
      c.beginPath();c.arc(0,0,166,.22,.79);c.stroke()
      c.fillStyle='#88aacd';c.fillRect(-1,-151,2,19)
      c.fillStyle='#e2f5ff';c.fillRect(-1,-111,2,8)
      for(let j=0;j<8;j++)c.fillRect(j*6-19,-203,2,j%3?5:11)
      c.rotate(PI/2)
    }
    for(let i=0;i<64;i++){
      const t=i*.023
      c.lineWidth=i*.082;c.globalAlpha=i/64
      c.beginPath();c.arc(0,0,213,t,t+.029);c.stroke()
      c.beginPath();c.arc(0,0,122,t+PI,t+PI+.029);c.stroke()
    }
  })
  const optic=raw('Optical calibration',hand<0?C.sun:C.ice,1.65,{transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,map:texture(artwork,true,2)})
  const reticle=plane(carrier,optic,0,0,r*.252,r*1.88,r*1.88)
  reticle.renderOrder=2
  site.signal.updates.push((time,t,load,shutter,phase)=>{
    reticle.visible=load>.0001
    optic.opacity=load*.61
    reticle.rotation.z=hand*(phase*1.22+.7)
  })
  animate(0,-2,0,0,0)
  blades.boundingSphere=new T.Sphere(new T.Vector3(),r*1.42)
  site.signal.updates.push(animate)
}

export function lens(site,origin,r,angle,pitch,hand,hero=false){
  const {d,signal}=site
  const [x,y,z]=origin,c=Math.cos(angle),s=Math.sin(angle),a=Math.cos(pitch),b=Math.sin(pitch)
  const at=(u,v,w)=>{
    const h=v*b+w*a
    return [x+r*(u*c+h*s),y+r*(v*a-w*b),z+r*(h*c-u*s)]
  }
  const polar=(q,t,h)=>at(q*Math.cos(t),q*Math.sin(t),h)
  const n=hero?84:44
  const ring=(q,h,count=n)=>span(count,t=>polar(q,t*TAU,h))
  const section=(part,ink,...p)=>part.sheet(p.map(([q,h])=>ring(q,h)),ink)
  const black=(q,h,ink)=>d.enamel.cap(ring(q,h),ink)
  section(d.hull,C.night,[1.186,-.83],[1.186,-.287],[1.137,-.19],[1.137,-.12])
  section(d.frame,C.rim,[1.18,-.39],[1.247,-.321],[1.247,-.216],[1.211,-.144],[1.16,-.123])
  section(d.copper,C.gold,[1.239,-.222],[1.251,-.19],[1.227,-.154])
  section(d.hull,C.shadow,[1.176,-.174],[1.228,-.106],[1.228,-.038],[1.206,.033],[1.13,.033])
  section(d.frame,C.pale,[1.218,-.039],[1.23,-.013],[1.221,.038],[1.192,.066],[1.166,.066])
  section(d.copper,C.bronze,[1.166,.066],[1.153,.052],[1.153,.018],[1.12,.018])
  section(d.hull,C.ink,[1.13,.031],[1.053,.031],[1.024,-.042],[1.018,-.13],[.94,-.13])
  section(d.lamps,hero&&hand<0?C.sun:C.ice,[1.063,.04],[1.048,.04])
  section(d.frame,C.rim,[1.021,-.062],[1.017,-.073],[.96,-.079])
  section(d.copper,C.gold,[.988,-.069],[.979,-.069])
  const warm=hero&&hand<0
  black(1.186,-.83,C.night)
  black(.967,-.236,C.night)
  section(d.lamps,warm?C.hot:C.blue,[.431,-.227],[.411,-.227])
  section(d.lamps,warm?C.sun:C.ice,[.407,-.218],[.399,-.218])
  black(.366,-.223,'#032442')
  black(.325,-.216,'#020913')
  if(hero){
    iris(site,...at(0,0,-.178),angle,pitch,r*.938,hand)
  }else{
    for(let j=0;j<9;j++){
      const start=j*TAU/9
      d.frame.sheet(span(7,t=>{
        const q=.45+t*.52,theta=start-t*.91
        return [polar(q,theta,-.161),polar(q,theta+.659,-.118)]
      }),j%2?C.rim:C.smoke)
    }
  }
  const count=hero?76:38
  for(let j=0;j<count;j++){
    const angle=j*TAU/count,width=j%4===0?.011:.005
    const tick=(t,lo,hi,h)=>[polar(lo,t,h),polar(hi,t,h)]
    const lo=j%4?1.105:1.08
    const rows=[-width,width].map(t=>tick(t+angle,lo,1.137,.042))
    const layer=hero?d:d.fine
    if(j%4===0)layer.lamps.sheet(rows,j%8===0?C.amber:C.lamp)
    else layer.frame.sheet(rows,C.pale)
    if(j%2===0){
      const h=[-.351,-.307,-.218]
      d.fine.frame.sheet(h.map(depth=>[-.017,.017].map(t=>polar(1.253,t+angle,depth))),j%4===0?C.gold:C.steel)
    }
  }
  for(let j=0;j<4;j++){
    const angle=j*PI/2+.064
    const band=span(hero?23:12,t=>{
      const a=angle+t*(PI*.5-.128)
      return [polar(1.151,a,.068),polar(1.191,a,.068)]
    })
    signal.line(band,j%2?C.amber:C.ice,1.22+j*.16,1.89+j*.16,.87)
  }
  // Two polished menisci ahead of the iris give a genuine moving highlight.
  const coating=hero&&hand<0?d.citrine:d.glass
  const start=coating.pos.length/3
  const glass=span(hero?12:7,t=>{
    const q=.001+.959*t
    return ring(q,.024+.205*(1-t*t))
  })
  coating.sheet(glass,'#ffffff')
  for(let i=0;i<glass.length;i++)for(let j=0;j<=n;j++){
    const q=.499*i/(glass.length-1),t=j*TAU/n,offset=2*(start+i*(n+1)+j)
    coating.uv[offset]=.5+q*Math.cos(t)
    coating.uv[offset+1]=.5+q*Math.sin(t)
  }
  section(d.frame,C.steel,[.977,.021],[.953,.031],[.948,.018])
  return {at,polar}
}
