import * as T from 'three/webgpu'
import {vertexColor,vec3} from 'three/tsl'
import {STEP,PLATFORM,clamp,mix,mod,smooth} from './layout.js'
import {BONES,applyPoseToSkeleton,buildNearCommuterRig,createNearBodyMaterial} from './commuters/anatomy.js'
import {GAIT_DIMS,computeCommuterPose,solveLegIK} from './commuters/gait.js'
import {createPortraits} from './commuters/portraits.js'

const {sin,cos,PI,abs,min,max,hypot}=Math
const floor=.365,tread=.182,period=STEP*5

function hitsSolid(solids,u,v,r=.4){
  if(!solids)return false
  for(let k=0;k<solids.length;k++){
    const f=solids[k]
    if(f.ux!==undefined){
      const dx=u-f.x,dz=v-f.z
      if(abs(dx)>f.w+r||abs(dz)>f.w+r)continue
      if(abs(dx*f.ux+dz*f.uz)<f.w*.5+r&&abs(dz*f.ux-dx*f.uz)<f.d*.5+r)return true
    }else{
      const dx=abs(f.x-u),dz=abs(f.z-v)
      if(f.circle?dx*dx+dz*dz<(f.w*.5+r)**2:dx<f.w*.5+r&&dz<f.d*.5+r)return true
    }
  }
  return false
}

function isSafePlatformPos(world,x,z){
  if(abs(x)>17.4||z<3.25||z>11.75)return false
  if(x>=3.8&&x<=8.2&&z>=2.8&&z<=4.35)return false
  return !hitsSolid(world.areas?.[0]?.solids,x,z,.4)
}

function clampSafePlatformOffset(world,x,z,tx,tz,maxShift){
  const mag=hypot(tx,tz)
  if(mag<1e-4)return [0,0]
  const scale=mag>maxShift?maxShift/mag:1
  const bx=tx*scale,bz=tz*scale
  for(const f of [1,.75,.5,.25]){
    const ox=bx*f,oz=bz*f
    if(isSafePlatformPos(world,x+ox,z+oz))return [ox,oz]
  }
  return [0,0]
}

// Heel placements in the station frame, relative to platform height. The sole
// is longer in front of the ankle, so each direction uses its own stair mark.
const aisle=[0,.105,0,floor],display=[4.32,7.33,165],queue=[-1.73,3.78,159]
function walk(start,dt,marks){
  const points=marks.map(([x,z,bearing,y=0])=>({x,y,z,h:bearing*PI/180}))
  points.unshift(points[0])
  points.push(points.at(-1))
  return {start,dt,points}
}
const route=[
  walk(.27,.458,[
    aisle,[-.054,.67,0,floor],[-.021,1.272,0,floor],[0,1.777,0,tread],
    [.019,2.263,8],[.17,2.835,23],[.498,3.37,36],[.918,3.848,41],
    [1.323,4.36,31],[1.56,4.93,18],[1.68,5.54,11],[1.81,6.145,15],
    [2.01,6.74,25],[2.35,7.265,38],[2.81,7.665,56],[3.336,7.896,77],
    [3.808,7.912,104],[4.151,7.714,135],display
  ]),
  // The way back follows the rear edge of the concourse. Leave both the
  // ramp and the sightline at the player's starting position open.
  walk(12.6,.444,[
    display,[4.42,7.366,95],[4.664,7.425,90],[4.55,7.79,5],
    [4.42,8.33,-25],[4.089,8.856,-39],[3.63,9.327,-49],
    [3.071,9.705,-61],[2.467,9.997,-70],[1.84,10.184,-79],
    [1.216,10.26,-88],[.585,10.24,-97],[-.032,10.107,-110],
    [-.62,9.833,-125],[-1.085,9.42,-142],[-1.42,8.867,-158],
    [-1.591,8.269,-169],[-1.666,7.629,-177],[-1.685,6.983,-180],
    [-1.694,6.328,-180],[-1.71,5.677,-179],[-1.76,5.036,-178],
    [-1.797,4.429,-181],[-1.797,3.986,-190],[queue[0],queue[1],-201]
  ]),
  walk(STEP+2.18,.425,[
    queue,[-1.354,3.439,124],[-.857,3.153,122],[-.35,2.807,138],
    [-.053,2.336,163],[0,1.882,180,tread],[0,1.384,180,floor],
    [-.051,.793,180,floor],[-.04,.303,180,floor],[0,.105,133,floor],[0,.105,108,floor]
  ]),
  walk(period-1.96,.434,[
    [0,.105,108,floor],[0,.105,52,floor],[0,.105,27,floor],aisle
  ])
]

