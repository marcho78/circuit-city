// Display lettering, recorded user interactions and accessible dialogue.
// All interface inserts come from the app. See inserts.mjs for their origin.
import {paintType,loadType} from './type.mjs'
import {captionAt,subtitle} from './captions.mjs'
import {signature,closeTime} from './signature.mjs'

const ease=v=>v<=0?0:v>=1?1:v*v*(3-2*v)
const move=(t,a,b)=>ease((t-a)/(b-a))
const clock=(t,a,b,rise=.24,fall=.21)=>move(t,a,a+rise)*(1-move(t,b-fall,b))
const mix=(a,b,k)=>a+(b-a)*k
const district=(a,b,id,index)=>[a,b,{kind:'district',id,index,align:'top'}]
const feature=(a,b,id,title,sub,align='top',wideOnly=false)=>[a,b,{kind:'feature',id,title,sub,align,wideOnly}]
export const titles=[
  [0,3.71,{kind:'hook'}],
  district(11,14,'om',1),
  feature(16.25,18.96,'om','Walk the streets','First or third person'),
  feature(20.95,26.07,'om','Trace a fault','Local simulation','top',true),
  feature(27.23,30.85,'om','Build a widget','Export to HTML','top',true),
  feature(32.5,34.375,'om','Sky Gallery','Floor 12'),
  feature(34.42,36.75,'om','Amber Line','Four stations'),
  district(45.25,47.875,'win',2),
  district(64.75,67.25,'mac',3),
  district(87.4,89.875,'dgx',4),
  district(101.16,103.25,'halo',5),
  district(114.78,116.875,'fsd',6),
  feature(121.75,124.5,'fsd','Call a Cybercab','Gold Loop   /   Six stops','top',true),
  district(139.48,141.875,'orbit',7),
  feature(171.3,173.32,'om','Take it home','Export an Omarchy theme','top',true),
  [closeTime,180,{kind:'end',title:'Circuit City',sub:'Explore all seven boards|Play in your browser',align:'center'}],
]
export const inserts=[
  [20.95,26.12,'clinic'],[27.25,30.875,'widget'],[81.98,84.76,'board'],
  [85,88.88,'inspect'],[121.67,124.91,'phone'],[171.19,173.57,'export'],
  [173.25,175.75,'desktop']
]
export const stillKey=(t,layer,tall)=>{
  if(layer==='all')return stillKey(t,'type',tall)+'-'+stillKey(t,'dialogue',tall)
  if(layer==='dialogue'){
    const c=captionAt(t)
    return c&&c.id!==0&&c.id!==44?'sub'+c.start:'blank'
  }
  const active=titles.some(([a,b,c])=>t>=a&&t<b&&!(tall&&c.wideOnly))
  return active||inserts.some(([a,b])=>t>=a&&t<b)?'f'+Math.floor(t*24):'blank'
}
export function typeAt(g,t){
  for(const [at,end,c] of titles){
    if(t>=at&&t<end&&!(g.canvas.height>g.canvas.width&&c.wideOnly)){
      const shade=c.id==='halo'?1.35:c.kind==='feature'?1.18:1
      return paintType(g,{...c,shade,time:t-at,duration:end-at})
    }
  }
  return []
}
function mark(g,x,y,r,t,on){
  if(t<on-.16||t>on+.42)return
  g.save()
  g.globalAlpha*=clock(t,on-.16,on+.42,.135,.31)
  const k=move(t,on-.066,on+.43)
  g.shadowColor='rgba(0,0,0,.85)';g.shadowBlur=r*.39
  g.lineWidth=r*.117;g.strokeStyle='#fffbe8'
  g.beginPath();g.arc(x,y,r*(.62+k*1.14),0,Math.PI*2);g.stroke()
  g.fillStyle='#fffbe8'
  g.beginPath();g.arc(x,y,r*(.21-.14*k),0,Math.PI*2);g.fill()
  g.restore()
}
function underlay(g,opacity){
  g.fillStyle='rgba(1,8,15,'+opacity+')'
  g.fillRect(0,0,g.canvas.width,g.canvas.height)
}
function imageIn(g,img,x,y,w,h,drop=0){
  if(drop>0){
    g.shadowColor='rgba(0,6,12,.6)'
    g.shadowBlur=drop
    g.shadowOffsetY=drop*.31
  }
  g.drawImage(img,x,y,w,h)
  if(drop>0){g.shadowColor='transparent';g.shadowBlur=0;g.shadowOffsetY=0}
}
function panel(g,img,k,o={}){
  const W=g.canvas.width,H=g.canvas.height,tall=W<H
  const aspect=img.width/img.height
  const w=tall?Math.min(W*(o.width??.673),H*(o.limit??.594)*aspect):H*(o.width??.457)
  const h=w/aspect
  const cx=W*(o.cx??(tall?.463:.717))+(tall?0:W*.006*(1-k))
  const cy=H*(o.cy??(tall?.354:.42))+H*(1-k)*(tall?.018:.013)
  const z=.947+.053*k
  const x=cx-w*z/2,y=o.top!=null?H*o.top+H*(1-k)*.013:cy-h*z/2
  imageIn(g,img,x,y,w*z,h*z,0)
  return [x,y,w*z,h*z]
}
function card(g,images,t,a,b,id,style={},on){
  const k=clock(t,a,b,style.in??.21,style.out??.18)
  if(k<=0)return
  g.save()
  g.globalAlpha*=k
  const r=panel(g,images[id],k,style)
  if(on){
    const [x,y,w,h]=r,[u,v,when]=on
    mark(g,x+u*w,y+v*h,w*.054,t,when)
  }
  g.restore()
}
function board(g,images,t){
  const W=g.canvas.width,H=g.canvas.height,tall=W<H
  if(t<85){
    const k=clock(t,81.98,84.76)
    g.save();g.globalAlpha=k
    underlay(g,.33)
    const img=images[tall?'board-07':'board-01']
    const zoom=move(t,82.24,84.76),s=(tall?.555:.737)*(1+.038*zoom)
    const w=W*s,h=H*s,x=W*(tall?.46:.464)-w*.5,y=H*(tall?.352:.419)-h*.5+H*(1-k)*(tall?.006:.03)
    g.save();g.beginPath();g.roundRect(x,y,w,h,.016*w);g.clip()
    imageIn(g,img,x,y,w,h)
    g.restore()
    g.strokeStyle='rgba(196,243,246,.45)';g.lineWidth=Math.max(1,H/1120);g.stroke()
    mark(g,x+(tall?.435:.336)*w,y+(tall?.27:.306)*h,w*.039,t,84.12)
    g.restore()
  }else{
    const k=clock(t,85,tall?87.5:88.88)
    const change=85.99
    const id=t>=change?'board-05':'board-06'
    if(tall){
      // Preserve the selected package at centre. The switch and the Fly
      // button are literal crops of the handheld inspector.
      const img=images[id]
      const h=H*.088,w=img.width*h/217
      const x=W*.461-w*.5,y=H*(.138-.043*(1-k))
      g.save();g.globalAlpha=k
      g.beginPath();g.roundRect(x+w*.061,y+h*.248,w*.878,h*.75,w*.031);g.clip()
      g.drawImage(img,0,0,img.width,217,x,y,w,h)
      g.restore();mark(g,x+w*.716,y+h*.58,w*.06,t,change)
      const q=clock(t,87.15,88.88)
      if(q>0){
        g.save();g.globalAlpha=q
        const z=H*(.584+.02*(1-q)),bw=w*.866,bh=bw*.148
        g.drawImage(img,67,1205,760,117,W*.461-bw/2,z,bw,bh)
        mark(g,W*.461+bw*.26,z+bh*.5,bh*.28,t,88.42)
        g.restore()
      }
    }else{
      const o={width:.421,cx:.726,cy:.408}
      const tap=t<87?[.706,.09,change]:[.738,.89,88.42]
      card(g,images,t,85,88.88,id,o,tap)
    }
  }
}
function desktop(g,images,t){
  const W=g.canvas.width,H=g.canvas.height,tall=W<H
  const u=move(t,173.25,175.75)
  const wallpaper=images.wallpaper
  const base=images[t<173.68?'prompt':t<174.12?'answer':'terminal']
  const scale=(1.011+.035*u)*H/2160
  const cx=mix(1924,1864,u)
  g.save()
  g.globalAlpha=move(t,173.25,173.58)
  if(!tall){
    g.drawImage(base,W*.5-cx*scale,H*.5-scale*1080,3840*scale,2160*scale)
  }else{
    g.drawImage(wallpaper,W*.5-cx*scale,H*.5-scale*1080,3840*scale,2160*scale)
    // Lift the genuine terminal rectangle above the lower UI of social players.
    const w=W*.812,h=w*632/1094
    g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=.035*W
    g.drawImage(base,192,764,1094,632,W*.053,H*.16,w,h)
  }
  g.restore()
}
export const stills=['clinic-01','clinic-03','clinic-04','workshop-02','workshop-04','cab-01',
  'board-01','board-05','board-06','board-07','theme-03']
