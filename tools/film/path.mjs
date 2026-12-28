import {clamp,smooth,mix} from '../../src/world/layout.js'
import {sequence} from '../../src/play/encounters.js'
import {story} from './story.mjs'
import {opening} from '../../src/play/lens.js'

export const reels={high:5,platform:5,orbit:11,halo:8,vision:8,film:90,launch:1}
export function sample(reel,t,fps=24,aspect=16/9){
  if(reel==='film')return story(t)
  if(reel==='launch'){
    const view=opening({aspect},0)
    return {...view,time:10,focus:view.p[1],range:view.p[1],blur:0}
  }
  if(['orbit','halo','vision'].includes(reel)){
    const v=sequence(reel,t,false,16/9)
    const d=Math.hypot(...v.look.map((u,i)=>u-v.p[i]))
    return {...v,time:40+t,focus:d,range:d*1.48,blur:1.13}
  }
  if(reel==='high'){
    const u=smooth(0,5-1/fps,t)
    const p=[392-376*u,482-285*u,315-161*u],look=[155-155*u,9*u,-151+135*u]
    const d=Math.hypot(...look.map((v,i)=>v-p[i]))
    return {p,look,fov:49+u,time:75+t,focus:d*.956,range:d*.48,blur:1.48}
  }
  if(reel==='platform'){
    const u=smooth(0,5,t)
    return {p:[-1.75+u*1.75,6.54,6.85+u*.9],look:[3.96-3.96*u,7.54+10.93*u,-9-30*u],fov:65+u*4,time:117.5+t,focus:mix(7.96,37.4,smooth(1.26,2.86,t)),range:44+17*u,blur:.82}
  }
  throw Error('Unknown reel '+reel)
}
