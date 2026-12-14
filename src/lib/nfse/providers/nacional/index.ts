/**
 * Provedor "nacional": NFS-e Padrão Nacional (Sefin Nacional).
 *
 * Comportamentos aprendidos em produção restrita e mantidos aqui:
 *  - Inscrição Municipal: a Sefin recusa a IM quando o município não tem
 *    cadastro complementar no CNC (E0120) e exige quando tem (E0116). Começa
 *    como já funcionou para a empresa e refaz do outro jeito se vier um deles
 *    (nada é emitido numa rejeição, então não há risco de duplicar a nota).
 *  - Assinatura: a documentação não fixa SHA-1 ou SHA-256. Tenta o que já
 *    funcionou (ou SHA-1) e, se vier E0714/E0715/E0716, tenta o outro.
 *  - Idempotência: se a mesma DPS é reenviada (resposta perdida), consulta
 *    antes na Sefin se ela já virou NFS-e.
 */
import { agoraSaoPaulo } from "../../util";
import { LAYOUTS, LAYOUT_PADRAO } from "../../layouts";
import { municipioDoEvento } from "../../evento";
import { municipioPorIbge } from "../../municipios";
import { montarIdDps } from "../../layouts/dps-1.01";
import type { ProvedorNfse, ResultadoEmissao } from "../types";
import { assinarDps, assinarPedidoEvento, type AlgoritmoAssinatura } from "./assinatura";
import { ESQUEMA_PADRAO } from "../../layouts/dps-1.01";
import { nfseConfereComEntrada } from "../../xml/confere";
import { baixarDanfse, consultarPorIdDps, enviarDps, enviarEvento, extrairDadosNfse } from "./sefin";
import { resumirErros } from "./erros";

const REDE = /certificate|SSL|TLS|handshake|ECONN|ENOTFOUND|ETIMEDOUT|socket|timeout/i;

