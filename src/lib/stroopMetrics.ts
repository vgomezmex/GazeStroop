// ============================================================
// Métricas compartidas de Stroop + eye tracking.
//
// BUG CORREGIDO (observación real de campo, Dr. Jarillo, confirmada con
// datos de un participante real): el cálculo del índice de interferencia
// Stroop y el de validez de eye tracking vivían copiados y pegados en
// hasta 5 lugares distintos del código (useAppStore.ts del lado cliente,
// y 4 copias más dentro de admin/export/route.ts, más una 5ta en
// admin/sessions/[id]/detail/route.ts) — y no todas las copias usaban el
// mismo criterio. Esa es justamente la causa de que un mismo participante
// pudiera ver un número de interferencia distinto en su reporte final que
// el que veía el investigador en el panel/CSV (+233ms vs +243ms en una
// sesión real). Centralizar aquí evita que vuelva a pasar.
// ============================================================

// --- Interferencia Stroop (congruente vs. incongruente) ---

export interface InterferenceTrialLike {
  reactionTimeMs: number | null;
  isOmission: boolean;
  congruency: string;
  accuracy: string;
}

export interface InterferenceMetrics {
  cMeanRt: number;
  iMeanRt: number;
  interferenceStroop: number;
  interferenceRelative: number;
  cAccPct: number;
  iAccPct: number;
  accuracyCost: number;
}

/**
 * RT promedio de ensayos congruentes vs. incongruentes, y de ahí el índice
 * de interferencia Stroop. Solo entran al promedio de RT los ensayos
 * CORRECTOS (además de excluir omisión y anticipatorios) — es el estándar
 * en la literatura Stroop: el RT de un ensayo incorrecto no representa el
 * tiempo de procesamiento válido que el índice busca medir, y mezclarlo
 * sesga el promedio de forma impredecible según cuántos errores haya en
 * cada condición. accuracyCost sí usa todos los ensayos respondidos
 * (correctos e incorrectos) porque ahí lo que importa es la precisión, no
 * el tiempo.
 */
export function computeInterferenceMetrics(
  trials: InterferenceTrialLike[],
  anticipatoryThreshold: number
): InterferenceMetrics {
  const congruentRts: number[] = [];
  const incongruentRts: number[] = [];
  const congruentAcc: number[] = [];
  const incongruentAcc: number[] = [];

  for (const trial of trials) {
    const isAnt = trial.reactionTimeMs != null && trial.reactionTimeMs < anticipatoryThreshold;
    if (isAnt || trial.isOmission) continue;
    if (trial.congruency === 'congruent') {
      congruentAcc.push(trial.accuracy === 'correct' ? 1 : 0);
      if (trial.accuracy === 'correct' && trial.reactionTimeMs != null) congruentRts.push(trial.reactionTimeMs);
    } else if (trial.congruency === 'incongruent') {
      incongruentAcc.push(trial.accuracy === 'correct' ? 1 : 0);
      if (trial.accuracy === 'correct' && trial.reactionTimeMs != null) incongruentRts.push(trial.reactionTimeMs);
    }
  }

  const cMeanRt = congruentRts.length > 0 ? congruentRts.reduce((a, b) => a + b, 0) / congruentRts.length : 0;
  const iMeanRt = incongruentRts.length > 0 ? incongruentRts.reduce((a, b) => a + b, 0) / incongruentRts.length : 0;
  const cAccPct = congruentAcc.length > 0 ? (congruentAcc.reduce((a, b) => a + b, 0) / congruentAcc.length) * 100 : 0;
  const iAccPct = incongruentAcc.length > 0 ? (incongruentAcc.reduce((a, b) => a + b, 0) / incongruentAcc.length) * 100 : 0;

  return {
    cMeanRt,
    iMeanRt,
    interferenceStroop: iMeanRt - cMeanRt,
    interferenceRelative: cMeanRt > 0 ? ((iMeanRt - cMeanRt) / cMeanRt) * 100 : 0,
    cAccPct,
    iAccPct,
    accuracyCost: cAccPct - iAccPct,
  };
}

