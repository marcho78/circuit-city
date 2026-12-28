// Heights include the swept cooling fins. The eight SXM plates share a pitch,
// but the height of each crown differs from the height of its glazed core.
const towers=[
  [58.16,'A GPU does many calculations at once. The west gallery carries the green pulse to the opposite bank.'],
  [78.75,'Parallel calculations train AI models. On the tallest tower, cooling fins sweep over the glowing die.'],
  [68.95,'GPUs multiply large arrays of numbers. Watch the arch below send work up the copper lines.'],
  [52.35,'This GPU shares data with its peers. The long east gallery carries their signals above the tram line.'],
  [51.82,'The GPU works on many parts of a problem at once. Its curved roof echoes the fins on a heat sink.'],
  [47.43,'A GPU can run a trained model to make predictions. Look through the fins to see the die beneath.'],
  [57.22,'The GPU draws on nearby memory while it computes. The copper feet connect its module to the board.'],
  [61.61,'This GPU joins the other seven on a shared job. Follow the light from the east gallery across the roof.']
]
// Align the print with the twist of each roof, leaving room for its outer
// cooling fins. The footprint stays centered on the socket at ground level.
const crowns=[
  [-.65,.7,-.252],[3.3,1.6,.368],[-3.3,1.25,-.262],[.72,.8,.408],
  [-.84,-1.1,.448],[2.89,-.86,-.232],[-2.62,-1.34,.378],[-.69,-1.45,-.292]
]
const cooling=[18.13,14.97,16.53,16.58]
const regulators=[3.93,3.93,3.93,3.93,3.93,3.89,3.91,3.92]
const resistors=[1.34,1.65,1.43,1.07,1.19]

// Label the exposed spans between buildings. The rest of each glazed passage
// enters a tower or sweeps above a street with its own smaller components.
const galleries=[
  [-48.45,-67.51,10.73,4.65,24.92,1,2],
  [   .09,-74.09,11.28,5.13,38.10,2,3],
  [ 48.39,-67.46,10.68,4.64,22.40,3,4],
  [-48.84, 67.47,10.57,4.67,17.42,5,6],
  [     0, 73.34,11.46,5.09,21.33,6,7],
  [    49, 67.46,10.48,4.63,19.93,7,8],
  [-93.87,   .29, 9.35,48.17,27.27,1,5],
  [ 93.99,  -.20, 9.11,48.37,24.66,4,8]
]

const number=n=>String(n).padStart(2,'0')

export function components(a){
  const out=[]
  function add({x,z,w,d},id,kind,name,place,description,height,priority,roof){
    out.push({id,kind,name,place,description,x,z,w,d,height,priority,...roof})
  }
  for(const f of a.footprints){
    const id=f.label
    if(!id)continue
    const match=/^(SXM|SW|HX|L|P|J|R) *(\d+)$/.exec(id)
    if(!match)continue
    const n=Number(match[2])
    switch(match[1]){
      case 'SXM':{
        const [height,description]=towers[n-1]
        const [dx,dz,angle]=crowns[n-1]
        add(f,id,'gpu','H100 GPU','Compute Tower '+n,description,height,n===2||n===8?1:2,{dx,dz,angle,roofScale:.43})
        break
      }
      case 'SW':
        add(f,id,'switch','NVSwitch','Link Hall '+n,
          'An NVSwitch routes data between GPUs so they can work on the same problem. The folded roof echoes its metal pins.',9.27,2)
        break
      case 'HX':
        add(f,id,'heatsink','Heat exchanger','Cooling Bank '+n,
          'A fan moves air across the heat exchanger to carry heat away. Look for the blades inside the sloped copper rim.',cooling[n-1],2,{dx:.31,roofScale:.52})
        break
      case 'L':
        add(f,id,'power','Power inductor','Coil Yard '+n,
          'Current in the copper winding creates a magnetic field. The coil helps smooth changes in current.',5.8,2)
        break
      case 'P':
        add(f,id,'power','Voltage regulator','Powerhouse '+n,
          'A regulator keeps the supply voltage steady as the GPUs draw more or less power. Roof fins shed heat.',regulators[n-1],3,{dx:-Math.sign(f.x)*4.5,roofScale:.45})
        break
      case 'J':
        add(f,id,'connector','Keyed connector','Connector Dock '+n,
          'A key in the socket guides a matching plug into place so its pins meet the right contacts.',n%2?3.8:2.5,3)
        break
      case 'R':
        add(f,id,'chip','Chip resistor bank','Resistor Row '+n,
          'These small ceramic parts limit current. The metal caps at each end join them to copper pads.',resistors[(n-117)%5],3,
          n===118||n===128?{dx:-Math.sign(f.x)*.73,dz:2.52,roofScale:.348}:undefined)
        break
    }
  }

  // The edge contacts have collision footprints but no printed reference.
  const ports=a.footprints.filter(f=>!f.label&&Math.abs(f.x)===151.55).sort((a,b)=>a.x-b.x||a.z-b.z)
  ports.forEach((f,i)=>{
    const side=f.x<0?'West':'East'
    add(f,'T '+number(i+1),'port','Edge contacts',side+' Terminal '+(i%6+1),
      'The exposed metal fingers meet a socket at the edge of the board and carry power or signals across the connection.',1.38,3)
  })

  // One record per assembly, independent of how many supports it stands on.
  add({x:0,z:-31.62,w:34.65,d:12.09},'CLK 01','clock','Clock generator','Compute Exchange',
    'A clock keeps digital circuits in step. The rotor speeds up as a job spreads to all eight towers.',28.34,1)
  const station=a.footprints.find(f=>!f.label&&f.x===0&&f.z===6.74)
  // Leave the dispatch console's projected position clear of the station mark.
  add(station??{x:0,z:6.74,w:36,d:10},'ST 04','port','PCIe interface','Exchange Station',
    'PCIe moves data between a host and its devices. Here the tram carries passengers between boards.',13.15,1,{dx:3.63})
  const dispatch=a.footprints.find(f=>!f.label&&f.x===-5.88&&f.z===4.25)
  add(dispatch??{x:-5.88,z:4.25,w:1.542,d:.903},'CMD 01','controller','Command processor','Dispatch Console',
    'A command processor starts queued work. Press RUN COMPUTE to send a wave of light through the eight GPU towers.',6.45,3)

  galleries.forEach(([x,z,w,d,height,from,to],i)=>{
    const place=i===6?'West Gallery':i===7?'East Gallery':'Skybridge '+(i+1)
    add({x,z,w,d},'NV '+number(i+1),'connector','NVLink interconnect',place,
      'NVLink carries data between GPUs. This gallery joins Compute Towers '+from+' and '+to+'.',height,i>=6?2:3,
      i>=6?{dx:Math.sign(x)*1.89,roofScale:.245}:undefined)
  })
  return out
}
