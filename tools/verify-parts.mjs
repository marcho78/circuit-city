// Run against a fresh Vite scene. No screen captures or runtime edits.
// DISCRETE=1 node tools/verify-parts.mjs --strict --touch
// BOARDS=om,win,mac,dgx,halo node tools/verify-parts.mjs --json --strict
import {PerspectiveCamera,Vector3} from 'three'
import {launch} from './browser.mjs'
import {projection,constrain,componentLens,flyToPart} from '../src/play/board/geometry.js'
import {Pilot} from '../src/play/pilot.js'
import {setLens} from '../src/play/lens.js'
import {onBoard} from '../src/world/layout.js'

const round=v=>Math.round(v*1000)/1000
const v3=()=>new Vector3()
const point=(b,c,y=c.height)=>[b.x+c.x+(c.dx||0),y,b.z+c.z+(c.dz||0)]
const relative=(b,p)=>[p[0]-b.x,p[1],p[2]-b.z].map(round)
const port=Number(process.env.PORT||5180)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid Vite port')
const selected=process.env.BOARDS?.split(',').map(x=>x.trim())
const args=new Set(process.argv.slice(2))
const failed=[],notes=[]
const error=(a,c,reason,context={})=>failed.push({board:a.b.id,id:c?.id,reason,...context})
const note=(a,c,reason,context={})=>notes.push({board:a.b.id,id:c?.id,reason,...context})

// Draw the real package artwork onto a private alpha mask for each package.
// Resolve those masks in painter order to catch selectable but buried parts.
async function collect(){
  const {world,game}=window.circuit
  const [{paintPart,boardPaint},{chipKinds}]=await Promise.all([import('/src/play/board/art.js'),import('/src/world/catalog.js')])
  const islands=[]
  for(const a of world.islands){
    const {b,parts}=a
    const s=5,w=Math.ceil(b.w*s)+8,h=Math.ceil(b.d*s)+8
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    const g=canvas.getContext('2d',{willReadFrequently:true}),owner=new Uint16Array(w*h)
    // Record package translations from boardPaint itself. Using the real
    // draw order keeps this ownership test valid when layering changes.
    const order=new Map(),translate=g.translate.bind(g)
    g.translate=(x,z)=>{order.set(x+','+z,order.size);translate(x,z)}
    // Omarchy also draws continuous copper paths through both crossings.
    // Mirror those exact strokes into a mask, including the elbow radii.
    const pipes=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
    const stroke=g.stroke.bind(g)
    g.stroke=(...args)=>{
      if(args[0] instanceof Path2D){
        pipes.setTransform(g.getTransform())
        for(const key of ['lineWidth','lineJoin','lineCap','strokeStyle'])pipes[key]=g[key]
        pipes.stroke(...args)
      }
      stroke(...args)
    }
    g.setTransform(s,0,0,s,w/2,h/2)
    boardPaint(g,a,s)
    g.setTransform(1,0,0,1,0,0)
    g.translate=translate;g.stroke=stroke
    const masks=parts.map((c,i)=>{
      const rank=order.get(c.x+','+c.z)
      const path=c.mark==='PIPE'&&rank===undefined
      return {c,i,total:0,exposed:0,path,rank:path?-1:rank}
    }).sort((a,b)=>a.rank-b.rank)
    for(const item of masks){
      const {c,i}=item
      const x=w/2+c.x*s,z=h/2+c.z*s,u=c.w*s,v=c.d*s
      if(item.rank===undefined||![x,z,u,v].every(Number.isFinite)||u<=0||v<=0)continue
      const l=Math.max(0,Math.floor(x-u/2)-2),t=Math.max(0,Math.floor(z-v/2)-2)
      const n=Math.min(w-l,Math.ceil(u)+5),m=Math.min(h-t,Math.ceil(v)+5)
      if(n<=0||m<=0)continue
      if(!item.path){
        g.clearRect(0,0,w,h)
        paintPart(g,c,x,z,u,v)
      }
      const alpha=(item.path?pipes:g).getImageData(l,t,n,m).data
      for(let j=0;j<m;j++)for(let k=0;k<n;k++){
        if(alpha[(j*n+k)*4+3]<128)continue
        owner[(t+j)*w+k+l]=i+1;item.total++
      }
    }
    masks.sort((a,b)=>a.i-b.i)
    for(let i=0;i<owner.length;i++)if(owner[i])masks[owner[i]-1].exposed++
    const art=masks.map(({c,total,exposed})=>{
      const index=owner[Math.floor(h/2+c.z*s)*w+Math.floor(w/2+c.x*s)]
      return {area:total,visible:total?exposed/total:0,center:parts[index-1]?.id||null}
    })
    const prints=[]
    const pos=a.legend?.geometry.attributes.position
    for(let j=0;j<(pos?.count||0);j+=4){
      prints.push(Array.from({length:4},(_,i)=>[pos.getX(j+i),pos.getY(j+i),pos.getZ(j+i)]))
    }
    const fps=a.footprints.map(({x,z,w,d,label,pass})=>({x,z,w,d,label,pass}))
    islands.push({b,parts,prints,fps,art})
  }
  game.command('board')
  return {islands,kinds:Object.keys(chipKinds)}
}

