import {raw,canvas,texture} from '../../../render/parts.js'
import {Loft,C} from './atelier.js'

const signs=[
  ['01','VISION PLAZA','TESLA FSD     /     PATH A'],
  ['02','VISION PLAZA','TESLA FSD     /     PATH B'],
  ['E','CAMERA WORKS','AUTONOMY BAY     /     EAST'],
  ['W','WEST CIRCUIT','AUTONOMY BAY     /     WEST'],
  ['06','AUTONOMY BAY','TESLA FSD     /     VISION PLAZA'],
  ['A','MEMORY HALL','IMAGE BUFFER     /     WEST'],
  ['B','MEMORY HALL','IMAGE BUFFER     /     EAST'],
  ['06','VISION PLAZA','AUTONOMY BAY     /     SOUTH']
]
export function signage(site){
  const ink=new Loft(),map=texture(canvas(1536,1024,c=>{
    for(const [i,[label,title,sub]] of signs.entries()){
      const x=i%2*768,y=Math.floor(i/2)*256
      const accent=i===1||i===6?C.ice:C.amber
      c.save();c.translate(x,y)
      const bg=c.createLinearGradient(0,0,768,256)
      bg.addColorStop(0,'#0d2030');bg.addColorStop(1,'#07131e')
      c.fillStyle=bg;c.fillRect(0,0,768,256)
      c.fillStyle=accent;c.fillRect(20,22,9,212);c.fillRect(51,190,93,4)
      c.textAlign='center';c.textBaseline='middle'
      c.font='700 102px "Barlow Condensed"';c.fillText(label,98,116,105)
      c.fillStyle='#edf6fa';c.font='700 99px "Barlow Condensed"';c.fillText(title,454,98,541)
      c.fillStyle=accent;c.font='500 30px "IBM Plex Mono"';c.fillText(sub,453,184,536)
      c.fillStyle='#526c77';c.fillRect(161,33,2,190)
      for(let i=0;i<16;i++){
        c.fillStyle=i%4?'#375561':accent;c.fillRect(190+i*33,220,23,3)
      }
      c.restore()
    }
  }),true,8)
  const sign=(i,x,y,z,w,h,yaw=0)=>{
    const u=Math.cos(yaw),v=Math.sin(yaw)
    const edge=q=>[[x-u*w/2,y+q,z+v*w/2],[x+u*w/2,y+q,z-v*w/2]]
    const left=i%2*.5,top=1-Math.floor(i/2)*.25
    ink.sheet([edge(-h/2),edge(h/2)],C.white,[left+.002,left+.498],[top-.247,top-.003])
  }
  const finish=()=>{
    const m=raw('Autonomy Bay lettering','#ffffff',1.26,{map})
    ink.publish(site.d.root,m,m.name,false)
  }
  return {sign,finish}
}
