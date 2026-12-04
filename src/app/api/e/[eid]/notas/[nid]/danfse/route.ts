import { adminDb } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, responder } from "@/server/http";
import { gerarDanfsePdf } from "@/lib/nfse/danfse";

export const runtime = "nodejs";
export const maxDuration = 30;

/** DANFSe gerado aqui a partir do XML da NFS-e (a API do ADN que devolvia o PDF foi suspensa; NT 008/2026). */
export async function GET(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    await exigirMembro(req, eid);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const snap = await adminDb().doc(`escritorios/${eid}/notas/${nid}`).get();
    if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
    const nota = snap.data()!;
    if (nota.emissor === "paulistana") throw new ApiError(400, "As notas da Nota Paulistana são impressas pelo portal da Prefeitura: use o botão \"Abrir na Prefeitura\".");
    if (!nota.xmlNfse) throw new ApiError(400, "Esta nota não tem XML de NFS-e autorizado.");
    let pdf: Buffer;
    try { pdf = await gerarDanfsePdf(String(nota.xmlNfse), { cancelada: nota.status === "cancelada" }); }
    catch (e) { throw new ApiError(500, `Não foi possível gerar o PDF: ${(e as Error).message}`); }
    return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="DANFSe-${nota.numeroNfse || nota.chaveAcesso}.pdf"`, "Cache-Control": "private, no-store" } });
  });
}
