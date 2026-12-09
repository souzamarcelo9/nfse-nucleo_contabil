import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { vincularXmlANota } from "@/server/importacao";

export const runtime = "nodejs";

/** Vincula o XML da NFS-e emitida no portal do governo a uma nota rejeitada deste painel. */
export async function POST(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    const s = await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const { xml } = await lerJson<{ xml?: string }>(req);
    return vincularXmlANota({ escritorioId: eid, notaId: nid, uid: s.uid, xml: String(xml || "") });
  });
}
