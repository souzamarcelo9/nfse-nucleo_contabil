# Arquitetura

```
src/lib/nfse/            núcleo fiscal (sem dependência de Next/Firebase)
  servicos/              337 códigos da lista nacional (cTribNac)
  regimes/               blocos tributários por regime (hoje: Simples ME/EPP)
  layouts/               montagem do XML por versão de leiaute (hoje: dps-1.01)
  municipios/            configuração por município (provedor, layout, cTribMun)
  providers/             comunicação com cada emissor (hoje: nacional)
src/server/              Firebase Admin, auth das rotas, certificados (Secret Manager), orquestração de emissão
src/app/api/             rotas (todas autenticadas)
src/app/(app)/           telas autenticadas
```

## Incluir um município
1. `municipios/index.ts`: nova entrada (IBGE, provedor, layout, `cTribMunObrigatorio`, `sugerirCTribMun`).
2. Se usar o Sistema Nacional, só isso. Se tiver provedor próprio, veja abaixo.
3. Liberar na lista de `EmpresaForm` e em `normalizarEmpresa` (já valida contra `MUNICIPIOS`).

## Incluir um provedor (webservice municipal)
Implemente `ProvedorNfse` (`providers/types.ts`: `emitir`, `cancelar`, `danfse`), registre em `providers/index.ts` e aponte o município para ele.

## Incluir um layout / versão do leiaute
Crie `layouts/dps-X.Y.ts` com `montarDpsXml` e registre em `layouts/index.ts`. Municípios escolhem o layout pelo id.

## Incluir um regime (Lucro Presumido, MEI…)
Crie `regimes/<id>.ts` com os blocos tributários (`opSimpNac`, `regEspTrib`, `trib`…), registre em `regimes/index.ts`, adicione o id a `RegimeId`.

## Fluxo de emissão
Tela → `POST /api/e/:eid/empresas/:emid/emitir` → valida entrada → reserva nota idempotente (`n_<uuid>`) + nDPS (contador transacional)
→ monta DPS → assina (mTLS + XMLDSig) → Sefin → grava nota, XML e erros normalizados.
