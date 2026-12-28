import * as T from 'three/webgpu'
import {V,PI,TAU} from '../../../render/parts.js'
import {clamp,smooth,random,mix} from '../../layout.js'
import {hair,fixed,gaussian as gauss,sample,tint} from './sculpt.js'

function spectacles(s,head,o){
  const wire=o.round?'#342e29':'#283746'
  for(const side of [-1,1]){
    const rim=sample(22,t=>{
      const theta=t*TAU
      const q=x=>o.round?x:Math.sign(x)*Math.pow(Math.abs(x),.65)
      const x=side*(o.eyeX+1+q(Math.sin(theta))*22.4)
      const y=o.eyeY+(o.round?20.42:16.32)*q(Math.cos(theta))
      return [x,y,103.9-4.14*Math.sin(theta)]
    })
    s.strand(rim,1.6,wire,fixed,5)
    s.strand([[side*53,o.eyeY+3,99],[side*64,o.eyeY+3.6,97],[side*71,o.eyeY+7,76],[side*77,o.eyeY+11,32],[side*78,o.eyeY+10,-2],[side*78,o.eyeY-9,-12]],2.15,wire,fixed,5)
    s.oval([side*55,o.eyeY+4,101],[3.24,2.72,1.92],'#e4bc7d',fixed,6,4)
  }
  s.strand([[-12,o.eyeY+3,106.5],[-6,o.eyeY+5.2,111],[0,o.eyeY+6,112.2],[6,o.eyeY+5.2,111],[12,o.eyeY+3,106.5]],1.68,wire,fixed,5)
}
function beard(s,head,o){
  for(let sign of [-1,1]){
    s.patch(25,10,(u,v)=>{
      const angle=u*1.13
      const low=45+9*u*u
      const base=79-8*gauss(u-.19,0,.23,1)+24*smooth(.1,.51,u)+47*smooth(.68,1,u)
      const y=mix(low,base,Math.max(0,(v-.105)*1.12)),p=head.surface(sign*angle,y)
      const f=1.3+(o.id===1?1.35:5.8)*Math.sin((v+.14)*PI*.85)
      p.x+=f*Math.sin(angle)*sign;p.z+=f*Math.cos(angle)
      p.y-=(o.id===1?1.5:8)*(1-v)
      if(v<=.105){p.z-=v===0?39:4;p.x*=v===0?.44:.96;p.y+=v===0?11:1}
      if(u===1){p.x*=.86;p.y+=15}
      if(v===1){p.z-=4;p.x*=.97}
      s.point(p,tint('#c3b7ac',1.33+.31*Math.sin(u*166+v*3)+.24*Math.sin(u*24)),hair)
    },sign<0)
    s.strand(sample(8,t=>head.at(sign*(.21+28*t),97+1.8*Math.sin(t*PI)-11*t*t,1.38)),
      [1.6,3.1,4.23,4.41,3.89,3.67,3.02,2.64,1.53],tint('#c5b7a9'),hair,6,.69)
  }
}
export function coiffure(s,head,o){
  const rng=random(4672+o.id),bob=o.cut==='bob',curl=o.cut==='coil',buzz=o.cut==='crop'
  const up=o.cut==='knot'||o.cut==='tail',swept=o.cut==='sweep'
  function hairline(t){
    const k=Math.abs(t)
    let low=202+8.25*Math.sin(t*3.4*o.part+.44)-3.4*Math.cos(t*8)+2.42*Math.sin(t*10.2)
    if(o.closeup){
      const r=t*o.part
      low=(bob?202:204)+3.12*Math.sin(r*3+.38)+1.35*Math.cos(t*9.85)+.84*Math.sin(t*16.19)
      low+=bob?7.3*gauss(r+.51,0,.33,1)-10.6*gauss(r-.39,0,.53,1):
        4.1*gauss(r+.59,0,.22,1)-6.14*gauss(r-.14,0,.33,1)
    }
    low=mix(low,173+8*Math.sin(k*3),smooth(.49,1.22,k))
    low-=32*gauss(k-1.101,0,.103,1)
    low=mix(low,(up?122:105)+5*Math.cos(t*4),smooth(1.45,2.61,k))
    if(bob){
      const nape=16+12*smooth(1.7,3.05,k)+5.3*Math.cos(t*7.1)+2.3*Math.sin(t*17)
      low=mix(low,nape,smooth(.84,1.271,k))
    }
    if(curl)low+=4.34*Math.sin(t*15)
    return low
  }
  function scalp(theta,t,offset=0){
    const h=hairline(theta),y=mix(h,268.5,Math.sin(t*PI*.5))
    const ribbon=bob?.054*Math.sin(t*6.15+theta*2)*Math.sin(PI*t):0
    const turn=theta+o.part*(swept?.6:bob?.08:.19)*t+Math.sin(theta*4+t*7)*.023+ribbon
    const p=head.surface(turn,bob?Math.max(132,y):y)
    p.y=y
    const n=V(p.x,(y-151)*.73,p.z).normalize()
    const lift=buzz?5.85:curl?(o.id===7?28:22):bob?15:11
    const part=gauss(theta+o.part*.59,t-.31,.073,.47)
    const track=.96*Math.cos(theta*38)+.61*Math.sin(theta*13)
    const wave=Math.sin(t*PI)**.65,front=smooth(1.68,.43,Math.abs(theta))
    const bow=(swept?(o.closeup?12:19):bob?10:2.4)*(1-part)*front
    const shape=1+Math.sin(16.45*theta+t*5)*Math.cos(theta*3+t*42)
    const wool=curl?(.5+shape*3+Math.sin(49*theta+t*32)*2.6):0
    const amount=offset+lift+wave*(bow+track*1.62)+wool*(1-t**4)
    p.addScaledVector(n,amount)
    if(bob&&y<140){
      const fall=smooth(140,45,y),tip=smooth(62,11,y)
      p.x*=1+fall*.225-tip*.103
      p.z-=fall*9.96-tip*4.22
      p.x+=smooth(119,14,y)*3.26*Math.sin(theta*12)
    }
    if(swept){
      const v=Math.exp(-((Math.abs(theta)/1.03)**3))
      p.y+=v*(8.1*t+wave*4.49-(o.closeup?4:11)*(1-t)*Math.cos(theta*4.23*o.part-.3)**2)
      if(o.closeup)p.y-=v*(12*t+6*wave)
    }
    if(bob&&y<117)p.z-=smooth(117,39,y)*9
    if(curl&&!up)p.y+=.54*lift*wave
    return p
  }
  const count=o.closeup?124:curl?74:bob?86:56
  s.patch(count,curl?21:bob?22:14,(u,v,j,i)=>{
    const t=(u-.5)*TAU,p=scalp(t,v)
    const gloss=curl?1.19+rng()*.84+.4*Math.sin(t*18+v*39):1.48+.27*Math.cos(37*t)+.29*Math.sin(20*t)+rng()*.149
    const lock=bob?1+.091*Math.sin(t*17.4+v*4.3)+.14*Math.sin(t*9.2)-.17*smooth(.19,.018,v):1
    s.point(p,tint('#e7e3dd',gloss*lock*(.59+.65*Math.sin(v*1.5))),hair)
  })
  s.patch(count,2,(u,v)=>{
    const t=(u-.5)*TAU,p=scalp(t,0,0),q=p.clone()
    if(bob&&p.y<115){q.x*=.75;q.z*=.74;q.y+=23}
    else {q.x*=.61;q.z*=.61;q.y=mix(q.y,148,.31)}
    s.point(q.lerp(p,v),tint('#c5b1a0',.41+.41*v),hair)
  })
  if(curl){
    // Short, irregular curls around the hairline break up the cap silhouette.
    for(let i=0;i<24;i++){
      const theta=TAU*(i/24-.5)
      const u=sample(8,t=>scalp(theta+.105*Math.sin(t*TAU),.091+.089*Math.cos(t*TAU)+rng()*.035,1.26))
      s.strand(u,[2,4,5,7,8,8,6,4,2],tint('#ddd0ba',1.36+rng()*.94),hair,4,.81)
    }
  }else if(!buzz){
    const count=up?28:33
    for(let j=0;j<count;j++){
      const theta=(j/count-.5)*TAU
      const r=1.69+rng()*2.61
      s.strand(sample(9,t=>scalp(theta,.96-.949*t,.56)),
        [.34,.61,1.3,r,r*1.04,r*.89,r*.7,r*.42,r*.39,.24],tint('#f4e8de',.94+rng()*.86),hair,4,.47)
    }
  }
  if(bob){
    // Layer a few locks over the silhouette. Each follows the scalp and
    // splits from it just above the nape, curling in before it meets the scarf.
    for(const side of [-1,1]){
      for(let j=0;j<11;j++){
        const angle=side*(1.245+j*.175+rng()*.073)
        const start=.44+rng()*.38,depth=5.3+16*rng()
        const width=3.8+rng()*4.6
        const path=sample(14,u=>{
          const v=Math.max(0,(1-u**.85)*start)
          const a=angle+side*(.083*Math.sin(v*7+.39*j)-.074*u**3)
          const p=scalp(a,v,1.8+2.57*Math.sin(u*PI))
          const tip=smooth(.83,1,u)
          p.x+=side*3.4*Math.sin(u*5.7+angle*3.1)*u
          p.z+=tip*(j<3?3.2:-2.1)
          p.y-=tip*depth
          return p
        })
        s.strand(path,sample(14,t=>.18+width*Math.sin(t*PI)**.64),
          tint('#efe2d2',.71+.7*rng()),hair,5,.49,V(Math.sin(angle),0,Math.cos(angle)))
      }
      if(!o.closeup)for(let j=0;j<4;j++){
        const offset=.057*j
        s.strand(sample(12,u=>{
          const t=side*(-.34*side*o.part+1.374*u)
          const p=scalp(t,offset+.135*Math.sin(u*PI)+.056,1.45)
          p.y+=5.46*Math.sin(PI*u)-3*u
          return p
        }),sample(12,u=>.22+5.16*Math.sin(u*PI)**.7),tint('#f3dfd3',.99+.6*rng()),hair,5,.57)
      }
    }
  }
  if(swept&&!o.closeup){
    // The part sweeps into the temple. A curved forelock breaks the hairline.
    for(let j=0;j<5;j++){
      const t=j/4
      const path=sample(12,u=>{
        const a=o.part*(-.53+u*1.35)
        const base=scalp(a,.015+.21*t+.11*Math.sin(u*PI),.36)
        const p1=scalp(o.part*-.59,.055+t*.18),p2=scalp(o.part*.82,.088+t*.19)
        base.y=mix(p1.y,p2.y,u)+Math.sin(u*PI)*(23*t-3)+10*Math.sin(u*TAU+.2)*Math.sin(PI*u)
        base.z+=Math.sin(u*PI)*2.25
        return base
      })
      const r=5.9+t*2.1
      s.strand(path,sample(12,u=>.31+r*Math.sin(PI*u)**.49),tint('#e6ded6',.93+.6*rng()),hair,5,.72)
    }
  }
  if(o.closeup){
    // Vary the parting and the height of each group of hairs. A few
    // irregular fine tips break the edge against a bright window.
    const strands=random(8833+o.id)
    for(let i=0;i<86;i++){
      const angle=(i+strands())/86*5.72-2.86
      const curve=strands()-.5,salt=strands(),hue=strands()
      const bright=salt>.86?1.8:.84
      const start=.49+.49*strands(),end=.13*strands()
      const arch=salt>.917?4.1:1.35
      for(let j=0;j<3;j++){
        const bias=angle+j*.015
        const r=.2+.51*strands()
        const points=sample(16,v=>{
          const k=Math.sin(v*PI),u=mix(start,end,v)
          const theta=bias+curve*k*.167+Math.sin(v*7+bias*3.49)*.013
          const p=scalp(theta,u,-.7+k*(2.1+arch)+.66*j)
          p.y+=1.51*k*Math.sin(bias*10+v*7)-smooth(.73,1,v)*salt*(bob?9:5)
          return p
        })
        const widths=sample(16,v=>.078+r*Math.sin(v*PI)**.63)
        s.strand(points,widths,tint('#f8ecd9',bright*(.73+j*.39+hue*.7)),hair,3,.8,V(Math.sin(bias),0,Math.cos(bias)))
      }
    }
    if(swept||bob)for(let j=0;j<27;j++){
      const u=strands(),depth=3+strands()*5
      const shape=sample(14,t=>{
        const wave=Math.sin(t*PI)
        const theta=o.part*(-.55+t*(1.31+.18*u))
        const p=scalp(theta,.059+u*.12+.055*wave,-2.3+(4.9+1.38*u)*wave)
        p.y+=wave*((1-t)*13*u-depth)
        p.x-=3.8*wave*o.part
        return p
      })
      s.strand(shape,sample(14,v=>.1+Math.sin(v*PI)*(1.02-u*.63)),
        tint('#f4dbbe',.64+strands()*1.09),hair,4,.66)
    }
  }
  if(up){
    if(o.cut==='knot'){
      s.oval([0,260,-59],[45,49,45],tint('#f2e6d6'),hair,14,8)
      for(let i=0;i<10;i++){
        const a=i*.628
        s.strand(sample(8,t=>{
          const r=45*Math.sin(t*PI)
          return [r*Math.cos(a+1.4*t),260-49*Math.cos(t*PI),-59+r*Math.sin(a+1.4*t)]
        }),5,tint('#ffeadd',.78+.61*rng()),hair,5)
      }
    }else{
      for(let i=-3;i<=3;i++){
        s.strand(sample(8,t=>[i*(4+4*Math.sin(t*5))+13*t,191+22*Math.sin(t*PI)-214*t*t,-77-Math.sin(t*PI)*21-57*t+i]),
          [3,9,15,20,19,17,12,8,2],tint('#fff0e1',.87+.45*rng()),hair,5,.94,V(1,0,0))
      }
      s.oval([0,189,-106],[27,26,13],tint('#814042'),fixed,10,6)
    }
  }
  if(o.beard)beard(s,head,o)
  if(o.glasses)spectacles(s,head,o)
}
