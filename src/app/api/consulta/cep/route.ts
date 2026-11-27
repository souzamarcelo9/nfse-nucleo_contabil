import { ApiError, responder, usuarioDaRequisicao } from "@/server/http";
import { apenasDigitos } from "@/lib/nfse/util";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return responder(async () => {
    await usuarioDaRequisicao(req);
    const cep = apenasDigitos(new URL(req.url).searchParams.get("cep"));
    if (cep.length !== 8) throw new ApiError(400, "CEP inválido.");
    const r = await fetch(`https://brasilapi.com.br/api/cep/v1/${cep}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!r || !r.ok) throw new ApiError(r?.status === 404 ? 404 : 502, r?.status === 404 ? "CEP não encontrado." : "Consulta de CEP indisponível. Preencha manualmente.");
    const d = await r.json();
    return { cep, logradouro: d.street || "", bairro: d.neighborhood || "", municipio: d.city || "", uf: d.state || "" };
  });
}
