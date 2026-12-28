import {canvas,texture,mat,plane} from '../../../render/parts.js'
import {random} from '../../layout.js'
import {PI,TAU,Z,V,Fabric,row,oval,arc,radial,group,turn,sin,cos,
  ink,brass,copper,gold,wine,amber,warm,fire} from './atelier.js'

function terrazzo(){
  const rng=random(5402)
  return texture(canvas(1536,2048,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(w/36,h/48)
    const box=(col,x,z,a,b)=>{c.fillStyle=col;c.fillRect(x,z,a,b)}
    const line=(col,width,path)=>{
      c.strokeStyle=col;c.lineWidth=width
      c.beginPath()
      for(const [x,z] of path)c.lineTo(x,z)
      c.stroke()
    }
    const ring=(r,col,d,a=0,b=TAU)=>{
      c.strokeStyle=col;c.lineWidth=d
      c.beginPath();c.arc(0,Z,r,a,b);c.stroke()
    }
    c.beginPath()
    c.rect(-5.59,-24,11.18,48)
    c.rect(-18,-6.39,36,6.78)
    c.moveTo(14.69,Z);c.arc(0,Z,14.69,0,TAU)
    c.clip()
    box('#131623',-18,-24,36,48)
    const grain=(v,a=0)=>'rgb('+(v+4+a)+','+(v+2)+','+(v+12)+')'
    for(let i=-26;i<26;i++)for(let j=-11;j<11;j++){
      const x=j*1.84+(i%2)*.92,z=i*.96
      const v=35+rng()*15
      box(grain(v),x+.017,z+.017,1.806,.926)
      box(grain(v+17),x+.027,z+.017,1.76,.016)
      for(let k=0;k<21;k++){
        box(grain(v+(rng()-.5)*19),x+.07+rng()*1.56,z+.03+rng()*.81,rng()*.074+.013,.032)
      }
    }
    // Two graduated paths join the north and south bridge terminals.
    for(const s of [-1,1]){
      for(const x of [5.27,4.24,1.67]){
        box('#170f1d',s*x-.102,-24,.204,48)
        box('#b9855a',s*x-.055,-24,.11,48)
        box('#f4c38e',s*x-.013,-24,.026,48)
      }
      for(let i=-24;i<24;i++){
        const x=s*4.73
        box('#131521',x-.303,i+.04,.606,.92)
        for(let j=-2;j<=2;j++)box('#8e604a',x+j*.11-.018,i+.13,.036,.68)
        box('#eab781',x-.27,i+.821,.54,.031)
      }
    }
    c.fillStyle='#19192a';c.beginPath();c.arc(0,Z,14.67,0,TAU);c.fill()
    for(let j=0;j<7;j++){
      const r=1.19+2.074*j
      const n=(j+1)*12
      for(let i=0;i<n;i++){
        const hue=31+6*cos(i*.63)+j*1.31+7*rng()
        ring(r,grain(hue,5),2.02,i/n*TAU+.008/r,(i+1)/n*TAU-.008/r)
      }
    }
    for(const [r,d] of [[1.29,.104],[2.24,.039],[4.25,.083],[6.267,.107],[8.414,.059],[12.58,.129],[14.44,.13]]){
      ring(r,'#171323',d+.14);ring(r,'#b37244',d);ring(r-.027,'#e0b780',d*.29)
    }
    for(let i=0;i<16;i++){
      const theta=i*TAU/16+.133
      const path=(f,r)=>[r*cos(theta+f),Z+r*sin(theta+f)]
      for(let j=0;j<3;j++){
        const t=.022*j
        line(j===2?'#b5825c':'#865843',.028,[path(t,4.58),path(t,6.81),path(t+.102,7.82),path(t+.1,9.84)])
      }
      ring(10.542,i%2?'#75472f':'#bd8858',.046,theta,theta+.266)
    }
    for(let i=0;i<128;i++){
      const a=i*TAU/128,d=i%8===0?.91:i%2?.23:.42
      line(i%8?'#b07855':'#ffe0ac',i%8?.057:.095,
        [[13.03*cos(a),Z+13.03*sin(a)],[(13.03+d)*cos(a),Z+(13.03+d)*sin(a)]])
    }
    for(const s of [-1,1]){
      c.save();c.translate(0,s>0?17.46:-20.26);c.rotate(s>0?0:PI)
      c.fillStyle='#ebd3b0';c.textAlign='center'
      c.font='500 .38px "IBM Plex Mono", monospace'
      c.fillText(s>0?'05    /    HALO   PAVILION':'01   /   OMARCHY  CENTRAL',0,.17,5.36)
      for(const x of [-2.82,2.82])line('#ffd6a0',.063,[[x-.26,.08],[x,-.15],[x+.26,.08]])
      c.restore()
    }
  }),true,8)
}

