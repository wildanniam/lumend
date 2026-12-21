import { formatUnits, parseUnits, TESTNET, TESTNET_FEES } from "@lumend/shared"
import { Asset, StrKey } from "@stellar/stellar-sdk/base"

type JsonObject = Record<string, unknown>
type Role = "borrower" | "lender"
type Accounts = Record<Role, string | undefined>

const maxBalance = (1n << 63n) - 1n

function object(value: unknown): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Unexpected Testnet response. Check provider health.")
  }
  return value as JsonObject
}

function records(page: JsonObject): JsonObject[] {
  const rows = object(page._embedded).records
  if (!Array.isArray(rows)) throw new Error("Missing Horizon records. Retry the read.")
  return rows.map(object)
}

function count(value: unknown): bigint {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid Horizon ledger or reserve data. Retry the read.")
  }
  return BigInt(value)
}

function amount(value: unknown): bigint {
  if (typeof value !== "string") throw new Error("Missing balance or liability. Retry the read.")
  return parseUnits(value)
}

function checkWallet(role: Role, account: JsonObject, reserve: bigint, fees: bigint) {
  if (!Array.isArray(account.balances)) throw new Error(`${role}: missing balances. Retry.`)
  const lines = account.balances.map(object)
  const native = lines.find((line) => line.asset_type === "native")
  const usdc = lines.find(
    (line) =>
      line.asset_type === "credit_alphanum4" &&
      line.asset_code === "USDC" &&
      line.asset_issuer === TESTNET.usdcIssuer,
  )

  if (!native) throw new Error(`${role}: missing XLM balance. Check the Testnet account.`)
  if (!usdc) throw new Error(`${role}: add the Circle USDC trustline on Stellar Testnet.`)
  if (usdc.is_authorized !== true) {
    throw new Error(`${role}: USDC trustline not authorized. Check issuer authorization.`)
  }

  const entries =
    2n +
    count(account.subentry_count) +
    count(account.num_sponsoring) -
    count(account.num_sponsored)
  if (entries < 0n) throw new Error(`${role}: inconsistent sponsored reserves. Retry.`)
  const minimum = reserve * entries
  const xlm = amount(native.balance)
  const spendable = xlm - minimum - amount(native.selling_liabilities)
  const xlmRoom = maxBalance - xlm - amount(native.buying_liabilities)
  const balance = amount(usdc.balance)
  const available = balance - amount(usdc.selling_liabilities)
  const room = amount(usdc.limit) - balance - amount(usdc.buying_liabilities)

  // Both 8 USDC loans can overlap. A lender can receive back its own 16 plus 0.40 interest.
  const borrower = role === "borrower"
  const requiredXlm = fees + (borrower ? parseUnits("200") : 0n)
  const requiredUsdc = parseUnits(borrower ? "0.40" : "16")
  const requiredRoom = parseUnits(borrower ? "16" : "0.40")
  if (spendable < requiredXlm) {
    throw new Error(
      `${role}: need ${formatUnits(requiredXlm)} spendable XLM including fee allowance. Fund Testnet XLM or release liabilities.`,
    )
  }
  if (xlmRoom < (borrower ? 0n : parseUnits("50"))) {
    throw new Error(
      `${role}: insufficient XLM receiving capacity. Reduce the balance or cancel buy offers.`,
    )
  }
  if (available < requiredUsdc) {
    throw new Error(
      `${role}: need ${formatUnits(requiredUsdc)} available USDC. Check Testnet funding and sell offers.`,
    )
  }
  if (room < requiredRoom) {
    throw new Error(
      `${role}: need room for ${formatUnits(requiredRoom)} more USDC. Raise the trustline limit or reduce buy offers.`,
    )
  }
  return {
    spendable: formatUnits(spendable),
    reserve: formatUnits(minimum),
    available: formatUnits(available),
    headroom: formatUnits(room),
  }
}

