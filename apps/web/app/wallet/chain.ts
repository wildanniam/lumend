import { type Deployment, errors, positionId, TESTNET, toJson } from "@lumend/shared"
import { verifyDeployment } from "@lumend/shared/deployment"
import { decodePosition } from "@lumend/shared/events"
import { deployments } from "@lumend/shared/manifest"
import {
  Account,
  Asset,
  Contract,
  Keypair,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk"
import { Api, assembleTransaction, Server } from "@stellar/stellar-sdk/rpc"
import { argsFor, transfersFor, validThrough, verifyEnvelope, verifySimulation } from "./intent"
import type { Balances, Intent, Preview, Update } from "./types"

export const server = new Server(TESTNET.rpcUrl, { timeout: 12000 })
const asset = new Asset("USDC", TESTNET.usdcIssuer).toTrustLineXdrObject()
const max = (1n << 63n) - 1n

// Repeat the allowlist check before signature. A cached listing or shared
// position URL cannot nominate a contract or change our RPC endpoint.
async function allowed(d: Deployment) {
  const response = await fetch("/api/deployments", {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error("Deployment list unavailable. Recheck Testnet.")
  const list = deployments(JSON.stringify((await response.json()).deployments))
  if (
    !list.some((item) => Object.entries(item).every(([key, v]) => d[key as keyof Deployment] === v))
  )
    throw Error("Deployment changed. Reload the market.")
}

async function header(ledger: number) {
  const { ledgers } = await server.getLedgers({ startLedger: ledger, pagination: { limit: 1 } })
  const entry = ledgers[0]
  const h = entry?.headerXdr.header
  const closeTime = Number(entry?.ledgerCloseTime)
  if (
    !h ||
    h.ledgerSeq !== ledger ||
    entry?.sequence !== ledger ||
    !Number.isSafeInteger(closeTime) ||
    closeTime <= 0 ||
    h.ledgerVersion !== TESTNET.protocolVersion ||
    !h.baseReserve ||
    !h.baseFee
  )
    throw Error("Ledger unavailable. Recheck Testnet.")
  return { ledger, closeTime, reserve: BigInt(h.baseReserve), baseFee: h.baseFee }
}

function lineKeys(actor: string) {
  const accountId = Keypair.fromPublicKey(actor).xdrPublicKey()
  return [
    xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId })),
    xdr.LedgerKey.trustline(new xdr.LedgerKeyTrustLine({ accountId, asset })),
  ] as const
}

function keyFor(d: Deployment, id: string) {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Contract(d.contractId).address().toScAddress(),
      key: xdr.ScVal.scvU64(BigInt(positionId(id))),
      durability: xdr.ContractDataDurability.persistent,
    }),
  )
}

function record(rows: Api.GetLedgerEntriesResponse, key: xdr.LedgerKey) {
  const row = rows.entries.find((entry) => entry.key.equals(key))
  const val = row?.val
  if (
    val?.type !== "contractData" ||
    (row?.liveUntilLedgerSeq !== undefined && row.liveUntilLedgerSeq < rows.latestLedger) ||
    key.type !== "contractData" ||
    !val.value.contract.equals(key.value.contract) ||
    !val.value.key.equals(key.value.key)
  )
    throw Error("Position unavailable or archived. Retry after restoration.")
  return decodePosition(val.value.val)
}

export async function readPosition(d: Deployment, id: string): Promise<Update> {
  const key = keyFor(d, id)
  const health = await server.getHealth()
  const [rows] = await Promise.all([
    server.getLedgerEntries(key),
    verifyDeployment(server, d, health),
    allowed(d),
  ])
  if (rows.latestLedger < health.latestLedger)
    throw Error("Stellar is behind. Recheck the position.")
  const { ledger, closeTime } = await header(rows.latestLedger)
  return { ledger, closeTime, position: record(rows, key) }
}