function terrace(k,s,n){
  const {a,solid,enamel,metal,detail,tree,cluster,pulse}=k
  const x=s*9.68,z=n<0?-18.83:16.75
  const w=3.88,d=5.51
  solid(a,x,z,w,d,null,{strength:.51})
  const bed=(y,dr=0)=>oval(x,y,z,w+dr,d+dr,24,.63,s*n*.22)
  enamel.plinth(bed(.037),.54,wine)
  metal.plinth(bed(.564,.04),.21,copper)
  pulse.strip(bed(.522,.062),bed(.579,.062),amber)
  enamel.cap(bed(.787,-.27),ink)
  tree(x-.14*s,.74,z-.61*n,n===1?4.36:3.68)
  tree(x+.46*s,.74,z+.99*n,2.69)
  for(let i=0;i<11;i++){
    const t=i*TAU/11
    cluster(x+1.31*sin(t),1.11,z+2.1*cos(t),1.41,.84,1.42,i%3?'#9daf66':'#c27460')
  }
  for(let j=0;j<3;j++){
    const seat=row(12,u=>V(x-s*(1.86+j*.157+.22*sin(u*PI)),.519,z+(u-.5)*3.31))
    detail.rail(seat,.139,.071,j%2?'#a96746':'#c48959')
  }
}

export function plaza(k){
  const {root,metal,ribbon,pulse,detail}=k
  const map=terrazzo()
  map.name='Halo • radial terrazzo'
  const floor=mat('Halo • basalt promenade',{map,rough:.585,metal:.294,alphaTest:.73,bumpMap:map,bumpScale:.004})
  plane(root,floor,0,.019,0,36,48,0,-PI/2).name='Halo • walkable promenade'
  for(const s of [-1,1]){
    for(const n of [-1,1])terrace(k,s,n)
    const slot=n=>[V(s*4.258,.031,n),V(s*4.329,.031,n)]
    const rim=n=>[V(s*5.48,.033,n),V(s*5.565,.033,n)]
    for(const [a,b] of [[-24,-17.19],[11.12,24]]){
      pulse.strip(slot(a),slot(b),fire)
      metal.strip(rim(a),rim(b),brass)
    }
    for(let i=0;i<7;i++){
      const z=12.61+i*1.61
      const band=h=>[V(s*4.452,.036,h),V(s*5.036,.036,h)]
      ribbon.strip(band(z),band(z+.054),warm)
    }
  }
  for(const r of [1.26,6.27,12.58,14.44]){
    turn(r===12.58?metal:pulse,[[r,.035],[r+.058,.035]],r===1.26?warm:r===12.58?gold:fire,96)
  }
  for(let i=0;i<16;i++){
    const a=i*TAU/16
    const line=delta=>row(8,t=>radial(a+.168*t+delta,6.41+5.37*t,.036))
    detail.strip(line(0),line(.009),brass)
    pulse.strip(line(.021),line(.029),i%2?fire:amber)
  }
  const spinner=group(root,'Halo • floor dial',0,0,Z)
  const dial=new Fabric(k.materials.pulse,false)
  for(let i=0;i<16;i++){
    const t=TAU*i/16
    for(const [r,w] of [[2.38,.04],[6.47,.086],[12.284,.058]]){
      turn(dial,[[r,.044],[r+w,.044]],i%2?amber:warm,7,0,t,t+.136)
    }
  }
  dial.flush(spinner,'Light passing through floor channels')
  return t=>{spinner.rotation.y=-PI*smoothDial(t)}
}
function smoothDial(t){
  const v=Math.max(0,Math.min(1,(t-.18)/7.53))
  return v*v*(3-2*v)
}
