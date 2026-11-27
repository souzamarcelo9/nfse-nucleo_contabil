import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { emitirNota } from "@/server/emissao";
import type { EntradaEmissao } from "@/lib/nfse/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ eid: string; emid: string }> }) {
  return responder(async () => {
    const { eid, emid } = await params;
    const s = await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const entrada = await lerJson<EntradaEmissao>(req);
    return await emitirNota({ escritorioId: eid, empresaId: emid, uid: s.uid, entrada });
  });
}
