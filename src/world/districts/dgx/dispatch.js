import * as T from 'three/webgpu'
import {PI,TAU,canvas,mesh,printed,raw,texture} from '../../../render/parts.js'
import {C} from './finish.js'
import {outline,plate,span} from './draft.js'

const theta=.395
const sn=Math.sin(theta),cs=Math.cos(theta)
const x=-5.88,z=4.25
const sides=[-1,1]
const at=(u,v,h)=>[x+u,6.114+v*cs+h*sn,z-v*sn+h*cs]

// A local scene demonstration. The faceplate, including the raised key, is
// one pick target so clicks work on oblique views and small touch screens.
export function podium({a,kit,d,l}){
  kit.solid(a,x,z,1.542,.903,null,{margin:.17})
  plate(d.shell,C.basalt,x,4.961,z,1.187,.122,.818,.147,.036,3,false)
  plate(d.bronze,C.copper,x,5.037,z,1.159,.053,.803,.146,.015,3)
  const spine=[[x,5.03,z],[x,5.484,z-.122],[x,5.794,z-.177],[x,5.983,z-.129]]
  d.trim.sweep(spine,[1,0,0],u=>.633-.324*Math.sin(PI*u),.322,C.patina)
  for(const s of sides){
    const path=spine.map(([u,v,h],i)=>[u+s*(.383-.146*Math.sin(PI*i/3)),v,h])
    d.bronze.sweep(path,[1,0,0],.117,.353,C.copper)
    d.lamps.sweep(path.map(([u,v,h])=>[u,v,h+.172]),[1,0,0],.036,.048,C.ivy)
  }
  const shell=(gain,h)=>outline(.754*gain,.364*gain,.096*gain,4).map(([u,v])=>at(u,-v,h))
  const casework=[shell(.86,-.237),shell(1,-.119),shell(1,-.051),shell(.98,.007)]
  d.trim.sheet(casework,C.steel)
  d.shell.cap(casework[0],C.charcoal,true)
  d.shell.cap(casework[3],C.black)
  d.bronze.sheet([shell(1.007,-.101),shell(1.007,-.066)],C.copper)
  for(const s of sides){
    l.box('light',C.ivy,...at(s*.729,0,.016),.017,.294,.015,0,0,-theta)
    for(let i=-2;i<=2;i++)l.box('rubber',C.shadow,...at(s*.462,i*.071,-.239),.224,.033,.019,0,0,-theta)
  }
  const display=printed(d.fabric,'Compute dispatch',896,384,undefined,...at(0,0,.013),1.398,.601,0,-theta,1.04)
  display.mesh.name='Run compute'
  a.dispatchButton=display.mesh
  const ctx=display.ctx
  let last=-1
  function artwork(frame){
    if(last===frame)return
    last=frame
    const ink=frame?C.amber:C.acid
    const line=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
    function text(str,x,y,size,c,display=false){
      ctx.fillStyle=c
      ctx.font=display?'700 '+size+'px "Barlow Condensed", sans-serif':'500 '+size+'px "IBM Plex Mono"'
      ctx.textBaseline='middle';ctx.fillText(str,x,y,449)
    }
    line(0,0,896,384,'#0a141b')
    line(0,2,9,380,ink)
    line(518,18,2,348,C.patina)
    text('DGX   /   8 × H100',38,43,29,ink)
    text(frame?'COMPUTE':'RUN',36,119,107,C.white,true)
    text(frame?'RUNNING':'COMPUTE',36,228,136,C.white,true)
    for(let i=0;i<8;i++)line(39+56*i,319,46,18,frame?i<Math.ceil(frame/2)?ink:C.patina:C.ivy)
    display.map.needsUpdate=true
  }
  artwork(0)
  const center=.437
  const ring=(r,h)=>span(32,t=>at(center+r*Math.cos(t*TAU),r*Math.sin(t*TAU),h))
  d.trim.sheet([ring(.241,.022),ring(.233,.056),ring(.217,.079),ring(.178,.079)],C.pale)
  d.shell.sheet([ring(.178,.079),ring(.166,.045),ring(.141,.045)],C.black)
  d.bronze.sheet([ring(.244,.018),ring(.244,.034),ring(.234,.047)],C.copper)
  d.lamps.sheet([ring(.211,.081),ring(.198,.081)],C.acid)
  const icon=canvas(256,256,c=>{
    c.fillStyle=C.white;c.fillRect(0,0,256,256)
    c.fillStyle=C.shadow;c.beginPath()
    c.moveTo(91,63);c.lineTo(193,128);c.lineTo(91,193);c.fill()
  })
  const button=mesh(d.fabric,new T.CircleGeometry(.151,32),raw('Dispatch push button',C.leaf,1.67,{map:texture(icon)}))
  button.rotation.x=-theta
  const cap=mesh(d.fabric,new T.CylinderGeometry(.15,.16,.088,24),raw('Dispatch actuator','#456237',1.1))
  cap.rotation.x=PI/2-theta
  let atRest=false
  function press(t){
    const active=t>=0
    if(!active&&atRest)return
    atRest=!active
    const h=active ? .073+.018*Math.min(t/.83,1):.128
    button.position.set(...at(center,0,h))
    cap.position.set(...at(center,0,h-.045))
    button.material.color.set(active?C.amber:C.leaf).multiplyScalar(1.67)
    artwork(active?1+Math.floor(t*2):0)
  }
  press(-1)
  return press
}