// The browser takes care of CSS breakpoints. The math below independently
// projects sampled mesh centres through the actual Three camera on the CPU.
async function viewports(page){
  const out=[]
  for(const [width,height] of [[1440,900],[390,844],[320,568],[568,320]]){
    await page.setViewportSize({width,height})
    const rect=await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(resolve))
      const {left,top,width,height}=document.querySelector('.bi-stage').getBoundingClientRect()
      return {left,top,width,height}
    })
    if(rect.width<=0||rect.height<=0)throw Error('Board view did not open')
    const ui=await page.evaluate(checkUI)
    out.push({viewport:[width,height],rect,...ui})
  }
  return out
}
// Use the live inspector to exercise the largest roof offsets, including
// switching from Hardware to City after zooming all the way in.
async function checkUI(){
  const {world,game}=window.circuit
  const {boardPaint}=await import('/src/play/board/art.js')
  const {projection}=await import('/src/play/board/geometry.js')
  const el=sel=>document.querySelector('.cc-board '+sel)
  const rect=el('.bi-stage').getBoundingClientRect()
  const canvas=document.createElement('canvas')
  const g=canvas.getContext('2d')
  const seen=new Set(),translate=g.translate.bind(g)
  g.translate=(x,z)=>{seen.add(x+','+z);translate(x,z)}
  const stroke=g.stroke.bind(g)
  let pipes=[]
  g.stroke=(...args)=>{
    if(args[0] instanceof Path2D)for(const c of pipes){
      if(g.isPointInStroke(args[0],c.x,c.z))seen.add(c.x+','+c.z)
    }
    stroke(...args)
  }
  const inspector=game.inspector
  const choose=(selector,index)=>{
    const s=el(selector);s.value=String(index)
    s.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const cmd=name=>el('[data-inspect="'+name+'"]').click()
  const ui=[],culled=[]
  for(const [i,a] of world.islands.entries()){
    if(!a.parts.length)continue
    const f=projection(a,rect,{zoom:1,panX:0,panY:0,city:false},[innerWidth,innerHeight])
    seen.clear()
    pipes=a.parts.filter(c=>c.mark==='PIPE')
    boardPaint(g,a,f.scale)
    for(const c of a.parts)if(!seen.has(c.x+','+c.z))culled.push(a.b.id+'/'+c.id)
    const candidates=a.parts.filter(c=>Math.abs(c.dx||0)*f.scale*14>=rect.width*.4||Math.abs(c.dz||0)*f.scale*14>=rect.height*.4)
    if(!candidates.length)continue
    choose('.bi-district select',i)
    for(const c of candidates){
      const project=phase=>{
        const {p,fov}=inspector.draw()
        const city=inspector.live
        const s=innerHeight*.5/Math.tan(fov*Math.PI/360)/(p[1]-(city?(c.print?.y??c.height):0))
        const x=innerWidth/2-rect.left+s*(a.b.x+c.x+(city?c.dx||0:0)-p[0])
        const y=innerHeight/2-rect.top+s*(a.b.z+c.z+(city?c.dz||0:0)-p[2])
        ui.push({board:a.b.id,id:c.id,phase,x,y,inside:x>=0&&y>=0&&x<rect.width&&y<rect.height})
      }
      const index=a.parts.indexOf(c)
      cmd('fit');cmd('hardware');choose('.bi-search select',index)
      inspector.draw()
      for(let j=0;j<7;j++)cmd('more')
      project('hardware')
      cmd('city');project('hardware to city')
      choose('.bi-search select',index);project('city')
      cmd('hardware');project('city to hardware')
    }
  }
  return {culled,ui}
}
const chamber=new PerspectiveCamera(65,1,.05,5000)
// Check the full projected rectangles as well as individual points. The
// first-hit rule for roof marks relies on there being no overlapping pair.
function overlap(a,c,f,p){
  const box=(part,r)=>{
    const {cos,sin,w,d}=part.print,s=r.w/part.w
    return {u:[cos,-sin],v:[sin,cos],w:w*s/2,d:d*s/2}
  }
  const left=box(c,p)
  for(const other of a.parts){
    if(!other.print||other===c)continue
    const q=f.bounds(other),dx=p.x-q.x,dy=p.y-q.y
    const right=box(other,q)
    if(Math.hypot(dx,dy)>Math.hypot(left.w,left.d)+Math.hypot(right.w,right.d))continue
    const separate=([x,y])=>{
      const extent=b=>b.w*Math.abs(x*b.u[0]+y*b.u[1])+b.d*Math.abs(x*b.v[0]+y*b.v[1])
      return Math.abs(dx*x+dy*y)>=extent(left)+extent(right)-.0001
    }
    if(![left.u,left.v,right.u,right.v].some(separate))return other.id
  }
}
function checkProjection(a,c,report,screen,zoom,city,print){
  const {viewport,rect}=screen
  const {width:w,height:h}=rect
  const state={city,zoom,panX:0,panY:0}
  if(zoom>1){
    const scale=projection(a,rect,state,viewport).scale
    state.panX=-(c.x+(city?c.dx||0:0))*scale;state.panY=-(c.z+(city?c.dz||0:0))*scale
    constrain(a,rect,state)
  }
  const f=projection(a,rect,state,viewport),m=f.bounds(c)
  let x,y
  if(city){
    chamber.aspect=viewport[0]/viewport[1]
    chamber.updateProjectionMatrix()
    setLens(chamber,f.pose)
    const target=print?.center||[c.x+(c.dx||0),c.height,c.z+(c.dz||0)]
    const p=v3().set(a.b.x+target[0],target[1],a.b.z+target[2]).project(chamber)
    x=(p.x+1)*viewport[0]/2-rect.left
    y=(1-p.y)*viewport[1]/2-rect.top
    if(print){
      const other=overlap(a,c,f,m)
      if(other)error(a,c,'Overlapping projected roof marks',{other,zoom,viewport})
      const [u,v,,t]=print.corners
      for(const l of [.02,.09,.5,.91,.98])for(const k of [.02,.18,.5,.82,.98]){
        const q=u.map((val,i)=>val+(v[i]-val)*l+(t[i]-val)*k)
        const ndc=v3().set(a.b.x+q[0],q[1],a.b.z+q[2]).project(chamber)
        const mx=(1+ndc.x)*viewport[0]*.5-rect.left,my=(1-ndc.y)*viewport[1]*.5-rect.top
        if(mx<0||mx>=w||my<0||my>=h)continue
        report.markSamples++
        if(f.hit(mx,my)!==c)report.markMisses[c.id]=(report.markMisses[c.id]||0)+1
      }
    }
  }else{
    x=f.ox+c.x*f.scale
    y=f.oy+c.z*f.scale
  }
  const offset=Math.hypot(x-m.x,y-m.y),picked=f.hit(x,y)
  const key=viewport.join('x')+' '+(city?'city':'hardware')+' '+zoom+'x'
  report.total++
  report.maxError=Math.max(report.maxError,offset)
  if(!Number.isFinite(offset)||offset>.55)error(a,c,'Locator drift',{key,pixels:round(offset)})
  if(x<0||y<0||x>=w||y>=h){
    report.clipped++
    error(a,c,'Center outside stage',{key,x:round(x),y:round(y)})
    report.offStage.add(c.id)
  }
  if(picked!==c){
    report.misses++
    error(a,c,'Center resolves to another part',{key,actual:picked?.id})
    report.unpickable.add(c.id)
  }
  if(zoom===1&&Math.min(m.w,m.h)<6)report.tiny++
}
const same=(f,p)=>['x','z','w','d'].every(k=>Math.abs(f[k]-p[k])<.001)
const inside=(c,x,z,extra=0)=>Math.abs(x-c.x)<=c.w*.5+extra&&Math.abs(z-c.z)<=c.d*.5+extra
function registry(a,kinds,screens){
  const {b,fps,parts,prints,art}=a
  const ids=new Set(),matches=new Map()
  const m={board:b.id,parts:parts.length,primary:parts.filter(c=>c.priority===1).length,
    footprints:fps.length,labeled:0,matched:0,aliases:[],manual:[],unlabeled:[],prints:prints.length,
    projection:{total:0,maxError:0,misses:0,clipped:0,markSamples:0,markMisses:{},offStage:new Set(),unpickable:new Set(),tiny:0}}
  if(!parts.length)error(a,null,'Empty registry')
  for(const f of fps){
    const c=parts.find(c=>same(f,c))
    if(f.label){
      m.labeled++
      if(!c){
        // A canopy can overhang a smaller collision base or surround several feet.
        const owner=parts.find(p=>p.id===f.label&&inside(p,f.x,f.z)&&f.w<=p.w&&f.d<=p.d)
        if(!owner)error(a,{id:f.label},'No matching registered footprint',{x:f.x,z:f.z})
      }
      else if(c.id!==f.label)m.aliases.push([f.label,c.id])
    }
    if(c)m.matched++
    else if(f.w*f.d>=30&&!parts.some(c=>inside(c,f.x,f.z,1)))m.unlabeled.push([f.x,f.z,f.w,f.d].map(round))
  }
  for(const corners of prints){
    const center=[0,1,2].map(j=>corners.reduce((v,p)=>v+p[j]*.25,0))
    const c=parts.find(c=>Math.hypot(c.x+(c.dx||0)-center[0],c.z+(c.dz||0)-center[2])<.01)
    if(!c||matches.has(c.id))error(a,c,'Unmatched or duplicate roof mark',{center})
    else matches.set(c.id,{center,corners})
  }
  for(const [i,c] of parts.entries()){
    const invalid=!['id','name','place','description','kind','mark'].every(k=>typeof c[k]==='string'&&c[k].trim())||
      ![c.x,c.z,c.w,c.d,c.height,c.dx??0,c.dz??0,c.angle??0].every(Number.isFinite)||
      !Number.isFinite(c.printHeight??0)||Math.min(c.w,c.d,c.height)<=0||![1,2,3].includes(c.priority)||!kinds.includes(c.kind)
    if(invalid){error(a,c,'Incomplete metadata');continue}
    if(c.description.length>=130)note(a,c,'Long description',{length:c.description.length})
    if(ids.has(c.id))error(a,c,'Duplicate ID on board')
    ids.add(c.id)
    if(!fps.some(f=>same(f,c)))m.manual.push(c.id)
    if(!onBoard(b,b.x+c.x,b.z+c.z))error(a,c,'Center falls off board')
    const bad=[]
    for(const u of [-1,1])for(const v of [-1,1]){
      const x=c.x+u*(c.w*.5-.001),z=c.z+v*(c.d*.5-.001)
      if(!onBoard(b,b.x+x,b.z+z))bad.push([x,z].map(round))
    }
    if(bad.length)note(a,c,'Footprint crosses board cut',{bad})
    if(!art[i].visible)error(a,c,'Hardware art completely covered')
    else if(art[i].center!==c.id||art[i].visible<.65)note(a,c,'Hardware art overlaps',{visible:round(art[i].visible),center:art[i].center})
    const marked=matches.get(c.id)
    if(!!marked!==!!c.print)error(a,c,'Roof mark and picker geometry disagree')
    if(!marked&&Math.min(c.w,c.d)>2.75&&!['fan','capacitor'].includes(c.kind))error(a,c,'Expected roof mark missing')
    for(const s of screens)for(const zoom of [1,2.4025,14])for(const city of [false,true]){
      checkProjection(a,c,m.projection,s,zoom,city,c.print&&marked)
    }
  }
  const p=m.projection
  for(const [id,samples] of Object.entries(p.markMisses)){
    error(a,{id},'Roof label extends outside its selectable area',{samples})
  }
  p.offStage=[...p.offStage];p.unpickable=[...p.unpickable];p.maxError=round(p.maxError)
  a.matches=matches
  return m
}

// Exercise the actual assignment, then send the resulting eye and forward
// vector to the page. The ray test uses scene triangles, not the registry boxes
// used by componentLens itself.
function approaches(islands){
  const probes=[],pilot=new Pilot([])
  for(const a of islands){
    const {b,parts,matches}=a
    for(const c of parts){
      const expected=componentLens(a,c)
      flyToPart(pilot,a,c)
      const frame=pilot.view(10)
      if(!pilot.fly||pilot.riding||Object.keys(expected).some(k=>pilot[k]!==expected[k])||
         ![...frame.p,frame.pitch,frame.yaw].every(Number.isFinite)){
        error(a,c,'Invalid flight assignment');continue
      }
      const [x,y,z]=frame.p
      if(x< -240||x>605||y<3||y>470||z< -498||z>350)error(a,c,'Flight beyond Pilot bounds')
      const target=point(b,c),[u,,v]=target
      chamber.aspect=1.6;chamber.updateProjectionMatrix();setLens(chamber,frame)
      const ndc=v3().fromArray(target).project(chamber)
      if(Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))>1)note(a,c,'Roof outside camera frame',{ndc:ndc.toArray().map(round)})
      const eye=frame.p,forward=chamber.getWorldDirection(v3()).toArray()
      const base=[b.x+c.x,b.z+c.z]
      const corners=matches.get(c.id)?.corners.map(([x,y,z])=>[x+b.x,y,z+b.z])
      probes.push({board:b.id,id:c.id,eye,forward,target,base,w:c.w,d:c.d,corners})
    }
  }
  return probes
}

