import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { normalizarEmpresa } from "@/server/empresas";
import { carregarEmpresa } from "@/server/emissao";

export const runtime = "nodejs";

/** Atualiza dados cadastrais e fiscais. Só administradores. */
export async function PATCH(req: Request, { params }: { params: Promise<{ eid: string; emid: string }> }) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const atual = await carregarEmpresa(eid, emid);
    const dados = normalizarEmpresa(await lerJson(req), true);
    if (dados.cnpj && dados.cnpj !== atual.cnpj) {
      // Mudar o CNPJ muda o Id das DPS e o titular esperado do certificado: exige cadastro novo.
      throw new ApiError(400, "O CNPJ não pode ser alterado. Cadastre uma nova empresa.");
    }
    // Trocar de ambiente zera o aprendizado de IM/assinatura (podem variar entre testes e produção).
    const extra = dados.ambiente && dados.ambiente !== atual.ambiente ? { nfseEnviaIM: FieldValue.delete(), nfseAssinatura: FieldValue.delete() } : {};
    await adminDb().doc(`escritorios/${eid}/empresas/${emid}`).update({ ...dados, ...extra, atualizadoEm: FieldValue.serverTimestamp() });
    return { ok: true };
  });
}
