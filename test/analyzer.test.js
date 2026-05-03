import test from 'node:test'
import assert from 'node:assert/strict'

import { generateBundle } from '../src/lib/generator.js'
import { validateProgramId } from '../src/lib/validators.js'

test('validateProgramId accepts base58-like public keys', () => {
  const result = validateProgramId('JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4')
  assert.equal(result.ok, true)
})

test('validateProgramId rejects malformed keys', () => {
  const result = validateProgramId('not-a-solana-program')
  assert.equal(result.ok, false)
})

test('generateBundle emits a Pipes-style project bundle', () => {
  const bundle = generateBundle({
    programId: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
    suggestedMode: 'discriminator_filtered',
    selectorField: 'd8',
    recommendedSelectors: [{ value: '0x5703feb8e7573909', count: 10 }],
    sample: {
      toBlock: 417279585,
      windowSize: 50000,
      instructionCount: 120,
    },
    signal: {
      anchorLikelihood: 'high',
    },
    risks: [],
  })

  assert.match(bundle.files['src/index.ts'], /solanaPortalSource/)
  assert.match(bundle.files['src/index.ts'], /new SolanaQueryBuilder/)
  assert.match(bundle.files['src/index.ts'], /bs58/)
  assert.match(bundle.files['src/index.ts'], /transaction: true/)
  assert.match(bundle.files['src/index.ts'], /filter\(\(ins\) => ins\.programId === env\.PROGRAM_ID\)/)
  assert.match(bundle.files['src/index.ts'], /relevantTransactionIndexes\.has\(tx\.transactionIndex\)/)
  assert.match(bundle.files['src/index.ts'], /d8/)
  assert.match(bundle.files['migrations/001_create_tables.sql'], /CREATE TABLE IF NOT EXISTS instructions/)
  assert.match(bundle.files['package.json'], /"@clickhouse\/client": "\^1\.14\.0"/)
  assert.doesNotMatch(bundle.files['src/index.ts'], /tokenBalanceDeltas\.push\(\)/)
  assert.doesNotMatch(bundle.files['src/index.ts'], /solanaPortalStream/)
  assert.doesNotMatch(bundle.files['src/index.ts'], /feePayer: true/)
})
