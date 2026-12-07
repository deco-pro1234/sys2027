import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Top-level (not experimental) — default action body is only 1MB.
  serverActions: {
    bodySizeLimit: '12mb',
  },
}

export default nextConfig
