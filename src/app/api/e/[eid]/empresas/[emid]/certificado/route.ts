import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { apagarCertificado, extrairPemDoPfx, gravarCertificado, cnpjDoCertificadoConfere } from "@/server/certificados";
import { carregarEmpresa } from "@/server/emissao";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ eid: string; emid: string }> };

/** Importa o certificado A1 (.pfx) da empresa: valida, guarda no Secret Manager e grava só os metadados. */
export async function POST(req: Request, { params }: Ctx) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const empresa = await carregarEmpresa(eid, emid);
    const { pfxBase64, senha } = await lerJson<{ pfxBase64?: string; senha?: string }>(req);
    if (!pfxBase64 || !senha) throw new ApiError(400, "Envie o arquivo .pfx e a senha.");
    if (pfxBase64.length > 200_000) throw new ApiError(400, "Arquivo de certificado grande demais.");
    let info;
    try { info = extrairPemDoPfx(Buffer.from(pfxBase64, "base64"), senha); }
    catch (e) { throw new ApiError(400, (e as Error).message); }
    if (new Date(info.validoAte) < new Date()) throw new ApiError(400, "Este certificado está vencido.");
    await gravarCertificado(eid, emid, pfxBase64, senha);
    const aviso = cnpjDoCertificadoConfere(info.cnpj, empresa.cnpj) ? null : "O CNPJ do certificado é diferente do CNPJ da empresa. Só use assim se houver procuração/representação válida no Emissor Nacional.";
    await adminDb().doc(`escritorios/${eid}/empresas/${emid}`).update({
      certificado: { status: "configurado", titular: info.titular, cnpj: info.cnpj, validoAte: info.validoAte, atualizadoEm: new Date().toISOString() },
      atualizadoEm: FieldValue.serverTimestamp(),
    });
    return { ok: true, titular: info.titular, cnpj: info.cnpj, validoAte: info.validoAte, aviso };
  });
}

export async function DELETE(req: Request, { params }: Ctx) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    await apagarCertificado(eid, emid);
    await adminDb().doc(`escritorios/${eid}/empresas/${emid}`).update({ certificado: { status: "ausente" }, atualizadoEm: FieldValue.serverTimestamp() });
    return { ok: true };
  });
}
