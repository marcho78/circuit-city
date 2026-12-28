// Circuit City social titles: the hook, district chapters, feature supers and the
// end card, typeset natively for 9:16 and 16:9 frames.
//
//   await loadType()      once, before the first frame: faces and the Omarchy wordmark
//   paintType(g, cue)     every frame; g is a CanvasRenderingContext2D
//
// cue = {kind:'hook'|'district'|'feature'|'end', time, duration, id, index, title, sub, align}
// Optional: total (chapter count, 7), accent (CSS colour), shade (scrim strength,
// 0 none .. 2 double, default 1: raise it over bright plates such as white petals),
// side ('center' puts the landscape end card mid-frame instead of the hook's left column),
// exit (fade the end card out over its last half second instead of holding).
// A frame depends only on the canvas size and the cue, so frames can render in any
// order. Nothing is drawn before time 0 or after the duration. The return value lists
// the ink boxes drawn, in canvas pixels, for checks against safe zones and captions.

export const cream='#fff9ec', amber='#ffb74f'
const night='2,8,15'
const DISPLAY='"Barlow Condensed"', SANS='"Space Grotesk"', MONO='"IBM Plex Mono"'
export const HOOK='What if you could walk inside your computer?'

// Names, hardware and signature lights, as in src/world/layout.js and the film.
export const boards={
  om:{name:'Omarchy City',sub:'Dell XPS 15',light:'#5effcf'},
  win:{name:'Memory Gardens',sub:'Windows · HP Z8',light:'#73c8ff'},
  mac:{name:'Silicon Quay',sub:'Mac · Apple Silicon',light:'#e2cbff'},
  dgx:{name:'Compute Exchange',sub:'NVIDIA DGX H100',light:'#b6ff67'},
  halo:{name:'Halo Pavilion',sub:'AMD Ryzen AI Halo',light:'#ff8459'},
  fsd:{name:'Autonomy Bay',sub:'Tesla FSD · Cybercab',light:'#ffc13c'},
  orbit:{name:'Starlink Port',sub:'SpaceX AI · Starlink',light:'#87eeff'},
}
const ledOrder=['om','win','mac','dgx','halo','fsd','orbit']

const files='node_modules/@fontsource/'
export const faces=[
  ['Barlow Condensed',800,files+'barlow-condensed/files/barlow-condensed-latin-800-normal.woff2'],
  ['Barlow Condensed',900,files+'barlow-condensed/files/barlow-condensed-latin-900-normal.woff2'],
  ['Space Grotesk',500,files+'space-grotesk/files/space-grotesk-latin-500-normal.woff2'],
  ['Space Grotesk',600,files+'space-grotesk/files/space-grotesk-latin-600-normal.woff2'],
  ['IBM Plex Mono',500,files+'ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'],
  ['IBM Plex Mono',600,files+'ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2'],
]
let wordmark=null
// root is the project root as a URL. The wordmark is the team's own master,
// src/brand/omarchy.svg, drawn the same way as omarchyWord() in src/brand/omarchy.js.
export async function loadType({root=new URL('../../',import.meta.url),fonts=globalThis.document?.fonts}={}){
  const loads=faces.map(async([family,weight,file])=>{
    const face=new FontFace(family,'url("'+new URL(file,root).href+'")',{weight:String(weight),style:'normal'})
    fonts.add(await face.load())
  })
  const mark=fetch(new URL('src/brand/omarchy.svg',root)).then(r=>r.ok?r.text():'').then(svg=>{
    const paths=Array.from(svg.matchAll(/\sd="([^"]+)"/g),m=>new Path2D(m[1]))
    if(paths.length)wordmark=paths
  }).catch(()=>{})
  await Promise.all([...loads,mark])
  return {faces:faces.length,wordmark:!!wordmark}
}

