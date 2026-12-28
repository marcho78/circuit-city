import {TAU} from '../../render/parts.js'
import {mix} from '../layout.js'
import {amber,brass,bronze,graphite,gold,ivory,nickel,steel} from './materials.js'
const {sin,cos,abs}=Math

// The upper lamination carries the tram and walkers. A separate lower loop
// takes up slack between the two strain reliefs. Its flat copper bands have
// four individual faces, with a little daylight between adjacent conductors.
export function suspendedCable(l){
  const {strip,profile,from,to,half,rail,compact,road}=l
  const tab=compact?.72:2.68
  const lo=from+tab,hi=to-tab,gap=hi-lo
  const n=compact?8:18,sag=gap*(compact?.14:road?.089:.074),count=rail?9:7
  const step=(2*half-.73)/count
  // Rigid upper shield and two shallow stiffeners directly below the walk.
  // The fine amber seam is visible through the loop at low viewing angles.
  profile('film',lo,hi,1,[[-half+.18,-1.15],[half-.18,-1.15]],'#ad9276',(t,v)=>[gap*t/23,v*4])
  for(const side of [-1,1]){
    const v=half-1.06
    profile('nickel',lo,hi,side,[[v-.37,-1.143],[v-.235,-1.298],[v+.235,-1.298],[v+.37,-1.143]],steel)
    profile('light',lo,hi,side,[[v-.04,-1.308],[v+.04,-1.308]],'#ca8142')
  }
  const sample=(t,d,h)=>{
    const ease=(4*t*(1-t))**1.5
    const drop=(compact?-1.94:-2.22)-sag*ease
    const camber=(compact?.034:.127)*d/half*sin(t*TAU)
    return [mix(lo,hi,t),drop+h+camber,d*(1-.047*ease)]
  }
  function layer(key,sign,a,b,col,uv){
    strip(key,n,(t,j)=>{
      const [v,y]=j?b:a
      return sample(t,v*sign,y)
    },col,uv,sign<0)
  }
  const filmUV=(t,v)=>[gap*t/9.25,v]
  for(let i=0;i<count;i++){
    const v=(i+.5-count/2)*step,w=step*.403
    const col=[gold,'#c17136','#cf8847','#fac075'][i%4]
    const profile=[[v+w,-.22],[v+w,.17],[v-w,.17],[v-w,-.22],[v+w,-.22]]
    for(let p=1;p<profile.length;p++)layer('brass',1,profile[p-1],profile[p],col)
    if(i%2===1){
      layer('film',1,[v+w*.47,.192],[v-w*.47,.192],ivory,filmUV)
      layer('pulse',1,[v-.041,-.237],[v+.041,-.237],ivory,(t,j)=>[(i%3?1:-1)*gap*t,(road?20.17:4.17)+i*.5])
    }
  }
  // Thin amber insulation lies above the bus, with a rolled bead and an
  // optical signalling vein folded into each edge.
  layer('film',1,[half-.23,.02],[-half+.23,.02],ivory,(t,v)=>[gap*t/18.5,v*6])
  layer('lens',1,[half-.23,.21],[-half+.23,.21],'#f3a055')
  for(const sign of [-1,1]){
    const v=half-.12
    const path=[[v-.52,-.371],[v-.076,-.38],[v+.165,-.155],[v+.171,.26],[v-.097,.49],[v-.64,.493]]
    for(let k=1;k<path.length;k++)layer('film',sign,path[k-1],path[k],ivory,filmUV)
    layer('brass',sign,[v+.173,-.117],[v+.173,.239],bronze)
    layer('pulse',sign,[v+.179,-.033],[v+.179,.094],ivory,(t,j)=>road?[gap*t,sign+19]:[sign*gap*t,sign+3])
    layer('lens',sign,[v+.202,-.109],[v+.202,.235],'#ffb55e')
    layer('light',sign,[v-.2,.497],[v-.266,.497],'#cb8249')
  }
  // Snap-on retainers wrap under the folds. The edge straps land at the
  // same height as the sagged bus rather than hovering over it.
  for(const t of compact?[.5]:[.194,.5,.806]){
    const center=sample(t,0,0)
    const [u,y]=center
    const w=sample(t,half,0)[2]
    const halfSling=t===.5?.43:.215
    l.beam('chrome',steel,[u,y-.49,w],[u,y-.49,-w],halfSling*2,.26)
    for(const sign of [-1,1]){
      const [,,v]=sample(t,sign*half,0)
      l.box('chrome',nickel,u,y+.021,v,halfSling*2,1.31,.205)
      l.box('copper',brass,u,y+.49,v-sign*.29,halfSling*2,.22,.723)
      // Each tie is retained by a pair of slender, swept spring clips.
      const top=compact?1.17:t===.5?Math.min(gap*.17,3.69):Math.min(gap*.091,1.61)
      for(const dir of [-1,1]){
        const a=[u+dir*halfSling*.39,y+.501,v]
        const b=[u+dir*top,-.94,sign*(half-.117)]
        l.beam('chrome','#778795',a,b,.168,.178)
        const facet=[a[0],a[1]+.16,a[2]+sign*.093]
        l.beam('copper',gold,facet,[b[0],b[1],b[2]+sign*.093],.066,.019)
        l.box('copper',gold,b[0],-1.109,b[2],.477,.332,.364)
      }
      if(t===.5){
        l.box('chip',graphite,u,y+.03,v+sign*.127,.659,.94,.123)
        l.box('light',amber,u,y+.03,v+sign*.211,.104,.614,.05)
      }
    }
  }
}

