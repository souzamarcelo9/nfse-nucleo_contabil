/**
 * DANFSe v2.0 (Documento Auxiliar da NFS-e) gerado localmente a partir do XML da NFS-e, no leiaute da
 * NT 008/2026 do CGNFS-e (a API do ADN que devolvia o PDF foi suspensa em 15/07/2026).
 * Fontes: Helvetica (equivalente métrico do Arial), títulos de bloco 7 pt, títulos de campo 6 pt, conteúdo 7 pt;
 * linhas 0,5 pt, borda 1 pt, sombreamento cinza claro (5%); campos sem informação aparecem com "-".
 */
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { LOGO_NFSE_PNG_B64 } from "./danfse-logo";
import { MUNICIPIOS_IBGE } from "./municipios-ibge";
import { formatarCpfCnpj, formatarMoeda } from "./util";
import { grupo, numero, tag } from "./xml/tags";

// ---------- extração ----------
const T = (s: string) => (s ? s : "-");
const lim = (s: string, n: number) => (s.length > n ? s.slice(0, n - 3) + "..." : s);
const pct = (s: string) => (s ? `${numero(s).toFixed(2).replace(".", ",")} %` : "-");
const moeda = (s: string) => (s ? formatarMoeda(numero(s)) : "-");
const dataBr = (iso: string, comHora = false) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?/);
  return m ? `${m[3]}/${m[2]}/${m[1]}${comHora && m[4] ? " " + m[4] : ""}` : iso || "-";
};
const cep = (c: string) => { const d = c.replace(/\D/g, ""); return d.length === 8 ? d.replace(/^(\d{2})(\d{3})(\d{3})$/, "$1.$2-$3") : d; };
const ibge = (c: string) => { const d = c.replace(/\D/g, ""); return d.length === 7 ? d.replace(/^(\d{2})(\d{5})$/, "$1.$2") : d; };
const fone = (f: string) => { const d = f.replace(/\D/g, ""); return d.length === 11 ? d.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3") : d.length === 10 ? d.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3") : f; };
const docFmt = (d: string) => (d.replace(/\D/g, "").length === 14 || d.replace(/\D/g, "").length === 11 ? formatarCpfCnpj(d) : d);
const nbs = (c: string) => { const d = c.replace(/\D/g, ""); return d.length === 9 ? d.replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3.$4") : d; };
const nomeMun = (cMun: string) => { const m = MUNICIPIOS_IBGE[cMun]; return m ? `${m[0]} / ${m[1]}` : cMun ? `IBGE ${cMun}` : ""; };

const REGIME_AP: Record<string, string> = {
  "1": "Regime de apuração dos tributos federais e municipal pelo Simples Nacional",
  "2": "Regime de apuração dos tributos federais pelo SN e o ISSQN pela NFS-e conforme respectiva legislação municipal",
  "3": "Regime de apuração dos tributos federais e municipal pela NFS-e conforme respectivas legislações federal e municipal de cada tributo",
};
const SIMPLES: Record<string, string> = { "1": "Não Optante", "2": "Optante - Microempreendedor Individual (MEI)", "3": "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)" };
const RET_ISS: Record<string, string> = { "1": "Não Retido", "2": "Retido pelo Tomador", "3": "Retido pelo Intermediário" };
const TRIB_ISS: Record<string, string> = { "1": "Operação Tributável", "2": "Imunidade", "3": "Exportação de Serviço", "4": "Não Incidência" };
const RET_PC: Record<string, string> = {
  "0": "0 - PIS/COFINS/CSLL Não Retidos", "1": "1 - PIS/COFINS Retidos", "2": "2 - PIS/COFINS Não Retidos", "3": "3 - PIS/COFINS/CSLL Retidos",
  "4": "4 - PIS/COFINS Retidos, CSLL Não Retido", "5": "5 - PIS/COFINS Não Retidos, CSLL Retido",
};
const EMITENTE: Record<string, string> = { "1": "Prestador", "2": "Tomador", "3": "Intermediário" };

export interface PessoaDanfse { doc: string; im: string; fone: string; nome: string; municipio: string; ibgeCep: string; endereco: string; email: string }

function pessoa(g: string, ufPadrao = "", xMunPadrao = "", cMunPadrao = ""): PessoaDanfse {
  const end = grupo(g, "end") || grupo(g, "enderNac");
  const cMun = tag(end, "cMun") || cMunPadrao;
  const uf = tag(end, "UF");
  const mun = tag(end, "xMun") || (cMun && cMun === cMunPadrao && xMunPadrao ? `${xMunPadrao} / ${uf || ufPadrao}` : nomeMun(cMun));
  const ender = [tag(end, "xLgr"), tag(end, "nro"), tag(end, "xCpl"), tag(end, "xBairro")].filter(Boolean).join(", ");
  return {
    doc: docFmt(tag(g, "CNPJ") || tag(g, "CPF") || tag(g, "NIF")), im: tag(g, "IM"), fone: fone(tag(g, "fone")), nome: tag(g, "xNome"),
    municipio: mun, ibgeCep: [ibge(cMun), cep(tag(end, "CEP"))].filter(Boolean).join(" / "), endereco: ender, email: tag(g, "email"),
  };
}

export interface DadosDanfse {
  chave: string; numero: string; competencia: string; emissaoNfse: string; nDPS: string; serie: string; emissaoDps: string;
  emitente: string; situacao: string; finalidade: string; ambGer: string; tpAmb: string; municipioEmissor: string;
  prestador: PessoaDanfse & { simples: string; regime: string };
  tomador: PessoaDanfse | null; destinatario: PessoaDanfse | null; destinatarioProprio: boolean; intermediario: PessoaDanfse | null;
  servico: { codigo: string; nbs: string; local: string; descCodigo: string; descricao: string };
  iss: { tipo: string; incidencia: string; bc: string; aliquota: string; retencao: string; apurado: string };
  federal: { irrf: string; cp: string; csll: string; pis: string; cofins: string; descPc: string };
  ibscbs: null | string[]; // 14 campos já formatados, na ordem da norma
  total: { servico: string; descIncond: string; descCond: string; retencoes: string; liquido: string; ibscbs: string; liquidoMaisIbscbs: string };
  complementares: string;
}

export function extrairDadosDanfse(nfseXml: string): DadosDanfse {
  const inf = grupo(nfseXml, "infNFSe");
  const chave = (nfseXml.match(/<infNFSe[^>]*\sId="NFS(\d{50})"/) || [])[1] || "";
  const semDps = inf.replace(/<DPS[\s\S]*<\/DPS>/, "");
  const dps = grupo(inf, "infDPS");
  const emit = grupo(semDps, "emit");
  const toma = grupo(dps, "toma");
  const vNfse = grupo(semDps, "valores");
  const vDps = grupo(dps, "valores");
  const tribMun = grupo(vDps, "tribMun");
  const tribFed = grupo(vDps, "tribFed");
  const serv = grupo(dps, "serv");
  const ibsDps = grupo(dps, "IBSCBS");
  const ibsNfse = grupo(semDps, "IBSCBS") || grupo(vNfse, "IBSCBS");
  const gi = ibsNfse || "";
  const xLocEmi = tag(semDps, "xLocEmi"), cLocEmi = tag(dps, "cLocEmi");
  const ufEmit = tag(grupo(emit, "enderNac"), "UF") || (MUNICIPIOS_IBGE[cLocEmi]?.[1] ?? "");
  const cod = tag(serv, "cTribNac"), codFmt = cod.replace(/^(\d{2})(\d{2})(\d{2})$/, "$1.$2.$3");
  const sn = tag(grupo(dps, "regTrib"), "opSimpNac");
  const pTot = tag(grupo(vDps, "totTrib"), "pTotTribSN");
  const base = tag(gi, "vBC");
  const vIBSTot = tag(gi, "vIBSTot") || tag(gi, "vIBS");
  const vCBS = tag(gi, "vCBS");
  const totIbs = gi ? (numero(vIBSTot) + numero(vCBS)).toFixed(2) : "";
  const liq = tag(vNfse, "vLiq") || tag(grupo(vDps, "vServPrest"), "vServ");
  const dest = grupo(ibsDps, "dest");
  const interm = grupo(dps, "interm");
  const localInc = tag(gi, "xLocalidadeIncid") || tag(gi, "xLocIncid");
  return {
    chave, numero: tag(semDps, "nNFSe"), competencia: dataBr(tag(dps, "dCompet")), emissaoNfse: dataBr(tag(semDps, "dhProc"), true),
    nDPS: tag(dps, "nDPS"), serie: tag(dps, "serie"), emissaoDps: dataBr(tag(dps, "dhEmi"), true),
    emitente: EMITENTE[tag(dps, "tpEmit")] || "Prestador", situacao: !tag(semDps, "cStat") || tag(semDps, "cStat") === "100" ? "NFS-e Gerada" : `Situação ${tag(semDps, "cStat")}`,
    finalidade: { "0": "NFS-e regular", "1": "NFS-e de crédito", "2": "NFS-e de débito" }[tag(dps, "finNFSe") || tag(ibsDps, "finNFSe") || "0"] || "NFS-e regular",
    ambGer: tag(semDps, "ambGer"), tpAmb: tag(dps, "tpAmb"), municipioEmissor: [xLocEmi, ufEmit].filter(Boolean).join(" - "),
    prestador: { ...pessoa(emit, ufEmit, xLocEmi, cLocEmi), simples: SIMPLES[sn] || "-", regime: REGIME_AP[tag(grupo(dps, "regTrib"), "regApTribSN")] || "-" },
    tomador: toma ? pessoa(toma, ufEmit, xLocEmi, cLocEmi) : null,
    destinatario: dest ? pessoa(dest, ufEmit, xLocEmi, cLocEmi) : null,
    destinatarioProprio: !dest && (tag(dps, "indDest") === "0" || tag(ibsDps, "indDest") === "0") && !!toma,
    intermediario: interm ? pessoa(interm, ufEmit, xLocEmi, cLocEmi) : null,
    servico: {
      codigo: `${codFmt} / ${tag(serv, "cTribMun") || "-"}`, nbs: T(nbs(tag(serv, "cNBS"))),
      local: `${xLocEmi && tag(serv, "cLocPrestacao") === cLocEmi ? xLocEmi : nomeMun(tag(serv, "cLocPrestacao")).split(" / ")[0] || xLocEmi} / ${ufEmit || "-"} / -`.replace(/^ \//, "-"),
      descCodigo: tag(semDps, "xTribNac"), descricao: lim(tag(serv, "xDescServ"), 1297),
    },
    iss: {
      tipo: TRIB_ISS[tag(tribMun, "tribISSQN")] || T(tag(tribMun, "tribISSQN")),
      incidencia: `${tag(semDps, "xLocIncid") || xLocEmi || "-"} / ${ufEmit || "-"} / -`,
      bc: moeda(tag(vNfse, "vBC")), aliquota: pct(tag(vNfse, "pAliqAplic")), retencao: RET_ISS[tag(tribMun, "tpRetISSQN")] || "Não Retido", apurado: moeda(tag(vNfse, "vISSQN")),
    },
    federal: {
      irrf: moeda(tag(tribFed, "vRetIRRF")), cp: moeda(tag(tribFed, "vRetCP")), csll: moeda(tag(tribFed, "vRetCSLL")),
      pis: moeda(tag(grupo(tribFed, "piscofins") || tribFed, "vPis")), cofins: moeda(tag(grupo(tribFed, "piscofins") || tribFed, "vCofins")),
      descPc: RET_PC[tag(tribFed, "tpRetPisCofins") || "0"] || T(tag(tribFed, "tpRetPisCofins")),
    },
    ibscbs: gi ? [
      `${tag(gi, "CST") || "-"} / ${tag(gi, "cClassTrib") || "-"}`,
      `${tag(gi, "cIndOp") || "-"} / ${tag(gi, "cLocalidadeIncid") || tag(gi, "cLocIncid") || "-"} / ${localInc || "-"}`,
      moeda(tag(gi, "vCalcReeRepRes") || "0"), moeda(base),
      `${pct(tag(gi, "pRedAliqUF"))} / ${pct(tag(gi, "pRedAliqMun"))} / ${pct(tag(gi, "pRedAliqCBS"))}`,
      `${pct(tag(gi, "pIBSUF"))} / ${pct(tag(gi, "pIBSMun"))}`,
      pct(tag(gi, "pAliqEfetMun")), moeda(tag(gi, "vIBSMun")), pct(tag(gi, "pAliqEfetUF")), moeda(tag(gi, "vIBSUF")),
      moeda(vIBSTot), pct(tag(gi, "pCBS")), pct(tag(gi, "pAliqEfetCBS")), moeda(vCBS),
    ] : null,
    total: {
      servico: moeda(tag(grupo(vDps, "vServPrest"), "vServ")), descIncond: moeda(tag(vDps, "vDescIncond")), descCond: moeda(tag(vDps, "vDescCond")),
      retencoes: moeda(tag(vNfse, "vTotalRet")), liquido: moeda(liq), ibscbs: gi ? moeda(totIbs) : "-", liquidoMaisIbscbs: moeda(tag(gi, "vTotNF") || liq),
    },
    complementares: [
      pTot ? `Totais aproximados dos Tributos cfe. Lei nº 12.741/2012 (Simples Nacional): ${pct(pTot)};` : "Totais aproximados dos Tributos cfe. Lei nº 12.741/2012: não informado.",
      tag(dps, "xInfComp") && lim(tag(dps, "xInfComp"), 1997),
    ].filter(Boolean).join("\n"),
  };
}

// ---------- desenho ----------
const PRETO = rgb(0, 0, 0), CINZA = rgb(0.95, 0.95, 0.95), VERMELHO = rgb(1, 0, 0);
/** pdf-lib (fonte padrão) só aceita WinAnsi: troca o que estiver fora. */
const seguro = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ€–—‘’“”•…]/g, "?");

