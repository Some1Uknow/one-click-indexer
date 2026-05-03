import { getCurrentSlot, getSignaturesForAddress, getTransactions } from './solana-rpc.js'
import { sampleProgramInstructions } from './portal-client.js'

const TOKEN_PROGRAMS = new Set([
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
])

export async function analyzeProgram({
  programId,
  portalDatasetUrl,
  solanaRpcUrl,
  sampleWindows,
  sampleInstructionLimit,
  transactionInspectionLimit,
}) {
  const headSlot = await getCurrentSlot(solanaRpcUrl)

  let instructions = []
  let usedWindow = sampleWindows[0]

  for (const windowSize of sampleWindows) {
    usedWindow = windowSize
    const fromBlock = Math.max(0, headSlot - windowSize)
    instructions = await sampleProgramInstructions({
      portalDatasetUrl,
      programId,
      fromBlock,
      toBlock: headSlot,
      limit: sampleInstructionLimit,
    })

    if (instructions.length > 0) {
      break
    }
  }

  const signatures = (
    unique(instructions.flatMap((instruction) => instruction.signatures.filter(Boolean))).slice(
      0,
      transactionInspectionLimit,
    ).length > 0
      ? unique(instructions.flatMap((instruction) => instruction.signatures.filter(Boolean))).slice(
          0,
          transactionInspectionLimit,
        )
      : await getSignaturesForAddress(solanaRpcUrl, programId, transactionInspectionLimit)
  ).slice(0, transactionInspectionLimit)

  const transactions = await getTransactions(solanaRpcUrl, signatures)
  const transactionContext = summarizeTransactionContext(transactions)
  const signal = buildSignal(instructions, transactionContext)
  const suggestedMode = inferMode(signal)
  const selectorField = pickSelectorField(signal)

  return {
    programId,
    generatedAt: new Date().toISOString(),
    network: 'solana-mainnet',
    sample: {
      headSlot,
      windowSize: usedWindow,
      fromBlock: Math.max(0, headSlot - usedWindow),
      toBlock: headSlot,
      instructionCount: instructions.length,
      uniqueTransactionCount: signatures.length,
    },
    signal,
    suggestedMode,
    selectorField,
    recommendedSelectors: recommendedSelectorsFor(signal, selectorField),
    risks: buildRisks(signal, instructions, usedWindow, sampleWindows[0]),
    sampleInstructions: instructions.slice(0, 10),
  }
}

function buildSignal(instructions, transactionContext) {
  const total = instructions.length
  const d8Counts = countBy(instructions, 'd8')
  const d1Counts = countBy(instructions, 'd1')
  const successCount = instructions.filter((item) => item.isCommitted).length
  const accountCountAverage =
    total === 0
      ? 0
      : instructions.reduce((sum, item) => sum + item.accounts.length, 0) / total
  const computeUnitsAverage =
    total === 0
      ? 0
      : instructions.reduce((sum, item) => sum + Number(item.computeUnitsConsumed || 0), 0) /
        total
  const d8Coverage = coverageOfTopCounts(d8Counts, total, 5)
  const d1Coverage = coverageOfTopCounts(d1Counts, total, 5)
  const uniqueD8Ratio = total === 0 ? 0 : d8Counts.length / total
  const uniqueD1Ratio = total === 0 ? 0 : d1Counts.length / total

  return {
    totalInstructions: total,
    successRate: total === 0 ? 0 : successCount / total,
    failedInstructionCount: total - successCount,
    avgAccountsPerInstruction: round(accountCountAverage),
    avgComputeUnitsPerInstruction: round(computeUnitsAverage),
    topD8: d8Counts.slice(0, 8),
    topD1: d1Counts.slice(0, 8),
    d8Coverage: round(d8Coverage),
    d1Coverage: round(d1Coverage),
    uniqueD8Ratio: round(uniqueD8Ratio),
    uniqueD1Ratio: round(uniqueD1Ratio),
    anchorLikelihood: inferAnchorLikelihood({
      total,
      d8Counts,
      d1Counts,
      d8Coverage,
      d1Coverage,
      uniqueD8Ratio,
    }),
    transactionContext,
  }
}

