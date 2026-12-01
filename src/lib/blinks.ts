// ============================================================
// Detección de parpadeos y pérdidas de detección ocular, derivada de las
// muestras crudas (no de BKID/BKDUR de Gazepoint).
//
// BUG #7 (observación de campo, Dr. Jarillo, confirmada con datos reales):
// Gazepoint reporta ~15 parpadeos/min (BKPMIN), pero en el export de un
// participante real (P-7497-537, 8.7 min de datos) BKDUR>0 aparece en UNA
// sola muestra repetida (un único parpadeo de 0.739 s mantenido durante 65
// muestras) y ninguna de las ~123 pérdidas simultáneas de ambos ojos
// (LPV=0 y RPV=0, mediana ~200 ms, ~14/min) coincide con BKDUR>0. Es decir,
// BKDUR no sirve como fuente de eventos individuales.
//
// Definición operativa usada aquí (ajustable, ver BlinkOptions):
//   - Episodio = racha de muestras consecutivas con AMBOS ojos sin detectar
//     a nivel de píxel (lpv=false y rpv=false).
//   - Parpadeo: duración entre minMs y maxMs (por defecto 50–500 ms).
//   - Pérdida de detección: duración > maxMs (el ojo dejó de verse más
//     tiempo del que dura un parpadeo: cabeza fuera de rango, mirada fuera
//     de pantalla, etc.).
//   - Ruido: duración < minMs (1–2 muestras sueltas): se ignora.
//   - Censurado: el episodio toca el inicio o el final de un segmento de
//     captura continuo (el tracker no se capturaba fuera del ensayo, así
//     que no se sabe cuánto duró realmente): no cuenta como parpadeo ni
//     como pérdida, pero se reporta aparte.
//
// LIMITACIÓN: solo se pueden ver parpadeos que ocurren mientras se captura
// (ensayos y línea base). Los que caen entre ensayos no existen en los datos.
// ============================================================

export interface BlinkSample {
  /** Segundos (TIME del tracker). */
  timestamp: number;
  trialId: string | null;
  phase: string;
  lpv: boolean;
  rpv: boolean;
}

export interface BlinkOptions {
  minMs: number;
  maxMs: number;
  /** Hueco entre muestras consecutivas (ms) a partir del cual se considera que la captura se interrumpió. */
  segmentGapMs: number;
}

export const DEFAULT_BLINK_OPTIONS: BlinkOptions = { minMs: 50, maxMs: 500, segmentGapMs: 100 };

export type EpisodeKind = 'blink' | 'tracking_loss';

export interface BlinkEvent {
  kind: EpisodeKind;
  trialId: string | null;
  phase: string;
  /** Segundos (misma escala que BlinkSample.timestamp). */
  startTimestamp: number;
  durationMs: number;
}

export interface BlinkMetrics {
  events: BlinkEvent[];
  blinkCount: number;
  blinkRatePerMin: number;
  blinkMeanDurationMs: number;
  trackingLossCount: number;
  trackingLossTotalMs: number;
  censoredCount: number;
  /** Tiempo total observado (suma de segmentos continuos), en segundos. */
  observedSeconds: number;
}

export function detectBlinks(
  samplesInput: BlinkSample[],
  options: BlinkOptions = DEFAULT_BLINK_OPTIONS
): BlinkMetrics {
  const samples = [...samplesInput].sort((a, b) => a.timestamp - b.timestamp);
  const events: BlinkEvent[] = [];
  let censoredCount = 0;
  let observedSeconds = 0;

  // 1) Partir en segmentos continuos (mismo trialId/phase, sin huecos grandes).
  const segments: BlinkSample[][] = [];
  let current: BlinkSample[] = [];
  for (const s of samples) {
    const prev = current[current.length - 1];
    const breaks =
      prev !== undefined &&
      (s.trialId !== prev.trialId ||
        s.phase !== prev.phase ||
        (s.timestamp - prev.timestamp) * 1000 > options.segmentGapMs);
    if (breaks) {
      segments.push(current);
      current = [];
    }
    current.push(s);
  }
  if (current.length > 0) segments.push(current);

  // 2) Episodios dentro de cada segmento.
  for (const seg of segments) {
    if (seg.length < 2) continue;
    const dt = (seg[seg.length - 1].timestamp - seg[0].timestamp) / (seg.length - 1);
    observedSeconds += seg[seg.length - 1].timestamp - seg[0].timestamp + dt;

    let i = 0;
    while (i < seg.length) {
      if (seg[i].lpv || seg[i].rpv) {
        i++;
        continue;
      }
      let j = i;
      while (j < seg.length && !seg[j].lpv && !seg[j].rpv) j++;
      // Racha de i a j-1 (ambos ojos sin detectar).
      const touchesStart = i === 0;
      const touchesEnd = j === seg.length;
      const durationMs =
        (touchesEnd
          ? seg[j - 1].timestamp - seg[i].timestamp + dt
          : seg[j].timestamp - seg[i].timestamp) * 1000;

      if (touchesStart || touchesEnd) {
        censoredCount++;
      } else if (durationMs >= options.minMs) {
        events.push({
          kind: durationMs <= options.maxMs ? 'blink' : 'tracking_loss',
          trialId: seg[i].trialId,
          phase: seg[i].phase,
          startTimestamp: seg[i].timestamp,
          durationMs: Math.round(durationMs * 10) / 10,
        });
      }
      i = j;
    }
  }

  const blinks = events.filter((e) => e.kind === 'blink');
  const losses = events.filter((e) => e.kind === 'tracking_loss');
  const round1 = (n: number) => Math.round(n * 10) / 10;

  return {
    events,
    blinkCount: blinks.length,
    blinkRatePerMin: observedSeconds > 0 ? round1((blinks.length / observedSeconds) * 60) : 0,
    blinkMeanDurationMs:
      blinks.length > 0 ? round1(blinks.reduce((a, e) => a + e.durationMs, 0) / blinks.length) : 0,
    trackingLossCount: losses.length,
    trackingLossTotalMs: round1(losses.reduce((a, e) => a + e.durationMs, 0)),
    censoredCount,
    observedSeconds: round1(observedSeconds),
  };
}
