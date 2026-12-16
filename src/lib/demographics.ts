// ============================================================
// Contexto académico y sociocultural del participante (v37).
//
// Catálogo de programas de la UNSIS (tomado de las páginas oficiales de
// Licenciaturas y Posgrados, noviembre 2026) y las preguntas del estudio.
// Las agrupaciones (área, nivel) se derivan aquí para que las comparaciones
// no dependan de escribir textos a mano.
// ============================================================

export const PROGRAM_LEVELS = ['Licenciatura', 'Maestría', 'Doctorado', 'Otra / Externo a la UNSIS'] as const
export type ProgramLevel = (typeof PROGRAM_LEVELS)[number]

export const PROGRAMS: Record<'Licenciatura' | 'Maestría' | 'Doctorado', string[]> = {
  Licenciatura: [
    'Licenciatura en Administración Pública',
    'Licenciatura en Ciencias Biomédicas',
    'Licenciatura en Ciencias Empresariales',
    'Licenciatura en Enfermería',
    'Licenciatura en Gobierno y Desarrollo Municipal (antes Administración Municipal)',
    'Licenciatura en Informática',
    'Licenciatura en Medicina',
    'Licenciatura en Nutrición',
    'Licenciatura en Odontología',
  ],
  Maestría: [
    'Maestría en Administración Universitaria',
    'Maestría en Gobierno Electrónico',
    'Maestría en Planeación Estratégica Municipal',
    'Maestría en Salud Pública',
  ],
  Doctorado: ['Doctorado en Gobierno Electrónico'],
}

const AREA_SALUD = [
  'Licenciatura en Ciencias Biomédicas',
  'Licenciatura en Enfermería',
  'Licenciatura en Medicina',
  'Licenciatura en Nutrición',
  'Licenciatura en Odontología',
  'Maestría en Salud Pública',
]
const AREA_SOCIAL = [
  'Licenciatura en Administración Pública',
  'Licenciatura en Ciencias Empresariales',
  'Licenciatura en Gobierno y Desarrollo Municipal (antes Administración Municipal)',
  'Maestría en Administración Universitaria',
  'Maestría en Planeación Estratégica Municipal',
]
const AREA_TECNOLOGIA = [
  'Licenciatura en Informática',
  'Maestría en Gobierno Electrónico',
  'Doctorado en Gobierno Electrónico',
]

/** Área amplia del programa: sirve para comparar grupos con pocos casos por carrera. */
export function programArea(program: string | null | undefined): string {
  if (!program) return ''
  if (AREA_SALUD.includes(program)) return 'Salud'
  if (AREA_SOCIAL.includes(program)) return 'Administrativa-social'
  if (AREA_TECNOLOGIA.includes(program)) return 'Tecnología'
  return 'Otra'
}

export const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Más de 10'] as const

export const PREFER_NOT = 'Prefiero no responder'
export const YES_NO_PNR = ['Sí', 'No', PREFER_NOT] as const
export const YES_NO_DK_PNR = ['Sí', 'No', 'No lo sé', PREFER_NOT] as const

export const INDIGENOUS_LANGUAGES = [
  'Zapoteco',
  'Mixteco',
  'Mixe',
  'Chatino',
  'Mazateco',
  'Chontal',
  'Triqui',
  'Amuzgo',
  'Otra lengua indígena',
] as const

export const LOCALITY_TYPES = ['Rural (menos de 2,500 habitantes)', 'Urbana (2,500 habitantes o más)', 'No lo sé'] as const

export const HIGH_SCHOOL_TYPES = [
  'Bachillerato general público',
  'Bachillerato tecnológico o CBTIS / CONALEP',
  'Telebachillerato comunitario',
  'Bachillerato indígena o comunitario',
  'Bachillerato privado',
  'Otro',
] as const

export const COLOR_VISION_OPTIONS = [
  'No',
  'Sí, rojo-verde',
  'Sí, azul-amarillo',
  'Sí, otro tipo o no sé cuál',
  'No lo sé',
] as const

