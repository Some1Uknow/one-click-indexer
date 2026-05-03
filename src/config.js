import path from 'node:path'
import os from 'node:os'

const rootDir = process.cwd()

function getDefaultDataDir() {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'sqd-ai-data')
  }

  return path.join(rootDir, '.data')
}

export const config = {
  port: Number(process.env.PORT || 3000),
  dataDir: process.env.DATA_DIR || getDefaultDataDir(),
  portalDatasetUrl:
    process.env.PORTAL_DATASET_URL || 'https://portal.sqd.dev/datasets/solana-mainnet',
  solanaRpcUrl: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
  sampleInstructionLimit: Number(process.env.SAMPLE_INSTRUCTION_LIMIT || 200),
  sampleWindows: (process.env.SAMPLE_WINDOWS || '10000,50000,200000')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value) && value > 0),
  transactionInspectionLimit: Number(process.env.TRANSACTION_INSPECTION_LIMIT || 8),
}
