// APU, GPU and NPU are architectural views of one processor package.
// Its four yokes are separate collision shapes on the shared promenade.
const engines={
  'GPU 05':{
    kind:'gpu',name:'Radeon 8060S',place:'East Gallery',height:27.58,dx:-.4,dz:-.57,roofScale:.51,
    description:'The integrated GPU draws graphics and runs parallel workloads. Forty bronze fins echo its 40 graphics cores.'
  },
  'NPU 05':{
    kind:'chip',mark:'NPU',name:'AMD XDNA 2 NPU',place:'West Gallery',height:23.27,dz:-.83,roofScale:.51,
    description:'A neural processor accelerates AI inference. The spiral walks connect layers of the gallery like layers of a neural network.'
  }
}

function counterpart(id){
  if(engines[id])return {priority:1,...engines[id]}
  const i=Number(id.slice(1))-1
  if(id.startsWith('M'))return {
    kind:'memory',name:'Unified memory',place:['Copper Arcade','Amber Arcade','Northwest Bank','Northeast Bank'][i],
    height:[7.27,6.78,3.57,3.57][i],priority:2,roofScale:.44,
    description:i<2?'CPU, graphics and AI engines share a memory pool of up to 128 GB. Both arcades and the rear banks represent one pool.'
      :'The shared memory pool holds data for several engines, so they can work on the same model without making extra copies.'
  }
  const side=i<2?'West':'East',bay=i%2+1
  if(id.startsWith('J'))return {
    kind:'port',name:'USB-C connector',place:side+' Dock '+bay,height:3.27,priority:3,
    description:'A reversible plug connects peripherals. Look inside the curved copper lip for the contact strip.'
  }
  if(id.startsWith('C'))return {
    kind:'capacitor',name:'Power capacitor',place:side+' Reservoir '+bay,height:i%2?3.72:4.41,priority:3,
    description:'Capacitors store charge and help smooth sudden changes in power demand. Their vented tops mark the edge of the board.'
  }
}

export function components(a){
  const result=[{
    id:'APU 05',kind:'soc',name:'Ryzen AI Max+ 395',place:'Halo Pavilion',
    description:'The processor combines CPU, graphics and AI engines. The moving crown has one fin for each of its 16 Zen 5 cores.',
    x:0,z:-3,w:29.93,d:29.93,height:17.26,roofScale:.31,priority:1
  }]
  for(const {label:id,x,z,w,d} of a.footprints){
    if(!id)continue
    const spec=counterpart(id)
    if(spec)result.push({id,x,z,w,d,...spec})
  }
  return result
}
