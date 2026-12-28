// A 45-second edit of the tour. Picture in and out points fall on 24 fps
// boundaries. Every picture comes from the corresponding aspect's own render.
import {captions,subtitle} from './captions.mjs'
import {loadType,paintType} from './type.mjs'
import {signature,closeTime as fullCredit} from './signature.mjs'

export const length=45
export const closeTime=40.75
export const cuts=[
  [0,0,'Between the fans'],
  [4,7.375,'Processor'],
  [9.5,16.375,'Copper streets'],
  [11,35.25,'Amber Line'],
  [12.5,52.875,'Petal wave'],
  [15,77.25,'Aperture'],
  [17.5,94.25,'The workload'],
  [20,107.125,'Sixteen fins'],
  [22.5,117.875,'Vision Plaza'],
  [24.5,127,'Butterfly door'],
  [26,129,'Two seats'],
  [27,130.75,'Passengers'],
  [28.5,133,'The route'],
  [30,145,'Uplink'],
  [36.75,167.5,'A different city'],
  [closeTime,175.75,'Invitation'],
].map(([at,from,name])=>({at,from,name}))

export function picture(frame,rate=24){
  const c=cuts.findLast(c=>frame>=c.at*rate)
  return frame+(c.from-c.at)*rate
}

// The same readings and phrase boundaries used in the long edit.
// Where a sentence ends in the middle of a guide line, take only that sentence.
export const speech=[
  [.24,0],[5.625,3],[9.25,5],[12.67,15],[20.21,28,1],[22.89,31,1],
  [25,32],[31.29,36],[33.18,37],[37.12,42],[41.06,44]
].map(([at,id,n])=>{
  const words=captions.filter(c=>c.id===id).slice(0,n)
  const {start:from}=words[0]
  return {at,id,from,until:words.at(-1).end,words}
})
const round=t=>Math.round(t*1000)/1000
export const lines=speech.flatMap(({at,from,words})=>words.map(c=>({
  ...c,start:round(at+c.start-from),end:round(at+c.end-from),original:c.start
})))
const now=t=>lines.find(c=>c.start<=t&&t<c.end)
const board=(a,b,id,index)=>[a,b,{kind:'district',id,index,align:'top'}]
export const titles=[
  [0,3.71,{kind:'hook'}],
  board(7,9.5,'om',1),board(12.5,15,'win',2),board(15,17.5,'mac',3),
  board(17.5,20,'dgx',4),board(20,22.5,'halo',5),board(22.5,24.5,'fsd',6),
  board(30,32.5,'orbit',7),
  [36.75,40.5,{kind:'feature',id:'om',title:'Cobalt Night',sub:'Omarchy Theme Studio',align:'top',accent:'#c6caff'}],
  [closeTime,length,{kind:'end',title:'Circuit City',sub:'Explore all seven boards|Play in your browser',align:'center'}],
]
export function stillKey(t,layer){
  if(layer==='all')return 'frame'+t
  if(layer==='dialogue'){
    const c=now(t)
    return c&&c.id!==0&&c.id!==44?'line'+c.start:'blank'
  }
  return titles.some(([a,b])=>a<=t&&t<b)?'frame'+t:'blank'
}

export async function compose(){
  await loadType()
  return (g,t,layer='all')=>{
    g.save()
    g.imageSmoothingQuality='high'
    const typeBoxes=[]
    if(layer!=='dialogue'){
      for(const [a,b,cue] of titles){
        if(t<a||t>=b)continue
        typeBoxes.push(...paintType(g,{...cue,time:t-a,duration:b-a,shade:cue.kind==='district'?1.29:1}))
      }
    }
    const c=now(t)
    const cap=c&&layer!=='type'?subtitle(g,c.original):null
    const mark=layer==='dialogue'?null:signature(g,t+fullCredit-closeTime)
    g.restore()
    return {typeBoxes,cap,mark}
  }
}
