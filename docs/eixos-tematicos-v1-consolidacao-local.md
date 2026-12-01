# Eixos Temáticos V1 — entrega local do Portal

Data: 27/11/2026. Repositório oficial `geapaufmt/geapa-portal`, branch `feature/eixos-tematicos-v1`, worktree `C:\GEAPA-NOVO\repos\geapa-portal-eixos`.

Preservados o original `6ced016` e a auditoria até `ce36bef`. Incorporada a main oficial `a87e5a57ad3b8f4d1469682a0704644548e9583f` pelo merge local `2e92e19`, sem descartar trabalho concorrente. Nova consulta remota confirmou a mesma main. O Core correspondente incorporou `64449c5fac329b91c29a00175fbebb13d3d79800` e mantém a autoridade institucional.

## Entrega

- Proposta estrutural, voto e publicação pelo executor ACT canônico. Contrato de `ACT.AXIS_CONTENT_VOTE` presente em DEV e PROD.
- Votação eletrônica por maioria absoluta preservada como requisito expresso. O Portal exibe o estado e os direitos fornecidos pelo Core; não autoriza votantes por conta própria.
- Alterações editoriais simples, sem voto ou ata redundante. Mudança de abrangência exige classificação humana explícita; alteração de significado/enquadramento segue votação.
- Consulta pública deriva da publicação transacional. Notas administrativas e conteúdo de rascunho não vazam para a página pública ou PDF.
- PDF real com jsPDF 4.2.1 fixado no lockfile, servido localmente como asset. Exporta a versão publicada, com hash, revisão, índice, conteúdo e paginação. Não é fonte normativa.
- Respostas atrasadas, rascunho em memória e modal privado são descartados após encerramento de sessão ou navegação.

## Validação

`npm ci`, `npm run verify` e `node scripts/check-reproducible.cjs` aprovados: 445 testes, zero falhas/pulados, typecheck e builds DEV/PROD, 149/148 assets respectivamente, reprodução idêntica dos manifestos.

O Core executou o Portal compilado contra seu executor e Firestore Emulator: salvar rascunho, propor, votar, publicar e ler a página pública. As verificações nativas de autorização, concorrência, integridade histórica e recibos estão documentadas em `geapa-core/docs/eixos-tematicos-v1-consolidacao-local.md`.

PDF sintético em `evidence/axis-consolidation/guia-sintetico.pdf`, seis páginas, conferido por extração de texto e renderização visual. Logs locais `axis-final-ci.log`, `axis-final-verify.log`, `axis-reproducible.log` e `axis-session.log` permanecem fora do Git.

## Referências e limites

Consultado o [Regimento Oficial 2026](https://drive.google.com/file/d/1b3EUIfojkP_K_OywZZXaSAAyUXPyvjDV/view), da nova pasta indicada pelo usuário como vigente, com atualização textual de 26/11/2026. A [NC 02/2026 simplificada](https://drive.google.com/file/d/1sRaKcfu-2nEFtF5A4kl0KOIvc1VIipUR/view) continua minuta sem vigência. Não houve ativação de norma, push, PR ou publicação remota.

O aceite integral ainda depende de navegador real e da posterior homologação publicada em DEV com Auth e App Check reais. O host de automação do navegador estava indisponível e a autorização da janela nativa expirou. Testes DOM/JSDOM não substituem essa etapa. Os ensaios locais usam apenas identidades e dados sintéticos; Auth Emulator é nativo nos testes específicos do Core e App Check é simulado.

Critérios restantes: validar visualmente edição/editorial, classificação de abrangência, votos distintos, publicação, histórico, consulta pública, download PDF, troca de conta e expiração; vincular recibos/readback à versão publicada; encerrar concessões sintéticas. A etapa exige nova autorização de publicação DEV, comparação com live e CI aplicável. PROD não está autorizado.
