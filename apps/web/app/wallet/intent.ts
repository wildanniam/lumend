import {
  type Deployment,
  formatUnits,
  positionId,
  TESTNET,
  TESTNET_FEES,
  type Terms,
  totalDue,
} from "@lumend/shared"
import {
  Address,
  nativeToScVal,
  StrKey,
  scValToNative,
  type Transaction,
  xdr,
} from "@stellar/stellar-sdk"
import type { Api } from "@stellar/stellar-sdk/rpc"
import type { Intent, Preview, Transfer } from "./types"

const amount = (units: bigint) => nativeToScVal(units, { type: "i128" })
const address = (value: string) => new Address(value).toScVal()

function contractTerms(t: Terms) {
  totalDue(t)
  if (
    ![7, 14, 30].includes(t.term) ||
    t.listingSeconds < 1n ||
    t.listingSeconds > BigInt(Number.MAX_SAFE_INTEGER)
  )
    throw Error("Check the term and listing duration.")
  // Soroban struct keys must be in canonical symbol order.
  const pair = (name: string, val: xdr.ScVal) =>
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val })
  return xdr.ScVal.scvMap([
    pair("collateral", amount(t.collateral)),
    pair("interest", amount(t.interest)),
    pair("listing_seconds", xdr.ScVal.scvU64(t.listingSeconds)),
    pair("principal", amount(t.principal)),
    pair("term", xdr.ScVal.scvU32(t.term)),
  ])
}

export function argsFor(intent: Intent, actor: string) {
  if ("terms" in intent) return [address(actor), contractTerms(intent.terms)]
  const id = xdr.ScVal.scvU64(BigInt(positionId(intent.id)))
  if (intent.action === "accept") return [id, address(actor)]
  if (intent.action === "repay") return [id, amount(intent.amount), amount(intent.position.paid)]
  return [id]
}

export function transfersFor(
  intent: Intent,
  actor: string,
  escrow: string,
  now: number,
): Transfer[] {
  const move = (asset: Transfer["asset"], value: bigint, from = actor, to = escrow): Transfer => {
    if (value <= 0n) throw Error("This transfer would be zero. Check the amount and refresh.")
    return { asset, amount: value, from, to }
  }
  if ("terms" in intent)
    return [
      intent.action === "post_request"
        ? move("XLM", intent.terms.collateral)
        : move("USDC", intent.terms.principal),
    ]
  const p = intent.position
  const { terms: t } = p
  const open = p.acceptedAt === null && !p.cancelled && !p.refunded && p.expiresAt > BigInt(now)
  switch (intent.action) {
    case "accept":
      if (!open || actor === p.maker) break
      return p.kind === "Offer"
        ? [move("XLM", t.collateral), move("USDC", t.principal, escrow, actor)]
        : [move("USDC", t.principal, actor, p.maker)]
    case "cancel":
      if (open && p.maker === actor) return []
      break
    case "refund":
      if (p.maker !== actor || p.acceptedAt !== null || p.refunded || open) break
      return [
        p.kind === "Offer"
          ? move("USDC", t.principal, escrow, actor)
          : move("XLM", t.collateral, escrow, actor),
      ]
    case "repay": {
      if (p.borrower !== actor || p.dueAt === null || p.dueAt <= BigInt(now)) break
      const due = totalDue(t)
      if (intent.amount + p.paid > due) throw Error("Payment exceeds the remaining balance.")
      const released = (t.collateral * (intent.amount + p.paid)) / due - p.released
      return [move("USDC", intent.amount), move("XLM", released, escrow, actor)]
    }
    case "withdraw_usdc":
      if (p.lender === actor) return [move("USDC", p.paid - p.withdrawn, escrow, actor)]
      break
    case "claim_remaining":
      if (p.lender === actor && p.dueAt !== null && p.dueAt <= BigInt(now))
        return [move("XLM", t.collateral - p.released - p.claimedXlm, escrow, actor)]
  }
  throw Error("This action is unavailable for this account or ledger time. Refresh the position.")
}

export function validThrough(intent: Intent, now: number) {
  let expiresAt = now + 90
  if (intent.action === "repay" || intent.action === "accept" || intent.action === "cancel") {
    const deadline = intent.action === "repay" ? intent.position.dueAt : intent.position.expiresAt
    // Stellar maxTime is inclusive. The contract rejects actions at the deadline.
    expiresAt = Math.min(expiresAt, Number(deadline) - 1)
  }
  if (expiresAt <= now) throw Error("Deadline reached. Refresh this position.")
  return expiresAt
}

