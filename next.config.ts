import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Next 16 still reads this under experimental (see next/dist/server/config.js).
  experimental: {
    serverActions: {
      bodySizeLimit: '12mb',
    },
  },
}

export default nextConfig
