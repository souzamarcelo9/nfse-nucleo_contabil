# Assistente de ajuda (RAG)

Botão **Ajuda** em todas as telas: chat que responde com base na base de conhecimento do sistema e, quando não há
solução segura, orienta a acionar o time de desenvolvimento.

## Como funciona
1. **Base** — `src/lib/ajuda/artigos.ts`: artigos curtos (erros da Sefin/Prefeitura, como-fazer, limites).
2. **Recuperação** — `src/lib/ajuda/busca.ts`: busca BM25 em português + prioridade para códigos de erro (E0932…). Roda em memória, sem custo.
3. **Geração** — `src/lib/ajuda/assistente.ts`: monta o prompt só com os artigos achados + contexto (nota/empresa abertas) e chama o modelo (Haiku 5.5) via `src/lib/ajuda/anthropic.ts`.
4. **Escalonamento** — sem artigo relevante o modelo nem é chamado; se o modelo concluir que os artigos não resolvem, responde `[ESCALAR]` e o chat mostra "Acione o time de desenvolvimento".
5. **Servidor** — `src/server/ajuda.ts` + `POST /api/e/{eid}/ajuda`: autentica, limita (40 perguntas/usuário/dia), carrega contexto (sem dados sensíveis) e registra em `escritorios/{eid}/ajudaLog`.

## Configuração (Vercel → Environment Variables)
`ANTHROPIC_API_KEY` (obrigatória para IA), `AJUDA_MODELO`, `AJUDA_LIMITE_DIARIO`, `NEXT_PUBLIC_SUPORTE_CONTATO`. Sem a chave o chat responde em "modo base".

## Ensinar algo novo
Acrescente um artigo em `artigos.ts` (id, título, `erros` se for código de erro, `tags` com as palavras que o usuário usa, `texto` com o passo a passo) e faça deploy. `npm test` valida a base (ids únicos, todo erro com dica no código tem artigo).
**Rotina sugerida:** a cada semana, veja em `ajudaLog` as perguntas com `escalar: true` (a base não soube responder), resolva e transforme a resposta em um artigo novo.

## Segurança e custos
- A chave fica só no servidor; o chat nunca recebe certificado, senha nem segredos.
- O prompt trata mensagens e contexto como dados (anti prompt-injection) e proíbe aconselhamento tributário.
- Custo: 1 chamada do Haiku por pergunta (~poucos milésimos de dólar); o limite diário por usuário evita abuso.