function authCall(
  contract: string,
  fn: string,
  args: xdr.ScVal[],
  subInvocations: xdr.SorobanAuthorizedInvocation[] = [],
) {
  const call = new xdr.InvokeContractArgs({
    contractAddress: new Address(contract).toScAddress(),
    functionName: fn,
    args,
  })
  return new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(call),
    subInvocations,
  })
}

const assetId = (d: Deployment, asset: Transfer["asset"]) =>
  asset === "USDC" ? d.usdcContractId : d.xlmContractId

export function expectedInvocation(
  d: Deployment,
  actor: string,
  intent: Intent,
  transfers: Transfer[],
) {
  const children = transfers
    .filter((t) => t.from === actor)
    .map((t) =>
      authCall(assetId(d, t.asset), "transfer", [address(t.from), address(t.to), amount(t.amount)]),
    )
  return authCall(d.contractId, intent.action, argsFor(intent, actor), children)
}

// Treat the RPC's proposed authorizations as untrusted. Only a source-account
// invocation of the reviewed operation and its exact outgoing SAC call can pass.
export function verifyEnvelope(tx: Transaction, d: Deployment, actor: string, preview: Preview) {
  const [op] = tx.operations
  const { intent, transfers, fee, expiresAt } = preview
  const expected = expectedInvocation(d, actor, intent, transfers)
  if (
    tx.networkPassphrase !== d.network ||
    tx.source !== actor ||
    BigInt(tx.fee) !== fee ||
    fee <= 0n ||
    d.network !== TESTNET.passphrase ||
    tx.timeBounds?.maxTime !== String(expiresAt) ||
    tx.operations.length !== 1 ||
    op?.type !== "invokeHostFunction" ||
    op.source ||
    op.func.type !== "hostFunctionTypeInvokeContract" ||
    expected.function.type !== "sorobanAuthorizedFunctionTypeContractFn" ||
    !op.func.value.equals(expected.function.value) ||
    op.auth?.length !== 1 ||
    op.auth[0]?.credentials.type !== "sorobanCredentialsSourceAccount" ||
    !op.auth[0].rootInvocation.equals(expected)
  ) {
    throw Error("Unexpected call, authorization, expiry or fee. Discard this review.")
  }
  const limit = intent.action === "accept" ? TESTNET_FEES.accept : TESTNET_FEES.other
  if (fee > limit) {
    throw Error(
      `Estimated fee exceeds the ${formatUnits(limit)} XLM Testnet limit. Wait and review again.`,
    )
  }
}

export function verifySimulation(
  result: Api.SimulateHostFunctionResult,
  events: xdr.DiagnosticEvent[],
  d: Deployment,
  preview: Preview,
) {
  const { action } = preview.intent
  if (action === "repay" || action === "withdraw_usdc" || action === "claim_remaining") {
    if (
      result.retval.type !== "scvI128" ||
      scValToNative(result.retval) !== preview.transfers.at(-1)?.amount
    )
      throw Error("Simulated payout changed. Review again.")
  }
  // Diagnostic events can be disabled by providers. If present, cross-check
  // the SAC transfer trace, including transfers authorized by escrow itself.
  const moves = events.filter(
    ({ inSuccessfulContractCall, event }) =>
      inSuccessfulContractCall &&
      event.type.name === "contract" &&
      event.body.value.topics[0]?.type === "scvSymbol" &&
      scValToNative(event.body.value.topics[0]) === "transfer",
  )
  if (moves.length === 0) return
  if (
    moves.length !== preview.transfers.length ||
    moves.some(({ event }, i) => {
      const t = preview.transfers[i]
      const { topics, data } = event.body.value
      const value = scValToNative(data)
      return (
        !t ||
        !event.contractId ||
        StrKey.encodeContract(event.contractId.value) !== assetId(d, t.asset) ||
        !topics[1]?.equals(address(t.from)) ||
        !topics[2]?.equals(address(t.to)) ||
        (value?.amount ?? value) !== t.amount
      )
    })
  )
    throw Error("The simulated transfer recipients or amounts changed. Review again.")
}