// The stance shoe stays fixed while the free shoe passes it. Descending puts
// the heel beyond the riser before lowering it. Ascending reverses the order.
function sole(a,b,side,t,planted,amount){
  const change=b.y-a.y
  const stride=clamp(hypot(b.x-a.x,b.z-a.z)+abs(b.h-a.h)*.28)
  const u=change<0?smooth(.082,.783,t):change>0?smooth(.317,.963,t):smooth(.052,.984,t)
  const two=abs(change)>.3
  const v=change<0?smooth(two ? .375 : .625,.992,t):change>0?smooth(.076,two ? .642 : .398,t):u
  const h=mix(a.h,b.h,u)
  const lift=planted?0:(change ? .057 : .038+.044*stride)*sin(PI*smooth(.046,.989,t))
  const pitch=amount*(planted?-.122*(1-smooth(0,.18,t))+.211*smooth(.808,1,t):mix(.211,-.122,u))
  const roll=max(-.071*pitch,.142*pitch)
  const z=mix(a.z,b.z,u)-side*.103*sin(h)
  // The fixed sill has raised anti-slip ridges, 6 mm above the cabin floor.
  const ridges=.006*smooth(1.19,1.265,z)*(1-smooth(1.565,1.69,z))
  return {
    x:mix(a.x,b.x,u)+side*.103*cos(h),
    z,y:mix(a.y,b.y,v)+lift+roll+ridges,h,pitch,side,planted
  }
}

function sample(age){
  const {start,dt,points}=route.findLast(r=>age>=r.start)||route[0]
  const count=points.length-2
  const step=clamp((age-start)/dt,0,count)
  const i=min(Math.floor(step),count-1),t=step-i
  const a=points[i],b=points[i+1],c=points[i+2]
  const before=.5*(1-t)**2,after=.5*t*t
  const blend=k=>before*a[k]+(1-before-after)*b[k]+after*c[k]
  const speed=hypot((b.x-a.x)*(1-t)+(c.x-b.x)*t,(b.z-a.z)*(1-t)+(c.z-b.z)*t)/dt
  const side=i%2?-1:1
  const weight=smooth(0,.75,step)*smooth(0,.75,count-step)
  const amount=weight*min(1,speed*1.2)
  // Start bending the supporting knee before the next foot lands down a
  // stair. On the climb, take the weight after the leading shoe has landed.
  const level=b.y-max(0,b.y-a.y)*(1-smooth(.04,.905,t))-max(0,b.y-c.y)*smooth(.055,.985,t)
  const bob=a.y===c.y ? .056 : .021
  const compression=.013+(.08-bob*sin(t*PI)**2)*smooth(0,1.14,speed)
  return {
    x:blend('x'),y:level,z:blend('z'),heading:blend('h'),speed,compression,
    phase:(step*.5)%1,
    feet:[sole(b,b,side,t,true,amount),sole(a,c,-side,t,false,amount)]
  }
}

// Four riders and one transfer make a five-person relay. The rider who visits
// the timetable catches the following service, staying aboard for one circuit.
// A time seek always yields the same identities and the same numerical poses.
export function transferAt(time,id){
  const visit=id+5*Math.floor((time-id*STEP)/period)
  const age=mod(time-id*STEP,period)
  const train=age>=STEP+5.53?mod(-visit-1,4):null
  return {...sample(age),age,train}
}

const q=new T.Quaternion(),rot=new T.Euler(0,0,0,'YXZ')
const hip=new T.Vector3(),zero={x:0,y:0,z:0}
const ankleHeight=GAIT_DIMS.SOLE_OFFSET

