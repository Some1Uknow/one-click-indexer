import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'

import { buildProjectZip } from '../src/lib/export.js'
import { FileStore } from '../src/lib/storage.js'

test('FileStore can round-trip bundle content', async () => {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sqd-ai-store-'))
  const store = new FileStore(rootDir)
  await store.ensure()

  await store.writeBundle('project-1', {
    'README.md': '# test\n',
    'src/index.ts': 'console.log("ok")\n',
  })

  const files = await store.listBundleFiles('project-1')
  const bundle = await store.readBundle('project-1')

  assert.deepEqual(files, ['README.md', 'src/index.ts'])
  assert.equal(bundle['README.md'], '# test\n')
  assert.match(bundle['src/index.ts'], /console\.log/)
})

test('buildProjectZip creates a downloadable starter archive', async () => {
  const archive = await buildProjectZip({
    projectName: 'solana-jup6lkbz',
    files: {
      'README.md': '# starter\n',
      'src/index.ts': 'console.log("ok")\n',
    },
  })

  const zip = await JSZip.loadAsync(archive)
  const fileNames = Object.keys(zip.files).sort()
  const readme = await zip.file('solana-jup6lkbz/README.md').async('string')
  const index = await zip.file('solana-jup6lkbz/src/index.ts').async('string')

  assert.deepEqual(fileNames, [
    'solana-jup6lkbz/',
    'solana-jup6lkbz/README.md',
    'solana-jup6lkbz/src/',
    'solana-jup6lkbz/src/index.ts',
  ])
  assert.equal(readme, '# starter\n')
  assert.match(index, /console\.log/)
})
