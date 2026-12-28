import {C} from './finish.js'
import {outline} from './draft.js'

const sides=[-1,1]

// A keyed connector. The upper bevel reveals a copper contact comb and a
// recessed black insert, so the socket still reads from the descent camera.
function socket({d,kit,a,m,l},x,z,k,id){
  const ring=(h,u,v,r)=>outline(u,v,r,2).map(([dx,dz])=>[x+dx*k,h*k,z+dz*k])
  const base=ring(.014,7.15,3.169,.807)
  const outer=ring(3.452,7.15,3.169,.807)
  const lip=ring(3.771,6.822,2.842,.524)
  const throat=ring(3.771,5.911,2.036,.41)
  const inset=ring(3.331,5.581,1.72,.268)
  const low=ring(1.854,5.581,1.72,.268)
  kit.solid(a,x,z,14.4*k,6.53*k,'J 0'+id,{margin:1.03})
  d.shell.sheet([base,outer],C.patina)
  d.trim.sheet([outer,lip],C.pale)
  d.bronze.sheet([lip,throat],C.copper)
  d.trim.sheet([throat,inset],C.steel)
  d.shell.sheet([inset,low],C.shadow)
  d.shell.cap(low,C.black)
  for(let i=0;i<8;i++){
    const u=x+k*(i-3.5)*1.34
    m.box('copper',C.copper,u,2.687*k,z,.636*k,1.74*k,1.925*k)
    for(const sign of sides){
      const q=z+k*sign*3.196
      const strip=(y,h,w)=>[y-h/2,y+h/2].map(v=>[[u-k*w/2,v*k,q],[u+k*w/2,v*k,q]])
      d.shell.sheet(strip(1.69,2.04,.96),C.black,undefined,undefined,sign<0)
      d.fine.lamps.sheet(strip(2.994,.193,.683),i%4?C.ivy:C.amber,undefined,undefined,sign<0)
    }
  }
  l.box('chip',C.black,x+2.632*k,2.919*k,z,.402*k,2.06*k,4.11*k)
}

// Short groups of ceramic passives use actual folded end contacts rather than
// painted stripes. Coordinates rotate as a unit along each edge of the board.
function passives({d,kit,a},x,z,n,k,turn,id){
  const at=(u,y,v)=>turn?[x+v*k,y*k,z-u*k]:[x+u*k,y*k,z+v*k]
  const run=(n*2.36-.271)*k,depth=4.18*k
  kit.solid(a,x,z,turn?depth:run,turn?run:depth,'R'+id,{margin:.79})
  for(let j=0;j<n;j++){
    const u=(j-(n-1)*.5)*2.36
    const h=(j+id)%3===0?1.164:1.382
    const metal=(j+id)%4===0?C.bronze:C.pale
    const ceramic=id%3===0?'#915630':id%3===1?'#334557':'#1d282e'
    const mid=(t,y)=>[-1.171,1.171].map(v=>at(u+t*.937,y,v))
    d.shell.sheet([mid(-1,h),mid(1,h)],ceramic)
    for(const q of sides){
      d.shell.sheet([mid(q,.029),mid(q,h)],ceramic,undefined,undefined,q>0)
      const end=t=>[[2.04,.029],[2.04,h-.09],[1.808,h+.057],[1.17,h+.057]]
        .map(([v,y])=>at(u+t*.982,y,q*v))
      d.trim.sheet([end(-1),end(1)],metal,undefined,undefined,q>0)
      for(const t of sides){
        const cheek=end(t)
        d.trim.cap([...cheek,at(u+t*.982,.029,q*1.17),cheek[0]],metal,q*t>0)
      }
      const face=y=>[at(u-.651,y,q*2.049),at(u+.651,y,q*2.049)]
      d.fine.trim.sheet([face(.31),face(.581)],C.patina,undefined,undefined,q<0)
    }
    for(const v of [-.501,.014,.388]){
      const width=v===.014 ? .219:.106
      const edge=q=>[at(u+q*.85,h+.018,v),at(u+q*.85,h+.018,v+width)]
      d.fine.trim.sheet([edge(-1),edge(1)],v===.388?C.copper:C.bone)
    }
  }
}

export function components(site){
  let id=1,r=117
  for(const s of sides){
    for(const q of sides){
      socket(site,s*120.42,q*89.25,.962,id++)
      socket(site,s*132.13,q*53.24,.631,id++)
      passives(site,s*137.29,q*72.58,6,.926,true,r++)
      passives(site,s*85.35,q>0?28.71:-31.96,6,1.146,true,r++)
      passives(site,s*28.84,q*30.27,5,.99,false,r++)
      passives(site,s*53.32,q>0?11.16:-10.167,5,.743,false,r++)
      passives(site,s*74.426,q>0?35.98:-42.36,4,.824,false,r++)
    }
  }
}