// The shared rig solves in the sagittal plane. Tilt that plane sideways for
// each stance foot, then undo the tilt at the ankle to keep the sole level.
function plant(rig,pose,s,style){
  const {bones,dims}=rig
  applyPoseToSkeleton(bones,pose,dims)
  const pelvis=bones[BONES.PELVIS]
  const hs=style.heightScale,ws=style.widthScale
  const sn=sin(s.heading),cs=cos(s.heading)
  let y=s.y+hs*(GAIT_DIMS.HIP_Y-s.compression-pose.pelvis.y)
  for(const f of s.feet){
    hip.set(f.side*dims.hipHalfX,0,0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
    const x=f.x-s.x,z=f.z-s.z
    f.dx=(x*cs-z*sn)/ws-hip.x
    f.dz=(x*sn+z*cs)/hs-hip.z
    f.dy=ankleHeight-hip.y
    // Let the pelvis take up the change in level before a leg reaches full
    // extension. Keep the torso and portrait in the same frame as the hips.
    const limit=f.y+hs*(f.dy+Math.sqrt(max(0,.815**2-f.dx**2-f.dz**2)))
    y=min(y,limit)-.005*max(0,1-abs(y-limit)/.02)**2
  }
  for(const f of s.feet){
    const dy=f.dy+(f.y-y)/hs
    const roll=Math.atan2(f.dx,-dy)
    const leg=solveLegIK(zero,{x:0,y:-hypot(f.dx,dy),z:f.dz})
    const index=f.side>0?BONES.THIGH_L:BONES.THIGH_R
    bones[index].quaternion.setFromEuler(rot.set(leg.thighRx,0,roll,'ZXY'))
      .premultiply(q.copy(pelvis.quaternion).invert())
    bones[index+1].rotation.set(leg.shinRx-leg.thighRx,0,0)
    q.setFromEuler(rot.set(leg.shinRx,0,roll,'ZXY')).invert()
    bones[index+2].quaternion.setFromEuler(rot.set(f.pitch,f.h-s.heading,0,'YXZ')).premultiply(q)
    bones[index+3].rotation.set(-.57*f.pitch,0,0)
  }
  return y
}

function poseAt(s,style,time){
  const {age:t,speed,phase}=s
  const beat=(a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t))
  const down=beat(.35,1.34,1.87,2.58)+beat(30.64,31.66,32.47,33.18)
  // After stepping cleanly off the sill, look ahead then glance left & slightly up toward the incoming timetable sign
  const glance=beat(2.35,3.15,4.15,4.95)
  const arriving=beat(23.62,24.41,25.92,27.71)
  const board=beat(6.68,8.6,11.88,13.36)
  const lookYaw=.34*glance+board*(.395-.57*smooth(7.93,9.08,t))+.58*arriving+.08*sin(time*.847+style.phaseOffset*10)
  const lookPitch=.32*down-.11*glance-.168*board-.09*arriving-.054+.034*sin(time*1.58)
  // Keep the gait oscillator on heel contacts even at changing speeds.
  const cycle=(1.18+.56*clamp(speed/2,0,1.1))*style.heightScale
  const pose=computeCommuterPose({
    speed,arcDist:(phase-style.phaseOffset)*cycle,time,phaseOffset:style.phaseOffset,
    heightScale:style.heightScale,lookYaw,lookPitch
  })
  // Compare the departure board with the watch on the left wrist. Start
  // lifting the elbow before lowering the eyes and turn the dial inwards.
  const raise=beat(9.73,10.425,11.21,11.95)
  if(raise>0){
    const arm=pose.leftArm,read=beat(9.92,10.5,11.18,11.69)
    arm.upperRx=mix(arm.upperRx,-.545,raise)
    arm.forearmRx=mix(arm.forearmRx,-2.2,raise)
    arm.upperYaw=mix(arm.upperYaw,-.65,raise)
    arm.abductRz=mix(arm.abductRz,.54,raise)
    arm.forearmPronation=mix(arm.forearmPronation,-1.62,raise)
    arm.fingerCurl=mix(arm.fingerCurl,.65,raise)
    pose.head.yaw=mix(pose.head.yaw,.247,read)
    pose.head.rx=mix(pose.head.rx,.627,read)
  }
  pose.torso.rz+=.014*sin(2.21*time)*beat(34,35,136,138)
  return pose
}

