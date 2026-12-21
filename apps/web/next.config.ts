import type { NextConfig } from "next"

const config: NextConfig = {
  transpilePackages: ["@lumend/shared"],
  devIndicators: false,
}

export default config
