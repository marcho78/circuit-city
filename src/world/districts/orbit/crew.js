import {PI,sin,cos} from './form.js'

// Constant-speed promenades along the two clear pavement axes. Circular
// turns at the ends keep stride phase, gaze and headings continuous.
function promenade(cross,offset,speed){
  const length=cross?224:106,r=3.16
  const half=length+PI*r
  return time=>{
    const d=time*speed+offset,u=((d%(2*half))+2*half)%(2*half),sign=u<half?1:-1
    const q=u%half
    const angle=Math.max(0,(q-length)/r)
    const longitudinal=sign*(Math.min(q,length)-length/2+r*sin(angle))
    const lateral=sign*r*cos(angle)
    const heading=Math.atan2(-sign*sin(angle),sign*cos(angle))+(cross?PI/2:0)
    return {x:cross?longitudinal:lateral,z:cross?-8-lateral:longitudinal-1.5,
      heading,speed,arcDist:d,idleStyle:'stand',lookYaw:.137*sin(time*.63+offset)}
  }
}

export function crew(world,a){
  const previous=world.addResidents
  world.addResidents=cast=>{
    previous?.(cast)
    const still=(x,z,heading,idleStyle='stand',pitch=0)=>t=>({
      x,z,heading,idleStyle,speed:0,arcDist:0,lookYaw:.14*sin(.63*t+heading),lookPitch:pitch
    })
    // Wardrobes, portraits and motion share the city commuter batches.
    const people=[
      [11,'#df9336',still(-12.08,-31.61,.11,'stand',-.06)],
      [9,'#dce4e6',still(12.65,-32.83,-.1,'phone')],
      [2,'#e6b378',still(11.91,3.67,-2.36,'converse')],
      [7,'#73959b',still(10.91,2.69,.75,'converse')],
      [22,'#ad6745',promenade(false,3.1,1.19)],
      [10,'#84b7bc',promenade(false,130,1.3)],
      [24,'#f2c27d',promenade(true,69,1.32)],
      [19,'#cee0ea',promenade(true,295,1.27)]
    ]
    for(const [i,[id,coatColor,sample]] of people.entries()){
      const style={...cast[id].style,coatColor,bagType:i<4?'none':cast[id].style.bagType,hasScarf:i===5,
        longCoat:i===3||i===6,archetype:i<4?1:2}
      cast.push({role:'resident',style,pose(t){
        const p=sample(t)
        return {...p,x:p.x+a.b.x,z:p.z+a.b.z,y:0,visibilityScale:1}
      }})
    }
  }
}
