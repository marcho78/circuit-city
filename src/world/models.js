import {articulate} from './articulation.js'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {group,Batch} from '../render/parts.js'
import {PLATFORM} from './layout.js'

// Procedural stand-ins keep the entire route usable while assets stream.
function proxy(world,label) {
  const obj=new T.Group(),b=new Batch(obj,world.m,label+' • distant')
  if(label==='tram'){
    b.round('structure','#fc9d2a',0,1.91,0,19.7,3.1,3.16)
    b.round('glass','#193441',0,2.26,0,19.84,1.62,3.23)
    b.round('chip','#272e37',0,.34,0,15.6,.68,2.68)
    b.round('chrome','#859696',0,3.53,0,17.7,.31,2.69)
    for(let s of [-1,1]) {
      for(let i=-5;i<=5;i++) {
        b.round('light','#efb976',i*1.6,2.26,s*1.61,1.32,1.25,.06)
        b.box('chip','#261f20',i*1.6,2.19,s*1.65,.27,.87,.047)
      }
      b.box('bright','#ffdf9a',9.87,1.2,s*.99,.16,.26,.62)
      b.box('secondary','#fff',0,1.18,s*1.587,19,.09,.05)
    }
  } else if(label==='tower'){
    b.round('chip','#172935',0,31,0,29.4,62,23.86)
    b.round('chrome','#8b9384',0,62,0,26.71,3.15,20.7)
    for(let s of [-1,1]) {
      b.box('accent','#fff',s*13.05,32,11.968,.59,57,.19)
      b.box('secondary','#fff',0,59,s*12,27,.51,.17)
    }
    for(let k=0;k<8;k++)for(let j=-3;j<=3;j++)b.box((j+k)%2?'light':'glass','#ffa561',j*3.49,30+k*3.5,11.95,3.04,2.61,.13)
  } else {
    b.round('chip','#27383d',0,7.65,4.5,33,.46,8.57)
    for(const s of [-1,1])for(const x of [7,15])b.box('chrome','#b1b6b7',x*s,3.84,7,.53,7.68,.7)
    b.box('secondary','#fff',0,7.52,.15,33,.22,.22)
  }
  b.flush();return obj
}
export function addModels(world,assets={}){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),base=world.areas[0].root
  world.proxies={}
  const tasks=[]
  for(const [key,parents,xyz] of [['tower',[base],[0,0,-39]],['tram',world.trains.map(t=>t.root),[0,0,0]],['station',[base],[0,PLATFORM,2.35]]]){
    const lightweight=proxy(world,key)
    const roots=parents.map(p=>group(p,'Model '+key,...xyz))
    world.proxies[key]=roots.map(root=>{const o=lightweight.clone();root.add(o);return o})
    if(!assets[key])continue
    tasks.push(loader.loadAsync(assets[key]).then(gltf=>{
      const source=gltf.scene
      source.getObjectByName('Tram_Passengers')?.removeFromParent()
      source.traverse(o=>{
        if(!o.isMesh)return
        o.castShadow=!o.material.transparent;o.receiveShadow=true
        const name=o.material.name
        if(name==='CC_Figure'){o.visible=false;return}
        if(name==='CC_WINDOW_Office'&&world.officeGlass){
          // Blender encodes one structural bay per U and one floor per V.
          // glTF places the texture origin at the top. Our atlas is 20 by 12.
          const uv=o.geometry.attributes.uv
          for(let n=0;n<uv.count;n++)uv.setXY(n,uv.getX(n)/20,(1-uv.getY(n))/12)
          o.material=world.officeGlass
        }
        else if(name.startsWith('CC_ACCENT'))o.material=world.m.accent
        else if(name.startsWith('CC_AMBER'))o.material=world.m.secondary
        else if(o.material.emissive){
          // Match the light levels of tiny strip lamps under our bloom filter.
          const ceiling={CC_Light_Head:4.9,CC_Light_Tail:3.6,CC_Light_Down:5.12,CC_Light_Interior:4,CC_LED_Amber:3.46,CC_Interior_Ceiling:1.33,CC_Letters_Ice:1.13,CC_Downlight:3.8}
          if(ceiling[name])o.material.emissiveIntensity=Math.min(ceiling[name],o.material.emissiveIntensity)
        }
      })
      const heroes=roots.map((root,i)=>{
        const obj=source.clone();root.add(obj)
        if(key==='tram')articulate(obj,world.trains[i])
        return obj
      })
      world.heroModels??={}
      world.heroModels[key]=heroes
    }).catch(e=>{console.warn(key+' fallback model',e.message)}))
  }
  world.modelLOD=()=>{
    if(!world.heroModels)return
    for(const key in world.heroModels) {
      world.heroModels[key].forEach((o,i)=>{
        const pos=key==='tram'?world.trains[i].root.position:base.position
        o.visible=world.hires||world.inspecting?.b.id==='om'||key==='tower'||world.camera.position.distanceTo(pos)<(key==='tram'?190:290)
        world.proxies[key][i].visible=!o.visible
        if(key==='tram'&&o.visible)world.trains[i].align?.()
      })
    }
  }
  world.ready=Promise.all(tasks)
}
