/** Base de conhecimento do assistente de ajuda (RAG). Cada artigo é um trecho curto e autossuficiente.
 * Fonte: erros reais da Sefin/Prefeitura e correções feitas no Núcleo NFS-e. Para ensinar algo novo ao assistente,
 * acrescente um artigo aqui (veja docs/AJUDA.md) — não há treinamento, a busca já o encontra no próximo deploy. */
export interface Artigo {
  id: string;
  titulo: string;
  /** Códigos de erro tratados (ex.: "E0932"): aparecem na busca com prioridade máxima. */
  erros?: string[];
  /** Palavras que o usuário costuma usar, para ajudar a busca. */
  tags: string[];
  texto: string;
}

export const ARTIGOS: Artigo[] = [
  // ───────────── Erros do Emissor Nacional ─────────────
  {
    id: "e0932-imovel", titulo: "E0932 — grupo do imóvel obrigatório (IBS/CBS)", erros: ["E0932"],
    tags: ["imovel", "imóvel", "cib", "indicador da operação", "cindop", "020301", "ibs", "cbs", "imobiliária", "corretagem"],
    texto: `A Sefin exige o grupo do imóvel na DPS quando o código indicador da operação (cIndOp) é de operação com imóvel (começa com 02, ex.: 020301 — intermediação de bem imóvel).
Como resolver: na tela Emitir NFS-e, no passo do serviço, preencha o bloco "Imóvel da operação (IBS/CBS)": informe o CIB (Cadastro Imobiliário Brasileiro, 8 caracteres) OU o endereço do imóvel (CEP, logradouro, número e bairro; a busca por CEP completa o resto). Depois emita de novo.
Se o bloco não aparece: a empresa precisa estar com "Informar NBS e IBS/CBS na nota" ligado (Empresas → editar → empresa não optante do Simples). Para imobiliária/corretagem (serviço 10.05.01) use o botão "Preencher para imobiliária/corretagem".
Obs.: o sistema já barra a emissão sem imóvel quando o indicador é de imóvel.
Terreno/lote em construção, sem CIB nem endereço: o imóvel NÃO é obrigatório em geral — só quando a nota leva o grupo IBS/CBS com indicador de imóvel. Na emissão, marque "Ainda não tenho o CIB nem o endereço do imóvel — emitir sem IBS/CBS nesta nota": a nota sai com NBS e sem o grupo IBS/CBS (a Sefin aceitou notas assim). Confirme com a contabilidade se isso é adequado para a operação.`,
  },
  {
    id: "e0314-cod-municipal", titulo: "E0314 — código de tributação municipal inválido", erros: ["E0314"],
    tags: ["código complementar", "cTribMun", "complementar municipal", "código municipal", "tributação municipal", "001", "097", "200"],
    texto: `O código complementar municipal informado não existe (ou não é administrado) para aquele serviço no município na data da competência.
Esse campo é OPCIONAL no leiaute nacional. Duas saídas:
1) Deixe o campo em branco (botão "Emitir sem código") e emita — se o município aceita o serviço sem desdobro, passa.
2) Clique em "Ver códigos do município": o sistema consulta a parametrização oficial e mostra os códigos aceitos para aquele serviço; clique no código certo.
Cuidado: não copie números de outros campos do portal do governo. Exemplo real: "200" é o CST do IBS/CBS (alíquota reduzida), não é código municipal.
Exemplo em São Paulo/SP: para 04.01.01 o código 001 foi recusado (E0314) e 097 foi aceito. Cada município tem a sua lista.
No cadastro da empresa o campo também é opcional; o sistema aprende e lembra o código que deu certo.
Se com o campo em branco aparecer E0312, veja o artigo do E0312.`,
  },
  {
    id: "e0312-cod-nacional", titulo: "E0312 — município não administra o código de tributação nacional", erros: ["E0312"],
    tags: ["cTribNac", "código de tributação nacional", "município de incidência", "competência", "município emissor", "serviço não habilitado"],
    texto: `A Sefin diz que o município de incidência do ISSQN não administra aquele código de serviço (lista nacional) na data de competência.
Causas mais comuns, em ordem:
1) Município emissor errado no cadastro da empresa. Já aconteceu: uma empresa de Sinop/MT estava cadastrada como São Paulo. Corrija em Empresas → editar → "Município emissor" (escolha o município ou "Outro município" e informe o código IBGE de 7 dígitos) e salve.
2) O serviço escolhido não é atendido por esse município naquela competência — confira o serviço no emissor do governo (gov.br/nfse) para a mesma cidade e use o mesmo código.
3) Data de competência fora do período em que o município aderiu ao padrão nacional.
Se o município do cadastro está correto, o serviço bate com o do portal do governo e o erro continua, acione o time de desenvolvimento com o código do erro, a empresa e o serviço.`,
  },
  {
    id: "e0617-aliquota", titulo: "E0617 — não é permitido informar alíquota (não optante)", erros: ["E0617"],
    tags: ["alíquota do iss", "aliquota", "pAliq", "não optante", "lucro presumido", "município ativo"],
    texto: `Empresa não optante do Simples em município ATIVO no Sistema Nacional não informa a alíquota do ISS: o município define sozinho.
Como resolver: Empresas → editar a empresa → deixe o campo "Alíquota do ISS (%)" em branco (ou 0) → salvar → emitir de novo. A Sefin aplica a alíquota do município (ex.: 4% em Sinop).`,
  },
  {
    id: "e0619-aliquota-obrigatoria", titulo: "E0619 — informe a alíquota do ISS", erros: ["E0619"],
    tags: ["alíquota do iss", "aliquota obrigatória", "município não ativo"],
    texto: `É o inverso do E0617: para este prestador o município não define a alíquota. Informe a alíquota do ISS (%) no cadastro da empresa (Empresas → editar → "Alíquota do ISS", entre 0,01% e 5%) e emita de novo. Se não souber a alíquota, confirme com o contador.`,
  },
  {
    id: "aliquota-iss-cadastro", titulo: "Cadastro da empresa: 'A alíquota do ISS deve ficar entre 0,01% e 5,00%'", erros: [],
    tags: ["salvar empresa", "alíquota 0", "alíquota do iss", "entre 0,01", "5,00"],
    texto: `Ao salvar a empresa, a alíquota do ISS aceita valor de 0,01% a 5,00% ou fica em branco (usa a do município). Em versões antigas, 0 era recusado mesmo valendo como "em branco" — foi corrigido: hoje 0 e vazio são equivalentes. Se ainda recusar, confirme que o sistema foi atualizado; valores acima de 5% nunca são aceitos.`,
  },
  {
    id: "e0713-totais-tributos", titulo: "E0713 — total de tributos para não optante do Simples", erros: ["E0713"],
    tags: ["totTrib", "pTotTribSN", "indTotTrib", "total aproximado", "lei 12.741", "percentual aproximado", "tributos"],
    texto: `Para empresa NÃO optante do Simples a Sefin não aceita o indicador nem o percentual do Simples no total de tributos. O sistema agora envia os percentuais aproximados federal/estadual/municipal (Lei 12.741) do cadastro da empresa.
Como configurar: Empresas → editar (empresa não optante) → campos "Tributos federais/estaduais/municipais aprox. (%)". Peça os percentuais à contabilidade; 0 é aceito (a nota sai com "não informado"). Exemplo real de uma imobiliária em Sinop: federal 11,33%, estadual 0, municipal 4,00%.
Se o erro voltar, confira se o regime da empresa está correto no cadastro e se o sistema está atualizado.`,
  },
  {
    id: "e0390-evento", titulo: "E0390 / E0392 / E0398 — atividade/evento (item 12 da lista)", erros: ["E0390", "E0392", "E0398"],
    tags: ["evento", "atvEvento", "espetáculo", "show", "item 12", "recreação", "atividade de evento", "99.01.01"],
    texto: `Serviços do item 12 da lista de serviços (espetáculos, shows, eventos, recreação…) exigem o grupo "Atividade / evento" (E0390). Esse grupo só pode ser enviado nesses serviços e no 99.01.01 (E0392).
Na tela Emitir NFS-e o bloco aparece sozinho quando o serviço exige: informe nome do evento, data de início e fim e o endereço do evento OU o código do evento da prefeitura.
E0398: o CEP do evento precisa ser do município onde o serviço é prestado — o sistema usa o município do endereço do evento como local da prestação; confira o CEP/município do evento.`,
  },
  {
    id: "e1235-esquema", titulo: "E1235 — esquema/campos novos da DPS", erros: ["E1235"],
    tags: ["finNFSe", "indDest", "esquema", "schema", "estrutura invalida"],
    texto: `A Sefin atualiza o esquema da DPS em momentos diferentes na homologação e na produção. O sistema detecta esse erro e ajusta o envio sozinho, lembrando o formato aceito. Se mesmo assim a nota for rejeitada com E1235 repetidas vezes, é um caso para o time de desenvolvimento: informe o código do erro, o ambiente (teste/produção) e o horário.`,
  },
  {
    id: "e0116-e0120-im", titulo: "E0116 / E0120 — inscrição municipal do prestador", erros: ["E0116", "E0120"],
    tags: ["inscrição municipal", "IM", "inscricao municipal"],
    texto: `E0116: o município exige a inscrição municipal do prestador — preencha em Empresas → editar → "Inscrição municipal".
E0120: o município não exige IM para esse contribuinte — o sistema reenvia a nota sozinho sem a inscrição; não precisa fazer nada.`,
  },
  {
    id: "e0822-cancelamento", titulo: "E0822 / E0823 — cancelamento recusado", erros: ["E0822", "E0823"],
    tags: ["cancelar", "cancelamento", "prazo", "fora do prazo"],
    texto: `E0822: o cancelamento está fora do prazo permitido pelo município. E0823: o cancelamento excede o valor permitido pelo município. Nesses casos o cancelamento depende de procedimento da prefeitura (pedido de cancelamento/substituição) — procure o contador e a prefeitura do município; o sistema não consegue forçar.`,
  },

  // ───────────── Como fazer ─────────────
  {
    id: "reenviar-rejeitada", titulo: "Corrigir e reenviar uma nota rejeitada (sem digitar tudo de novo)",
    tags: ["reenviar", "rejeitada", "refazer", "tentar de novo", "digitar de novo", "corrigir nota"],
    texto: `Em Notas emitidas, as notas rejeitadas (ou com erro) têm o botão "Corrigir e reenviar" (ícone de seta circular), também no detalhe da nota. Ele abre a emissão já preenchida com os dados da tentativa. Corrija o que o erro apontou e emita. Se a nova nota for autorizada, a tentativa rejeitada sai da lista sozinha.
Notas Paulistana rejeitadas antes de uma atualização antiga guardam menos dados; nesse caso completam-se e-mail, endereço e códigos do serviço.`,
  },
  {
    id: "excluir-tentativas", titulo: "Excluir tentativas rejeitadas da lista",
    tags: ["excluir", "apagar", "limpar", "lixeira", "histórico", "rejeitadas"],
    texto: `Tentativas rejeitadas ou com erro (que não viraram nota) podem ser excluídas pela lixeira na linha, pelo botão "Excluir tentativa" no detalhe, ou em massa por "Limpar N tentativas rejeitadas/com erro desta lista". Notas autorizadas ou canceladas nunca são apagadas.
Atenção com status "erro": ele indica falha de comunicação e a nota pode ter sido emitida mesmo assim. Confira no portal antes de excluir (veja o artigo sobre status "erro").`,
  },
  {
    id: "vincular-xml", titulo: "Nota emitida no portal do governo mas aparece rejeitada no sistema",
    tags: ["vincular", "xml", "portal", "importar xml", "aprovada", "autorizada", "status divergente", "emiti no site do governo"],
    texto: `Se a nota foi rejeitada aqui mas emitida depois direto no portal oficial (ou na prefeitura), abra a nota rejeitada e use "Vincular NFS-e emitida no portal": envie o XML da nota autorizada. O sistema confere se é da mesma empresa, mesmo tomador e mesmo valor e então marca a nota como autorizada, liberando PDF e XML. Para baixar o XML no portal, use a opção de baixar XML na consulta da nota.
Notas emitidas só no portal também podem ser trazidas em Importar XML.`,
  },
  {
    id: "baixar-pdf", titulo: "Baixar o PDF (DANFSe) de uma nota",
    tags: ["pdf", "danfse", "danfe", "baixar", "imprimir", "download"],
    texto: `Em Notas emitidas há um ícone de PDF na coluna "PDF / Ações" das notas autorizadas — dá para baixar a qualquer momento, não só após a emissão. Em notas da Nota Paulistana (São Paulo/SP) o ícone abre a nota na página da Prefeitura. O XML pode ser baixado no detalhe da nota e em lote por "Exportar XMLs (ZIP)".`,
  },
  {
    id: "status-erro", titulo: "Status 'erro' ou 'processando': e agora?",
    tags: ["erro", "processando", "instabilidade", "fora do ar", "timeout", "não sei se emitiu", "duplicada"],
    texto: `"Rejeitada" = a Sefin/Prefeitura recusou a nota por uma regra (o erro vem com código). "Erro" = o sistema não conseguiu confirmar a resposta (instabilidade, falha de rede) — a nota pode ou não ter sido emitida. "Processando" = ainda em envio.
Antes de tentar de novo, confira no portal nacional (ou na prefeitura) se a nota existe. Se existir, use "Vincular NFS-e emitida no portal". Se não existir, use "Corrigir e reenviar". Se o status continuar "processando" por muito tempo ou "erro" se repetir sem mensagem clara, acione o time de desenvolvimento.`,
  },
  {
    id: "municipio-emissor", titulo: "Cadastro da empresa: município emissor (Sinop, outras cidades)",
    tags: ["município", "município emissor", "ibge", "sinop", "outra cidade", "cadastrar empresa", "são paulo", "padrão nacional"],
    texto: `Em Empresas → "Município emissor" há São Paulo/SP, Sinop/MT e "Outro município (informar código IBGE)". Para outra cidade escolha essa opção e digite o código IBGE de 7 dígitos (o sistema valida o dígito verificador). A empresa emite pelo padrão nacional (Sefin), por isso o município precisa ter aderido ao sistema nacional de NFS-e; se não tiver, a Sefin recusa. O município do cadastro tem que ser o do prestador — município errado causa erros como o E0312. O município/UF/endereço da empresa são preenchidos à parte, na seção de endereço.`,
  },
  {
    id: "nacional-vs-paulistana", titulo: "Emissor Nacional x Nota Paulistana (São Paulo)",
    tags: ["paulistana", "nacional", "são paulo", "prefeitura", "rps", "emissor"],
    texto: `O sistema emite pelo padrão nacional (Sefin/ADN, DPS 1.01) para os municípios aderentes e, para empresas de São Paulo/SP que usam a Nota Paulistana, pela Prefeitura (RPS, layout 2). O emissor aparece no cadastro da empresa. Cada um tem regras próprias de retenção e códigos de serviço (Paulistana usa código de serviço da Prefeitura de SP, alíquota e tipo de retenção).`,
  },
  {
    id: "irrf", titulo: "IRRF retido: como configurar e preencher",
    tags: ["irrf", "imposto de renda retido", "retenção ir", "1,5", "valorIR", "vRetIRRF", "retenção"],
    texto: `IRRF retido é informado para tomador pessoa jurídica (CNPJ); para pessoa física não há retenção.
Configuração: Empresas → editar → "IRRF retido padrão (%)" (ex.: 1,5). Na emissão, o campo "IRRF retido (%)" já vem com o padrão e mostra o valor em reais (1,5% de R$ 5.000,00 = R$ 75,00); pode alterar a cada nota ou zerar.
No Emissor Nacional só vale para empresas NÃO optantes do Simples (o Simples não retém IRRF nesta nota). Na Nota Paulistana o valor sai em ValorIR. O percentual correto depende do serviço e do tomador — confirme com o contador.`,
  },
  {
    id: "retencoes-por-cliente", titulo: "Cliente que retém e cliente que não retém (pessoa física x hospital/empresa)",
    tags: ["retenção por cliente", "retém iss", "iss retido", "hospital", "pessoa física", "pessoa jurídica", "retido", "não retido", "padrão do cliente", "mesma empresa vários clientes"],
    texto: `Quando a mesma empresa atende clientes que retêm impostos (ex.: hospital) e clientes que não retêm (pessoa física), cadastre as retenções no próprio cliente: Clientes → abrir o cliente (pessoa jurídica) → "Retenções padrão deste cliente": marque "Este cliente retém o ISS", informe o IRRF (%) e, na Nota Paulistana, o tipo de retenção de PIS/COFINS/CSLL. Ao escolher esse cliente na emissão, os campos já vêm preenchidos; para pessoa física nada é retido. Em qualquer nota dá para alterar: "ISS retido pelo tomador" e "IRRF retido (%)" são editáveis na emissão. Na primeira nota emitida para um cliente novo, a opção "salvar cliente" já guarda as retenções usadas. Quais retenções valem para cada cliente deve ser confirmado com o contador.`,
  },
  {
    id: "retencao-pis-cofins-csll", titulo: "Retenção de PIS/COFINS/CSLL (Lucro Presumido)",
    tags: ["pis", "cofins", "csll", "retenção", "contribuições sociais retidas", "lucro presumido", "retido", "não retido"],
    texto: `Nota Paulistana: na emissão escolha o tipo de retenção; o sistema calcula sobre o valor bruto (PIS 0,65%, COFINS 3%, CSLL 1% — alíquotas padrão, confirmar com o contador) e envia a soma como "Contribuições Sociais Retidas" num campo só, como o emissor da Prefeitura. PIS e COFINS não aparecem destacados.
Emissor Nacional (não optante): o sistema informa PIS 0,65% e COFINS 3% como apuração própria com "não retidos" (igual ao portal); as alíquotas são editáveis no cadastro. Se a empresa não retém PIS/COFINS/CSLL, deixe assim; a única retenção federal informada é o IRRF.`,
  },
  {
    id: "ibscbs-nbs", titulo: "IBS/CBS e NBS na nota (Reforma Tributária)",
    tags: ["ibs", "cbs", "nbs", "reforma tributária", "cst", "cClassTrib", "classificação tributária", "indicador de operação", "cindop"],
    texto: `Para empresas não optantes do Simples no Emissor Nacional, ligue "Informar NBS e IBS/CBS na nota (como o portal nacional)" em Empresas → editar. Campos: NBS (9 dígitos), CST do IBS/CBS (3), cClassTrib (6), indicador da operação (6) e tipo de operação (1–5). Para imobiliária/corretagem (10.05.01) use o botão de preenchimento: NBS 110012100, CST 200, cClassTrib 200046, indicador 020301, tipo 1 (valores de uma nota do portal; confirme com a contabilidade). Com indicador de imóvel é obrigatório informar o imóvel na emissão (veja E0932). Os valores de IBS/CBS que aparecem na nota são calculados pela Sefin. O NBS é um por empresa e pode ser cadastrado mesmo com o IBS/CBS desligado (a nota sai só com NBS). Em operações sem imóvel identificado (terreno/lote sem CIB), use a opção "emitir sem IBS/CBS" na emissão.`,
  },
  {
    id: "tomador-endereco", titulo: "Endereço e dados do tomador na nota",
    tags: ["tomador", "cliente", "endereço", "cep", "e-mail", "telefone", "inscrição municipal do tomador"],
    texto: `O cadastro do cliente (tomador) tem CEP (que completa logradouro, bairro e cidade), número, complemento, e-mail, telefone e inscrição municipal; tudo isso aparece na nota. Para tomador pessoa jurídica no Emissor Nacional o endereço completo é recomendado/exigido pelo município; preencha no cadastro de Clientes ou direto na emissão.`,
  },
  {
    id: "busca-cnpj", titulo: "Lupa de busca por CNPJ (cadastro de empresa/cliente)",
    tags: ["cnpj", "lupa", "buscar", "receita", "cartão cnpj", "preencher automático", "consulta"],
    texto: `Digite o CNPJ e clique na lupa: o sistema consulta várias bases públicas ao mesmo tempo (BrasilAPI, Minha Receita, OpenCNPJ; com reservas CNPJ.ws e ReceitaWS), mostra o cartão com razão social, situação e endereço e você escolhe "Usar estes dados". O resultado aparece logo abaixo do campo. Se todas as fontes falharem (instabilidade ou CNPJ novo), preencha manualmente. A situação cadastral (ativa, baixada…) é exibida; CNPJ alfanumérico (novo formato) ainda não é suportado pela validação.`,
  },
  {
    id: "cancelar-nota", titulo: "Como cancelar uma nota autorizada",
    tags: ["cancelar", "cancelo", "cancelei", "cancelamento", "cancelada", "motivo", "erro na emissão", "nota de teste", "anular", "desfazer"],
    texto: `Abra a nota autorizada e clique em "Cancelar nota". Escolha o motivo (ex.: 1 — Erro na emissão) e descreva com pelo menos 15 caracteres (ex.: "Nota emitida para teste do sistema"). O cancelamento tem prazo e regras do município (E0822/E0823 quando fora das regras). Notas emitidas em PRODUÇÃO têm validade fiscal — nota de teste em produção precisa ser cancelada.`,
  },
  {
    id: "ambiente-producao", titulo: "Homologação (teste) x Produção",
    tags: ["produção", "homologação", "teste", "ambiente", "validade fiscal", "faixa verde"],
    texto: `Em PRODUÇÃO as notas têm validade fiscal (aparece uma faixa verde no topo e um aviso na revisão). Em homologação são testes sem valor fiscal. Para testar em produção use valor baixo (ex.: R$ 1,00) e cancele depois. Cada ambiente tem sua numeração de DPS e seus parâmetros.`,
  },
  {
    id: "totalizadores", titulo: "Totalizadores (cards) de notas emitidas",
    tags: ["totalizador", "total", "faturado", "notas autorizadas no mês", "cards", "resumo", "início"],
    texto: `Início: cards "Notas autorizadas no mês" e "Faturado no mês" da empresa selecionada. Notas emitidas: três cards no topo (autorizadas, valor autorizado e rejeitadas/com erro) que acompanham os filtros de busca, status e datas, e uma linha de total no rodapé. Se a lista parecer zerada, confira a empresa selecionada no topo e os filtros; só as últimas 300 notas são carregadas.`,
  },
  {
    id: "competencia", titulo: "Data de competência",
    tags: ["competência", "data", "mês", "retroativa"],
    texto: `A competência (data do serviço) vem como a data de hoje e pode ser alterada na emissão. O município só aceita os serviços habilitados naquela competência (E0312/E0314 podem depender dela). O ISS e os totais do mês seguem a competência informada.`,
  },
  {
    id: "certificado", titulo: "Certificado digital A1 da empresa",
    tags: ["certificado", "a1", "pfx", "senha", "vencimento", "assinatura"],
    texto: `Cada empresa precisa de certificado digital A1 (arquivo .pfx e senha) cadastrado em Empresas. Ele fica guardado em cofre seguro, e o aviso de vencimento aparece na tela Início 30 dias antes. Certificado vencido ou senha incorreta impede a emissão: envie o novo certificado no cadastro da empresa.`,
  },

  // ───────────── Limites e escalonamento ─────────────
  {
    id: "quando-acionar-time", titulo: "Quando acionar o time de desenvolvimento/suporte",
    tags: ["suporte", "ajuda", "não resolve", "desenvolvimento", "bug", "problema", "contato"],
    texto: `Acione o time quando: o código de erro não está nesta base; o erro persiste depois de seguir os passos; o sistema mostra "Erro interno"; a nota fica "processando" por muito tempo; ou os dados da nota divergem do portal do governo e a vinculação de XML não resolve. Informe: código do erro (ex.: E0932), empresa, número/valor da nota, ambiente (teste ou produção), o que estava fazendo e, se possível, um print.`,
  },
  {
    id: "limites-tributario", titulo: "Dúvidas tributárias e fiscais (fora do alcance do assistente)",
    tags: ["alíquota correta", "qual regime", "devo reter", "imposto", "contador", "tributação", "consultoria"],
    texto: `O assistente explica como usar o sistema e como resolver erros de emissão, mas não dá orientação tributária (qual alíquota, se deve reter, regime de tributação, enquadramento do serviço). Esses pontos dependem do caso concreto e devem ser confirmados com o contador responsável.`,
  },
];