export const GAME_HOURS = ['Ninguna', 'Menos de 2 horas', '2 a 5 horas', '6 a 10 horas', 'Más de 10 horas'] as const
export const HANDEDNESS = ['Diestro/a', 'Zurdo/a', 'Ambidiestro/a'] as const
export const MOUSE_HANDS = ['Derecha', 'Izquierda'] as const

/** Campos nuevos del participante (todos opcionales en la base de datos). */
export interface DemographicsFields {
  programLevel: string
  program: string
  programOther: string
  semester: string
  /** Daltonismo (deficiencia en la visión de colores); se pregunta en la Sección B. */
  colorVision: string
  indigenousSelfId: string
  speaksIndigenousLanguage: string
  indigenousLanguage: string
  spanishFirstLanguage: string
  originMunicipality: string
  originState: string
  originLocalityType: string
  highSchoolType: string
  universityEntryYear: string
  worksWhileStudying: string
  movedToStudy: string
  firstGeneration: string
  videogameHoursPerWeek: string
  handedness: string
  mouseHand: string
}

export const EMPTY_DEMOGRAPHICS: DemographicsFields = {
  programLevel: '',
  program: '',
  programOther: '',
  semester: '',
  colorVision: '',
  indigenousSelfId: '',
  speaksIndigenousLanguage: '',
  indigenousLanguage: '',
  spanishFirstLanguage: '',
  originMunicipality: '',
  originState: 'Oaxaca',
  originLocalityType: '',
  highSchoolType: '',
  universityEntryYear: '',
  worksWhileStudying: '',
  movedToStudy: '',
  firstGeneration: '',
  videogameHoursPerWeek: '',
  handedness: '',
  mouseHand: '',
}

export const DEMOGRAPHIC_KEYS = Object.keys(EMPTY_DEMOGRAPHICS) as (keyof DemographicsFields)[]

const MAX_TEXT = 120

/** Texto corto y limpio, o null si está vacío. */
function cleanText(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
  return t.length > 0 ? t : null
}

/**
 * Convierte lo que llega del formulario en columnas de la tabla Participant.
 * Vacío → null (la pregunta no se contestó). El año de ingreso es Int?.
 */
export function demographicColumns(body: Record<string, unknown>): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {}
  // Solo se tocan los campos que vienen en la petición: un envío parcial
  // (borrador, cliente anterior) no borra lo ya guardado.
  for (const k of DEMOGRAPHIC_KEYS) {
    if (!(k in body) || k === 'universityEntryYear') continue
    out[k] = cleanText(body[k])
  }
  if ('universityEntryYear' in body) {
    const y = Number(body.universityEntryYear)
    out.universityEntryYear = Number.isInteger(y) && y >= 1990 && y <= 2100 ? y : null
  }
  // Coherencia: sin lengua indígena no hay "cuál"; con programa de la lista no hay texto libre.
  if ('speaksIndigenousLanguage' in out && out.speaksIndigenousLanguage !== 'Sí') out.indigenousLanguage = null
  if ('programLevel' in out && out.programLevel !== PROGRAM_LEVELS[3]) out.programOther = null
  return out
}

type P = Partial<Record<keyof DemographicsFields, unknown>> | null | undefined
const s = (v: unknown) => (v == null ? '' : String(v))

/** Encabezados para los CSV (sin acentos). El municipio solo va si includeMunicipality. */
export function demographicHeaders(includeMunicipality: boolean): string[] {
  return [
    'Nivel_programa', 'Programa', 'Area_programa', 'Semestre', 'Daltonismo',
    'Autoadscripcion_indigena', 'Habla_lengua_indigena', 'Lengua_indigena', 'Espanol_primera_lengua',
    ...(includeMunicipality ? ['Municipio_origen'] : []),
    'Estado_origen', 'Localidad_origen_tipo',
    'Tipo_bachillerato', 'Anio_ingreso_universidad',
    'Trabaja_mientras_estudia', 'Cambio_residencia_para_estudiar', 'Primera_generacion_universitaria',
    'Videojuegos_horas_semana', 'Lateralidad', 'Mano_mouse',
  ]
}

