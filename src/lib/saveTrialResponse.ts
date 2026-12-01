// Guardado de la respuesta de un ensayo en el momento en que ocurre (v36).
// Segundo plano: nunca bloquea ni muestra nada al participante. Reintenta con
// espera creciente; si aun así falla, el envío final de la sesión
// (/api/session/complete) vuelve a guardar todos los ensayos.

export interface TrialResponsePayload {
  trialId: string
  sessionId: string
  participantResponse: string | null
  responseRoiPosition: string | null
  reactionTimeMs: number | null
  accuracy: 'correct' | 'incorrect' | 'omission'
  isOmission: boolean
  mouse?: unknown
  mousePoints?: unknown
}

const RETRY_DELAYS_MS = [400, 1500, 4000]

export async function saveTrialResponse(payload: TrialResponsePayload): Promise<boolean> {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const res = await fetch('/api/trial/response', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        // Sigue vivo aunque la pestaña se cierre justo después de responder.
        keepalive: true,
      })
      if (res.ok) return true
      // 4xx = la petición está mal o el ensayo no existe: reintentar no ayuda.
      if (res.status >= 400 && res.status < 500) return false
    } catch {
      // Red caída o servidor ocupado: se reintenta.
    }
    if (attempt < RETRY_DELAYS_MS.length) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]))
    }
  }
  return false
}
