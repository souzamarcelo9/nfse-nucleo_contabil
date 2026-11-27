/**
 * Catálogo nacional de serviços (cTribNac): os 337 códigos da lista nacional
 * do Sistema Nacional NFS-e (Anexo oficial "Lista nacional de serviços"), com a
 * regra de incidência (LI) e os grupos de informações exigidos por subitem.
 *
 * Descrições com "…" foram abreviadas na fonte; o texto completo vem na própria
 * NFS-e (campo xTribNac) depois da emissão.
 */
import lista from "./lista-nacional.json";

export interface ServicoNacional {
  c: string; // cTribNac, 6 dígitos
  d: string; // descrição
  li: "EP" | "LP" | "ET" | "ESP"; // localidade de incidência: estabelecimento do prestador, local da prestação, domicílio do tomador, especial
  g: "obra" | "atvEvento" | null; // grupo de informações adicional exigido pelo leiaute
  it: number; // item da LC 116/2003
}

export const SERVICOS = lista as ServicoNacional[];

export const ITENS_LC116: Record<number, string> = {
  1: "Informática e congêneres", 2: "Pesquisa e desenvolvimento", 3: "Locação, cessão de direito de uso e congêneres",
  4: "Saúde, assistência médica e congêneres", 5: "Medicina e assistência veterinária", 6: "Cuidados pessoais, estética e atividades físicas",
  7: "Engenharia, arquitetura, construção civil, limpeza e meio ambiente", 8: "Educação, ensino e treinamento",
  9: "Hospedagem, turismo e viagens", 10: "Intermediação e congêneres", 11: "Guarda, estacionamento, armazenamento e vigilância",
  12: "Diversões, lazer e entretenimento", 13: "Fonografia, fotografia, cinematografia e reprografia", 14: "Bens de terceiros",
  15: "Setor bancário e financeiro", 16: "Transporte de natureza municipal", 17: "Apoio técnico, administrativo, jurídico, contábil e comercial",
  18: "Regulação de sinistros e seguros", 19: "Loterias e bilhetes", 20: "Serviços portuários, aeroportuários e terminais",
  21: "Registros públicos, cartorários e notariais", 22: "Exploração de rodovia", 23: "Programação e comunicação visual, desenho industrial",
  24: "Chaveiros, carimbos, placas e sinalização", 25: "Serviços funerários", 26: "Coleta, remessa e entrega de correspondências",
  27: "Assistência social", 28: "Avaliação de bens e serviços", 29: "Biblioteconomia", 30: "Biologia, biotecnologia e química",
  31: "Técnicos em edificações, eletrônica, mecânica e telecomunicações", 32: "Desenhos técnicos", 33: "Desembaraço aduaneiro e despachantes",
  34: "Investigações particulares", 35: "Reportagem, assessoria de imprensa e relações públicas", 36: "Meteorologia",
  37: "Artistas, atletas, modelos e manequins", 38: "Museologia", 39: "Ourivesaria e lapidação", 40: "Obras de arte sob encomenda",
  99: "Sem incidência de ISSQN e ICMS",
};

export const formatarCodigoServico = (c: string): string => `${c.slice(0, 2)}.${c.slice(2, 4)}.${c.slice(4, 6)}`;

export function servicoPorCodigo(c: string): ServicoNacional | undefined {
  return SERVICOS.find((s) => s.c === c);
}

/** Motivo pelo qual um serviço não pode ser emitido nesta versão (ou null se pode). */
export function restricaoServico(s: ServicoNacional): string | null {
  if (s.g === "obra") return "Exige o grupo de informações de obra (CNO/endereço) — ainda não suportado.";
  if (s.g === "atvEvento") return "Exige o grupo de informações de atividade/evento — ainda não suportado.";
  if (s.c === "990101") return "Serviço sem incidência de ISSQN — ainda não suportado.";
  return null;
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca por código (com ou sem pontos) ou por palavras da descrição/item. */
export function buscarServicos(consulta: string, limite = 80): ServicoNacional[] {
  const q = semAcento(consulta.trim());
  if (!q) return SERVICOS.slice(0, limite);
  const digitos = q.replace(/\D/g, "");
  const palavras = q.split(/\s+/).filter(Boolean);
  const achados = SERVICOS.filter((s) => {
    if (digitos.length >= 2 && /^[\d.\s]+$/.test(q)) return s.c.startsWith(digitos);
    const alvo = semAcento(`${s.d} ${ITENS_LC116[s.it] || ""}`);
    return palavras.every((p) => alvo.includes(p));
  });
  return achados.slice(0, limite);
}
