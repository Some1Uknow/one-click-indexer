import fs from 'node:fs/promises'
import path from 'node:path'
import { BlobNotFoundError, get, put } from '@vercel/blob'

export function createProjectStore(options = {}) {
  const token = normalizeToken(options.blobToken ?? process.env.BLOB_READ_WRITE_TOKEN)

  if (token) {
    return new BlobStore({ token })
  }

  if (process.env.VERCEL) {
    const error = new Error(
      'BLOB_READ_WRITE_TOKEN is required for durable project storage on Vercel. Link Vercel Blob to this project or set BLOB_READ_WRITE_TOKEN for the current deployment environment.',
    )
    error.code = 'missing_blob_token'
    error.status = 500
    throw error
  }

  const rootDir = options.rootDir ?? path.join(process.cwd(), '.data')
  return new FileStore(rootDir)
}

function normalizeToken(token) {
  if (typeof token !== 'string') {
    return ''
  }

  return token.trim()
}

export class FileStore {
  constructor(rootDir) {
    this.rootDir = rootDir
  }

  async ensure() {
    await fs.mkdir(this.rootDir, { recursive: true })
  }

  projectDir(projectId) {
    return path.join(this.rootDir, 'projects', projectId)
  }

  async writeProject(projectId, payload) {
    const dir = this.projectDir(projectId)
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, 'analysis.json'), JSON.stringify(payload, null, 2))
  }

  async writeBundle(projectId, files) {
    const dir = path.join(this.projectDir(projectId), 'bundle')
    await fs.mkdir(dir, { recursive: true })

    for (const [relativePath, content] of Object.entries(files)) {
      const targetPath = path.join(dir, relativePath)
      await fs.mkdir(path.dirname(targetPath), { recursive: true })
      await fs.writeFile(targetPath, content)
    }
  }

  async readProject(projectId) {
    const dir = this.projectDir(projectId)
    const content = await fs.readFile(path.join(dir, 'analysis.json'), 'utf8')
    return JSON.parse(content)
  }

  async listBundleFiles(projectId) {
    const dir = path.join(this.projectDir(projectId), 'bundle')
    return listFiles(dir)
  }

  async readBundle(projectId) {
    const dir = path.join(this.projectDir(projectId), 'bundle')
    const files = await listFiles(dir)
    const output = {}

    for (const relativePath of files) {
      output[relativePath] = await fs.readFile(path.join(dir, relativePath), 'utf8')
    }

    return output
  }
}

export class BlobStore {
  constructor({ token }) {
    this.token = token
  }

  async ensure() {}

  projectPrefix(projectId) {
    return `projects/${projectId}`
  }

  analysisPath(projectId) {
    return `${this.projectPrefix(projectId)}/analysis.json`
  }

  bundlePath(projectId) {
    return `${this.projectPrefix(projectId)}/bundle.json`
  }

  async writeProject(projectId, payload) {
    await put(this.analysisPath(projectId), JSON.stringify(payload, null, 2), {
      access: 'private',
      contentType: 'application/json; charset=utf-8',
      overwrite: true,
      token: this.token,
      addRandomSuffix: false,
    })
  }

  async writeBundle(projectId, files) {
    await put(this.bundlePath(projectId), JSON.stringify(files, null, 2), {
      access: 'private',
      contentType: 'application/json; charset=utf-8',
      overwrite: true,
      token: this.token,
      addRandomSuffix: false,
    })
  }

  async readProject(projectId) {
    return readJsonBlob(this.analysisPath(projectId), this.token)
  }

  async listBundleFiles(projectId) {
    const bundle = await this.readBundle(projectId)
    return Object.keys(bundle).sort()
  }

  async readBundle(projectId) {
    return readJsonBlob(this.bundlePath(projectId), this.token)
  }
}

async function readJsonBlob(pathname, token) {
  try {
    const result = await get(pathname, {
      access: 'private',
      token,
      useCache: false,
    })

    if (!result) {
      const notFound = new Error(`Blob not found for ${pathname}`)
      notFound.code = 'ENOENT'
      throw notFound
    }

    const content = await new Response(result.stream).text()
    return JSON.parse(content)
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      const notFound = new Error(`Blob not found for ${pathname}`)
      notFound.code = 'ENOENT'
      throw notFound
    }

    throw error
  }
}

async function listFiles(rootDir, currentDir = rootDir) {
  const entries = await fs.readdir(currentDir, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)

    if (entry.isDirectory()) {
      files.push(...(await listFiles(rootDir, fullPath)))
      continue
    }

    files.push(path.relative(rootDir, fullPath))
  }

  return files.sort()
}
