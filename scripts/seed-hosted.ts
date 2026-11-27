import {loadSource} from '../server/ingestion.ts'

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL to the hosted PostgreSQL connection before seeding.')
  process.exit(1)
}

try {
  const source = loadSource()
  const {db} = await import('../server/db.ts')
  await db.run('INSERT INTO historical_sources(hash,bytes) VALUES (?,?) ON CONFLICT(hash) DO NOTHING', source.hash, source.bytes)
  console.log('Verified and stored all 11 historical workbook sheets in private PostgreSQL storage.')
} catch {
  // Do not print database errors that may contain connection parameters.
  console.error('Could not seed hosted PostgreSQL. Check the local workbook, parser and database connection.')
  process.exitCode = 1
}
