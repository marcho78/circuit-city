import {boards,clamp,mix,smooth,nearest,onBoard,walkHeight,pathAt,trainAt,trainDocked,PLATFORM,withinLink} from '../world/layout.js'
import {carriageFrame,pivots} from '../world/articulation.js'
import {onGallery,galleryHeight,lobbyFloor} from '../world/omarchy/plan.js'

const EYE=1.64
export const clampPitch=v=>clamp(v,-1.44,1.39)
const exp=(v,x,t,rate)=>mix(v,x,1-Math.exp(-t*rate))
export function district(x,z) {
  const i=nearest(x,z),b=boards[i]
  return {i,b,x:x-b.x,z:z-b.z}
}
export function solidOverlap(f,x,z,r) {
  if(f.ux!==undefined){
    const dx=x-f.x,dz=z-f.z
    if(Math.abs(dx)>f.w+r||Math.abs(dz)>f.w+r)return false
    return Math.abs(dx*f.ux+dz*f.uz)<f.w*.5+r&&Math.abs(dz*f.ux-dx*f.uz)<f.d*.5+r
  }
  const u=Math.abs(f.x-x),v=Math.abs(f.z-z)
  return f.circle?u*u+v*v<(f.w/2+r)**2:u<f.w/2+r&&v<f.d/2+r
}
export function validPoint(areas,x,z,prevY,r=.31){
  if(prevY===galleryHeight)return onGallery(x,z,r)
  const y=walkHeight(x,z)
  if(!Number.isFinite(y)||Math.abs(y-prevY)>.32)return false
  const {i,b,x:u,z:v}=district(x,z)
  if(!onBoard(b,x,z)&&!withinLink(x,z))return false
  if(Math.abs(v)<2.2&&Math.abs(u)<42.4)return false
  // The rails and metal edging in transit.platform project beyond the deck.
  // Guard both faces, including approaches from the street at y=0.
  const side=Math.abs(u)
  if(side>5.02-r&&side<37.08+r){
    if(v>12.17-r&&v<12.62+r)return false
    if(v>=12.5&&v<37.58+r&&side<5.30+r)return false
    if(side>18.92-r&&v>=2.2&&v<2.28+r)return false
  }
  if(Math.abs(v)<5.8&&Math.abs(v)>2.1&&Math.abs(u)>44&&Math.abs(u)<48.5&&Math.abs(u+46.68)<.48&&Math.abs(Math.abs(v)-3.24)<.57)return false
  for(const f of areas[i].solids)if(solidOverlap(f,u,v,r))return false
  return true
}

