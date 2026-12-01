// Columnas del movimiento del mouse de un Trial a partir del resumen y la
// trayectoria que manda el cliente (ver src/lib/mouseTracking.ts). Compartido
// por /api/trial/response (guardado en el momento) y /api/session/complete
// (conciliación al final). Todo se valida: un valor mal formado se guarda null.

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)

export function mouseColumns(mouse: unknown, points: unknown) {
  const m = (mouse && typeof mouse === 'object' ? mouse : {}) as Record<string, unknown>
  let trajectory: string | null = null
  if (Array.isArray(points) && points.length > 0) {
    const clean = points
      .filter(
        (p): p is [number, number, number] =>
          Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x))
      )
      .slice(0, 800)
    if (clean.length > 0) trajectory = JSON.stringify(clean)
  }
  return {
    mouseStartX: num(m.startX), mouseStartY: num(m.startY),
    mouseClickedX: num(m.clickedX), mouseClickedY: num(m.clickedY),
    mouseCorrectX: num(m.correctX), mouseCorrectY: num(m.correctY),
    mouseDistanceClickedPx: num(m.distanceToClickedPx), mouseDistanceCorrectPx: num(m.distanceToCorrectPx),
    mouseInitiationMs: num(m.initiationMs), mouseMovementMs: num(m.movementMs),
    mousePathLengthPx: num(m.pathLengthPx), mousePointCount: int(m.pointCount),
    mouseViewportW: int(m.viewportW), mouseViewportH: int(m.viewportH),
    mousePreOnsetSpeedPxS: num(m.preOnsetSpeedPxS),
    mouseMovingAtOnset: typeof m.movingAtOnset === 'boolean' ? m.movingAtOnset : null,
    mouseTrajectory: trajectory,
  }
}
