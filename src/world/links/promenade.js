import {TAU} from '../../render/parts.js'
import {mix} from '../layout.js'
import {motorLane} from './gold.js'
import {amber,brass,bronze,graphite,gold,ivory,nickel,steel,signUV,paintUV} from './materials.js'
const {cos,sin,round,ceil}=Math

function lane(l,sign,inner,outer){
  const {from,to,profile,trim}=l
  const a=from+trim,b=to-trim
  const repeat=Math.max(1,round((b-a)/12.8))
  profile('path',a,b,sign,[[outer,-.035],[inner,-.035]],'#ffffff',(u,v)=>[repeat*u,v])
}

function route(l,side){
  const {to,from,half,rail,road,compact,strip,start,end}=l
  const target=side>0?end:start
  const center=(rail||road)?(half+2.82)/2:(half+1.39)/2
  const width=rail?2.48:road?1.83:1.91
  for(const base of to-from<23?[0]:[from+8.6,to-8.6]){
    strip('print',1,(u,v)=>[base+side*(v-.5)*(compact?3.35:3.92),-.017,side*(center+(u-.5)*width)],ivory,
      (u,v)=>paintUV(target,u,v))
  }
}

function windowBand(l,sign,center,width,light){
  const {from,to,profile,trim,road}=l
  const a=from+trim-.005,b=to-trim+.005
  const n=(b-a)/5.72
  const lo=center-width/2,hi=center+width/2
  const surface=(key,start,end,y,col,uv)=>profile(key,a,b,sign,[[end,y],[start,y]],col,uv)
  surface('film',lo,hi,-.145,ivory,(u,v)=>[u*n,v])
  for(let i=-2;i<=2;i++){
    const v=center+i*width*.168,w=width*.037
    surface('brass',v-w,v+w,-.094,i%2?bronze:gold)
  }
  // The packet inside each window can be seen from either side. Conductors
  // run in opposite directions, matching the two sides of the promenade.
  if(light){
    surface('rubber',center-.113,center+.113,-.063,graphite)
    surface('pulse',center-.071,center+.071,-.054,ivory,(u,v)=>road?[(b-a)*u,16+sign]:[sign*(b-a)*u,sign])
  }
  for(const v of [lo,hi]){
    profile('nickel',a,b,sign,[[v+.033,-.142],[v+.033,-.022],[v-.033,-.022],[v-.033,-.142]],steel)
  }
  surface('lens',lo+.036,hi-.036,-.014,light&&!road?'#bdedeb':'#ffc16c')
  const count=ceil((b-a)/3.5)
  for(let i=1;i<count;i++){
    const u=a+(b-a)*i/count
    profile('nickel',u-.014,u+.014,sign,[[hi,-.008],[lo,-.008]],nickel)
  }
}

export function deck(l){
  const {half,from,to,len,rail,box,profile,trim,road}=l
  box('chip',graphite,0,-.674,0,len,.929,half*2-.31)
  const a=from+trim,b=to-trim
  // The safety line is outside the 4.06 m track bed. On pedestrian links
  // two separate optical buses instead frame the central viewing corridor.
  if(road)motorLane(l)
  else if(!rail)lane(l,1,-1.38,1.38)
  else profile('rubber',a,b,1,[[2.19,-.035],[-2.19,-.035]],graphite)
  for(const sign of [-1,1]){
    profile('film',from,to,sign,[
      [half-.676,-1.13],[half+.043,-1.12],[half+.102,-1.013],
      [half+.117,-.571],[half+.091,-.38],[half-.28,-.091],[half-.56,-.057]
    ],ivory,(u,v)=>[u*(to-from)/10.3,v])
    profile('brass',from,to,sign,[[half+.119,-.952],[half+.119,-.787]],gold)
    profile('nickel',from,to,sign,[[half+.108,-.437],[half+.108,-.276],[half-.024,-.109],[half-.419,-.109]],nickel)
    profile('pulse',from,to,sign,[[half+.131,-.671],[half+.131,-.556]],ivory,
      (u,v)=>road?[(to-from)*u,16+sign*2.51]:[sign*(to-from)*u,sign*2.51])
    profile('rubber',from,to,sign,[[half+.015,-.28],[half+.015,.15],[half-.169,.15],[half-.209,.065],[half-.209,-.189]],graphite)
    profile('light',from,to,sign,[[half-.216,.062],[half-.216,.103]],'#d99952')
    if(rail||road){
      profile('tactile',a,b,sign,[[2.73,-.016],[road?2.25:2.182,-.016]],'#ffffff',
        (u,v)=>[u*round((b-a)/4.91),v])
      windowBand(l,sign,3.202,.928,true)
      lane(l,sign,3.64,half-.78)
    }else{
      windowBand(l,sign,1.78,.812,true)
      lane(l,sign,2.18,half-.789)
    }
    windowBand(l,sign,half-.511,.575,false)
    route(l,sign)
  }
}

function destination(l,side,u,dir){
  const {half,box,strip,start,end}=l
  const station=dir>0?end:start
  const w=l.road?2.54:2.92,h=l.road?.61:.697,y=.666,v=half+.041
  if(l.road)u-=dir*.15
  box('chrome',nickel,u,y,v*side,w+.164,h+.122,.156)
  box('chip',graphite,u,y,(v-.093)*side,w+.047,h+.035,.056)
  // Both signs at a terminal name the same station. Mirror the arrow
  // for a viewer facing the opposite rail.
  strip('sign',1,(t,j)=>[u+side*(.5-t)*w,y+(j-.5)*h,(v-.127)*side],ivory,
    (t,j)=>signUV(station,l.road,dir*side<0,t,j))
  if(l.road)backPlate(l,side,u,y,v+.092)
  for(const dir of [-1,1]){
    const x=u+dir*(w/2+.042)
    box('copper',gold,x,y,v*side,.069,h+.137,.231)
    box('light',amber,x,y,(v-.121)*side,.042,h*.73,.026)
  }
}

