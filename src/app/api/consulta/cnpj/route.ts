import { ApiError, responder, usuarioDaRequisicao } from "@/server/http";
import { apenasDigitos, validarCnpj } from "@/lib/nfse/util";
import { CnpjIndisponivel, CnpjNaoEncontrado, consultarCnpj, situacaoInativa } from "@/lib/nfse/cnpj-consulta";

export const runtime = "nodejs";

/** Consulta pública de CNPJ (BrasilAPI, com OpenCNPJ de reserva) para auto-preenchimento de cadastros. Só preenche; não decide regime/emissor. */
export async function GET(req: Request) {
  return responder(async () => {
    await usuarioDaRequisicao(req);
    const cnpj = apenasDigitos(new URL(req.url).searchParams.get("cnpj"));
    if (!validarCnpj(cnpj)) throw new ApiError(400, "CNPJ inválido.");
    try {
      const d = await consultarCnpj(cnpj);
      return { ...d, aviso: situacaoInativa(d.situacao) ? `Situação cadastral na Receita: ${d.situacao}. Confirme antes de emitir.` : "" };
    } catch (e) {
      if (e instanceof CnpjNaoEncontrado) throw new ApiError(404, e.message);
      if (e instanceof CnpjIndisponivel) throw new ApiError(502, e.message);
      throw e;
    }
  });
}
