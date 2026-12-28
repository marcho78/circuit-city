// Heights measured at the modeled crests, including the louvres above the
// diagonally cut glass. The blade order also indexes the Glasshouse petals.
const blades=[
  23.49,27.93,35.69,32.42,22.10,16.98,
  25.99,39.67,48.81,49.79,29.75,23.55,
  32.30,27.80,21.17,17.84,27.86,24.38,
  26.56,43.32,46.96,42.06,31.98,18.70
]
const banks=['West Terrace','West Crest','East Terrace','East Crest']
// Place the print on the high half of each twisted crest. The underlying
// footprint stays centered on the socket, including both end latches.
const bladeDx=[
   .06,.23,.03,-.11,.12,.21, .20,-.05,-.07,.18,.16,-.08,
  -.46,-.46,.41,.27,-.58,-.30, -.21,.53,0,-.65,-.02,.53
]
const marks={
  'CPU 01':{dx:4.01,dz:2.66,roofScale:.47},
  'CPU 02':{dx:-4.01,dz:2.66,roofScale:.47},
  'LINK 01':{dz:2.13,roofScale:.65},
  'PCH':{dx:-1.46,dz:4.73,roofScale:.47},
  'U83':{dx:1.23,dz:-1.77,roofScale:.57},
  'U84':{dx:-1.23,dz:-1.77,roofScale:.57},
  'HX A':{dz:3.06,roofScale:.5},'HX B':{dz:3.06,roofScale:.5},
  'HP A':{dx:-36},'HP B':{dx:36}
}
const halls=[
  ['Paper Garden',12.48,'A PCIe slot connects an expansion card to the board. Look for the row of copper contacts below the shop windows.'],
  ['Workrooms',15.64,'A PCIe slot can carry a network card. The lever at one end keeps a card seated in its socket.'],
  ['The Arcade',18.49,'A graphics card can use this type of slot to exchange data with the processor. Its lanes run in both directions.'],
  ['Sound Lab',13.39,'A PCIe sound card sends digital audio over the slot’s contacts. The hall takes its shape from the long socket.'],
  ['Amber Cafe',11.83,'An expansion card plugs into this socket. Its connector lines up with the contacts along the base of the cafe.'],
  ['Winterlight',17.72,'The long hall marks an expansion slot. A video capture card can use PCIe to send frames into system memory.'],
  ['Book Hall',11.27,'A PCIe adapter can hold solid-state drives. The slot carries data between the drives and the rest of the board.']
]
const ports=[10.82,9.09,11.47,9.59,11.85,10.80,9.11,11.45,9.61,11.83]
const capacitors={
  C228:12.06,C120:6.39,C158:8.36,C215:11.38,C100:5.34,C197:10.45,
  C181:9.60,C106:5.64,C224:11.83,C140:7.45,C166:8.78
}
const power={'VRM 1':9.77,'VRM 2':8.06,'VRM 3':11.22,'VRM 4':8.27,U48:8.11,U49:5.73}

