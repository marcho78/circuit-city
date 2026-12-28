import plan from '../../../art/claude/out/tower_lobby.json' with {type:'json'}

export const towerCenter=-39
export const galleryHeight=49.62
export const lobbyFloor=plan.lobbyFloorY
export const galleryFront=x=>8.11+3.08*Math.sqrt(Math.max(0,1-(x/4.69)**2))
export function onGallery(x,z,margin=.32){
  return Math.abs(x)<4.57-margin&&z>towerCenter+7.24+margin&&z<towerCenter+galleryFront(Math.abs(x)+margin*.7)-margin
}

function contains(path,x,z){
  let isIn=false
  for(let i=0,j=path.length-1;i<path.length;j=i++){
    const [x0,z0]=path[j],[x1,z1]=path[i]
    if((z0>z)!==(z1>z)&&x<(x1-x0)*(z-z0)/(z1-z0)+x0)isIn=!isIn
  }
  return isIn
}
export function lobbyHeight(x,z){
  z-=towerCenter
  if(Math.abs(z)>12.3||Math.abs(x)>15.1)return 0
  if(contains(plan.steps[0].polyline,x,z))return lobbyFloor
  if(Math.abs(x)<5.4&&z>=11.48&&z<=12.225)return z<11.925?.4:.2
  return 0
}
// Keep the actual superelliptical plan around the rounded corners. Walls are
// line segments with a thickness. The one entrance interrupts the south wall.
export function furnishPlan(area){
  const column=({x,z,r})=>area.solids.push({x,z:z+towerCenter,circle:true,w:2*r,d:2*r})
  for(const c of [...plan.columns,...plan.pins])if(c.r)column(c)
  const core=plan.interiorObstacles[0].rect
  area.solids.push({x:0,z:towerCenter+(core.z0+core.z1)/2,w:core.x1-core.x0,d:core.z1-core.z0})
  const wall=plan.wall.polyline,door=plan.doors[0]
  const segments=[]
  for(let j=0;j<wall.length;j++){
    let [x0,z0]=wall[j],[x1,z1]=wall[(j+1)%wall.length]
    if(Math.min(z0,z1)>8.56){
      if(x0>=door.x0&&x1<=door.x1)continue
      if(x0<door.x0&&x1>door.x0)x1=door.x0
      if(x1>door.x1&&x0<door.x1)x0=door.x1
    }
    const length=Math.hypot(x1-x0,z1-z0)
    if(length<.01)continue
    const s={x:(x0+x1)*.5,z:towerCenter+(z0+z1)*.5,w:length,d:plan.wall.thickness,ux:(x1-x0)/length,uz:(z1-z0)/length}
    area.solids.push(s);segments.push(s)
  }
  area.solids.push({x:0,z:towerCenter+5.48,w:3.83,d:1.94})
  return segments
}
