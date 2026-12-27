export const TESTNET = {
  passphrase: "Test SDF Network ; September 2015",
  protocolVersion: 30,
  horizonUrl: "https://horizon-testnet.stellar.org",
  rpcUrl: "https://soroban-testnet.stellar.org",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  usdcContractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  xlmContractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
} as const

const SCALE = 10_000_000n
// Testnet rent is highest when a listing is extended through the loan term.
export const TESTNET_FEES = { accept: 75n * SCALE, other: 20n * SCALE } as const
const MAX_I64 = (1n << 63n) - 1n
const MAX_U64 = (1n << 64n) - 1n

function checkAmount(value: bigint) {
  if (value < 0n || value > MAX_I64) throw new RangeError("Amount outside Stellar account range")
  return value
}

/** Convert a user decimal to XLM/USDC base units without floating point or rounding. */
export function parseUnits(value: unknown): bigint {
  if (typeof value !== "string") throw new TypeError("Expected a decimal string")
  const match = /^([0-9]{1,12})(?:\.([0-9]{1,7}))?$/.exec(value)
  if (!match?.[1]) throw new RangeError("Expected a decimal with at most seven fractional digits")
  return checkAmount(BigInt(match[1]) * SCALE + BigInt((match[2] ?? "").padEnd(7, "0")))
}

export function formatUnits(value: bigint): string {
  checkAmount(value)
  const fraction = (value % SCALE).toString().padStart(7, "0").replace(/0+$/, "")
  return (value / SCALE).toString() + (fraction ? `.${fraction}` : "")
}

/** Position IDs start at 1 and stay decimal strings on the wire. */
export function positionId(value: unknown): string {
  if (typeof value !== "string") throw new TypeError("Expected an ID string")
  if (!/^[1-9][0-9]{0,19}$/.test(value) || BigInt(value) > MAX_U64) {
    throw new RangeError("Expected a positive u64 position ID")
  }
  return value
}

export const secondsPerUnit = { Standard: 86_400, Accelerated: 60 } as const
export type Profile = keyof typeof secondsPerUnit
/** Whole days, or minutes for a demo loan. The cap matches the contract and stops typing mistakes. */
export const MAX_TERM = 3650
export const isTerm = (term: number) => Number.isInteger(term) && term >= 1 && term <= MAX_TERM

export function durationSeconds(profile: Profile, term: number): number {
  if (!Object.hasOwn(secondsPerUnit, profile) || !isTerm(term)) {
    throw new RangeError("Unsupported profile or term")
  }
  return term * secondsPerUnit[profile]
}

export type Deployment = {
  deployment: string
  network: typeof TESTNET.passphrase
  contractId: string
  wasmHash: string
  deploymentHash: string
  deploymentLedger: number
  eventVersion: "v1"
  xlmContractId: typeof TESTNET.xlmContractId
  usdcContractId: typeof TESTNET.usdcContractId
  usdcIssuer: typeof TESTNET.usdcIssuer
} & (
  | { profile: "Standard"; secondsPerUnit: 86400 }
  | { profile: "Accelerated"; secondsPerUnit: 60 }
)

export const errors = {
  Unauthorized: 1,
  Unavailable: 2,
  Expired: 3,
  TooEarly: 4,
  StalePreview: 5,
  InvalidAmount: 6,
  NothingDue: 7,
  InvalidTerm: 8,
  InvalidWindow: 9,
  InvalidConfig: 10,
  TransferFailed: 11,
} as const

export const roles = {
  post_request: "Maker",
  fund_offer: "Maker",
  cancel: "Maker",
  refund: "Maker",
  accept: "Taker",
  repay: "Borrower",
  withdraw_usdc: "Lender",
  claim_remaining: "Lender",
} as const

// Native ABI amounts use bigint. Map every u64/i128 field to a decimal string for JSON.
export type Terms = {
  principal: bigint
  interest: bigint
  collateral: bigint
  term: number
  listingSeconds: bigint
}

export function totalDue({ principal, interest, collateral }: Terms): bigint {
  if (!checkAmount(principal) || !checkAmount(collateral)) {
    throw new RangeError("Principal and collateral must be positive")
  }
  return checkAmount(principal + checkAmount(interest))
}

export type Position = {
  revision: bigint
  kind: "Request" | "Offer"
  maker: string
  terms: Terms
  postedAt: bigint
  expiresAt: bigint
  cancelled: boolean
  refunded: boolean
  borrower: string | null
  lender: string | null
  acceptedAt: bigint | null
  dueAt: bigint | null
  paid: bigint
  released: bigint
  withdrawn: bigint
  claimedXlm: bigint
}

export type PositionChanged = {
  topics: readonly ["v1", keyof typeof roles, bigint]
  actor: string
  timestamp: bigint
  position: Position
}

export function toJson(_key: string, value: unknown) {
  return typeof value === "bigint" ? value.toString() : value
}
