import * as T from 'three/webgpu'
import {demonstrations} from './demonstrations.js'
import {PI,TAU,canvas,texture,mat} from '../../../render/parts.js'
import {mix,random} from '../../layout.js'
import {roundedPlan,ellipse,disk,orbitLight,inscription,shift,lerp3,pearl,platinum,silver,gold,gasket,ink,violet,lamp} from './fabric.js'

const {sin,cos,abs,exp}=Math
const brass='#d09161'
const faceWidth=40.4,depth=17.8,fillet=7.9,z=25.64
const N=48

// Original exhibition graphics, printed front and back on the central wall.
// The same material is used at a much smaller scale for the demo displays.
function folio(){
  const c=canvas(2048,1024,(c,w)=>{
    const h=640
    const rng=random(11184)
    for(const left of [true,false]){
      c.save();c.translate(left?0:w/2,0)
      c.beginPath();c.rect(0,0,1024,h);c.clip()
      const mid=left?'#9f334c':'#383484'
      const g=c.createRadialGradient(592,378,1,592,378,534)
      g.addColorStop(0,mid);g.addColorStop(.65,left?'#41162b':'#1c2142');g.addColorStop(1,'#12152a')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      const bands=c.createLinearGradient(10,0,994,h)
      for(const [p,light,sound] of [[0,'#ffc7b2','#fdaca9'],[.29,'#eec5ef','#f69373'],[.64,'#5cb2ed','#ffcf9f'],[1,'#c8f3e7','#e8abbf']])bands.addColorStop(p,left?sound:light)
      c.lineWidth=2.1;c.strokeStyle=bands
      for(let k=0;k<83;k++){
        const a=k/82
        c.beginPath()
        if(left){
          c.moveTo(-8,274+122*a)
          c.bezierCurveTo(393,-83+654*a,368,881-728*a,674,155+262*a)
          c.bezierCurveTo(773,-28+548*a,871,92+99*a,1044,330)
        } else {
          c.ellipse(640+59*cos(a*TAU),324+68*sin(a*TAU),184+a*24,54+44*sin(PI*a),a*TAU,0,TAU)
        }
        c.stroke()
      }
      for(let i=0;i<28000;i++) {
        c.fillStyle=rng()>.33?'#c7caff19':'#00051221'
        c.fillRect(rng()*1024,rng()*640,1.7,1.4)
      }
      c.fillStyle='#ffebcf';c.font='500 24px "IBM Plex Mono",monospace'
      c.fillText(left?'S O U N D    /    0 3':'O P T I C S    /    0 3',46,66)
      c.fillStyle='#fff7f1';c.font='600 69px "Space Grotesk",sans-serif'
      c.fillText(left?'Overtones':'Diffraction',40,144)
      c.fillStyle='#eee9fc';c.font='500 20px "IBM Plex Mono",monospace'
      c.fillText('SILICON QUAY    /    EXHIBITION SERIES',42,595)
      c.restore()
    }
    // Twelve album and folio jackets in the lower part of the print atlas.
    for(let i=0;i<12;i++){
      c.save()
      c.translate(i*170,680)
      c.beginPath();c.rect(0,0,170,250);c.clip()
      const fg=['#dda769','#ecbfbd','#e4e1d0','#86c2ce'][i%4]
      const bg=['#34273d','#552a3e','#22434d','#222446','#621f21'][i%5]
      const g=c.createLinearGradient(54,67,142,255)
      g.addColorStop(0,bg);g.addColorStop(1,fg)
      c.fillStyle=g;c.fillRect(0,0,170,250)
      c.strokeStyle=fg;c.lineWidth=3
      for(let k=0;k<14;k++){
        const a=k/14
        c.beginPath()
        c.ellipse(74+12*sin(a*TAU),135+17*cos(a*TAU),64*a+7,42,a*(i+4)*.62,0,TAU)
        c.stroke()
      }
      c.fillStyle='#e7e2d8';c.font='600 21px "Space Grotesk",sans-serif'
      c.fillText(['Colour','Signal','Interval','Pulse','Particles','Depth'][i%6],13,32)
      c.fillStyle=bg;c.fillRect(0,212,170,38)
      c.fillStyle='#ebc991';c.font='500 14px "IBM Plex Mono",monospace'
      c.fillText('SQ   /   '+String(i+1).padStart(2,'0'),15,238);c.restore()
    }
  })
  const map=texture(c,true,8)
  return map
}