function inferAnchorLikelihood({ total, d8Counts, d1Counts, d8Coverage, d1Coverage, uniqueD8Ratio }) {
  if (total === 0) {
    return 'low'
  }

  if (d8Counts.length > 0 && d8Coverage >= 0.6 && uniqueD8Ratio <= 0.5) {
    return 'high'
  }

  if (d8Counts.length > 0 && d8Coverage >= 0.35) {
    return 'medium'
  }

  if (d1Counts.length > 0 && d1Coverage >= 0.6 && uniqueD8Ratio > 0.75) {
    return 'low'
  }

  return 'low'
}

function inferMode(signal) {
  if (signal.totalInstructions === 0) {
    return 'raw_instructions'
  }

  const selectorField = pickSelectorField(signal)
  const selectors = recommendedSelectorsFor(signal, selectorField)

  if (selectors.length > 0 && selectors[0].count >= Math.max(3, signal.totalInstructions * 0.08)) {
    return 'discriminator_filtered'
  }

  return 'raw_instructions'
}

function pickSelectorField(signal) {
  if (signal.anchorLikelihood !== 'low' && signal.topD8.length > 0) {
    return 'd8'
  }

  if (signal.topD1.length > 0) {
    return 'd1'
  }

  return 'd8'
}

function recommendedSelectorsFor(signal, selectorField) {
  return selectorField === 'd8' ? signal.topD8.slice(0, 5) : signal.topD1.slice(0, 5)
}

function buildRisks(signal, instructions, usedWindow, initialWindow) {
  const risks = []

  if (signal.totalInstructions === 0) {
    risks.push('No recent instructions were found for this program in the sampled windows.')
    return risks
  }

  if (signal.totalInstructions < 20) {
    risks.push('Low recent activity. Teams may need a wider backfill window before the dataset is useful.')
  }

  if (usedWindow > initialWindow) {
    risks.push('The program was inactive in the smallest sample window, so freshness should be reviewed manually.')
  }

  if (signal.successRate < 0.8) {
    risks.push('The sampled instruction success rate is below 80%, so failed-path handling should be reviewed.')
  }

  if (signal.anchorLikelihood === 'low') {
    risks.push('No strong Anchor-like discriminator stability was found. Start with a raw or d1-filtered indexer.')
  }

  if (signal.transactionContext.tokenBalanceActivityRatio < 0.25) {
    risks.push('Token balance changes were not dominant in the sampled transactions, so balance context may add noise.')
  }

  if (instructions.some((instruction) => instruction.accounts.some((account) => TOKEN_PROGRAMS.has(account)))) {
    risks.push('Token program accounts appear frequently in sampled instructions. Review whether balance context belongs in a follow-on version.')
  }

  return risks
}

function summarizeTransactionContext(transactions) {
  const normalized = transactions.filter(Boolean)
  const inspected = normalized.length
  const tokenBalanceHits = normalized.filter((transaction) => {
    const post = transaction?.meta?.postTokenBalances || []
    const pre = transaction?.meta?.preTokenBalances || []
    return post.length > 0 || pre.length > 0
  }).length

  const solBalanceHits = normalized.filter((transaction) => {
    const pre = transaction?.meta?.preBalances || []
    const post = transaction?.meta?.postBalances || []

    if (pre.length !== post.length || pre.length === 0) {
      return false
    }

    return pre.some((value, index) => value !== post[index])
  }).length

  return {
    inspectedTransactionCount: inspected,
    tokenBalanceActivityRatio: inspected === 0 ? 0 : round(tokenBalanceHits / inspected),
    solBalanceActivityRatio: inspected === 0 ? 0 : round(solBalanceHits / inspected),
  }
}

function countBy(items, key) {
  const counts = new Map()

  for (const item of items) {
    const value = item[key]

    if (!value) {
      continue
    }

    counts.set(value, (counts.get(value) || 0) + 1)
  }

  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((left, right) => right.count - left.count)
}

function coverageOfTopCounts(counts, total, limit) {
  if (total === 0) {
    return 0
  }

  return counts.slice(0, limit).reduce((sum, item) => sum + item.count, 0) / total
}

function unique(values) {
  return [...new Set(values)]
}

function round(value) {
  return Number(value.toFixed(4))
}
