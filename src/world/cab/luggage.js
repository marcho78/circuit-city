import * as T from 'three/webgpu'
import {vertexColor} from 'three/tsl'
import {V,PI,TAU} from '../../render/parts.js'
import {Sculpt,tint,sample,interpolate} from '../commuters/portrait/sculpt.js'

// Soft carry-on on the 460 mm shelf behind the front seats. The brass
// fittings, seams, folded base and two handles are part of one mesh.
export function travelBag(root,disposables){
  const s=new Sculpt()
  const rings=[[0,2,2],[1.5,104,193],[6,112,203],[16,117,213],[37,119,213],
    [62,118,215],[107,116,216],[158,118,217],[205,115,219],[228,107,220],
    [247,90,222],[261,63,222],[273,27,221],[275,7,217],[275.4,1,1]]
  const curve=v=>Math.sign(v)*Math.abs(v)**.451
  const leather='#995233',edge='#4a261b',hide='#713620',thread='#ce9362'
  const brass=tint('#ffe2a7',.79)
  const surface=(t,i)=>{
    const [y,w,d]=rings[i],u=curve(Math.cos(t)),v=curve(Math.sin(t))
    const pinch=Math.sin(PI*i/(rings.length-1))*(4*Math.sin(14*u+i*.61)+2.4*Math.cos(2*i-5*t))
    return V(v*(w+pinch),y+Math.sin(i/rings.length*PI)*Math.sin(t*15)*2.1+(i>8?-6.5*(1-u*u):0),u*d)
  }
  s.patch(64,rings.length-1,(u,v,j,i)=>{
    const p=surface(TAU*u,i)
    const crease=.885+.087*Math.sin(v*26+Math.sin(u*68)*1.8)+.05*Math.sin(u*76+v*23)
    const shade=crease*(.29+.83*Math.min(1,v*2.35))*(.85+.21*Math.abs(Math.sin(u*TAU)))
    s.point(p,tint(i<5?hide:leather,shade))
  })
  for(const i of [3,5,12]){
    s.strand(sample(70,u=>surface(u*TAU,i)),i===5?2.7:1.9,i===12?thread:edge,0,5)
  }
  const top=t=>V(0,270+6*t*t,t*216)
  s.strand(sample(44,u=>top(u*2-1)),6,edge,0,7,.69,V(0,1,0))
  s.strand(sample(44,u=>top(u*2-1).add(V(0,4,0))),2.72,brass,0,6)
  s.oval([4,276,-43],[6,5,12],brass)
  s.strand([[0,275,-36],[8,279,-30],[17,277,-25],[41,271,-25]],[1.3,3.6,4,3.51],brass,0,5,.43)
  for(const face of [-1,1]){
    for(const side of [-1,1]){
      const band=sample(10,t=>{
        const y=42+t*186,w=interpolate(rings,y)[0]
        return V(face*(w+2.1),y,side*(86+8*t))
      })
      s.strand(band,14.1,edge,0,8,.31,V(1,0,0))
      for(const z of [-9,9]){
        s.strand(band.map(p=>p.clone().add(V(face*4.1,0,z))),.85,thread,0,3)
      }
      s.oval([face*116,216,side*94],[2.5,4.4,4.4],brass)
      s.strand(sample(14,t=>[face*(107-6*Math.sin(t*TAU)),236+13*Math.sin(t*TAU),side*94+13*Math.cos(t*TAU)]),
        3.44,brass,0,6,.9,V(1,0,0))
    }
    const arc=sample(30,t=>{
      const roll=Math.sin(t*PI)
      return V(face*(101-55*roll),249+111*roll**.86,96*curve(Math.cos(t*PI)))
    })
    s.strand(arc,10.4,edge,0,8,.68,V(1,0,0))
    s.strand(arc.map(p=>p.clone().add(V(face*6,2,0))),1.18,thread,0,4)
  }
  // A slim, stitched front pocket and the two inset press studs.
  const face=y=>interpolate(rings,y)[0]
  s.patch(16,6,(u,v)=>{
    const y=52+v*105,z=(.5-u)*132
    s.point(V(face(y)+7.1+Math.sin(u*PI)*3.5,y,z),tint(leather,.68+v*.62))
  })
  s.strand(sample(14,t=>[face(156)+8.4+Math.sin(t*PI)*3.5,156,66-t*132]),2.6,edge,0,5)
  for(const z of [-48,48])s.oval([face(138)+9,138,z],[2,3.2,3.2],tint('#cf995b',.7))
  const geometry=s.geometry()
  geometry.setAttribute('color',geometry.getAttribute('dye'))
  geometry.deleteAttribute('swatch');geometry.deleteAttribute('dye')
  const material=new T.MeshStandardNodeMaterial({
    name:'Saddle leather',vertexColors:true,metalness:.12,roughness:.585,side:T.DoubleSide,
  })
  material.emissiveNode=vertexColor().rgb.mul(.29)
  const bag=new T.Mesh(geometry,material)
  bag.position.set(-.611,.400,-.036)
  bag.rotation.y=.061
  bag.name='Cab_Shelf_Bag';bag.visible=false;bag.receiveShadow=true
  root.add(bag)
  disposables.push(material,geometry)
  return bag
}