function quebrar(texto: string, fonte: PDFFont, tam: number, larg: number): string[] {
  const out: string[] = [];
  for (const par of seguro(texto).replace(/\r/g, "").split("\n")) {
    let atual = "";
    for (const pal of par.split(/\s+/)) {
      let p = pal;
      while (fonte.widthOfTextAtSize(p, tam) > larg && p.length > 1) { // palavra maior que a célula (ex.: chave)
        let k = p.length; while (k > 1 && fonte.widthOfTextAtSize(p.slice(0, k), tam) > larg) k--;
        if (atual) { out.push(atual); atual = ""; }
        out.push(p.slice(0, k)); p = p.slice(k);
      }
      const t = atual ? `${atual} ${p}` : p;
      if (fonte.widthOfTextAtSize(t, tam) <= larg) atual = t; else { if (atual) out.push(atual); atual = p; }
    }
    out.push(atual);
  }
  return out;
}

interface Cel { rot: string; val?: string; w: number; titulo?: boolean; cinza?: boolean; negrito?: boolean }

export async function gerarDanfsePdf(nfseXml: string, opcoes: { cancelada?: boolean } = {}): Promise<Buffer> {
  const d = extrairDadosDanfse(nfseXml);
  if (!d.chave || !d.numero) throw new Error("XML da NFS-e sem chave/número: não é possível gerar o DANFSe.");
  const pdf = await PDFDocument.create();
  pdf.setTitle(`DANFSe ${d.numero}`); pdf.setProducer("Núcleo NFS-e");
  const reg = await pdf.embedFont(StandardFonts.Helvetica), neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page: PDFPage = pdf.addPage([595.28, 841.89]);
  const MX = 6, X0 = MX, W = 595.28 - 2 * MX, TOPO = 841.89 - MX;
  let y = TOPO;
  const PAD = 3;

  const txt = (t: string, x: number, yy: number, f: PDFFont, s: number, cor = PRETO) => page.drawText(seguro(t), { x, y: yy, size: s, font: f, color: cor });
  const hline = (yy: number, x1 = X0, x2 = X0 + W) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: 0.5, color: PRETO });

  /** Linha de campos; devolve a altura. `larguraTotal` permite reservar a coluna do QR. */
  function linha(cels: Cel[], larguraTotal = W, desenhar = true): number {
    const blocos = cels.map((c) => {
      const w = larguraTotal * c.w;
      const ls = c.titulo ? [] : quebrar(c.val && c.val.length ? c.val : "-", reg, 7, w - 2 * PAD);
      return { c, w, ls };
    });
    const nl = Math.max(1, ...blocos.map((b) => b.ls.length));
    const temRot = cels.some((c) => c.rot);
    const h = 2 + (temRot ? 7.5 : 0) + nl * 8 + 2.5;
    if (desenhar) {
      let x = X0;
      for (const b of blocos) {
        if (b.c.cinza || b.c.titulo) page.drawRectangle({ x, y: y - h, width: b.w, height: h, color: CINZA });
        if (b.c.titulo) txt(b.c.rot.toUpperCase(), x + PAD, y - 9, neg, 7);
        else {
          if (b.c.rot) txt(b.c.rot, x + PAD, y - 8, neg, 6);
          b.ls.forEach((l, i) => txt(l, x + PAD, y - (temRot ? 16.5 : 9) - i * 8, b.c.negrito ? neg : reg, 7));
        }
        x += b.w;
      }
      hline(y - h, X0, X0 + larguraTotal);
      y -= h;
    }
    return h;
  }
  const barra = (t: string) => { // faixa centralizada (destinatário/intermediário/tomador não identificado)
    const h = 12; txt(t, X0 + (W - neg.widthOfTextAtSize(seguro(t), 7)) / 2, y - 8.5, neg, 7); hline(y - h); y -= h;
  };

  // --- cabeçalho (sombreado) ---
  const hCab = 46;
  page.drawRectangle({ x: X0, y: y - hCab, width: W, height: hCab, color: CINZA });
  const logo = await pdf.embedPng(Buffer.from(LOGO_NFSE_PNG_B64, "base64"));
  const lw = 150, lh = (logo.height / logo.width) * lw;
  page.drawImage(logo, { x: X0 + 6, y: y - (hCab + lh) / 2, width: lw, height: lh });
  const centro = X0 + W * 0.5;
  const t1 = "DANFSe v2.0", t2 = "Documento Auxiliar da NFS-e";
  txt(t1, centro - neg.widthOfTextAtSize(t1, 9) / 2, y - 16, neg, 9);
  txt(t2, centro - neg.widthOfTextAtSize(t2, 9) / 2, y - 27, neg, 9);
  if (d.tpAmb === "2") { const sv = "NFS-e SEM VALIDADE JURÍDICA"; txt(sv, centro - neg.widthOfTextAtSize(sv, 9) / 2, y - 39, neg, 9, VERMELHO); }
  const xr = X0 + W - 150;
  if (!d.servico.codigo.startsWith("99")) txt(`Município: ${d.municipioEmissor || "-"}`, xr, y - 14, reg, 8);
  txt(`Ambiente Gerador: ${d.ambGer || "-"}`, xr, y - 24, reg, 6); txt(`Tipo de Ambiente: ${d.tpAmb || "-"}`, xr, y - 31, reg, 6);
  hline(y - hCab); y -= hCab;

  // --- identificação (3/4 da largura) + QR (1/4) ---
  const yIni = y;
  const WI = W * 0.75;
  linha([{ rot: "CHAVE DE ACESSO DA NFS-e", val: d.chave, w: 1 }], WI);
  linha([{ rot: "NÚMERO DA NFS-e", val: d.numero, w: 1 / 3 }, { rot: "COMPETÊNCIA DA NFS-e", val: d.competencia, w: 1 / 3 }, { rot: "DATA E HORA DA EMISSÃO DA NFS-e", val: d.emissaoNfse, w: 1 / 3 }], WI);
  linha([{ rot: "NÚMERO DA DPS", val: d.nDPS, w: 1 / 3 }, { rot: "SÉRIE DA DPS", val: d.serie, w: 1 / 3 }, { rot: "DATA E HORA DA EMISSÃO DA DPS", val: d.emissaoDps, w: 1 / 3 }], WI);
  linha([{ rot: "EMITENTE DA NFS-e", val: d.emitente, w: 1 / 3, cinza: true }, { rot: "SITUAÇÃO DA NFS-e", val: d.situacao, w: 1 / 3 }, { rot: "FINALIDADE", val: d.finalidade, w: 1 / 3 }], WI);
  // O QR ocupa a coluna da direita; as linhas acima foram desenhadas só até 3/4 da largura.
  const consulta = `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${d.chave}`;
  const qr = QRCode.create(consulta, { errorCorrectionLevel: "M" });
  const n = qr.modules.size, lado = 44, cel = lado / (n + 2), qx = X0 + WI + (W - WI - lado) / 2, qy = yIni - 3 - lado;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) page.drawRectangle({ x: qx + (c + 1) * cel, y: qy + lado - (r + 2) * cel, width: cel + 0.04, height: cel + 0.04, color: PRETO });
  quebrar("A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e", reg, 5.2, W - WI - 8).forEach((l, i) => txt(l, X0 + WI + 4, qy - 5 - i * 6, reg, 5.2));
  hline(y); // fecha o bloco de identificação na largura total

  // --- prestador / tomador ---
  const bloco = (titulo: string, p: PessoaDanfse, extra?: { simples: string; regime: string }) => {
    linha([{ rot: titulo, titulo: true, w: 0.25 }, { rot: "CNPJ / CPF / NIF", val: p.doc, w: 0.25 }, { rot: "Indicador Municipal (Inscrição)", val: p.im, w: 0.25 }, { rot: "Telefone", val: p.fone, w: 0.25 }]);
    linha([{ rot: "Nome / Nome Empresarial", val: lim(p.nome, 77), w: 0.5 }, { rot: "Município / Sigla UF", val: p.municipio, w: 0.25 }, { rot: "Código IBGE / CEP", val: p.ibgeCep, w: 0.25 }]);
    linha([{ rot: "Endereço", val: lim(p.endereco, 77), w: 0.5 }, { rot: "E-mail", val: p.email, w: 0.5 }]);
    if (extra) linha([{ rot: "Simples Nacional na Data de Competência", val: extra.simples, w: 0.25 }, { rot: "Regime de Apuração Tributária pelo SN", val: extra.regime, w: 0.75 }]);
  };
  const pPrest = { ...d.prestador };
  if (/^\d{8}$/.test(pPrest.im)) pPrest.im = pPrest.im.replace(/^(\d)(\d{3})(\d{3})(\d)$/, "$1.$2.$3-$4");
  bloco("Prestador / Fornecedor", pPrest, { simples: d.prestador.simples, regime: d.prestador.regime });
  if (d.tomador) bloco("Tomador / Adquirente", d.tomador); else barra("TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e");
  if (d.destinatario) bloco("Destinatário da Operação", d.destinatario);
  else barra(d.destinatarioProprio ? "O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO" : "DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e");
  if (d.intermediario) bloco("Intermediário da Operação", d.intermediario); else barra("INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e");

  // --- serviço ---
  linha([{ rot: "Serviço Prestado", titulo: true, w: 0.25 }, { rot: "Código de Tributação Nacional/Municipal", val: d.servico.codigo, w: 0.25 }, { rot: "Código da NBS", val: d.servico.nbs, w: 0.25 }, { rot: "Local da Prestação / Sigla UF / País", val: d.servico.local, w: 0.25 }]);
  linha([{ rot: "", val: d.servico.descCodigo, w: 1 }]);
  linha([{ rot: "Descrição do Serviço", val: d.servico.descricao, w: 1 }]);

  // --- tributação municipal ---
  linha([{ rot: "Tributação Municipal (ISSQN)", titulo: true, w: 0.25 }, { rot: "Tipo de Tributação do ISSQN", val: d.iss.tipo, w: 0.25 }, { rot: "Município / Sigla UF / País de Incidência do ISSQN", val: d.iss.incidencia, w: 0.5 }]);
  linha([{ rot: "BC ISSQN", val: d.iss.bc, w: 0.25 }, { rot: "Alíquota Aplicada", val: d.iss.aliquota, w: 0.25 }, { rot: "Retenção do ISSQN", val: d.iss.retencao, w: 0.25 }, { rot: "ISSQN Apurado", val: d.iss.apurado, w: 0.25 }]);

  // --- tributação federal ---
  linha([{ rot: "Tributação Federal (exceto CBS)", titulo: true, w: 0.25 }, { rot: "IRRF", val: d.federal.irrf, w: 0.25 }, { rot: "Contribuição Previdenciária - Retida", val: d.federal.cp, w: 0.25 }, { rot: "Contribuições Sociais - Retidas", val: d.federal.csll, w: 0.25 }]);
  linha([{ rot: "PIS - Débito Apuração Própria", val: d.federal.pis, w: 0.25 }, { rot: "COFINS - Débito Apuração Própria", val: d.federal.cofins, w: 0.25 }, { rot: "Descrição Contrib. Sociais - Retidas", val: d.federal.descPc, w: 0.5 }]);

  // --- IBS/CBS (só quando a NFS-e traz o grupo) ---
  if (d.ibscbs) {
    const v = d.ibscbs;
    linha([{ rot: "Tributação IBS/CBS", titulo: true, w: 0.25 }, { rot: "CST / cClassTrib", val: v[0], w: 0.25 }, { rot: "Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF", val: v[1], w: 0.5 }]);
    linha([{ rot: "Exclusões e Reduções da Base de Cálculo", val: v[2], w: 0.25 }, { rot: "Base de Cálculo Após Exclusões e Reduções", val: v[3], w: 0.25 }, { rot: "Red. Alíquota IBS / Red. Alíquota CBS", val: v[4], w: 0.25 }, { rot: "Alíquota - IBS UF / IBS Mun", val: v[5], w: 0.25 }]);
    linha([{ rot: "Alíq. Efetiva Municipal - IBS", val: v[6], w: 0.25 }, { rot: "Valor Apurado Municipal - IBS", val: v[7], w: 0.25 }, { rot: "Alíq. Efetiva Estadual - IBS", val: v[8], w: 0.25 }, { rot: "Valor Apurado Estadual - IBS", val: v[9], w: 0.25 }]);
    linha([{ rot: "Valor Total Apurado - IBS", val: v[10], w: 0.25 }, { rot: "Alíquota - CBS", val: v[11], w: 0.25 }, { rot: "Alíquota Efetiva - CBS", val: v[12], w: 0.25 }, { rot: "Valor Total Apurado - CBS", val: v[13], w: 0.25 }]);
  }

  // --- valor total ---
  linha([{ rot: "Valor Total da NFS-e", titulo: true, w: 0.25 }, { rot: "VALOR DA OPERAÇÃO / SERVIÇO", val: d.total.servico, w: 0.25 }, { rot: "Desconto Incondicionado", val: d.total.descIncond, w: 0.25 }, { rot: "Desconto Condicionado", val: d.total.descCond, w: 0.25 }]);
  linha([{ rot: "Total das Retenções (ISSQN / Federais)", val: d.total.retencoes, w: 0.25 }, { rot: "VALOR LÍQUIDO DA NFS-e", val: d.total.liquido, w: 0.25 }, { rot: "Total do IBS/CBS", val: d.total.ibscbs, w: 0.25 }, { rot: "VALOR LÍQUIDO DA NFS-e + IBS/CBS", val: d.total.liquidoMaisIbscbs, w: 0.25, cinza: true }]);

  // --- informações complementares ---
  const hComp = linha([{ rot: "Informações Complementares", val: d.complementares, w: 1 }], W, false);
  txt("INFORMAÇÕES COMPLEMENTARES", X0 + PAD, y - 9, neg, 7);
  const ls = quebrar(d.complementares, reg, 7, W - 2 * PAD);
  ls.forEach((l, i) => txt(l, X0 + PAD, y - 20 - i * 8, reg, 7));
  void hComp;
  y -= 20 + ls.length * 8 + 2;

  // borda da página (1 pt) ao redor do conteúdo
  page.drawRectangle({ x: X0, y, width: W, height: TOPO - y, borderColor: PRETO, borderWidth: 1 });

  if (opcoes.cancelada) {
    page.drawText("CANCELADA", { x: 110, y: 330, size: 80, font: neg, color: rgb(0.65, 0.65, 0.65), rotate: degrees(45), opacity: 0.55 });
  }
  return Buffer.from(await pdf.save());
}
