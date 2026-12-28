import { defineConfig } from 'vite'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const studioPath=fileURLToPath(new URL('./server/studio.mjs',import.meta.url))
async function studio(server) {
  if (existsSync(studioPath)) {
    const {studioMiddleware} = await import(/* @vite-ignore */ studioPath)
    server.middlewares.use(studioMiddleware)
  }
}
export default defineConfig({
  base:'./',
  plugins: [{name:'omarchy-studio',configureServer:studio,configurePreviewServer:studio}],
  // The cab hinge and axle data in art/claude/cab/cab.json is imported
  // by the runtime. Ignore Blender intermediates but keep that file live.
  server: {host:'127.0.0.1',port:5180,strictPort:true,watch:{ignored:[
    '**/work/**','**/art/**/*.{blend,blend1,blend2,png,jpg,glb,py}',
    '**/renders/**','**/production/**','**/discussion/**',
  ]}},
  preview:{host:'127.0.0.1',port:4180,strictPort:true},
  build:{
    target:'es2022',chunkSizeWarningLimit:1000,
    rolldownOptions:{output:{codeSplitting:{groups:[
      {name:'geometry',test:/three\/build\/three\.core/},
      {name:'renderer',test:/three\/build\/three\.(webgpu|tsl)/},
      {name:'loaders',test:/three\/examples\/jsm/},
    ]}}},
  },
})
