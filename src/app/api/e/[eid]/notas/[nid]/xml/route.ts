import { adminDb } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, responder } from "@/server/http";

export const runtime = "nodejs";

const CAMPOS: Record<string, { campo: string; sufixo: string }> = {
  nfse: { campo: "xmlNfse", sufixo: "nfse" },
  dps: { campo: "xmlDps", sufixo: "dps" },
  evento: { campo: "xmlEvento", sufixo: "cancelamento" },
  retorno: { campo: "xmlRetorno", sufixo: "retorno" },
};

export async function GET(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    await exigirMembro(req, eid);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const tipo = new URL(req.url).searchParams.get("tipo") || "nfse";
    const alvo = CAMPOS[tipo];
    if (!alvo) throw new ApiError(400, "Tipo de XML inválido.");
    const snap = await adminDb().doc(`escritorios/${eid}/notas/${nid}`).get();
    const xml = snap.data()?.[alvo.campo];
    if (!xml) throw new ApiError(404, "XML não disponível para esta nota.");
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="${snap.data()?.numeroNfse || nid}-${alvo.sufixo}.xml"`, "Cache-Control": "private, no-store" } });
  });
}
