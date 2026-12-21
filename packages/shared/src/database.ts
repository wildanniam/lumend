import { checkServerIdentity, type PeerCertificate } from "node:tls"

// Server-only pg options. Avoid SSL query parameters overriding certificate checks.
export function databaseConfig(connectionString: string, ca?: string) {
  const url = new URL(connectionString)
  const socket = url.searchParams.get("host")
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw Error("Expected PostgreSQL")
  if (
    socket?.startsWith("/tmp/lumend.") &&
    /^\/tmp\/lumend\.[a-zA-Z0-9]+$/.test(socket) &&
    url.hostname === "localhost" &&
    [...url.searchParams].length === 1
  )
    return { connectionString }
  if (url.search) throw Error("Remove query options from the PostgreSQL URL")
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  if (local && !ca) return { connectionString }
  return {
    connectionString,
    ssl: {
      rejectUnauthorized: true,
      // pg omits SNI on IP connections. Verify the actual URL host in either case.
      checkServerIdentity: (_: string, cert: PeerCertificate) =>
        checkServerIdentity(url.hostname.replace(/^\[|\]$/g, ""), cert),
      ...(ca ? { ca: ca.replaceAll("\\n", "\n") } : {}),
    },
  }
}
