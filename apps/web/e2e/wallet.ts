import assert from "node:assert/strict"
import { TESTNET } from "@lumend/shared"
import { chromium, type Page } from "playwright"
import { positionView } from "../app/data"
import { keyFor } from "../app/wallet/recovery"
import { actor, deployment, escrow, fast, id, loan, now } from "../test/fixtures/wallet"
import { envelope, expected, rpc, txHash } from "./ledger"

// Use only the local Next server. The API, Testnet RPC and extension are controlled fixtures.
const port = Number(process.argv[2] ?? 3000)
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535)
const origin = `http://localhost:${port}`
const url = `${origin}/loans/${id}?deployment=${deployment.deployment}`
const key = keyFor(deployment, actor)
const indexed = {
  meta: {
    deployment: deployment.deployment,
    profile: deployment.profile,
    contractId: escrow,
    network: TESTNET.passphrase,
    source: "indexer",
    freshness: "stale",
    indexedThrough: 79,
    indexedCloseTime: now - 1,
    historyCoverage: "complete",
    head: 80,
    lag: 1,
    ageSeconds: 1,
  },
  position: positionView(id, loan, 79, now - 1),
  items: [],
  nextCursor: null,
}
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first()
const seen = (page: Page, text: string) =>
  page.getByText(text).filter({ visible: true }).first().waitFor()
