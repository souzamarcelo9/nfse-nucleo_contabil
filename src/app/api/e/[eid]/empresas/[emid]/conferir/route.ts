import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { carregarEmpresa } from "@/server/emissao";
import { lerCredencial } from "@/server/certificados";
import { consultarParametrizacao } from "@/lib/nfse/providers/nacional/sefin";
import { apenasDigitos } from "@/lib/nfse/util";
import { agoraSaoPaulo } from "@/lib/nfse/util";

export const runtime = "nodejs";
export const maxDuration = 30;

/** "Conferir no município": pergunta ao ADN se o serviço + código complementar têm alíquota
 * parametrizada (= o município administra o código) antes de tentar emitir. */
export async function POST(req: Request, { params }: { params: Promise<{ eid: string; emid: string }> }) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const { cTribNac, cTribMun } = await lerJson<{ cTribNac?: string; cTribMun?: string }>(req);
    const nac = apenasDigitos(cTribNac), mun = apenasDigitos(cTribMun || "000").padStart(3, "0");
    if (nac.length !== 6 || mun.length !== 3) throw new ApiError(400, "Informe o código nacional (6 dígitos) e o complementar (3 dígitos).");
    const empresa = await carregarEmpresa(eid, emid);
    const cred = await lerCredencial(eid, emid).catch(() => { throw new ApiError(400, "Importe o certificado da empresa para conferir no município."); });
    const r = await consultarParametrizacao({
      ambiente: empresa.ambiente === "producao" ? "producao" : "homologacao",
      codigoMunicipio: empresa.codigoMunicipio, codigoServico9: `${nac}${mun}`, competencia: agoraSaoPaulo().data, cred,
    });
    return r;
  });
}
