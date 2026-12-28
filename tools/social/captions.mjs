import guide from './guide.json' with {type:'json'}

// A break falls on a spoken phrase. Preserve all words in the accessibility
// tracks, including the lines that are already set as large display type.
const pauses={
  5:[15.48,'connected'],6:[21.53,'dig through'],
  8:[27.99,'build a'],9:[32.62,'to the twelfth'],13:[45.05,'rise together,'],
  16:[56.12,'Each one'],17:[61.76,'an entire'],18:[68.15,'Listen'],
  22:[85.48,'Switch'],23:[88.36,'Compute'],
  24:[92.11,'and send'],25:[95.52,'all eight'],26:[100.77,'That’s'],
  27:[105,'and open'],28:[109.07,'One for'],29:[114.09,'You’re'],
  30:[118.94,'and both'],31:[122.68,'Pull out'],32:[128.7,'and no'],
  33:[132.69,'I’ll keep'],34:[138.22,'to follow'],35:[144.19,'past the'],
  38:[155.51,'find a'],40:[162.57,'that you'],43:[172.54,'and put'],
  44:[177.23,'Explore'],
}
const phrases=[]
for(const [id,c] of guide.entries()){
  const split=pauses[id],idx=split?c.words.indexOf(split[1]):-1
  if(split&&idx<=0)throw Error('Check caption '+id)
  if(split){
    phrases.push({start:c.at,end:split[0],text:c.words.slice(0,idx).trim(),id})
    phrases.push({start:split[0],end:c.end,text:c.words.slice(idx),id})
  }else phrases.push({start:c.at,end:c.end,text:c.words,id})
}
export const captions=phrases
export const captionAt=t=>phrases.find(c=>c.start<=t&&t<c.end)
export function balanced(text,measure=s=>s.length,threshold=37){
  if(measure(text)<=threshold)return [text]
  const words=text.split(' ')
  let best=Infinity,rows=[text]
  for(let j=1;j<words.length;j++){
    const pair=[words.slice(0,j).join(' '),words.slice(j).join(' ')]
    const a=measure(pair[0]),b=measure(pair[1])
    const penalty=(/\b(the|a|an|to|of|in|at|your|and|all|AMD|SpaceX|silicon|next|memory)$/i.test(pair[0])?.15:0)
      +(/(one|two|the|or|is|it|for)\b$/i.test(pair[0])?.04:0)
    const diff=Math.max(a,b)+Math.abs(a-b)*.09+penalty*threshold
    if(diff<best){rows=pair;best=diff}
  }
  return rows
}
function stamp(t,vtt){
  const ms=Math.round(t*1000)
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
    .map(n=>String(n).padStart(2,'0')).join(':')+(vtt?'.':',')+String(ms%1000).padStart(3,'0')
}
export function subtitleTrack(vtt=false,lines=captions){
  return (vtt?'WEBVTT\n\n':'')+lines.map(({text,start,end},i)=>
    (vtt?'':(i+1)+'\n')+stamp(start,vtt)+' --> '+stamp(end,vtt)+'\n'+balanced(text).join('\n')+'\n').join('\n')
}
const hiRE=/Omarchy Tower|Omarchy|Circuit City|Glasshouse|Memory Gardens|Sky Gallery|H100|three|418|Board View|Compute Tower Two|GPU towers|AMD Halo|Vision Plaza|Autonomy Bay|Cybercab|Starlink Port|SpaceX AI|Theme Studio|Silicon Quay|Light Room|Sound Lab|Crash Clinic|Windows|Apply|City\./
export function subtitle(g,t){
  const cue=captionAt(t)
  if(!cue||cue.id===0||cue.id===44)return
  const W=g.canvas.width,H=g.canvas.height,tall=W<H
  g.save()
  const u=tall?W/1080:H/1080
  const size=u*(tall?51:47)
  const width=tall?W*.767:W*.794
  const font=px=>'600 '+px+'px "Space Grotesk",sans-serif'
  g.font=font(size)
  g.letterSpacing=(-.015*size)+'px'
  const measure=text=>g.measureText(text).width
  const rows=balanced(cue.text,measure,width)
  const fit=Math.min(1,width/Math.max(...rows.map(measure)))
  g.font=font(size*fit)
  const h=size*fit*1.14
  const x=tall?W*.458:W/2,y=H*(tall?.733:.873)
  g.textBaseline='alphabetic';g.textAlign='left'
  // One tight plate, with a small warm accent only on named places or an action.
  const w=Math.max(...rows.map(measure))+size*.91,d=h*rows.length+size*.49
  g.fillStyle='rgba(3,10,19,.84)'
  g.beginPath();g.roundRect(x-w/2,y-d/2,w,d,size*.28);g.fill()
  for(const [j,text] of rows.entries()){
    const a=x-measure(text)*.5,b=y+(j-(rows.length-1)*.5+.292)*h
    const found=text.match(hiRE)
    g.fillStyle='#fffaf0';g.fillText(text,a,b)
    if(found){
      const mark=a+measure(text.slice(0,found.index))
      g.fillStyle='#ffcc72';g.fillText(found[0],mark,b)
    }
  }
  g.restore()
  return {x:x-w/2,y:y-d/2,w,h:d}
}