function capScrew(l,u,y,v,sign,r){
  const {strip}=l
  const side=(t,r,d)=>[u+r*cos(t*TAU),y+r*sin(t*TAU),sign*(v+d)]
  strip('nickel',8,(t,k)=>side(t,k?r*.66:r,k?.068:0),nickel,null,sign<0)
  strip('rubber',6,(t,k)=>side(t,k?.002:r*.681,.069),graphite,null,sign<0)
}
function jaw(l,u,sign){
  const {half,strip,box,compact,road}=l
  const v=half+.157
  const sx=compact?.26:road?.934:1,sy=compact?.62:1
  const center=compact?-1.17:-1.85
  // Block profile in side elevation, with clipped corners, rolled shoulders
  // and a black insert surrounding the recessed latch.
  const side=[[-2.4,-3.33],[-1.87,-3.96],[1.66,-3.96],[2.43,-3.18],[2.43,-.55],[1.83,.156],[-1.92,.156],[-2.4,-.392],[-2.4,-3.33]]
  function rim(t,d){
    const k=Math.min(7,Math.floor(t*8)),a=side[k],b=side[k+1]
    return [u+mix(a[0],b[0],t*8-k)*d*sx,center+(mix(a[1],b[1],t*8-k)+1.85)*d*sy]
  }
  function face(key,d0,h0,d1,h1,color){
    strip(key,8,(t,j)=>[...rim(t,j?d1:d0),sign*(v+(j?h1:h0))],color,null,sign<0)
  }
  face('nickel',1,-.282,1,.56,steel)
  face('nickel',1,.56,.902,.747,road?gold:nickel)
  face('nickel',.902,.747,.763,.747,ivory)
  face('rubber',.763,.747,.699,.598,graphite)
  face('rubber',.699,.598,.006,.598,graphite)
  if(compact){
    capScrew(l,u,center,v+.61,sign,.337)
    for(const dir of [-1,1]){
      box('copper',brass,u,center+dir*.58,sign*(v+.64),.53,.21,.071)
      box('light',amber,u,center+dir*.58,sign*(v+.688),.36,.086,.029)
    }
    return
  }
  for(const x of [-1,1])for(const y of [-1,1]){
    capScrew(l,u+x*1.79*sx,-1.85+y*1.37,v+.754,sign,.157)
  }
  for(let i=-2;i<=2;i++){
    const d=u+i*.469
    box('copper',brass,d,-1.81,sign*(v+.638),.297,1.73,.07)
    box('chip',graphite,d,-1.81,sign*(v+.683),.226,1.34,.056)
  }
  box('light',amber,u,-.823,sign*(v+.657),1.93,.129,.061)
}

export function terminals(l){
  const {half,from,to,box,profile,strip,trim,compact,road}=l
  const n=Math.floor(half*2/1.012)
  const k=trim/4.34
  for(const dir of [-1,1]){
    const edge=dir===1?to:from,u=edge-dir*2.31*k
    // Barrel of the termination sits underneath the walking surface.
    box('chip',graphite,u,compact?-1.25:-2.01,0,4.53*k,compact?2.18:3.68,half*2+.34)
    box('chrome',steel,u,compact?-2.35:-3.834,0,3.44*k,compact?.22:.42,half*2+.51)
    box('copper',gold,u,compact?-2.26:-3.674,0,4.39*k,compact?.101:.17,half*2+.58)
    for(const side of [-1,1])jaw(l,u,side)
    const s0=Math.min(edge,edge-dir*trim),s1=s0+trim
    profile('rubber',s0,s1,1,[[half,-.023],[-half,-.023]],'#273345')
    // Flush contacts and their bevelled tips form a clean joint with the
    // PCB edge. The rail, railside tactile strip and signalling stay clear.
    const pitch=(half*2-.33)/n
    for(let i=0;i<n;i++){
      const p=(i+.5-n/2)*pitch
      const w=pitch*.273
      if((l.rail&&abs(p)<2.03)||(road&&abs(p)-w<2.25))continue
      const u0=u-dir*1.69*k,u1=u+dir*1.78*k
      const contact=(t,k)=>[mix(u0,u1,t),-.013,p+(k?-1:1)*w]
      strip('pad',1,contact,i%4===3?'#e5c695':'#fffbf2',null,dir<0)
      strip('nickel',1,(t,j)=>[mix(u0,u0-.251*k*dir,t),-.012,p+(j?-1:1)*w*(1-.42*t)],silverTip,null,dir>0)
    }
    function seam(key,d,w,y,color){
      if(road){
        for(const side of [-1,1])profile(key,d-w,d+w,side,[[half,y],[2.25,y]],color)
      }else profile(key,d-w,d+w,1,[[half,y],[-half,y]],color)
    }
    for(const end of [-1,1]){
      seam('nickel',u+end*2.065*k,.136*k,-.007,steel)
    }
    if(compact||road)seam('brass',edge-dir*.109*k,.109*k,-.004,brass)
    else seam('brass',edge,.203,-.004,brass)
  }
}
const silverTip='#c6ac7d'
