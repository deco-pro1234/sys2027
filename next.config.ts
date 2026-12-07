import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Schedule attachment uploads (multi-page WebP) need a larger action body.
  experimental: {
    serverActions: {
      bodySizeLimit: '12mb',
    },
  },
}

export default nextConfig