// Platform UI covers the top 13%, the right 15.5% and the bottom 27% of a 9:16 frame
// (TikTok, Reels and Shorts together). Landscape keeps 6% at the sides and 8% at the
// top and bottom. Captions own a band near the bottom, except in the hook and end card.
export function safeArea(w,h){
  const r=h/w, portrait=r>=1.3, landscape=r<=1/1.3
  const [l,rt,t,b]=portrait?[.067,.155,.131,.271]:landscape?[.06,.06,.08,.08]:[.07,.07,.09,.14]
  return {x:w*l,y:h*t,w:w*(1-l-rt),h:h*(1-t-b),portrait,landscape}
}
export function captionBand(w,h){
  const r=h/w, [a,b]=r>=1.3?[.69,.81]:r<=1/1.3?[.80,.93]:[.78,.90]
  return {x:0,y:h*a,w,h:h*(b-a)}
}
function areaFor(w,h,kind){
  const s=safeArea(w,h)
  if(kind==='hook'||kind==='end')return s
  const bottom=Math.min(s.y+s.h,captionBand(w,h).y-h*.015)
  return {...s,h:bottom-s.y}
}

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const span=(t,a,b)=>clamp((t-a)/(b-a))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const out3=x=>1-(1-clamp(x))**3
const out5=x=>1-(1-clamp(x))**5
const inOut=x=>{x=clamp(x);return x<.5?4*x*x*x:1-(-2*x+2)**3/2}
const rgba=(hex,a)=>{const n=parseInt(hex.slice(1),16);return 'rgba('+(n>>16&255)+','+(n>>8&255)+','+(n&255)+','+clamp(a).toFixed(3)+')'}

function face(g,weight,size,family,track=0){
  g.font=weight+' '+size.toFixed(2)+'px '+family
  g.letterSpacing=(track*size).toFixed(2)+'px'
  g.fontKerning='normal'
}
function ink(g,text){
  const m=g.measureText(text)
  return {adv:m.width,l:m.actualBoundingBoxLeft,r:m.actualBoundingBoxRight,a:m.actualBoundingBoxAscent,d:m.actualBoundingBoxDescent}
}
function fitSize(g,text,weight,family,track,measure){
  face(g,weight,100,family,track)
  const m=ink(g,text)
  return 100*measure/Math.max(1,m.l+m.r)
}
// A typeset line: its ink metrics, cap height and width at one size.
function line(g,text,weight,family,size,track=0){
  face(g,weight,size,family,track)
  const m=ink(g,text), cap=ink(g,'H').a
  return {text,weight,family,size,track,m,cap,w:m.l+m.r}
}
// Draw with the ink, not the advance, on the left axis. Round capitals hang a
// little past it so they look aligned with the straight ones.
function put(g,L,x,y,fill,boxes,role){
  face(g,L.weight,L.size,L.family,L.track)
  const hang=/^[OCGQS]/.test(L.text)?.014*L.size:0
  g.fillStyle=fill
  g.fillText(L.text,x+L.m.l-hang,y)
  if(boxes)boxes.push({role,text:L.text,x:x-hang,y:y-L.m.a,w:L.w,h:L.m.a+L.m.d})
}
function lift(g,size,k=1){
  g.shadowColor='rgba('+night+','+(.8*k).toFixed(3)+')'
  g.shadowBlur=size*.07
  g.shadowOffsetX=0
  g.shadowOffsetY=size*.018
}
function flat(g){g.shadowColor='rgba(0,0,0,0)';g.shadowBlur=0;g.shadowOffsetY=0}
// A soft local shade behind type, never a bar across the frame.
let shadeK=1
function shade(g,cx,cy,rx,ry,alpha){
  alpha=Math.min(.9,alpha*shadeK)
  if(alpha<=.002||rx<=0||ry<=0)return
  g.save()
  g.translate(cx,cy)
  g.scale(rx,ry)
  const r=g.createRadialGradient(0,0,0,0,0,1)
  r.addColorStop(0,'rgba('+night+','+alpha.toFixed(3)+')')
  r.addColorStop(.5,'rgba('+night+','+(alpha*.74).toFixed(3)+')')
  r.addColorStop(1,'rgba('+night+',0)')
  g.fillStyle=r
  g.fillRect(-1,-1,2,2)
  g.restore()
}

