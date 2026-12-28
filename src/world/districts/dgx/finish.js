import * as T from 'three/webgpu'
import {mat,raw,canvas,texture,group} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {Loft} from './draft.js'

export const C={
  basalt:'#1a262f', shadow:'#101925', black:'#0e161d', charcoal:'#202e38', patina:'#3e5256',
  steel:'#77969a', pale:'#b5bdb7', bone:'#e6e2cf', copper:'#d07846', bronze:'#926648', deep:'#5c463c',
  ivy:'#85c652', leaf:'#9bfa49', acid:'#c2ff7c', amber:'#ffb55c', white:'#fff5df', mint:'#99ded1',
}

// Finely glazed computing floors. Warm occupied workspaces break up the cool server halls.
function facade(){
  const rng=random(109)
  const atlas=canvas(1536,1024,(c,w,h)=>{
    c.fillStyle='#111d26';c.fillRect(0,0,w,h)
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
    for(let floor=0;floor<8;floor++){
      const y=floor*128
      let warmth=0
      for(let i=0;i<24;i++){
        const x=i*64
        if(i%3===0)warmth=rng()
        const k=warmth+rng()*.16
        const wall=k<.57?'#1c3038':k<.72?'#3d5559':k<.91?'#8ebac5':k<1.01?'#f8cf93':'#db9162'
        const g=c.createLinearGradient(0,y,0,y+124)
        g.addColorStop(0,'#10151b');g.addColorStop(.24,wall);g.addColorStop(.67,wall);g.addColorStop(1,'#121c24')
        rect(x+2,y+3,60,111,g)
        rect(x+3,y+15,57,2,'#e9ffff65')
        if(k>.68)rect(x+12,y+21,38,2,'#fffffbbb')
        if(k>.79&&rng()>.42) {
          rect(x+30,y+40,12,50,'#1b272cb0')
          rect(x+35,y+43,3,17,'#eaffe3ad')
        }
        const slats=Math.floor(rng()**2*15)
        for(let j=0;j<slats;j++)rect(x+1,y+3+j*5,62,2,'#0c1820ba')
        if(rng()<.68) {
          rect(x+5,y+90,54,4,'#0c1820b5')
          rect(x+14,y+70,22,14,'#0b1c25bf')
          rect(x+24,y+82,3,9,'#15212dbb')
        }
        rect(x,y+107,64,20,'#111f28')
        rect(x,y+108,64,1.5,'#79918f')
        rect(x+2,y+2,1,104,'#aac1b153')
        if(floor===3 || floor===6){
          for(let j=0;j<5;j++)rect(x+3,y+58+j*5,57,3,'#0f171d')
          if(rng()>.53)rect(x+5,y+85,4,3,'#a5f264')
        }
      }
    }
  })
  const map=texture(atlas,true,4);map.wrapS=map.wrapT=T.RepeatWrapping;map.name='DGX · glazed gantries'
  return mat('DGX · glazed gantries',{map,metal:.56,rough:.18,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.78})
}
export function drawing(area){
  const {root,detail}=area
  const fabric=group(root,'Compute Exchange • buildings')
  const trim=group(detail.root,'Compute Exchange • details')
  const materials={
    shell:mat('DGX · graphite alloy',{metal:.54,rough:.39}),
    trim:mat('DGX · milled titanium',{metal:.78,rough:.30}),
    bronze:mat('DGX · polished copper',{metal:.73,rough:.246}),
    glass:mat('DGX · tourmaline glass',{metal:.63,rough:.129}),
    offices:facade(),
    lamps:raw('DGX · light guides','#fff',1.93),
  }
  const drawing={fabric}
  const groups=[drawing,drawing.fine={}]
  for(const model of groups)for(const kind of Object.keys(materials))model[kind]=new Loft()
  drawing.publish=()=>{
    for(const j of [0,1])for(const [kind,material] of Object.entries(materials)){
      groups[j][kind].publish(j?trim:fabric,material,material.name,!j&&!material.isMeshBasicMaterial)
    }
  }
  return drawing
}
