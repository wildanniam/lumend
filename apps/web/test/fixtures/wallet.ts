import {
  type Deployment,
  type Position,
  TESTNET,
  type Terms,
  parseUnits as units,
} from "@lumend/shared"
import {
  Account,
  Address,
  Contract,
  Keypair,
  nativeToScVal,
  SorobanDataBuilder,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk"
import { assembleTransaction } from "@stellar/stellar-sdk/rpc"
import { argsFor, expectedInvocation, transfersFor, validThrough } from "../../app/wallet/intent"
import type { Intent, Preview } from "../../app/wallet/types"

// Ephemeral accounts used only for offline SDK serialization. No Testnet calls.
export const signer = Keypair.random()
export const actor = signer.publicKey()
export const other = Keypair.random().publicKey()
export const escrow = StrKey.encodeContract(new Uint8Array(32).fill(4))
export const deployment: Deployment = {
  deployment: "test",
  profile: "Standard",
  secondsPerUnit: 86400,
  contractId: escrow,
  deploymentLedger: 10,
  deploymentHash: "2".repeat(64),
  network: TESTNET.passphrase,
  wasmHash: "a".repeat(64),
  eventVersion: "v1",
  usdcIssuer: TESTNET.usdcIssuer,
  xlmContractId: TESTNET.xlmContractId,
  usdcContractId: TESTNET.usdcContractId,
}
export const terms: Terms = {
  principal: units("8"),
  interest: units("0.20"),
  collateral: units("100"),
  listingSeconds: 86400n,
  term: 30,
}
export const listing: Position = {
  maker: actor,
  kind: "Request",
  terms,
  revision: 1n,
  postedAt: 100n,
  expiresAt: 86500n,
  cancelled: false,
  refunded: false,
  borrower: null,
  lender: null,
  acceptedAt: null,
  dueAt: null,
  paid: 0n,
  released: 0n,
  withdrawn: 0n,
  claimedXlm: 0n,
}
export const loan: Position = {
  ...listing,
  revision: 2n,
  borrower: actor,
  lender: other,
  acceptedAt: 200n,
  dueAt: 400n,
}
export const partiallyPaid = { ...loan, revision: 3n, paid: units("4.10"), released: units("50") }
export const id = "18446744073709551615"
export const now = 351
export const repay = { id, action: "repay", position: loan, amount: units("4.10") } satisfies Intent
export const post: Intent = { action: "post_request", terms }
const contract = new Contract(escrow)
export const wallet = {
  sequence: 5n,
  xlm: units("1000"),
  xlmRoom: units("1000"),
  usdc: units("20"),
  usdcRoom: units("20"),
  authorized: true,
  hasLine: true,
}
export const preview = (intent: Intent): Preview => ({
  intent,
  transfers: transfersFor(intent, actor, escrow, now),
  expiresAt: validThrough(intent, now),
  fee: 1000n,
})
export function simulate(
  review: Preview,
  auth = expectedInvocation(deployment, actor, review.intent, review.transfers),
) {
  return {
    id: "1",
    _parsed: true,
    latestLedger: 80,
    transactionData: new SorobanDataBuilder().setResourceFee(900n),
    minResourceFee: "900",
    events: [],
    result: {
      auth: [
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
          rootInvocation: auth,
        }),
      ],
      retval:
        review.intent.action === "repay"
          ? nativeToScVal(units("50"), { type: "i128" })
          : xdr.ScVal.scvU64(BigInt(id)),
    },
  }
}

export function transaction(review: Preview, sim = simulate(review)) {
  const tx = new TransactionBuilder(new Account(actor, "5"), {
    fee: "100",
    networkPassphrase: TESTNET.passphrase,
  })
    .setTimebounds(0, review.expiresAt)
    .addOperation(contract.call(review.intent.action, ...argsFor(review.intent, actor)))
    .build()
  return assembleTransaction(tx, sim).build()
}