// Copper routing: 45-degree polylines, vias and signal pulses.
function route(points){
  const seg=[];let total=0
  for(let i=1;i<points.length;i++){
    const d=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
    seg.push(d);total+=d
  }
  return {points,seg,total}
}
function pointAt(R,f){
  let d=clamp(f)*R.total
  for(let i=1;i<R.points.length;i++){
    const s=R.seg[i-1],[x0,y0]=R.points[i-1],[x1,y1]=R.points[i]
    if(d<=s||i===R.points.length-1){const k=s?clamp(d/s):0;return [x0+(x1-x0)*k,y0+(y1-y0)*k]}
    d-=s
  }
  return R.points.at(-1)
}
function stroke(g,R,a,b,width,color){
  if(b-a<=.0005)return
  const A=a*R.total,B=b*R.total
  g.beginPath()
  const p=pointAt(R,a);g.moveTo(p[0],p[1])
  let d=0
  for(let i=1;i<R.points.length;i++){
    const end=d+R.seg[i-1]
    if(end>A){
      if(end<B)g.lineTo(R.points[i][0],R.points[i][1])
      else{const q=pointAt(R,b);g.lineTo(q[0],q[1]);break}
    }
    d=end
  }
  g.lineWidth=width
  g.strokeStyle=color
  g.lineCap='round'
  g.lineJoin='round'
  g.stroke()
}
function via(g,x,y,r,color,alpha=1,glow=0){
  if(alpha<=0)return
  g.save()
  g.globalAlpha*=alpha
  if(glow>0){g.shadowColor=color;g.shadowBlur=r*4*glow}
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill()
  g.shadowBlur=0
  g.beginPath();g.arc(x,y,r*.44,0,Math.PI*2);g.fillStyle='rgb('+night+')';g.fill()
  g.restore()
}
function pulse(g,R,f,r,color,alpha=1){
  if(alpha<=.01)return
  const [x,y]=pointAt(R,f)
  g.save()
  g.globalAlpha*=alpha
  const glow=g.createRadialGradient(x,y,0,x,y,r*5)
  glow.addColorStop(0,'rgba(255,250,236,1)')
  glow.addColorStop(.18,rgba(color,.85))
  glow.addColorStop(1,rgba(color,0))
  g.fillStyle=glow
  g.beginPath();g.arc(x,y,r*5,0,Math.PI*2);g.fill()
  g.restore()
}
// A glint that travels through the letters; p runs from 0 to 1 across the line.
function glint(g,x0,x1,base,hi,p,band=.16){
  if(p<=0||p>=1)return base
  const q=-band+p*(1+band*2), gr=g.createLinearGradient(x0,0,x1,0)
  gr.addColorStop(0,base)
  gr.addColorStop(clamp(q-band),base)
  gr.addColorStop(clamp(q),hi)
  gr.addColorStop(clamp(q+band*.55),base)
  gr.addColorStop(1,base)
  return gr
}
function wordmarkAt(g,x,baseline,capHeight,fill){
  const scale=capHeight/240
  g.save()
  g.translate(x,baseline)
  g.scale(scale,scale)
  g.translate(0,-255)
  g.fillStyle=fill
  for(const path of wordmark)g.fill(path,'evenodd')
  g.restore()
  return 1215*scale
}

// Hook lines: '|' or a newline forces a break and *...* marks an emphasised line.
// The house hook carries its designed breaks; other text is balanced by fitted size.
function hookLines(g,text,measure,maxH){
  const tidy=s=>s.replace(/\s+/g,' ').trim()
  const plain=tidy(text.replace(/\*/g,''))
  if(!/[|\n*]/.test(text)&&plain===HOOK.toUpperCase())
    return [['WHAT IF YOU COULD',false],['WALK INSIDE',true],['YOUR COMPUTER?',false]]
  if(/[|\n]/.test(text))
    return text.split(/\s*[|\n]\s*/).filter(Boolean).map(s=>[tidy(s.replace(/\*/g,'')),/^\*.*\*$/.test(s.trim())])
  const list=plain.split(' '), n=list.length
  const sizes=rows=>rows.map(r=>Math.min(fitSize(g,r,800,DISPLAY,-.012,measure),measure*.26))
  let best=[[plain]],bestScore=-1
  const consider=rows=>{
    const s=sizes(rows), lo=Math.min(...s), hi=Math.max(...s)
    const height=s.reduce((a,b)=>a+b*.92,0)
    const orphan=rows.some(r=>!r.includes(' ')&&r.length<4)
    const score=lo*(hi/lo<1.75?1:.6)*(orphan?.7:1)*(height<=maxH?1:.4)
    if(score>bestScore){bestScore=score;best=rows}
  }
  consider([plain])
  for(let i=1;i<n;i++){
    consider([list.slice(0,i).join(' '),list.slice(i).join(' ')])
    for(let j=i+1;j<n;j++)consider([list.slice(0,i).join(' '),list.slice(i,j).join(' '),list.slice(j).join(' ')])
  }
  return best.map(r=>[r,false])
}

