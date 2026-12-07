import { ApiError, responder, usuarioDaRequisicao } from "@/server/http";
import { apenasDigitos } from "@/lib/nfse/util";

export const runtime = "nodejs";

const get = (url: string) => fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);

/** Consulta de CEP: ViaCEP (traz o código IBGE do município) e, se falhar, BrasilAPI (sem o código IBGE). */
export async function GET(req: Request) {
  return responder(async () => {
    await usuarioDaRequisicao(req);
    const cep = apenasDigitos(new URL(req.url).searchParams.get("cep"));
    if (cep.length !== 8) throw new ApiError(400, "CEP inválido.");
    const v = await get(`https://viacep.com.br/ws/${cep}/json/`);
    if (v?.ok) {
      const d = await v.json().catch(() => null);
      if (d && !d.erro) return { cep, logradouro: d.logradouro || "", bairro: d.bairro || "", municipio: d.localidade || "", uf: d.uf || "", codigoMunicipio: apenasDigitos(d.ibge) };
    }
    const r = await get(`https://brasilapi.com.br/api/cep/v1/${cep}`);
    if (!r || !r.ok) throw new ApiError(v?.ok || r?.status === 404 ? 404 : 502, v?.ok || r?.status === 404 ? "CEP não encontrado." : "Consulta de CEP indisponível. Preencha manualmente.");
    const d = await r.json();
    return { cep, logradouro: d.street || "", bairro: d.neighborhood || "", municipio: d.city || "", uf: d.state || "", codigoMunicipio: "" };
  });
}
