'use client'

import type { InterferenceSummary, InterferenceContrast } from '@/lib/stroopMetrics'

// v35: panel de interferencia compartido por el reporte del participante y el
// del administrador. Muestra los DOS contrastes limpios (misma tarea con y sin
// conflicto, mismo formato de respuesta) y deja el bloque COLOR fuera, porque
// sus opciones son etiquetas de texto y no cuadros de color.

const signed = (n: number, digits = 0) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`

function ContrastCard({
  title,
  subtitle,
  contrast,
  compact,
}: {
  title: string
  subtitle: string
  contrast: InterferenceContrast | null
  compact: boolean
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 flex-1 min-w-[220px]">
      <p className="text-sm font-semibold text-neutral-700">{title}</p>
      <p className="text-xs text-neutral-400 mb-2">{subtitle}</p>
      {contrast ? (
        <>
          <div className="flex items-baseline gap-3">
            <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-bold text-emerald-600`}>
              {signed(contrast.ms)} ms
            </span>
            <span className="text-base font-semibold text-amber-600">{signed(contrast.pct, 1)}%</span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            {contrast.conflictRt.toFixed(0)} ms con conflicto · {contrast.baselineRt.toFixed(0)} ms sin conflicto
          </p>
        </>
      ) : (
        <p className="text-sm text-neutral-400">No disponible (falta alguna de las dos pruebas).</p>
      )}
    </div>
  )
}

export function InterferencePanel({
  interference,
  accuracyCost,
  compact = false,
}: {
  interference: InterferenceSummary
  accuracyCost: number
  compact?: boolean
}) {
  const it = interference
  const refName =
    it.primary === 'STROOP'
      ? 'las pruebas STROOP (nombrar la tinta) fueron más lentas que NEUTRAL'
      : it.primary === 'REVERSE'
        ? 'las pruebas REVERSE_STROOP (leer la palabra) fueron más lentas que WORD'
        : 'los ensayos incongruentes fueron más lentos que los congruentes'
  const refNameFaster =
    it.primary === 'STROOP'
      ? 'las pruebas STROOP fueron más rápidas que NEUTRAL'
      : it.primary === 'REVERSE'
        ? 'las pruebas REVERSE_STROOP fueron más rápidas que WORD'
        : 'los ensayos incongruentes fueron más rápidos que los congruentes'

  return (
    <div className="space-y-4">
      <p className={`${compact ? 'text-xs' : 'text-sm'} text-neutral-500`}>
        Interferencia = RT con conflicto − RT sin conflicto en la misma tarea (solo ensayos correctos). El bloque COLOR
        no entra: sus opciones son etiquetas de texto, un formato de respuesta distinto.
      </p>

      {it.primary === 'LEGACY' ? (
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <span className="text-3xl font-bold text-emerald-600">{signed(it.valueMs)} ms</span>
          <p className="text-xs text-neutral-400 mt-1">
            Índice incongruente − congruente (no hay bloques NEUTRAL/STROOP para los contrastes limpios)
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <ContrastCard
            title="Interferencia Stroop"
            subtitle="STROOP − NEUTRAL (nombrar la tinta)"
            contrast={it.stroop}
            compact={compact}
          />
          <ContrastCard
            title="Interferencia inversa"
            subtitle="REVERSE_STROOP − WORD (leer la palabra)"
            contrast={it.reverse}
            compact={compact}
          />
          <div className="rounded-lg border border-neutral-200 bg-white p-4 flex-1 min-w-[160px]">
            <p className="text-sm font-semibold text-neutral-700">Costo de precisión</p>
            <p className="text-xs text-neutral-400 mb-2">congruentes − incongruentes</p>
            <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-bold text-cyan-600`}>
              {signed(accuracyCost, 1)} pp
            </span>
          </div>
        </div>
      )}

      {it.valueMs > 0 ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm text-emerald-700">
          <span className="font-semibold">Efecto Stroop esperado.</span>{' '}
          {refName.charAt(0).toUpperCase() + refName.slice(1)}, lo que indica interferencia y es consistente con la
          literatura.
        </div>
      ) : it.valueMs === 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-700">
          <span className="font-semibold">Sin interferencia detectada.</span> No se observó diferencia entre
          condiciones. Puede deberse a la práctica o a características individuales del participante.
        </div>
      ) : (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-sm text-rose-700">
          <span className="font-semibold">Patrón atípico.</span>{' '}
          {refNameFaster.charAt(0).toUpperCase() + refNameFaster.slice(1)}. Verificar la calidad de los datos y el
          cumplimiento de instrucciones.
        </div>
      )}
    </div>
  )
}
