/**
 * DANFSe (Documento Auxiliar da NFS-e) gerado localmente a partir do XML da NFS-e,
 * como prevê a NT 008/2026 (a API do ADN que devolvia o PDF foi suspensa em 15/07/2026).
 * Layout simplificado nos blocos mínimos da NT: identificação, prestador, tomador,
 * serviço, tributação, valores, informações complementares e QR Code de consulta pública.
 * Para o leiaute gráfico idêntico ao oficial, valide com a contabilidade/município.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { apenasDigitos, formatarCpfCnpj, formatarMoeda } from "./util";

const desesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Primeiro valor da tag dentro do trecho (ou ""). */
function tag(xml: string | undefined, nome: string): string {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
  return m ? desesc(m[1].trim()) : "";
}
/** Trecho interno do primeiro grupo com esse nome. */
function grupo(xml: string | undefined, nome: string): string {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`));
  return m ? m[1] : "";
}

export interface DadosDanfse {
  chave: string; numero: string; competencia: string; emissao: string; processamento: string;
  nDPS: string; serie: string; ambiente: "producao" | "homologacao"; situacao: string;
  municipioEmissor: string; localPrestacao: string;
  prestador: { doc: string; im: string; nome: string; fantasia: string; endereco: string; fone: string; email: string; simples: string };
  tomador: { doc: string; nome: string; endereco: string; fone: string; email: string };
  servico: { cTribNac: string; xTribNac: string; cTribMun: string; descricao: string };
  tributacao: { issqn: string; retencao: string; aliquota: string; baseCalculo: string; valorIss: string; pTotTribSN: string };
  valorServico: number; valorLiquido: number;
}

const num = (s: string) => Number(s.replace(",", ".")) || 0;
const dataBr = (iso: string) => { const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? " " + m[4] : ""}` : iso; };
const endereco = (g: string) => {
  const l = [tag(g, "xLgr"), tag(g, "nro"), tag(g, "xCpl")].filter(Boolean).join(", ");
  const r = [tag(g, "xBairro"), [tag(g, "xMun"), tag(g, "UF")].filter(Boolean).join("/"), tag(g, "CEP") && `CEP ${tag(g, "CEP").replace(/^(\d{5})(\d{3})$/, "$1-$2")}`].filter(Boolean).join(" · ");
  return [l, r].filter(Boolean).join(" — ");
};

export function extrairDadosDanfse(nfseXml: string): DadosDanfse {
  const inf = grupo(nfseXml, "infNFSe");
  const idChave = (nfseXml.match(/<infNFSe[^>]*\sId="NFS(\d{50})"/) || [])[1] || "";
  const dps = grupo(inf, "infDPS");
  const emit = grupo(inf, "emit");
  const toma = grupo(dps, "toma");
  const serv = grupo(dps, "serv");
  const valoresNfse = grupo(inf, "valores");
  const valoresDps = grupo(dps, "valores");
  const tribMun = grupo(valoresDps, "tribMun");
  const vServ = num(tag(grupo(valoresDps, "vServPrest"), "vServ"));
  const ret = tag(tribMun, "tpRetISSQN");
  const sn = tag(grupo(dps, "regTrib"), "opSimpNac");
  return {
    chave: idChave, numero: tag(inf, "nNFSe"), competencia: dataBr(tag(dps, "dCompet")), emissao: dataBr(tag(dps, "dhEmi")), processamento: dataBr(tag(inf, "dhProc")),
    nDPS: tag(dps, "nDPS"), serie: tag(dps, "serie"), ambiente: tag(dps, "tpAmb") === "1" ? "producao" : "homologacao",
    situacao: tag(inf, "cStat") === "100" || !tag(inf, "cStat") ? "NFS-e gerada" : `Situação ${tag(inf, "cStat")}`,
    municipioEmissor: tag(inf, "xLocEmi"), localPrestacao: tag(inf, "xLocPrestacao"),
    prestador: {
      doc: tag(emit, "CNPJ") || tag(emit, "CPF"), im: tag(emit, "IM"), nome: tag(emit, "xNome"), fantasia: tag(emit, "xFant"),
      endereco: endereco(grupo(emit, "enderNac")), fone: tag(emit, "fone"), email: tag(emit, "email"),
      simples: sn === "3" ? "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)" : sn === "2" ? "Optante - Microempreendedor Individual (MEI)" : sn === "1" ? "Não optante" : "",
    },
    tomador: { doc: tag(toma, "CNPJ") || tag(toma, "CPF"), nome: tag(toma, "xNome"), endereco: endereco(grupo(toma, "end")), fone: tag(toma, "fone"), email: tag(toma, "email") },
    servico: { cTribNac: tag(serv, "cTribNac"), xTribNac: tag(inf, "xTribNac"), cTribMun: tag(serv, "cTribMun"), descricao: tag(serv, "xDescServ") },
    tributacao: {
      issqn: tag(tribMun, "tribISSQN") === "1" ? "Operação tributável" : tag(tribMun, "tribISSQN"),
      retencao: ret === "2" ? "Retido pelo tomador" : "Não retido",
      aliquota: tag(valoresNfse, "pAliqAplic"), baseCalculo: tag(valoresNfse, "vBC"), valorIss: tag(valoresNfse, "vISSQN"),
      pTotTribSN: tag(grupo(valoresDps, "totTrib"), "pTotTribSN"),
    },
    valorServico: vServ, valorLiquido: num(tag(valoresNfse, "vLiq")) || vServ,
  };
}

