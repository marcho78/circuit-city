import * as T from 'three/webgpu'
import {random,smooth} from '../layout.js'

function swatch(size,name,paint,repeat=false){
  const values=new Uint8ClampedArray(size*size*4)
  const r=random(7234)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let pixel=paint((i+.5)/size,(j+.5)/size,r)
    const k=(j*size+i)*4
    if(typeof pixel==='number')values[k]=values[k+1]=values[k+2]=pixel*255
    else for(let c=0;c<3;c++)values[k+c]=pixel[c]*255
    values[k+3]=255
  }
  const tex=new T.DataTexture(new Uint8Array(values.buffer),size,size,T.RGBAFormat)
  tex.name='Cybercab • '+name
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true
  return tex
}

// Radial tooling follows each spinning cover. Normals are in wheel-local
// coordinates, independent of which side the wheel is mounted on.
function brushed(disc){
  return swatch(512,disc?'Satin hub':'Sidewall',(u,v,r)=>{
    const x=u*2-1,y=v*2-1,d=Math.sqrt(x*x+y*y)
    const a=Math.atan2(y,x)
    if(!disc){
      const flank=smooth(.86,.92,d)*(1-smooth(.945,.995,d))
      const thread=Math.max(0,Math.sin(222*a))**4
      const rings=Math.cos(d*1350)*.054
      return .54+.36*r()+flank*(.17+rings-thread*.21)
    }
    const rim=smooth(.765,.808,d)*(1-smooth(.867,.889,d))
    const cut=smooth(.569,.584,d)*(1-smooth(.591,.608,d))
    const sheen=.084*Math.sin(d*1034)+.04*Math.cos(d*912)
    const light=.8+Math.sin(2*a+.8)*.118+sheen+.076*(r()-.5)+rim*.23-cut*.33-.45*(1-smooth(.032,.14,d))
    return [light,light*.95,light*.913]
  })
}

function hide(){
  return swatch(256,'Perforated leather',(u,v,r)=>{
    const dx=u*23%1-.5,dy=v*23%1-.5
    const d=Math.sqrt(dx*dx+dy*dy)
    return .934-.59*(1-smooth(.036,.133,d))+.088*(r()-.5)
  },true)
}

// Bake the glow of the two reading lamps into the nap of the curved
// headliner. Coordinates follow the interior ceiling in metres so the
// lights stay put through a turn, including when viewed through the glass.
function headliner(){
  return swatch(512,'Reading lamps',(u,v,r)=>{
    const x=u*2.16-1.84,z=Math.abs((v-.5)*1.8)
    const pile=.82+.28*r()
    const soft=(d,range)=>Math.exp(-((d/range)**2))
    const rail=.507-.055*(x+.46)**2
    const a=Math.max(Math.abs(x+.175)-.099,0)
    const bulb=Math.hypot(a,z-rail)
    const hem=Math.abs(z-.389+.19*(x+.34)**2)
    const rear=x+1.106-.518*z*z
    const cove=Math.abs(rear)
    const lip=soft(cove,.013)*.029+.103*soft(cove+.003,.004)
    const pool=.086*soft(bulb,.098)+.047*soft(bulb,.251)
    const wash=soft(rear-.062,.22)*(.031+.053*soft(rear-.029,.071))
    const shade=.022+.015*soft(x+.14,.57)+.016*soft(z-.46,.113)
    const thread=.011*soft(hem,.005)*smooth(-1,-.81,x)
    const graphite=(shade-thread)*pile*(1-.56*soft(bulb,.032))
    const pearl=(lip+wash)*pile*(1-smooth(.272,.482,z))+pool*pile+.849*(1-smooth(.008,.015,bulb))
    return [graphite+pearl,graphite*.945+pearl*.77,graphite*.974+pearl*.54]
  })
}