function accountAt(rows: Api.GetLedgerEntriesResponse, actor: string, reserve: bigint) {
  const [accountKey, lineKey] = lineKeys(actor)
  const find = (key: xdr.LedgerKey) => rows.entries.find((entry) => entry.key.equals(key))?.val
  const account = find(accountKey)
  if (account?.type !== "account" || !account.value.accountId.equals(accountKey.value.accountId))
    throw Error("Fund the account on Stellar Testnet, then retry.")
  const { balance, seqNum, ext, numSubEntries } = account.value
  const sponsorship = ext.value?.ext.value
  const minimum =
    reserve *
    BigInt(2 + numSubEntries + (sponsorship?.numSponsoring ?? 0) - (sponsorship?.numSponsored ?? 0))
  const line = find(lineKey)
  const usdc =
    line?.type === "trustline" &&
    line.value.accountId.equals(account.value.accountId) &&
    line.value.asset.equals(asset)
      ? line.value
      : null
  return {
    sequence: seqNum,
    xlm: balance - minimum - (ext.value?.liabilities.selling ?? 0n),
    xlmRoom: max - balance - (ext.value?.liabilities.buying ?? 0n),
    authorized: !!(usdc && usdc.flags & 1),
    hasLine: !!usdc,
    usdc: usdc ? usdc.balance - (usdc.ext.value?.liabilities.selling ?? 0n) : 0n,
    usdcRoom: usdc ? usdc.limit - usdc.balance - (usdc.ext.value?.liabilities.buying ?? 0n) : 0n,
  }
}

export async function balances(actor: string) {
  const rows = await server.getLedgerEntries(...lineKeys(actor))
  const { reserve } = await header(rows.latestLedger)
  const wallet = accountAt(rows, actor, reserve)
  if (!wallet.hasLine || !wallet.authorized)
    throw Error("Add or authorize a Circle USDC trustline on Stellar Testnet, then recheck.")
  return spendable(wallet)
}

function spendable(wallet: AccountInfo) {
  return { xlm: wallet.xlm > 0n ? wallet.xlm : 0n, usdc: wallet.usdc > 0n ? wallet.usdc : 0n }
}

type AccountInfo = ReturnType<typeof accountAt>
function canReceive(account: AccountInfo, value: bigint, owner: string) {
  if (!account.authorized)
    throw Error(`${owner} needs an authorized Circle USDC trustline on Testnet.`)
  if (account.usdcRoom < value)
    throw Error(
      `${owner} needs more USDC capacity. Raise the trustline limit or release buy orders.`,
    )
}

export function checkFunds(
  preview: Preview,
  actor: string,
  wallet: AccountInfo,
  recipient?: AccountInfo,
) {
  const { intent, fee, transfers } = preview
  if (fee > wallet.xlm) throw Error("Insufficient spendable XLM after reserves. Fund network fees.")
  if (intent.action === "post_request") canReceive(wallet, intent.terms.principal, "Your account")
  for (const t of transfers) {
    if (t.from === actor) {
      if (t.asset === "USDC") {
        if (!wallet.authorized)
          throw Error("Add or authorize your Circle USDC trustline before sending.")
        if (wallet.usdc < t.amount)
          throw Error("Insufficient USDC. Fund this Testnet account or release sell orders.")
        if (intent.action === "accept" && intent.position.kind === "Request") {
          if (!recipient) throw Error("Cannot verify borrower.")
          canReceive(recipient, t.amount, "The borrower")
        }
      } else if (t.amount + fee > wallet.xlm)
        throw Error("Insufficient XLM after reserve and fees. Add Testnet XLM.")
    } else if (t.to === actor) {
      if (t.asset === "USDC") canReceive(wallet, t.amount, "Your account")
      else if (wallet.xlmRoom < t.amount)
        throw Error("Insufficient XLM capacity. Release buy orders.")
    }
  }
}

async function context(actor: string, d: Deployment, intent: Intent) {
  const keys: xdr.LedgerKey[] = [...lineKeys(actor)]
  const key = "id" in intent ? keyFor(d, intent.id) : null
  if (key) keys.push(key)
  const recipient =
    intent.action === "accept" && intent.position.kind === "Request" ? intent.position.maker : null
  if (recipient) keys.push(...lineKeys(recipient))
  const health = await server.getHealth()
  const [rows] = await Promise.all([
    server.getLedgerEntries(...keys),
    verifyDeployment(server, d, health),
    allowed(d),
  ])
  if (rows.latestLedger < health.latestLedger) throw Error("Ledger behind. Review again.")
  if (
    key &&
    "position" in intent &&
    JSON.stringify(record(rows, key), toJson) !== JSON.stringify(intent.position, toJson)
  ) {
    throw Error("Position changed. Refresh before reviewing the latest terms.")
  }
  const info = await header(rows.latestLedger)
  return {
    ...info,
    wallet: accountAt(rows, actor, info.reserve),
    recipient: recipient ? accountAt(rows, recipient, info.reserve) : undefined,
  }
}