// Contact shadows, individual floor tiles and pools of light under the
// maple display tables all follow the actual floor plan.
function terrazzo() {
  const rng=random(2195)
  const c=canvas(1024,512,(ctx,w,h)=>{
    for(let i=0;i<22;i++)for(let j=0;j<10;j++){
      const u=i*w/22,v=j*h/10
      const a=192+Math.floor(13*rng())
      ctx.fillStyle='rgb('+a+','+(a-6)+','+(a-11)+')'
      ctx.fillRect(u,v,w/22+1,h/10+1)
      ctx.strokeStyle='#563e3541';ctx.lineWidth=.74
      ctx.strokeRect(u,v,w/22,h/10)
    }
    for(let k=0;k<44000;k++){
      ctx.fillStyle=rng()>.45?'#55505425':'#f7f0df49'
      ctx.fillRect(w*rng(),h*rng(),.92,1.7)
    }
    function stamp(x,z,rx,rz,col) {
      ctx.save()
      ctx.translate((x/faceWidth+.5)*w,(z/depth+.5)*h)
      ctx.scale(rx*w/faceWidth,rz*h/depth)
      const g=ctx.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,col);g.addColorStop(.46,col);g.addColorStop(1,'#40201000')
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
    stamp(0,0,18,2,'#24171bd4')
    for(const dir of [-1,1]){
      stamp(16.64*dir,0,2.33,2.33,'#231922dc')
      for(const side of [-1,1]){
        const x=side*8.76
        stamp(x,dir*4.78,7.3,3.43,'#ffe39ac1')
        stamp(x,dir*4.78,5.32,1.57,'#37232586')
        stamp(side*10.4,.5*dir,6,2.67,'#ffce89b6')
        for(const a of [-1,1])stamp(x+3.47*a,dir*4.78,.63,1.32,'#241b1bf2')
      }
    }
  })
  const map=texture(c,true,8)
  return mat('Gallery terrazzo',{map,metal:.22,rough:.37,emissive:'#f9bf93',emissiveMap:map,emissiveIntensity:.19})
}

function resonatorSkin(){
  const c=canvas(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#afb0ca';ctx.fillRect(0,0,w,h)
    for(let i=-1;i<9;i++)for(let j=0;j<8;j++){
      const x=16+32*i+(j%2)*16,y=16+32*j
      ctx.fillStyle='#96a2b9';ctx.beginPath();ctx.arc(x,y+1.9,11,0,TAU);ctx.fill()
      ctx.fillStyle='#2a3042';ctx.beginPath();ctx.arc(x,y,11,0,TAU);ctx.fill()
    }
  })
  const map=texture(c,true,8)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return mat('Perforated aluminium',{metal:.63,rough:.38,map,vertexColors:true})
}

