'use client'

// Monitor de detección ocular para el investigador.
//
// Ventana INDEPENDIENTE (se abre con window.open desde la pantalla de
// calibración) pensada para arrastrarse a otro monitor. Se conecta por su
// cuenta al mismo gazepoint-bridge local (127.0.0.1) que usa el
// experimento: el bridge reparte cada muestra a todos los clientes, así que
// no abre otra conexión con Gazepoint Control ni altera la sesión.
//
// SOLO LECTURA: nunca envía comandos al bridge, así que no puede interferir
// con la calibración ni con la captura. No guarda nada.

import { useCallback, useEffect, useRef, useState } from 'react'
import { TrackingQualityMonitor, type QualitySnapshot, type QualityState } from '@/lib/trackingQuality'

const DEFAULT_BRIDGE = 'ws://127.0.0.1:4243'
// Fuentes del sistema: la ventana debe verse bien aunque no haya red (las
// fuentes de Google que usa el resto de la app pueden no estar disponibles).
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace'
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'
const STALE_MS = 1500
const RETRY_MS = 2000

type Link = 'connecting' | 'open' | 'closed'

const COLORS: Record<QualityState | 'nodata', { bg: string; ring: string; label: string; text: string }> = {
  green: { bg: '#16a34a', ring: '#22c55e', label: 'DETECCIÓN BUENA', text: 'Los dos ojos se están detectando bien.' },
  amber: { bg: '#d97706', ring: '#f59e0b', label: 'DETECCIÓN PARCIAL', text: 'Se pierde la detección por momentos. Revisa postura y distancia.' },
  red: { bg: '#dc2626', ring: '#ef4444', label: 'OJO NO DETECTADO', text: 'Se está perdiendo el ojo. Pide al participante que recoloque la cabeza.' },
  idle: { bg: '#525252', ring: '#737373', label: 'ESPERANDO MUESTRAS', text: 'Acumulando datos…' },
  nodata: { bg: '#525252', ring: '#737373', label: 'SIN DATOS', text: '' },
}

function resolveBridgeUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_BRIDGE
  const raw = new URLSearchParams(window.location.search).get('bridge')
  // Solo esquemas ws/wss: la ventana es de solo lectura, pero no tiene por
  // qué conectarse a nada que no sea un WebSocket.
  if (raw && /^wss?:\/\//i.test(raw)) return raw
  return DEFAULT_BRIDGE
}