function hook(g,c,W,H,boxes){
  const A=areaFor(W,H,'hook'),t=c.time,D=c.duration
  const measure=A.landscape?A.w*.52:A.w*.965
  const spec=hookLines(g,String(c.title||HOOK).toUpperCase(),measure,A.h*.8)
  const lines=spec.map(([text,em])=>{
    const weight=em?900:800
    const size=Math.min(fitSize(g,text,weight,DISPLAY,-.012,measure),measure*.26)
    return {...line(g,text,weight,DISPLAY,size,-.012),em}
  })
  const gaps=lines.slice(1).map((L,i)=>.2*Math.min(L.cap,lines[i].cap))
  const blockH=lines.reduce((a,L)=>a+L.cap,0)+gaps.reduce((a,b)=>a+b,0)
  const blockW=Math.max(...lines.map(L=>L.w))
  const x0=A.landscape?A.x:A.x+(A.w-measure)/2
  const align=c.align||'center'
  const y0=align==='top'?A.y:align==='bottom'?A.y+A.h-blockH:A.y+(A.h-blockH)*.5
  const E=Math.min(.45,D*.22), leaving=span(t,D-E,D)
  shade(g,x0+blockW*.5,y0+blockH*.52,blockW*.72+W*.05,blockH*.95+H*.03,.5*(1-smooth(leaving)))
  // A slow push keeps the cover frame exact at time 0 and the type alive after it.
  const push=1+.016*inOut(t/Math.max(D,.001)), ax=A.landscape?x0:x0+blockW*.5, ay=y0+blockH*.5
  g.save()
  g.translate(ax,ay);g.scale(push,push);g.translate(-ax,-ay)
  let y=y0
  lines.forEach((L,i)=>{
    y+=L.cap
    const pad=L.cap*.14, stagger=i*.05, go=inOut(span(t,D-E+stagger,D-E+stagger+E*.72))
    const base=L.em?amber:cream, hi=L.em?'#fff6df':'#ffd27a'
    const sweep=span(t,.16+i*.15,.96+i*.15)
    g.save()
    if(go>0){g.beginPath();g.rect(x0-L.size,y-L.cap-pad,blockW+L.size*2,L.cap+pad*2);g.clip()}
    lift(g,L.size)
    put(g,L,x0,y-go*(L.cap+pad*2.2),glint(g,x0,x0+L.w,base,hi,sweep),go>0?null:boxes,L.em?'hook-em':'hook')
    g.restore()
    y+=gaps[i]||0
  })
  g.restore()
  // One trace leaves the question and runs into the footage, carrying a pulse back.
  const last=lines.at(-1), w=Math.max(1.4,last.cap*.03), drop=Math.min(last.cap*.62,A.y+A.h-(y0+blockH)-w*6)
  const ty=y0+blockH+last.cap*.42
  if(drop>w*2){
    const R=route([[x0,ty],[x0+measure*.3,ty],[x0+measure*.3+drop,ty+drop],[x0+measure*.58,ty+drop]])
    const shown=1-out3(span(t,D-E,D-E*.2))
    g.save()
    lift(g,last.size,.6)
    stroke(g,R,0,shown,w,rgba(amber,.92))
    flat(g)
    const end=pointAt(R,shown)
    via(g,end[0],end[1],w*2.6,amber,shown>0?1:0,.35)
    pulse(g,R,1-((t+.25)/1.7)%1,w*1.4,amber,(1-leaving)*smooth(span(t,0,.12)+.0001)*shown)
    g.restore()
    boxes.push({role:'trace',x:x0,y:ty-w*2.6,w:measure*.58+w*2.6,h:drop+w*5.2})
  }
}