export type Prepared = { tx: Transaction; preview: Preview; ledger: number }

const rejection: Record<number, string> = {
  [errors.Unauthorized]: "Switch to the account authorized for this position.",
  [errors.Unavailable]: "Listing unavailable. Refresh the market before reviewing another.",
  [errors.Expired]: "The deadline has passed. Refresh this position.",
  [errors.TooEarly]: "The deadline has not been reached. Check the latest ledger time.",
  [errors.StalePreview]: "Balance changed. Refresh this position and review the new amount.",
  [errors.InvalidAmount]: "Check the amount and resulting collateral release.",
  [errors.NothingDue]: "Nothing is available for this action. Refresh this position.",
  [errors.InvalidTerm]: "Choose a supported loan duration.",
  [errors.InvalidWindow]: "Check the listing lifetime.",
  [errors.InvalidConfig]: "Deployment unavailable. Reload the market.",
  [errors.TransferFailed]: "Transfer failed. Check balances and USDC trustline capacity.",
}
export function simulationMessage(reason: string) {
  const code = /Error\(Contract,\s*#(\d+)\)/.exec(reason)?.[1]
  return (
    rejection[Number(code)] ??
    "Simulation failed. Refresh the market and check the deadline and balances."
  )
}

export async function prepare(
  actor: string,
  d: Deployment,
  intent: Intent,
): Promise<Prepared & { balances: Balances | null }> {
  const { wallet, recipient, ledger, closeTime, baseFee } = await context(actor, d, intent)
  const expiresAt = validThrough(intent, closeTime)
  const transfers = transfersFor(intent, actor, d.contractId, closeTime)
  const preview = { expiresAt, intent, transfers, fee: BigInt(baseFee) }
  checkFunds(preview, actor, wallet, recipient)
  const raw = new TransactionBuilder(new Account(actor, String(wallet.sequence)), {
    fee: String(baseFee),
    networkPassphrase: TESTNET.passphrase,
  })
    .setTimebounds(0, expiresAt)
    .addOperation(new Contract(d.contractId).call(intent.action, ...argsFor(intent, actor)))
    .build()
  const sim = await server.simulateTransaction(raw)
  if (Api.isSimulationError(sim)) throw Error(simulationMessage(sim.error))
  if (Api.isSimulationRestore(sim))
    throw Error("Position archived. Restore the ledger entry before retrying.")
  if (!Api.isSimulationSuccess(sim) || !sim.result || sim.latestLedger < ledger)
    throw Error("Simulation failed. Refresh the market and check the deadline and balances.")
  const tx = assembleTransaction(raw, sim).build()
  preview.fee = BigInt(tx.fee)
  verifySimulation(sim.result, sim.events, d, preview)
  checkFunds(preview, actor, wallet, recipient)
  verifyEnvelope(tx, d, actor, preview)
  return { tx, preview, ledger, balances: wallet.authorized ? spendable(wallet) : null }
}

export async function revalidate(actor: string, d: Deployment, prepared: Prepared) {
  const { tx, preview } = prepared
  const state = await context(actor, d, preview.intent)
  if (
    state.ledger < prepared.ledger ||
    state.closeTime >= preview.expiresAt ||
    BigInt(tx.sequence) !== state.wallet.sequence + 1n
  )
    throw Error("Review expired or account changed. Review again.")
  checkFunds(preview, actor, state.wallet, state.recipient)
  verifyEnvelope(tx, d, actor, preview)
}

export const hashOf = (tx: Transaction) => new xdr.Hash(tx.hash()).toString()

export function checkedSignature(actor: string, tx: Transaction, signedTxXdr: string) {
  const signed = new Transaction(signedTxXdr, TESTNET.passphrase)
  const sig = signed.signatures[0]
  if (
    signed.source !== actor ||
    hashOf(signed) !== hashOf(tx) ||
    !sig ||
    signed.signatures.length !== 1 ||
    !Keypair.fromPublicKey(actor).verify(signed.hash(), sig.signature.value)
  ) {
    throw Error("Unexpected transaction or signer. Nothing was submitted.")
  }
  return signed
}
