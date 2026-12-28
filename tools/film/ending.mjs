// Pull the actual render into the viewport of the captured Wayland session.
// The window frame, terminal output and wallpaper are native captures at 4K.
import {smooth} from '../../src/world/layout.js'

export const revealAt=84.28
export const windowGone=87.24

export async function ending(meta,dir='/work/desktop/'){
  const [plate,prompt,answer,palette]=await Promise.all(['browser','end-prompt','end-answer','end'].map(async id=>{
    const image=new Image()
    image.src=dir+id+'.png'
    await image.decode()
    if(image.naturalWidth!==meta.size[0]||image.naturalHeight!==meta.size[1])throw Error('Wrong desktop size for '+id)
    return image
  }))
  const [w,h]=meta.size,{browser:{rect:r},slot:p}=meta
  if(p.width*h!==p.height*w)throw Error('Browser viewport must match the film')
  const windowLayer=document.createElement('canvas')
  windowLayer.width=r.width;windowLayer.height=r.height
  const layer=windowLayer.getContext('2d',{alpha:false})
  layer.imageSmoothingQuality='high'
  layer.drawImage(plate,r.x,r.y,r.width,r.height,0,0,r.width,r.height)
  return (g,footage,t)=>{
    if(t<revealAt)return false
    const u=smooth(revealAt,85.94,t),q=smooth(86.63,windowGone,t)
    const base=t<86.835?prompt:t<87.625?answer:palette
    const scale=g.canvas.width/w
    const zoom=1+(1-u)*(w/p.width-1)
    g.save()
    g.scale(scale,scale)
    g.imageSmoothingQuality='high'
    g.translate(p.x*u,p.y*u)
    g.scale(zoom,zoom)
    g.translate(-p.x,-p.y)
    g.drawImage(base,0,0)
    if(q<1){
      // Minimize as one opaque window. The terminal and original sky stay
      // readable around it without exposing two cities in the same pixels.
      g.translate(r.x+q*r.width*.89,r.y+q*(h-r.y))
      g.scale(1-q,1-q)
      if(q>0){
        layer.drawImage(footage,p.x-r.x,p.y-r.y,p.width,p.height)
        g.drawImage(windowLayer,0,0)
      }else{
        g.drawImage(plate,r.x,r.y,r.width,r.height,0,0,r.width,r.height)
        g.drawImage(footage,p.x-r.x,p.y-r.y,p.width,p.height)
      }
    }
    g.restore()
    return true
  }
}