// Five different silhouettes. The scarf, jacket or backpack forms an easily
// recognised patch of colour through both the door and the tinted windows.
const travellers=[
  {face:2,coatColor:'#157878',skinColor:'#975b40',hairColor:'#211d23',heightScale:1.018,archetype:1,hasScarf:true,scarfColor:'#ffd4a4'},
  {face:4,coatColor:'#a05671',skinColor:'#ebbc97',hairColor:'#45262b',heightScale:.955,archetype:2,bagType:'satchel'},
  {face:0,coatColor:'#c8a677',skinColor:'#c88d68',hairColor:'#bdb8a9',heightScale:1.032,archetype:1,hasScarf:true},
  {face:3,coatColor:'#335688',skinColor:'#e7ad80',hairColor:'#473734',heightScale:1.005,archetype:2,
    bagType:'backpack',bagColor:'#be8044',shoeStyle:'sneaker',soleColor:'#d8d3c8'},
  {face:5,coatColor:'#b55336',skinColor:'#c98e68',hairColor:'#271e21',heightScale:.973,archetype:1,
    hasScarf:true,scarfColor:'#87dfd0',trouserColor:'#343644',shoeStyle:'boot'}
].map((style,i)=>({
  shirtColor:'#f1e3c6',trouserColor:'#303844',shoeColor:'#332b2a',scarfColor:'#335471',bagColor:'#66412a',
  buildRatio:style.face>=4?.943:1.033,widthScale:.977,phaseOffset:.13+i*.17,
  hasWatch:true,longHair:style.face>=4,satchelMode:'crossbody',...style
}))

// The street blazers hang straight from the waist. On the higher stair, let
// the two halves of the hem lift with the corresponding thigh instead (skipping bomber ribbed waists).
function tailorHem(mesh){
  const {position,skinWeight,skinIndex,aMat}=mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    if(y<.77||y>.865||skinIndex.getX(i)!==BONES.PELVIS||aMat.getX(i)<.835||aMat.getZ(i)>1.5)continue
    const turn=.91*smooth(-.045,.074,position.getZ(i))
    const left=smooth(-.051,.051,position.getX(i))
    skinIndex.setXYZW(i,BONES.PELVIS,BONES.THIGH_L,BONES.THIGH_R,0)
    skinWeight.setXYZW(i,1-turn,turn*left,turn*(1-left),0)
  }
}

// Two contact shadows per pair of shoes. Keep each shadow on one level of
// the threshold. The tram interior and its shadows share the same bone frame.
function shadows(root){
  const data=new Uint8Array(64*64*4)
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const d=hypot(x-31.5,y-31.5)/32
    data[(64*y+x)*4+3]=Math.round(219*(1-smooth(.12,1,d)))
  }
  const map=new T.DataTexture(data,64,64)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),mat,10)
  shade.name='Transfer · foot contacts'
  shade.frustumCulled=false
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(shade)
  const m=new T.Matrix4(),scale=new T.Vector3()
  return {
    begin(){shade.count=0},
    put(f,base){
      let z=f.z+.05*cos(f.h)
      const x=f.x+.05*sin(f.h)
      const floorY=z<1.67?floor:z<1.988?tread:0
      const opacity=1-smooth(.02,.165,f.y-floorY)
      if(opacity<=0)return
      if(floorY===tread)z=clamp(z,1.815,1.843)
      else if(floorY===floor)z=min(z,1.479)
      else z=max(z,2.182)
      m.makeRotationY(f.h).scale(scale.set(.248*opacity,1,(floorY===tread?.326:.44)*opacity))
      m.setPosition(x,floorY+.019,z).premultiply(base)
      shade.setMatrixAt(shade.count++,m)
    },
    end(){shade.visible=shade.count>0;shade.instanceMatrix.needsUpdate=shade.visible}
  }
}

