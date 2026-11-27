import { adminDb } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, responder } from "@/server/http";
import { carregarEmpresa } from "@/server/emissao";
import { lerCredencial } from "@/server/certificados";
import { provedorDoMunicipio } from "@/lib/nfse/providers";

export const runtime = "nodejs";
export const maxDuration = 60;

/** PDF oficial (DANFSe) buscado no ADN. Se o ADN não entregar, devolve 502 com o motivo. */
export async function GET(req: Request, { params }: { params: Promise<{ eid: string; nid: string }> }) {
  return responder(async () => {
    const { eid, nid } = await params;
    await exigirMembro(req, eid);
    if (!idValido(nid)) throw new ApiError(400, "Nota inválida.");
    const snap = await adminDb().doc(`escritorios/${eid}/notas/${nid}`).get();
    if (!snap.exists) throw new ApiError(404, "Nota não encontrada.");
    const nota = snap.data()!;
    if (!/^\d{50}$/.test(String(nota.chaveAcesso || ""))) throw new ApiError(400, "Esta nota ainda não tem chave de acesso.");
    const empresa = await carregarEmpresa(eid, nota.empresaId);
    const cred = await lerCredencial(eid, nota.empresaId).catch(() => { throw new ApiError(500, "Não foi possível abrir o certificado da empresa."); });
    const r = await provedorDoMunicipio(empresa.codigoMunicipio).danfse({ ambiente: nota.ambiente === "producao" ? "producao" : "homologacao", chaveAcesso: nota.chaveAcesso, cred });
    if (!r.ok) throw new ApiError(502, `O Sistema Nacional não entregou o PDF (HTTP ${r.http})${r.mensagem ? `: ${r.mensagem}` : ""}. Use o portal do Emissor Nacional com a chave de acesso.`);
    return new Response(new Uint8Array(r.pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="DANFSe-${nota.numeroNfse || nota.chaveAcesso}.pdf"`, "Cache-Control": "private, no-store" } });
  });
}
