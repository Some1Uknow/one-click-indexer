import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'

import { buildProjectZip } from '../src/lib/export.js'
import { createProjectStore, FileStore } from '../src/lib/storage.js'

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

test('createProjectStore requires Vercel Blob token on Vercel', () => {
  const previousVercel = process.env.VERCEL
  const previousBlobToken = process.env.BLOB_READ_WRITE_TOKEN

  process.env.VERCEL = '1'
  delete process.env.BLOB_READ_WRITE_TOKEN

  try {
    assert.throws(
      () => createProjectStore({ blobToken: '   ' }),
      (error) => error.code === 'missing_blob_token',
    )
  } finally {
    if (previousVercel === undefined) {
      delete process.env.VERCEL
    } else {
      process.env.VERCEL = previousVercel
    }

    if (previousBlobToken === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = previousBlobToken
    }
  }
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