export function demographicValues(p: P, includeMunicipality: boolean): string[] {
  const program = s(p?.program) || s(p?.programOther)
  return [
    s(p?.programLevel), program, programArea(s(p?.program)), s(p?.semester), s(p?.colorVision),
    s(p?.indigenousSelfId), s(p?.speaksIndigenousLanguage), s(p?.indigenousLanguage), s(p?.spanishFirstLanguage),
    ...(includeMunicipality ? [s(p?.originMunicipality)] : []),
    s(p?.originState), s(p?.originLocalityType),
    s(p?.highSchoolType), s(p?.universityEntryYear),
    s(p?.worksWhileStudying), s(p?.movedToStudy), s(p?.firstGeneration),
    s(p?.videogameHoursPerWeek), s(p?.handedness), s(p?.mouseHand),
  ]
}

/** Validación de la sección G (solo lo indispensable es obligatorio). */
export function validateDemographics(f: Partial<DemographicsFields>): string | null {
  if (!f.programLevel) return 'Seleccione su nivel de estudios en la UNSIS (o "Otra / Externo")'
  if (f.programLevel === PROGRAM_LEVELS[3]) {
    if (!f.programOther?.trim()) return 'Escriba su carrera o programa'
  } else if (!f.program) {
    return 'Seleccione su carrera o programa'
  }
  if (!f.handedness) return 'Indique si es diestro/a o zurdo/a'
  if (!f.mouseHand) return 'Indique con qué mano usa el mouse'
  if (f.speaksIndigenousLanguage === 'Sí' && !f.indigenousLanguage) return 'Indique qué lengua indígena habla'
  if (f.universityEntryYear) {
    const y = Number(f.universityEntryYear)
    if (!Number.isInteger(y) || y < 1990 || y > new Date().getFullYear() + 1) return 'Año de ingreso no válido'
  }
  return null
}

/**
 * v38: avisos de coherencia entre respuestas. NO bloquean el formulario: solo
 * piden al participante o al investigador que confirmen un dato que no cuadra.
 */
export function demographicWarnings(
  f: Partial<DemographicsFields> & { age?: number | null; education?: string },
  currentYear = new Date().getFullYear()
): string[] {
  const out: string[] = []
  const entry = Number(f.universityEntryYear)
  const sem = Number(f.semester)
  if (Number.isInteger(entry) && entry >= 1990 && Number.isFinite(sem) && sem > 0) {
    // Con dos semestres por año, quien ingresó en `entry` lleva a lo sumo
    // 2·(año actual − entry) + 2 semestres.
    const maxSem = 2 * (currentYear - entry) + 2
    if (sem > maxSem) {
      out.push(`Ingresó en ${entry} y marcó el semestre ${f.semester}: con ese año de ingreso el máximo posible es el ${maxSem}. Revise el año de ingreso o el semestre.`)
    }
  }
  if (Number.isInteger(entry) && f.age != null && entry >= 1990 && f.age - (currentYear - entry) < 16) {
    out.push(`Con ${f.age} años, ingresar a la universidad en ${entry} no es coherente. Revise la edad o el año de ingreso.`)
  }
  const edu = f.education ?? ''
  const lvl = f.programLevel ?? ''
  if ((lvl === 'Maestría' || lvl === 'Doctorado') && (edu === 'Educación básica' || edu === 'Educación media superior')) {
    out.push(`Cursa un posgrado pero su escolaridad ya terminada es «${edu}». Para un posgrado se espera Licenciatura o superior.`)
  }
  if (lvl === 'Licenciatura' && edu === 'Educación básica') {
    out.push('Cursa una licenciatura pero su escolaridad ya terminada es «Educación básica». Se espera al menos Educación media superior.')
  }
  if (lvl === 'Licenciatura' && (edu === 'Licenciatura-Ingeniería' || edu === 'Posgrado')) {
    out.push(`Cursa una licenciatura y su escolaridad ya terminada es «${edu}». Si es una segunda carrera, está bien; si no, corrija la escolaridad en la Sección A.`)
  }
  return out
}