export const provedorNacional: ProvedorNfse = {
  id: "nacional",

  async emitir({ empresa, cred, entrada, ambiente, numero }): Promise<ResultadoEmissao> {
    const mun = municipioPorIbge(empresa.codigoMunicipio);
    const layout = LAYOUTS[mun.layout || LAYOUT_PADRAO];
    const idDps = montarIdDps({ cLocEmi: empresa.codigoMunicipio, cnpj: empresa.cnpj, serie: numero.serie, nDPS: numero.nDPS });

    // Reenvio da mesma DPS: confere antes se ela já virou NFS-e.
    if (numero.reaproveitada) {
      try {
        const ja = await consultarPorIdDps({ ambiente, idDps, cred });
        if (ja.encontrada && ja.nfseXml && nfseConfereComEntrada(ja.nfseXml, entrada)) {
          return { ok: true, chaveAcesso: ja.chaveAcesso, idDps, nfseXml: ja.nfseXml, dpsXml: "", erros: [], resumo: "NFS-e recuperada na Sefin (DPS já processada).", alertas: [] };
        }
      } catch { /* a consulta prévia é só uma garantia extra: segue com o envio */ }
    }

    const { dhEmi, data } = agoraSaoPaulo();
    const cTribMun = entrada.cTribMun || (mun.cTribMunObrigatorio ? mun.sugerirCTribMun(entrada.cTribNac) : "");
    let esquema = { ...ESQUEMA_PADRAO[ambiente], ...(empresa.nfseEsquema?.[ambiente] || {}) };
    const montar = (incluirIM: boolean) => layout.montarDpsXml({
      esquema,
      ambiente, dhEmi, dCompet: entrada.dCompet || data, empresa, nDPS: numero.nDPS, serie: numero.serie,
      incluirIM, cTribNac: entrada.cTribNac, cTribMun, discriminacao: entrada.discriminacao,
      valor: entrada.valor, issRetido: entrada.issRetido, irrf: entrada.irrfValor, tomador: entrada.tomador,
      // Evento: o local da prestação é o município do endereço do evento (E0398 exige que o CEP pertença a ele).
      imovel: entrada.imovel, semIbsCbs: entrada.semIbsCbs, atvEvento: entrada.atvEvento, cLocPrestacao: municipioDoEvento(entrada.atvEvento) || undefined,
    });

    let incluirIM = empresa.nfseEnviaIM === true;
    let dpsXml = montar(incluirIM);
    const preferido: AlgoritmoAssinatura = empresa.nfseAssinatura === "sha256" ? "sha256" : "sha1";
    const ordem: AlgoritmoAssinatura[] = [preferido, preferido === "sha1" ? "sha256" : "sha1"];

    let resultado: Awaited<ReturnType<typeof enviarDps>> | null = null;
    let assinada = dpsXml;
    let usado: AlgoritmoAssinatura = preferido;
    try {
      for (let volta = 0; volta < 4; volta++) {
        for (const alg of ordem) {
          assinada = assinarDps(dpsXml, cred.keyPem, cred.certPem, alg);
          resultado = await enviarDps({ ambiente, dpsAssinadaXml: assinada, cred });
          usado = alg;
          const erroAssinatura = !resultado.ok && resultado.erros.some((e) => /^E07(14|15|16)$/.test(e.codigo));
          if (resultado.ok || !erroAssinatura) break;
        }
        const codigos = resultado && !resultado.ok ? resultado.erros.map((e) => e.codigo) : [];
        if (codigos.includes("E0120") && incluirIM) { incluirIM = false; dpsXml = montar(false); continue; }
        if (codigos.includes("E0116") && !incluirIM && empresa.inscricaoMunicipal) { incluirIM = true; dpsXml = montar(true); continue; }
        // E1235 (esquema XML): a Sefin diz qual campo do DPS sobra ou falta. Ajusta e reenvia (ex.: produção ainda no esquema antigo).
        if (codigos.includes("E1235") && resultado && !resultado.ok) {
          const texto = JSON.stringify(resultado.erros);
          const ant = esquema;
          if (/invalid child element .?finNFSe/i.test(texto)) esquema = { finNFSe: false, indDest: false };
          else if (/invalid child element .?indDest/i.test(texto)) esquema = { ...esquema, indDest: false };
          else if (/expected:[^)]*indDest/i.test(texto) && /invalid child element .?serv/i.test(texto)) esquema = { ...esquema, indDest: true };
          else if (/expected:[^)]*finNFSe/i.test(texto)) esquema = { ...esquema, finNFSe: true };
          if (esquema.finNFSe !== ant.finNFSe || esquema.indDest !== ant.indDest) { dpsXml = montar(incluirIM); continue; }
        }
        break;
      }
    } catch (err) {
      const msg = (err as Error).message || String(err);
      return {
        ok: false, dpsXml: assinada, erros: [], bruto: "",
        resumo: REDE.test(msg)
          ? `Não foi possível conectar à Sefin Nacional (${msg}). Tente novamente em instantes — o número da DPS é reaproveitado, então não há risco de nota duplicada.`
          : `Falha ao enviar à Sefin Nacional: ${msg}`,
        falhaDeRede: msg,
      };
    }

    if (resultado!.ok) {
      const r = resultado as Extract<typeof resultado, { ok: true }>;
      return { ok: true, http: r.http, chaveAcesso: r.chaveAcesso, idDps: r.idDps || idDps, nfseXml: r.nfseXml, dpsXml: assinada, erros: [], resumo: "NFS-e emitida.", alertas: r.alertas, algoritmoUsado: usado, enviouIM: incluirIM, esquemaUsado: esquema };
    }
    const f = resultado as Extract<typeof resultado, { ok: false }>;
    return { ok: false, http: f.http, dpsXml: assinada, erros: f.erros, bruto: f.bruto, resumo: resumirErros(f.erros, f.http), algoritmoUsado: usado, enviouIM: incluirIM, esquemaUsado: esquema };
  },

  async cancelar({ empresa, cred, ambiente, chaveAcesso, cMotivo, xMotivo }) {
    const mun = municipioPorIbge(empresa.codigoMunicipio);
    const layout = LAYOUTS[mun.layout || LAYOUT_PADRAO];
    const { dhEmi } = agoraSaoPaulo();
    const pedido = layout.montarPedidoCancelamentoXml({ ambiente, dhEvento: dhEmi, cnpjAutor: empresa.cnpj, chaveAcesso, cMotivo, xMotivo });
    const preferido: AlgoritmoAssinatura = empresa.nfseAssinatura === "sha256" ? "sha256" : "sha1";
    const ordem: AlgoritmoAssinatura[] = [preferido, preferido === "sha1" ? "sha256" : "sha1"];
    let assinado = pedido;
    try {
      let r: Awaited<ReturnType<typeof enviarEvento>> | null = null;
      for (const alg of ordem) {
        assinado = assinarPedidoEvento(pedido, cred.keyPem, cred.certPem, alg);
        r = await enviarEvento({ ambiente, chaveAcesso, pedidoAssinadoXml: assinado, cred });
        const erroAssinatura = !r.ok && r.erros.some((e) => /^E07(14|15|16)$/.test(e.codigo));
        if (r.ok || !erroAssinatura) break;
      }
      if (r!.ok) return { ok: true, http: r!.http, eventoXml: (r as { eventoXml: string }).eventoXml, pedidoXml: assinado, erros: [], resumo: "Cancelamento registrado." };
      const f = r as Extract<typeof r, { ok: false }>;
      return { ok: false, http: f.http, pedidoXml: assinado, erros: f.erros, bruto: f.bruto, resumo: resumirErros(f.erros, f.http) };
    } catch (err) {
      const msg = (err as Error).message || String(err);
      return { ok: false, pedidoXml: assinado, erros: [], resumo: `Falha ao enviar o cancelamento: ${msg}`, falhaDeRede: msg };
    }
  },

  async danfse({ ambiente, chaveAcesso, cred }) {
    const r = await baixarDanfse({ ambiente, chave: chaveAcesso, cred });
    return r.ok ? { ok: true, pdf: r.pdf } : { ok: false, http: r.http, mensagem: r.mensagem };
  },
};

export { extrairDadosNfse };