function inspectGeometry({probes,boards}){
  const {world}=window.circuit
  const islands=world.islands.filter(a=>boards.includes(a.b.id))
  const roots=world.islands.map(a=>a.root)
  const required=new Set(world.islands.map(a=>a.detail.root))
  const excluded=new Set(world.trains.map(t=>t.root))
  const models={}
  for(const name of ['station','tower']){
    const all=world.heroModels?.[name]||[]
    models[name]=all.length?'GLB':'proxy'
    for(const o of all)required.add(o)
    if(all.length)for(const o of world.proxies[name])excluded.add(o)
  }
  world.scene.updateMatrixWorld(true)
  const meshes=[],names=[]
  let count=0
  function walk(o,path,local){
    if(excluded.has(o)||!o.visible&&!required.has(o)||o.isSkinnedMesh||
      ['Roof reference marks','Commuters','Amber Line • passengers','Cybercab'].includes(o.name))return
    const next=o.name?[...path,o.name]:path
    if(o.isMesh&&o.geometry.attributes.position&&o.material.visible!==false&&o.material.opacity>.45&&o.material.name!=='Fibre dust'){
      const g=o.geometry,start=g.drawRange.start
      const end=Math.min(start+g.drawRange.count,g.index?.count??g.attributes.position.count)
      const instances=o.isInstancedMesh?o.count:1
      if(end>start&&instances>0){
        const suffix=o.material.name&&o.material.name!==o.name?[o.material.name]:[]
        const label=names.push([...next,...suffix].slice(-3).join(' / ')||o.type)-1
        meshes.push({o,start,end,instances,label,local})
        count+=instances*Math.ceil((end-start)/3)
      }
    }
    for(const child of o.children)walk(child,next,local||roots.includes(child))
  }
  walk(world.scene,[],false)
  // One x/z grid for fast vertical and oblique rays. A separate one-metre
  // height raster flags clusters that have no registered building nearby.
  const size=4,key=(x,z)=>x+z*4096,bins=new Map(),faces=new Float32Array(count*9)
  const refs=new Uint32Array(count),visited=new Uint32Array(count)
  const gridW=900,gridH=900,X=-260,Z=-510
  const roofs=new Float32Array(gridW*gridH),owners=new Uint32Array(gridW*gridH)
  let indexed=0,tests=0,rays=0
  let vertices=new Float64Array(0)
  const matrix=world.camera.matrixWorld.clone(),instance=matrix.clone()
  for(const {o,start,end,instances,label,local} of meshes){
    const pos=o.geometry.attributes.position,index=o.geometry.index?.array
    if(vertices.length<pos.count*3)vertices=new Float64Array(pos.count*3)
    for(let n=0;n<instances;n++){
      if(o.isInstancedMesh){
        o.getMatrixAt(n,instance)
        matrix.multiplyMatrices(o.matrixWorld,instance)
      }else matrix.copy(o.matrixWorld)
      const m=matrix.elements
      for(let i=0,j=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        vertices[j++]=m[0]*x+m[4]*y+m[8]*z+m[12]
        vertices[j++]=m[1]*x+m[5]*y+m[9]*z+m[13]
        vertices[j++]=m[2]*x+m[6]*y+m[10]*z+m[14]
      }
      for(let i=start;i<end;i+=3){
        const a=3*(index?index[i]:i),b=3*(index?index[i+1]:i+1),c=3*(index?index[i+2]:i+2)
        const ay=vertices[a+1],by=vertices[b+1],cy=vertices[c+1]
        if(Math.max(ay,by,cy)<.12||Math.min(ay,by,cy)>490)continue
        const ax=vertices[a],az=vertices[a+2],bx=vertices[b],bz=vertices[b+2],cx=vertices[c],cz=vertices[c+2]
        const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx)
        const z0=Math.min(az,bz,cz),z1=Math.max(az,bz,cz)
        if(x0>X+gridW||x1<X||z0>Z+gridH||z1<Z||x1-x0>900||z1-z0>900)continue
        const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az
        let j=indexed*9
        faces[j++]=ax;faces[j++]=ay;faces[j++]=az
        faces[j++]=ux;faces[j++]=uy;faces[j++]=uz
        faces[j++]=vx;faces[j++]=vy;faces[j++]=vz
        refs[indexed]=label
        for(let z=Math.floor((z0-.001)/size);z<=Math.floor((z1+.001)/size);z++){
          for(let x=Math.floor((x0-.001)/size);x<=Math.floor((x1+.001)/size);x++){
            const id=key(x,z)
            if(!bins.has(id))bins.set(id,[])
            bins.get(id).push(indexed)
          }
        }
        indexed++
        if(!local||Math.max(ay,by,cy)<5)continue
        const det=ux*vz-uz*vx
        if(Math.abs(det)<1e-9)continue
        for(let z=Math.ceil(z0-.5);z<=z1-.5;z++)for(let x=Math.ceil(x0-.5);x<=x1-.5;x++){
          const dx=x+.5-ax,dz=z+.5-az
          const u=(dx*vz-dz*vx)/det,v=(dz*ux-dx*uz)/det
          if(u<0||v<0||u+v>1)continue
          const k=(z-Z)*gridW+x-X,y=ay+u*uy+v*vy
          if(y>roofs[k]){roofs[k]=y;owners[k]=label}
        }
      }
    }
  }
  // A two-sided Möller–Trumbore test on the finite segment. Limit traversal
  // to crossed cells and use a stamp so shared triangles are tested once.
  const empty=[]
  function cast(a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    let x=Math.floor(a[0]/size),z=Math.floor(a[2]/size),nearest=1.000001,top=-1
    const endX=Math.floor(b[0]/size),endZ=Math.floor(b[2]/size)
    const sx=Math.sign(dx),sz=Math.sign(dz),stepX=size/Math.abs(dx),stepZ=size/Math.abs(dz)
    let tx=x===endX?Infinity:((x+(sx>0?1:0))*size-a[0])/dx
    let tz=z===endZ?Infinity:((z+(sz>0?1:0))*size-a[2])/dz
    rays++
    while(true){
      for(const t of bins.get(key(x,z))||empty){
        if(visited[t]===rays)continue
        visited[t]=rays;tests++
        const j=t*9
        const ux=faces[j+3],uy=faces[j+4],uz=faces[j+5],vx=faces[j+6],vy=faces[j+7],vz=faces[j+8]
        const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx
        const det=ux*px+uy*py+uz*pz
        if(Math.abs(det)<1e-10)continue
        const rx=a[0]-faces[j],ry=a[1]-faces[j+1],rz=a[2]-faces[j+2]
        const u=(rx*px+ry*py+rz*pz)/det
        if(u< -1e-7||u>1.0000001)continue
        const qx=ry*uz-rz*uy,qy=rz*ux-rx*uz,qz=rx*uy-ry*ux
        const v=(dx*qx+dy*qy+dz*qz)/det
        if(v< -1e-7||u+v>1.0000001)continue
        const f=(vx*qx+vy*qy+vz*qz)/det
        if(f>.000001&&f<nearest){nearest=f;top=t}
      }
      if(Math.min(tx,tz)>nearest)break
      if(tx<tz){x+=sx;tx=x===endX?Infinity:tx+stepX}
      else{z+=sz;tz=z===endZ?Infinity:tz+stepZ}
    }
    if(top<0)return null
    const p=[a[0]+nearest*dx,a[1]+nearest*dy,a[2]+nearest*dz]
    return {p,d:nearest*Math.hypot(dx,dy,dz),object:names[refs[top]]}
  }
  function roof(x,z){return cast([x,491,z],[x,.12,z])}
  const results=[]
  for(const {board,id,eye,forward,target,base,w,d,corners} of probes){
    const [x,y,z]=target
    const within=p=>p[1]<=y+.42&&(
      Math.abs(p[0]-base[0])<=w*.52+.35&&Math.abs(p[2]-base[1])<=d*.52+.35||
      Math.abs(p[0]-x)<=w*.52+.35&&Math.abs(p[2]-z)<=d*.52+.35)
    const ceiling=roof(eye[0],eye[2])
    const over=ceiling?.p[1]>eye[1]-.1?ceiling:null
    const depth=Math.hypot(x-eye[0],y-eye[1],z-eye[2])+Math.max(w,d,2)
    const aim=cast(eye,eye.map((v,i)=>v+forward[i]*depth))
    let closest=null,enclosed=0
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let r=-1;r<=1;r++){
      const length=Math.hypot(u,v,r)
      if(!length)continue
      const reach=over?65:.4
      const hit=cast(eye,[eye[0]+reach*u/length,eye[1]+reach*v/length,eye[2]+reach*r/length])
      if(hit){enclosed++;if(!closest||hit.d<closest.d)closest=hit}
    }
    let visible=0,found=0,maxRoof=0,markBlocked=0,blocker,markBlocker
    if(corners){
      const a=corners[0],b=corners[1],c=corners[3]
      for(const u of [.12,.5,.88])for(const v of [.18,.5,.82]){
        const p=a.map((n,i)=>n+u*(b[i]-n)+v*(c[i]-n))
        const hit=roof(p[0],p[2])
        if(hit&&hit.p[1]>p[1]+.012){markBlocked++;markBlocker??=hit}
      }
    }
    // Five by five probes cover the interior of the package's upper face.
    // Catch vertical occlusion too, e.g. little controls under a station.
    for(const u of [-.32,-.16,0,.16,.32])for(const v of [-.32,-.16,0,.16,.32]){
      const px=x+u*w,pz=z+v*d
      const q=roof(px,pz)
      if(!q||q.p[1]<Math.min(.75,y*.48))continue
      maxRoof=Math.max(maxRoof,q.p[1])
      found++
      const h=Math.min(y,q.p[1])
      const hit=cast(eye,[px,h-.055,pz])
      if(!hit||within(hit.p))visible++
      else blocker??=hit
    }
    results.push({board,id,over,enclosed,near:closest?.d<=.4?closest:null,
      aim,centered:aim?within(aim.p):false,found,visible,maxRoof,markBlocked,markBlocker,blocker})
  }

  const clusters=[]
  for(const {b,parts} of islands){
    const cell=(x,z)=>(z+b.z-Z)*gridW+x+b.x-X
    const hot=new Set()
    for(let z=-b.d/2;z<b.d/2;z++)for(let x=-b.w/2;x<b.w/2;x++){
      const k=cell(x,z)
      if(roofs[k]<6)continue
      const covered=parts.some(c=>{
        const ux=x+.5-c.x,uz=z+.5-c.z
        return Math.abs(ux)<=c.w*.5+2.5&&Math.abs(uz)<=c.d*.5+2.5||
          Math.abs(ux-(c.dx||0))<=c.w*.5+2.5&&Math.abs(uz-(c.dz||0))<=c.d*.5+2.5
      })
      if(!covered)hot.add(k)
    }
    for(const first of hot){
      const list=[first]
      hot.delete(first)
      const labels=new Map()
      let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,top=0
      for(let j=0;j<list.length;j++){
        const k=list[j],x=k%gridW+X-b.x,z=Math.floor(k/gridW)+Z-b.z
        x0=Math.min(x0,x);x1=Math.max(x1,x+1);z0=Math.min(z0,z);z1=Math.max(z1,z+1)
        top=Math.max(top,roofs[k])
        const name=names[owners[k]]
        labels.set(name,(labels.get(name)||0)+1)
        for(const n of [k-1,k+1,k-gridW,k+gridW])if(hot.delete(n))list.push(n)
      }
      if(list.length>=36)clusters.push({board:b.id,area:list.length,top,bbox:[x0,z0,x1,z1],
        objects:[...labels].sort((a,b)=>b[1]-a[1]).slice(0,3)})
    }
  }
  return {models,indexed,rays,tests,clusters,results}
}