function district(g,c,W,H,boxes){
  const A=areaFor(W,H,'district'),t=c.time,D=c.duration
  const b=boards[c.id]||{}, light=c.accent||b.light||amber
  const name=String(c.title||b.name||'').toUpperCase().replace(/\s+/g,' ').trim()
  const sub=String(c.sub??b.sub??'').trim()
  if(!name)return
  const words=name.split(' '), rows=words.length>1?[words.slice(0,-1).join(' '),words.at(-1)]:[name]
  const brand=!!wordmark&&rows[0]==='OMARCHY'
  const measure=A.landscape?A.w*.5:A.w
  const max=A.landscape?H*.135:A.w*.235
  const size=Math.min(max,...rows.map((r,i)=>i===0&&brand?max:fitSize(g,r,800,DISPLAY,-.01,measure)))
  const lines=rows.map(r=>line(g,r,800,DISPLAY,size,-.01))
  const cap=lines[0].cap
  const markCap=cap*.96
  if(brand){lines[0].brand=true;lines[0].w=1215/240*markCap}
  const ks=size*.2, kicker=line(g,'00',600,MONO,ks,.08), kc=kicker.cap
  const ss=size*.235, subL=sub?line(g,sub,A.portrait?600:500,SANS,ss,-.004):null
  const x0=A.landscape?A.x:A.x+(A.w-measure)/2
  const gapK=cap*.42, lead=cap*.15, gapS=cap*.36
  const blockH=kc+gapK+cap*lines.length+lead*(lines.length-1)+(subL?gapS+subL.cap+subL.m.d:0)
  const blockW=Math.max(...lines.map(L=>L.w),subL?subL.w:0)
  const align=c.align||'top'
  const y0=align==='bottom'?A.y+A.h-blockH:align==='center'?A.y+(A.h-blockH)*.5:A.y
  const E=Math.min(.45,D*.28), leaving=span(t,D-E,D), arrive=smooth(span(t,0,.22))
  shade(g,x0+blockW*.45,y0+blockH*.52,blockW*.68+W*.08,blockH*.8+H*.04,.52*arrive*(1-smooth(leaving)))
  // Kicker: a via on the axis, a short trace and the chapter count, typed in.
  const kb=y0+kc, r=Math.max(2,kc*.3), traceEnd=x0+Math.max(measure*.07,kc*2.6)
  const R=route([[x0+r,kb-kc*.5],[traceEnd,kb-kc*.5]])
  const drawn=out3(span(t,0,.34))*(1-out3(span(t,D-E,D-E*.3)))
  g.save()
  lift(g,ks,.7)
  stroke(g,R,0,drawn,Math.max(1.2,kc*.11),light)
  flat(g)
  via(g,x0+r,kb-kc*.5,r,light,arrive*(1-leaving),.4)
  pulse(g,R,span(t,.3,.85),r*.55,light,Math.sin(Math.PI*span(t,.3,.85)))
  const index=String(c.index||1).padStart(2,'0'), total=' / '+String(c.total||7).padStart(2,'0')
  const typed=Math.floor(span(t,.1,.42)*(index+total).length+.0001)
  const kx=traceEnd+kc*.9
  g.globalAlpha=1-smooth(leaving)
  lift(g,ks,1.2)
  face(g,600,ks,MONO,.08)
  g.fillStyle=light
  const shownIndex=(index+total).slice(0,typed)
  g.fillText(shownIndex.slice(0,2),kx,kb)
  const iw=g.measureText(index).width
  if(shownIndex.length>2){face(g,500,ks,MONO,.08);g.fillStyle=rgba(cream,.7);g.fillText(shownIndex.slice(2),kx+iw,kb)}
  if(typed)boxes.push({role:'kicker',text:shownIndex,x:x0,y:kb-kc,w:kx+ks*.62*7-x0,h:kc})
  g.restore()
  // Title rows rise into place through their own masks.
  let y=kb+gapK
  lines.forEach((L,i)=>{
    y+=cap
    const pad=cap*.16, rise=out5(span(t,.08+i*.08,.64+i*.08)), go=inOut(span(t,D-E+i*.05,D-E*.22+i*.05))
    const dy=(1-rise)*(cap+pad*2)-go*(cap+pad*2.2)
    if(rise>0&&go<1){
      g.save()
      g.beginPath();g.rect(x0-size*.2,y-cap-pad,blockW+size*.4,cap+pad*2);g.clip()
      lift(g,size)
      if(L.brand){
        wordmarkAt(g,x0,y+dy,markCap,cream)
        if(rise>.99&&go===0)boxes.push({role:'title',text:L.text,x:x0,y:y-markCap*255/240,w:L.w,h:markCap*285/240})
      }else put(g,L,x0,y+dy,cream,rise>.99&&go===0?boxes:null,'title')
      g.restore()
    }
    y+=lead
  })
  if(subL){
    const show=out3(span(t,.34,.8))*(1-smooth(leaving))
    if(show>0){
      y+=gapS-lead+subL.cap
      g.save()
      g.globalAlpha=show
      lift(g,ss,1.2)
      put(g,subL,x0+(1-show)*ss*.4,y,cream,show>.99?boxes:null,'sub')
      g.restore()
    }
  }
}

