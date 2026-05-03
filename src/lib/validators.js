const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/

export function validateProgramId(programId) {
  if (typeof programId !== 'string') {
    return {
      ok: false,
      message: 'programId must be a string',
    }
  }

  const trimmed = programId.trim()

  if (trimmed.length < 32 || trimmed.length > 44) {
    return {
      ok: false,
      message: 'programId must look like a Solana public key',
    }
  }

  if (!BASE58_REGEX.test(trimmed)) {
    return {
      ok: false,
      message: 'programId must be base58 encoded',
    }
  }

  return {
    ok: true,
    value: trimmed,
  }
}
