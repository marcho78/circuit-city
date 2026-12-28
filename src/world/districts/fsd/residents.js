import {PI} from '../../../render/parts.js'
import {C,plate,sides} from './atelier.js'

// Narrow cast frames, insulating slats and two brass contacts for charging a
// phone. The seat and back align to the seated pose used on the tram platform.
function bench(site,x,z,light){
  const {component,d,detail:l}=site
  component(null,x,z,3.81,.944,null,{margin:.276})
  plate(d.hull,C.ink,x,.207,z,3.41,.414,.681,.232,.069,3,false)
  plate(d.frame,C.pale,x,.397,z,3.664,.104,.752,.229,.047,3)
  for(const q of sides){
    const side=x+q*1.81
    const leg=[[side,.038,z-.363],[side,.26,z-.326],[side,.428,z-.159],
      [side,.427,z+.237],[side,.774,z+.327],[side,.917,z+.363]]
    d.frame.sweep(leg,[1,0,0],.118,.139,C.steel)
    l.box('copper',C.gold,side,.566,z+.04,.119,.048,.083)
    l.box('light',light,side,.499,z+.016,.062,.023,.061)
  }
  for(let j=0;j<4;j++){
    const col=j%2?'#986343':'#a46b47'
    l.box('copper',col,x,.464,z+j*.143-.267,3.527,.042,.122)
    l.box('copper',col,x,.514+j*.114,z+.259+j*.034,3.57,.103,.063,0,0,.29)
  }
  l.box('chrome',C.steel,x,.917,z+.372,3.679,.058,.08)
  l.box('light',light,x,.302,z-.351,3.12,.048,.047)
}

// Append after Omarchy's concierge. Orbit can wrap this callback in turn.
// The cast owns the existing portrait, clothing and articulated body LODs.
export function residents(world,site){
  const {b}=site.a
  bench(site,-25.57,15.98,C.amber)
  bench(site,41.38,15.98,C.ice)
  const previous=world.addResidents
  world.addResidents=function(cast){
    previous?.call(this,cast)
    function add(id,action,x,z,heading,pitch,costume){
      const style={...cast[id].style,bagType:'none',hasScarf:false,...costume}
      cast.push({role:'resident',boardId:b.id,style,pose(t){
        const look=.11*Math.sin(t*.643+id)
        return {x:b.x+x,y:0,z:b.z+z,heading,speed:0,arcDist:0,visibilityScale:1,
          idleStyle:action,seatHeight:.485,lookPitch:pitch+.031*Math.sin(t*.31+id),lookYaw:look}
      }})
    }
    // Visitors pause to watch the clock before walking on to the gallery.
    add(33,'stand',-5.83,16.694,.472,-.226,{coatColor:'#c07e42',trouserColor:'#243647',
      longCoat:true,archetype:3,skinColor:'#74482f',hairColor:'#281b19',heightScale:1.056})
    add(14,'converse',-4.762,16.061,-.213,-.147,{coatColor:'#3f6185',shirtColor:'#fae1c3',
      archetype:2,longCoat:false,longHair:true,hasScarf:true,scarfColor:'#df8f44',heightScale:.973})
    // One traveller checks a phone. The other watches the paired processors.
    add(8,'seated',-25.924,15.94,PI+.04,.017,{coatColor:'#346469',trouserColor:'#263244',
      longCoat:false,archetype:1,phaseOffset:.247,longHair:true})
    add(29,'seated',41.734,15.94,PI+.136,-.171,{coatColor:'#a45a39',shirtColor:'#e0eced',
      longCoat:false,archetype:2,hasScarf:true,scarfColor:'#69a7b4',phaseOffset:.817})
    // A Camera Works attendant greets an arriving visitor outside the west door.
    add(9,'converse',53.091,-18.776,.709,-.022,{coatColor:'#315a74',shirtColor:'#d3dce5',
      longCoat:false,archetype:1,hasScarf:true,scarfColor:'#dda343',heightScale:.986})
    add(24,'stand',54.078,-17.84,-2.227,.031,{coatColor:'#8d564f',hairColor:'#54362a',
      longCoat:true,archetype:0,bagType:'satchel',satchelMode:'crossbody',heightScale:1.048})
    // The long gallery walks turn back at the edges of the plaza
    // and the bus arcades. Keep the street and the camera lane in front clear.
    for(const s of sides){
      const style={...cast[s<0?5:17].style,bagType:'satchel',satchelMode:'crossbody',
        coatColor:s<0?'#985c52':'#568798',shoeStyle:'sneaker',longCoat:false,archetype:2}
      cast.push({role:'resident',boardId:b.id,style,pose(t){
        const r=1.26,length=66,half=length+PI*r
        const speed=s<0?1.142:1.29,arcDist=t*speed+(s<0?95:26)
        const step=((arcDist%(2*half))+2*half)%(2*half),q=step<half?1:-1
        const leg=step%half,angle=Math.max(0,(leg-length)/r)
        const x=s*(55+q*(Math.min(length,leg)-length/2+r*Math.sin(angle)))
        return {x:b.x+x,z:b.z+12.986+q*r*Math.cos(angle),y:0,heading:Math.atan2(s*q*Math.cos(angle),-q*Math.sin(angle)),
          speed,arcDist,visibilityScale:1,idleStyle:'stand',lookPitch:-.053,lookYaw:.169*Math.sin(t*.717+s)}
      }})
    }
  }
}