// Fly past the boards and the outside of each control box reveals a smaller
// etched cable identifier. It stays below the rail and readable from the side.
function backPlate(l,side,u,y,v){
  const row=['05A','05B','07','08'].indexOf(l.code)
  l.strip('badge',1,(t,j)=>[u+side*(t-.5)*2.37,y+(j-.5)*.512,side*v],ivory,
    (t,j)=>[(row%2+.01+.98*t)*.5,1-(Math.floor(row/2)+.02+.96*(1-j))*.5])
}

function midway(l,side){
  const {half,strip,from,to,row,rows}=l
  const u=(from+to)/2,v=half-.04,y=.626
  const frame=[[-1.37,-.346],[1.37,-.346],[1.49,-.23],[1.49,.23],
    [1.37,.346],[-1.37,.346],[-1.49,.23],[-1.49,-.23],[-1.37,-.346]]
  const point=(dx,dy,d)=>[u-side*dx,y+dy,(v-d)*side]
  // A folded bronze housing is set into the middle glazing bay. Distances
  // on each side of the strip map are from here to the nearest PCB edge.
  function edge(key,col,a,b,d0,d1){
    strip(key,8,(_,j,i)=>{
      const [x,y]=frame[i],scale=j?b:a
      return point(x*scale,y*scale,j?d1:d0)
    },col)
  }
  edge('nickel',steel,0,1,-.071,-.071)
  edge('brass',brass,1,1,-.071,.061)
  edge('brass',gold,1,.944,.061,.112)
  edge('rubber',graphite,.944,.21,.112,.112)
  strip('map',1,(t,j)=>point((t-.5)*2.61,(j-.5)*.544,.117),ivory,
    (t,j)=>[(side>0?.5:0)+.007+.486*t,1-(row+.015+.97*(1-j))/rows])
  if(l.road||l.compact)backPlate(l,side,u,y,v+.084)
}

function bracket(l,u,side,wide){
  const {half,box,beam}=l
  const v=half-.055
  const width=wide?.235:.127
  // Split, swept uprights carry the handrail without a curb in the path.
  beam('chrome',nickel,[u-.169,.093,v*side],[u+.083,1.033,v*side],width,.119)
  beam('copper',wide?brass:steel,[u+.256,.12,v*side],[u+.013,.791,v*side],.075,.115)
  if(!wide)return
  box('chip',graphite,u,.245,v*side,.498,.36,.277)
  box('light','#ffd995',u,.25,(v-.15)*side,.368,.085,.05)
  const edge=half+.183
  box('chrome',steel,u,-.399,edge*side,.437,1.243,.326)
  box('chip',graphite,u,-.313,(edge+.153)*side,.318,1.194,.119)
  box('light','#ffc16c',u,-.061,(edge+.227)*side,.188,.48,.034)
  box('copper',brass,u,-.86,(edge+.193)*side,.332,.201,.112)
}

export function guard(l){
  const {profile,from,to,half,compact,road}=l
  const overhang=compact||road?0:.11
  const lo=from-overhang,hi=to+overhang,bays=ceil((hi-lo)/3.73)
  const n=bays%2?bays:bays+1 // Keep a clear bay centred on the span.
  for(const side of [-1,1]){
    const v=half-.054
    const handrail=[]
    for(let i=0;i<=10;i++){
      const t=i*TAU/10
      handrail.push([v+.124*cos(t),1.122+.084*sin(t)])
    }
    const cap=(road||compact)?.067:0
    profile('nickel',lo+cap,hi-cap,side,handrail,road?gold:nickel)
    if(cap)for(const dir of [-1,1]){
      const end=dir===1?hi:lo
      const rim=(i,s,d)=>[end-dir*d,1.122+s*(handrail[i][1]-1.122),side*(v+s*(handrail[i][0]-v))]
      l.strip('nickel',10,(t,j,i)=>rim(i,j?.68:1,j?0:cap),road?brass:nickel,null,side===dir)
      l.strip('brass',10,(t,j,i)=>rim(i,j?.002:.68,0),gold,null,side===dir)
    }
    profile('light',lo,hi,side,[[v-.074,1.062],[v-.081,1.002]],'#efb56c')
    profile('brass',lo,hi,side,[[v+.011,.957],[v+.07,.957],[v+.07,.999],[v-.046,.999]],brass)
    profile('lens',lo,hi,side,[[v+.018,.155],[v+.018,1.027]],road?'#d9b989':'#82a7b2')
    profile('nickel',lo,hi,side,[[v-.01,.252],[v+.027,.252],[v+.027,.281],[v-.019,.281]],steel)
    midway(l,side)
    if(compact){
      // The seven-metre jumpers fit one map in the wide centre bay.
      for(const dir of [-1,1]){
        bracket(l,dir*3.2,side,true)
        bracket(l,dir*1.78,side,false)
      }
      continue
    }
    // A pair of low wayfinding plaques near each end of the crossing.
    for(const fraction of [.5/n,1-.5/n]){
      destination(l,side,mix(lo,hi,fraction),fraction<.5?-1:1)
    }
    for(let j=0;j<=n;j++){
      const u=mix(lo,hi,j/n)+(road?(j===0?.30:j===n?-.30:0):0)
      bracket(l,u,side,j%3===0||j===n)
    }
  }
}
