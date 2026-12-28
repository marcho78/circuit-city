import {addFoyers} from './omarchy/foyers.js'
import {markRoofs} from './catalog.js'
const dark='#141f28',coal='#24343e',alloy='#afbdc2',steel='#4b626b',gold='#dd9846',ivory='#fff5e4',amber='#ffbd51',jade='#66fadb'
function lamp(a,x,z,dir,n,short=false){
  const {main:m,detail:l,b}=a
  const h=short?1.04:4.85,ac=n%4===0
  a.lamps.push({x,z,col:ac})
  a.solids.push({x,z,w:.45,d:.45})
  const lamp=ac?'accent':'secondary'
  m.cyl('chip',dark,x,.19,z,.27,.38,'pin')
  m.cyl('chrome',steel,x,h/2,z,.098,h,'pin')
  l.cyl('copper',gold,x,.49,z,.147,.25,'pin')
  l.cyl('chrome',alloy,x,h-.56,z,.13,.26,'pin')
  m.cyl(lamp,ivory,x,h-.33,z,.137,.22,'pin')
  if(short) {
    m.cyl('chrome',alloy,x,h,z,.167,.12,'pin')
    return
  }
  l.beam('chrome',alloy,[x,h-.13,z],[x,h+.46,z+dir*.67],.14)
  m.round('chip',coal,x,h+.47,z+dir*.97,.38,.24,1.39)
  m.box(lamp,ivory,x,h+.35,z+dir*1.12,.29,.053,1.01)
  m.box('light',ac?b.light:'#f9c266',x,h+.49,z+dir*1.66,.31,.15,.071)
  if(n%6===0){
    l.box('chip',dark,x,3.34,z-dir*.76,.15,.76,1.42)
    l.box('copper',gold,x,3.68,z-dir*.76,.18,.07,1.35)
    for(let s of [-1,1])l.box(lamp,ivory,x+.079*s,3.3,z-dir*.64,.038,.11,.78)
  }
}
function bench(a,x,z){
  const l=a.detail
  l.round('chrome',steel,x,.45,z,2.8,.19,.83)
  for(let u=-1;u<=1;u++)l.round('structure','#7d5140',x,.573,z+u*.21,2.76,.078,.19)
  for(let s of [-1,1]){
    l.box('chrome',alloy,x+s*1.2,.23,z,.14,.45,.74)
    l.box('secondary',ivory,x+s*1.2,.29,z,.155,.051,.78)
  }
  a.solids.push({x,z,w:2.81,d:.87})
}
function lampStreets(a){
  a.lamps=[]
  const {b,main:m,detail:l}=a
  let n=0
  for(let j=-6;j<=6;j++)for(let s of [-1,1]){
    const x=j*17
    if(j===0||Math.abs(j)>5)continue
    if(b.id==="om"&&s<0&&Math.abs(j)===2)continue
    const south=44+s*3.6
    if(b.id!=='dgx'&&b.id!=='mac'&&j%2===1&&s===1)bench(a,x+3.35,south+.44)
    if(b.id!=='dgx')lamp(a,x,south,-s,n++,j%2===0&&s===1)
    if(b.id==='om'&&(Math.abs(j)===2||Math.abs(j)===1))continue
    if(b.id==='dgx'&&Math.abs(j)>2)continue
    if(b.id==='mac'&&Math.abs(j)>2)continue
    lamp(a,x,-17+s*3.67,-s,n++,s===-1)
  }
  if(b.id==='om')for(const s of [-1,1])lamp(a,-48.71,s*5.7,-s,4)
  // Inlaid curb plates that turn a trace into a human-scale boulevard.
  if(b.id==='dgx')return
  for(let s of [-1,1]){
    for(let i=-19;i<=19;i++){
      if(i===0||Math.abs(i)===9)continue
      const x=i*5,z=44+s*3.95
      l.box('chrome',steel,x,.062,z,4.95,.122,.45)
      if(i%3===0)l.box('light',b.light,x,.128,z,.82,.027,.22)
      for(let j=0;j<6;j++)l.box('rubber',dark,x+j*.14-1.8,.128,z,.079,.014,.35)
    }
  }
}
export function addStreets(world){
  world.sites=[]
  for(const a of world.areas){
    lampStreets(a);markRoofs(a)
    if(a.b.id==='om')addFoyers(world,a)
  }
}
