
const {formats,tour,trailer,track}={"tour":[{"at":0,"still":13.98,"title":"Omarchy City","description":"From the Dell XPS 15 to street level","picture":"files/01.jpg","slug":"omarchy-city"},{"at":19,"still":20.6,"title":"Crash Clinic","description":"Find the fault and test a fix","picture":"files/02.jpg","slug":"crash-clinic"},{"at":26.25,"still":27.16,"title":"Plugin Workshop","description":"Build a live departure board","picture":"files/03.jpg","slug":"plugin-workshop"},{"at":30.875,"still":33.3,"title":"Sky Gallery","description":"Ride the lift to the twelfth floor","picture":"files/04.jpg","slug":"sky-gallery"},{"at":34.375,"still":39.25,"title":"Amber Line","description":"Travel between four stations","picture":"files/05.jpg","slug":"amber-line"},{"at":40,"still":49.14,"title":"Memory Gardens","description":"An HP Z8 running Windows","picture":"files/06.jpg","slug":"memory-gardens"},{"at":49.625,"still":56.65,"title":"Glasshouse","description":"Light up 24 memory modules","picture":"files/07.jpg","slug":"glasshouse"},{"at":60,"still":64.4,"title":"Silicon Quay","description":"A waterfront built on Apple silicon","picture":"files/08.jpg","slug":"silicon-quay"},{"at":67.25,"still":70.31,"title":"Sound Lab","description":"Hear the speaker array","picture":"files/09.jpg","slug":"sound-lab"},{"at":72.75,"still":78.68,"title":"Light Room","description":"See the aperture open","picture":"files/10.jpg","slug":"light-room"},{"at":80,"still":86.75,"title":"Board View","description":"Inspect 418 components","picture":"files/11.jpg","slug":"board-view"},{"at":89.875,"still":95.96,"title":"Compute Exchange","description":"Eight towers on an NVIDIA DGX H100","picture":"files/12.jpg","slug":"compute-exchange"},{"at":98.375,"still":109.12,"title":"Halo Pavilion","description":"Unfold the AMD Ryzen AI Halo crown","picture":"files/13.jpg","slug":"halo-pavilion"},{"at":112,"still":118.42,"title":"Autonomy Bay","description":"Trace both FSD processors at Vision Plaza","picture":"files/14.jpg","slug":"autonomy-bay"},{"at":121.625,"still":126.77,"title":"Cybercab","description":"Call a two-seat ride by phone","picture":"files/15.jpg","slug":"cybercab"},{"at":136.5,"still":147.04,"title":"Starlink Port","description":"Follow the beam from Orbital Exchange into space","picture":"files/16.jpg","slug":"starlink-port"},{"at":154,"still":169.28,"title":"Theme Studio","description":"Turn the skyline into an Omarchy theme","picture":"files/17.jpg","slug":"theme-studio"}],"trailer":[{"at":0,"still":6.95,"title":"Omarchy City","description":"See the processor rise into a tower","picture":"files/t01.jpg","slug":"omarchy-city"},{"at":9.5,"still":10.3,"title":"Copper streets","description":"Walk with the courier and catch the tram","picture":"files/t02.jpg","slug":"copper-streets"},{"at":12.5,"still":14.86,"title":"Memory Gardens","description":"Open the flower inside the Glasshouse","picture":"files/t03.jpg","slug":"memory-gardens"},{"at":15,"still":17.4,"title":"Silicon Quay","description":"Watch the iris in the roof","picture":"files/t04.jpg","slug":"silicon-quay"},{"at":17.5,"still":19.9,"title":"Compute Exchange","description":"Follow a workload across eight towers","picture":"files/t05.jpg","slug":"compute-exchange"},{"at":20,"still":22.4,"title":"Halo Pavilion","description":"Watch sixteen copper fins unfold","picture":"files/t06.jpg","slug":"halo-pavilion"},{"at":22.5,"still":24.4,"title":"Autonomy Bay","description":"The twin processors at Vision Plaza","picture":"files/t07.jpg","slug":"autonomy-bay"},{"at":24.5,"still":25.7,"title":"Cybercab","description":"Two seats and a view of the route","picture":"files/t08.jpg","slug":"cybercab"},{"at":30,"still":33.3,"title":"Starlink Port","description":"Follow a signal into orbit","picture":"files/t09.jpg","slug":"starlink-port"},{"at":36.75,"still":40.63,"title":"Cobalt Night","description":"See a new theme spread through the city","picture":"files/t10.jpg","slug":"cobalt-night"}],"formats":{"wide":{"social":"circuit-city-tour-social.mp4","master":null,"trailer":"circuit-city-trailer-social.mp4","poster":"circuit-city-tour-opening.jpg","cover":"circuit-city-tour-cover.jpg","bytes":156634523,"trailerBytes":41166140}},"track":""}
const onSite=Boolean(document.body.dataset.film)
const folder=onSite?'films/':''
const english=URL.createObjectURL(new Blob([track],{type:'text/vtt;charset=utf-8'}))
const element=id=>document.getElementById(id)
const video=element('tour'),list=element('list'),start=element('start')
const masterLink=element('full')
const setPressed=(key,active)=>element(key).setAttribute('aria-pressed',active?'true':'false')
const pad=t=>String(t).padStart(2,'0')
const stamp=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))
const mobile=matchMedia('(max-width: 990px)')
const query=new URLSearchParams(location.search)
const initial=query.get('view')
const both=Boolean(formats.portrait)
element('framing').hidden=!both
document.body.classList.toggle('single',!both)
let aspect=both&&(initial==='vertical'||(initial!=='wide'&&matchMedia('(orientation:portrait)').matches))?'portrait':'wide'
let short=(document.body.dataset.film||query.get('film'))==='trailer',chapters=short?trailer:tour
let high=Boolean(!short&&formats[aspect].master&&query.get('quality')==='4k')
let active=-1,buttons=[],rememberHigh=high
const positions={tour:0,trailer:0}
const film=()=>short?'trailer':'tour'
function updateAddress(slug){
 if(!location.protocol.startsWith('http'))return
 const url=new URL(location.href)
 if(both)url.searchParams.set('view',aspect==='wide'?'wide':'vertical')
 else url.searchParams.delete('view')
 if(onSite){
   url.pathname=url.pathname.replace(/(?:tour|trailer)(\.html)?$/,film()+'$1')
   url.searchParams.delete('film')
 }else if(short)url.searchParams.set('film','trailer')
 else url.searchParams.delete('film')
 if(high)url.searchParams.set('quality','4k')
 else url.searchParams.delete('quality')
 if(slug!==undefined)url.hash=slug
 history.replaceState(null,'',url)
}
function buildList(){
 active=-1
 list.replaceChildren()
 list.scrollTo(0,0)
 buttons=chapters.map((c,i)=>{
 const btn=document.createElement('button')
 btn.className='chapter'
 const img=document.createElement('img')
 img.src=folder+c.picture;img.alt=''
 const span=document.createElement('span')
 const label=document.createElement('b')
 label.textContent=c.title
 const timestamp=document.createElement('time')
 timestamp.textContent=stamp(c.at)
 timestamp.dateTime='PT'+c.at+'S'
 span.append(label,timestamp)
 btn.append(img,span)
 btn.onclick=()=>{video.currentTime=c.at+.002;show(i);updateAddress(c.slug);play()}
 list.append(btn)
 return btn
 })
}
function show(i){
 if(i===active)return
 active=i
 buttons.forEach((item,j)=>item.setAttribute('aria-current',i===j?'true':'false'))
 const c=chapters[i],btn=buttons[i]
 const box=btn.getBoundingClientRect(),parent=list.getBoundingClientRect()
 if(mobile.matches){
   if(box.left<parent.left||box.right>parent.right)list.scrollTo({left:list.scrollLeft+box.left-parent.left-3})
 }else if(box.top<parent.top||box.bottom>parent.bottom){
   list.scrollTo({top:list.scrollTop+box.top-parent.top-list.clientHeight*.4})
 }
 element('counter').textContent=stamp(c.at)
 element('index').textContent=pad(i+1)+' / '+pad(chapters.length)
 element('where').textContent=c.title
 element('extra').textContent=c.description
}
function play(){video.controls=true;start.hidden=true;video.play().catch(()=>{video.controls=true})}
function setVideo(t=video.ended?0:video.currentTime,resume=!video.paused){
 const entry=formats[aspect]
 document.body.dataset.aspect=aspect
 for(const id of ['wide','portrait'])setPressed(id,id===aspect)
 setPressed('mode',high)
 setPressed('short',short)
 setPressed('long',!short)
 element('mode').hidden=short||!entry.master
 element('mode').title=high?'Switch to 1080p with captions':'Watch in 4K with optional subtitles'
 element('action').textContent=short?'Play trailer · 45s':'Play tour · 3 min'
 if(onSite)document.title='Circuit City · '+(short?'45-second trailer':'Three-minute tour')
 element('error').hidden=true
 video.setAttribute('aria-label',short?'Circuit City trailer':'Circuit City guided tour')
 video.pause()
 video.poster=folder+entry.poster
 document.querySelector('.glow').style.backgroundImage='url("'+folder+entry.poster+'")'
 video.querySelectorAll('track').forEach(node=>node.remove())
 if(high){
   const subs=document.createElement('track')
   subs.src=english;subs.kind='subtitles';subs.srclang='en';subs.label='English'
   video.append(subs)
 }
 const social=folder+(short?entry.trailer:entry.social)
 video.src=high?entry.master:social
 video.controls=Boolean(t||resume)
 start.hidden=video.controls
 if(t)video.currentTime=t
 if(resume)play()
 const save=element('save'),full=masterLink
 save.href=social
 save.textContent='Save '+(both?(aspect==='wide'?'widescreen':'vertical'):film())+' · 1080p'
 save.title='MP4 with captions · '+Math.round((short?entry.trailerBytes:entry.bytes)/1e6)+' MB'
 full.hidden=short||!entry.master
 if(!full.hidden){
  full.href=entry.master
  full.textContent='4K master'
  full.title='MP4 with optional subtitles · '+Math.round(entry.masterBytes/1e6)+' MB'
 }
 element('subtitles').href=folder+'circuit-city-'+film()+'.en.srt'
 element('chapters').href=folder+(short?'trailer-chapters.txt':'chapters.txt')
 element('cover').href=folder+entry.cover
 if(onSite)document.querySelector('a[href="social-post.txt"]')?.setAttribute('href','films/social-post.txt')
 show(Math.max(0,chapters.findLastIndex(c=>t>=c.at)))
}
function switchFilm(next){
 if(short===next)return
 positions[film()]=video.ended?0:video.currentTime
 short=next
 high=short?false:rememberHigh
 chapters=short?trailer:tour
 buildList()
 setVideo(positions[film()])
 updateAddress('')
}
element('short').onclick=()=>switchFilm(true)
element('long').onclick=()=>switchFilm(false)
element('wide').onclick=()=>{if(aspect!=='wide'){aspect='wide';setVideo();updateAddress()}}
element('portrait').onclick=()=>{if(both&&aspect!=='portrait'){aspect='portrait';setVideo();updateAddress()}}
element('mode').onclick=()=>{rememberHigh=high=!high;setVideo();updateAddress()}
video.ontimeupdate=()=>show(Math.max(0,chapters.findLastIndex(c=>video.currentTime>=c.at)))
video.onplay=()=>{start.hidden=true;video.controls=true}
video.onended=()=>{start.hidden=false;video.controls=false}
video.onerror=()=>{
 const message=element('error')
 const fallback=high
 if(high){
   high=rememberHigh=false
   setVideo(video.currentTime,false)
   updateAddress()
 }
 message.textContent=fallback?'4K playback is unavailable here. Switched to the 1080p film.':
   'This browser could not play the video. Download the MP4 below to watch it in a media player.'
 message.hidden=false
}
start.onclick=play
video.onclick=()=>{if(!video.controls)play()}
const linkedChapter=()=>chapters.find(c=>c.slug===location.hash.slice(1))
window.addEventListener('hashchange',()=>{
 const c=linkedChapter()
 if(c){video.currentTime=c.at+.002;show(chapters.indexOf(c))}
})
buildList()
setVideo(linkedChapter()?.at||0,false)
