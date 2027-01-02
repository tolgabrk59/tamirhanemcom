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
  serverExternalPackages: ['sharp'],
  env: {
    STRAPI_URL: process.env.STRAPI_URL || 'https://api.tamirhanem.net',
    SITE_URL: process.env.SITE_URL || 'https://tamirhanem.com',
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  // Mobile opens the favourites in one tap; the short address is a permanent (308) redirect to the page that holds them.
  async redirects() {
    return [{ source: '/favoriler', destination: '/profilim/favoriler', permanent: true }]
  },
}

module.exports = nextConfig

// Enables Cloudflare bindings (getCloudflareContext) during `next dev`
const { initOpenNextCloudflareForDev } = require('@opennextjs/cloudflare')
initOpenNextCloudflareForDev()
