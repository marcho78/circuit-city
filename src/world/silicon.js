import * as T from 'three/webgpu'
import {Batch,canvas,group,mesh,texture} from '../render/parts.js'
import {random,smooth,clamp} from './layout.js'

// The architectural model and the hardware package share a footprint. At
// board scale the socket, leads, die, and laser mark cover the roof. On the
// way down the buildings lift out of their sockets, exposing the streets.
const heightRatio=.085
const supported=new Set(['cpu','gpu','soc','controller','chip','storage','memory','sensor','clock','power','switch'])
export function packageFor(b,c){
  if(!supported.has(c.kind)||Math.min(c.w,c.d)<5.6)return null
  if(c.mark==='COIL'||c.mark==='PV')return null
  const silicon=['cpu','gpu','soc'].includes(c.kind)
  const scale=b.id==='om'&&c.kind==='cpu'?1.132:1.01
  return {x:b.x+c.x,z:b.z+c.z,w:c.w*scale,d:c.d*scale,silicon,
    h:Math.max(1.55,c.height*heightRatio+.66),id:c.id,mark:c.mark,kind:c.kind,board:b.id}
}

function packageArt(batch,q,marks){
  const {x,z,w,d,h,silicon,kind}=q
  const s=Math.min(w,d),power=kind==='power'
  const land=silicon?'#236952':power?'#535157':'#161b23'
  const pin=Math.min(1.13,s*.07)
  // A moulded package has a fine parting line around the mid-body and
  // a step in the lid. The green carrier is visible around processor dies.
  batch.round('rubber','#090e15',x,h*.45,z,w+.32,h*.9,d+.32)
  batch.round('structure',land,x,h*.60,z,w,h*.79,d)
  batch.round('chip',silicon?'#237259':'#29313b',x,h-.07,z,w-.53,.29,d-.53)
  const silver='#f3dcc0',gold='#f2b856'
  for(const vertical of [false,true]){
    const length=vertical?d:w,breadth=vertical?w:d
    if(length<breadth*.56&&!silicon)continue
    const count=clamp(Math.floor((length-1.82)/(silicon?1.41:pin*1.67)),4,28)
    for(const sign of [-1,1]){
      for(let i=0;i<count;i++){
        const a=((i+.5)/count-.5)*(length-2.1)
        const place=(offset,y,l,depth,thick,col,metal='chrome')=>{
          const r=sign*(breadth*.5+offset)
          batch.box(metal,col,x+(vertical?r:a),y,z+(vertical?a:r),vertical?depth:l,thick,vertical?l:depth)
        }
        if(silicon){
          // Decoupling capacitors and their plated end caps on the carrier.
          if(i===0||i===count-1)continue
          place(-1.24,h+.18,.79,1.37,.24,gold,'copper')
          place(-1.24,h+.27,.75,.84,.33,'#b7ab96','structure')
        }else{
          // Gull-wing leads soldered to individual pads. A dark space
          // between every pair keeps the pin comb legible at a distance.
          place(.78,.178,pin*1.29,2.24,.32,gold,'copper')
          place(.69,h*.30,pin*.94,1.76,.29,silver)
          place(1.31,h*.16,pin*.98,.39,h*.31,silver)
        }
      }
    }
  }
  const y=h+.14
  if(silicon){
    const w1=w-4.3,d1=d-4.3
    batch.round('chrome','#c5af83',x,y+.18,z,w1,.53,d1)
    batch.round('chip','#151e29',x,y+.53,z,w1-.95,.36,d1-.95)
    const dark=kind==='gpu'||kind==='soc'
    const w2=w1-2,d2=d1-2
    batch.round('chrome',dark?'#647b96':'#e0e3dd',x,y+.74,z,w2,.44,d2)
    batch.round('structure',dark?'#253452':'#bbbcb0',x,y+.965,z,w2-.52,.14,d2-.52)
    batch.cyl('copper','#fff085',x-w*.5+1.41,y+.1,z-d*.5+1.41,.76,.27)
    marks.push({...q,w:w2-.69,d:d2-.69,y:y+1.08,black:!dark})
  }else{
    batch.cyl('rubber','#091118',x-w*.5+1.67,y-.03,z-d*.5+1.67,Math.min(.88,s*.059),.13)
    batch.cyl('chrome','#aeaca3',x-w*.5+1.67,y+.06,z-d*.5+1.67,Math.min(.54,s*.04),.09)
    marks.push({...q,w:w-.9,d:d-.9,y})
  }
}

