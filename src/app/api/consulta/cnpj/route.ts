import { ApiError, responder, usuarioDaRequisicao } from "@/server/http";
import { apenasDigitos, validarCnpj } from "@/lib/nfse/util";

export const runtime = "nodejs";

/** Consulta pública de CNPJ (BrasilAPI) para auto-preenchimento de cadastros. */
export async function GET(req: Request) {
  return responder(async () => {
    await usuarioDaRequisicao(req);
    const cnpj = apenasDigitos(new URL(req.url).searchParams.get("cnpj"));
    if (!validarCnpj(cnpj)) throw new ApiError(400, "CNPJ inválido.");
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!r || !r.ok) throw new ApiError(r?.status === 404 ? 404 : 502, r?.status === 404 ? "CNPJ não encontrado." : "Consulta de CNPJ indisponível no momento. Preencha manualmente.");
    const d = await r.json();
    return {
      cnpj, razaoSocial: d.razao_social || "", nomeFantasia: d.nome_fantasia || "", email: d.email || "", telefone: apenasDigitos(d.ddd_telefone_1 || ""),
      endereco: { cep: apenasDigitos(d.cep), logradouro: [d.descricao_tipo_de_logradouro, d.logradouro].filter(Boolean).join(" "), numero: d.numero || "", complemento: d.complemento || "", bairro: d.bairro || "", municipio: d.municipio || "", uf: d.uf || "", codigoMunicipio: d.codigo_municipio_ibge ? String(d.codigo_municipio_ibge) : "" },
      situacao: d.descricao_situacao_cadastral || "",
    };
  });
}