export async function checkTestnet(accounts: Accounts | null, request = fetch) {
  if (accounts) {
    for (const address of [accounts.borrower, accounts.lender]) {
      if (!address || !StrKey.isValidEd25519PublicKey(address)) {
        throw new Error("Enter two valid public G addresses from Stellar Testnet.")
      }
    }
    if (accounts.borrower === accounts.lender) throw new Error("Use two distinct Testnet accounts.")
  }

  async function read(label: string, url: string, options?: RequestInit) {
    const response = await request(url, {
      ...options,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {
      throw new Error(`${label}: Testnet unreachable. Check connectivity and retry.`)
    })
    if (!response.ok) {
      if (response.status === 404 && (label === "borrower" || label === "lender")) {
        throw new Error(`${label}: account not found. Check the address and Testnet funding.`)
      }
      throw new Error(`${label}: provider returned HTTP ${response.status}. Retry later.`)
    }
    return object(
      await response.json().catch(() => {
        throw new Error(`${label}: invalid provider response. Retry later.`)
      }),
    )
  }

  const horizon = TESTNET.horizonUrl.replace(/\/$/, "")
  const [rpc, root, ledgerPage, assetPage] = await Promise.all([
    read("RPC", TESTNET.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getNetwork" }),
    }),
    read("Horizon", `${horizon}/`),
    read("Ledger", `${horizon}/ledgers?order=desc&limit=1`),
    read("USDC", `${horizon}/assets?asset_code=USDC&asset_issuer=${TESTNET.usdcIssuer}`),
  ])
  if (rpc.error || rpc.jsonrpc !== "2.0" || rpc.id !== 1) {
    throw new Error("Testnet network check failed. Verify RPC availability and retry.")
  }
  const network = object(rpc.result)
  const ledger = records(ledgerPage)[0]
  if (
    network.passphrase !== TESTNET.passphrase ||
    root.network_passphrase !== TESTNET.passphrase ||
    network.protocolVersion !== TESTNET.protocolVersion ||
    root.current_protocol_version !== TESTNET.protocolVersion ||
    !ledger ||
    ledger.protocol_version !== TESTNET.protocolVersion
  ) {
    throw new Error(
      "Wrong network or protocol. Verify both providers against the pinned Stellar Testnet configuration.",
    )
  }

  const asset = records(assetPage)[0]
  if (
    asset?.asset_type !== "credit_alphanum4" ||
    asset.asset_code !== "USDC" ||
    asset.asset_issuer !== TESTNET.usdcIssuer ||
    asset.contract_id !== TESTNET.usdcContractId ||
    new Asset("USDC", TESTNET.usdcIssuer).contractId(TESTNET.passphrase) !==
      TESTNET.usdcContractId ||
    Asset.native().contractId(TESTNET.passphrase) !== TESTNET.xlmContractId
  ) {
    throw new Error("Asset mismatch. Verify the Testnet Circle issuer and both asset contract IDs.")
  }

  const reserve = count(ledger.base_reserve_in_stroops)
  const baseFee = count(ledger.base_fee_in_stroops)
  const sequence = count(ledger.sequence)
  if (!reserve || !baseFee || !sequence)
    throw new Error("Missing Testnet ledger parameters. Retry.")
  // Each demo wallet accepts one listing and signs four other transactions.
  if (baseFee > TESTNET_FEES.other)
    throw Error("Base fee exceeds the Testnet fee limit. Retry later.")
  const fees = TESTNET_FEES.accept + 4n * TESTNET_FEES.other
  const report = {
    ledger: sequence.toString(),
    reserve: formatUnits(reserve),
    baseFee: baseFee.toString(),
    allowance: formatUnits(fees),
  }
  if (!accounts) return { ...report, wallets: null }

  async function wallet(role: Role, address: string | undefined) {
    const account = await read(role, `${horizon}/accounts/${address}`)
    if (account.account_id !== address)
      throw new Error(`${role}: account mismatch. Retry with a trusted Testnet endpoint.`)
    return checkWallet(role, account, reserve, fees)
  }
  const [borrower, lender] = await Promise.all([
    wallet("borrower", accounts.borrower),
    wallet("lender", accounts.lender),
  ])
  return { ...report, wallets: { borrower, lender } }
}
