import * as T from 'three/webgpu'
import {vertexColor,vec3} from 'three/tsl'
import {group,PI,V,printed,plane} from '../render/parts.js'
import {boards,mod,smooth,STEP} from './layout.js'
import {applyPoseToSkeleton,buildNearCommuterRig,createNearBodyMaterial} from './commuters/anatomy.js'
import {computeCommuterPose,solveArmPoleGrip} from './commuters/gait.js'
import {buildCommuterCast} from './commuters/paths.js'
import {createPortraits} from './commuters/portraits.js'

// Positions in the carriage's local frame (long axis +X, up Y, south +Z).
// Dimensions and seat centres are from art/claude/out/seats.json.
// Seated passengers above the wheel sets use aisle cushions. The outer
// seats leave too little space between the riders and the suspension.
const floor=.365,seatHeight=.485
export const riders=[
  // Cushion centre x, z, facing direction, action, wardrobe, head type
  [-8.25,.82,1,'window',5,6],[-7.47,-.82,-1,'phone',11,3],
  [-6.69,.82,1,'phone',22,0],[-5.91,-.82,-1,'window',25,4],
  [-3.57,1.24,1,'window',41,5],[-2.05,-.82,1,'window',14,7],
  [-1.27,1.24,-1,'phone',17,1],[1.07,1.24,1,'window',45,4],
  [1.85,-1.24,-1,'window',32,2],[3.65,1.24,1,'phone',24,3],
  [3.65,-1.24,1,'window',10,1],[6.77,-.82,1,'phone',34,6],
  [7.55,.82,-1,'window',3,0],[8.5,-.72,1,'window',39,5],
  [-5.46,.12,.21,'stand',15,3],
  [5.21,.017,-.26,'stand',2,4],[7.44,.06,.54,'stand',31,2],
]
// Exact vertical brass poles from art/claude/out/seats.json for standing riders 15, 16, 17
const poleAnchors={
  14:{pole:[-5.35,.55],side:-1,gripY:1.28},
  15:{pole:[5.35,.55],side:1,gripY:1.28},
  16:{pole:[7.62,.55],side:-1,gripY:1.27},
}
const modelY=(mode,sign)=>mode==='stand'||mode==='reader'?sign:sign*PI/2
export function createPassengers(world){
  // Defer building all the skinned bodies until a real carriage is close.
  let update
  const limit=world.hires?137:world.quality==='low'?38:72
  return time=>{
    if(!update){
      const close=world.trains.some(t=>t.root.position.distanceTo(world.camera.position)<=limit)
      if(!close||!world.heroModels?.tram)return
      update=passengerRig(world,limit)
    }
    update(time)
  }
}
function passengerRig(world,limit){
  // At most one train is ever within close viewing distance. The same cast
  // travels in the closest visible car, keeping the memory cost independent of fleet size.
  const cabin=group(world.scene,'Amber Line • passengers')
  const faces=createPortraits(cabin,{quality:world.quality,cabin:true})
  const windowSeat=world.quality==='low'?null:createPortraits(cabin,{quality:world.quality,cabin:true,closeup:true})
  const clothing=createNearBodyMaterial()
  clothing.emissiveNode=clothing.emissiveNode.add(vertexColor().rgb.mul(vec3(.385,.29,.216)))
  const cast=buildCommuterCast()
  const frames=[0,1,2].map(i=>{
    const frame=group(cabin,'Rider section '+i);frame.matrixAutoUpdate=false
    return frame
  })
  const marquee=printed(frames[0],'Cabin information',512,104,null,-5.825+.032,2.61,0,.995,.212,PI/2,0,1.8)
  for(const [i,x] of [-5.825,.6,5.825].entries())for(const s of [-1,1]){
    if(!i&&s===1)continue
    plane(frames[i],marquee.mesh.material,x+s*.032,2.61,0,.995,.212,s*PI/2)
  }
  let last=''
  function announce({at,next}){
    const text=(at<0?'NEXT   ':'NOW   ')+boards[at<0?next:at].station.toUpperCase()
    if(text===last)return
    last=text
    const c=marquee.ctx
    c.fillStyle='#070e13';c.fillRect(0,0,512,104)
    c.fillStyle='#ffbb55';c.font='800 38px "Barlow Condensed"';c.textBaseline='middle';c.textAlign='center'
    c.fillText('01    '+text,256,53,480)
    marquee.map.needsUpdate=true
  }
  const seated=[]
  for(const [i,[x,z,orientation,mode,id,face]] of riders.entries()){
    const seat=mode==='phone'||mode==='window'
    const reading=mode==='phone'||mode==='reader'
    const style={...cast[id].style,bagType:'none',longHair:face>=4,phaseOffset:reading?.14+i*.021:.57+i*.02}
    if(seat){
      style.longCoat=false
      style.archetype=i%3===2?2:1
      style.widthScale*=.932
    }
    if(i===7){style.coatColor='#437684';style.skinColor='#bd8560';style.hairColor='#392223'}
    if(i===9){style.coatColor='#ad6d40';style.hairColor='#272b30'}
    // Keep the woman at the window distinct from the rust coat outside.
    if(i===3){style.coatColor='#594675';style.hairColor='#422c1c'}
    if(i===13){style.coatColor='#34475a';style.scarfColor='#c89452'}
    const rig=buildNearCommuterRig(style,clothing,{castShadow:false,hasPhoneProp:reading})
    const body=rig.mesh
    body.visible=true;body.name='Passenger '+(i+1)
    frames[x>2.85?2:x< -2.85?0:1].add(body)
    body.position.set(x-(seat?.022*orientation:0),floor,z)
    body.scale.set(style.widthScale,style.heightScale,style.heightScale)
    body.rotation.y=modelY(mode,orientation)
    body.updateMatrix()
    const anchor=poleAnchors[i]||null
    let poleLocal=null
    if(anchor){
      const yaw=modelY(mode,orientation)
      const dx=anchor.pole[0]-x,dz=anchor.pole[1]-z
      const lx=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/style.widthScale
      const lz=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/style.heightScale
      poleLocal={side:anchor.side,target:{x:lx,y:anchor.gripY,z:lz}}
    }
    seated.push({rig,body,style,face,seat,reading,z,orientation,poleLocal})
  }
  const front=V(),view=V(),base=new T.Matrix4()
  return function update(time){
    const {camera,trains}=world
    if(!world.heroModels?.tram){cabin.visible=false;return}
    let best=Infinity,train=null
    camera.getWorldDirection(front)
    for(const {root} of trains){
      view.subVectors(root.position,camera.position)
      if(view.dot(front)<-12)continue
      const d=view.length()
      if(d>limit||d>=best)continue
      train=root;best=d
    }
    cabin.visible=!!train
    if(!train)return
    if(cabin.parent!==train)train.add(cabin)
    const {sections,pose:stop}=trains.find(t=>t.root===train)
    announce(stop)
    for(let j=0;j<3;j++){
      frames[j].matrix.copy(sections[j].matrix)
      frames[j].matrixWorldNeedsUpdate=true
    }
    faces.begin(time)
    windowSeat?.begin(time)
    const stopAge=mod(time,STEP)
    const readSign=t=>smooth(.9,2.6,t)*(1-smooth(5.8,7.4,t))
    for(let i=0;i<seated.length;i++){
      const {rig,body,style,face,seat,reading,z,orientation,poleLocal}=seated[i]
      const phase=time*.49+style.phaseOffset*9
      const gaze=seat&&!reading?Math.sign(z)*-orientation*.39:.095
      let lookYaw=gaze+Math.sin(phase)*.115
      let lookPitch=reading?.067:-.058+.099*Math.sin(phase*.61)
      let legRoom=0,footShiftX=0
      if(i===3){
        // Look down the cabin, then out of the window at the timetable.
        const readBoard=readSign(stopAge)
        lookYaw=.16*(1-readBoard)-.52*readBoard+.04*Math.sin(phase*.9)
        lookPitch=-.03*(1-readBoard)-.22*readBoard+.025*Math.sin(phase*.7)
        legRoom=-.03;footShiftX=.055
      }else if(i===14){
        // Standing hero rider gripping brass pole: glance ahead toward overhead cabin marquee & platform
        const marqueeGlance=smooth(.6,2.2,stopAge)*(1-smooth(4.8,6.4,stopAge))
        lookYaw=-.18+.36*marqueeGlance+.07*Math.sin(phase*.8)
        lookPitch=-.06-.12*marqueeGlance+.02*Math.sin(phase*.6)
      }
      const pose=computeCommuterPose({
        time,seatHeight,phaseOffset:style.phaseOffset,heightScale:style.heightScale,
        idleStyle:seat?'seated':reading?'phone':'stand',
        lookYaw,
        lookPitch,
        legRoom,
        footShiftX,
      })
      if(i===3){
        // Slight lean toward the timetable with a resting forearm.
        const readBoard=readSign(stopAge)
        // The pupils find the sign before the chin rises. Settle on the time
        // once the head catches up and relax the expression on departure.
        const lead=readSign(stopAge+.15)-readBoard
        pose.head.eyeX=-18*lead-.72*readBoard
        pose.head.eyeY=6.3*lead+.59*readBoard
        pose.head.blink=smooth(.762,.83,stopAge)*(1-smooth(.845,.95,stopAge))
        pose.head.smile=.067+.42*readSign(stopAge-.62)
        pose.torso.yaw-=.09*readBoard
        pose.torso.rx+=.025*readBoard
        pose.rightArm.upperPitch=.42+.06*readBoard
        pose.rightArm.upperRx=-pose.rightArm.upperPitch
        pose.rightArm.forearmPitch=pose.rightArm.upperPitch+.92
        pose.rightArm.forearmRx=-pose.rightArm.forearmPitch
        pose.rightArm.abductRz=-.11
        pose.rightArm.forearmPronation=.52
      }
      if(!seat){
        pose.torso.rz+=.014*Math.sin(2.2*time+style.phaseOffset)
        if(poleLocal){
          const arm=poleLocal.side>0?pose.leftArm:pose.rightArm
          const shoulder={x:poleLocal.side*rig.dims.shoulderHalfX,y:rig.dims.shoulderY,z:rig.dims.armZ}
          solveArmPoleGrip(arm,poleLocal.side,shoulder,poleLocal.target)
        }
      }
      applyPoseToSkeleton(rig.bones,pose,rig.dims)
      const portraits=(i===3&&windowSeat)||faces
      portraits.put(i,style,pose,base.multiplyMatrices(body.parent.matrix,body.matrix),face)
    }
    faces.end()
    windowSeat?.end()
  }
}
