# Parâmetros operacionais — interface V1

Base: `a87e5a57ad3b8f4d1469682a0704644548e9583f`, incluindo Governança #60 e admissão #58. Core coordenado: branch `feature/parametros-institucionais-v1`, base `64449c5`.

Parâmetros operacionais passa a ter apenas duas subabas internas, GEAPA e Portal. GEAPA inicia com estado vazio quando não há itens institucionais no catálogo autorizado. Portal reúne os três parâmetros técnicos existentes. O filtro mantém os índices originais para abrir o detalhe correto. As quatro subabas de Governança não mudam.

A interface usa `effect` retornado pelo Core. Para o contrato anterior, apenas os três IDs técnicos conhecidos têm classificação de compatibilidade; outros registros não são classificados por inferência. Classificação e botões nunca concedem autoridade de escrita.

Cards, filtros, detalhe, modal, revisão, confirmação, journal e recuperação existentes são reutilizados. O novo comando direto apresenta “Alterar destaque”. Propostas anteriores mostram seu rito original e, quando a revisão foi superada, permanecem visíveis sem ação. O motivo de bloqueio do Core é escapado e exibido nos detalhes.

Navegação por teclado inclui setas, Home e End, com estado ARIA e foco. A troca de subaba limpa os filtros e consulta novamente o leitor existente. O encerramento da sessão descarta dados e retorna à subaba GEAPA. Nenhuma chamada remota foi acrescentada fora do cliente institucional.

## Verificação

- `tests/parameter-sections.test.cjs`: DOM real em jsdom, subabas, teclado, filtros, índice de detalhe, bloqueios, prévia, revogação visual e limpeza de sessão.
- `tests/institutional-parameters.test.cjs`: contratos anteriores e igualdade da agenda completa ao alternar o destaque.
- Suíte integral: 438 testes; tipos, build e reprodução determinística DEV/PROD.
- `tests/visual/parameters.html` e `parameters-preview.mjs`: ensaio sintético local pelo servidor de fixtures. Não usa Firebase ou API remota. Validado em Chrome headless a 1280, 390 e 320 px, inclusive prévia/confirmar no modal.

Nenhuma alteração no consumidor de Atividades, preload, frequência, Auth, App Check, endpoints ou configurações de ambiente. DEV precisa de homologação publicada posterior com o Core coordenado e Auth/App Check reais. Não houve deploy, push, PR ou merge nesta etapa local.
