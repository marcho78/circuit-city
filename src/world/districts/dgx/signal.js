import * as T from 'three/webgpu'
import {float,uniform,uv,smoothstep} from 'three/tsl'
import {TAU} from '../../../render/parts.js'
import {Loft,uvLength} from './draft.js'

// Light strips share one draw. U is the arrival of a compute signal in seconds,
// V is distance along its conductor. Both survive arbitrary cuts in film time.
export function conductors(d){
  const strips=new Loft()
  function strip(rows,tint,start,end,cycles,invert=false){
    const n=rows[0].length,k=strips.pos.length/3
    const phase=uvLength(rows.map(row=>row[0]),1)
    strips.sheet(rows,tint,undefined,undefined,invert)
    for(let i=0;i<rows.length;i++){
      for(let j=0;j<n;j++){
        const o=(k+i*n+j)*2
        strips.uv[o]=start+phase[i]*(end-start)
        strips.uv[o+1]=phase[i]*cycles-start*.24
      }
    }
  }
  const clock=uniform(0),elapsed=uniform(-1)
  function finish(){
    const u=uv().x
    const rad=uv().y.sub(clock).mul(TAU)
    const flow=smoothstep(.87,.997,rad.cos())
    const rise=elapsed.sub(u),fall=elapsed.sub(float(7.54).sub(u.mul(.47)))
    const engage=smoothstep(-.18,.08,rise),release=smoothstep(.08,.46,fall)
    const front=engage.mul(float(1).sub(smoothstep(.09,.59,rise)))
    const back=smoothstep(-.16,.04,fall).mul(float(1).sub(release))
    const running=engage.mul(float(1).sub(release))
    const gain=flow.mul(4.6).add(1.41).add(running.mul(2.92)).add(front.mul(18)).add(back.mul(6))
    const material=new T.MeshBasicNodeMaterial({name:'DGX · synchronized signals'})
    material.colorNode=gain.toVec3()
    strips.publish(d.fabric,material,material.name,false)
  }
  function connect(area,spin,press){
    let started=-Infinity
    area.dispatchCompute=time=>{
      if(!Number.isFinite(time)||(time>=started&&time<started+8))return false
      started=time
      return true
    }
    return time=>{
      const t=time-started,active=t>=0&&t<8
      const u=active?t/8:0
      const turn=u*u*(3-2*u)
      elapsed.value=active?t:-1
      clock.value=(time*.33+turn*5)%1
      spin(time,turn*TAU*2,Math.sin(Math.PI*u)**2)
      press(active?t:-1)
    }
  }
  return {strip,finish,connect}
}