function diagnostics(islands,stats,probes,results){
  for(const a of islands){
    const summary=stats.find(t=>t.board===a.b.id)
    Object.assign(summary,{eyesUnderRoof:[],nearEye:[],offCenter:[],obscured:[],marksAtRisk:[]})
    const local=hit=>hit?{object:hit.object,point:relative(a.b,hit.p)}:null
    for(const r of results.filter(t=>t.board===a.b.id)){
      const c=a.parts.find(c=>c.id===r.id)
      const probe=probes.find(t=>t.board===a.b.id&&t.id===r.id)
      const eye=relative(a.b,probe.eye)
      if(r.over){
        summary.eyesUnderRoof.push(c.id)
        const flag=r.enclosed===26&&!r.centered?error:note
        flag(a,c,'Roof above flight camera',{eye,ceiling:local(r.over),enclosed:r.enclosed})
      }
      if(r.near){
        summary.nearEye.push(c.id)
        error(a,c,'Structure within 40 cm of flight camera',{eye,hit:local(r.near)})
      }
      if(!r.centered)summary.offCenter.push(c.id)
      if(!r.found||r.visible<r.found*.5){
        summary.obscured.push(c.id)
        const flag=r.visible===0&&!r.centered?error:note
        flag(a,c,'Weak roof visibility',{eye,seen:r.visible,samples:r.found,aim:local(r.aim),blocker:local(r.blocker)})
      }
      if(r.markBlocked){
        summary.marksAtRisk.push(c.id)
        note(a,c,'Roof label intersects elevated geometry',{samples:r.markBlocked,hit:local(r.markBlocker)})
      }
    }
  }
}
async function openPage(browser,errors,options){
  const page=await browser.newPage(options)
  await page.routeWebSocket('**',()=>{})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const params=new URLSearchParams(process.env.OPTS||'')
  if(!params.has('q'))params.set('q','low')
  if(!params.has('webgl'))params.set('webgl','')
  await page.goto('http://127.0.0.1:'+port+'/?qa&'+params)
  await page.waitForFunction(()=>!!window.circuit,null,{timeout:45000}).catch(e=>{throw Error([e.message,...errors].join('\n'))})
  return page
}
// Run real Chromium touch events through the inspector. Integer CSS pixels
// exercise rounding at fit scale, especially for parts nested in larger ones.
async function touches(browser,errors,islands){
  const page=await openPage(browser,errors,{viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  await page.evaluate(()=>window.circuit.game.command('board'))
  let taps=0
  for(const city of [true,false])for(const a of islands){
    const points=await page.evaluate(({id,city})=>{
      const {world,game}=window.circuit
      const a=world.islands.find(a=>a.b.id===id)
      const s=document.querySelector('.bi-district select')
      s.value=world.islands.indexOf(a)
      s.dispatchEvent(new Event('change',{bubbles:true}))
      document.querySelector('[data-inspect="'+(city?'city':'hardware')+'"]').click()
      const {p,fov}=game.inspector.draw()
      const centers=[],west=[],east=[]
      for(const c of a.parts){
        const m=c.print
        const scale=innerHeight*.5/Math.tan(fov*Math.PI/360)/(p[1]-(city?(m?.y??c.height):0))
        const x=(a.b.x+c.x+(city?c.dx||0:0)-p[0])*scale+innerWidth*.5
        const y=(a.b.z+c.z+(city?c.dz||0:0)-p[2])*scale+innerHeight*.5
        const point=(u=0,v=0)=>({id:c.id,x:Math.round(x+u),y:Math.round(y+v)})
        centers.push(point())
        if(city&&m&&m.w*scale>=8){
          const r=m.w*scale*.39
          west.push(point(-m.cos*r,m.sin*r))
          east.push(point(m.cos*r,-m.sin*r))
        }
      }
      return [...centers,...west,...east]
    },{id:a.b.id,city})
    for(const point of points){
      await page.touchscreen.tap(point.x,point.y)
      taps++
      const chosen=await page.evaluate(()=>window.circuit.game.inspector.part.id)
      if(chosen!==point.id)error(a,point,'Mobile tap missed',{city,x:point.x,y:point.y,chosen})
    }
  }
  return taps
}
const browser=await launch(process.env.GPU||'gl')
try{
  const errors=[]
  const page=await openPage(browser,errors,{viewport:{width:1440,height:900}})
  const {islands:all,kinds}=await page.evaluate(collect)
  const islands=all.filter(a=>!selected||selected.includes(a.b.id))
  if(!islands.length||selected?.some(id=>!islands.some(a=>a.b.id===id)))throw Error('Unknown board. Choose from '+all.map(a=>a.b.id))
  const screens=await viewports(page)
  const stats=islands.map(a=>registry(a,kinds,screens))
  for(const {viewport,ui,culled} of screens){
    for(const part of culled){
      const [board,id]=part.split('/'),a=islands.find(a=>a.b.id===board)
      if(a)error(a,{id},'Hardware package missing at fit',{viewport})
    }
    for(const check of ui){
      const a=islands.find(a=>a.b.id===check.board)
      if(a&&!check.inside)error(a,check,'Live inspector moved selection off stage',{phase:check.phase,viewport})
    }
  }
  const probes=approaches(islands)
  const {results,clusters,...geometry}=await page.evaluate(inspectGeometry,{probes,boards:islands.map(a=>a.b.id)})
  diagnostics(islands,stats,probes,results)
  await page.close()
  const taps=args.has('--touch')?await touches(browser,errors,islands):0
  for(const reason of errors)failed.push({reason})
  const summary={parts:stats.reduce((s,a)=>s+a.parts,0),boards:stats.length,
    scans:stats.reduce((s,a)=>s+a.projection.total,0),taps,
    markSamples:stats.reduce((s,a)=>s+a.projection.markSamples,0),...geometry,
    failures:failed.length,notes:notes.length,reviewClusters:clusters.length}
  if(args.has('--json'))console.log(JSON.stringify({summary,screens,stats,failed,notes,clusters,probes,results},
    (k,v)=>typeof v==='number'?round(v):v,2))
  else{
    console.log(summary)
    for(const a of stats){
      const p=a.projection
      console.log(a.board,a.parts+' parts, '+a.labeled+' labeled footprints, '+a.prints+' roof marks, '+
        p.misses+' center misses, '+p.clipped+' out-of-stage zoom centers, max error '+p.maxError+' px')
    }
    for(const item of [...failed,...notes])console.log(JSON.stringify(item))
    for(const c of clusters)console.log('Review',c.board,c.area+' m²',c.bbox,c.objects[0][0])
  }
  if(args.has('--strict')&&failed.length)process.exitCode=1
}finally{
  await browser.close()
}