export const symbol = (value: string) => xdr.ScVal.scvSymbol(value)
export const u64 = (n: bigint) => xdr.ScVal.scvU64(n)
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" })
export const addr = (a: string) => new Address(a).toScVal()
export function fields(fields: Record<string, xdr.ScVal>) {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: symbol(k), val: fields[k] as xdr.ScVal })),
  )
}
export function snapshot(p: Position) {
  return fields({
    accepted_at: p.acceptedAt ? u64(p.acceptedAt) : xdr.ScVal.scvVoid(),
    borrower: p.borrower ? addr(p.borrower) : xdr.ScVal.scvVoid(),
    cancelled: xdr.ScVal.scvBool(p.cancelled),
    claimed_xlm: i128(p.claimedXlm),
    due_at: p.dueAt ? u64(p.dueAt) : xdr.ScVal.scvVoid(),
    expires_at: u64(p.expiresAt),
    kind: xdr.ScVal.scvVec([symbol(p.kind)]),
    lender: p.lender ? addr(p.lender) : xdr.ScVal.scvVoid(),
    maker: addr(p.maker),
    paid: i128(p.paid),
    posted_at: u64(p.postedAt),
    refunded: xdr.ScVal.scvBool(p.refunded),
    released: i128(p.released),
    revision: u64(p.revision),
    terms: fields({
      collateral: i128(p.terms.collateral),
      principal: i128(p.terms.principal),
      interest: i128(p.terms.interest),
      term: xdr.ScVal.scvU32(p.terms.term),
      listing_seconds: u64(p.terms.listingSeconds),
    }),
    withdrawn: i128(p.withdrawn),
  })
}

export function event(contractId: string, topics: xdr.ScVal[], data: xdr.ScVal) {
  return new xdr.ContractEvent({
    ext: xdr.ExtensionPoint.v0(),
    type: xdr.ContractEventType.contract,
    contractId: new xdr.ContractId(StrKey.decodeContract(contractId)),
    body: xdr.ContractEventBody.v0(new xdr.ContractEventV0({ topics, data })),
  })
}

export const fast: Deployment = {
  ...deployment,
  profile: "Accelerated",
  secondsPerUnit: 60,
  deployment: "fast",
  contractId: StrKey.encodeContract(new Uint8Array(32).fill(5)),
  deploymentHash: "3".repeat(64),
}
const config = fields({
  profile: xdr.ScVal.scvVec([symbol("Standard")]),
  seconds_per_unit: xdr.ScVal.scvU32(86400),
  usdc: addr(TESTNET.usdcContractId),
  version: xdr.ScVal.scvU32(1),
  xlm: addr(TESTNET.xlmContractId),
})
const instance = xdr.ScVal.scvContractInstance(
  new xdr.ScContractInstance({
    executable: xdr.ContractExecutable.contractExecutableWasm(new Uint8Array(32).fill(170)),
    storage: [
      new xdr.ScMapEntry({ key: symbol("config"), val: config }),
      new xdr.ScMapEntry({ key: symbol("last_id"), val: u64(BigInt(id)) }),
    ],
  }),
)

export function entry(
  key: xdr.LedgerKey,
  record = loan,
  sequence = 5n,
  balance = units("1000"),
  usdc = units("20"),
) {
  switch (key.type) {
    case "account":
      return xdr.LedgerEntryData.account(
        new xdr.AccountEntry({
          accountId: key.value.accountId,
          balance,
          numSubEntries: 1,
          seqNum: sequence,
          inflationDest: null,
          flags: 0,
          homeDomain: "",
          thresholds: new Uint8Array(4),
          signers: [],
          ext: xdr.AccountEntryExt.v0(),
        }),
      )
    case "trustline":
      return xdr.LedgerEntryData.trustline(
        new xdr.TrustLineEntry({
          accountId: key.value.accountId,
          asset: key.value.asset,
          balance: usdc,
          limit: units("100"),
          flags: 1,
          ext: xdr.TrustLineEntryExt.v0(),
        }),
      )
    case "contractData":
      return xdr.LedgerEntryData.contractData(
        new xdr.ContractDataEntry({
          contract: key.value.contract,
          key: key.value.key,
          durability: key.value.durability,
          ext: xdr.ExtensionPoint.v0(),
          val: key.value.key.type === "scvLedgerKeyContractInstance" ? instance : snapshot(record),
        }),
      )
    default:
      throw Error("Unexpected ledger key")
  }
}
