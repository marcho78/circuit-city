// Local player for the unpacked browser edition. No dependencies or network
// services are needed. Only the regular files enumerated in site/ are served.
import {createServer} from 'node:http'
import {createReadStream,readdirSync,statSync} from 'node:fs'
import {extname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const types={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp',
  '.woff':'font/woff','.woff2':'font/woff2','.glb':'model/gltf-binary',
  '.hdr':'application/octet-stream','.mp4':'video/mp4','.webm':'video/webm',
  '.jpg':'image/jpeg','.png':'image/png','.srt':'application/x-subrip',
  '.mp3':'audio/mpeg','.wav':'audio/wav','.json':'application/json',
  '.vtt':'text/vtt; charset=utf-8','.txt':'text/plain; charset=utf-8'
}

function fileIndex(dir,prefix='',files=new Map()){
  for(const item of readdirSync(dir,{withFileTypes:true})){
    if(item.name.startsWith('.'))continue
    const path=join(dir,item.name),url=prefix+'/'+item.name
    if(item.isDirectory())fileIndex(path,url,files)
    else if(item.isFile()&&types[extname(item.name)]){
      const mime=url.startsWith('/audio/')&&url.endsWith('.webm')?'audio/webm':types[extname(item.name)]
      files.set(url,{mime,path,size:statSync(path).size})
    }
  }
  return files
}

function slice(range,size){
  if(!range)return [0,size-1]
  const match=/^bytes=(\d*)-(\d*)$/i.exec(range)
  if(!match||(!match[1]&&!match[2]))return null
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]))
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1
  return start<=end?[start,end]:null
}

export function localPlayer(dir){
  const files=fileIndex(dir)
  if(!files.has('/index.html'))throw Error('Extract the full Circuit City archive before starting the player.')
  return createServer((req,res)=>{
    if(!['HEAD','GET'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
    const url=req.url.split('?')[0]
    if(url==='/api/studio/status'){
      return res.writeHead(200,{'Content-Type':'application/json'}).end('{"aiConfigured":false,"mode":"local-only"}')
    }
    const file=files.get(url==='/'?'/index.html':url)
    if(!file)return res.writeHead(404).end()
    const {mime,path,size}=file
    const range=req.headers.range
    const part=slice(range,size)
    if(!part)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end()
    const [start,end]=part
    if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
    res.writeHead(range?206:200,{'Accept-Ranges':'bytes','Content-Length':end-start+1,
      'Content-Type':mime,'X-Content-Type-Options':'nosniff'})
    if(req.method==='HEAD')return res.end()
    const src=createReadStream(path,{start,end})
    res.on('close',()=>src.destroy())
    src.on('error',()=>res.destroy()).pipe(res)
  })
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const server=localPlayer(fileURLToPath(new URL('./site/',import.meta.url)))
  server.on('error',error=>{
    if(error.code==='EADDRINUSE')server.listen(0,'127.0.0.1')
    else throw error
  })
  server.once('listening',()=>{
    console.log('Open http://127.0.0.1:'+server.address().port+'/ in your browser. Press Ctrl+C to stop.')
  })
  server.listen(4181,'127.0.0.1')
}
