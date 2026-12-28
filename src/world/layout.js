import {lobbyHeight} from './omarchy/plan.js'
// Distances in metres. A board's local origin is the centre of its tram stop.
export const boards = [
  {id:'om', name:'Omarchy City', hardware:'Dell XPS 15', station:'Omarchy Central', x:0,z:0,w:310,d:214,mask:'#165358', light:'#5effcf', ink:'#072927', zone:'01',seed:11},
  {id:'win',name:'Windows',hardware:'HP Z8 Workstation', station:'Memory Gardens',x:360,z:0,w:290,d:246,mask:'#1c4262', light:'#73c8ff', ink:'#092243',zone:'02',seed:17},
  {id:'mac',name:'Mac', hardware:'Apple Silicon',station:'Silicon Quay',x:360,z:-288,w:250,d:196,mask:'#333f56',light:'#e2cbff', ink:'#262036',zone:'03',seed:24},
  {id:'dgx',name:'DGX District', hardware:'NVIDIA DGX H100',station:'Compute Exchange',x:0,z:-288,w:310,d:238,mask:'#2e4935',light:'#b6ff67', ink:'#192710',zone:'04',seed:29},
]
// The Amber Line serves the four large boards in order. Expansion boards
// share the walkable world, but have independent routes and landmarks.
export const haloBoard={id:'halo',name:'AMD Halo',hardware:'AMD Ryzen AI Halo',station:'Halo Pavilion',x:0,z:-138,w:86,d:48,mask:'#38232f',light:'#ff8459',ink:'#241522',zone:'05',seed:41}
export const fsdBoard={id:'fsd',name:'Autonomy Bay',hardware:'Tesla FSD computer',station:'Vision Plaza',x:0,z:196,w:252,d:116,mask:'#162e3b',light:'#ffc13c',ink:'#071422',zone:'06',seed:47}
export const orbitBoard={id:'orbit',name:'Starlink Port',hardware:'SpaceX AI · Starlink',station:'Orbital Exchange',x:360,z:205,w:252,d:130,mask:'#162442',light:'#87eeff',ink:'#080e29',zone:'07',seed:51}
export const allBoards=[...boards,haloBoard,fsdBoard,orbitBoard]
export const octagon=(w,d,r)=>[[-w,-d+r],[-w+r,-d],[w-r,-d],[w,-d+r],[w,d-r],[w-r,d],[-w+r,d],[-w,d-r]]
export function boardAt(x,z){
  if(onBoard(haloBoard,x,z))return haloBoard
  if(onBoard(fsdBoard,x,z))return fsdBoard
  if(onBoard(orbitBoard,x,z))return orbitBoard
  return boards[nearest(x,z)]
}
export function boardMounts(b){
  const [u,v,r]=b.id==='halo'?[37.1,18.5,2.04]:b.id==='fsd'?[118,42,3.7]
    :b.id==='orbit'?[117,51,3.7]:b.id==='mac'?[b.w/2-11,b.d/2-21.1,5.05]:[b.w/2-20,b.d/2-18,5.05]
  return [[u,v,r],[-u,v,r],[u,-v,r],[-u,-v,r]]
}
export const PLATFORM=4.9
export const GROUND=0
export const TRACK=0.21
export const LOOP=112
export const STEP=LOOP/4
export const STOP=6.5
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const mix=(x,y,t)=>x+(y-x)*t
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const mod=(n,len)=>((n%len)+len)%len
export function random(seed) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
}
export function nearest(x,z){
  return x<180 ? (z<-144?3:0) : (z<-144?2:1)
}
export function boardContour(b) {
  const w=b.w/2,d=b.d/2
  switch(b.id){
    case 'om':return [[-w,-d+17],[-w+17,-d],[-80,-d],[-80,-d+9],[-51,-d+9],[-51,-d],[43,-d],[43,-d+10],[95,-d+10],[95,-d],[w-11,-d],[w,-d+11],[w,18],[w-10,18],[w-10,d-8],[w-18,d],[79,d],[79,d-14],[35,d-14],[35,d],[-56,d],[-56,d-17],[-115,d-17],[-115,d],[-w+13,d],[-w,d-13]]
    case 'mac':return [[-w,-d+25],[-w+24,-d],[w-55,-d],[w-55,-d+12],[w-12,-d+12],[w,-d+24],[w,d-12],[w-12,d],[28,d],[28,d-9],[-28,d-9],[-28,d],[-w+34,d],[-w+34,d-16],[-w,d-16]]
    case 'win':return [[-w,-d+8],[-w+8,-d],[w,-d],[w,d-8],[w-8,d],[-w+50,d],[-w+50,d-8],[-w,d-8]]
    case 'halo':return octagon(w,d,5)
    case 'orbit':case 'fsd':return octagon(w,d,10)
    default:return octagon(w,d,12)
  }
}
for(const b of allBoards)b.polygon=boardContour(b)
export function onBoard(b,x,z) {
  x-=b.x;z-=b.z
  if(Math.abs(x)>b.w/2||Math.abs(z)>b.d/2) return false
  let hit=false
  const p=b.polygon
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [xi,zi]=p[i],[xj,zj]=p[j]
    if((zi>z)!=(zj>z)&& x<(xj-xi)*(z-zi)/(zj-zi)+xi) hit=!hit
  }
  return hit
}
// Straightaways meet two broad U bends. Parameter s is arc length.
const R=26, H=104-R, A=Math.PI*R/2, V=288-2*R
export const bend=2*H+2*A+V, circuit=(360+bend)*2
export const distance=[0,360,360+bend,720+bend,circuit]
function turn(s){
  if(s<H)return [s,0,0]
  s-=H
  if(s<A){const a=s/R;return [H+R*Math.sin(a),-R+R*Math.cos(a),a]}
  s-=A
  if(s<V)return [H+R,-R-s,Math.PI/2]
  s-=V
  if(s<A){const a=s/R+Math.PI/2;return [H+R*Math.sin(a),-288+R+R*Math.cos(a),a]}
  return [H-s+A,-288,Math.PI]
}
export function trackHeight(x,z){
  const d=Math.min(Math.abs(x),Math.abs(x-360))
  const lines=Math.min(Math.abs(z),Math.abs(z+288))
  if(lines>5)return TRACK
  return TRACK+(PLATFORM-TRACK)*(1-smooth(17,42,d))
}
export function pathAt(s) {
  s=mod(s,circuit)
  let x,z,angle
  if(s<360) {x=s;z=0;angle=0}
  else if(s<360+bend){[x,z,angle]=turn(s-360);x+=360}
  else if(s<720+bend){x=720+bend-s;z=-288;angle=Math.PI}
  else{[x,z,angle]=turn(s-720-bend); x=-x;z=-288-z;angle+=Math.PI}
  const y=trackHeight(x,z)
  const slope=(trackHeight(x+1*Math.cos(angle),z)-trackHeight(x-1*Math.cos(angle),z))/2
  return {x,z,y,angle,slope:Math.atan(slope)}
}
// Integrating a trapezoid speed profile keeps departure and arrival at rest.
function progress(t,a=.15) {
  t=clamp(t); return (t<a?t*t/(2*a): t>1-a?1-a-(1-t)**2/(2*a):t-a/2)/(1-a)
}
export function trainAt(time,number=0){
  const t=mod(time+number*STEP,LOOP), stop=Math.floor(t/STEP), local=t-stop*STEP
  const start=distance[stop],len=distance[stop+1]-start
  let s=start+len*progress((local-STOP)/(STEP-STOP))
  // At the final pedestrian crossing the express yields to walkers.
  if(stop===3) {
    const hold=circuit-57
    if(local<19.5)s=start+(hold-start)*progress((local-STOP)/(19.5-STOP),.12)
    else if(local<22.5)s=hold
    else s=hold+57*progress((local-22.5)/(STEP-22.5),.24)
  }
  const at=local<STOP?stop:-1
  return {...pathAt(s),s,at,from:stop,next:(stop+1)%4,local,number}
}
export function schedule(time,i){
  const since=mod(time,STEP)
  return [0,1,2].map(n=>({line:'01',to:boards[(i+1)%4].name,seconds:Math.max(0,Math.ceil(mod(STOP-since,STEP)+STEP*n))}))
}
export function trainDocked(time,index){
  if(mod(time,STEP)>=STOP) return null
  return mod(index-Math.floor(time/STEP),4)
}
export function withinLink(x,z){
  return (x>=110&&x<=255&&[0,-288].some(c=>Math.abs(z-c)<8.35))
    || (z>=-207&&z<=-80&&[-104,0,360,464].some(c=>Math.abs(x-c)<(c===0||c===360?5.45:7.95)))
    || (z>=90&&z<=139&&Math.abs(Math.abs(x)-104)<6.34)
    || (x>=125&&x<=235&&Math.abs(z-197)<5.43)
    || (z>=122&&z<=141&&Math.abs(x-360)<5.43)
    || onBoard(haloBoard,x,z)||onBoard(fsdBoard,x,z)||onBoard(orbitBoard,x,z)
}
export function platformY(x,z){
  // Approaches on both ends and a generous central ramp down to the boulevard.
  if(z>=2&&z<=12.5) return PLATFORM*clamp((37-Math.abs(x))/18)
  if(z>12.5&&z<37.5&&Math.abs(x)<=5.1) return PLATFORM*(37.5-z)/25
  return 0
}
export function walkHeight(x,z){
  if(!Number.isFinite(x+z))return NaN
  const b=boards[nearest(x,z)]
  if(!onBoard(b,x,z)&&!withinLink(x,z))return NaN
  const dx=x-b.x,dz=z-b.z
  const p=platformY(dx,dz)
  if(p)return p
  if(b.id==='om'&&Math.abs(dx)<15.1&&dz< -26.7&&dz> -51.31)return lobbyHeight(x,z)
  if(b.id==='om'&&Math.abs(dx+44.6)<2.13&&Math.abs(dz)<3.4)return TRACK*(1-smooth(2.3,3.4,Math.abs(dz)))
  if(Math.abs(dz)<2&&Math.abs(dx)<48) return trackHeight(x,z)
  return 0
}