// --- RT: qué ensayos entran en cada medida (definición v32) ---
//
// DEFINICIÓN (Dr. Jarillo, v32): el RT "principal" (media, mediana, SD, CV
// por bloque / condición) se calcula SOLO con ensayos CORRECTOS, sin omisión
// y sin anticipatorios (RT < umbral anticipatorio). Es el estándar en los
// estudios Stroop con tiempos de respuesta: el RT de un error no mide el
// mismo proceso que el de un acierto, y los errores se analizan aparte como
// precisión. Además se exporta el RT con TODOS los ensayos respondidos
// (columnas "_todos") por transparencia.
export interface RtTrialLike {
  reactionTimeMs: number | null;
  isOmission: boolean;
  accuracy: string;
}

export function selectRts(
  trials: RtTrialLike[],
  anticipatoryThreshold: number,
  correctOnly: boolean
): number[] {
  const out: number[] = [];
  for (const t of trials) {
    if (t.reactionTimeMs == null || t.isOmission) continue;
    if (t.reactionTimeMs < anticipatoryThreshold) continue;
    if (correctOnly && t.accuracy !== 'correct') continue;
    out.push(t.reactionTimeMs);
  }
  return out;
}

/**
 * true en cada ensayo que viene INMEDIATAMENTE después de un error (mismo
 * bloque, ensayo anterior con accuracy 'incorrect'). Es la marca para el
 * análisis de post-error slowing (Rabbitt, 1966): tras un error el siguiente
 * ensayo suele ser más lento aunque se conteste bien. No se elimina del
 * diseño ni de los promedios; solo se marca para poder analizar con y sin
 * esos ensayos. Los ensayos deben venir en orden cronológico. Un cambio de
 * bloque reinicia la cuenta; los de práctica nunca se marcan.
 */
export function postErrorFlags(
  trials: Array<{ blockOrder: number; accuracy: string; isPractice?: boolean }>
): boolean[] {
  let prevBlock: number | null = null;
  let prevWasError = false;
  return trials.map((t) => {
    if (t.isPractice) return false;
    const flag = prevBlock === t.blockOrder && prevWasError;
    prevBlock = t.blockOrder;
    prevWasError = t.accuracy === 'incorrect';
    return flag;
  });
}

// --- Interferencia por tipo de prueba (bug #5) ---
//
// BUG #5 (observación de campo, Dr. Jarillo): computeInterferenceMetrics
// agrupa el bloque COLOR con los congruentes, pero COLOR es el más lento de
// todos por sus opciones de respuesta con etiqueta de texto. En un
// participante real (P-7497-537, solo ensayos correctos) los RT medios
// fueron: NEUTRAL 935, WORD 1027, STROOP (incongruente) 1140, COLOR 1306 ms
// — COLOR más lento que el incongruente STROOP. Al promediarlo con WORD, la
// línea base "congruente" sube de 1027 a 1165 ms y la interferencia baja de
// ~+257 a ~+119 ms.
//
// Estas métricas NO reemplazan a computeInterferenceMetrics (se conserva
// para comparabilidad con datos ya analizados): se reportan ADEMÁS, con
// COLOR como condición aparte. Mismo criterio de inclusión: solo ensayos
// correctos, sin omisión ni anticipatorios. "Incongruente" = REVERSE_STROOP
// + STROOP juntos, igual que en la métrica original.
export interface TestTrialLike extends InterferenceTrialLike {
  /** NEUTRAL | WORD | COLOR | REVERSE_STROOP | STROOP */
  condition: string;
}