export class Pilot {
  constructor(areas){
    this.areas=areas
    this.speedX=0;this.speedZ=0;this.walkCycle=0;this.stride=0
    this.spawn(0)
  }
  spawn(i=0) {
    this.generation=(this.generation||0)+1
    const b=boards[i]
    this.x=b.x;this.z=b.z+7.75;this.floor=PLATFORM;this.eye=EYE+PLATFORM
    this.yaw=0;this.pitch=i===0?.25:.075
    this.speedX=this.speedZ=this.stride=0
    this.fly=false;this.carriage=null;this.wait=null;this.rideYaw=0;this.ridePitch=0
    this.exiting=true;this.cameraIndex=0
  }
  get local(){return district(this.x,this.z)}
  get atPlatform(){
    const {x,z}=this.local
    return !this.fly&&Math.abs(x)<19&&z>2&&z<12.65
  }
  get station(){return this.carriage?.from??this.local.i}
  get onRide(){return this.carriage!==null}
  get riding(){return this.wait!==null||this.onRide}
  get upstairs(){return !this.fly&&this.floor===galleryHeight}
  lift(up){
    this.spawn(0)
    this.x=0;this.z=up?-28.365:-31.17
    this.eye=(this.floor=up?galleryHeight:lobbyFloor)+EYE
    this.yaw=Math.PI;this.pitch=up?-.45:-.058
  }
  turn(dx,dy){
    if(this.onRide){
      this.rideYaw+=this.cameraIndex?dx:-dx
      this.ridePitch=clamp(this.ridePitch+(this.cameraIndex?dy:-dy),this.cameraIndex?-.92:-.3,this.cameraIndex?.92:.53)
      return
    }
    this.yaw+=dx;this.pitch=clampPitch(this.pitch+dy)
  }
  toggleFlight(){
    if(this.riding)return false
    if(this.fly){
      const base=onGallery(this.x,this.z)&&this.eye>42?galleryHeight:walkHeight(this.x,this.z)
      if(validPoint(this.areas,this.x,this.z,base)){
        this.eye=base+EYE;this.floor=base;this.pitch=clamp(this.pitch,-.43,.36)
      }else {this.spawn(this.local.i);return true}
    }else {
      this.eye=Math.max(20,this.eye+12)
      this.pitch=-.34
    }
    this.fly=!this.fly
    this.speedX=this.speedZ=0
    return true
  }
  board(time){
    if(this.onRide){
      this.exiting=!this.exiting
      if(this.exiting&&this.carriage.at>=0){
        this.origin=this.carriage.at;this.departed=false
      }
      return 'exit'
    }
    if(this.wait!==null){this.wait=null;return 'cancel'}
    if(!this.atPlatform)return 'away'
    const {i}=this.local,n=trainDocked(time,i)
    if(n===null){this.wait=i;this.yaw=0;this.pitch=.095;return 'wait'}
    this.startRide(n,time);return 'go'
  }
  startRide(n,time){
    this.carriage=trainAt(time,n)
    this.origin=this.carriage.from
    this.since=time
    this.departed=false;this.wait=null;this.exiting=true
    this.rideYaw=0;this.ridePitch=0;this.cameraIndex=0
    this.speedX=this.speedZ=0
  }
  cycleCamera(){
    this.cameraIndex=(this.cameraIndex+1)%3
    this.rideYaw=this.ridePitch=0
  }
  ride(time){
    if(this.wait!==null){
      const n=trainDocked(time,this.wait)
      if(n!==null)this.startRide(n,time)
    }
    if(!this.onRide)return
    const p=this.carriage=trainAt(time,this.carriage.number)
    this.x=p.x;this.z=p.z;this.eye=p.y+4.5
    if(p.at<0||p.from!==this.origin)this.departed=true
    if(this.departed&&this.exiting&&p.at>=0&&p.local>.54){
      this.spawn(p.at)
      return 'arrive'
    }
  }
  tryMove(dx,dz){
    const x=this.x+dx,z=this.z+dz
    if(this.floor<1.95&&this.vehicleAt?.(x,z))return false
    if(!validPoint(this.areas,x,z,this.floor))return false
    if(!this.upstairs)this.floor=walkHeight(x,z)
    this.x=x;this.z=z
    return true
  }
  walk(dt,input,reduce=false,third=false) {
    if(this.riding)return
    let {side=0,forward=0,up=0,fast=false}=input
    const len=Math.max(1,Math.hypot(side,forward))
    const footSpeed=third?(fast?6.6:input.slow?2.2:3.6):(fast?11.6:5.45)
    const speed=(this.fly?(fast?85:37):footSpeed)/len
    const f=Math.cos(this.yaw),s=Math.sin(this.yaw)
    const ahead=forward*speed*(this.fly?Math.cos(this.pitch):1)
    this.speedX=exp(this.speedX,side*speed*f-s*ahead,dt,13)
    this.speedZ=exp(this.speedZ,-side*speed*s-f*ahead,dt,13)
    const dx=this.speedX*dt,dz=this.speedZ*dt
    if(this.fly){
      this.x=clamp(this.x+dx,-240,605);this.z=clamp(this.z+dz,-498,350)
      this.eye=clamp(this.eye+dt*(Math.sin(this.pitch)*forward+up)*speed,3,470)
      return
    }
    let moved=false
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.147))
    for(let j=0;j<n;j++){
      if(dx&&this.tryMove(dx/n,0))moved=true
      if(dz&&this.tryMove(0,dz/n))moved=true
    }
    this.stride=exp(this.stride,reduce||!moved?0:clamp(Math.hypot(this.speedX,this.speedZ)/6),dt,10)
    this.walkCycle+=moved?dt*(fast?15:10.3):0
    this.eye=exp(this.eye,this.floor+EYE+Math.sin(this.walkCycle)*.032*this.stride,dt,24)
  }
  view(time) {
    const p=this.carriage
    if(p) {
      if(this.cameraIndex){
        // The cabin viewpoint must ride the same rigid section as its seat.
        // The trailing end of the front car swings 80 cm off-axis in a turn.
        const front=this.cameraIndex===1
        const q=carriageFrame(p.s,pivots[2])
        const dx=(front?9.185:6.9)-pivots[2],dy=front?1.62:1.72,dz=front?-.3:-.335
        const h=dx*Math.cos(q.slope)-dy*Math.sin(q.slope)
        const y=q.y+dx*Math.sin(q.slope)+dy*Math.cos(q.slope)
        const a=q.angle,c=Math.cos(a),s=Math.sin(a)
        const eye=[q.x+h*c+dz*s,y,q.z-h*s+dz*c]
        return {p:eye,yaw:a+(front?-1.518:1.628)+this.rideYaw,pitch:(front?q.slope-.061:-q.slope-.028)+this.ridePitch,fov:73}
      }
      // Cross to the north shoulder as we reach Omarchy's deep shelter.
      const rear=pathAt(p.s-19.35)
      const s=Math.sin(this.rideYaw),c=Math.cos(this.rideYaw)
      const clear=1-smooth(24,68,Math.hypot(rear.x,rear.z))
      const right=5.75-11.5*clear
      // Orbit along the track so a turn does not swing the boom through a
      // tower. Reduce its reach near the signal gantries and sheltered stops.
      const q=pathAt(p.s-19.35*c+right*s)
      const limit=-1.8-3.95*smooth(40,56,Math.hypot(q.x+70,q.z+10))
      const lateral=clamp(19.35*s+right*c,Math.min(right,limit),5.75)
      const cam=[q.x+lateral*Math.sin(q.angle),mix(p.y,q.y,.3)+9+Math.sin(this.ridePitch)*4,q.z+lateral*Math.cos(q.angle)]
      for(const b of boards){
        if(Math.abs(p.z-b.z)>6)continue
        const span=1-smooth(28,b.id==='om'?80:39,Math.abs(cam[0]-b.x))
        if(cam[2]>b.z+1.27)cam[2]=mix(cam[2],b.z+1.27,span)
      }
      const look=[p.x+2.75*Math.cos(p.angle),p.y+2.39,p.z-2.75*Math.sin(p.angle)]
      return {p:cam,look,fov:65}
    }
    return {p:[this.x,this.eye,this.z],yaw:this.yaw,pitch:this.pitch,roll:Math.cos(this.walkCycle*.5)*this.stride*.003,fov:this.fly?65:69}
  }
}
