import * as T from 'three/webgpu'
import {texture,attribute} from 'three/tsl'
import {random,smooth} from '../../layout.js'
import {gaussian as g} from './sculpt.js'

const edge=384
let plate

// Two projected skin swatches for each end of the close-up lens. Skin
// tones come from the cast. All values here are linear multipliers.
function complexion(){
  const rng=random(4951)
  const pixels=new Uint8ClampedArray(2*edge*edge*4)
  const put=(x,y,c,r,g,b)=>{
    const i=(y*2*edge+x)*4
    pixels[i]=204*c*r;pixels[i+1]=204*c*g;pixels[i+2]=204*c*b;pixels[i+3]=255
  }
  for(let j=0;j<edge;j++)for(let i=0;i<edge;i++){
    if(i<4||i>=edge-4||j<4||j>=edge-4){
      put(i,j,1,1,1,1);put(edge+i,j,1,1,1,1);continue
    }
    const x=(i+.5)*180/edge-90,y=(j+.5)*244/edge+31,d=Math.abs(x)
    const pore=(rng()+rng()-1)*.082
    const blush=.13*g(d-49,y-124,18,12)+.118*g(x,y-114,14,8)
    const shadow=.15*g(d-31,y-141,21,6)+.162*g(d-11,y-108,9,4)+.121*g(d-12,y-153,14,9)
    const sheen=.104*g(d-42,y-131,18,7)+.159*g(x,y-119,6,6)+.094*g(x,y-151,8,19)
    const drift=Math.sin(.53*x+.77*y)*.009+Math.sin(.093*x-.16*y)*.012
    const c=1+pore+drift-shadow+sheen
    // Short stubble follows the mandibular line up to the sideburns and
    // fades through the philtrum, leaving the corners of the lips clean.
    const line=76+28*smooth(20,59,d)+43*smooth(57,75,d)
    const jaw=smooth(line+7,line-4,y)*smooth(80,47,y-1.07*d)
    const moustache=smooth(90,96,y)*smooth(107,99,y)*smooth(27,14,d)*(1-.66*g(x,0,3,1))
    const beard=Math.max(jaw,moustache*.76)
    const evening=beard*(.16+.12*rng()+(rng()>.827?.343:0))
    const freckles=(rng()>.995?.25:0)*(g(d-39,y-124,31,10)+.37*g(x,y-125,27,8))
    put(i,j,c,1-.99*evening,1-.83*evening-.56*blush,1-.48*evening-.35*blush)
    put(i+edge,j,c-freckles,1,.995-blush,.994-.69*blush)
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),edge*2,edge,T.RGBAFormat)
  map.name='Portrait • complexion'
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}

export function faceUV(geometry,[first,last],portrait){
  const pos=geometry.attributes.position
  const uv=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2)
  for(let i=first;i<last;i++){
    if(pos.getZ(i)<.036)continue
    uv.setXY(i,((pos.getX(i)*1000+90)/180+(portrait<4?0:1))/2,(pos.getY(i)*1000-31)/244)
  }
  geometry.setAttribute('complexion',uv)
}

export function complexionNode(){
  return texture(plate??=complexion(),attribute('complexion','vec2')).rgb.mul(1.25)
}