export function components(a){
  const out=[]
  function add({x,z,w,d},id,kind,name,place,description,height,priority=2){
    const mark=kind==='memory'?{dx:bladeDx[Number(id.slice(1))-1],dz:-7.45,roofScale:.22}
      :/^VRM 2/.test(id)?{dx:Math.sign(x)*1.1,dz:1.6,roofScale:.52}
      :/^VRM [34]/.test(id)?{dx:-Math.sign(x)*2.32,dz:3.46,roofScale:.194}:marks[id]
    out.push({id,kind,name,place,description,x,z,w,d,height,priority,...mark})
  }
  for(const f of a.footprints){
    const id=f.label
    if(!id)continue
    const west=f.x<0,side=west?'West':'East'
    const n=Number(id.match(/\d+$/)?.[0])
    // The two mirrored power banks repeat their silkscreen designators.
    const unique=id+(west?'W':'E')
    if(id==='CPU 01'||id==='CPU 02'){
      add(f,id,'cpu','Xeon processor',west?'Gallery 01':'Pavilion 02',west?
        'The CPU executes program instructions. Its copper contacts surround the gallery below the taller of the two towers.':
        'A second processor can share a workload with the first. The planted bridge above the avenue connects the pair.',
        west?62.31:55.21,1)
    }else if(/^D\d\d$/.test(id)){
      const bank=banks[Math.floor((n-1)/6)]
      add(f,id,'memory','DIMM memory module',bank+' '+((n-1)%6+1),
        'RAM holds data while programs run. Watch the rim of this blade turn gold when Glasshouse petal '+n+' opens.',blades[n-1])
    }else if(id.startsWith('PCIe ')){
      const [place,height,description]=halls[n-1]
      add(f,id,'slot','PCIe expansion slot',place,description,height)
    }else if(id==='PCH'){
      add(f,id,'controller','Platform controller hub','Cache Library',
        'The chipset handles traffic for peripheral devices. The library’s stepped terraces echo the fins of its heat sink.',26.85)
    }else if(id==='F01'){
      add(f,id,'fan','Cooling fan','Intake Court',
        'Eleven curved blades draw air through the grille. Moving air carries heat away from the board.',6.23)
    }else if(id==='BAT 01'){
      add(f,id,'battery','Clock battery','Time House',
        'This coin cell keeps the real-time clock running when the computer is unplugged. The raised plus marks its positive face.',9.24)
    }else if(id==='U83'||id==='U84'){
      add(f,id,'power','Voltage regulator',side+' Cascade',
        'A voltage regulator steadies the supply to nearby circuits. The sloping roof faces the memory banks across the tracks.',
        west?17.78:19.57)
    }else if(id==='HX A'||id==='HX B'){
      add(f,id,'heatsink','Heat exchanger',side+' Cooling House',
        'The copper pipes end at this round heat exchanger. Its metal surface transfers heat to the surrounding air.',8.82)
    }else if(/^J\d\d$/.test(id)){
      const lan=n%2===0
      add(f,id,'port',lan?'Ethernet port':'I/O socket',side+' Terminal '+((n-1)%5+1),lan?
        'An Ethernet cable links this network port to another device. The contacts inside the opening carry the signals.':
        'An external plug meets the contacts inside this socket. Look for two rows of gold pins behind the metal rim.',ports[n-1],3)
    }else if(Object.hasOwn(power,id)){
      const vrm=id.startsWith('VRM')
      add(f,unique,'power','Voltage regulator',side+(vrm?' Power Hall '+n:' Substation '+n),vrm?
        'The regulator converts supply voltage to a lower, steady voltage for the processor. Roof fins help disperse heat.':
        'This regulator supplies a steady voltage to local circuits as their demand for current changes.',power[id],3)
    }else if(Object.hasOwn(capacitors,id)){
      add(f,unique,'capacitor','Power capacitor',side+' Reservoir '+n,
        'A capacitor stores electrical charge. It can release some of that charge when a circuit briefly needs more current.',
        capacitors[id],3)
    }
  }

  // A walkable assembly can have dozens of collision shapes, or none. Use
  // one outline per assembly and only the exposed spans of elevated links.
  const station=a.footprints.find(f=>!f.label&&f.x===0&&f.z===6.74)
  add(station??{x:0,z:6.74,w:36,d:10},'ST 02','connector','Board connector','Memory Gardens',
    'A connector carries signals between boards. Here the Amber Line takes passengers from one motherboard to the next.',12.39,1)
  add({x:-26.9,z:74,w:36.05,d:42.93},'MC 01','controller','Memory controller','Glasshouse',
    'A memory controller coordinates reads and writes to RAM. Start Memory Bloom to light all 24 blades in sequence.',28.04,1)
  add({x:0,z:-47.88,w:16,d:10.75},'LINK 01','connector','Processor interconnect','Sky Garden',
    'An interconnect lets processors exchange data. The two galleries of this bridge span the gap between their sockets.',26.58)
  for(const sign of [-1,1]){
    const side=sign<0?'West':'East',suffix=sign<0?'A':'B'
    add({x:sign*74.4,z:-104.14,w:99.3,d:6.18},'HP '+suffix,'heatsink','Heat pipes',side+' Copper Run',
      'Fluid evaporates at the warm end of a heat pipe and condenses at the cooler end. Follow the pipes to the cooling house.',20.57,3)
    add({x:sign*26.42,z:25.21,w:21.96,d:21.96},'VIA '+suffix,'connector','Plated via',side+' Crescent',
      'A metal-lined hole joins copper traces on different layers of the board. A curved pavilion marks the rim.',sign<0?7.95:7.64,3)
  }
  return out
}
