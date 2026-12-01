import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { cancelarNota } from "@/server/emissao";

export const runtime = "nodejs";
export const maxDuration = 60;


export async function POST(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    const s = await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const { cMotivo, xMotivo } = await lerJson<{ cMotivo?: string; xMotivo?: string }>(req);
    if (!["1", "2", "9"].includes(String(cMotivo))) throw new ApiError(400, "Escolha o motivo do cancelamento.");
    if (String(xMotivo || "").trim().length < 15) throw new ApiError(400, "Descreva o motivo com pelo menos 15 caracteres.");
    return await cancelarNota({ escritorioId: eid, notaId: nid, uid: s.uid, cMotivo: String(cMotivo), xMotivo: String(xMotivo) });
  });
}
