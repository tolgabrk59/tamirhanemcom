import { defineCloudflareConfig } from '@opennextjs/cloudflare'

// No R2 incremental cache configured yet (ISR/revalidate results are not persisted across isolates).
// To enable: create an R2 bucket, bind it as NEXT_INC_CACHE_R2_BUCKET in wrangler.jsonc and pass
// `incrementalCache: r2IncrementalCache` from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache'.
export default defineCloudflareConfig()
