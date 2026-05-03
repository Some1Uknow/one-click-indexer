function buildInstructionQuery({ programId, fromBlock, toBlock }) {
  return {
    type: 'solana',
    fromBlock,
    toBlock,
    instructions: [
      {
        programId: [programId],
      },
    ],
    fields: {
      block: {
        number: true,
        timestamp: true,
      },
      transaction: {
        signatures: true,
        feePayer: true,
        fee: true,
        err: true,
        computeUnitsConsumed: true,
      },
      instruction: {
        programId: true,
        accounts: true,
        data: true,
        computeUnitsConsumed: true,
        transactionIndex: true,
        instructionAddress: true,
        isCommitted: true,
        error: true,
        d1: true,
        d2: true,
        d4: true,
        d8: true,
      },
    },
  }
}

export async function sampleProgramInstructions({
  portalDatasetUrl,
  programId,
  fromBlock,
  toBlock,
  limit,
}) {
  const controller = new AbortController()
  const instructions = []
  const url = `${portalDatasetUrl}/stream`

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/x-ndjson',
      },
      body: JSON.stringify(buildInstructionQuery({ programId, fromBlock, toBlock })),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Portal query failed with status ${response.status}`)
    }

    if (!response.body) {
      throw new Error('Portal response did not include a body')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffered = ''

    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      buffered += decoder.decode(value, { stream: true })
      const lines = buffered.split('\n')
      buffered = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()

        if (!trimmed) {
          continue
        }

        const payload = JSON.parse(trimmed)
        flattenBlock(payload, instructions)

        if (instructions.length >= limit) {
          controller.abort()
          return instructions.slice(0, limit)
        }
      }
    }

    if (buffered.trim()) {
      flattenBlock(JSON.parse(buffered.trim()), instructions)
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      throw error
    }
  }

  return instructions.slice(0, limit)
}

function flattenBlock(block, output) {
  const transactions = Array.isArray(block.transactions) ? block.transactions : []
  const instructions = Array.isArray(block.instructions) ? block.instructions : []
  const slot = block.header?.number ?? block.block?.number ?? null
  const timestamp = block.header?.timestamp ?? block.block?.timestamp ?? null

  for (const instruction of instructions) {
    const transaction = transactions[instruction.transactionIndex] || null
    output.push({
      slot,
      timestamp,
      transactionIndex: instruction.transactionIndex ?? null,
      instructionAddress: instruction.instructionAddress ?? null,
      programId: instruction.programId,
      accounts: Array.isArray(instruction.accounts) ? instruction.accounts : [],
      data: instruction.data ?? null,
      d1: instruction.d1 ?? null,
      d2: instruction.d2 ?? null,
      d4: instruction.d4 ?? null,
      d8: instruction.d8 ?? null,
      computeUnitsConsumed: instruction.computeUnitsConsumed ?? null,
      isCommitted:
        typeof instruction.isCommitted === 'boolean'
          ? instruction.isCommitted
          : transaction?.err == null,
      error: instruction.error ?? transaction?.err ?? null,
      signatures: Array.isArray(transaction?.signatures) ? transaction.signatures : [],
      feePayer: transaction?.feePayer ?? null,
      fee: transaction?.fee ?? null,
      transactionComputeUnitsConsumed: transaction?.computeUnitsConsumed ?? null,
    })
  }
}
