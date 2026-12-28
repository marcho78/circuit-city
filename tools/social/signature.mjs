// Keep the creator credit as type, on the final compositing pass. Nothing
// is put on the models or recorded in the game itself.
export const creator='devsec_ai'
export const account='x.com/'+creator
export const credit='Built by '+account
export const closeTime=175.75

export function signature(g,t){
  const W=g.canvas.width,H=g.canvas.height,tall=W<H
  const size=tall?.0315*W:.0237*H
  const signatureY=H*(tall?.664:.085)
  // The cut itself hands off the signature. At no point does a second
  // instance of the handle sit next to the full credit.
  const closing=t>=closeTime
  g.save();g.globalAlpha=closing?0:1
  g.textAlign='left';g.textBaseline='alphabetic'
  g.font='600 '+size+'px "IBM Plex Mono",monospace'
  g.letterSpacing=(-size*.027)+'px'
  const w=g.measureText(creator).width+size*2.13,h=size*1.52
  const x=tall?W*.067:W*.955-w,y=signatureY-h/2
  g.fillStyle='rgba(2,10,19,.55)'
  g.beginPath();g.roundRect(x,y,w,h,size*.3);g.fill()
  g.shadowColor='rgba(1,7,12,.81)';g.shadowBlur=size*.19;g.shadowOffsetY=size*.06
  g.fillStyle='rgba(255,251,240,.94)'
  g.fillText(creator,x+size*1.65,signatureY+size*.298)
  // Copper via with a short 45 degree trace.
  g.lineWidth=.097*size;g.strokeStyle='#ffc568';g.lineJoin='round';g.lineCap='round'
  g.beginPath();g.moveTo(x+size*.39,signatureY+.22*size)
  g.lineTo(x+size*.61,signatureY+.22*size)
  g.lineTo(x+size*.97,signatureY-.14*size);g.stroke()
  g.beginPath();g.arc(x+size*1.14,signatureY-size*.19,size*.155,0,Math.PI*2);g.stroke()
  g.restore()
  const bounds={x,y,w,h}
  if(closing){
    g.save()
    const k=1-(1-Math.min(1,(t-closeTime)/.43))**3
    g.globalAlpha=.82+.18*k
    const h=tall?W*.046:H*.037
    const x=W*(tall?.1215:.06),y=H*(tall?.64:.867)
    g.textAlign='left';g.textBaseline='alphabetic'
    g.shadowColor='rgba(0,4,9,.93)';g.shadowBlur=h*.37;g.shadowOffsetY=h*.06
    g.font='600 '+h+'px "Space Grotesk",sans-serif'
    g.letterSpacing=(-.008*h)+'px'
    g.fillStyle='#fffaed'
    const intro='Built by '
    const label=g.measureText(intro).width
    const shade=g.createRadialGradient(.5,.5,.08,.5,.5,.5)
    shade.addColorStop(0,'rgba(1,6,13,.75)');shade.addColorStop(1,'rgba(1,6,13,0)')
    g.save()
    g.translate(x-h*3,y-1.75*h);g.scale(label+g.measureText(account).width+6*h,2.93*h)
    g.shadowColor='transparent';g.fillStyle=shade;g.fillRect(0,0,1,1)
    g.restore()
    g.fillText(intro,x,y)
    g.fillStyle='#ffc664'
    g.fillText(account,x+label,y)
    bounds.credit={x,y:y-h*.8,w:label+g.measureText(account).width,h}
    g.restore()
  }
  return bounds
}
