import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';
import { computeInterferenceMetrics, computeInterferenceByTest, summarizeInterference, computeValidityMetrics, selectRts } from '@/lib/stroopMetrics';

// ============================================================
// Helper stats functions
// ============================================================
function computeMedian(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function computeStd(arr: number[], mean: number): number {
  if (arr.length <= 1) return 0;
  return Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / (arr.length - 1));
}

function computeIqr(arr: number[]): number {
  if (arr.length < 2) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.75)] - sorted[Math.floor(sorted.length * 0.25)];
}

function computeCv(std: number, mean: number): number {
  return mean > 0 ? (std / mean) * 100 : 0;
}

// ============================================================
// GET /api/admin/sessions/[id]/detail
// Returns full results for a session: block summaries, interference, NASA-TLX, quality
// ============================================================
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;

    const session = await db.session.findUnique({
      where: { id },
      include: {
        participant: true,
        researcher: true,
        trials: { orderBy: { trialStartedAt: 'asc' } },
      },
    });

    if (!session) {
      return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
    }

    // AGREGADO (observación real de campo, Dr. Jarillo): el panel mostraba
    // "Calidad de Datos" / "Datos válidos" con un ícono de ojo, pero ese
    // número es puramente conductual (ensayos correctos/omisión) — en
    // ningún lugar del panel se veía la validez REAL de la señal ocular
    // (mirada/pupila). Un investigador podía ver "99.5% datos válidos" en
    // una sesión con la mirada perdida 76% del tiempo, sin ninguna forma de
    // notarlo sin exportar el CSV de QC aparte. Se agrega aquí la validez
    // real de eye tracking para esta sesión, calculada con la misma función
    // que ya usa el CSV de QC (src/lib/stroopMetrics.ts) — ver bug
    // relacionado ahí mismo sobre pupil_physical_validity.
    const eyeTrackingSamples = await db.eyeTrackingSample.findMany({
      where: { sessionId: id },
      select: { fpogValid: true, lpv: true, rpv: true, lpmmValid: true, rpmmValid: true },
    });
    const eyeTrackingValidity = computeValidityMetrics(eyeTrackingSamples);

    // Get anticipatory threshold from config
    let anticipatoryThreshold = 200;
    try {
      const cfg = await db.experimentConfig.findUnique({ where: { key: 'anticipatoryRtThresholdMs' } });
      if (cfg) anticipatoryThreshold = parseInt(cfg.value) || 200;
    } catch { /* use default */ }

    const trials = session.trials.filter((t) => !t.isPractice);

    // ---- Block summaries ----
    const conditionLabel: Record<string, string> = {
      WORD: 'Word Test',
      NEUTRAL: 'Neutral',
      COLOR: 'Color Test',
      REVERSE_STROOP: 'Reverse Stroop',
      STROOP: 'Stroop Test',
    };

    const congruencyMap: Record<string, string> = {
      WORD: 'congruent',
      NEUTRAL: 'neutral',
      COLOR: 'congruent',
      REVERSE_STROOP: 'incongruent',
      STROOP: 'incongruent',
    };

    // Group trials by condition in the order they appear
    const blockOrder: string[] = [];
    const blockTrials: Record<string, typeof trials> = {};

    for (const trial of trials) {
      const cond = trial.condition;
      if (!blockTrials[cond]) {
        blockTrials[cond] = [];
        blockOrder.push(cond);
      }
      blockTrials[cond].push(trial);
    }

    const blockSummaries = blockOrder.map((condition) => {
      const bTrials = blockTrials[condition];
      const correct = bTrials.filter((t) => t.accuracy === 'correct').length;
      const incorrect = bTrials.filter((t) => t.accuracy === 'incorrect').length;
      const omissions = bTrials.filter((t) => t.isOmission).length;
      const total = bTrials.length;

      // v32: RT solo con ensayos CORRECTOS (ver selectRts en stroopMetrics.ts).
      const validRts = selectRts(bTrials, anticipatoryThreshold, true);

      const rtMean = validRts.length > 0 ? validRts.reduce((a, b) => a + b, 0) / validRts.length : 0;
      const rtMedian = computeMedian(validRts);
      const rtStd = computeStd(validRts, rtMean);
      const rtIqr = computeIqr(validRts);
      const rtCv = computeCv(rtStd, rtMean);

      const anticipatory = bTrials.filter(
        (t) => t.reactionTimeMs != null && t.reactionTimeMs < anticipatoryThreshold
      ).length;

      return {
        condition,
        label: conditionLabel[condition] || condition,
        congruency: congruencyMap[condition] || 'neutral',
        totalTrials: total,
        correctCount: correct,
        incorrectCount: incorrect,
        omissionCount: omissions,
        accuracy: total > 0 ? correct / total : 0,
        accuracyPercent: total > 0 ? (correct / total) * 100 : 0,
        rtMean,
        rtMedian,
        rtStd,
        rtIqr,
        rtCv,
        anticipatoryCount: anticipatory,
      };
    });

    // ---- Interference metrics ----
    // BUG CORREGIDO (observación real de campo, Dr. Jarillo — confirmado con
    // datos reales: +233ms en el reporte final del participante vs +243ms
    // en este panel): esta era una 5ta copia del cálculo de interferencia,
    // y promediaba el RT de ensayos correctos E incorrectos, mientras el
    // reporte final (useAppStore.ts) solo promedia correctos. Ahora usa la
    // misma función compartida que el resto del sistema — ver
    // src/lib/stroopMetrics.ts para el detalle completo.
    const {
      interferenceStroop: interferenceIndex,
      interferenceRelative: relativeInterference,
      accuracyCost,
    } = computeInterferenceMetrics(trials, anticipatoryThreshold);

    // v34: resumen por prueba (incongruente vs WORD) para mostrar en pantalla.
    const interferenceSummary = summarizeInterference(
      computeInterferenceByTest(trials, anticipatoryThreshold),
      { interferenceStroop: interferenceIndex, interferenceRelative: relativeInterference }
    );

    // ---- NASA-TLX ----
    const nasaTlx = session.nasaMentalDemand != null
      ? {
          mentalDemand: session.nasaMentalDemand,
          physicalDemand: session.nasaPhysicalDemand,
          temporalDemand: session.nasaTemporalDemand,
          performance: session.nasaPerformance,
          effort: session.nasaEffort,
          frustration: session.nasaFrustration,
          globalScore: session.nasaGlobalScore,
        }
      : null;

    // ---- Data quality ----
    const validTrials = trials.filter((t) => t.isValid).length;
    const totalTrials = trials.length;
    const excludedTrials = totalTrials - validTrials;

    // ---- Post-experiment evaluation ----
    const postEval = {
      difficultyPerceived: session.postDifficultyPerceived,
      concentrationReq: session.postConcentrationReq,
      fatigue: session.postFatigue,
      stress: session.postStress,
      difficultyResponding: session.postDifficultyResponding,
    };

    // ---- Experience ----
    const experience = {
      testClear: session.testClear,
      instructionsClear: session.instructionsClear,
      timeSufficient: session.timeSufficient,
      hadDistractions: session.hadDistractions,
      distractionDescription: session.distractionDescription,
      hadTechnicalIssues: session.hadTechnicalIssues,
      technicalIssueDesc: session.technicalIssueDesc,
      additionalComments: session.additionalComments,
    };

    // ---- Researcher notes ----
    const researcherNotes = {
      excessiveHead: session.researcherExcessiveHead,
      trackingProbs: session.researcherTrackingProbs,
      calibStable: session.researcherCalibStable,
      interruptions: session.researcherInterruptions,
      followedInstr: session.researcherFollowedInstr,
    };

    return NextResponse.json({
      session: {
        id: session.id,
        studyCode: session.studyCode,
        researcherCode: session.researcherCode,
        startedAt: session.startedAt,
        completedAt: session.completedAt,
        calibrationStatus: session.calibrationStatus,
        calibrationErrorDeg: session.calibrationErrorDeg,
        excludedFromAnalysis: session.excludedFromAnalysis,
        exclusionReason: session.exclusionReason,
        dataQualityPercent: session.dataQualityPercent,
        dataLostPercent: session.dataLostPercent,
        trialsExcludedCount: session.trialsExcludedCount,
      },
      participant: {
        id: session.participant?.id,
        studyCode: session.participant?.studyCode,
      },
      researcher: session.researcher
        ? { id: session.researcher.id, code: session.researcher.code, name: session.researcher.name }
        : null,
      blockSummaries,
      interference: {
        interferenceIndex,
        relativeInterference,
        accuracyCost,
        summary: interferenceSummary,
      },
      nasaTlx,
      dataQuality: {
        totalTrials,
        validTrials,
        excludedTrials,
        dataQualityPercent: session.dataQualityPercent ?? (totalTrials > 0 ? (validTrials / totalTrials) * 100 : 100),
      },
      // Validez REAL de la señal ocular (mirada/pupila) — distinta de
      // dataQuality de arriba, que es puramente conductual. Ver nota al
      // inicio de este archivo.
      eyeTrackingValidity,
      postEval,
      experience,
      researcherNotes,
    });
  } catch (error) {
    console.error('Error obteniendo detalle de sesión:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