export function createBoarding(world){
  const root=new T.Group()
  root.name='Amber Line • Omarchy transfer'
  world.scene.add(root)
  const rigs=[],base=new T.Matrix4(),projection=new T.Matrix4(),scale=new T.Vector3()
  const view=new T.Frustum(),bounds=new T.Sphere(new T.Vector3(),1.55)
  const radius=world.hires?185:world.quality==='low'?75:125
  const avoidState=new Map()
  let lastThirdTime=NaN
  let faces,contacts,material

  function build(id){
    const rig=buildNearCommuterRig(travellers[id],material,{castShadow:world.quality!=='low'})
    tailorHem(rig.mesh)
    rig.mesh.matrixAutoUpdate=false
    rig.mesh.name='Transfer · rider '+id
    root.add(rig.mesh)
    return rig
  }
  return time=>{
    root.visible=false
    // A load failure leaves the closed, lightweight proxy in service.
    if(!world.heroModels?.tram||!world.trains.every(tram=>tram.doors))return
    const camera=world.camera
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    view.setFromProjectionMatrix(projection,camera.coordinateSystem)

    // Third-person camera & hero clearance (strictly active ONLY while world.avatar?.root.visible)
    const heroRoot=world.avatar?.root
    const thirdPerson=Boolean(heroRoot?.visible&&camera?.position)
    let tpDt=0,hx=0,hy=0,hz=0,cx=0,cy=0,cz=0,cfx=0,cfy=0,cfz=-1,armDist=0
    if(thirdPerson){
      if(Number.isFinite(lastThirdTime)&&time>=lastThirdTime&&time-lastThirdTime<=.5){
        tpDt=time-lastThirdTime
      }else{
        avoidState.clear()
      }
      lastThirdTime=time
      hx=heroRoot.position.x;hy=heroRoot.position.y;hz=heroRoot.position.z
      cx=camera.position.x;cy=camera.position.y;cz=camera.position.z
      const ce=camera.matrixWorld.elements
      const fl=hypot(ce[8],ce[9],ce[10])||1
      cfx=-ce[8]/fl;cfy=-ce[9]/fl;cfz=-ce[10]/fl
      armDist=hypot(hx-cx,(hy+1.38)-cy,hz-cz)
    }else if(avoidState.size>0||Number.isFinite(lastThirdTime)){
      avoidState.clear()
      lastThirdTime=NaN
    }

    for(const rig of rigs)if(rig)rig.mesh.visible=false
    for(let id=0;id<travellers.length;id++){
      let s=transferAt(time,id)
      if(s.train!==null){
        const tram=world.trains[s.train]
        if(!tram.sections||!world.heroModels.tram[s.train]?.visible)continue
        base.multiplyMatrices(tram.root.matrix,tram.sections[1].matrix)
      }else base.makeTranslation(0,PLATFORM,0)

      if(thirdPerson){
        let mem=avoidState.get(id)
        if(!mem){
          mem={ox:0,oz:0,heroSide:0,camSide:0,hidden:false}
          avoidState.set(id,mem)
        }
        const style=travellers[id]
        if(s.train===null){
          const wy=PLATFORM+s.y
          const dHeroRaw=hypot(s.x-hx,s.z-hz)
          const dCamRaw=hypot(s.x-cx,s.z-cz)
          let tx=0,tz=0
          // Keep train sill/stairs untouched (s.z <= 2.35); smoothly taper avoidance back to 0 approaching doorway
          const deckWeight=smooth(2.35,3.35,s.z)
          if(deckWeight>0){
            const isWalker=s.speed>.08
            const fx=sin(s.heading),fz=cos(s.heading)
            const rx=cos(s.heading),rz=-sin(s.heading)
            if(abs(wy-hy)<1.55){
              if(isWalker){
                const dx=s.x-hx,dz=s.z-hz
                const along=dx*fx+dz*fz,lat=dx*rx+dz*rz
                if(abs(along)<2.35&&abs(lat)<1.85){
                  if(!mem.heroSide)mem.heroSide=lat>=-.06?1:-1
                  const okMain=isSafePlatformPos(world,s.x+rx*mem.heroSide*1.12,s.z+rz*mem.heroSide*1.12)
                  if(!okMain&&isSafePlatformPos(world,s.x-rx*mem.heroSide*1.12,s.z-rz*mem.heroSide*1.12)){
                    mem.heroSide=-mem.heroSide
                  }
                  const bell=smooth(2.35,.55,abs(along))
                  const need=max(0,1.12-lat*mem.heroSide)
                  tx+=rx*mem.heroSide*need*bell
                  tz+=rz*mem.heroSide*need*bell
                }else if(dHeroRaw>2.95)mem.heroSide=0
              }else if(dHeroRaw<1.18){
                const inv=dHeroRaw>.05?1/dHeroRaw:0
                const ux=inv?(s.x-hx)*inv:rx,uz=inv?(s.z-hz)*inv:rz
                const need=max(0,1.02-dHeroRaw)
                tx+=ux*need;tz+=uz*need
              }
            }else if(dHeroRaw>2.95)mem.heroSide=0

            if(isWalker&&cy>=wy-.35&&cy<=wy+2.35){
              const cdx=s.x-cx,cdz=s.z-cz
              const cAlong=cdx*fx+cdz*fz,cLat=cdx*rx+cdz*rz
              if(abs(cAlong)<2.55&&abs(cLat)<2.05){
                if(!mem.camSide){
                  const pPlusX=s.x+rx*1.68,pPlusZ=s.z+rz*1.68
                  const pMinusX=s.x-rx*1.68,pMinusZ=s.z-rz*1.68
                  const okPlus=isSafePlatformPos(world,pPlusX,pPlusZ)
                  const okMinus=isSafePlatformPos(world,pMinusX,pMinusZ)
                  if(okPlus&&!okMinus)mem.camSide=1
                  else if(okMinus&&!okPlus)mem.camSide=-1
                  else{
                    const dPlus=hypot(pPlusX-hx,pPlusZ-hz),dMinus=hypot(pMinusX-hx,pMinusZ-hz)
                    mem.camSide=abs(cLat)>.28?(cLat>0?1:-1):(dPlus>=dMinus?1:-1)
                  }
                }
                const okCur=isSafePlatformPos(world,s.x+rx*mem.camSide*1.3,s.z+rz*mem.camSide*1.3)
                if(!okCur&&isSafePlatformPos(world,s.x-rx*mem.camSide*1.3,s.z-rz*mem.camSide*1.3)){
                  mem.camSide=-mem.camSide
                }
                const bellC=smooth(2.55,.5,abs(cAlong))
                const needC=max(0,1.68-cLat*mem.camSide)
                tx+=rx*mem.camSide*needC*bellC
                tz+=rz*mem.camSide*needC*bellC
              }else if(dCamRaw>3.2)mem.camSide=0
            }else if(dCamRaw>3.2)mem.camSide=0

            tx*=deckWeight;tz*=deckWeight
            ;[tx,tz]=clampSafePlatformOffset(world,s.x,s.z,tx,tz,(isWalker?1.35:.58)*deckWeight)
          }else{
            mem.heroSide=0;mem.camSide=0
          }

          if(tpDt>0){
            const alpha=1-Math.exp(-tpDt*5.5)
            let stepX=(tx-mem.ox)*alpha,stepZ=(tz-mem.oz)*alpha
            const stepLen=hypot(stepX,stepZ),maxStep=1.45*tpDt
            if(stepLen>maxStep&&stepLen>1e-6){stepX*=maxStep/stepLen;stepZ*=maxStep/stepLen}
            let candX=mem.ox+stepX,candZ=mem.oz+stepZ
            const maxAllowed=1.35*deckWeight
            const candLen=hypot(candX,candZ)
            if(candLen>maxAllowed&&candLen>1e-6){candX*=maxAllowed/candLen;candZ*=maxAllowed/candLen}
            if(deckWeight<=0||(abs(candX)<1e-4&&abs(candZ)<1e-4)){
              mem.ox=deckWeight<=0?0:candX;mem.oz=deckWeight<=0?0:candZ
            }else if(isSafePlatformPos(world,s.x+candX,s.z+candZ)){
              mem.ox=candX;mem.oz=candZ
            }else{
              ;[mem.ox,mem.oz]=clampSafePlatformOffset(world,s.x,s.z,candX,candZ,maxAllowed)
            }
          }else if(deckWeight>0&&dHeroRaw<1.35){
            mem.ox=tx;mem.oz=tz
          }else if(deckWeight<=0){
            mem.ox=0;mem.oz=0
          }

          if(hypot(mem.ox,mem.oz)>1e-4){
            const ox=mem.ox,oz=mem.oz
            s={...s,x:s.x+ox,z:s.z+oz,feet:s.feet.map(f=>({...f,x:f.x+ox,z:f.z+oz}))}
          }

          const bodyLo=wy+.05,bodyHi=wy+1.8*style.heightScale
          const qCamY=clamp(cy,bodyLo,bodyHi)
          const rxCam=s.x-cx,ryCam=qCamY-cy,rzCam=s.z-cz
          const dCam3D=hypot(rxCam,ryCam,rzCam)
          const alongFwd=rxCam*cfx+ryCam*cfy+rzCam*cfz
          const perpFwd=hypot(rxCam-alongFwd*cfx,ryCam-alongFwd*cfy,rzCam-alongFwd*cfz)

          const svx=hx-cx,svy=(hy+1.35)-cy,svz=hz-cz
          const svLen2=svx*svx+svy*svy+svz*svz
          const u=svLen2>1e-4?clamp((rxCam*svx+ryCam*svy+rzCam*svz)/svLen2,0,1):0
          const sx=cx+u*svx,sy=cy+u*svy,sz=cz+u*svz
          const dv=sy<bodyLo?bodyLo-sy:sy>bodyHi?sy-bodyHi:0
          const segDist=hypot(s.x-sx,dv,s.z-sz)

          const dHeroH=hypot(s.x-hx,s.z-hz)
          const margin=mem.hidden?.16:0
          const heroOverlap=abs(wy-hy)<1.55&&dHeroH<.68+margin
          const inLensBubble=dCam3D<1.25+margin
          const maxNearBlocker=min(armDist-.5,1.48)
          const blocksLens=armDist>1.2&&alongFwd>-.22&&alongFwd<maxNearBlocker+margin&&
            (segDist<.52+margin||perpFwd<.56+margin)
          mem.hidden=heroOverlap||inLensBubble||blocksLens
          if(mem.hidden)continue
        }else{
          // On-train transfer riders never deflect; cull only if clipping immediate camera lens or hero
          mem.ox=0;mem.oz=0;mem.heroSide=0;mem.camSide=0
          bounds.center.set(s.x,s.y,s.z).applyMatrix4(base)
          const bodyLo=bounds.center.y+.05,bodyHi=bounds.center.y+1.8*style.heightScale
          const qCamY=clamp(cy,bodyLo,bodyHi)
          const dCam3D=hypot(bounds.center.x-cx,qCamY-cy,bounds.center.z-cz)
          const dHeroH=hypot(bounds.center.x-hx,bounds.center.z-hz)
          const margin=mem.hidden?.16:0
          mem.hidden=dCam3D<1.15+margin||(abs(bounds.center.y-hy)<1.5&&dHeroH<.65+margin)
          if(mem.hidden)continue
        }
      }

      bounds.center.set(s.x,s.y+.88,s.z).applyMatrix4(base)
      if(bounds.center.distanceToSquared(camera.position)>radius**2||!view.intersectsSphere(bounds))continue
      if(!root.visible){
        if(!material){
          material=createNearBodyMaterial()
          material.emissiveNode=material.emissiveNode.add(vertexColor().rgb.mul(vec3(.216,.166,.123)))
          faces=createPortraits(root,world)
          contacts=shadows(root)
        }
        faces.begin(time)
        contacts.begin()
        root.visible=true
      }
      const rig=rigs[id]??=build(id)
      const style=travellers[id],pose=poseAt(s,style,time)
      const y=plant(rig,pose,s,style)
      const body=rig.mesh
      body.matrix.makeRotationY(s.heading).scale(scale.set(style.widthScale,style.heightScale,style.heightScale))
        .setPosition(s.x,y,s.z).premultiply(base)
      body.matrixWorldNeedsUpdate=true
      body.visible=true
      faces.put(id+23,style,pose,body.matrix,style.face)
      for(const f of s.feet)contacts.put(f,base)
    }
    if(root.visible){
      faces.end()
      contacts.end()
    }
  }
}
