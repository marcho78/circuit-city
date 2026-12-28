import {PI,Batch} from '../render/parts.js'
import {Sheet,crossing} from './links/surfaces.js'
import {finishes} from './links/materials.js'
import {deck,guard} from './links/promenade.js'
import {suspendedCable,terminals} from './links/cable.js'

// len includes any substrate under the boards. from and to locate the
// exposed deck in the direction of travel along local u.
const links=[
  {x:185,z:0,len:98,half:8.7,turn:0,from:-30,to:30,start:0,end:1,rail:true},
  {x:194,z:-288,len:118,half:8.7,turn:0,from:-39,to:41,start:3,end:2,rail:true},
  {x:-104,z:-143,len:116,half:8.2,turn:PI/2,from:-36,to:26,start:0,end:3,rail:true},
  {x:464,z:-145,len:124,half:8.2,turn:PI/2,from:-22,to:45,start:1,end:2,rail:true},
  {x:0,z:-110.5,len:7,half:5.7,turn:PI/2,from:-3.5,to:3.5,start:0,end:4,compact:true,code:'05A'},
  {x:0,z:-165.5,len:7,half:5.7,turn:PI/2,from:-3.5,to:3.5,start:4,end:3,compact:true,code:'05B'},
  {x:360,z:-149,len:122,half:5.7,turn:PI/2,from:-26,to:50,start:1,end:2,rail:false,code:'06'},
  // Gold Loop heads south on the east carriageway and returns in the west.
  {x:104,z:122.5,len:31,half:6.7,turn:-PI/2,from:-15.5,to:15.5,start:0,end:5,road:true,code:'07'},
  {x:-104,z:114,len:48,half:6.7,turn:PI/2,from:-24,to:24,start:5,end:0,road:true,code:'08'},
  {x:360,z:131.5,len:17,half:5.7,turn:-PI/2,from:-8.5,to:8.5,start:1,end:6,orbit:true,code:'09'},
  {x:180,z:197,len:108,half:5.7,turn:0,from:-54,to:54,start:5,end:6,orbit:true,code:'10'}
]

export function bridges(world){
  const batch=new Batch(world.scene,world.m,'Flex cable bridges')
  const sheet=new Sheet(batch.root,finishes(world,links))
  for(const [index,spec] of links.entries()){
    const link=crossing(sheet,batch,{...spec,row:index,rows:links.length})
    deck(link)
    suspendedCable(link)
    terminals(link)
    guard(link)
  }
  sheet.flush()
  batch.flush()
}
