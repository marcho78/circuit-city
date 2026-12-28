import * as T from 'three/webgpu'
import {attribute,cameraPosition,positionWorld,smoothstep,uniform,max,texture as sampler} from 'three/tsl'
import {canvas,mesh,texture} from '../render/parts.js'
import {packageFor} from './silicon.js'
import {components as laptop} from './omarchy/registry.js'
import {components as workstation} from './districts/win/registry.js'
import {components as silicon} from './districts/mac/registry.js'
import {components as compute} from './districts/dgx/registry.js'
import {components as halo} from './districts/halo/registry.js'
import {components as fsd} from './districts/fsd/registry.js'
import {components as orbit} from './districts/orbit/registry.js'

export const chipKinds={
  cpu:'CPU',gpu:'GPU',soc:'SoC',memory:'RAM',storage:'NAND',controller:'CTRL',power:'VRM',
  chip:'IC',switch:'SW',slot:'BUS',port:'I/O',fan:'FAN',heatsink:'HEAT',battery:'BAT',
  capacitor:'CAP',clock:'CLK',sensor:'SENSE',connector:'LINK'
}
export function catalog(a){
  const registry={om:laptop,win:workstation,mac:silicon,dgx:compute,halo,fsd,orbit}
  return registry[a.b.id](a).map(c=>({...c,mark:legend(c)})).sort((a,b)=>a.priority-b.priority)
}
function legend(c){
  const name=c.name.toLowerCase()
  if(c.mark)return c.mark
  if(name.includes('fsd'))return 'FSD'
  if(name.includes('halo')||name.includes('ryzen'))return 'HALO'
  if(name.includes('inductor'))return 'COIL'
  if(c.kind==='gpu'&&name.includes('h100'))return 'H100'
  if(name.includes('display'))return 'DISP'
  if(name.includes('usb'))return 'USB'
  if(name.includes('via'))return 'VIA'
  if(name.includes('heat pipe'))return 'PIPE'
  if(name.includes('image processor'))return 'ISP'
  if(name.includes('bus connector'))return 'BUS'
  if(name.includes('audio'))return 'AUDIO'
  if(name.includes('wi-fi'))return 'WI-FI'
  if(name.includes('dimm'))return 'DIMM'
  if(name.includes('cache'))return 'CACHE'
  if(name.includes('nvlink'))return 'LINK'
  if(name.includes('pci'))return 'PCIe'
  if(name.includes('resistor'))return 'RES'
  if(name.includes('ssd'))return 'SSD'
  return chipKinds[c.kind]||'IC'
}

// A single texture atlas on the horizontal crown planes. At oblique angles the
// markings fade out, leaving the glass, cooling hardware and street signs clear.
export function markRoofs(a){
  a.parts=catalog(a)
  const parts=a.parts.filter(c=>Math.min(c.w,c.d)>2.75&&!['fan','capacitor'].includes(c.kind))
  if(!parts.length)return
  const rows=Math.ceil(parts.length/8),positions=[],uvs=[],indices=[],span=[],underLid=[]
  const map=texture(canvas(1536,rows*84,ctx=>{
    for(const [i,c] of parts.entries()){
      const col=i%8,row=Math.floor(i/8),px=col*192,py=row*84
      ctx.save();ctx.translate(px,py)
      ctx.beginPath();ctx.roundRect(3,3,186,78,8);ctx.fillStyle='#0c141af1';ctx.fill()
      ctx.strokeStyle='#bcc7ca88';ctx.lineWidth=1.8;ctx.stroke()
      ctx.fillStyle=a.b.light;ctx.beginPath();ctx.arc(16,15,4.5,0,Math.PI*2);ctx.fill()
      ctx.fillRect(13,29,4,36)
      ctx.fillStyle='#f8f1de';ctx.font='800 51px "Barlow Condensed",sans-serif'
      ctx.textBaseline='middle';ctx.textAlign='center'
      ctx.fillText(c.mark,100,29,144)
      ctx.font='500 21px "IBM Plex Mono",monospace';ctx.fillStyle='#d6dedc'
      ctx.fillText(c.id,100,64,147)
      ctx.restore()
      const tall=c.d>1.75*c.w
      const length=tall?c.d:c.w,breadth=tall?c.w:c.d
      const w=Math.min(length*(c.roofScale||.71),breadth*1.59,19)
      const angle=(tall?Math.PI/2:0)+(c.angle||0)
      const x=c.x+(c.dx||0),z=c.z+(c.dz||0),y=(c.printHeight??c.height)+.08
      const u=Math.cos(angle),v=Math.sin(angle)
      // The picker uses the same rectangle and bearing as the printed mesh.
      c.print={w,d:w*84/192,y,cos:u,sin:v}
      const j=positions.length/3,packaged=packageFor(a.b,c)?1:0
      for(const [r,s] of [[0,1],[1,1],[1,0],[0,0]]){
        const dx=w*(r-.5),dz=c.print.d*(s-.5)
        positions.push(x+dx*u+dz*v,y,z+dz*u-dx*v)
        uvs.push((col+r)/8,1-(row+s)/rows)
        span.push(w)
        underLid.push(packaged)
      }
      indices.push(j,j+1,j+2,j,j+2,j+3)
    }
  }),true,4)
  map.name=a.b.id+' • roof legends'
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  geo.setAttribute('printSize',new T.Float32BufferAttribute(span,1))
  geo.setAttribute('underLid',new T.Float32BufferAttribute(underLid,1))
  geo.setIndex(indices)
  const m=new T.MeshBasicNodeMaterial({name:'Silkscreen • '+a.b.id,transparent:true,depthWrite:false})
  const ray=cameraPosition.sub(positionWorld)
  const pitch=smoothstep(.704,.943,ray.normalize().y)
  const size=attribute('printSize','float').div(ray.length())
  const ink=sampler(map)
  a.inspection=uniform(0)
  a.legendStrength=uniform(1)
  // A laser-etched lid and a rooftop can have different orientations.
  // Only one of their labels may show while the tower crosses its socket.
  a.lidStrength=uniform(0)
  const uncovered=attribute('underLid','float').mul(a.lidStrength).oneMinus()
  m.colorNode=ink.rgb
  m.opacityNode=ink.a.mul(pitch).mul(max(a.inspection,smoothstep(.009,.027,size).mul(a.legendStrength).mul(uncovered)))
  a.legend=mesh(a.root,geo,m,0,0,0,false)
  a.legend.name='Roof reference marks'
  a.legend.renderOrder=3
}
