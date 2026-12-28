// Footprints describe the plinth, so flared eaves and upper storeys can
// project beyond them. Heights include the roof hardware in its resting pose.
const capacitors={C31:14.91,C32:17.79,C33:10.66,C34:8.71,C35:6.51,C36:6.51}
const spreaders={'VR W11':11.5,'VR W82':11.98,'VR W122':7.28,'VR E11':13.77,'VR E82':8,'VR E122':10.01}

// The center of a moving iris or an upper facade can sit away from the
// entrance. Offset the silkscreen on the roof while retaining the plinth.
const crowns={
  'SOC-03':{roofScale:.58},
  // The two shafts are below the die. Place their reference marks on its
  // shoulders while preserving the 7.69 m structures and their street views.
  'VIA-A':{dx:-2.2,printHeight:45.85,roofScale:.52},
  'VIA-B':{dx:2.2,printHeight:45.85,roofScale:.52},
  'AU-03':{dx:-4.4,roofScale:.41},'OP-03':{dx:4.9,roofScale:.34},
  'UM-01':{dx:-2.2,dz:-1.25,roofScale:.51},'UM-02':{dx:2.2,dz:-1.25,roofScale:.51},
  'LIB-N':{dz:-2,roofScale:.34},'LIB-S':{dz:2,roofScale:.34},
  'LIB-W':{dx:-3.36,roofScale:.32},'LIB-E':{dx:3.67,roofScale:.32},
  'HP-A':{dz:-3.6,roofScale:.55},'HP-B':{dz:-3.6,roofScale:.55}
}

// Each depth identifies one bank in hardware.js. Heights follow the stamped
// packages in assembly order on each side, excluding the light on the lid.
const rows=new Map([
  [7,   [101,'Quay',    [2.67,3.1,3.53,2.67,3.1,3.53,2.67]]],
  [6.28,[111,'North',   [3.7,5.14,3.7,5.14,3.7]]],
  [4.25,[121,'Gallery', [2.22,2.82,3.42]]],
  [5.74,[131,'Arcade',  [2.03,2.92,3.81]]],
  [5.19,[141,'Archive', [2.21,2.92,3.63]]],
  [1.83,[151,'Dock',    [2.16,2.16,2.16]]]
])

export function components(a){
  const result=[],counts=new Map()
  const add=(id,kind,name,place,description,{x,z,w,d},height,priority=2)=>{
    result.push({id,kind,name,place,description,x,z,w,d,height,priority,...crowns[id]})
  }
  add('SOC-03','soc','System on a chip','Meridian Core',
    'A processor, graphics cores and controllers share a single die. Look for its copper connections under the crystal.',
    {x:0,z:-55,w:26.66,d:23.46},45.8,1)
  add('IO-03','connector','Bus connector','Silicon Quay',
    'A connector carries signals between circuits. The Amber Line carries people between boards.',
    {x:0,z:6.74,w:36,d:10},13.34,1)

  // Four actual roof sectors leave the through-route beneath the die open.
  // A single rectangle over the whole library would also select its courtyard.
  for(const [side,x,z,w,d,h] of [
    ['North',0,-77.45,48,18.94,26.49],['South',0,-32.62,48,17.74,21.68],
    ['West',-35.44,-55.35,22.88,52.98,28.4],['East',35.13,-55.13,22.26,54.08,30.69]
  ]){
    add('LIB-'+side[0],'memory','Cache memory','Meridian Library · '+side,
      'Cache keeps frequently used data close to the processor, like the reading rooms circling Meridian Core.',
      {x,z,w,d},h)
  }
  for(const side of [-1,1]){
    const west=side<0,id=west?'A':'B'
    add('VIA-'+id,'connector','Copper via','Via '+id,
      'A via links conductive layers. These glass shafts reveal bundles of copper rising to the die.',
      {x:side*8.2,z:-55,w:5.34,d:12.44},7.69)
    add('HP-'+id,'heatsink','Heat pipe',(west?'West':'East')+' Cooling Loop',
      'A heat pipe moves heat away from a hot component. Here the pipe folds into a silver loop above the water.',
      {x:side*29.28,z:66.82,w:20.78,d:10.42},west?13.23:13.2)
  }

  for(const f of a.footprints){
    const id=f.label
    if(id==='UM-01'||id==='UM-02'){
      const west=id==='UM-01'
      add(id,'memory','Unified memory',west?'Memory Archive':'Memory Studios',
        west?'This bank holds working data that the processor and graphics cores can both use.':
          'Shared memory lets different cores work with the same data without keeping separate copies.',
        f,west?35.89:40.05)
    }else if(id==='AU-03'){
      add(id,'controller','Audio processor','Sound Lab',
        'An audio processor shapes sound signals. Start the speaker test inside to see the waveform and the roof move.',
        f,14.58,1)
    }else if(id==='OP-03'){
      add(id,'controller','Image processor','Light Room',
        'An image processor turns sensor readings into a picture. Inside, try the light test to move the rooftop iris.',
        f,13.74,1)
    }else if(id?.startsWith('USB-C ')){
      add(id,'port','USB-C receptacle','Power Dock 0'+id.at(-1),
        'A reversible plug mates with the contacts above and below the central tongue to carry power and data.',
        f,8.39)
    }else if(spreaders[id]){
      add(id,'heatsink','Voltage regulator heatsink','Fin House '+id.slice(3),
        'These metal fins spread heat from the power circuitry over a larger surface so it can escape into the air.',
        f,spreaders[id])
    }else if(capacitors[id]){
      add(id,'capacitor','Power capacitor','Charge Tower '+id.slice(1),
        'A capacitor stores electrical charge and can release it when a nearby circuit suddenly draws more current.',
        f,capacitors[id])
    }else if(!id&&f.margin===.93&&rows.has(f.d)){
      const [base,bank,heights]=rows.get(f.d),side=f.x<0?'W':'E'
      const key=bank+side,index=counts.get(key)||0
      counts.set(key,index+1)
      add('C'+(base+index)+side,'capacitor','Bypass capacitor',bank+' Bank '+side+(index+1),
        'This small package helps steady the supply voltage near the chips it serves.',
        f,heights[index],3)
    }
  }
  return result
}
