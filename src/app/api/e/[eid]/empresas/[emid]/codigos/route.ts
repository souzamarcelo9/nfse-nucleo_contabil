import { ApiError, exigirMembro, idValido, lerJson, responder } from "@/server/http";
import { carregarEmpresa } from "@/server/emissao";
import { lerCredencial } from "@/server/certificados";
import { descobrirCodigosMunicipais } from "@/server/codigos-municipais";
import { agoraSaoPaulo, apenasDigitos } from "@/lib/nfse/util";
import { servicoPorCodigo } from "@/lib/nfse/servicos";

export const runtime = "nodejs";
export const maxDuration = 60;

/** "Ver códigos do município": lista os códigos complementares (cTribMun) que o município administra para o serviço. */
export async function POST(req: Request, { params }: { params: Promise<{ eid: string; emid: string }> }) {
  return responder(async () => {
    const { eid, emid } = await params;
    await exigirMembro(req, eid, ["admin", "operador"]);
    if (!idValido(emid)) throw new ApiError(400, "Empresa inválida.");
    const { cTribNac, atualizar } = await lerJson<{ cTribNac?: string; atualizar?: boolean }>(req);
    const nac = apenasDigitos(cTribNac);
    if (!servicoPorCodigo(nac)) throw new ApiError(400, "Escolha um serviço da lista nacional.");
    const empresa = await carregarEmpresa(eid, emid);
    const cred = await lerCredencial(eid, emid).catch(() => { throw new ApiError(400, "Importe o certificado da empresa para consultar o município."); });
    return descobrirCodigosMunicipais({
      escritorioId: eid, empresaId: emid, ambiente: empresa.ambiente === "producao" ? "producao" : "homologacao",
      codigoMunicipio: empresa.codigoMunicipio, cTribNac: nac, competencia: agoraSaoPaulo().data, cred, atualizar: atualizar === true,
    });
  });
}