async function review(page: Page) {
  await seen(page, "Read directly from Stellar")
  await button(page, "50%").click()
  await button(page, "Repay 4.10 USDC").click()
  await button(page, "Confirm in wallet").waitFor()
  const panel = await page.getByRole("complementary", { name: "Details" }).innerText()
  assert.match(panel, /You send to the Lumend contract\s+4\.10 USDC/)
  assert.match(panel, /You receive\s+50 XLM/)
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
})
try {
  const ctx = await browser.newContext({ serviceWorkers: "block" })
  ctx.setDefaultTimeout(15000)
  const errors: string[] = []
  let signs = 0
  let sends = 0
  let confirmed = false
  const approval = Promise.withResolvers<void>()
  ctx.on("page", (page) => page.on("pageerror", (error) => errors.push(error.message)))
  ctx.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  await ctx.route("**/*", async (route) => {
    const req = route.request()
    const target = new URL(req.url())
    if (target.origin === origin) {
      if (target.pathname === "/api/deployments")
        return route.fulfill({ json: { deployments: [deployment, fast] } })
      if (target.pathname.startsWith("/api/")) return route.fulfill({ json: indexed })
      return route.continue()
    }
    if (target.origin !== new URL(TESTNET.rpcUrl).origin) {
      errors.push(`Unexpected request to ${target.origin}`)
      return route.abort()
    }
    const { method, params, id } = req.postDataJSON()
    if (method === "sendTransaction") sends++
    const result = rpc(method, params, confirmed)
    return route.fulfill({
      json: { jsonrpc: "2.0", id, result },
      headers: { "access-control-allow-origin": "*" },
    })
  })

  // Varial SDK 7 uses Freighter's postMessage protocol, including "messagedId".
  // Only release the known test envelope. Never sign arbitrary page input.
  await ctx.exposeFunction("approve", async (xdr: string, account: string, network: string) => {
    signs++
    assert.equal(xdr, expected)
    assert.equal(account, actor)
    assert.equal(network, TESTNET.passphrase)
    await approval.promise
    return envelope
  })
  await ctx.addInitScript(
    ({ actor, passphrase }) => {
      const { approve } = window as unknown as {
        approve: (tx: string, account: string, network: string) => Promise<string>
      }
      window.addEventListener("message", async ({ data }) => {
        if (data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return
        const signedTransaction =
          data.type === "SUBMIT_TRANSACTION"
            ? await approve(data.transactionXdr, data.accountToSign, data.networkPassphrase)
            : undefined
        window.postMessage(
          {
            source: "FREIGHTER_EXTERNAL_MSG_RESPONSE",
            messagedId: data.messageId,
            publicKey: actor,
            isConnected: true,
            isAllowed: true,
            networkDetails: { network: "TESTNET", networkPassphrase: passphrase },
            signerAddress: actor,
            signedTransaction,
          },
          location.origin,
        )
      })
    },
    { actor, passphrase: TESTNET.passphrase },
  )

  const first = await ctx.newPage()
  const second = await ctx.newPage()
  // Browsing and experimenting must work without a wallet request or signature.
  await first.goto(origin)
  await first.getByRole("link", { name: "Try demo" }).click()
  await first.waitForURL(`${origin}/#demo`)
  await button(first, "−50%").click()
  await first.getByRole("img", { name: /falls 50%.*30 days/ }).waitFor()
  const value = first.locator(".ls-dial strong")
  const example = first.getByRole("slider", { name: "Example repayment" })
  assert.equal(await example.inputValue(), "0")
  assert.equal(await value.textContent(), "$50")
  await example.press("ArrowRight")
  await example.press("ArrowRight")
  assert.equal(await first.locator("#ls-free").textContent(), "500 XLM")
  assert.equal(await value.textContent(), "$66")
  await button(first, "Raise example XLM price").click()
  assert.equal(await value.textContent(), "$76")
  assert.equal(await button(first, "−30%").getAttribute("aria-pressed"), "true")
  await button(first, "Lower example XLM price").click()
  await example.press("Home")
  assert.equal(await first.locator("#ls-lock").textContent(), "1,000 XLM")
  assert.equal(await value.textContent(), "$50")
  await example.press("End")
  assert.equal(await value.textContent(), "$82")
  await button(first, "Lend").click()
  assert.equal(await first.locator("#ls-free").textContent(), "1,000 XLM")
  assert.equal(await first.locator("#ls-lock").textContent(), "0 XLM")
  await first.getByRole("button", { name: /Collateral claimed/ }).click()
  await seen(first, "Claimed by lender")
  await first.getByRole("link", { name: "Launch app" }).last().click()
  await first.waitForURL(`${origin}/borrow`)
  await first.goBack()
  await first.waitForURL(`${origin}/#demo`)
  await example.waitFor()
  await first.emulateMedia({ reducedMotion: "reduce" })
  const backToTop = first.getByRole("link", { name: "Back to top" })
  for (let visit = 0; visit < 2; visit++) {
    await backToTop.scrollIntoViewIfNeeded()
    await backToTop.click()
    await first.waitForFunction(() => window.scrollY === 0)
  }
  await first.emulateMedia({ reducedMotion: "no-preference" })
  await first.getByRole("link", { name: "Launch app" }).first().click()
  await first.getByRole("textbox", { name: "Amount in USDC" }).first().pressSequentially("20,5")
  await seen(first, "No one is offering USDC right now.")
  assert.equal(await first.locator("#amount").inputValue(), "20.5")
  await first.getByRole("navigation").getByRole("link", { name: "My activity" }).click()
  await seen(first, "This is an example. Nothing is sent.")
  await button(first, "25%").click()
  assert.equal(await first.getByRole("textbox", { name: "Payment in USDC" }).inputValue(), "20.50")
  await seen(first, "750 XLM still locked after this")
  const payment = first.getByRole("slider", { name: "Payment" })
  await payment.press("ArrowRight")
  assert.match((await payment.getAttribute("aria-valuetext")) ?? "", /24\.60 USDC, 300 XLM back/)
  assert.equal(signs, 0)
  assert.equal(sends, 0)
  console.log("PASS · landing, dashboard pages and example repayment without signing")
  await first.goto(url)
  await button(first, "Connect wallet").click()
  await review(first)
  await second.goto(url)
  await review(second)
  await button(first, "Confirm in wallet").click()
  await seen(first, "Waiting for your wallet")
  await button(second, "Confirm in wallet").click()
  await seen(second, "other tab")
  approval.resolve()
  const pending = "Your payment is being confirmed"
  await Promise.all([seen(first, pending), seen(second, pending)])
  await first.reload()
  await seen(first, pending)
  const stored = () => first.evaluate((k) => localStorage.getItem(k), key)
  assert.equal(JSON.parse((await stored()) ?? "null")?.hash, txHash)
  // Nothing can be signed again while the outcome is unknown.
  assert.equal(await first.getByRole("button", { name: /Repay|Confirm in wallet/ }).count(), 0)
  confirmed = true
  for (const page of [first, second]) {
    await seen(page, "Your payment is confirmed on Stellar.")
    const panel = await page.getByRole("complementary", { name: "Details" }).innerText()
    assert.match(panel, /Still locked\s+50\s*XLM/)
    assert.match(panel, /Left to repay\s+4\.10\s*USDC/)
  }
  assert.equal(await stored(), null)
  assert.deepEqual({ signs, sends, errors }, { signs: 1, sends: 1, errors: [] })
  console.log(
    "PASS · two tabs, reload, one 4.10 USDC repayment, 50 XLM released (offline fixtures)",
  )
} finally {
  await browser.close()
}