function oculus(s,shop) {
  const {f}=s,{x,west}=shop
  const lensX=x+(west?-4.4:4.9),rx=west?10.9:7.81,rz=west?7.27:7.81
  const y=west?10.67:12.22
  const rim=ellipse(lensX,z,rx,rz)
  const crown=(u,d=0,v=0)=>rim(u+.0625,d,y+v)
  // A thin raised ring on the aluminium casing, recessed laminated centre.
  f.sweep('satin',N,crown,[[.11,-.02],[.107,.31],[-.18,.64],[-.62,.73],[-.72,.54],[-.75,.25]],pearl)
  orbitLight(f,crown,N,.112,.12,.092,violet)
  f.sweep('metal',N,crown,[[-.74,.27],[-1.6,.29],[-1.82,.19],[-1.89,.72]],gasket)
  const pole=[lensX,y+.47,z]
  const rig=west?s.demos.sound:s.demos.light
  rig.position(lensX,y+.27,z)
  const moving=rig.mesh
  if(west){
    // An elliptical acoustic diaphragm above the listening room.
    const dome=(u,v)=>shift(lerp3(crown(u,-1.76,.27),pole,v),0,3.44*sin(v*PI/2),0)
    moving.patch('grille',N,6,(u,v)=>dome(u,v*.99999),pearl,(u,v,i,j,p)=>[p[0]*.56,p[2]*.56])
    for(const h of [.18,.48,.55,.81]){
      moving.patch('metal',N,1,(u,v)=>shift(dome(u,h+v*.013),0,.078,0),h<.5?platinum:gasket)
    }
    moving.patch('response',N,1,(u,v)=>shift(dome(u,.773+v*.018),0,.091,0),lamp)
  }else{
    const line=(u,v)=>lerp3(crown(u,-1.78,.31),pole,v)
    f.patch('pane',N,1,(u,v)=>line(u,v*.99999),'#473d85')
    // Twelve faceted aperture blades stand above the polished front element.
    for(let i=0;i<12;i++){
      const blade=(u,v)=>shift(line((u+i+1.13*v)/12,.04+.562*v),0,.35+.59*v+.16*u,0)
      moving.patch('satin',4,3,blade,i%2===0?'#707fa2':'#b2b9c9')
      moving.patch('metal',4,1,(u,v)=>shift(blade(u,1),0,-.99*v,0),platinum)
      moving.patch('response',1,4,(u,v)=>shift(blade(.982+.018*u,v),0,.012,0),'#bca6fe')
    }
    for(const h of [.654,.739,.816])f.patch('metal',N,1,(u,v)=>shift(line(u,h+v*.027),0,.059,0),silver)
    f.patch('led',N,1,(u,v)=>shift(line(u,.844+v*.036),0,.062,0),'#8cc8f3')
  }
  moving.flush()
  return crown
}