function feature(g,c,W,H,boxes){
  const A=areaFor(W,H,'feature'),t=c.time,D=c.duration
  const light=c.accent||boards[c.id]?.light||amber
  const title=String(c.title||'').replace(/\s+/g,' ').trim(), sub=String(c.sub||'').trim()
  if(!title)return
  const measure=A.landscape?A.w*.44:A.w*.94
  let size=A.landscape?H*.07:A.w*.1
  face(g,600,size,SANS,-.02)
  let rows=[title]
  if(ink(g,title).l+ink(g,title).r>measure){
    const list=title.split(' ');let best=null
    for(let i=1;i<list.length;i++){
      const a=list.slice(0,i).join(' '),b=list.slice(i).join(' ')
      const wide=Math.max(ink(g,a).l+ink(g,a).r,ink(g,b).l+ink(g,b).r)
      if(!best||wide<best[0])best=[wide,[a,b]]
    }
    if(best)rows=best[1]
  }
  size=Math.min(size,...rows.map(r=>fitSize(g,r,600,SANS,-.02,measure)))
  const lines=rows.map(r=>line(g,r,600,SANS,size,-.02)), cap=lines[0].cap
  const subL=sub?line(g,sub.toUpperCase(),600,MONO,size*.4,.12):null
  const tw=Math.max(...lines.map(L=>L.w),subL?.w||0)
  const x0=A.landscape?A.x:A.x+(A.w-measure)/2
  const asc=Math.max(cap,lines[0].m.a), lead=cap*.5, w=Math.max(1.4,cap*.05), drop=cap*.34
  const gapT=Math.max(cap*.42,lines.at(-1).m.d+cap*.2), rows2=cap*(lines.length-1)+lead*(lines.length-1)
  const blockH=asc+rows2+gapT+drop+(subL?cap*.62+subL.cap:w*3)
  const align=c.align||'top'
  const y0=align==='bottom'?A.y+A.h-blockH:align==='center'?A.y+(A.h-blockH)*.5:A.y
  const E=Math.min(.38,D*.25), leaving=span(t,D-E,D), arrive=smooth(span(t,0,.2))
  shade(g,x0+tw*.45,y0+blockH*.5,tw*.66+W*.07,blockH*.9+H*.04,.5*arrive*(1-smooth(leaving)))
  // The trace writes first and the words follow its front.
  const ty=y0+asc+rows2+gapT
  const R=route([[x0,ty],[x0+tw*.74,ty],[x0+tw*.74+drop,ty+drop],[x0+tw+drop,ty+drop]])
  const drawn=out3(span(t,0,.4)), wipe=out3(span(t,.06,.52)), clear=inOut(leaving)
  const left=x0+clear*(tw+drop+w*4)
  g.save()
  g.beginPath();g.rect(left-w*3,y0-cap,(x0+wipe*(tw+drop+w*4))-left+w*6,blockH+cap*2);g.clip()
  let y=y0
  lines.forEach((L,i)=>{y+=i?L.cap:asc;lift(g,size);put(g,L,x0,y,cream,wipe>.99&&clear===0?boxes:null,'feature');y+=lead})
  flat(g)
  lift(g,size,.6)
  stroke(g,R,0,drawn,w,light)
  flat(g)
  const end=pointAt(R,drawn)
  via(g,end[0],end[1],w*2.4,light,1,.4)
  if(subL){
    const show=out3(span(t,.3,.7))
    g.globalAlpha=show
    lift(g,subL.size,1.2)
    put(g,subL,x0,ty+drop+cap*.62+subL.cap,light,show>.99&&clear===0?boxes:null,'feature-sub')
  }
  g.restore()
}

