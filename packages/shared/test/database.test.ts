import assert from "node:assert/strict"
import test from "node:test"
import type { PeerCertificate } from "node:tls"
import { databaseConfig } from "../src/database.js"

test("remote connections require verified TLS and reject conflicting URL options", () => {
  const remote = "postgresql://reader@example.org:6543/postgres"
  assert.equal(databaseConfig(remote).ssl?.rejectUnauthorized, true)
  assert.equal(databaseConfig(remote, "root\\nca").ssl?.ca, "root\nca")
  const config = databaseConfig("postgresql://127.0.0.1/lumend", "ca")
  const certificate = { subjectaltname: "DNS:localhost" } as PeerCertificate
  assert.match(
    config.ssl?.checkServerIdentity("localhost", certificate)?.message ?? "",
    /127\.0\.0\.1/,
  )
  for (const query of [
    "sslmode=disable",
    "sslmode=no-verify",
    "sslcert=anything",
    "host=localhost",
  ]) {
    assert.throws(() => databaseConfig(`${remote}?${query}`))
  }
  assert.throws(() => databaseConfig("https://localhost"))
  assert.equal(databaseConfig("postgresql://127.0.0.1/lumend").ssl, undefined)
  assert.equal(
    databaseConfig("postgresql://localhost/postgres?host=%2Ftmp%2Flumend.x12").ssl,
    undefined,
  )
})