export async function compose(load){
  const type=await loadType()
  if(!type.wordmark)throw Error('Missing Omarchy outline')
  const required=[...stills,'prompt','answer','terminal','wallpaper']
  const images=Object.fromEntries(await Promise.all(required.map(async id=>[id,await load(id)])))
  return (g,t,layer='all')=>{
    const W=g.canvas.width,H=g.canvas.height,tall=W<H
    g.save();g.imageSmoothingQuality='high'
    let typeBoxes=[]
    if(layer!=='dialogue'){
      for(const [a,b,id] of inserts){
        if(t<a||t>=b)continue
        const visibility=clock(t,a,b)
        if(['board','inspect'].includes(id)){board(g,images,t);continue}
        if(id==='desktop'){desktop(g,images,t);continue}
        underlay(g,(tall?.38:.15)*visibility)
        if(id==='clinic'){
          const w=tall?.607:.45,style={width:w,top:tall?.069:.033}
          card(g,images,t,a,23.16,'clinic-01',{...style,out:.11})
          // Same top left and scale through the real change of state.
          const fixed=t>=25.125
          card(g,images,t,23,b,fixed?'clinic-04':'clinic-03',{...style,in:.104},
            fixed?null:[.5,.89,24.735])
        }
        if(id==='widget'){
          card(g,images,t,a,29.61,'workshop-02',{width:tall?.631:.454,out:.14},[.29,.86,29.33])
          card(g,images,t,29.39,b,'workshop-04',{width:tall?.807:.628,cx:tall?.463:.718,cy:.407,in:.14})
        }
        if(id==='phone'){
          card(g,images,t,a,b,'cab-01',{width:tall?.63:.488},[.67,.872,124.44])
        }
        if(id==='export')card(g,images,t,a,b,'theme-03',{width:tall?.66:.484})
      }
      typeBoxes=typeAt(g,t)
    }
    const cap=layer==='type'?null:subtitle(g,t)
    const mark=layer==='dialogue'?null:signature(g,t)
    g.restore()
    return {typeBoxes,cap,mark}
  }
}
