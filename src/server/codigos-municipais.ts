import "server-only";
import { adminDb, FieldValue } from "@/server/firebaseAdmin";
import { consultarParametrizacao } from "@/lib/nfse/providers/nacional/sefin";
import { FAIXA_CODIGOS, varrerCodigos } from "@/lib/nfse/codigos";
import type { Credencial } from "@/lib/nfse/providers/nacional/sefin";
import type { Ambiente } from "@/lib/nfse/types";

export interface CodigoMunicipal { c: string; aliquota: number | null }
export interface ResultadoCodigos { codigos: CodigoMunicipal[]; consultadoEm: string; parcial: boolean; doCache: boolean; testados: number }

const VALIDADE_MS = 7 * 24 * 3600 * 1000;
const ORCAMENTO_MS = 24_000;
const CONCORRENCIA = 8;

/** Descobre quais códigos complementares (001–099) o município administra para o serviço, perguntando à parametrização
 * oficial do ADN (o mesmo teste do "Conferir"). O resultado fica 7 dias em cache, por empresa e serviço. */
export async function descobrirCodigosMunicipais(p: {
  escritorioId: string; empresaId: string; ambiente: Ambiente; codigoMunicipio: string; cTribNac: string; competencia: string; cred: Credencial; atualizar?: boolean;
}): Promise<ResultadoCodigos> {
  const ref = adminDb().doc(`escritorios/${p.escritorioId}/empresas/${p.empresaId}/codigosMunicipais/${p.ambiente}_${p.cTribNac}`);
  if (!p.atualizar) {
    const s = await ref.get();
    const d = s.data();
    if (d?.consultadoEm?.toMillis && Date.now() - d.consultadoEm.toMillis() < VALIDADE_MS && d.municipio === p.codigoMunicipio && !d.parcial) {
      return { codigos: d.codigos || [], consultadoEm: d.consultadoEm.toDate().toISOString(), parcial: false, doCache: true, testados: FAIXA_CODIGOS.length };
    }
  }

  const base = { ambiente: p.ambiente, codigoMunicipio: p.codigoMunicipio, competencia: p.competencia, cred: p.cred };
  // Primeira consulta sozinha: descobre o formato de data que a API aceita e evita repetir tentativas nas demais.
  const primeira = await consultarParametrizacao({ ...base, codigoServico9: `${p.cTribNac}${FAIXA_CODIGOS[0]}` });
  const formatos = primeira.formato ? [primeira.formato] : undefined;
  const { achados, parcial, testados: n } = await varrerCodigos(async (c) => {
    if (c === FAIXA_CODIGOS[0]) return { habilitado: primeira.habilitado, aliquota: primeira.aliquotas[0]?.aliq ?? null };
    const r = await consultarParametrizacao({ ...base, codigoServico9: `${p.cTribNac}${c}`, formatos });
    return { habilitado: r.habilitado, aliquota: r.aliquotas[0]?.aliq ?? null };
  }, { concorrencia: CONCORRENCIA, orcamentoMs: ORCAMENTO_MS });
  const testados = n;

  await ref.set({ codigos: achados, municipio: p.codigoMunicipio, parcial, testados, consultadoEm: FieldValue.serverTimestamp() }).catch(() => {});
  return { codigos: achados, consultadoEm: new Date().toISOString(), parcial, doCache: false, testados };
}
