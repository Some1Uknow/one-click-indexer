async function rpcRequest(rpcUrl, method, params) {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    }),
  })

  if (!response.ok) {
    throw new Error(`Solana RPC request failed with status ${response.status}`)
  }

  const payload = await response.json()

  if (payload.error) {
    throw new Error(`Solana RPC error: ${payload.error.message}`)
  }

  return payload.result
}

export async function getCurrentSlot(rpcUrl) {
  return rpcRequest(rpcUrl, 'getSlot', [{ commitment: 'confirmed' }])
}

export async function getTransactions(rpcUrl, signatures) {
  if (signatures.length === 0) {
    return []
  }

  const body = signatures.map((signature, index) => ({
    jsonrpc: '2.0',
    id: index + 1,
    method: 'getTransaction',
    params: [
      signature,
      {
        encoding: 'json',
        maxSupportedTransactionVersion: 0,
        commitment: 'confirmed',
      },
    ],
  }))

  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new Error(`Solana RPC batch request failed with status ${response.status}`)
  }

  const payload = await response.json()
  return payload
    .sort((a, b) => a.id - b.id)
    .map((item) => item.result || null)
}

export async function getSignaturesForAddress(rpcUrl, address, limit = 8) {
  const result = await rpcRequest(rpcUrl, 'getSignaturesForAddress', [
    address,
    {
      limit,
      commitment: 'confirmed',
    },
  ])

  return result.map((item) => item.signature).filter(Boolean)
}
