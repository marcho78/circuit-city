import { V, PI, TAU } from '../../../render/parts.js'
import { alloy, pearl, champagne, navy, lead, shadow, sky, warm, row, oval, sin, cos } from './fabric.js'

// The two paved vias are small public gardens. Their openings face the
// station ramp and each other. A second passage crosses each outer planter.
function courtyard(k,s){
  const {a,kit,metal,skin,neon,nearLight,detail,glazing,cluster,tree}=k
  const x=s*26.42,z=25.21
  const phase=s*PI*.5
  const point=(u,r,y)=>{
    const angle=phase+(u-.5)*4.36
    return V(x+r*sin(angle),y,z+r*cos(angle))
  }
  const floor=(r,y)=>oval(x,y,z,2*r,2*r,40,1)
  skin.cap(floor(10.98,.042),'#425769')
  for(const r of [1.37,4.74,5.29,10.27,10.51]){
    metal.strip(floor(r,.053),floor(r-.067,.053),champagne)
  }
  for(const start of [0,.58]){
    const pt=(t,r,y)=>point(start+.42*t,r,y)
    const edge=(r,y)=>row(12,v=>pt(v,r,y))
    const outer=edge(9.64,.764),inner=edge(6.51,.764)
    const lower=edge(9.64,.065),base=edge(6.51,.065)
    skin.strip(lower,outer,lead)
    skin.strip(base,inner,navy,true)
    metal.strip(outer,inner,champagne)
    skin.strip(edge(9.48,.778),edge(6.63,.778),shadow)
    neon.strip(edge(6.47,.625),edge(6.47,.71),warm,true)
    for(const i of [0,12])metal.strip([base[i],lower[i]],[inner[i],outer[i]],lead,i===12)
    // The inner edge has a cantilevered timber seat.
    for(const r of [6.39,6.18,5.97]){
      detail.rail(row(10,t=>pt(.123+.75*t,r,.534)),.192,.085,'#bd7a46')
    }
    for(let j=0;j<7;j++){
      const t=j/6,p=pt(t,7.89,.766)
      const rad=j===0||j===6?1.54:1.97
      kit.solid(a,p.x,p.z,rad*2,rad*2,null,{circle:true,strength:.27})
      cluster(p.x,1.14,p.z,2.66,1.17,2.52)
      if(j===1||j===4)tree(p.x,.756,p.z,3.43+.85*cos(j+s))
      if(j>0&&j<6){
        const q=pt(t,6.19,.42)
        k.l.box('chrome',alloy,q.x,q.y,q.z,.121,.179,.69,phase+(start+.42*t-.5)*4.36)
      }
    }
    for(let j=0;j<10;j++){
      const p=pt((j+.5)/10,6.95,1.18)
      cluster(p.x,p.y,p.z,1.38,.73,1.36,j%3?'#b2c869':'#d6a678')
    }
  }
  function roof(u,v,dy=0){
    const h=4.97+1.34*sin(u*TAU+s*.84)+.59*sin(PI*u)
    const r=4.57+.8*cos(PI*u)+v*(4.86-.43*sin(TAU*u))
    return point(u,r,h+dy+v*.89+.62*sin(PI*v))
  }
  const sweep=(v,dy=0)=>row(26,u=>roof(u,v,dy))
  for(const r of [0,.27,.38,.82]){
    const end=r===0?.27:r===.27?.38:r===.38?.82:1
    const finish=r===.38?glazing:skin
    const top=[sweep(r),sweep(end)]
    finish.loft(top,finish===skin?pearl:'#9ee7ff',{flip:true})
    finish.loft(top,finish===skin?champagne:'#b3d7e1')
  }
  for(const v of [0,1]){
    metal.rail(sweep(v),.17,.28,alloy)
    neon.rail(sweep(v,-.167),.083,.074,v?sky:warm)
  }
  for(let j=0;j<=26;j++){
    const u=j/26
    const arm=[0,.27,.38,.82,1].map(v=>roof(u,v,-.061))
    metal.rail(arm,j%4?.11:.19,.136,champagne)
    if(j%4===1&&j!==13){
      const side=u<.5?1:-1
      const from=point(u,8.08,.63),tip=roof(u,.72,-.04)
      const mid=from.clone().lerp(tip,.71).add(V(s*1.16,.59,.3*side))
      const stem=row(6,t=>from.clone().lerp(mid,t).lerp(mid.clone().lerp(tip,t),t))
      metal.rail(stem,t=>.256-.11*t,.273,pearl,V(s,0,0))
      nearLight.rail(stem.map(p=>p.clone().add(V(-s*.151,0,0))),.046,.049,warm,V(s,0,0))
    }
  }
}

function island(k,x,z,w,d,h){
  const {kit,a,skin,metal,neon,cluster,tree}=k
  const pad=(y,dr=0)=>oval(x,y,z,w+dr,d+dr,16,.71)
  kit.solid(a,x,z,w,d,null,{margin:1.64,strength:.55})
  skin.plinth(pad(.024,-.19),.43,navy)
  metal.plinth(pad(.448),.117,champagne)
  skin.cap(pad(.58,-.27),shadow)
  neon.strip(pad(.301,-.16),pad(.381,-.16),warm)
  const wide=w>d
  for(const j of [-1,0,1]){
    const u=x+(wide?j*w*.287:.27*sin(j*4))
    const v=z+(wide?.37*cos(j*4):j*d*.288)
    tree(u,.563,v,h*(.89+.24*sin(j*1.37+x*.39)))
  }
  const count=wide?15:8
  for(let i=0;i<count;i++){
    const t=i*TAU/count
    cluster(x+w*.321*sin(t),.863,z+d*.326*cos(t),wide?2.53:1.37,1.12,1.49)
  }
}

export function gardens(k) {
  for(const s of [-1,1]){
    courtyard(k,s)
    island(k,s*37.5,-29.71,12.45,5.46,5.38)
    island(k,s*7.76,-53.5,2.49,8.41,3.07)
    island(k,s*7.76,-69.6,2.49,8.41,3.62)
  }
}
