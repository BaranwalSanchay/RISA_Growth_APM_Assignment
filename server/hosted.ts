import {loadSource, readJson} from './ingestion.ts'

function configureHosting() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for hosted persistence')
  const configuredOrigin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL
  if (!configuredOrigin) throw new Error('Set APP_ORIGIN to the public HTTPS origin')
  const origin = URL.parse(configuredOrigin)
  if (!origin || origin.protocol !== 'https:' || configuredOrigin !== origin.origin) {
    throw new Error('The hosted origin must be an HTTPS origin without a path')
  }
  if (process.env.DEMO_DISABLED !== '1' && process.env.PUBLIC_DEMO !== '1' && (process.env.DEMO_ACCESS_KEY?.length ?? 0) < 24) {
    throw new Error('Set a DEMO_ACCESS_KEY of at least 24 characters for hosted evaluator access')
  }
  process.env.APP_ORIGIN = origin.origin
  process.env.COOKIE_SECURE = '1'
  process.env.BIND_HOST = '0.0.0.0'
}

configureHosting()
const {sha256} = readJson('data/source-manifest.json')
const source = await (async () => {
  const {db} = await import('./db.ts')
  return db.one('SELECT bytes FROM historical_sources WHERE hash=?', sha256)
})().catch(() => {
  // Database connection errors may include connection parameters.
  throw new Error('Unable to load the hosted workbook from PostgreSQL. Check DATABASE_URL and database access.')
})
if (!Buffer.isBuffer(source?.bytes)) throw new Error('Seed the original workbook into hosted PostgreSQL before deploying')
loadSource(source.bytes)
await import('./index.ts')
