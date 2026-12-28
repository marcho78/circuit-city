import {V,PI} from '../../../render/parts.js'
import {C} from './finish.js'
import {span,outline} from './draft.js'

function cubic(a,b,c,d,n){
  return span(n,t=>a.map((p,i)=>p*(1-t)**3+3*b[i]*t*(1-t)**2+3*c[i]*t*t*(1-t)+d[i]*t**3))
}

// Bend a tapered chamfered extrusion from the podium over the roof and into
// the far shoulder. Explicit shared-edge strips keep the bright bevel readable.
function fold(g,j,pts,thickness,outer,electrical){
  const {d,id,front}=g
  const hw=outer ? .414:.314
  const metal=outer?C.steel:(j+id)%3===0?C.patina:C.steel
  const rings=pts.map((p,i)=>{
    const v=V().subVectors(V(...pts[Math.min(i+1,pts.length-1)]),V(...pts[Math.max(0,i-1)])).normalize()
    const normal=V().crossVectors(v,V(front,0,0)).normalize()
    const across=V().crossVectors(normal,v).normalize(),hd=thickness[i]/2
    const at=(x,y)=>V(...p).addScaledVector(across,x).addScaledVector(normal,y).toArray()
    const bevel=.084
    const ring=[at(-hw+bevel,-hd),at(hw-bevel,-hd),at(hw,-hd+bevel)]
    if(outer)ring.push(at(hw,hd-bevel),at(hw-bevel,hd),at(-hw+bevel,hd),at(-hw,hd-bevel))
    else ring.push(at(hw,hd),at(-hw,hd))
    ring.push(at(-hw,-hd+bevel),ring[0])
    return {at,hd,ring}
  })
  // The first face runs over the exposed ridge. Only the outer fins need
  // an additional pair of bevels at the underside of the arch.
  const edges=rings[0].ring.length-1
  for(let edge=0;edge<edges;edge++){
    let color=(edge===1||edge===edges-1||outer&&edge%2)?C.pale:edge===edges/2?'#627778':metal
    if(edge===0)color=outer?C.pale:j%3===0?C.bronze:metal
    const rows=rings.map(({ring})=>[ring[edge],ring[edge+1]])
    d.trim.sheet(rows,color)
  }
  d.shell.cap(rings[0].ring,C.patina,true)
  d.shell.cap(rings.at(-1).ring,C.patina)
  if(electrical) {
    const line=(half,offset)=>rings.map(({at,hd})=>[at(-half,-hd-offset),at(half,-hd-offset)])
    d.shell.sheet(line(.238,.021),C.black)
    g.signal.strip(line(outer ? .142:.11,.049),outer?C.leaf:C.amber,g.arrival,g.arrival+2.16,outer?3.2:-3.2)
  }
  if(!outer)return
  const across=(r,w,q)=>Math.sign(q)*Math.min(r.hd*Math.abs(q),r.hd-w-.103)
  // Inset louvers follow the outer cheek on both faces of each heat sink.
  const face=j<0?-1:1
  const side=(u,width,offset)=>rings.map(r=>{
    const c=across(r,width,u)
    return [r.at(face*(hw+offset),c-width),r.at(face*(hw+offset),c+width)]
  })
  d.shell.sheet(side(0,.211,.016),C.black,undefined,undefined,face<0)
  d.lamps.sheet(side(0,.059,.027),C.leaf,undefined,undefined,face<0)
  for(const s of [-1,1]){
    d.bronze.sheet(side(.715*s,.086,.027),C.copper,undefined,undefined,face<0)
    d.shell.sheet(side(.447*s,.175,.021),C.shadow,undefined,undefined,face<0)
    for(let n=3;n<rings.length-3;n++){
      const slice=rings.slice(n,n+2).map((r,i)=>{
        const z=(i ? .097:-.097)+r.hd*.447
        return [r.at(face*(hw+.034),s*(z-.067)),r.at(face*(hw+.034),s*(z+.067))]
      })
      d.fine.trim.sheet(slice,n%4===0?C.copper:C.steel,undefined,undefined,face*s<0)
    }
  }
}

function die(g){
  const {d,at,height}=g
  const top=(u,v,h)=>at(u,1+.42/height,v,h)
  function contact(part,w,l,h,y,c){
    const ring=outline(w,l,Math.min(.64,w*.35,l*.35),2)
    const rows=[y,y+h].map(v=>ring.map(([x,z])=>top(x,z,v)))
    part.sheet(rows,c);part.cap(rows[1],c)
  }
  contact(d.bronze,10.77,10.64,.45,0,C.copper)
  contact(d.shell,9.88,9.78,.31,.45,C.charcoal)
  contact(d.glass,8.11,7.95,.28,.76,'#387171')
  contact(d.trim,6.47,6.46,.12,1.04,C.patina)
  contact(d.glass,5.94,5.94,.12,1.16,'#306b58')
  for(let j=-5;j<=5;j++){
    for(const s of [-1,1]){
      const u=j*1.56,v=s*9
      const quad=[[-.48,.38],[.48,.38],[.48,-.38],[-.48,-.38],[-.48,.38]]
      d.fine.bronze.cap(quad.map(([x,z])=>top(u+x,v+z,.793)),C.copper)
    }
    const z=j*.99
    d.lamps.sheet([z+.085,z-.085].map(v=>[top(-5.52,v,1.346),top(5.52,v,1.346)]),j===0?C.acid:C.ivy)
  }
}

export function crown(g){
  const {at,hand,sweep,front,m}=g
  die(g)
  for(let j=-4;j<=4;j++){
    const outer=Math.abs(j)===4,electrical=outer||j===-1
    const k=j/4,u=12.1*k
    const shoulder=Math.exp(-((k-.51*hand)**2)/.36)
    const arch=front===1
    const rise=arch ? .14+.86*shoulder:.23+.77*Math.pow(Math.abs(k),1.54)
    const apex=3.37+sweep*rise
    const lip=1.7+Math.pow(Math.abs(k),1.86)*1.8
    const edge=14.42-Math.max(0,Math.abs(u)-10.1)*.27
    const endLift=arch?3.5:-4.86
    const foot=(s,t)=>at(u,t,s*(edge+lip*(.67+.43*Math.cos(t*PI*2))))
    const leading=span(10,t=>foot(1,t))
    const rear=span(8,t=>foot(-1,1-t))
    // Extend each shoulder along its own tangent. This keeps both silhouettes
    // smooth as the taper of the tower turns into the arch of the cooling bank.
    const tangent=s=>{
      const top=foot(s,1),ref=foot(s,.93)
      const k=apex*.68/(top[1]-ref[1])
      return top.map((v,i)=>v+(v-ref[i])*k)
    }
    const peak=at(u,1,endLift,apex)
    const first=cubic(leading.at(-1),tangent(1),at(u,1,endLift+7.73,apex),peak,outer?14:9)
    const last=cubic(peak,at(u,1,endLift-8.31,apex),tangent(-1),rear[0],outer?15:10)
    const points=[...leading,...first.slice(1),...last.slice(1),...rear.slice(1)]
    const thickness=points.map((_,i)=>lip*(.63+.55*Math.sin(PI*i/(points.length-1))**4))
    fold(g,j,points,thickness,outer,electrical)
    for(const q of [-1,1]){
      const pos=at(u,0,q*(edge+lip*.855),.57)
      m.box('chrome',C.pale,...pos,1.1,1.29,lip*1.176)
      g.l.box('copper',C.copper,...at(u,0,q*(edge+lip*.855),1.22),1.13,.19,lip*1.19)
    }
  }
}
