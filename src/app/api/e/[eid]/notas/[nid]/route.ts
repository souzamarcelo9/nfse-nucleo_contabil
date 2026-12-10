import { adminDb } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, responder } from "@/server/http";

export const runtime = "nodejs";

/** Exclui uma tentativa que não virou nota (rejeitada ou com erro de envio). Notas autorizadas/canceladas nunca são apagadas. */
export async function DELETE(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const ref = adminDb().doc(`escritorios/${eid}/notas/${nid}`);
    const snap = await ref.get();
    if (!snap.exists) return { ok: true, jaExcluida: true };
    const st = snap.data()!.status;
    if (st !== "rejeitada" && st !== "erro") throw new ApiError(400, "Só é possível excluir tentativas rejeitadas ou com erro. Notas emitidas não podem ser apagadas.");
    await ref.delete();
    return { ok: true };
  });
}
