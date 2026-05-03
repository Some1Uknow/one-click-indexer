import { config } from '../config.js'
import { createId } from './ids.js'
import { analyzeProgram } from './analyzer.js'
import { buildProjectZip } from './export.js'
import { generateBundle } from './generator.js'
import { createProjectStore } from './storage.js'
import { validateProgramId } from './validators.js'

const store = createProjectStore({
  rootDir: config.dataDir,
  blobToken: process.env.BLOB_READ_WRITE_TOKEN,
})

await store.ensure()

export async function createProject(programId) {
  const validation = validateProgramId(programId)

  if (!validation.ok) {
    const error = new Error(validation.message)
    error.status = 400
    error.code = 'invalid_program_id'
    throw error
  }

  const projectId = createId()
  const analysis = await analyzeProgram({
    programId: validation.value,
    portalDatasetUrl: config.portalDatasetUrl,
    solanaRpcUrl: config.solanaRpcUrl,
    sampleWindows: config.sampleWindows,
    sampleInstructionLimit: config.sampleInstructionLimit,
    transactionInspectionLimit: config.transactionInspectionLimit,
  })

  const bundle = generateBundle(analysis)
  const payload = {
    projectId,
    status: 'completed',
    analysis,
    bundle: {
      projectName: bundle.projectName,
      rootDirName: bundle.rootDirName,
      files: Object.keys(bundle.files).sort(),
      summary: bundle.summary,
    },
  }

  await Promise.all([store.writeProject(projectId, payload), store.writeBundle(projectId, bundle.files)])
  return payload
}

export async function getProject(projectId) {
  return store.readProject(projectId)
}

export async function getProjectBundle(projectId) {
  return store.readBundle(projectId)
}

export async function listProjectFiles(projectId) {
  return store.listBundleFiles(projectId)
}

export async function exportProjectZip(projectId) {
  const [project, files] = await Promise.all([getProject(projectId), getProjectBundle(projectId)])
  const archive = await buildProjectZip({
    projectName: project.bundle.projectName,
    files,
  })

  return {
    archive,
    filename: `${project.bundle.projectName}.zip`,
  }
}
