import { TESTNET } from "@lumend/shared"
import { checkTestnet } from "@lumend/shared/preflight"

const args = process.argv.slice(2)
try {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--network-only")) {
    throw new Error(
      "Usage: preflight [--network-only]. Provide public accounts via environment variables.",
    )
  }
  const accounts = args.length
    ? null
    : {
        borrower: process.env.LUMEND_BORROWER,
        lender: process.env.LUMEND_LENDER,
      }
  const report = await checkTestnet(accounts)
  console.log(
    `Stellar Testnet, protocol ${TESTNET.protocolVersion}, ledger ${report.ledger}, base reserve ${report.reserve} XLM, base fee ${report.baseFee} stroops`,
  )
  console.log("Verified native XLM and Circle USDC Testnet asset identities.")
  if (report.wallets) {
    console.log(
      `Estimated fee allowance per wallet: ${report.allowance} XLM. Simulate actual fees before signing.`,
    )
    for (const [role, wallet] of Object.entries(report.wallets)) {
      console.log(
        `${role}: ${wallet.spendable} spendable XLM (reserve ${wallet.reserve}), ${wallet.available} available USDC, ${wallet.headroom} USDC headroom`,
      )
    }
  } else console.log("Network only. No wallet checks performed.")
} catch (error) {
  console.error(error instanceof Error ? error.message : "Testnet preflight failed.")
  process.exitCode = 1
}
