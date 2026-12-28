// Register the actual footprints built by the district. Stair landings and
// wayfinding pylons participate in collisions but do not get hardware labels.
function identity(id){
  const [series,index]=id.split(' ')
  const n=Number(index)
  switch(series){
    case 'SOC':return {
      kind:'soc',name:'FSD processor',place:n===1?'Vision Tower A':'Vision Tower B',priority:1,
      description:'A system on a chip processes images. This tower represents one of two paths through Vision Plaza.'
    }
    case 'CAM':return {
      kind:'sensor',name:'Camera sensor',mark:'CAM',place:'Camera Works '+n,priority:n===2?1:2,
      description:'Image sensors turn light into electrical signals. The curved visor here shades the entrance and the optical glass.'
    }
    case 'L':return {
      kind:'power',name:'Power inductor',place:'Coil Tower '+n,priority:n===1?1:2,
      description:'The copper winding stores energy in a magnetic field and helps keep current flowing smoothly.'
    }
    case 'VR':return {
      kind:'power',name:'Voltage regulator',place:'West Circuit',priority:2,
      description:'A regulator keeps the supply voltage steady. Follow the overhead bus bars to the two coil towers.'
    }
    case 'RAM':return {
      kind:'memory',name:'Buffer memory',place:'Memory Hall '+(n<=3?'A':'B')+(1+(n-1)%3),priority:2,
      description:'Memory holds image data while it is being processed. Each bank forms a row of galleries along the promenade.'
    }
    case 'X':return {
      kind:'clock',name:'Crystal oscillator',place:'Autonomy Bay',priority:2,
      description:'A vibrating crystal provides a timing reference. The rings in the pool show the rhythm of the two signal paths.'
    }
    case 'J':return {
      kind:'connector',name:'Bus connector',place:'Signal Gate '+n,priority:2,
      description:'Contacts carry signals between the computer and its surroundings. Each plated contact becomes a rib in the arcade.'
    }
    case 'C':return {
      kind:'capacitor',name:'Capacitor bank',place:'Charge Court '+n,priority:3,
      description:'Capacitors store charge and help the circuit handle brief changes in demand.'
    }
    case 'U':return {
      kind:'controller',name:'Bus controller',place:'Gateway '+n,priority:3,
      description:'The controller manages the flow of messages along the bus.'
    }
    default:throw new Error('Unknown Autonomy Bay component '+id)
  }
}

export function components(a){
  return a.footprints.filter(f=>f.label&&f.roof).map(({x,z,w,d,label:id,roof})=>({
    id,x,z,w,d,...roof,...identity(id)
  }))
}
