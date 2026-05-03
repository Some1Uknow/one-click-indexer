import crypto from 'node:crypto'

export function createId() {
  return crypto.randomUUID()
}

export function slugifyProgramId(programId) {
  return `solana-${programId.slice(0, 8).toLowerCase()}`
}
