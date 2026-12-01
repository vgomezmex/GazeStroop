// Tamaño del área donde se colocan las 4 opciones de respuesta (2×2, una por
// esquina). Más ancho/alto = más separación entre opciones = el puntero
// recorre más distancia (pedido del Dr. Jarillo, v30).
//
// Antes: ancho máximo 448 px (max-w-md) y alto mínimo 24vh. Ahora los
// valores salen de la configuración, y cada sesión guarda los que se usaron
// (Session.optionAreaWidthPx / optionAreaHeightVh) para que cada CSV diga con
// qué diseño se grabó.
import type { CSSProperties } from 'react'

export const OPTION_AREA_DEFAULT_WIDTH_PX = 770
export const OPTION_AREA_DEFAULT_HEIGHT_VH = 34

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)

export function optionAreaStyles(config: {
  optionAreaMaxWidthPx?: number
  optionAreaHeightVh?: number
}): { outer: CSSProperties; inner: CSSProperties } {
  // Límites de seguridad: un valor mal escrito en la configuración no debe
  // dejar las opciones fuera de la pantalla ni amontonadas.
  const w = clamp(config.optionAreaMaxWidthPx || OPTION_AREA_DEFAULT_WIDTH_PX, 300, 1400)
  const h = clamp(config.optionAreaHeightVh || OPTION_AREA_DEFAULT_HEIGHT_VH, 15, 60)
  return { outer: { maxWidth: `${w}px` }, inner: { minHeight: `${h}vh` } }
}
