import type { NextConfig } from "next"

const config: NextConfig = {
  transpilePackages: ["@lumend/shared"],
  devIndicators: false,
  // The dashboard opens on Borrow. Keep the address used by the landing page and older links.
  redirects: async () => [{ source: "/app", destination: "/borrow", permanent: false }],
}

export default config
