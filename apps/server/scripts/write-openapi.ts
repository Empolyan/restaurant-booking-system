import { writeFileSync } from 'node:fs'
import { createApp, openApiInfo } from '../src/app.ts'
import { connect } from '../src/db/client.ts'

// The pool connects lazily, so no database is needed here.
const app = createApp(connect('postgres://localhost/unused').db)
const document = app.getOpenAPI31Document(openApiInfo)
writeFileSync(new URL('../openapi.json', import.meta.url), JSON.stringify(document, null, 2) + '\n')
