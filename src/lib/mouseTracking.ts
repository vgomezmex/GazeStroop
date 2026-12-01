// ============================================================
// Movimiento del mouse por ensayo (v35).
//
// POR QUÉ: la respuesta es un clic de mouse, así que RT = tiempo de decidir +
// tiempo de mover el cursor. El cursor parte de donde quedó el clic anterior
// y la respuesta correcta siempre cambia de cuadrante, de modo que la
// distancia a recorrer varía entre ensayos y agrega varianza del mismo orden
// que el efecto Stroop. Registrando la trayectoria se puede separar:
//   - iniciación  = desde que aparece el estímulo hasta que el cursor empieza
//                   a moverse (lo más cercano al procesamiento Stroop);
//   - movimiento  = desde que empieza a moverse hasta el clic.
// y se guarda la distancia al objetivo para ajustarla estadísticamente.
//
// No cambia nada de lo que ve o hace el participante: solo escucha eventos
// del puntero en segundo plano.
// ============================================================

/** Punto de la trayectoria: [ms desde el estímulo, x, y] (px de ventana). */
export type MousePoint = [number, number, number]

export interface MouseSummary {
  /** Posición del cursor cuando apareció el estímulo (px de ventana). */
  startX: number | null
  startY: number | null
  /** Centro de la opción elegida y de la opción correcta (px de ventana). */
  clickedX: number | null
  clickedY: number | null
  correctX: number | null
  correctY: number | null
  /** Distancia en línea recta inicio → opción elegida / → opción correcta. */
  distanceToClickedPx: number | null
  distanceToCorrectPx: number | null
  /** ms desde el estímulo hasta el primer movimiento (null si no se movió). */
  initiationMs: number | null
  /** ms desde el primer movimiento hasta el clic (null si no se movió). */
  movementMs: number | null
  /** Longitud recorrida por el cursor (px). */
  pathLengthPx: number | null
  pointCount: number
  viewportW: number
  viewportH: number
  /**
   * v36: movimiento del cursor en los 100 ms ANTES del estímulo. Si el cursor
   * ya se movía al aparecer el estímulo, la iniciación sale cercana a 0 y no
   * separa decisión de movimiento: esos ensayos se marcan para poder excluirlos
   * del análisis de iniciación. null = no se pudo saber (aún no se había
   * movido el mouse en toda la sesión).
   */
  preOnsetSpeedPxS: number | null
  movingAtOnset: boolean | null
}

export interface PreOnsetMotion {
  speedPxS: number | null
  moving: boolean | null
}

/** Un desplazamiento menor que esto se considera temblor, no inicio del movimiento. */
export const MOVE_THRESHOLD_PX = 4
/** Tope de puntos por ensayo (seguridad de memoria/almacenamiento). */
export const MAX_POINTS_PER_TRIAL = 800

// Última posición conocida del cursor, compartida entre ensayos (cada ensayo
// monta un componente nuevo, pero el cursor es el mismo). Solo existe en el
// navegador.
let lastPointer: { x: number; y: number } | null = null
export function setLastPointer(x: number, y: number) {
  lastPointer = { x, y }
}
export function getLastPointer(): { x: number; y: number } | null {
  return lastPointer
}

// v36: historial corto de movimientos [timeStamp, x, y] (últimos ~300 ms) para
// saber si el cursor ya se movía cuando apareció el estímulo.
const RECENT_WINDOW_MS = 300
const recentPointer: Array<[number, number, number]> = []
function pushRecent(t: number, x: number, y: number) {
  recentPointer.push([t, x, y])
  while (recentPointer.length > 1 && recentPointer[0][0] < t - RECENT_WINDOW_MS) recentPointer.shift()
}
export function getRecentPointer(): Array<[number, number, number]> {
  return recentPointer.slice()
}

