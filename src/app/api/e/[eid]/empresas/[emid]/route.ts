import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { normalizarEmpresa } from "@/server/empresas";
import { carregarEmpresa } from "@/server/emissao";
import { idContador, serieDaEmpresa } from "@/lib/nfse/numeracao";

export const runtime = "nodejs";

/** Atualiza dados cadastrais e fiscais. Só administradores. */
export async function PATCH(req: Request, { params }: { params: Promise<{ eid: string; emid: string }> }) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const atual = await carregarEmpresa(eid, emid);
    const corpo = await lerJson<Record<string, any>>(req);
    const dados = normalizarEmpresa(corpo, true);
    const proximo = corpo.proximoNDps === undefined || corpo.proximoNDps === "" ? null : Number(corpo.proximoNDps);
    if (proximo !== null && !(Number.isInteger(proximo) && proximo >= 1 && proximo <= 999_999_999)) throw new ApiError(400, "Informe um número inteiro maior que zero para o próximo número da DPS.");
    if (dados.cnpj && dados.cnpj !== atual.cnpj) {
      // Mudar o CNPJ muda o Id das DPS e o titular esperado do certificado: exige cadastro novo.
      throw new ApiError(400, "O CNPJ não pode ser alterado. Cadastre uma nova empresa.");
    }
    // Trocar de ambiente zera o aprendizado de IM/assinatura (podem variar entre testes e produção).
    const extra = dados.ambiente && dados.ambiente !== atual.ambiente ? { nfseEnviaIM: FieldValue.delete(), nfseAssinatura: FieldValue.delete() } : {};
    await adminDb().doc(`escritorios/${eid}/empresas/${emid}`).update({ ...dados, ...extra, atualizadoEm: FieldValue.serverTimestamp() });
    // Próximo número da DPS: só avança (nunca volta, para não reutilizar número já enviado).
    let numeracao: { serie: string; proximo: number } | undefined;
    if (proximo !== null) {
      const amb = dados.ambiente || atual.ambiente;
      const serie = serieDaEmpresa({ serieDps: dados.serieDps ?? atual.serieDps });
      const ref = adminDb().doc(`escritorios/${eid}/empresas/${emid}/contadores/${idContador(amb === "producao" ? "producao" : "homologacao", serie)}`);
      await adminDb().runTransaction(async (tx) => {
        const s = await tx.get(ref);
        const ultimo = s.exists ? Number(s.data()!.ultimo) || 0 : 0;
        tx.set(ref, { ultimo: Math.max(ultimo, proximo - 1), atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      });
      numeracao = { serie, proximo };
    }
    return { ok: true, numeracao };
  });
}