function pavilionRoof(s,shop) {
  const {f,a,near}=s,{x,west,plan,roofY}=shop
  const crown=oculus(s,shop)
  const edge=(u,d,y)=>{
    const p=plan(u,d,0)
    return [p[0],roofY(p[0],p[2])+y,p[2]]
  }
  // The deep metal eave follows the changing slope of the curved façade.
  f.sweep('satin',N,edge,[[-.17,.172],[1.21,.068],[1.74,.23],[1.92,.55],[1.88,.85],[1.5,1.13],[.92,1.26]],pearl)
  orbitLight(f,edge,N,1.93,.56,.085,west?'#ffcf9b':violet)
  f.patch('metal',N,1,(u,v)=>edge(u,1.899,.73+v*.06),gasket)
  const skin=(u,v)=>shift(lerp3(edge(u,.92,1.26),crown(u,.08,0),v),0,(west?-.82:.36)*sin(v*PI),0)
  f.patch('satin',N,4,skin,pearl)
  for(const v of [.083,.93]){
    f.patch('metal',N,1,(t,u)=>shift(skin(t,v+u*.011),0,.027,0),silver)
  }
  for(let i=0;i<24;i++){
    if(i%3===1)continue
    near.patch('metal',1,4,(u,v)=>shift(skin((i+u*.016)/24,v),0,.046,0),platinum)
  }
  // Interior timber ceiling and continuous bronze track lighting.
  const soffit=(u,v)=>{
    const p=edge(u,.133,0)
    const a=mix(p[0],x,v),b=mix(p[2],z,v)
    return [a,roofY(a,b)-.098,b]
  }
  f.patch('satin',N,1,(u,v)=>edge(u,.134,-.105+v*.31),platinum)
  const bands=[0,.127,.138,.29,.301,.5,.75,.9999]
  for(let i=1;i<bands.length;i++){
    const light=i===2||i===4
    f.patch(light?'response':west?'wood':'metal',N,1,(u,v)=>soffit(u,mix(bands[i-1],bands[i],v)),
      light?(west?lamp:violet):(west?pearl:'#666990'),(u,v,i,j,p)=>[p[0]*.39,p[2]*.53],true)
  }
  for(const sign of [-1,1])for(const step of [-8.5,0,8.5]){
    const u=x+step,b=z+sign*4.87
    const y=4.55
    for(const d of [-1.7,1.7]){
      const h=roofY(u+d,b)-y
      a.detail.box('chrome',gold,u+d,y+h/2,b,.034,h,.034)
    }
    a.main.box('copper',brass,u,y,b,4.11,.117,.239)
    a.main.box('light','#ffe6c1',u,y-.071,b,4.03,.041,.208)
  }
}
function paintShop(s,shop) {
  const {a,f,near}=s,{x,west,plan,roofY}=shop
  // Both entries are open. The glass perimeter follows the curved ends,
  // leaving the exhibition floor and space between worktables accessible.
  s.kit.solid(a,x,z,faceWidth,depth,west?'AU-03':'OP-03',{pass:true,strength:.55})
  const straight=faceWidth/2-fillet,opening=1.86
  for(const dir of [-1,1]){
    s.kit.solid(a,x+dir*faceWidth/2,z,.357,depth-2*fillet,undefined,{margin:.2})
    for(const side of [-1,1]){
      s.kit.solid(a,x+side*(straight+opening)/2,z+dir*depth/2,straight-opening,.385,undefined,{margin:.21})
    }
  }
  for(let corner=0;corner<4;corner++)for(let j=0;j<18;j++){
    const [p,,q]=plan((corner*2+(j+.5)/18)/8,-.154,0)
    s.kit.solid(a,p,q,.762,.762,undefined,{circle:true,margin:.32,strength:.15})
  }
  const center=[x,.128,z]
  f.patch('tiles',N,1,(u,v)=>lerp3(plan(u,0,.13),center,v*.99999),pearl,
    (u,v,i,j,p)=>[.5+(p[0]-x)/faceWidth,.5-(p[2]-z)/depth])

  // Real clear glazing. Keep the central panels free of mullions.
  const facade=(u,d,h)=>{
    const p=plan(u,d,0)
    return [p[0],mix(.237,roofY(p[0],p[2])+.12,h),p[2]]
  }
  const gap=opening/(16*straight)
  const isDoor=i=>i===N*7/16||i===N*15/16
  for(let i=0;i<N;i++){
    const from=i/N+(isDoor(i)?gap:0),to=(i+1)/N-(isDoor(i+1)?gap:0)
    const arc=(u,d,h)=>plan(mix(from,to,u),d,h)
    f.patch('glass',1,1,(t,v)=>facade(mix(from,to,t),0,v),west?'#cadbe1':'#bed4f3')
    f.sweep('satin',1,arc,[[.157,.02],[.19,.157],[.019,.28],[-.36,.291],[-.36,.127]],silver)
    orbitLight(f,arc,1,.196,.064,.061,lamp)
  }
  for(let i=0;i<N;i++){
    const t=i/N
    const [u,,v]=plan(t,.025,0)
    if(abs(u-x)<3)continue
    const h=roofY(u,v)
    const thick=i%6===0
    a.main.box('chrome',thick?pearl:platinum,u,h/2,v,thick?.111:.052,h,thick?.111:.052)
    if(i%3===0){
      const [p,,q]=plan(t,-.52,0)
      const height=roofY(p,q)
      a.main.box('copper','#c28c64',p,height/2,q,.184,height,.184)
    }
  }
  const name=inscription(s,944,140,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0)
    g.addColorStop(0,'#1c1e30');g.addColorStop(1,'#121629');c.fillStyle=g;c.fillRect(0,0,w,h)
    c.font='600 78px "Space Grotesk",sans-serif';c.fillStyle='#fff5e6'
    c.fillText(west?'Sound Lab':'Light Room',357,67)
    c.fillStyle=west?lamp:violet;c.font='500 36px "IBM Plex Mono",monospace'
    c.fillText('GALLERY',771,48);c.fillText(west?'A  /  03':'B  /  03',771,95)
    c.fillRect(646,25,2,90)
    c.strokeStyle=west?lamp:violet;c.lineWidth=4
    for(let i=0;i<5;i++){
      c.beginPath();c.ellipse(80,69,12+i*7,34-i*4,i*.67,0,TAU);c.stroke()
    }
  })
  for(const dir of [-1,1]){
    const b=z+dir*(depth/2+.177)
    const post=x+dir*.026
    f.patch('satin',1,1,(u,v)=>[x+dir*(u-.5)*3.71,.041+.093*v,b+dir*(.503-v*.69)],platinum)
    a.detail.box('copper',gold,post,.068,b+dir*.429,3.69,.044,.057)
    a.main.round('chip',ink,post,3.77,b,8.65,1.42,.233)
    f.patch('type',1,1,(u,v)=>[post+dir*(u-.5)*8.35,3.15+1.24*v,b+.127*dir],pearl,name)
    a.main.box('light',lamp,post,3.041,b,7.77,.052,.143)
    for(const j of [-1,1]){
      const wall=b-.094*dir
      const p=x+j*1.86
      a.main.box('chrome',platinum,p,1.57,wall,.136,2.96,.184)
      a.detail.box('light',lamp,x+j*1.787,1.55,wall,.024,2.74,.048)
      a.main.box('copper',gold,x+j*2.11,1.36,b+.119*dir,.061,.94,.061)
      const lip=x+j*3.19
      a.detail.box('chrome',silver,lip,1.59,wall,.043,2.75,.065)
      for(const y of [.94,1.02])a.detail.box('chrome',silver,x+j*2.82,y,b+.033*dir,1.69,.032,.04)
      for(const y of [.926,1.796])a.detail.box('copper',gold,x+j*2.11,y,b+.022*dir,.064,.063,.192)
      const d=post+j*2.13,h=roofY(d,b)-4.22
      a.main.box('chrome',silver,d,4.22+h/2,b,.077,h,.077)
    }
    // Fine enamelled dots keep the glass legible from the pavement.
    for(let i=-24;i<=24;i++){
      if(abs(i)<5)continue
      near.patch('metal',1,1,(u,v)=>[x+i*.486+dir*(u-.5)*.103,1.041+v*.069,b-.165*dir],silver)
    }
  }
}
function exhibits(s,shop){
  const {a,f,near}=s,{x,west}=shop
  const wood=west?'#dca36c':'#9795bf'
  const table=(tx,tz,w,d)=>{
    s.kit.solid(a,tx,tz,w,d,undefined,{margin:.35})
    a.main.box('structure',wood,tx,1.069,tz,w,.148,d)
    near.patch(west?'wood':'satin',1,1,(u,v)=>[tx+(u-.5)*w,1.147,tz+(.5-v)*d],west?'#fcd7ad':platinum,(u,v)=>[u*2,v*.48])
    near.patch('response',1,1,(u,v)=>[tx+(u-.5)*w,1.018+.026*v,tz+Math.sign(tz-z)*(d/2+.006)])
    a.main.box('copper',brass,tx,.961,tz,w-.113,.083,d-.114)
    for(const sign of [-1,1]) {
      a.main.box('structure','#855334',tx+sign*(w/2-.35),.612,tz,.189,.858,d-.115)
      a.detail.box('light',lamp,tx+sign*(w/2-.35),.261,tz,.197,.039,d-.084)
    }
  }
  const graphic=(u,v)=>[(west?0:.5)+u*.5,.375+.625*v]
  const card=inscription(s,240,142,(c,w,h)=>{
    c.fillStyle='#d1be9e';c.fillRect(0,0,w,h)
    c.textAlign='left';c.fillStyle='#261c2a';c.font='600 24px "Space Grotesk",sans-serif'
    c.fillText(west?'Wave 03':'Lumen 03',17,32)
    c.font='500 12px "IBM Plex Mono",monospace';c.fillText(west?'STEREO PAIR':'10 BIT   /   HDR',18,58)
    for(let j=0;j<3;j++)c.fillRect(17,87+j*10,178-19*j,3)
  })
  // Timber display wall and vertical brass rails. Keep clear depth between
  // the display, banks of worktables, hanging lights and the pavement.
  s.kit.solid(a,x,z,30.42,1.74,undefined,{margin:.41})
  a.main.box('structure',west?'#58473f':'#28233a',x,2.735,z,30.42,5.17,.364)
  a.main.round('chip','#353449',x,3.12,z,10.42,6.01,1.01)
  for(const dir of [-1,1]){
    const wall=z+dir*.535
    f.patch('poster',1,1,(u,v)=>[x+dir*(u-.5)*8.41,.53+5.23*v,wall],pearl,graphic)
    for(const edge of [-1,1]){
      const end=x+edge*10.37
      if(west)f.patch('wood',1,1,(u,v)=>[end+dir*(u-.5)*9.68,.17+5.22*v,wall-.34*dir],pearl,(u,v)=>[v*2,u*7])
      else {
        // Fluted, faceted optical glass with a band of colour behind each rib.
        for(let k=0;k<23;k++){
          const apex=end+dir*(k-11)*.42
          const tint=['#888ac5','#736eab','#6d83a8','#6460a4','#815880'][k%5]
          f.patch('metal',2,1,(u,v)=>[apex+dir*(u-.5)*.42,.17+v*5.22,wall+dir*(.04-.38*abs(2*u-1))],tint)
          near.patch('response',1,1,(u,v)=>[apex+dir*(u-.5)*.016,.19+v*5.16,wall+dir*.046],k%2?'#667bce':'#ad8cce')
        }
      }
      for(const h of [1.18,2.29,3.4,4.51]){
        a.main.box('structure',wood,end,h,wall,8.78,.123,.643)
        a.main.box('light',west?'#e8ad72':violet,end,h-.078,wall+.243*dir,8.51,.043,.051)
        const count=4+Math.round(h+edge)%3
        for(let j=0;j<count;j++){
          const tx=end+((j+.5)/count-.5)*8.27
          const key=(j*7+Math.floor(h)*3+edge+12)%12
          const height=.54+.21*(key%3)*.5,w=height*.77
          a.detail.box('structure',key%2?ink:pearl,tx,h+.065+height/2,wall,w,height,.232)
          near.patch('poster',1,1,(u,v)=>[tx+dir*(u-.5)*w,h+.065+v*height,wall+dir*.128],pearl,
            (u,v)=>[(170*key+2+u*166)/2048,(96+246*v)/1024])
          near.patch('metal',1,1,(u,v)=>[tx+dir*(u-.5)*.28,h-.03+v*.07,wall+dir*.329],gold)
        }
      }
      const tx=x+edge*8.76,tz=z+dir*4.78
      table(tx,tz,7.64,1.79)
      // Physical demo units. Small angled displays mirror the exhibition
      // graphics. Speaker shells are spun from one sampled profile.
      for(let k=0;k<4;k++){
        const xx=tx+(k-1.5)*1.78
        if(west){
          const color=k%3===1?pearl:'#676086'
          const p=ellipse(xx,tz,.352,.352)
          near.patch('grille',12,4,(u,v)=>p(u,.079*sin(v*PI)-.14*(2*v-1)**4,1.15+.784*v),color,(u,v)=>[u*8,v*3])
          disk(near,'pane',12,t=>p(t,-.132,1.937),[xx,1.937,tz],gasket)
          near.patch('response',12,1,(u,v)=>p(u,.009,1.813+.043*v),lamp)
        }else{
          a.detail.box('chrome',platinum,xx,1.32,tz,.134,.4,.099)
          a.detail.box('chrome',silver,xx,1.166,tz,.484,.064,.399)
          a.detail.box('chrome',platinum,xx,1.833,tz,1.271,.818,.084,0,0,-dir*.072)
          a.detail.box('chip',ink,xx,1.833,tz+dir*.042,1.245,.797,.019,0,0,-dir*.072)
          near.patch('grille',1,1,(u,v)=>[xx+dir*(.5-u)*.759,1.559+.031*v,tz-dir*(.035+.002*v)],pearl,(u,v)=>[u*5,v*.33])
          near.patch('poster',1,1,(u,v)=>[xx+dir*(u-.5)*1.157,1.471+.714*v,tz+dir*(.087-v*.052)],pearl,graphic)
        }
        a.detail.box('copper',gold,xx+.35,1.243,tz+.541*dir,.314,.189,.044,0,0,-dir*.24)
        near.patch('type',1,1,(u,v)=>[xx+.35+dir*(u-.5)*.29,1.161+.16*v,tz+dir*(.59-.04*v)],pearl,card)
      }
    }
  }
  // Product plinths at the rounded ends of the stores.
  for(const edge of [-1,1]){
    const u=x+edge*16.64
    s.kit.solid(a,u,z,2.88,2.88,undefined,{circle:true,margin:.41})
    const p=ellipse(u,z,1.44,1.44)
    f.sweep('satin',16,p,[[-.32,.131],[-.35,.48],[0,.829],[0,1.09],[-.84,1.1]],pearl)
    orbitLight(f,p,16,.012,1.016,.038,violet)
    disk(f,'pane',16,t=>p(t,-.78,1.102),[u,1.102,z],gasket)
    // Small gimbals at the rounded ends of the galleries. Their illuminated
    // rims respond with the ceiling and the product demonstration tables.
    const halo=(a,d,y)=>{
      const t=a*TAU,b=sin(t)*d
      return [u+.416*b+.909*y,2.59+cos(t)*d,z+.909*b-.416*y]
    }
    for(const side of [-1,1]){
      near.patch('metal',32,1,(t,v)=>halo(t,1.31+.113*v,side*.084),gold,null,side>0)
      f.patch('satin',32,1,(t,v)=>halo(t,side<0?1.31:1.423,(v-.5)*.168),silver,null,side<0)
    }
    f.patch('response',32,1,(t,v)=>halo(t,1.292,(v-.5)*.082),violet)
    a.main.cyl('copper',gold,u,1.561,z,.077,.963,'pin')
    const orb=(t,v)=>{
      const p=PI*(v-.5),r=.855*cos(p)*(west?1+.107*cos(v*PI*12):1)
      return [u+sin(TAU*t)*r,2.59+.801*sin(p),z+cos(TAU*t)*r]
    }
    f.patch(west?'metal':'crystal',16,west?12:8,(t,v)=>orb(t,.004+v*.992),west?gold:pearl)
    if(west)for(const y of [1/4,5/12,7/12,9/12]){
      near.patch('response',16,1,(t,v)=>orb(t,y+(v-.5)*.046))
    }
  }
}

export function showrooms(s){
  demonstrations(s,folio())
  s.f.finishes.tiles=terrazzo()
  s.f.finishes.grille=resonatorSkin()
  for(const west of [true,false]){
    const x=west?-61:60
    const shop={
      west,x,plan:roundedPlan(x,z,faceWidth,depth,fillet),
      roofY:(u,v)=>6.34+(west?1.81*cos((u-x+1)*.167)+.62:2.37*exp(-(((u-x-9)*.095)**2))+.69*sin((u-x)*.124))+.34*cos((v-z)*.27)
    }
    paintShop(s,shop)
    pavilionRoof(s,shop)
    exhibits(s,shop)
  }
}