// Seguimiento global y pasivo: así la posición inicial de cada ensayo es la
// real aunque el participante haya movido el mouse entre ensayos (cuando
// TrialScreen no está montada). Se instala una sola vez, solo en el navegador.
if (typeof window !== 'undefined' && !(window as unknown as { __stroopPointerTracker?: boolean }).__stroopPointerTracker) {
  ;(window as unknown as { __stroopPointerTracker?: boolean }).__stroopPointerTracker = true
  window.addEventListener(
    'pointermove',
    (e) => {
      setLastPointer(e.clientX, e.clientY)
      pushRecent(e.timeStamp, e.clientX, e.clientY)
    },
    { passive: true }
  )
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay)
const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * v36: ¿se estaba moviendo el cursor justo antes del estímulo? Función pura.
 *
 * @param recent     Historial [timeStamp, x, y] ordenado en el tiempo.
 * @param onsetTs    Momento del estímulo (misma escala que los timeStamp).
 * @param known      false si todavía no se ha visto ningún movimiento del
 *                   mouse en la sesión (no se puede saber).
 * @param windowMs   Ventana previa al estímulo (por defecto 100 ms).
 */
export function preOnsetMotion(
  recent: Array<[number, number, number]>,
  onsetTs: number,
  known: boolean,
  windowMs = 100
): PreOnsetMotion {
  if (!known) return { speedPxS: null, moving: null }
  const from = onsetTs - windowMs
  const inWindow = recent.filter((p) => p[0] >= from && p[0] <= onsetTs)
  // Punto de anclaje: el último movimiento anterior a la ventana, para medir
  // también el primer tramo dentro de ella.
  const before = recent.filter((p) => p[0] < from)
  const anchor = before.length > 0 ? [before[before.length - 1]] : []
  const pts = [...anchor, ...inWindow]
  let path = 0
  for (let i = 1; i < pts.length; i++) path += dist(pts[i - 1][1], pts[i - 1][2], pts[i][1], pts[i][2])
  return { speedPxS: Math.round(path / (windowMs / 1000)), moving: path >= MOVE_THRESHOLD_PX }
}

/**
 * Resume la trayectoria de un ensayo. Función pura (se prueba sin navegador).
 *
 * @param points      Trayectoria [t, x, y], t en ms desde el estímulo.
 * @param start       Posición del cursor al aparecer el estímulo (null si aún
 *                    no se había movido el mouse en toda la sesión: se usa el
 *                    primer punto).
 * @param responseMs  Momento del clic (ms desde el estímulo) = RT.
 * @param clicked     Centro de la opción elegida.
 * @param correct     Centro de la opción correcta.
 */
export function summarizeMouse(
  points: MousePoint[],
  start: { x: number; y: number } | null,
  responseMs: number,
  clicked: { x: number; y: number } | null,
  correct: { x: number; y: number } | null,
  viewport: { w: number; h: number },
  preOnset?: PreOnsetMotion
): MouseSummary {
  const origin = start ?? (points.length > 0 ? { x: points[0][1], y: points[0][2] } : null)

  let initiationMs: number | null = null
  let movementMs: number | null = null
  let pathLengthPx: number | null = null

  if (origin && points.length > 0) {
    // Primer punto que se aleja del origen más que el umbral.
    const first = points.find((p) => dist(origin.x, origin.y, p[1], p[2]) >= MOVE_THRESHOLD_PX)
    if (first) {
      initiationMs = round1(Math.max(0, first[0]))
      movementMs = round1(Math.max(0, responseMs - first[0]))
    }
    let len = dist(origin.x, origin.y, points[0][1], points[0][2])
    for (let i = 1; i < points.length; i++) {
      len += dist(points[i - 1][1], points[i - 1][2], points[i][1], points[i][2])
    }
    pathLengthPx = Math.round(len)
  }

  return {
    startX: origin ? Math.round(origin.x) : null,
    startY: origin ? Math.round(origin.y) : null,
    clickedX: clicked ? Math.round(clicked.x) : null,
    clickedY: clicked ? Math.round(clicked.y) : null,
    correctX: correct ? Math.round(correct.x) : null,
    correctY: correct ? Math.round(correct.y) : null,
    distanceToClickedPx: origin && clicked ? Math.round(dist(origin.x, origin.y, clicked.x, clicked.y)) : null,
    distanceToCorrectPx: origin && correct ? Math.round(dist(origin.x, origin.y, correct.x, correct.y)) : null,
    initiationMs,
    movementMs,
    pathLengthPx,
    pointCount: points.length,
    viewportW: viewport.w,
    viewportH: viewport.h,
    preOnsetSpeedPxS: preOnset?.speedPxS ?? null,
    movingAtOnset: preOnset?.moving ?? null,
  }
}