function laserMarks(parent,marks){
  const cols=8,rows=Math.ceil(marks.length/cols),positions=[],uv=[],indices=[]
  const width=224,height=145
  const map=texture(canvas(cols*width,rows*height,g=>{
    const rng=random(741)
    for(const [i,q] of marks.entries()){
      const col=i%cols,row=Math.floor(i/cols),tall=q.d>q.w*1.14
      const long=tall?q.d:q.w,short=tall?q.w:q.d
      const w=Math.min(long*.91,short*1.79),d=w*height/width
      const k=i*4
      for(const [u,v] of [[0,1],[1,1],[1,0],[0,0]]){
        const du=(u-.5)*w,dv=(v-.5)*d
        positions.push(q.x+(tall?dv:du),q.y,q.z+(tall?-du:dv))
        uv.push((col+u)/cols,1-(row+v)/rows)
      }
      indices.push(k,k+1,k+2,k,k+2,k+3)
      g.save();g.translate(col*width,row*height)
      g.fillStyle=q.black?'#20282a':q.silicon?'#e7f5eb':'#c6cec8'
      g.textAlign='left';g.textBaseline='alphabetic'
      g.font='bold 19px "IBM Plex Mono",monospace'
      g.fillText('CC   /   '+q.id,18,32,184)
      g.font='800 64px "Barlow Condensed", sans-serif'
      g.fillText(q.mark,17,93,190)
      g.fillRect(18,104,184,2.7)
      for(let j=18;j<96;){
        const bar=2+Math.floor(rng()*4)
        g.fillRect(j,115,bar,14);j+=bar+2+Math.floor(rng()*2)
      }
      g.font='600 16px "IBM Plex Mono",monospace'
      g.fillText(q.board.toUpperCase()+' '+(23351+i),108,129,94)
      g.restore()
    }
  }),true,4)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  const o=mesh(parent,geo,m,0,0,0,false)
  o.name='Laser package markings'
  return o
}

export function hardwareWeight(y){
  return smooth(90,296,y)
}

export function assembleHardware(world){
  const housing=group(world.scene,'Motherboard packages')
  const batch=new Batch(housing,world.m,'Sockets & contacts')
  const marks=[]
  for(const a of world.islands)for(const part of a.parts){
    const q=packageFor(a.b,part)
    if(q)packageArt(batch,q,marks)
  }
  batch.flush()
  const print=laserMarks(housing,marks)
  housing.visible=false
  let last=0
  return ()=>{
    const amount=world.inspecting||world.hardwareEnabled===false?0:hardwareWeight(world.camera.position.y)
    // Package labels give way to the skyline during the reveal. Keep the
    // permanent roof references available on free flights and in Board view.
    const ink=world.arriving?smooth(.68,.99,amount):1
    const lid=smooth(.42,.55,amount)
    for(const a of world.islands)if(a.legendStrength){
      a.legendStrength.value=ink
      a.lidStrength.value=lid
    }
    if(amount===last&&!amount)return
    const lift=1-(1-heightRatio)*amount
    for(const a of world.islands){
      a.root.scale.y=lift
      a.radiance.material.opacity=1-amount*.81
    }
    for(const tram of world.trains){
      tram.root.scale.y=lift
      tram.root.position.y*=lift
    }
    const detail=smooth(.55,1,amount)
    housing.visible=detail>0
    housing.position.y=-3.8*(1-detail)**2
    print.material.opacity=smooth(.82,.99,amount)
    housing.scale.y=Math.max(.005,detail)
    world.hardware=amount
    last=amount
  }
}