export default function MonitorPage() {
  const monitorRef = useRef(new TrackingQualityMonitor())
  const lastSampleAtRef = useRef(0)
  const simulatedRef = useRef(false)
  const [link, setLink] = useState<Link>('connecting')
  const [trackerConnected, setTrackerConnected] = useState<boolean | null>(null)
  const [snap, setSnap] = useState<QualitySnapshot | null>(null)
  const [stale, setStale] = useState(true)
  const [simulated, setSimulated] = useState(false)
  const [bridgeUrl] = useState(resolveBridgeUrl)

  useEffect(() => {
    let ws: WebSocket | null = null
    let retry: ReturnType<typeof setTimeout> | null = null
    let disposed = false

    const connect = () => {
      if (disposed) return
      setLink('connecting')
      try {
        ws = new WebSocket(bridgeUrl)
      } catch {
        setLink('closed')
        retry = setTimeout(connect, RETRY_MS)
        return
      }
      ws.onopen = () => setLink('open')
      ws.onclose = () => {
        setLink('closed')
        if (!disposed) retry = setTimeout(connect, RETRY_MS)
      }
      ws.onerror = () => ws?.close()
      ws.onmessage = (ev) => {
        let msg: { type?: string; connected?: boolean; mock?: boolean; simulated?: boolean } & Record<string, unknown>
        try {
          msg = JSON.parse(ev.data)
        } catch {
          return
        }
        if (msg.type === 'status') {
          setTrackerConnected(!!msg.connected)
          if (msg.mock) simulatedRef.current = true
          return
        }
        if (msg.type === 'sample') {
          lastSampleAtRef.current = performance.now()
          if (msg.simulated) simulatedRef.current = true
          monitorRef.current.push(msg as unknown as Parameters<TrackingQualityMonitor['push']>[0])
        }
      }
    }
    connect()

    // La interfaz se refresca ~5 veces por segundo, no con cada muestra (60 Hz).
    const tick = setInterval(() => {
      setSnap(monitorRef.current.snapshot())
      setStale(performance.now() - lastSampleAtRef.current > STALE_MS)
      setSimulated(simulatedRef.current)
    }, 200)

    return () => {
      disposed = true
      if (retry) clearTimeout(retry)
      clearInterval(tick)
      if (ws) {
        ws.onclose = null
        ws.close()
      }
    }
  }, [bridgeUrl])

  const hasData = !stale && snap != null
  const key: QualityState | 'nodata' = hasData ? snap.state : 'nodata'
  const c = COLORS[key]

  let message = c.text
  if (hasData && snap.currentLossMs > 500) {
    message = `${(snap.currentLossMs / 1000).toFixed(1)} s sin detectar el ojo. ${c.text}`
  }
  if (!hasData) {
    if (link !== 'open') message = 'Sin conexión con gazepoint-bridge. Reintentando…'
    else if (trackerConnected === false) message = 'Bridge conectado, pero Gazepoint Control no está enviando datos.'
    else message = 'Bridge conectado, esperando muestras del eye tracker…'
  }

  useEffect(() => {
    document.title = `${key === 'nodata' ? '○' : '●'} ${c.label} — Monitor ocular`
  }, [key, c.label])

  const resetCounters = useCallback(() => {
    monitorRef.current.reset()
    setSnap(monitorRef.current.snapshot())
  }, [])

  return (
    <main
      className="min-h-screen w-full flex flex-col items-center justify-center gap-3 p-4 select-none"
      style={{ background: '#0a0a0a', color: '#fafafa', fontFamily: SANS }}
    >
      <div
        role="status"
        aria-live="polite"
        aria-label={c.label}
        className="rounded-full flex items-center justify-center transition-colors duration-300"
        style={{
          width: 'min(46vmin, 220px)',
          height: 'min(46vmin, 220px)',
          background: c.bg,
          boxShadow: `0 0 0 6px ${c.ring}55`,
        }}
      >
        {hasData && (
          <span className="font-semibold" style={{ fontFamily: MONO, fontSize: 'min(10vmin, 44px)' }}>
            {Math.round(snap.detectionPct)}%
          </span>
        )}
      </div>

      <p className="font-semibold tracking-wide text-center" style={{ fontSize: 'clamp(12px, 3.6vmin, 18px)' }}>
        {c.label}
      </p>
      <p className="text-center text-neutral-400 max-w-[28ch]" style={{ fontSize: 'clamp(10px, 2.6vmin, 13px)' }}>
        {message}
      </p>

      {hasData && (
        <dl
          className="grid grid-cols-3 gap-x-4 gap-y-0 text-center text-neutral-400"
          style={{ fontSize: 'clamp(9px, 2.3vmin, 12px)' }}
        >
          <div>
            <dt>Mirada válida</dt>
            <dd className="text-neutral-200" style={{ fontFamily: MONO }}>{Math.round(snap.gazeValidPct)}%</dd>
          </div>
          <div>
            <dt>Pérdidas</dt>
            <dd className="text-neutral-200" style={{ fontFamily: MONO }}>{snap.lossCount}</dd>
          </div>
          <div>
            <dt>Parpadeos/min</dt>
            <dd className="text-neutral-200" style={{ fontFamily: MONO }}>{snap.blinkRatePerMin || '—'}</dd>
          </div>
        </dl>
      )}

      <div className="flex items-center gap-2 text-neutral-500" style={{ fontSize: 'clamp(9px, 2.2vmin, 11px)' }}>
        {simulated && <span className="rounded border border-amber-500/60 text-amber-400 px-1">SIMULADO</span>}
        <button
          type="button"
          onClick={resetCounters}
          className="underline underline-offset-2 hover:text-neutral-300"
        >
          reiniciar contadores
        </button>
      </div>
    </main>
  )
}