const COR = rgb(0.06, 0.28, 0.27), CINZA = rgb(0.42, 0.45, 0.47), LINHA = rgb(0.82, 0.85, 0.86);

function quebrar(texto: string, fonte: PDFFont, tam: number, larg: number): string[] {
  const out: string[] = [];
  for (const par of texto.replace(/\r/g, "").split("\n")) {
    let atual = "";
    for (const pal of par.split(/\s+/)) {
      const t = atual ? `${atual} ${pal}` : pal;
      if (fonte.widthOfTextAtSize(t, tam) <= larg) atual = t;
      else { if (atual) out.push(atual); atual = pal; }
    }
    out.push(atual);
  }
  return out;
}
/** pdf-lib (fonte padrão) só aceita WinAnsi: troca o que estiver fora. */
const seguro = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ€–—‘’“”•…]/g, "?");

export async function gerarDanfsePdf(nfseXml: string): Promise<Buffer> {
  const d = extrairDadosDanfse(nfseXml);
  if (!d.chave || !d.numero) throw new Error("XML da NFS-e sem chave/número: não é possível gerar o DANFSe.");
  const pdf = await PDFDocument.create();
  pdf.setTitle(`DANFSe ${d.numero}`); pdf.setProducer("Núcleo NFS-e");
  const reg = await pdf.embedFont(StandardFonts.Helvetica), neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page: PDFPage = pdf.addPage([595.28, 841.89]);
  const M = 28, W = 595.28 - 2 * M;
  let y = 841.89 - M;

  const txt = (t: string, x: number, yy: number, o: { f?: PDFFont; s?: number; c?: any } = {}) => page.drawText(seguro(t), { x, y: yy, size: o.s ?? 8.5, font: o.f ?? reg, color: o.c ?? rgb(0.1, 0.12, 0.13) });
  const titulo = (t: string) => { page.drawRectangle({ x: M, y: y - 13, width: W, height: 13, color: COR }); txt(t.toUpperCase(), M + 5, y - 9.5, { f: neg, s: 7.5, c: rgb(1, 1, 1) }); y -= 13; };
  /** Linha de campos rotulados lado a lado: [rótulo, valor, fração da largura]. */
  const linha = (campos: [string, string, number][]) => {
    let x = M; let alt = 0; const blocos = campos.map(([r, v, f]) => { const w = W * f; const ls = quebrar(v || "—", reg, 8.5, w - 8); alt = Math.max(alt, ls.length); return { r, ls, w }; });
    const h = 11 + alt * 10.5 + 3;
    for (const b of blocos) { txt(b.r, x + 4, y - 9, { s: 6.5, c: CINZA }); b.ls.forEach((l, i) => txt(l, x + 4, y - 19 - i * 10.5)); x += b.w; }
    page.drawLine({ start: { x: M, y: y - h }, end: { x: M + W, y: y - h }, thickness: 0.5, color: LINHA });
    y -= h;
  };

  // Cabeçalho
  txt("DANFSe v2.0", M, y - 14, { f: neg, s: 15, c: COR });
  txt("Documento Auxiliar da Nota Fiscal de Serviço Eletrônica", M, y - 27, { s: 8.5, c: CINZA });
  txt(`${d.municipioEmissor || "Município emissor"} · ${d.ambiente === "producao" ? "Ambiente de produção" : "AMBIENTE DE TESTE - sem validade fiscal"}`, M, y - 39, { s: 8.5, f: d.ambiente === "producao" ? reg : neg, c: d.ambiente === "producao" ? CINZA : rgb(0.7, 0.35, 0) });
  const consulta = `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${d.chave}`;
  const qr = QRCode.create(consulta, { errorCorrectionLevel: "M" });
  const n = qr.modules.size, lado = 58, cel = lado / (n + 8), qx = M + W - lado, qy = y - 6 - lado;
  page.drawRectangle({ x: qx, y: qy, width: lado, height: lado, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) page.drawRectangle({ x: qx + (c + 4) * cel, y: qy + lado - (r + 5) * cel, width: cel + 0.05, height: cel + 0.05, color: rgb(0, 0, 0) });
  txt("Consulta pública", qx - 2, qy - 8, { s: 6, c: CINZA });
  y -= 50;
  page.drawLine({ start: { x: M, y: y - 6 }, end: { x: M + W, y: y - 6 }, thickness: 1, color: COR });
  y -= 14;

  titulo("Identificação da NFS-e");
  linha([["Chave de acesso", d.chave.replace(/(\d{4})(?=\d)/g, "$1 "), 1]]);
  linha([["Número da NFS-e", d.numero, 0.2], ["Competência", d.competencia, 0.2], ["Emissão da NFS-e", d.processamento || d.emissao, 0.3], ["Situação", d.situacao, 0.3]]);
  linha([["Número da DPS", d.nDPS, 0.2], ["Série da DPS", d.serie, 0.2], ["Emissão da DPS", d.emissao, 0.3], ["Local de prestação", d.localPrestacao || d.municipioEmissor, 0.3]]);

  titulo("Prestador do serviço (emitente)");
  linha([["CNPJ/CPF", formatarCpfCnpj(d.prestador.doc), 0.25], ["Inscrição municipal", d.prestador.im, 0.2], ["Nome / razão social", d.prestador.nome, 0.55]]);
  linha([["Endereço", d.prestador.endereco, 0.55], ["Telefone", d.prestador.fone, 0.15], ["E-mail", d.prestador.email, 0.3]]);
  linha([["Simples Nacional", d.prestador.simples, 1]]);

  titulo("Tomador do serviço");
  linha([["CNPJ/CPF", d.tomador.doc ? formatarCpfCnpj(d.tomador.doc) : "Não identificado", 0.25], ["Nome / razão social", d.tomador.nome, 0.75]]);
  if (d.tomador.endereco || d.tomador.email || d.tomador.fone) linha([["Endereço", d.tomador.endereco, 0.55], ["Telefone", d.tomador.fone, 0.15], ["E-mail", d.tomador.email, 0.3]]);

  titulo("Serviço prestado");
  linha([["Código de tributação nacional", `${d.servico.cTribNac.replace(/^(\d{2})(\d{2})(\d{2})$/, "$1.$2.$3")}${d.servico.xTribNac ? " - " + d.servico.xTribNac : ""}`, 0.75], ["Código municipal", d.servico.cTribMun, 0.25]]);
  linha([["Descrição do serviço", d.servico.descricao, 1]]);

  titulo("Tributação municipal (ISSQN)");
  linha([["Tributação do ISSQN", d.tributacao.issqn, 0.3], ["Retenção do ISSQN", d.tributacao.retencao, 0.25], ["Alíquota aplicada", d.tributacao.aliquota ? `${d.tributacao.aliquota}%` : "—", 0.2], ["Valor do ISSQN", d.tributacao.valorIss ? formatarMoeda(num(d.tributacao.valorIss)) : "—", 0.25]]);

  titulo("Valor total da NFS-e");
  linha([["Valor do serviço", formatarMoeda(d.valorServico), 0.34], ["Base de cálculo ISSQN", d.tributacao.baseCalculo ? formatarMoeda(num(d.tributacao.baseCalculo)) : "—", 0.33], ["Valor líquido", formatarMoeda(d.valorLiquido), 0.33]]);

  titulo("Informações complementares");
  const info = d.tributacao.pTotTribSN ? `Totais aproximados dos tributos (Simples Nacional): ${d.tributacao.pTotTribSN.replace(".", ",")}% (Lei 12.741/2012).` : "Totais aproximados dos tributos: não informado.";
  linha([["", info + "\nIBS/CBS: não destacados nesta NFS-e.", 1]]);
  y -= 8;
  txt("Para verificar a autenticidade, leia o QR Code ou acesse nfse.gov.br/ConsultaPublica e informe a chave de acesso.", M, y - 6, { s: 7, c: CINZA });
  return Buffer.from(await pdf.save());
}
