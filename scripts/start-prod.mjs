// Arranca el servidor standalone en modo producción sin depender de
// `cross-env`. Antes `npm start` era:
//   cross-env NODE_ENV=production node .next/standalone/server.js
// pero `cross-env` es una devDependency — si alguien copia el proyecto a
// otra máquina y corre `npm install --production` (o el instalador queda
// incompleto por cualquier motivo), `cross-env` no se instala y PowerShell
// responde "cross-env no se reconoce como un comando interno o externo".
// Node ya puede fijar variables de entorno para un proceso hijo desde
// JavaScript puro — funciona igual en Windows, macOS y Linux sin instalar
// nada adicional (mismo motivo por el que existe copy-standalone-assets.mjs).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const serverPath = join(process.cwd(), '.next', 'standalone', 'server.js')

if (!existsSync(serverPath)) {
  console.error(
    '[start-prod] No se encontró ".next/standalone/server.js".\n' +
    '  Falta compilar el proyecto antes de iniciarlo. Ejecuta primero:\n' +
    '    npm install\n' +
    '    npm run build\n' +
    '  y después "npm start" otra vez.'
  )
  process.exit(1)
}

const child = spawn(process.execPath, [serverPath], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
})

child.on('exit', (code) => process.exit(code ?? 0))
