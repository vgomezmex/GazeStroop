// ============================================================
// Calidad de detección ocular en TIEMPO REAL (semáforo del investigador).
//
// Misma definición operativa que src/lib/blinks.ts (que se usa al exportar):
//   - "detectado" = al menos un ojo visto a nivel de píxel (LPV o RPV).
//     NO se usa LPMMV/RPMMV: se queda "válido" aunque el ojo no se vea
//     (bug #1).
//   - Una racha de muestras sin ambos ojos que dura 50–500 ms es un
//     PARPADEO y no cuenta como pérdida de detección; solo cuentan las que
//     superan 500 ms (o las que van más de 500 ms y siguen en curso).
//
// Umbrales aprobados (porcentaje de muestras detectadas en la ventana
// móvil de 2 s, ya sin parpadeos): verde >= 85, ámbar 60–85, rojo < 60.
// Con histéresis de 3 puntos para que el color no parpadee en el borde.
// ============================================================

export type QualityState = 'idle' | 'green' | 'amber' | 'red';

export interface QualitySampleInput {
  /** Segundos (TIME del tracker). */
  timestamp: number | null;
  lpv?: boolean;
  rpv?: boolean;
  fpogValid?: boolean;
}

export interface QualityOptions {
  windowMs: number;
  blinkMinMs: number;
  blinkMaxMs: number;
  greenMin: number;
  amberMin: number;
  hysteresis: number;
  /** Con menos de esto de ventana llena se muestra 'idle' (aún no hay base). */
  minFillMs: number;
  /** Hueco entre muestras a partir del cual se descarta la racha en curso. */
  gapMs: number;
}

export const DEFAULT_QUALITY_OPTIONS: QualityOptions = {
  windowMs: 2000,
  blinkMinMs: 50,
  blinkMaxMs: 500,
  greenMin: 85,
  amberMin: 60,
  hysteresis: 3,
  minFillMs: 500,
  gapMs: 200,
};

export interface QualitySnapshot {
  state: QualityState;
  /** % de muestras detectadas en la ventana, excluyendo parpadeos. */
  detectionPct: number;
  /** % de muestras con mirada válida (FPOGV) en la ventana. */
  gazeValidPct: number;
  /** Parpadeos y pérdidas acumulados desde que se creó el monitor. */
  blinkCount: number;
  lossCount: number;
  lossTotalMs: number;
  blinkRatePerMin: number;
  /** ms que lleva la racha sin detección actual (0 si se está detectando). */
  currentLossMs: number;
}

interface Entry {
  t: number;
  detected: boolean;
  gazeValid: boolean;
  /** true cuando la racha a la que pertenece terminó siendo un parpadeo. */
  excluded: boolean;
  runId: number;
}

export class TrackingQualityMonitor {
  private opts: QualityOptions;
  private window: Entry[] = [];
  private runSamples: Entry[] = [];
  private runStart: number | null = null;
  private runId = 0;
  private prevT: number | null = null;
  private firstT: number | null = null;
  private state: QualityState = 'idle';

  private blinkCount = 0;
  private lossCount = 0;
  private lossTotalMs = 0;

  constructor(options: Partial<QualityOptions> = {}) {
    this.opts = { ...DEFAULT_QUALITY_OPTIONS, ...options };
  }

  reset() {
    this.window = [];
    this.runSamples = [];
    this.runStart = null;
    this.prevT = null;
    this.firstT = null;
    this.state = 'idle';
    this.blinkCount = 0;
    this.lossCount = 0;
    this.lossTotalMs = 0;
  }