function carpet(lit){
  return swatch(512,lit?'Footwell wash':'Wool pile',(u,v,r)=>{
    const x=u*2.48-.74,z=Math.abs(v-.5)*1.68
    const pile=.65+r()*.43+.045*Math.sin(731*v+3*r())
    const light=Math.exp(-(((x-.677)/.28)**2+((z-.374)/.293)**2))
    const step=Math.exp(-(((x-.232)/.33)**2+((z-.721)/.088)**2))
    const kick=Math.exp(-(((x-1.318)/.313)**2+((z-.311)/.35)**2))
    const occlusion=(.18+.82*smooth(-.025,.233,x))*(1-smooth(.694,.817,z))*(1-.74*smooth(1.54,1.67,x))
    if(lit)return (light*.506+kick*.31+step*.114)*pile*occlusion
    return pile*occlusion
  })
}

export function surfaces(disposables){
  const maps=new Map()
  function get(key,create){
    if(!maps.has(key)){
      const map=create()
      disposables.push(map);maps.set(key,map)
    }
    return maps.get(key)
  }
  const finished=new Set()
  return (mesh,material)=>{
    const name=material.name
    const geom=mesh.geometry
    if(geom.hasAttribute('color'))material.vertexColors=true
    if(!/^CC_CAB_(Seat|Trim|Carpet|Disc|Tire|Headliner)$/.test(name)||finished.has(geom))return
    finished.add(geom)
    const pos=geom.getAttribute('position'),uv=new Float32Array(pos.count*2)
    const floor=name==='CC_CAB_Carpet'
    const ceiling=name==='CC_CAB_Headliner'
    const wheel=name==='CC_CAB_Disc'||name==='CC_CAB_Tire'
    const trim=name==='CC_CAB_Trim'&&mesh.parent.name==='Cab_Interior'
    const color=geom.getAttribute('color')
    const normal=geom.getAttribute('normal')
    const tint=trim?new T.BufferAttribute(new Float32Array(pos.count*3),3):null
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      if(wheel){
        uv[i*2]=x/.731+.5;uv[i*2+1]=y/.731+.5
      }else if(ceiling){
        uv[i*2]=(x+1.84)/2.16;uv[i*2+1]=z/1.8+.5
      }else if(floor){
        // Carry the pile around the heel board and up the toe panel. A
        // top-down projection stretches the last texel all the way to the dash.
        const rise=Math.max(0,y-.24)
        uv[i*2]=(x+.74+rise*.926)/2.48
        uv[i*2+1]=(z+rise*.27*Math.sign(z)*smooth(.47,.55,Math.abs(z)))/1.68+.5
      }else{
        uv[i*2]=(z+.131*x)/.139;uv[i*2+1]=(y+.937*x)/.139
        if(trim){
          // Semi-aniline seat shoulders and thigh pads share the same mesh as
          // the charcoal seat backs. Retain the baked occlusion at the seam.
          let shade=0
          const side=Math.abs(z)
          if(side>.096&&side<.63&&x>-.425&&x<.413&&y>.333&&y<1.32){
            const face=normal.getX(i)*.90+normal.getY(i)*.28
            const pad=y>.49?face:normal.getY(i)
            const leather=smooth(.33,.47,y)*(1-smooth(.20,.26,Math.abs(side-.36)))
            shade=(.67+6.84*smooth(.064,.876,pad))*leather
          }
          const ao=color?.getX(i)??1
          tint.setXYZ(i,ao*(1+shade),ao*(1+shade*.99),ao*(1+shade*.917))
        }
      }
    }
    geom.setAttribute('uv',new T.BufferAttribute(uv,2))
    if(trim){
      geom.setAttribute('color',tint)
      material.vertexColors=true
    }
    if(wheel){
      material.map=get(name,()=>brushed(name==='CC_CAB_Disc'))
      if(name==='CC_CAB_Disc')material.emissiveMap=material.map
    }else if(ceiling){
      material.emissiveMap=get('lamps',headliner)
    }else if(floor){
      material.map=get('carpet',()=>carpet(false))
      material.emissiveMap=get('wash',()=>carpet(true))
    }else{
      material.map=get(name,()=>name==='CC_CAB_Seat'?hide():
        swatch(128,'Soft grain',(_,__,r)=>.802+.188*r(),true))
    }
  }
}
