import {boardMounts} from '../../world/layout.js'

const tau=Math.PI*2
const steel=['#424954','#bcc7ca','#f6f3dd','#a5abb0','#61646b']
const gold=['#713f21','#edb149','#fff3ae','#d59949','#a9692f']
const copper=['#692810','#dd6533','#ffd5a2','#c85e27','#63352d']
const glass=['#283845','#121a24','#10141b','#202532']
const card=['#34655a','#193d37','#0b2e2f','#2d6055']
const silicon=['#df96ff','#5675bf','#86ddda','#6383b0','#402b6d']
const soft='#ebf5e7',dark='#080f15'
function fill(g,stops,x,y,u,v){
  if(typeof stops==='string')return stops
  const brush=g.createLinearGradient(x,y,u,v)
  for(let i=0;i<stops.length;i++)brush.addColorStop(i/(stops.length-1),stops[i])
  return brush
}
function box(g,x,y,w,h,r,ink,edge,thick=.58){
  g.fillStyle=fill(g,ink,x-w*.41,y-h*.5,x+w*.34,y+h*.5)
  g.beginPath();g.roundRect(x-w*.5,y-h*.5,w,h,r);g.fill()
  if(edge){g.strokeStyle=edge;g.lineWidth=thick;g.stroke()}
}
function disc(g,x,y,r,ink,edge,thick=.6){
  g.fillStyle=fill(g,ink,x-r,y-r,x+r,y+r)
  g.beginPath();g.arc(x,y,r,0,tau);g.fill()
  if(edge){g.strokeStyle=edge;g.lineWidth=thick;g.stroke()}
}
function lettering(g,t,x,y,size,w,color,m=false){
  g.fillStyle=color
  g.textAlign='center';g.textBaseline='middle'
  g.font=(m?'500 ':'800 ')+size+'px '+(m?'"IBM Plex Mono", monospace':'"Barlow Condensed", sans-serif')
  g.fillText(t,x,y,w)
}
function stamp(g,c,x,y,w,h,light=soft){
  lettering(g,c.mark,x,y-h*.15,h*.74,w,light)
  lettering(g,c.id,x,y+h*.364,h*.25,w,light,true)
}
function socket(g,c,l,h){
  const chips=c.kind==='memory',parts=Math.max(3,Math.min(9,Math.round(1.41*l/h)))
  box(g,0,0,l,h,2,chips?card:glass,'#846640')
  for(let i=-11;i<=11;i++){
    if(i===-3)continue
    for(const side of [-1,1])box(g,i*l/24,h*side*.414,l*.029,h*.12,.3,gold)
  }
  if(chips){
    for(let j=0;j<parts;j++){
      const x=(j-(parts-1)*.5)*l*.88/parts
      box(g,x,0,l*.78/parts,h*.6,1.8,glass,'#62767c')
      lettering(g,'DDR',x,0,h*.13,l*.65/parts,'#a6bbb5',true)
    }
    box(g,0,0,l*.34,h*.61,.7,'#d9dccd','#8d857b')
    stamp(g,c,0,0,l*.29,h*.54,'#0e2021')
  }else{
    box(g,0,0,l*.94,h*.62,1.13,'#071419','#65707b')
    for(let i=-18;i<=18;i++)box(g,i*l*.024,0,.755,h*.33,.16,gold)
    for(const s of [-1,1])box(g,s*l*.48,0,4.2,h*.78,.6,steel)
    box(g,0,0,33,h*.8,1,glass,'#a59464')
    stamp(g,c,0,0,29,Math.min(h*.87,24))
  }
}
function cooler(g,c,h){
  const t=h/100
  g.save();g.scale(t,t)
  const fan=c.kind==='fan'
  if(fan){
    box(g,0,0,96,96,27,glass,'#869297')
    for(const s of [-1,1])for(const q of [-1,1]){
      disc(g,36*s,36*q,4,gold)
      disc(g,36*s,36*q,2.4,dark)
    }
  }
  disc(g,0,0,46,fan?steel:copper,'#06232c',1)
  disc(g,0,0,42.6,dark)
  const count=fan?27:16
  for(let j=0;j<count;j++){
    g.rotate(tau/count)
    g.fillStyle=fill(g,fan?['#19252d','#3f5260','#101823','#475964']:copper,1,14,-5,40)
    g.beginPath();g.moveTo(0,12)
    g.bezierCurveTo(4,19,5,32,-6,41)
    g.bezierCurveTo(-11,41,-12,40,-13,39)
    g.bezierCurveTo(-4,29,-1,21,-4,12)
    g.closePath();g.fill()
    g.strokeStyle='#bcd0c64d';g.lineWidth=.54;g.stroke()
  }
  disc(g,0,0,16.1,steel);disc(g,0,0,14,glass,'#101820')
  stamp(g,c,0,0,20,16)
  g.restore()
}
function passive(g,c,h){
  const circular=c.mark==='COIL'||(h>72&&!/bypass|chip|resistor/i.test(c.name))
  if(circular){
    disc(g,0,0,h*.49,glass,'#849698',1.25)
    if(c.mark==='COIL'){
      for(let i=0;i<22;i++){
        g.rotate(tau/22)
        box(g,0,h*.29,h*.074,h*.324,2.58,copper,'#603419')
      }
      disc(g,0,0,h*.164,glass)
    }else{
      disc(g,0,0,h*.44,steel,'#1d2838',2.5)
      for(let i=0;i<3;i++){
        g.rotate(tau/3)
        box(g,0,h*.176,h*.024,h*.359,.33,'#4b5257')
      }
      disc(g,0,0,h*.056,'#8c9ba5')
    }
    return
  }
  box(g,0,0,98,h,3,c.mark==='RES'?glass:['#ca9050','#e2b578','#a27345'],dark)
  for(const s of [-1,1]){
    box(g,38*s,0,23,h,2,steel,'#807e70')
    box(g,30*s,0,2,h,0,'#ffffff6e')
  }
  if(c.mark==='RES')lettering(g,'102',0,0,Math.min(22,h*.59),41,'#cfcbbe',true)
}
function die(g,x,y,w,h){
  box(g,x,y,w,h,1.33,glass,'#eadabc',.89)
  box(g,x,y,w*.925,h*.92,1,silicon,'#aaccdc')
  g.fillStyle='#192e5b44'
  for(let j=0;j<6;j++)for(let k=0;k<4;k++){
    g.fillRect(x+w*((j+.5)*.15-.488),y+h*(k*.217-.43),w*.121,h*.192)
  }
}
function packageArt(g,c,h){
  const big=['cpu','soc','gpu'].includes(c.kind)
  const substrate=c.mark==='FSD'?['#45434b','#141822','#202332']:card
  const base=big?substrate:glass
  const length=big?98:88,height=h*(big?.98:.81)
  const pins=big?31:15
  box(g,0,0,length,height,3,dark,'#030a0a',1.3)
  if(!big){
    for(let j=0;j<4;j++){
      g.rotate(Math.PI/2)
      const w=j%2?length:height,y=j%2?height:length,n=Math.ceil(pins*w/100)
      for(let i=0;i<n;i++)box(g,(i-(n-1)*.5)*w*.91/n,-y*.526,w*.57/n,j%2?h*.11:7,.44,steel)
    }
  }
  box(g,0,0,length,height,2,base,big?'#cdab63':'#60717b',.77)
  if(big){
    for(const s of [-1,1])for(let j=0;j<13;j++){
      box(g,(j-6)*6.42,s*h*.441,4.4,2.13,.28,steel)
      box(g,(j-6)*6.42,s*h*.441,2.56,2.3,.17,'#655448')
    }
    if(c.kind==='cpu'){
      box(g,0,0,80,h*.765,5,steel,'#364950',1.06)
      box(g,0,0,75,h*.695,3,['#889998','#e9e4d7','#c9cbc7','#98a7ae'],'#eeeede',.58)
      stamp(g,c,0,.6,59,h*.48,'#263539')
    }else{
      const halo=c.mark==='HALO'
      const line=c.mark==='FSD'||halo?c.mark==='HALO'?'#e36b32':'#f1a537':c.mark==='H100'?'#a4da54':'#64def3'
      box(g,0,0,84,h*.79,2,glass,'#a6b4b5',1.1)
      if(halo){
        die(g,0,-h*.116,60,h*.374)
        for(const s of [-1,1])die(g,s*15,h*.215,28,h*.23)
      }else{
        die(g,0,0,47,h*.645)
        for(const s of [-1,1])for(let i=-1;i<=1;i++){
          box(g,s*32,i*h*.226,12,h*.193,.8,steel)
          box(g,s*32,i*h*.226,10,h*.171,.48,glass)
        }
      }
      box(g,0,0,46,h*.386,1.48,'#0b1522f2',line,.85)
      stamp(g,c,0,0,41,Math.min(h*.375,27),line)
    }
  }else{
    box(g,0,0,length-4,height-4,2,['#30404a','#111921','#222429'],'#0e181d',.6)
    stamp(g,c,0,.42,64,Math.min(42,h*.566),'#d8e2e2')
    box(g,-.23*length,.32*height,.21*length,.019*height,.2,'#9aabae')
  }
  disc(g,-length*.429,-height*.405,2.27,big?gold:dark,'#c1c4bc')
}
function port(g,c,h){
  box(g,0,0,98,h*.97,2,steel,'#08141c',1.1)
  box(g,-4,0,82,h*.855,2,['#9fa9af','#eef0e5','#849396'],'#f3f4ed',.5)
  for(const s of [-1,1])for(const x of [-27,16]){
    box(g,x,h*.331*s,16,h*.096,.57,glass)
    box(g,x,h*.304*s,12,h*.048,.47,steel)
  }
  for(let j=-5;j<=5;j++)box(g,45,j*h*.078,8,h*.046,.21,gold)
  stamp(g,c,-4,0,49,Math.min(29,h*.55),'#21333c')
}
// Reuse the same scale-independent package drawings for the PCB and the
// magnified inspection window. Local +z points down the page.
export function paintPart(g,c,x,y,w,d){
  const l=Math.max(w,d),h=100*Math.min(w,d)/l,tall=d>w
  if(l<=0||h<=0)return
  g.save();g.translate(x,y)
  if(tall)g.rotate(-Math.PI/2)
  g.scale(l*.01,l*.01)
  if(c.mark==='VIA'){
    disc(g,0,0,h*.5,gold)
    disc(g,0,0,h*.34,dark,'#6e8a7f',2)
  }else if(c.mark==='PIPE'){
    for(let j=-1;j<=1;j++)box(g,0,j*h*.31,100,h*.298,h*.144,copper,'#e69e56',.28)
  }else if(['COIL','RES'].includes(c.mark)||c.kind==='capacitor')passive(g,c,h)
  else if(c.kind==='fan'||c.mark==='HEAT'&&h>66)cooler(g,c,h)
  else if(c.kind==='heatsink'){
    box(g,0,0,100,h,2,glass)
    for(let j=-8;j<=8;j++)box(g,j*5.77,0,3.91,h*.956,.57,steel)
    box(g,0,0,44,h*.61,2,glass);stamp(g,c,0,0,35,Math.min(29,h*.55))
  }else if(c.kind==='port'||c.mark==='USB')port(g,c,h)
  else if(c.kind==='slot'||c.kind==='connector'||c.kind==='memory'&&h<50)socket(g,c,100,h)
  else packageArt(g,c,h)
  g.restore()
}
function screw(g,x,z,r){
  disc(g,x,z,r,gold)
  disc(g,x,z,r*.81,dark)
  disc(g,x,z,r*.72,steel)
  disc(g,x,z,r*.63,['#6d777b','#eceee8','#bab9b4'])
  g.save();g.translate(x,z);g.rotate(-.64)
  for(let j=0;j<2;j++){g.rotate(Math.PI/2);box(g,0,0,r*.21,r*.96,.18,'#18242e','#919596',.12)}
  g.restore()
}
// Follow the bends of both sets of Omarchy heat pipes. The broad reflected
// stripe stays on one side of the tube through each elbow.
function thermalCircuit(g){
  g.save()
  g.lineCap='round'
  g.lineJoin='round'
  const line=(p,r)=>{
    const strokes=[[r*2.6,.54,.89,'#010811be'],[r*2.25,0,0,'#53271d'],[r*2,0,0,'#ab4a25'],
      [r*1.51,-.19,-.19,'#ed8a45'],[r*.66,-.27,-.27,'#ffb16a'],[r*.25,-.41,-.41,'#fff3bb']]
    for(const [w,x,z,c] of strokes){
      g.save();g.translate(x,z);g.lineWidth=w;g.strokeStyle=c;g.stroke(p);g.restore()
    }
  }
  for(const s of [-1,1]){
    for(let k=0;k<3;k++){
      const p=new Path2D(),x=s*(15-k*3),z=-75-k*3.55
      p.moveTo(s*65,-62)
      p.arcTo(s*65,z,s*49,z,4.8)
      p.arcTo(s*24,z,x,z+10,8.2)
      p.arcTo(x,z+10,x,-50,7.5)
      p.lineTo(x,-48)
      line(p,1.29)
      const q=new Path2D(),u=s*(84+3*k)
      q.moveTo(s*78,-42)
      q.arcTo(u,-32,u,5,8)
      q.arcTo(u,18,s*71,23,6)
      q.lineTo(s*71,23)
      line(q,1.12)
    }
    for(const z of [-12,10]){
      box(g,s*87,z,11.17,1.38,.34,steel,dark,.27)
      for(const sign of [-1,1])disc(g,s*87+sign*4.83,z,.39,glass)
    }
    box(g,s*11.8,-51.52,10.92,5.37,.56,steel,dark,.16)
    for(let k=0;k<11;k++)box(g,s*11.8+(k-5)*.89,-51.2,.48,4,.11,glass)
  }
  g.restore()
}
export function boardPaint(g,a,scale){
  const b=a.b
  g.save()
  g.beginPath()
  for(const p of b.polygon)g.lineTo(...p)
  g.closePath()
  g.fillStyle=b.mask;g.fill();g.save();g.clip()
  g.drawImage(a.boardPrint,-b.w/2,-b.d/2,b.w,b.d)
  const tone=g.createLinearGradient(-b.w/2,-b.d/2,b.w/2,b.d/2)
  tone.addColorStop(0,'#bfd8df16');tone.addColorStop(.57,'#05091a44');tone.addColorStop(1,'#040a1277')
  g.fillStyle=tone;g.fillRect(-b.w/2,-b.d/2,b.w,b.d)
  for(const u of boardMounts(b))screw(g,...u)
  g.restore()
  g.beginPath();for(const p of b.polygon)g.lineTo(...p);g.closePath()
  g.lineWidth=.57;g.strokeStyle='#95b7a89f';g.stroke()
  for(const c of a.parts){
    const {x,z,w,d}=c
    if(c.mark==='PIPE')continue
    g.fillStyle='#020c15a4'
    g.beginPath();g.roundRect(x-w*.48,z-d*.43,w*1.05,d,.18*Math.min(w,d));g.fill()
  }
  const layer=c=>c.mark==='PIPE'?-1:(c.kind==='capacitor'||c.mark==='VIA'||c.id==='CMD 01')?100+c.height:c.height
  const parts=[...a.parts].sort((a,b)=>layer(a)-layer(b))
  if(b.id==='om')thermalCircuit(g)
  for(const c of parts){
    if(b.id==='om'&&c.mark==='PIPE')continue
    const {x,z,w,d}=c
    if(Math.min(w,d)*scale>1.1||c.id==='CMD 01')paintPart(g,c,x,z,w,d)
  }
  g.restore()
}