function ending(g,c,W,H,boxes){
  const A=areaFor(W,H,'end'),t=c.time,D=c.duration
  const [w1='CIRCUIT',...rest]=String(c.title||'Circuit City').toUpperCase().split(/\s+/), w2=rest.join(' ')
  const cta=(c.sub!=null?String(c.sub).split(/\s*(?:\n|\|)\s*/):['Explore all seven boards','Play in your browser']).filter(Boolean)
  const column=A.landscape&&c.side!=='center'
  const measure=column?A.w*.4:A.landscape?Math.min(A.w*.36,H*.72):A.w*.86
  const size=fitSize(g,w1,800,DISPLAY,-.018,measure)
  const top=line(g,w1,800,DISPLAY,size,-.018), bottom=w2?line(g,w2,800,DISPLAY,size,-.018):null, cap=top.cap
  const cs=size*.19, first=cta[0]?line(g,cta[0],600,SANS,cs,-.005):null, second=cta[1]?line(g,cta[1],600,SANS,cs*.94,-.005):null
  const pillH=second?second.cap*2.9:0, lead=cap*.16
  const blockW=Math.max(top.w,first?first.w+cs*4.6:0)
  const blockH=cap*(bottom?2:1)+lead+(first?cap*.5+first.cap:0)+(second?first.cap*1.25+pillH:0)
  const x0=column?A.x:A.x+(A.w-top.w)/2
  const align=c.align||'center'
  const y0=align==='top'?A.y:align==='bottom'?A.y+A.h-blockH:A.y+(A.h-blockH)*.46
  const fade=c.exit?1-smooth(span(t,D-.5,D)):1
  shade(g,x0+top.w*.5,y0+blockH*.5,blockW*.7+W*.06,blockH*.78+H*.04,.5*smooth(span(t,0,.4))*fade)
  g.save()
  g.globalAlpha=fade
  // Silkscreen outlines first, then current flows through each word from the left.
  const word=(L,y,color,from,to)=>{
    const front=out3(span(t,from,to)), dim=smooth(span(t,0,.25))
    face(g,L.weight,L.size,L.family,L.track)
    g.save()
    g.globalAlpha*=dim*(1-front)
    g.lineWidth=Math.max(1,L.size*.008);g.strokeStyle=rgba(color,.55)
    g.strokeText(L.text,x0+L.m.l,y)
    g.fillStyle=rgba(color,.14);g.fillText(L.text,x0+L.m.l,y)
    g.restore()
    if(front<=0)return
    const edge=x0+front*(L.w+L.size*.1)
    g.save()
    g.beginPath();g.rect(x0-L.size*.1,y-L.cap*1.3,edge-x0+L.size*.1,L.cap*1.6);g.clip()
    lift(g,L.size)
    put(g,L,x0,y,color,front>.999?boxes:null,'end-title')
    g.restore()
    if(front<1){
      const glow=g.createLinearGradient(edge-L.size*.08,0,edge+L.size*.02,0)
      glow.addColorStop(0,rgba(color,0));glow.addColorStop(.8,'rgba(255,248,232,.85)');glow.addColorStop(1,rgba(color,0))
      g.save();g.globalAlpha*=1-front;g.fillStyle=glow;g.fillRect(edge-L.size*.08,y-L.cap*1.1,L.size*.1,L.cap*1.2);g.restore()
    }
  }
  let y=y0+cap
  word(top,y,cream,.08,.62)
  if(bottom){
    y+=lead+cap
    word(bottom,y,amber,.3,.86)
    // Three buses leave the second word and climb to the lockup's right edge.
    const sx=x0+bottom.w+cap*.14, ex=x0+top.w-cap*.02, wdt=Math.max(1.4,cap*.03)
    if(ex-sx>cap*.9)[0,1,2].forEach(n=>{
      const y1=y-cap*(.16+.22*n), rise=cap*(.3-.06*n), bend=sx+(ex-sx)*(.22+.12*n)
      const R=route([[sx,y1],[bend,y1],[bend+rise,y1-rise],[ex-(2-n)*cap*.2,y1-rise]])
      const f=out3(span(t,.72+.09*n,1.22+.09*n))
      stroke(g,R,0,f,wdt,amber)
      const p=pointAt(R,f)
      if(f>0)via(g,p[0],p[1],wdt*2.5,amber,1,f<1?.8:.25)
    })
  }
  if(first){
    const show=out3(span(t,1,1.4))
    y+=cap*.5+first.cap
    g.save()
    g.globalAlpha*=show
    lift(g,cs,.9)
    put(g,first,x0,y+(1-show)*cs*.3,cream,show>.99?boxes:null,'cta')
    flat(g)
    // Seven boards, seven lights, in each district's colour.
    // Leave space for the right-hand controls on phone players. Treat the
    // seven lights as a single unit so each one keeps the same diameter.
    const left=x0+first.w, intervals=ledOrder.length-1
    const room=A.x+A.w-left-W*.014
    const unit=A.portrait?clamp(room/(.9+.8*intervals+.54),0,first.cap):first.cap
    const r=unit*.27, gap=unit*.8, lx=left+unit*.9
    if(show>.99)boxes.push({role:'end-lights',x:lx,y:y-first.cap*.5-r,w:gap*intervals+2*r,h:2*r})
    ledOrder.forEach((id,j)=>{
      const on=smooth(span(t,1.18+.07*j,1.32+.07*j))
      via(g,lx+j*gap+r,y-first.cap*.5,r,boards[id].light,.25+.75*on,on)
    })
    g.restore()
  }
  if(second){
    const show=out3(span(t,1.25,1.65))
    const top2=y+first.cap*1.25, h=pillH, tx=second.cap*1.05, triangle=second.cap*.62
    const pw=tx*2+triangle+second.cap*.8+second.w
    g.save()
    g.globalAlpha*=show
    lift(g,cs,.6)
    g.beginPath();g.roundRect(x0,top2,pw,h,h/2)
    g.fillStyle='rgba('+night+',.34)';g.fill()
    g.lineWidth=Math.max(1.2,cs*.05);g.strokeStyle=amber;g.stroke()
    flat(g)
    const cy=top2+h/2
    g.beginPath();g.moveTo(x0+tx,cy-triangle*.55);g.lineTo(x0+tx+triangle*.92,cy);g.lineTo(x0+tx,cy+triangle*.55);g.closePath()
    g.fillStyle=amber;g.fill()
    put(g,second,x0+tx+triangle+second.cap*.8,cy+second.cap*.5,cream,show>.99?boxes:null,'cta')
    g.restore()
    if(show>.99)boxes.push({role:'cta-pill',x:x0,y:top2,w:pw,h})
  }
  g.restore()
}

export function paintType(g,cue={}){
  const c={time:0,duration:3,...cue}, W=g.canvas.width, H=g.canvas.height, boxes=[]
  const draw={hook,district,feature,end:ending}[c.kind]
  if(!draw||!(c.time>=0)||c.time>c.duration)return boxes
  g.save()
  g.setTransform(1,0,0,1,0,0)
  g.globalAlpha=1
  g.globalCompositeOperation='source-over'
  g.textAlign='left'
  g.textBaseline='alphabetic'
  shadeK=clamp(Number(c.shade??1),0,2)
  draw(g,c,W,H,boxes)
  g.restore()
  return boxes
}
