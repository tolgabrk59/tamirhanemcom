/** @type {import('next').NextConfig} */
const nextConfig = {
  // Üst klasörde (repo kökünde) başka bir package-lock.json olduğu için kökü sabitle
  outputFileTracingRoot: __dirname,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'api.tamirhanem.net', pathname: '/**' },
      { protocol: 'https', hostname: 'api.tamirhanem.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.pexels.com', pathname: '/**' },
    ],
    formats: ['image/avif', 'image/webp'],
  },
  env: {
    STRAPI_URL: process.env.STRAPI_URL || 'https://api.tamirhanem.net',
    SITE_URL: process.env.SITE_URL || 'https://tamirhanem.com',
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
}

module.exports = nextConfig

// Enables Cloudflare bindings (getCloudflareContext) during `next dev`
const { initOpenNextCloudflareForDev } = require('@opennextjs/cloudflare')
initOpenNextCloudflareForDev()
