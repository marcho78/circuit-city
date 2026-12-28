import {launch,adapter} from './browser.mjs'
import {createServer} from 'node:http'
const server=createServer((_,res)=>res.end('gpu-test')).listen(0,'127.0.0.1')
await new Promise(r=>server.on('listening',r))
for(const mode of process.argv.slice(2)){
 const b=await launch(mode)
 try { const p=await b.newPage();await p.goto('http://127.0.0.1:'+server.address().port);console.log(mode,await adapter(p)) }
 catch(e){console.error(e)}finally{await b.close()}
}
server.close()
