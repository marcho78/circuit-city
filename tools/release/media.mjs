// Keep large film files out of Git. A published release is the same source
// for local development, fresh checkouts, and the production build.
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import manifest from './media.json' with { type: 'json' }

const base = 'https://github.com/marcho78/circuit-city/releases/download/' + manifest.release + '/'

async function verify(file, entry) {
  const { size } = await stat(file)
  if (size !== entry.bytes) throw Error('Unexpected size for ' + entry.path)
  const digest = createHash('sha256')
  for await (const bytes of createReadStream(file)) digest.update(bytes)
  if (digest.digest('hex') !== entry.sha256) throw Error('Checksum mismatch for ' + entry.path)
}

async function ensure(entry) {
  const file = fileURLToPath(new URL('../../public/' + entry.path, import.meta.url))
  try {
    await verify(file, entry)
    return
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw Error(error.message + '. Move public/' + entry.path + ' aside and run npm run media to restore the published version.')
    }
  }

  const url = base + basename(file)
  const partial = file + '.' + process.pid + '.partial'
  await mkdir(dirname(file), { recursive: true })
  for (let attempt = 1; attempt <= 3; ++attempt) {
    try {
      console.log('Downloading ' + entry.path + ' (' + Math.ceil(entry.bytes / 1e6) + ' MB)')
      const response = await fetch(url, { signal: AbortSignal.timeout(600_000) })
      if (!response.ok || !response.body) throw Error('HTTP ' + response.status)
      await pipeline(response.body, createWriteStream(partial, { flags: 'wx' }))
      await verify(partial, entry)
      await rename(partial, file)
      return
    } catch (error) {
      if (attempt === 3) throw Error('Unable to download ' + url + ' (' + error.message + '). To work without video, set CC_SKIP_MEDIA=1.')
      await wait(attempt * 1500)
    } finally {
      await rm(partial, { force: true })
    }
  }
}

if (process.env.CC_SKIP_MEDIA === '1') {
  console.log('Skipping video downloads. Films need their local media files to play.')
} else {
  for (const entry of manifest.files) await ensure(entry)
  console.log('Circuit City films verified against ' + manifest.release)
}
