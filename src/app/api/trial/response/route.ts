import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { mouseColumns } from '@/lib/mouseColumns';

// POST /api/trial/response — Guarda la RESPUESTA de un ensayo en el momento en
// que ocurre (v36). Antes la respuesta, el RT y el movimiento del mouse solo
// existían en la memoria del navegador hasta /api/session/complete, así que un
// cierre, recarga o falla a mitad de la prueba perdía todas las respuestas
// aunque las muestras del eye tracker ya estuvieran en la base.
//
// /api/session/complete sigue enviando todos los ensayos al final y actualiza
// las mismas filas (conciliación): este guardado es idempotente y no cambia
// ningún resultado, solo evita la pérdida de datos.
//
// Ruta pública (la llama el propio participante), igual que /api/trial/start.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      trialId,
      sessionId,
      participantResponse,
      responseRoiPosition,
      reactionTimeMs,
      accuracy,
      isOmission,
      mouse,
      mousePoints,
    } = body;

    if (!trialId || !sessionId) {
      return NextResponse.json({ error: 'trialId y sessionId requeridos' }, { status: 400 });
    }
    if (accuracy !== 'correct' && accuracy !== 'incorrect' && accuracy !== 'omission') {
      return NextResponse.json({ error: 'accuracy inválido' }, { status: 400 });
    }

    // El ensayo debe existir y pertenecer a la sesión indicada.
    const trial = await db.trial.findUnique({
      where: { id: String(trialId) },
      select: { id: true, sessionId: true, isPractice: true },
    });
    if (!trial || trial.sessionId !== String(sessionId)) {
      return NextResponse.json({ error: 'Ensayo no encontrado' }, { status: 404 });
    }

    const omission = Boolean(isOmission) || accuracy === 'omission';
    await db.trial.update({
      where: { id: trial.id },
      data: {
        participantResponse: typeof participantResponse === 'string' ? participantResponse : null,
        responseRoiPosition: typeof responseRoiPosition === 'string' ? responseRoiPosition : null,
        reactionTimeMs:
          typeof reactionTimeMs === 'number' && Number.isFinite(reactionTimeMs) ? reactionTimeMs : null,
        accuracy,
        isOmission: omission,
        // Mismo criterio que /api/session/complete.
        isValid: !omission && accuracy === 'correct',
        trialCompletedAt: new Date(),
        ...mouseColumns(mouse, mousePoints),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error guardando respuesta del ensayo:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
