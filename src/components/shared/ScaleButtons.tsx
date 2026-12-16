'use client'

import { useRef } from 'react'

// ============================================================
// Escala por casillas (v39): reemplaza a los deslizadores. El participante
// toca/hace clic en un número. NO hay valor preseleccionado: mientras no
// elija, `value` es null (un deslizador arrancaba en 5 o 50 y una pregunta sin
// tocar quedaba registrada como respuesta).
// ============================================================

interface ScaleButtonsProps {
  value: number | null
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  lowLabel?: string
  highLabel?: string
  ariaLabel: string
  /** Color del resaltado de la casilla elegida. */
  accent?: 'amber' | 'emerald'
}

export default function ScaleButtons({
  value,
  onChange,
  min = 0,
  max = 10,
  step = 1,
  lowLabel,
  highLabel,
  ariaLabel,
  accent = 'amber',
}: ScaleButtonsProps) {
  const values: number[] = []
  for (let v = min; v <= max; v += step) values.push(v)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const many = values.length > 11

  const selectedClass =
    accent === 'emerald'
      ? 'bg-emerald-600 border-emerald-600 text-white'
      : 'bg-amber-600 border-amber-600 text-white'

  const move = (from: number, delta: number) => {
    const next = Math.min(values.length - 1, Math.max(0, from + delta))
    onChange(values[next])
    refs.current[next]?.focus()
  }

  return (
    <div className="space-y-1.5">
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${many ? '2.1rem' : '2.6rem'}, 1fr))` }}
      >
        {values.map((v, i) => {
          const selected = value === v
          // Con nada elegido, la primera casilla es la que recibe el Tab.
          const tabbable = selected || (value === null && i === 0)
          return (
            <button
              key={v}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={tabbable ? 0 : -1}
              onClick={() => onChange(v)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  move(value === null ? -1 : i, 1)
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault()
                  move(i, -1)
                }
              }}
              className={`h-11 rounded-md border text-sm font-semibold tabular-nums cursor-pointer select-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-neutral-500 ${
                selected
                  ? selectedClass
                  : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-100 hover:border-neutral-400'
              } ${many ? 'text-xs' : ''}`}
            >
              {v}
            </button>
          )
        })}
      </div>
      {(lowLabel || highLabel) && (
        <div className="flex justify-between text-xs text-neutral-400">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>
      )}
    </div>
  )
}
