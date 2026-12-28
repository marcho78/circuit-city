// The hardware is an interpretation of a laptop layout. References identify
// the city objects and do not claim the locations of parts on a Dell schematic.
const occupants={
  1:['cpu','Main processor','Omarchy Tower','The CPU runs programs and schedules work. The tower coordinates the city and previews the theme you make.',1],
  115:['memory','System memory','West Memory House','RAM keeps active work close to the processor. Its windows group into banks of occupied addresses.'],
  116:['gpu','Graphics processor','Render House','The GPU draws the city. Its stepped glass terraces sit beside the cooling system.',1],
  125:['controller','Fan controller','West Air Works','Controls the speed of the adjacent blower as the board warms up.'],
  126:['controller','Fan controller','East Air Works','Adjusts the east blower to cool the graphics side of the board.'],
  165:['port','USB controller','West Packet Office','Manages the USB devices attached to the west edge of the board.'],
  166:['port','USB controller','East Packet Office','Manages requests between the bus and the USB devices along the east edge.'],
  167:['power','Charging controller','Charge Hall','Controls the flow of power to the battery. The tall curved leads carry current to the street.'],
  168:['chip','Audio codec','Concert Hall','Converts sound between electrical signals and digital samples.'],
  204:['controller','Display engine','Theme Studio','The display engine prepares the image for the screen. The studio turns its colors into an Omarchy theme.',1],
  210:['power','Voltage regulator','Copper Works','Converts power into stable supply voltages for the processor.'],
  211:['memory','Graphics memory','Frame Archive','Graphics memory holds textures and frames for the graphics processor.'],
  224:['switch','I/O switch','West Switchboard','Routes traffic from the central bus to the western connectors.'],
  225:['switch','I/O switch','East Switchboard','Steers traffic between the east terminals and the rest of the board.'],
  305:['storage','NAND flash','West Vault','Retains files when power is off. Its elevated walkway links storage to the diagnostic desk.'],
  306:['storage','NAND flash','East Vault','Holds projects on flash memory. A bridge links this archive to the Plugin Workshop.'],
  319:['sensor','System monitor','Crash Clinic','Reads voltage and temperature sensors. The clinic lets you investigate a simulated failure on the board.'],
  320:['controller','Embedded controller','Plugin Workshop','Handles low-level devices. Here you can build a working departures widget.'],
  322:['chip','Wi-Fi radio','Wireless House','The radio moves data between the board and nearby wireless networks.'],
  323:['controller','Storage controller','Archive Exchange','Coordinates reads and writes to the flash packages and distributes traffic across memory channels.'],
  330:['clock','Clock generator','Time Office','Supplies the timing signals that keep work on the board in step.'],
  331:['sensor','Motion sensor','Motion Library','Measures movement and orientation. The curved shell marks the southern entrance.'],
}
export function components(a){
  const result=[]
  let cap=0
  for(const f of a.footprints){
    const {x,z,w,d,label:id}=f
    const bounds={id,x,z,w,d}
    if(id?.startsWith('U')){
      const def=occupants[Number(id.slice(1))]
      if(!def)throw Error('Missing board component '+id)
      const [kind,name,place,description,priority=2]=def
      result.push({...bounds,kind,name,place,description,priority,
        height:f.roof?.height??(id==='U001'?68.09:32.04),dx:f.roof?.lean||0,angle:f.roof?.twist||0,
        roofScale:id==='U001'? .45:id==='U204'? .34:f.roof?.tiers? .62:.75})
    }else if(id?.startsWith('J')){
      const n=Number(id.slice(1))
      result.push({...bounds,kind:'connector',name:'USB socket',place:(n<4?'West':'East')+' Terminal '+(1+(n-1)%3),
        description:'Copper contacts carry power and data. The metal shell surrounds an insulated tongue.',height:8.59,priority:3})
    }else if(id?.startsWith('FAN')){
      result.push({...bounds,kind:'fan',name:'Cooling blower',place:(x<0?'West':'East')+' Turbine',
        description:'A motor spins the impeller to drive air over the heat exchanger. Copper pipes bring heat from the processor.',height:15.74,priority:1})
    }else if(f.can){
      const n=++cap
      result.push({...bounds,id:'C'+(100+n),kind:'capacitor',name:[470,820,330,270][f.can.variant]+' µF capacitor',
        place:'Reservoir '+n,description:'Stores charge to soften sudden changes in the supply. Three scored lines on the lid form a pressure vent.',
        height:f.can.height,priority:3})
    }else if(f.passive){
      result.push({...bounds,kind:'capacitor',name:'Chip capacitor',place:'Buffer '+id.slice(1),
        description:'A small ceramic capacitor helps keep the power supply quiet at a nearby chip.',height:f.passive,priority:3})
    }
  }
  result.push({id:'BUS 01',kind:'slot',name:'Board bus',place:'Omarchy Central',priority:2,x:0,z:6.95,w:35,d:9.78,height:13.67,
    description:'A shared data path carries traffic across the board. The tram brings passengers to the same destinations.'})
  // Label the exposed spans above the railway. The terminal bends enter
  // the turbine housings and share space with smaller packages below.
  for(const side of [-1,1]){
    result.push({id:side<0?'HP W':'HP E',kind:'heatsink',name:'Heat pipes',
      place:(side<0?'West':'East')+' Thermal Crossing',priority:2,
      x:side*87,z:-8.46,w:8.46,d:45.18,height:16.23,roofScale:.265,
      description:'Heat pipes transfer heat to the cooling assembly. Follow the three copper tubes across the railway to the turbine.'})
  }
  return result
}
