import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

export const hardware = {
  'default': [],
  gl: ['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl'],
  vulkan: ['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface'],
  gpu: ['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--enable-unsafe-webgpu','--enable-features=Vulkan','--disable-vulkan-surface'],
  dawn: ['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--enable-unsafe-webgpu'],
  sw: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
}
export async function launch(mode=process.env.GPU || 'default') {
  const exe = process.env.BROWSER_PATH || (existsSync('/usr/bin/google-chrome-stable') ? '/usr/bin/google-chrome-stable' : undefined)
  const env = {...process.env}
  if(process.env.DISCRETE==='1')Object.assign(env,{__NV_PRIME_RENDER_OFFLOAD:'1',__GLX_VENDOR_LIBRARY_NAME:'nvidia',__VK_LAYER_NV_optimus:'NVIDIA_only',VK_DRIVER_FILES:'/usr/share/vulkan/icd.d/nvidia_icd.json'})
  return chromium.launch({executablePath:exe, headless:true,env, args:[...hardware[mode],'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-dev-shm-usage']})
}
export async function adapter(page) {
  return page.evaluate(async()=>{
    const g=document.createElement("canvas").getContext('webgl2')
    const ext=g?.getExtension('WEBGL_debug_renderer_info')
    const name=ext?g.getParameter(ext.UNMASKED_RENDERER_WEBGL):null
    const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
    return {name,webgpu:!!a, gpu:a ? a.info.description:'',vendor:a?.info.vendor,architecture:a?.info.architecture}
  })
}