export interface TestInterferenceMetrics {
  neutralMeanRt: number;
  wordMeanRt: number;
  colorMeanRt: number;
  incongruentMeanRt: number;
  /** v35: medias por separado de las dos pruebas incongruentes. */
  stroopMeanRt: number;
  reverseMeanRt: number;
  /** v35: STROOP − NEUTRAL (nombrar la tinta con y sin palabra conflictiva). */
  stroopVsNeutral: number;
  /** v35: REVERSE_STROOP − WORD (leer la palabra con y sin tinta conflictiva). */
  reverseVsWord: number;
  /** Incongruente (STROOP + REVERSE_STROOP mezcladas) − WORD. */
  interferenceVsWord: number;
  /** Incongruente − NEUTRAL. */
  interferenceVsNeutral: number;
  /** COLOR − WORD: costo propio del bloque COLOR (opciones con etiqueta de texto). */
  colorCostVsWord: number;
}

export function computeInterferenceByTest(
  trials: TestTrialLike[],
  anticipatoryThreshold: number
): TestInterferenceMetrics {
  const buckets: Record<string, number[]> = {
    NEUTRAL: [],
    WORD: [],
    COLOR: [],
    INCONGRUENT: [],
    STROOP: [],
    REVERSE_STROOP: [],
  };

  for (const trial of trials) {
    const isAnt = trial.reactionTimeMs != null && trial.reactionTimeMs < anticipatoryThreshold;
    if (isAnt || trial.isOmission || trial.accuracy !== 'correct' || trial.reactionTimeMs == null) continue;
    if (trial.condition === 'REVERSE_STROOP' || trial.condition === 'STROOP') {
      buckets.INCONGRUENT.push(trial.reactionTimeMs);
      buckets[trial.condition].push(trial.reactionTimeMs);
    } else if (trial.condition in buckets) {
      buckets[trial.condition].push(trial.reactionTimeMs);
    }
  }

  const mean = (a: number[]) => (a.length > 0 ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const neutralMeanRt = mean(buckets.NEUTRAL);
  const wordMeanRt = mean(buckets.WORD);
  const colorMeanRt = mean(buckets.COLOR);
  const incongruentMeanRt = mean(buckets.INCONGRUENT);
  const stroopMeanRt = mean(buckets.STROOP);
  const reverseMeanRt = mean(buckets.REVERSE_STROOP);

  // Si falta alguna de las dos condiciones de la resta, el resultado no es
  // interpretable: 0 (igual que computeInterferenceMetrics con grupos vacíos).
  return {
    neutralMeanRt,
    wordMeanRt,
    colorMeanRt,
    incongruentMeanRt,
    stroopMeanRt,
    reverseMeanRt,
    stroopVsNeutral: neutralMeanRt > 0 && stroopMeanRt > 0 ? stroopMeanRt - neutralMeanRt : 0,
    reverseVsWord: wordMeanRt > 0 && reverseMeanRt > 0 ? reverseMeanRt - wordMeanRt : 0,
    interferenceVsWord: wordMeanRt > 0 && incongruentMeanRt > 0 ? incongruentMeanRt - wordMeanRt : 0,
    interferenceVsNeutral: neutralMeanRt > 0 && incongruentMeanRt > 0 ? incongruentMeanRt - neutralMeanRt : 0,
    colorCostVsWord: wordMeanRt > 0 && colorMeanRt > 0 ? colorMeanRt - wordMeanRt : 0,
  };
}

/**
 * Resumen de interferencia para las PANTALLAS de resultados (participante y
 * administrador).
 *
 * v34 → v35: la v34 mostraba incongruente (STROOP + REVERSE_STROOP mezcladas)
 * contra WORD, lo que mezcla el efecto con la diferencia entre leer y nombrar
 * la tinta. Ahora la medida principal compara la MISMA tarea con y sin
 * conflicto y con el mismo formato de respuesta (cuadros de color):
 *   - STROOP − NEUTRAL: nombrar la tinta con y sin palabra conflictiva
 *     (interferencia Stroop clásica).
 *   - REVERSE_STROOP − WORD: leer la palabra con y sin tinta conflictiva
 *     (interferencia inversa).
 * COLOR no entra: sus opciones son etiquetas de texto, un formato de respuesta
 * distinto.
 */
export interface InterferenceContrast {
  ms: number;
  pct: number;
  /** Medias de ambos lados de la resta, para mostrarlas. */
  conflictRt: number;
  baselineRt: number;
}

export interface InterferenceSummary {
  /** STROOP − NEUTRAL; null si falta alguna de las dos pruebas. */
  stroop: InterferenceContrast | null;
  /** REVERSE_STROOP − WORD; null si falta alguna de las dos pruebas. */
  reverse: InterferenceContrast | null;
  /** Medida usada para el mensaje de resultado. */
  primary: 'STROOP' | 'REVERSE' | 'LEGACY';
  /** Valor y % de la medida principal (para el mensaje y compatibilidad). */
  valueMs: number;
  relativePct: number;
  /** Contrastes de apoyo (v32–v34), por si se quieren seguir mostrando. */
  incongruentVsWordMs: number | null;
  incongruentVsNeutralMs: number | null;
  colorCostVsWordMs: number | null;
  wordMeanRt: number;
  neutralMeanRt: number;
  colorMeanRt: number;
  incongruentMeanRt: number;
  stroopMeanRt: number;
  reverseMeanRt: number;
}

export function summarizeInterference(
  byTest: TestInterferenceMetrics,
  legacy: { interferenceStroop: number; interferenceRelative: number }
): InterferenceSummary {
  const contrast = (conflict: number, baseline: number): InterferenceContrast | null =>
    conflict > 0 && baseline > 0
      ? { ms: conflict - baseline, pct: ((conflict - baseline) / baseline) * 100, conflictRt: conflict, baselineRt: baseline }
      : null;

  const stroop = contrast(byTest.stroopMeanRt, byTest.neutralMeanRt);
  const reverse = contrast(byTest.reverseMeanRt, byTest.wordMeanRt);

  const base = {
    stroop,
    reverse,
    incongruentVsWordMs: byTest.wordMeanRt > 0 && byTest.incongruentMeanRt > 0 ? byTest.interferenceVsWord : null,
    incongruentVsNeutralMs: byTest.neutralMeanRt > 0 && byTest.incongruentMeanRt > 0 ? byTest.interferenceVsNeutral : null,
    colorCostVsWordMs: byTest.wordMeanRt > 0 && byTest.colorMeanRt > 0 ? byTest.colorCostVsWord : null,
    wordMeanRt: byTest.wordMeanRt,
    neutralMeanRt: byTest.neutralMeanRt,
    colorMeanRt: byTest.colorMeanRt,
    incongruentMeanRt: byTest.incongruentMeanRt,
    stroopMeanRt: byTest.stroopMeanRt,
    reverseMeanRt: byTest.reverseMeanRt,
  };

  if (stroop) return { ...base, primary: 'STROOP', valueMs: stroop.ms, relativePct: stroop.pct };
  if (reverse) return { ...base, primary: 'REVERSE', valueMs: reverse.ms, relativePct: reverse.pct };
  return { ...base, primary: 'LEGACY', valueMs: legacy.interferenceStroop, relativePct: legacy.interferenceRelative };
}

// --- Validez de eye tracking ---
//
// FPOGV, LPV, RPV, LPMMV y RPMMV miden cosas DISTINTAS, no una sola
// "calidad general" — por eso se reportan como 3 indicadores separados:
//
//   - gaze_validity: basada en FPOGV. ¿El dispositivo supo DÓNDE estaba
//     mirando la persona en ese instante? Señal relevante para atención/mirada.
//   - pupil_pixel_validity: basada en LPV/RPV (al menos un ojo). ¿Se
//     detectó la pupila en la imagen de la cámara (posición/diámetro en
//     píxeles)? Más permisiva que la siguiente.
//   - pupil_physical_validity: requiere, además de LPMMV/RPMMV (lo que
//     Gazepoint reporta como "pupila en mm válida"), que ESE MISMO ojo
//     también se haya detectado a nivel de píxel (LPV/RPV).
//
// BUG CORREGIDO: antes pupil_physical_validity confiaba solo en
// LPMMV/RPMMV. En una sesión real de 18,093 muestras, LPMMV=1 el 99.15%
// de las veces mientras LPV=1 solo el 28.03% — en 71.97% de TODAS las
// muestras LPMMV decía "válido" con el ojo sin detectar. El indicador de
// Gazepoint se queda en válido sin importar si el ojo se ve o no, así que
// confiar solo en él sobreestima gravemente la calidad real del dato.
export interface EtValiditySample {
  fpogValid: boolean;
  /** BPOGV: el tracker estimó la mirada (ambos ojos) en esta muestra. */
  gazeValid?: boolean;
  lpv: boolean;
  rpv: boolean;
  lpmmValid: boolean;
  rpmmValid: boolean;
}

export interface ValidityMetrics {
  eyetracking_total_samples: number;
  gaze_valid_samples: number;
  gaze_validity_pct: number;
  gaze_invalid_pct: number;
  /**
   * v38: gaze_validity_pct mide FIJACIONES válidas (FPOGV): las muestras en
   * movimiento sacádico cuentan como no válidas, así que ronda 80% aun con un
   * seguimiento perfecto. Estos dos nombres dicen lo que cada cual mide:
   *   fixation_validity_pct = FPOGV (igual a gaze_validity_pct)
   *   tracking_validity_pct = BPOGV (el tracker supo dónde miraba la persona)
   * La calidad real del seguimiento es tracking_validity_pct / pupil_pixel_validity_pct.
   */
  fixation_validity_pct: number;
  tracking_validity_pct: number;
  pupil_pixel_valid_samples: number;
  pupil_pixel_validity_pct: number;
  pupil_pixel_invalid_pct: number;
  pupil_physical_valid_samples: number;
  pupil_physical_validity_pct: number;
  pupil_physical_invalid_pct: number;
}

export function computeValidityMetrics(samples: EtValiditySample[]): ValidityMetrics {
  const total = samples.length;
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 10000) / 100 : 0);

  const gazeValid = samples.filter((s) => s.fpogValid).length;
  const pixelValid = samples.filter((s) => s.lpv || s.rpv).length;
  // (lpmmValid && lpv) || (rpmmValid && rpv): el dato en mm de un ojo solo
  // cuenta si ESE ojo también se detectó a nivel de píxel.
  const physicalValid = samples.filter(
    (s) => (s.lpmmValid && s.lpv) || (s.rpmmValid && s.rpv)
  ).length;

  const gazeValidityPct = pct(gazeValid);
  // Si la muestra no trae BPOGV (datos antiguos), se usa la detección de pupila.
  const trackingValid = samples.filter((s) => (s.gazeValid ?? (s.lpv || s.rpv))).length;
  const pixelValidityPct = pct(pixelValid);
  const physicalValidityPct = pct(physicalValid);

  return {
    eyetracking_total_samples: total,
    gaze_valid_samples: gazeValid,
    gaze_validity_pct: gazeValidityPct,
    gaze_invalid_pct: Math.round((100 - gazeValidityPct) * 100) / 100,
    fixation_validity_pct: gazeValidityPct,
    tracking_validity_pct: pct(trackingValid),
    pupil_pixel_valid_samples: pixelValid,
    pupil_pixel_validity_pct: pixelValidityPct,
    pupil_pixel_invalid_pct: Math.round((100 - pixelValidityPct) * 100) / 100,
    pupil_physical_valid_samples: physicalValid,
    pupil_physical_validity_pct: physicalValidityPct,
    pupil_physical_invalid_pct: Math.round((100 - physicalValidityPct) * 100) / 100,
  };
}
