import { defineConfig } from 'vite'

const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
const siteUrl = domain ? `https://${domain}/` : null
const assetBase = siteUrl ?? 'https://raw.githubusercontent.com/Safeer1877/VERRE/main/public/'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'verre-social-metadata',
    transformIndexHtml() {
      const metadata = {
        'og:image': new URL('assets/verre-share.jpg', assetBase).href,
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': 'VERRE wordmark over an illustration of the bayside residences',
      }
      if (siteUrl) metadata['og:url'] = siteUrl

      const tags = Object.entries(metadata).map(([property, content]) => ({
        tag: 'meta', attrs: { property, content }, injectTo: 'head',
      }))
      if (siteUrl) tags.push({ tag: 'link', attrs: { rel: 'canonical', href: siteUrl }, injectTo: 'head' })
      return tags
    },
  }],
})
