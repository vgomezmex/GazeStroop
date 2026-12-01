// Preparación de una instalación NUEVA (base de datos vacía) — un solo
// comando: `npm run setup`.
//
// Hace, en orden:
//   1) prisma generate   -> genera el cliente de Prisma para el esquema actual
//   2) prisma db push    -> crea db/custom.db con TODAS las tablas y columnas
//                           del esquema (si ya existe, solo agrega lo que falte;
//                           no borra datos)
//   3) siembra inicial   -> administrador (código aleatorio o ADMIN_INITIAL_CODE),
//                           un investigador de ejemplo y la configuración del
//                           estudio. Es idempotente: si ya existen, no los pisa.
//
// No crea participantes, sesiones ni ensayos: esa base arranca vacía.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'

function run(cmd) {
  console.log(`\n> ${cmd}`)
  // shell:true para que "npx" funcione igual en Windows (npx.cmd), macOS y Linux.
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true })
  if (r.status !== 0) {
    console.error(`\n[setup] Falló: ${cmd}\n  Revisa el mensaje de arriba y vuelve a ejecutar "npm run setup".`)
    process.exit(r.status ?? 1)
  }
}

const dbDir = join(process.cwd(), 'db')
if (!existsSync(dbDir)) mkdirSync(dbDir, { recursive: true })

run('npx prisma generate')
run('npx prisma db push --skip-generate')

const { PrismaClient } = await import('@prisma/client')
const db = new PrismaClient()

try {
  // Administrador inicial. No se usa un código fijo: si no hay ningún
  // administrador activo, se crea uno con el código de ADMIN_INITIAL_CODE
  // (variable de entorno) o, si no existe, con un código aleatorio que
  // se muestra una sola vez en pantalla. Se puede cambiar o crear otro con
  // "node scripts/create-admin.mjs <CODIGO> [Nombre]".
  const activeAdmins = await db.admin.count({ where: { active: true } })
  if (activeAdmins === 0) {
    const code = process.env.ADMIN_INITIAL_CODE?.trim() ||
      'ADM-' + randomBytes(4).toString('hex').toUpperCase() + '-' + randomBytes(2).toString('hex').toUpperCase()
    await db.admin.upsert({
      where: { code },
      update: { active: true },
      create: { code, role: 'admin', name: 'Administrador Principal', active: true },
    })
    console.log('\n[setup] ==================================================')
    console.log(`[setup] Código de acceso del administrador: ${code}`)
    console.log('[setup] Guárdelo: se necesita para entrar al panel.')
    console.log('[setup] ==================================================')
  }

  // Investigador de ejemplo (edítelo o desactívelo desde el panel).
  const researchers = [
    { code: 'INV-001', name: 'Investigador de ejemplo', email: null, phone: null, institution: null, active: true },
  ]
  for (const r of researchers) {
    await db.researcher.upsert({ where: { code: r.code }, update: {}, create: r })
  }

  // Configuración del estudio (los mismos valores que ya tenía la
  // instalación anterior). screenWidthCm / viewingDistanceCm NO se siembran
  // a propósito: sin fila guardada, la aplicación usa sus valores por
  // defecto (52.5 cm y 60 cm) hasta que alguien los cambie en
  // Administración > Configuración.
  const config = {
    anticipatoryRtThresholdMs: '200',
    blockInstructionDurationMs: '6000',
    blockOrder: '["NEUTRAL","WORD","REVERSE_STROOP","COLOR","STROOP"]',
    consentVersion: '1.0',
    ethicsApprovalNumber: '',
    excludeVisualDifficulty: 'true',
    eyeTrackerSamplingHz: '60',
    eyeTrackerType: 'gazepoint',
    institutionName: '',
    interTrialIntervalMs: '1000',
    maxExposureMs: '2000',
    nasaTlxMethod: 'simple',
    nasaTlxStep: '5',
    practiceMinAccuracy: '0.5',
    practiceEnabled: 'true',
    practiceTrialsPerCondition: '2',
    randomizeBlockOrder: 'false',
    researcherEmail: '',
    researcherName: '',
    researcherPhone: '',
    sampleSizeTarget: '100',
    stopSignalEnabled: 'false',
    studyName: 'Stroop Eye-Tracking',
    trialsPerBlock: '40',
    trialsPerCondition: '4',
  }
  for (const [key, value] of Object.entries(config)) {
    await db.experimentConfig.upsert({ where: { key }, update: {}, create: { key, value } })
  }

  const [admins, inv, cfg, sessions] = await Promise.all([
    db.admin.count(), db.researcher.count(), db.experimentConfig.count(), db.session.count(),
  ])
  console.log(`\n[setup] Listo. Administradores: ${admins}, investigadores: ${inv}, claves de configuración: ${cfg}, sesiones: ${sessions}.`)
  console.log('[setup] Siguientes pasos:\n    npm run build\n    npm start')
} finally {
  await db.$disconnect()
}
