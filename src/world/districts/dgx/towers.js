import {crown} from './fins.js'
import {PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {span,rim,outline,plate,uvLength} from './draft.js'

// The two banks have the same electrical pitch. Crown heights and blade sweeps
// rise and fall independently, with the tallest stacks framing the concourse.
const banks=[
  [11,15,13,9],
  [8,7,9,10],
]
const turns=[-.28,.34,-.29,.38,.42,-.26,.35,-.32]
const rises=[7,14,11,8,9,8,11,12]
const sides=[-1,1]

function module(site,bank,i){
  const id=bank*4+i
  const floors=banks[bank][i],height=floors*3.4
  const x=(i-1.5)*48.8,z=bank?69:-69,front=bank?-1:1
  const turn=turns[id],hand=turn>0?1:-1
  const lean=hand*(1.7+id%3*.42)
  const core=8.62
  const sweep=rises[id]
  // Coordinates in the module's local curtain wall. The waist is recessed,
  // the upper crown twists and the heat sink rises towards one shoulder.
  function at(u,t,v,dy=0){
    const a=t*(turn*t+.028)
    const ca=Math.cos(a),sa=Math.sin(a)
    const width=1-.113*Math.sin(t*PI)-.101*t
    const depth=1-.146*Math.sin(t*PI)-.096*t
    const pitch=t*t*(u*.105*hand-v*.049)
    return [
      x+front*(ca*u*width+sa*v*depth+lean*t),
      core+t*height+pitch+dy,
      z+front*(ca*v*depth-sa*u*width-1.77*t)
    ]
  }
  const base=(u,y,v)=>[x+front*u,y,z+front*v]
  const arrival=(bank?1.93:.97)+(Math.abs(x)>50 ? .48:0)
  return {arrival,id,floors,x,z,front,hand,turn,core,sweep,height,at,base,...site}
}

function plinth(g){
  const {d,m,l,a,kit,x,z,id,base,front}=g
  // Dense lower casting, smoked-glass lobby, and a floating SXM package carried by copper legs.
  kit.solid(a,x,z,36.65,33.65,'SXM 0'+(id+1))
  plate(d.shell,C.basalt,x,.29,z,33.2,.58,30.95,3.1,.12,3,false)
  plate(d.trim,C.steel,x,.625,z,32.85,.17,30.6,2.93,.12,3,false)
  const lobby=[rim(x,.71,z,15.5,14.53,2.95),rim(x,5,z,15.5,14.53,2.95)]
  d.offices.sheet(lobby,C.bone,uvLength(lobby[0],2.5,id*.125),[0,.125])
  plate(d.shell,C.charcoal,x,5.76,z,37.56,1.88,35.92,5.2,.36,4,true,false)
  plate(d.bronze,C.copper,x,6.85,z,37.61,.36,35.98,5.25,.083,4,false)
  plate(d.glass,'#1e393a',x,7.58,z,35.18,1.15,33.52,4.21,.14,3,false,false)
  plate(d.trim,C.patina,x,8.42,z,35.56,.65,33.89,4.39,.159)
  d.lamps.sheet([rim(x,7.68,z,17.61,16.78,4.22),rim(x,7.83,z,17.61,16.78,4.22)],C.ivy)
  // A recessed throat between each pair of projecting feet.
  for(const s of sides){
    for(let i=0;i<6;i++){
      const q=(i-2.5)*4.3
      const color=i%2?C.bronze:C.copper
      d.bronze.sweep([[x+s*17.7,.27,z+q],[x+s*16.49,.51,z+q],[x+s*16.12,1.04,z+q],[x+s*16.12,4.06,z+q],[x+s*17.4,5.59,z+q]], [0,0,1],1.13,.54,color)
      m.box('chrome',C.pale,x+s*17.38,.16,z+q,2.13,.32,1.72)
      if(i!==2&&i!==3) {
        d.bronze.sweep([[x+q,.17,z+s*16.6],[x+q,.44,z+s*15.5],[x+q,1.11,z+s*15.04],[x+q,4.38,z+s*15.04],[x+q,5.37,z+s*16.23]],[1,0,0],1.2,.52,color)
        m.box('chrome',C.pale,x+q,.167,z+s*16,1.64,.334,1.76)
      }
    }
    // Bright but narrow service entry, set back inside the arcaded plinth.
    m.box('glass','#152c34',x,2.49,z+s*14.63,7.5,4.21,.22)
    m.box('chrome',C.steel,x,2.35,z+s*14.82,.11,3.52,.13)
    m.box('light',C.amber,x,4.58,z+s*14.97,7.58,.125,.24)
    l.box('chip',C.charcoal,x,4.73,z+s*15.69,8.39,.26,2.55)
    for(const k of sides){
      l.box('chrome',C.pale,x+k*3.65,2.49,z+s*14.9,.23,4.13,.16)
      l.box('light',C.white,x+k*3.65,3.3,z+s*15,.067,1.75,.064)
      l.box('copper',C.copper,x+k*.24,2.21,z+s*14.88,.071,1.02,.13)
      l.box('light',C.ivy,x+k*1.77,1.52,z+s*14.807,3.43,.064,.088)
    }
    for(let i=0;i<3;i++)l.box('chrome',C.patina,x,.15+i*.158,z+s*(15.97-i*.42),8.22,.203,.58)
  }
  for(let j=-3;j<=3;j++){
    l.box('rubber',C.black,...base(j*3.83,5.83,17.99),3.63,.92,.08)
    l.box('chrome',C.steel,...base(j*3.83,5.39,18.077),3.61,.095,.14)
    l.box('light',j===0?C.acid:C.amber,...base(j*3.83,5.97,18.054),j===0?3.23:.43,.19,.08)
  }
  for(const s of sides){
    // The module number is readable from the cross aisle even in a power-down.
    const pos=base(s*8.62,2.63,15.435)
    m.box('chip',C.black,...pos,3.86,2.06,.49)
    g.sign(id,pos[0],pos[1],pos[2]+.26*front,3.64,1.82,front===1?0:PI)
  }
  // At the corners the package splits into metal hold-down clamps.
  for(const u of sides)for(const v of sides){
    const p=base(u*15.04,3.29,v*13.73)
    m.box('chip',C.patina,...p,2.95,5.28,3.7,u*v*.735)
    l.box('copper',C.copper,...base(u*16.04,3.35,v*14.76),1.13,4.54,2.67,u*v*.735)
    l.box('light',C.ivy,...base(u*16.52,3.89,v*15.21),.49,.168,2.1,u*v*.735)
  }
}
function curtain(g){
  const {at,floors,id,d,hand,height}=g
  const profile=(t,r=0)=>outline(14.25+r,14.65+r,4.28+r,r?4:6).map(([u,v])=>at(u,t,v))
  const rows=span(8,t=>profile(t))
  d.offices.sheet(rows,'#ebeee8',uvLength(rows[0],2.4,(id*5%24)/24),span(8,t=>t*floors/8))
  // Mechanical floors shaded by dark projecting fasciae.
  for(const floor of [0,Math.floor(floors*.46),floors]){
    const t=floor/floors,ht=.42/height
    const p=[profile(t-ht,.12),profile(t-ht*.74,.44),profile(t+ht*.74,.44),profile(t+ht,.12)]
    d.shell.sheet(floor===0?p.slice(1):p,floor===floors?C.steel:C.charcoal)
    if(floor===floors)d.shell.cap(p[3],C.basalt)
    if(floor>0)d.lamps.sheet([profile(t-ht*.58,.461),profile(t-ht*.17,.461)],floor===floors?C.acid:C.ivy)
  }
  // The outer shell splits into layered blades that follow the same rake as the glazing.
  for(const s of sides) {
    for(const v of [-10.29,-5.3,0,5.3,10.29]){
      const path=(u,z)=>span(8,t=>at(s*u,t,v+z))
      const edge=(p,q,color)=>d.trim.sheet(p.map((point,i)=>[point,q[i]]),color,undefined,undefined,s<0)
      const a=path(14.17,.238),b=path(15.25,.238),c=path(15.25,-.238),e=path(14.17,-.238)
      edge(a,b,C.steel)
      edge(b,c,'#8c9fa3')
      edge(c,e,C.patina)
      d.trim.cap([a.at(-1),b.at(-1),c.at(-1),e.at(-1),a.at(-1)],C.steel,s<0)
    }
    // The return pipes climb up a curved cheek then turn inward just under the cap.
    for(const q of [-1,1]){
      const path=span(15,t=>at(s*(14.5+3.2*Math.sin(t*PI)**2),t*.85+.02,q*(8.58-2.21*Math.sin(t*PI))))
      path[0]=at(s*14.17,-.006,q*8.58)
      path.push(at(s*13.13,.883,q*8.58))
      for(const i of [3,7,12]){
        const h=i/15*.85+.02,v=q*(8.58-2.21*Math.sin(i*PI/15))
        g.l.beam('chrome',C.steel,at(s*13.9,h,v),path[i],.52,.83)
        g.l.box('chip',C.patina,...path[i],1.21,.74,1.25,h*h*g.turn)
      }
      d.bronze.sweep(path,[0,0,1],1.04,1.04,C.copper,7)
      const band=span(8,t=>[at(s*15.281,t,q*10.29+.084),at(s*15.281,t,q*10.29-.084)])
      d.lamps.sheet(band,q*hand>0?C.ivy:C.mint,undefined,undefined,s<0)
    }
  }
}
export function towers(site){
  const descriptors=[]
  for(let bank=0;bank<2;bank++)for(let i=0;i<4;i++){
    const g=module(site,bank,i)
    descriptors.push(g)
    plinth(g);curtain(g);crown(g)
  }
  return descriptors
}