  push(sample: QualitySampleInput) {
    const t = sample.timestamp;
    if (t == null || !Number.isFinite(t)) return;

    // Hueco grande (bridge reiniciado, pausa): la racha en curso no se
    // puede medir bien, se descarta sin contarla como parpadeo ni pérdida.
    if (this.prevT != null && (t - this.prevT) * 1000 > this.opts.gapMs) {
      this.runStart = null;
      this.runSamples = [];
      this.runId++;
    }
    // Reloj del tracker que retrocede (reinicio de Gazepoint): empezar de cero.
    if (this.prevT != null && t < this.prevT) {
      const { blinkCount, lossCount, lossTotalMs } = this;
      this.reset();
      this.blinkCount = blinkCount;
      this.lossCount = lossCount;
      this.lossTotalMs = lossTotalMs;
    }
    this.prevT = t;
    if (this.firstT == null) this.firstT = t;

    const detected = !!(sample.lpv || sample.rpv);
    const entry: Entry = {
      t,
      detected,
      gazeValid: sample.fpogValid !== false,
      excluded: false,
      runId: this.runId,
    };

    if (!detected) {
      if (this.runStart == null) {
        this.runStart = t;
        this.runId++;
        this.runSamples = [];
        entry.runId = this.runId;
      }
      this.runSamples.push(entry);
    } else if (this.runStart != null) {
      const durMs = (t - this.runStart) * 1000;
      if (durMs >= this.opts.blinkMinMs && durMs <= this.opts.blinkMaxMs) {
        this.blinkCount++;
        for (const e of this.runSamples) e.excluded = true;
      } else if (durMs > this.opts.blinkMaxMs) {
        this.lossCount++;
        this.lossTotalMs += durMs;
      } else {
        // < blinkMinMs: 1–2 muestras sueltas, ruido: no cuentan contra la calidad.
        for (const e of this.runSamples) e.excluded = true;
      }
      this.runStart = null;
      this.runSamples = [];
    }

    this.window.push(entry);
    const cutoff = t - this.opts.windowMs / 1000;
    while (this.window.length > 0 && this.window[0].t < cutoff) this.window.shift();
  }

  snapshot(): QualitySnapshot {
    const o = this.opts;
    const w = this.window;
    const last = w[w.length - 1];
    const currentLossMs =
      this.runStart != null && last ? Math.round((last.t - this.runStart) * 1000) : 0;
    const ongoingIsBlink = this.runStart != null && currentLossMs <= o.blinkMaxMs;

    const counted = w.filter((e) => !e.excluded && !(ongoingIsBlink && e.runId === this.runId && !e.detected));
    const detectedN = counted.filter((e) => e.detected).length;
    const detectionPct = counted.length > 0 ? (detectedN / counted.length) * 100 : 100;
    const gazeValidPct = w.length > 0 ? (w.filter((e) => e.gazeValid).length / w.length) * 100 : 0;

    const fillMs = w.length > 1 ? (w[w.length - 1].t - w[0].t) * 1000 : 0;
    let state: QualityState;
    if (fillMs < o.minFillMs) {
      state = 'idle';
    } else {
      const h = o.hysteresis;
      const prev = this.state;
      if (prev === 'green') {
        state = detectionPct >= o.greenMin - h ? 'green' : detectionPct >= o.amberMin ? 'amber' : 'red';
      } else if (prev === 'amber') {
        state = detectionPct >= o.greenMin + h ? 'green' : detectionPct >= o.amberMin - h ? 'amber' : 'red';
      } else if (prev === 'red') {
        state = detectionPct >= o.greenMin + h ? 'green' : detectionPct >= o.amberMin + h ? 'amber' : 'red';
      } else {
        state = detectionPct >= o.greenMin ? 'green' : detectionPct >= o.amberMin ? 'amber' : 'red';
      }
    }
    this.state = state;

    const observedSec = this.firstT != null && this.prevT != null ? this.prevT - this.firstT : 0;
    return {
      state,
      detectionPct: Math.round(detectionPct * 10) / 10,
      gazeValidPct: Math.round(gazeValidPct * 10) / 10,
      blinkCount: this.blinkCount,
      lossCount: this.lossCount,
      lossTotalMs: Math.round(this.lossTotalMs),
      blinkRatePerMin: observedSec > 5 ? Math.round((this.blinkCount / observedSec) * 600) / 10 : 0,
      currentLossMs,
    };
  }
}
