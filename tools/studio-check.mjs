import {launch} from './browser.mjs'
import {unzipSync} from 'fflate'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const browser=await launch()
try{
  const dir=process.env.OUT||'work/qa/studio'
  await mkdir(dir,{recursive:true})
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1440,height:900}})
  page.on('pageerror',e=>console.error('ERROR',e.message))
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,600))})
  const tap=async s=>page.locator(s+':visible').first().click({timeout:4800})
  const warp=async cmd=>page.evaluate(c=>window.circuit.game.command(c),cmd)
  const save=async n=>page.screenshot({path:dir+'/'+n+'.png'})
  await page.goto('http://127.0.0.1:5180/')
  await page.waitForFunction(()=>!!window.circuit)
  await page.evaluate(()=>window.circuit.world.ready)
  await warp('skip')
  await page.waitForTimeout(700)
  await save('walk')
  await tap('button[data-cmd=theme]')
  for(const preset of ['Night','Daylight']){
    await page.getByRole('button',{name:preset,exact:true}).click()
    await tap('[data-ccs-capture]')
    await page.waitForSelector('[data-ccs-approve]')
    await page.waitForFunction(()=>window.circuit.world.preview?.stage==='review')
    await save(preset+'-review')
    const p=await page.evaluate(()=>window.circuit.world.preview)
    console.log(p.palette.name,p.palette.source,p.audit?.checks.map(c=>[c.slot,c.rawRatio.toFixed(2),c.fixedRatio.toFixed(2)]))
    assert.ok(p.palette.foreground)
    await tap('[data-ccs-approve]')
    await page.waitForSelector('[data-ccs-download-zip]')
    const next=page.waitForEvent('download',{timeout:7000})
    await tap('[data-ccs-download-zip]')
    const download=await next
    const zipPath=dir+'/'+download.suggestedFilename()
    await download.saveAs(zipPath)
    const zip=unzipSync(await readFile(zipPath))
    const paths=Object.keys(zip)
    let themePath=''
    for(const file of paths){
      assert.ok(!file.includes('..')&&!file.startsWith('/'))
      const path=dir+'/'+file
      await mkdir(dirname(path),{recursive:true})
      await writeFile(path,zip[file])
      if(file.endsWith('colors.toml'))themePath=dirname(path)
    }
    assert.ok(themePath)
    console.log(paths.filter(s=>s.endsWith('.jpg')))
    try{
      const o=execFileSync('omarchy',['agent','look','theme',themePath,'--out',dir+'/'+preset+'-desktop.png'],{encoding:'utf8'})
      console.log(o)
    }catch(e){
      if(e.code==='ENOENT')console.log('Omarchy CLI unavailable. Skipping the optional desktop preview.')
      else throw e
    }
    await save(preset+'-approved')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(1500)
    await save(preset+'-walk')
    await warp('theme')
  }
  await tap('[data-ccs-undo]')
  const previous=await page.evaluate(()=>window.circuit.world.applied)
  assert.equal(previous.mode,'dark')
  await page.reload()
  await page.waitForFunction(()=>window.circuit?.world.applied?.mode==='dark')
  console.log('undo and reload passed')
}finally{await browser.close()}
