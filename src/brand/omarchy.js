import wordmark from './omarchy.svg?raw'

// The installed Omarchy font's "omarchy" ligature is the square emblem.
// Its seven-letter wordmark has a separate master, drawn on an 81×19 grid.
const paths=Array.from(wordmark.matchAll(/\sd="([^"]+)"/g),m=>new Path2D(m[1]))
export function omarchyWord(c,x,centerY,width,ink){
  c.save()
  c.translate(x,centerY)
  c.scale(width/1215,width/1215)
  c.translate(0,-142.5)
  c.fillStyle=ink
  for(const path of paths)c.fill(path,'evenodd')
  c.restore()
}
export function omarchyEmblem(c,x,centerY,height,ink){
  c.save()
  c.fillStyle=ink;c.font='400 '+height+'px "Omarchy Emblem"'
  c.textAlign='left';c.textBaseline='alphabetic'
  const glyph='\ue900',m=c.measureText(glyph)
  const scale=height/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent||height)
  c.translate(x,centerY);c.scale(scale,scale)
  c.fillText(glyph,m.actualBoundingBoxLeft,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
  c.restore()
}
