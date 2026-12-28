import {boards,mod,STEP,PLATFORM,schedule} from './layout.js'
import {omarchyWord,omarchyEmblem} from '../brand/omarchy.js'
import {PI,TAU,raw,mesh,printed,plane,group,shapes,canvas,texture,Batch} from '../render/parts.js'

const bone='#fff3d6',jade='#68ffdf',amber='#ffbd58',night='#08131e'
const fonts=['"Space Grotesk",sans-serif','"Barlow Condensed",sans-serif','"IBM Plex Mono",monospace']
function ink(c,s,x,y,size,color=bone,f=0,align='left'){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
  c.font=(f===2?'500 ':'700 ')+size+'px '+fonts[f];c.fillText(s,x,y)
}
function rect(c,x,y,w,h,color,r=0){
  c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
function circle(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()
}
function transitMark(c,x,y,h,color){
  c.save();c.translate(x,y);c.scale(h/100,h/100)
  c.lineWidth=9;c.strokeStyle=color;c.beginPath()
  c.moveTo(97,6);c.lineTo(32,6);c.lineTo(6,32);c.lineTo(6,73);c.lineTo(27,94);c.lineTo(69,94);c.lineTo(88,75);c.stroke()
  c.beginPath();c.moveTo(96,28);c.lineTo(44,28);c.lineTo(29,43);c.lineTo(29,59);c.lineTo(43,73);c.lineTo(60,73);c.lineTo(78,55);c.stroke()
  circle(c,89,74,10,color);circle(c,79,54,10,color);c.restore()
}
function boardPaint(c,i,time,applied){
  const b=boards[i],arr=schedule(time,i),fg=applied?.foreground||bone,hi=applied?.accent||amber
  const bg=applied?.background||night,second=applied?.secondary||jade
  rect(c,0,0,1024,512,bg)
  if(i===0){
    omarchyEmblem(c,38,69,66,hi)
    omarchyWord(c,135,70,268,fg)
    ink(c,'CENTRAL',427,70,68,fg,1)
  }else{
    transitMark(c,38,32,70,hi)
    ink(c,b.station.toUpperCase(),139,70,61,fg,1)
  }
  ink(c,b.zone,982,66,56,hi,2,'right')
  rect(c,40,133,944,3,fg+'55')
  ink(c,'01',38,220,133,hi,1)
  ink(c,arr[0].to,206,222,77,fg)
  ink(c,arr[0].seconds+'s',980,220,90,hi,2,'right')
  const ready=mod(time,STEP)<6.5
  rect(c,40,306,944,14,fg+'22')
  rect(c,40,306,Math.max(0,944*(1-arr[0].seconds/STEP)),14,hi)
  ink(c,ready?'BOARDING':'DEPARTS IN',42,356,29,second,2)
  ink(c,'NEXT   +'+arr[1].seconds+'s',980,356,29,fg,2,'right')
  rect(c,40,390,944,2,fg+'55')
  if(i===0) {
    ink(c,'←  Crash Clinic',40,453,41,fg)
    ink(c,'Plugin Workshop  →',980,453,41,fg,0,'right')
  }else ink(c,b.hardware.toUpperCase()+'    /    '+b.name.toUpperCase(),40,451,31,fg,2)
}
function towerPaint(c,time,active,signal){
  const {stage,palette:p}=signal||{}
  const theme=p||active||{},fg=theme.foreground||bone,hi=theme.accent||jade,sec=theme.secondary||amber
  const bg=theme?.background||'#0b1b2a'
  const dep=schedule(time,signal?.station??0)[0],s=mod(time,STEP)
  rect(c,0,0,1536,864,bg)
  const light=c.createRadialGradient(600,530,100,600,530,780)
  light.addColorStop(0,hi+'27');light.addColorStop(1,hi+'00')
  rect(c,0,0,1536,864,light)
  omarchyEmblem(c,52,83,77,hi)
  if(stage)omarchyWord(c,171,84,306,fg)
  else ink(c,'CITY TRANSIT',170,85,55,fg,2)
  ink(c,stage?'THEME STUDIO':'CENTRAL  /  01',1482,87,39,sec,2,'right')
  rect(c,54,146,1428,2,fg+'66')
  const cycle=stage||'station'
  if(cycle==='station') {
    for(let i=0;i<31;i++){
      const h=40+165*(.5+.5*Math.sin(i*.48+s*.21))**2+64*Math.sin(i*1.49)**2
      rect(c,53+i*46,672-h,40,h,hi+'29')
    }
    omarchyWord(c,57,340,975,fg)
    ink(c,'CITY',1080,334,267,hi,1)
    rect(c,62,525,633,112,sec,13)
    ink(c,'THEME FROM THIS VIEW',378,583,43,bg,2,'center')
    ink(c,'01   →   WINDOWS',1478,595,58,fg,1,'right')
  } else if(cycle==='analysis') {
    ink(c,'Sampling the skyline',58,308,119,fg)
    const colors=signal.swatches?.length?signal.swatches:[hi,sec,theme.colors?.blue||'#455abe',theme.colors?.red||'#d67762',fg]
    const w=1420/colors.length
    colors.forEach((color,i)=>rect(c,58+i*w,408,w-10,231,color,14))
  } else if(cycle==='contrast'){
    const chk=signal.audit?.checks?.find(c=>c.id==='departures')
    ink(c,'DEPARTURES',55,261,70,fg,1)
    ink(c,chk?.adjusted?'LOW CONTRAST':'CONTRAST CHECK',1476,255,47,sec,2,'right')
    const surface=chk?.surface||theme.colors?.lighter_background||'#293640'
    rect(c,55,339,671,251,surface,17)
    rect(c,784,339,696,251,surface,17)
    ink(c,'01  '+dep.to+'   '+dep.seconds+'s',391,465,68,chk?.rawHex||hi,1,'center')
    ink(c,'01  '+dep.to+'   '+dep.seconds+'s',1132,465,68,chk?.fixedHex||hi,1,'center')
    ink(c,chk?(chk.rawRatio.toFixed(1)+' : 1'):'SAMPLED',391,644,52,sec,2,'center')
    ink(c,chk?(chk.fixedRatio.toFixed(1)+' : 1'):'VERIFIED',1132,644,52,hi,2,'center')
    ink(c,'→',754,465,66,fg,0,'center')
  }else{
    const approved=cycle==='approved'
    ink(c,approved?'Theme applied':theme.mode==='light'?'Day theme ready':'Night theme ready',55,292,128,fg)
    ink(c,approved?'✓   Palette applied locally':'❯    omarchy   /   preview',57,458,67,hi,2)
    ink(c,'     Departures pass contrast check',58,567,50,fg,2)
    for(let i=0;i<4;i++)rect(c,1180+i*76,406,64,202,[hi,sec,theme.colors?.blue||hi,fg][i],9)
  }
  rect(c,54,705,1428,2,fg+'55')
  ink(c,stage?(stage==='approved'?'APPROVED':stage==='review'?'AWAITING APPROVAL':theme.source?.startsWith('ai')?'AI ASSIST':'LOCAL PREVIEW'):'AMBER LINE',56,783,41,sec,2)
  ink(c,'01  •  '+dep.to.toUpperCase()+'   '+dep.seconds+'s',1481,782,54,fg,2,'right')
}
function boardSign(world,a,i) {
  const y=PLATFORM,main=a.main,x=5.65,z=3.62
  main.round('chip','#111920',x,y+2.33,z,3.86,2.06,.29)
  main.box('copper','#fdaa44',x,y+3.376,z,3.61,.078,.21)
  for(const s of [-1,1]) {
    main.box('chrome','#a5b8c5',x+s*1.42,y+.75,z,.14,1.51,.19)
    main.box('chip','#293638',x+s*1.42,y+.09,z,.46,.18,.52)
  }
  a.solids.push({x,z,w:3.9,d:.52})
  // Omarchy Central fills the frame in the film. Render its type directly
  // at delivery resolution and keep the ordinary game texture budget.
  const scale=world.hires&&i===0?4:1
  const display=printed(a.root,'Departure screen '+i,1024*scale,512*scale,null,x,y+2.33,z+.151,3.68,1.84,0,0,1.08)
  display.ctx.scale(scale,scale)
  const back=plane(a.root,display.mesh.material,x,y+2.33,z-.151,3.68,1.84,PI)
  return display
}
function districtPlacards(a){
  const {b,main:m}=a
  if(b.id==='om'||a.customSign)return
  m.box('chip','#102333',0,5.8,-16.4,26,7.4,.73)
  m.box('light',b.light,0,9.54,-16.4,26,.14,.83)
  for(const s of [-1,1]){
    m.box('chrome','#939ea0',s*10,1.2,-16.4,.6,2.33,.47)
    a.solids.push({x:s*10,z:-16.4,w:.6,d:.47})
  }
  printed(a.root,b.name+' panel',1536,420,(c,w,h)=>{
    rect(c,0,0,w,h,'#0d1a28');transitMark(c,60,75,138,b.light)
    ink(c,b.name.toUpperCase(),252,171,211,bone,1)
    ink(c,b.hardware.toUpperCase()+'    /    '+b.station.toUpperCase(),71,337,48,b.light,2)
  },0,5.8,-16.025,25.74,7.05,0,0,1.52)
}
export function addSignage(world){
  const screens=world.areas.map((a,i)=>boardSign(world,a,i))
  const scale=world.hires?4096/1536:1
  const tower=printed(world.areas[0].root,'OM Signal board',1536*scale,864*scale,null,0,19,-26.81,20,11.25,0,0,1.03)
  tower.ctx.scale(scale,scale)
  world.areas.forEach(districtPlacards)
  let lastTime=-5,lastPreview=null,lastApplied
  world.preview=null;world.applied=null
  world.tower=tower
  world.repaint=(time)=>{
    const second=Math.floor(time*2)
    if(lastTime===second&&lastPreview===world.preview&&lastApplied===world.applied)return
    lastTime=second;lastPreview=world.preview;lastApplied=world.applied
    for(let i=0;i<screens.length;i++) {
      if(!world.hires&&world.camera.position.distanceTo(world.areas[i].root.position)>158)continue
      const screen=screens[i]
      boardPaint(screen.ctx,i,time,world.applied);screen.map.needsUpdate=true
    }
    towerPaint(tower.ctx,time,world.applied,world.preview);tower.map.needsUpdate=true
  }
}
