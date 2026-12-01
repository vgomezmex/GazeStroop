// Diagnóstico de la instalación: `npm run check`
// Verifica lo mínimo para poder entrar al panel de administración y, si
// el administrador no existe, lo crea con `npm run check -- --crear-admin`.
//
//   [OK]    / [FALLA] por cada comprobación, y al final qué hacer.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = process.cwd()
let fallas = 0
const ok = (m) => console.log(`[OK]    ${m}`)
const falla = (m, ayuda) => { fallas++; console.log(`[FALLA] ${m}`); if (ayuda) console.log(`        -> ${ayuda}`) }

// 1) .env
const envPath = join(root, '.env')
const env = {}
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  ok('Se encontró el archivo .env')
} else {
  falla('No existe el archivo .env en esta carpeta', 'Copia .env.example como .env y define ADMIN_SESSION_SECRET.')
}
if (env.ADMIN_SESSION_SECRET) ok('ADMIN_SESSION_SECRET está definido')
else falla('ADMIN_SESSION_SECRET no está definido en .env', 'Sin esa clave no se puede iniciar sesión (error interno del servidor).')

// 2) archivo de base de datos
const url = env.DATABASE_URL || ''
const rel = url.replace(/^file:/, '')
const dbFile = rel ? resolve(join(root, 'prisma'), rel) : ''
if (!url.startsWith('file:')) falla('DATABASE_URL no está definido o no es de tipo file:', 'Debe ser: DATABASE_URL=file:../db/custom.db')
else if (!existsSync(dbFile)) falla(`No existe la base de datos (${dbFile})`, 'Ejecuta: npm run setup')
else ok(`Base de datos encontrada (${Math.round(statSync(dbFile).size / 1024)} KB): ${dbFile}`)

// 3) consulta real con Prisma
if (fallas === 0 || existsSync(dbFile)) {
  let db
  try {
    const { PrismaClient } = await import('@prisma/client')
    db = new PrismaClient()
    const admins = await db.admin.findMany({ select: { code: true, active: true, role: true } })
    if (process.argv.includes('--crear-admin')) {
      const { randomBytes } = await import('node:crypto')
      const code = env.ADMIN_INITIAL_CODE || process.env.ADMIN_INITIAL_CODE ||
        'ADM-' + randomBytes(4).toString('hex').toUpperCase() + '-' + randomBytes(2).toString('hex').toUpperCase()
      await db.admin.upsert({
        where: { code },
        update: { active: true },
        create: { code, role: 'admin', name: 'Administrador Principal', active: true },
      })
      console.log(`[HECHO] Administrador creado/activado. Código de acceso: ${code}`)
    } else if (admins.length === 0) {
      falla('La tabla de administradores está VACÍA (por eso el código es rechazado)', 'Ejecuta: npm run check -- --crear-admin   (o npm run setup)')
    } else {
      ok(`Administradores: ${admins.map((a) => `${a.code}${a.active ? '' : ' (INACTIVO)'}`).join(', ')}`)
      if (!admins.some((a) => a.active)) falla('Ningún administrador está activo', 'Ejecuta: npm run check -- --crear-admin')
    }
    const [inv, cfg, ses] = await Promise.all([db.researcher.count(), db.experimentConfig.count(), db.session.count()])
    ok(`Investigadores: ${inv}, claves de configuración: ${cfg}, sesiones: ${ses}`)
  } catch (e) {
    falla(`No se pudo consultar la base de datos: ${String(e?.message || e).split('\n').filter(Boolean).slice(-3).join(' | ')}`,
      'Ejecuta: npm run setup   (si dice que el cliente no está generado, también corrige eso).')
  } finally {
    await db?.$disconnect?.()
  }
}

console.log(fallas === 0 ? '\nTodo en orden. Si aun así no entra, reinicia la aplicación (npm start) y prueba de nuevo.' : `\n${fallas} problema(s) encontrados. Corrígelos en el orden indicado y vuelve a ejecutar: npm run check`)
process.exit(fallas === 0 ? 0 : 1)
