// ============================================================
// Catálogo de colores del estudio (v39).
//
// Hay 10 colores. Cuatro están RESERVADOS para la práctica (Rosa, Naranja,
// Morado, Negro): existen para que el participante no memorice asociaciones
// antes de la prueba real, así que el experimento no los puede usar. Del
// resto (6) el investigador elige exactamente 4 para el experimento real
// en Administración > Configuración.
// ============================================================

export interface CatalogColor {
  /** Nombre que se guarda en la base y se muestra en las etiquetas (sin acentos). */
  name: string
  /** Nombre para mostrar en el panel del investigador. */
  label: string
  hex: string
  reservedForPractice: boolean
}

export const COLOR_CATALOG: readonly CatalogColor[] = [
  { name: 'ROJO', label: 'Rojo', hex: '#DC2626', reservedForPractice: false },
  { name: 'AZUL', label: 'Azul', hex: '#2563EB', reservedForPractice: false },
  { name: 'VERDE', label: 'Verde', hex: '#16A34A', reservedForPractice: false },
  { name: 'CAFE', label: 'Café', hex: '#92400E', reservedForPractice: false },
  { name: 'AMARILLO', label: 'Amarillo', hex: '#EAB308', reservedForPractice: false },
  { name: 'TURQUESA', label: 'Turquesa', hex: '#0891B2', reservedForPractice: false },
  { name: 'ROSA', label: 'Rosa', hex: '#EC4899', reservedForPractice: true },
  { name: 'NARANJA', label: 'Naranja', hex: '#EA580C', reservedForPractice: true },
  { name: 'MORADO', label: 'Morado', hex: '#7C3AED', reservedForPractice: true },
  { name: 'NEGRO', label: 'Negro', hex: '#000000', reservedForPractice: true },
] as const

export const EXPERIMENT_COLOR_COUNT = 4

/** Paleta del experimento que se usa si no hay nada configurado (la de siempre). */
export const DEFAULT_EXPERIMENT_COLORS: string[] = ['ROJO', 'AZUL', 'VERDE', 'CAFE']

export const PRACTICE_COLOR_NAMES: string[] = COLOR_CATALOG.filter((c) => c.reservedForPractice).map((c) => c.name)

export function colorByName(name: string): CatalogColor | undefined {
  return COLOR_CATALOG.find((c) => c.name === name)
}

/**
 * Valida una paleta de experimento: exactamente 4 colores distintos del
 * catálogo y ninguno reservado para la práctica. Devuelve el motivo del
 * rechazo o null si es válida.
 */
export function validateExperimentColors(names: unknown): string | null {
  if (!Array.isArray(names) || names.some((n) => typeof n !== 'string')) return 'Formato de colores no válido'
  if (names.length !== EXPERIMENT_COLOR_COUNT) return `Elija exactamente ${EXPERIMENT_COLOR_COUNT} colores`
  if (new Set(names).size !== names.length) return 'Hay colores repetidos'
  for (const n of names as string[]) {
    const c = colorByName(n)
    if (!c) return `Color desconocido: ${n}`
    if (c.reservedForPractice) return `${c.label} está reservado para la práctica`
  }
  return null
}

/** Convierte lo guardado en la configuración a una paleta válida (si no, la de siempre). */
export function parseExperimentColors(raw: unknown): string[] {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (validateExperimentColors(v) === null) return v as string[]
  } catch { /* usar la de siempre */ }
  return [...DEFAULT_EXPERIMENT_COLORS]
}

/** Paleta como lista de {name, hex}, en el orden elegido. */
export function paletteFromNames(names: string[]): Array<{ name: string; hex: string }> {
  return names.map((n) => {
    const c = colorByName(n)
    return { name: n, hex: c ? c.hex : '#666666' }
  })
}

// --- Diferencia perceptual (CIE76 sobre CIELAB) ---

function hexToLab(hex: string): [number, number, number] {
  const lin = (c: number) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92)
  const r = lin(parseInt(hex.slice(1, 3), 16) / 255)
  const g = lin(parseInt(hex.slice(3, 5), 16) / 255)
  const b = lin(parseInt(hex.slice(5, 7), 16) / 255)
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

export function colorDistance(aName: string, bName: string): number {
  const a = colorByName(aName)
  const b = colorByName(bName)
  if (!a || !b) return Infinity
  const [l1, a1, b1] = hexToLab(a.hex)
  const [l2, a2, b2] = hexToLab(b.hex)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

/** Por debajo de este valor dos colores pueden confundirse a simple vista. */
export const SIMILAR_COLOR_THRESHOLD = 40

/**
 * Avisos (no bloquean) sobre una paleta de experimento:
 *  - pares de colores del propio experimento demasiado parecidos;
 *  - colores del experimento parecidos a uno de la práctica (el participante
 *    ya los vio ahí con otro nombre);
 *  - rojo y verde juntos (confundibles con daltonismo).
 */
export function paletteWarnings(names: string[]): string[] {
  const out: string[] = []
  const label = (n: string) => colorByName(n)?.label ?? n
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      if (colorDistance(names[i], names[j]) < SIMILAR_COLOR_THRESHOLD) {
        out.push(`${label(names[i])} y ${label(names[j])} se parecen mucho entre sí.`)
      }
    }
  }
  for (const n of names) {
    for (const p of PRACTICE_COLOR_NAMES) {
      if (colorDistance(n, p) < SIMILAR_COLOR_THRESHOLD) {
        out.push(`${label(n)} se parece a ${label(p)}, que el participante ve en la práctica.`)
      }
    }
  }
  if (names.includes('ROJO') && names.includes('VERDE')) {
    out.push('Rojo y Verde juntos pueden confundirse con algunos tipos de daltonismo (el formulario lo pregunta).')
  }
  return out
}

/**
 * Ejemplos de las pantallas de instrucciones y de práctica. Usan los colores
 * del experimento (a, b, c, d = primero..cuarto de la paleta elegida) para que
 * el ejemplo coincida con lo que el participante verá.
 */
export function instructionExamples(names: string[]) {
  const mk = (n: string) => {
    const c = colorByName(n)
    return { name: n, hex: c?.hex ?? '#666666', label: (c?.label ?? n).toLowerCase() }
  }
  const [a, b, c, d] = names.map(mk)
  return { a, b, c, d }
}
