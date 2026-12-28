// Export full-resolution stills directly from the master, before video compression.
import {copyFile,mkdir,open} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const {FRAMES='work/film/city-v2',OUT='renders/stills'}=process.env
const moments={
  'circuit-city':42,
  'motherboard':93,
  'omarchy-tower':191,
  'starlink-port':253,
  'pickup':354,
  'passengers':435,
  'omarchy-central':1171,
  'omarchy-type':1398,
  'contrast-check':1500,
  'last-tram':1864,
  'omarchy-skyline':1941,
  'desktop':2146
}
await mkdir(OUT,{recursive:true})
for(const [name,index] of Object.entries(moments)){
  const source=join(FRAMES,String(index).padStart(6,'0')+'.png')
  const fd=await open(source)
  try{
    const {buffer}=await fd.read(Buffer.alloc(24),0,24,0)
    assert.equal(buffer.toString('ascii',1,4),'PNG')
    assert.equal(buffer.readUInt32BE(16),3840)
    assert.equal(buffer.readUInt32BE(20),2160)
  }finally{await fd.close()}
  await copyFile(source,join(OUT,name+'.png'))
  console.log(name,index)
}
