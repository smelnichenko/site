/**
 * Core Hashcash proof-of-work functions.
 * Extracted from the worker so they can be tested directly.
 */

export interface SolveRequest {
  challenge: string;
  difficulty: number;
}

export interface SolveResponse {
  nonce: string;
  iterations: number;
}

export function hasLeadingZeroBits(hash: Uint8Array, requiredBits: number): boolean {
  const fullBytes = Math.floor(requiredBits / 8);
  const remainingBits = requiredBits % 8;

  for (let i = 0; i < fullBytes; i++) {
    if (hash[i] !== 0) return false;
  }

  if (remainingBits > 0 && fullBytes < hash.length) {
    const mask = (0xff << (8 - remainingBits)) & 0xff;
    if ((hash[fullBytes] & mask) !== 0) return false;
  }

  return true;
}

// nonces tried between two yields to the message loop
const BATCH = 10000;

// the nonces start .. start + BATCH - 1 in order: the first that solves, or null
async function searchBatch(
  encoder: TextEncoder,
  challenge: string,
  difficulty: number,
  start: number,
): Promise<SolveResponse | null> {
  for (let nonce = start; nonce < start + BATCH; nonce++) {
    const hashBuffer = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`${challenge}:${nonce}`),
    );
    if (hasLeadingZeroBits(new Uint8Array(hashBuffer), difficulty)) {
      return { nonce: String(nonce), iterations: nonce + 1 };
    }
  }
  return null;
}

async function solveFrom(
  encoder: TextEncoder,
  challenge: string,
  difficulty: number,
  start: number,
): Promise<SolveResponse> {
  const found = await searchBatch(encoder, challenge, difficulty, start);
  if (found) return found;
  // Yield to message loop between batches so worker can be terminated
  await new Promise((resolve) => setTimeout(resolve, 0));
  return solveFrom(encoder, challenge, difficulty, start + BATCH);
}

export function solve(challenge: string, difficulty: number): Promise<SolveResponse> {
  return solveFrom(new TextEncoder(), challenge, difficulty, 0);
}
