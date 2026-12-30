# Changelog

Gerado por `bun run release` a partir dos commits (Conventional Commits).

## [0.5.3](https://github.com/adriankubinyete/aegis/compare/v0.5.2...v0.5.3) (2026-12-30)

### Funcionalidades

- melhora os codigos de recuperacao e as telas de aviso ([6ac00fa](https://github.com/adriankubinyete/aegis/commit/6ac00fac0701fd781a1d50df16d9b2d5ebc257da))
- mostra a empresa no convite e na escolha de organizacao ([c2ae54c](https://github.com/adriankubinyete/aegis/commit/c2ae54c31fa5f03926f99ee372481a9097c0a761))
- redesenha a confirmacao em duas etapas ([57b2cf8](https://github.com/adriankubinyete/aegis/commit/57b2cf80fc0ba14abd2164aa20571bd2a9fbbccf))
- torna o segundo fator opcional para quem acessa o aegis ([97c0d1b](https://github.com/adriankubinyete/aegis/commit/97c0d1b8c7d0101d14f4841ec99eb5415a14f435))

### Correções

- corrige a troca de conta e os codigos de recuperacao antigos ([fdf846c](https://github.com/adriankubinyete/aegis/commit/fdf846c1abaea2ef5b67c2cc5d0b184fe668bf2b))

### Documentação

- adiciona o desenho e o plano das telas de login ([8a3e2e3](https://github.com/adriankubinyete/aegis/commit/8a3e2e301c66f26b1a804a8bb41172a605b9c83b))

## [0.5.2](https://github.com/adriankubinyete/aegis/compare/v0.5.1...v0.5.2) (2026-12-29)

### Funcionalidades

- redesenha as telas de login com fundo animado ([4ba87f2](https://github.com/adriankubinyete/aegis/commit/4ba87f245e0af96847baa3898c3890299cf802a9))

### Correções

- console nao aparece mais antes do login ([868be25](https://github.com/adriankubinyete/aegis/commit/868be2587f3d6dbc1dcd174049a5d5fee3cb82cd))
- limita o tamanho das ultimas entradas da API ([f0ae698](https://github.com/adriankubinyete/aegis/commit/f0ae698079b6a90822ad4af80a2422189e8ba71f))

## [0.5.1](https://github.com/adriankubinyete/aegis/compare/v0.5.0...v0.5.1) (2026-12-29)

### Correções

- tela de login nao rola mais no celular ([2fd7f79](https://github.com/adriankubinyete/aegis/commit/2fd7f79468744b27ec989e24a8438fb3c7165989))

## [0.5.0](https://github.com/adriankubinyete/aegis/compare/v0.4.9...v0.5.0) (2026-12-29)

### Funcionalidades

- avisa por e-mail quando ha um novo acesso a conta ([607562c](https://github.com/adriankubinyete/aegis/commit/607562c442d4fe2b96e68bd9e7a14e326ade9d3a))
- confere e documenta o backup do aegis ([3826d52](https://github.com/adriankubinyete/aegis/commit/3826d526ed399d85340ce178534f4ce2819d0676))
- deixa os papeis opcionais na api v1 ([b70aee8](https://github.com/adriankubinyete/aegis/commit/b70aee8977a229a23d431e4fb12feb0dce8c5dd9))
- envia a foto da pessoa aos aplicativos ([5b0367c](https://github.com/adriankubinyete/aegis/commit/5b0367c6db08409f5b129e7cb17a2f971994bb4e))
- limita o refresh token a 90 dias depois do login ([31239c9](https://github.com/adriankubinyete/aegis/commit/31239c9a33ae4a5edd4addf3a4f48e0c6b9201d7))
- ordena, busca e relaciona os erros nos logs ([726c5bd](https://github.com/adriankubinyete/aegis/commit/726c5bdb627ec2606804f8fbd78b965ecf837934))
- sai de todos os sistemas ao sair do aegis ([77dcec2](https://github.com/adriankubinyete/aegis/commit/77dcec2b49bcb54cda03b6eeb519a16386ad4cc2))

### Correções

- abre os detalhes de um erro a partir de qualquer aviso ([2b11491](https://github.com/adriankubinyete/aegis/commit/2b11491e2743a730a5eed97b5be8641396ec92c3))

### Documentação

- explica os aplicativos controlados e integrados no manual ([923f275](https://github.com/adriankubinyete/aegis/commit/923f275efc15bd6f49abed18bed25f37d3695a51))

## [0.4.9](https://github.com/adriankubinyete/aegis/compare/v0.4.8...v0.4.9) (2026-12-29)

### Funcionalidades

- aceita pagina na auditoria e informa o arquivo de cada log ([8aa96fb](https://github.com/adriankubinyete/aegis/commit/8aa96fbb62b91af388ae24e656471f55342486ea))
- explica o que muda ao dar ou tirar um acesso ([136ed62](https://github.com/adriankubinyete/aegis/commit/136ed6251c7a3597e5c50566cdf0ece9547fb476))
- mostra as listas do console em paginas de 20 ([b55a292](https://github.com/adriankubinyete/aegis/commit/b55a2925550ff71867a7ec86f87153af13570601))
- mostra o tipo do aplicativo no console ([6b9973e](https://github.com/adriankubinyete/aegis/commit/6b9973e3aedbac34bbd251a7ac8dc0413176356a))
- refaz a gaveta dos logs ([ed1b8d0](https://github.com/adriankubinyete/aegis/commit/ed1b8d0781bbfe219ebb2f7aca859db47e38bf10))
- separa os aplicativos em controlados e integrados ([dc3c63d](https://github.com/adriankubinyete/aegis/commit/dc3c63d149ce7ebbf818d20c887c62c0db4ea47a))

### Correções

- corrige o contraste e o cursor do console ([c42c882](https://github.com/adriankubinyete/aegis/commit/c42c88236f5c257398aca559733d231b736ffd1c))

## [0.4.8](https://github.com/adriankubinyete/aegis/compare/v0.4.7...v0.4.8) (2026-12-28)

### Correções

- formata o readme do sdk, que falhava no ci ([5561f87](https://github.com/adriankubinyete/aegis/commit/5561f8730e268d0fa189348ff561b1f8ae1a9a21))

### Documentação

- refaz o readme do repositorio em ingles e portugues ([5485d9b](https://github.com/adriankubinyete/aegis/commit/5485d9bdf0bc4718636ea5924a558af1550f0543))
- refaz o readme do sdk e adota a licença mit ([472252d](https://github.com/adriankubinyete/aegis/commit/472252defc55dce656eae09a37b90795f7392659))

## [0.4.7](https://github.com/adriankubinyete/aegis/compare/v0.4.6...v0.4.7) (2026-12-28)

### Funcionalidades

- prepara o sdk para o npm como @pvx/aegis ([91d1756](https://github.com/adriankubinyete/aegis/commit/91d1756572c95dcdb0b7486b4032812e66cb16d1))

## [0.4.6](https://github.com/adriankubinyete/aegis/compare/v0.4.5...v0.4.6) (2026-12-22)

### Correções

- impede excluir ou suspender a conta de emergencia ([7a23e3f](https://github.com/adriankubinyete/aegis/commit/7a23e3fdccb5cb23d57328a5471f4a9c5596dbe1))

## [0.4.5](https://github.com/adriankubinyete/aegis/compare/v0.4.4...v0.4.5) (2026-12-22)

### Funcionalidades

- agrupa as linhas de log do mesmo pedido ([923cfa3](https://github.com/adriankubinyete/aegis/commit/923cfa35484739915eed7b3b0e9600af08138ccc))
- guarda a busca e os filtros das listas na url ([f3fedc8](https://github.com/adriankubinyete/aegis/commit/f3fedc89b19d7f91a31f259fef819339db0891d2))
- mostra os logs do idp no console ([27d2338](https://github.com/adriankubinyete/aegis/commit/27d2338084f2a2c779b1cd940ed02f5f809f267e))
- permite renomear uma chave de acesso ([8f7e839](https://github.com/adriankubinyete/aegis/commit/8f7e839cafc9b29c4e95e4b896c38a62d8ff7581))
- poe busca na troca de organizacao da barra do topo ([cf90fc0](https://github.com/adriankubinyete/aegis/commit/cf90fc096fcf989e9f54d6430a107d936e744ad1))
- poe busca no filtro de organizacao da lista de usuarios ([748fc9c](https://github.com/adriankubinyete/aegis/commit/748fc9c37092d4eaf26db8ca1c1f87fd42d3d095))
- poe busca nos filtros da auditoria ([479fb9b](https://github.com/adriankubinyete/aegis/commit/479fb9b7a0c2ab6bcb8495156c596173568fd41d))
- refaz a pagina de logs em tela cheia com painel lateral ([89e0053](https://github.com/adriankubinyete/aegis/commit/89e0053f71588a0aed26457f7c7d70e47a67686f))
- troca os filtros das listas por combobox ([ac6b8b8](https://github.com/adriankubinyete/aegis/commit/ac6b8b8258cacddb5741a976f6631f15b86a0e4b))
- valida os pedidos no console com o schema da api antes de enviar ([55c6b64](https://github.com/adriankubinyete/aegis/commit/55c6b64116b1623a714d0d2e8c839ed922a58f8c))

### Correções

- alinha a altura dos filtros com a busca ([8a40989](https://github.com/adriankubinyete/aegis/commit/8a409893073d02abfdc3c9b42d57dde2811eb91e))
- aplica o hover translucido tambem no tema da aparencia ([912a5b8](https://github.com/adriankubinyete/aegis/commit/912a5b840bda27ed57540466c51d5d494d5095d2))
- corta os valores da url no limite da api ([246fccf](https://github.com/adriankubinyete/aegis/commit/246fccfdb082e2b0fb57e1b4c41dc568b72c40b2))
- deixa o item selecionado e o hover em cinza solido ([98b0f7c](https://github.com/adriankubinyete/aegis/commit/98b0f7cd44a1a90093f2753bc074de551cec7c7f))
- esconde a barra de rolagem das listas ate passar o mouse ([7a5be5a](https://github.com/adriankubinyete/aegis/commit/7a5be5a78f7feddb1f05514e7da27dd018eef3a1))
- mantem o filtro todas depois do f5 quando o padrao e outro ([19fe428](https://github.com/adriankubinyete/aegis/commit/19fe4287246059c5571c725e4d1eb2fb4df42a43))
- mostra que conectar e configurar saem da pagina ([247ac6a](https://github.com/adriankubinyete/aegis/commit/247ac6a8bef52b83bafbe98c178d065d553a3d86))
- revisa os limites dos formularios contra o schema da api ([43faa1a](https://github.com/adriankubinyete/aegis/commit/43faa1a7f577abd4dccaaba8aaa21637e781f02d))
- troca o azul do item selecionado por cinza e clareia o radio ([3b2120a](https://github.com/adriankubinyete/aegis/commit/3b2120ad5244f4463fb2c1d22f6e8c9391537e14))
- troca o foco azul dos campos por um contorno neutro ([0f71b5e](https://github.com/adriankubinyete/aegis/commit/0f71b5efd53af5fa3962ba1c6303a4d515f2245e))
- troca o hover e o item selecionado por branco translucido ([cebab60](https://github.com/adriankubinyete/aegis/commit/cebab60d8d66dcd60f06e429acd4e15fd6aa8c3c))
- troca os botoes ver por botoes fantasma com seta ([63f5b6b](https://github.com/adriankubinyete/aegis/commit/63f5b6be8551a88a879a0c8cbbfdd1306410d377))
- usa o mesmo campo de nome do usuario no perfil ([44f524e](https://github.com/adriankubinyete/aegis/commit/44f524e906ac31f59bc3568db55d502129a0a237))
- volta os filtros para a altura da busca ([b21a717](https://github.com/adriankubinyete/aegis/commit/b21a717a804f43d9e7e16ad67f584c18b315f58a))

## [0.4.4](https://github.com/adriankubinyete/aegis/compare/v0.4.3...v0.4.4) (2026-12-22)

### Funcionalidades

- exporta e importa os papeis e as permissoes de um aplicativo ([af166b4](https://github.com/adriankubinyete/aegis/commit/af166b4f824685b9efe9fc71d6cb70bee902ee93))
- mostra o comeco real do client secret no console ([e556f2c](https://github.com/adriankubinyete/aegis/commit/e556f2cf4cc337f8ab329f03615da8ca8c9879aa))

### Correções

- centraliza a linha de confirmacao do modal de excluir ([01d1b66](https://github.com/adriankubinyete/aegis/commit/01d1b66e865c14531007b9cfbb3c198bf2be6095))
- centraliza o modal de confirmacao e da mais espaco a ele ([f02997a](https://github.com/adriankubinyete/aegis/commit/f02997acec9fc1bac6d791409d89004609419775))
- centraliza o usuario e a acao na tabela de auditoria ([e6247d5](https://github.com/adriankubinyete/aegis/commit/e6247d5234e1e143f79267c77fd0834539a26305))
- da folga aos controles nas linhas de rotulo e valor ([a728e3f](https://github.com/adriankubinyete/aegis/commit/a728e3f4f7da89e856ce06720acb146c46edcf78))
- deixa a caixa do webhook do tamanho das outras ([d71a562](https://github.com/adriankubinyete/aegis/commit/d71a562ac52f1f3ec673252f10bdb25b5853b8eb))
- deixa a faixa de erro com a cara da zona de perigo ([5c9ebd0](https://github.com/adriankubinyete/aegis/commit/5c9ebd0eca0e699c584969cec520d903c07e0d85))
- deixa a uri longa caber no modal ([4f8c39f](https://github.com/adriankubinyete/aegis/commit/4f8c39f4ec13110cbfcb5f2378045cfb07fe60c4))
- deixa a zona de perigo do aplicativo em vermelho forte ([06e893b](https://github.com/adriankubinyete/aegis/commit/06e893b178df051ac0b72acf2a0f36a5690c0e96))
- deixa o hover dos botoes de contorno neutro e alinha os tamanhos ([34dacba](https://github.com/adriankubinyete/aegis/commit/34dacba75e537343e54cf418df464bf370d69d4c))
- deixa o modal de detalhes do erro so com dados tecnicos ([0f6854f](https://github.com/adriankubinyete/aegis/commit/0f6854fcf025faba4650304bb84b140c446d98db))
- deixa o modal de excluir aplicativo com cara de perigo ([7967185](https://github.com/adriankubinyete/aegis/commit/796718578942af3b2d9f3a3ea4675927f30eb431))
- diminui o espaco em volta do icone do modal de confirmacao ([ed4924b](https://github.com/adriankubinyete/aegis/commit/ed4924bc197e1e044fafd4311ad327e9f681bbd5))
- edita as configuracoes do aplicativo na propria linha ([afd37d0](https://github.com/adriankubinyete/aegis/commit/afd37d0cb73cca609cd4ad1e4611e34cb323ea02))
- edita o aplicativo pelo lapis e alarga os modais ([6970b19](https://github.com/adriankubinyete/aegis/commit/6970b190549250f1d3e2e999e0b2d1e00085bfe4))
- edita os detalhes do aplicativo por um icone no topo ([817769d](https://github.com/adriankubinyete/aegis/commit/817769dbc0add7125981c4546cf610626e0618b7))
- encurta o aviso de erro e tira o texto repetido ([b6601c5](https://github.com/adriankubinyete/aegis/commit/b6601c5609097f16be538842a4b77474028e8bbd))
- encurta o texto de excluir e deixa a palavra de confirmacao copiavel ([822f23b](https://github.com/adriankubinyete/aegis/commit/822f23baf8cdcd775fa8142878a6e6d8465cc143))
- exclui o aplicativo mesmo quando organizacoes o usam ([6709c7e](https://github.com/adriankubinyete/aegis/commit/6709c7e266a70fdf6b01940e035812d52a3dc3a1))
- junta o status e o id da requisicao numa linha no modal de detalhes ([855163c](https://github.com/adriankubinyete/aegis/commit/855163c21532f16e9b65fed42e2a08674cf2c3e5))
- leva a zona de perigo e as linhas de rotulo e valor para a pagina da organizacao ([bc326f0](https://github.com/adriankubinyete/aegis/commit/bc326f0b9c0e2af5d301f3d876114af977b30f10))
- leva a zona de perigo e as linhas de rotulo e valor para a pagina do usuario ([31414c9](https://github.com/adriankubinyete/aegis/commit/31414c98678091655419fec1c8b73fe9eb263dcb))
- mostra -dev na versao do console local ([d8d8a6d](https://github.com/adriankubinyete/aegis/commit/d8d8a6df11426b883cb864f4351ee1d604357a0c))
- mostra a zona de perigo do aplicativo com fundo tingido ([e04ee4f](https://github.com/adriankubinyete/aegis/commit/e04ee4f1711a729ba0e92061304bc7fbc42deba9))
- mostra as credenciais do aplicativo num modal proprio ([a73b30c](https://github.com/adriankubinyete/aegis/commit/a73b30c2abc8734d405efb425e26d6ffba0d6765))
- mostra as formas de segundo fator como linhas no cadastro ([ffd15bb](https://github.com/adriankubinyete/aegis/commit/ffd15bb06e879584e9a6cdb5a257b9c30c89ac58))
- mostra o status do aplicativo no topo ([a3f4d80](https://github.com/adriankubinyete/aegis/commit/a3f4d80e4b71fffdbceefaeb3887b987dd259e2f))
- mostra os aplicativos da organizacao como linhas ([9ae12a8](https://github.com/adriankubinyete/aegis/commit/9ae12a82d3cdcf44cc81c4e8e8e9804444b24b0b))
- mostra um aviso quando uma parte da pagina nao carrega ([75e460a](https://github.com/adriankubinyete/aegis/commit/75e460a6992a233185c8eb606e6a9c84b209b143))
- padroniza o modal de excluir aplicativo e leva o suspender para a zona de perigo ([efab220](https://github.com/adriankubinyete/aegis/commit/efab220791b386480f725cfb60fdfd77dae09d5f))
- poe a palavra de confirmacao numa linha propria ([4fd7287](https://github.com/adriankubinyete/aegis/commit/4fd7287e53a72033a4d2b7864a656acea000819f))
- poe icone no modal de feedback ([cfcac24](https://github.com/adriankubinyete/aegis/commit/cfcac24536586b87f522575db33929048b3eec51))
- poe o nome do aplicativo numa linha propria no login ([9ad7401](https://github.com/adriankubinyete/aegis/commit/9ad740106b5d9dd9842c1fc7a6ae6fa3eb7bc994))
- poe uma busca na aba de organizacoes do usuario ([01d8a55](https://github.com/adriankubinyete/aegis/commit/01d8a5565df46f5440231bfcb338d3844c9dd576))
- refaz a visao geral do aplicativo em linhas de rotulo e valor ([1d8a792](https://github.com/adriankubinyete/aegis/commit/1d8a792e55935e2d25938639187e0a4a102b9416))
- refaz o modal de criar aplicativo ([bad67c5](https://github.com/adriankubinyete/aegis/commit/bad67c55d7b2f34de13caf86d8a6dc6f65dafbcf))
- refaz o modal de detalhes do erro com a resposta da api ([ab5c892](https://github.com/adriankubinyete/aegis/commit/ab5c892893d5d6b978c6cecbe35249ef535b43a5))
- refaz o modal de excluir aplicativo e padroniza a largura dos modais ([7c2bffa](https://github.com/adriankubinyete/aegis/commit/7c2bffaa34c48ca34b9f2415906027822ae0c4aa))
- renomeia o aplicativo pelo titulo e poe os titulos fora dos blocos ([e7ed0b4](https://github.com/adriankubinyete/aegis/commit/e7ed0b492fb8d9c75f8ad671c49cd23d2e1ffa50))
- resume o texto do modal de excluir aplicativo ([0b0f888](https://github.com/adriankubinyete/aegis/commit/0b0f888248ee1a2f72f6578eea97a0953c9a82f7))
- separa o login do aplicativo numa secao e explica as linhas com (?) ([e36776d](https://github.com/adriankubinyete/aegis/commit/e36776d027aba481db6a568bf5877b54c9d6f56b))
- separa o status e o codigo com barras no modal de detalhes ([b28b1cf](https://github.com/adriankubinyete/aegis/commit/b28b1cf920f0cfab26cca9c69732da8f6c3bc4cd))
- tira a zona de perigo repetida da aba de seguranca do usuario ([cb1343b](https://github.com/adriankubinyete/aegis/commit/cb1343bf7d35808b377c3be69025fd0bfe73de16))
- tira o destaque dos campos ao passar o mouse ([8ab634b](https://github.com/adriankubinyete/aegis/commit/8ab634b696112f3b21bded47ab8bf5caa7ee8836))
- troca o botao de contorno por um fundo cinza sutil ([3990bcd](https://github.com/adriankubinyete/aegis/commit/3990bcd874639c8a13481998392073ee25fc53ff))
- volta o tipo do aplicativo para um switch ([eeba541](https://github.com/adriankubinyete/aegis/commit/eeba5412ffaa43673f08a84e1aac14f4745a258c))

## [0.4.3](https://github.com/adriankubinyete/aegis/compare/v0.4.2...v0.4.3) (2026-12-21)

### Funcionalidades

- abre membros e grupos da organizacao num modal com abas ([a31bdc8](https://github.com/adriankubinyete/aegis/commit/a31bdc8fb128634a1bf33a89e6dc34a72143371c))
- abre pessoas e grupos do aegis num modal com abas ([34a3229](https://github.com/adriankubinyete/aegis/commit/34a3229a1c13c45ef25fb0d4d53e1a5d1e23db9f))
- adiciona o botao de feedback ([1824a89](https://github.com/adriankubinyete/aegis/commit/1824a89dc44166e921b62a13a9596d840a3086b6))
- completa seus dados no perfil ([db4b0a3](https://github.com/adriankubinyete/aegis/commit/db4b0a358b0e79c56d6cb03557397259a34a80f4))
- deixa a equipe marcar um e-mail como verificado ([f3d758a](https://github.com/adriankubinyete/aegis/commit/f3d758ac65a7e29ae2df686345219943f0f43649))
- guarda no banco as configuracoes do sistema ([45a48cb](https://github.com/adriankubinyete/aegis/commit/45a48cb8797d93c9f5751112645d29d27c9696ed))
- junta o acesso do aegis numa pagina so ([d36a1ee](https://github.com/adriankubinyete/aegis/commit/d36a1ee815b432d1d99e05a3e922dd91347cbe71))
- junta seguranca ao perfil ([7b9c727](https://github.com/adriankubinyete/aegis/commit/7b9c72722abe69e60acd16fad12dfa057265ce1b))
- manda o feedback para o discord e edita o sistema na linha ([cde7861](https://github.com/adriankubinyete/aegis/commit/cde7861778c48c256dd0b7e42053eabb87e21a82))
- mostra as configuracoes do sistema na tela aegis ([991e9b8](https://github.com/adriankubinyete/aegis/commit/991e9b8fa8d30f530ccb55cbf5076ea1e3d7fa64))
- mostra uma pagina de erro quando a tela nao carrega ([2113c53](https://github.com/adriankubinyete/aegis/commit/2113c53316a106a65ee296dd4889750fe8d90d43))
- o tema leonardo recusa o modo claro ([d413a50](https://github.com/adriankubinyete/aegis/commit/d413a50c934d7df372e97926b05eb5b6cb3ff613))
- refaz a tela aegis com menu lateral e linhas ([1a656e5](https://github.com/adriankubinyete/aegis/commit/1a656e5bc696d49d4c8f9c92c201fb41a2e23130))

### Correções

- abre o grupo do aegis nas permissoes ([5850db8](https://github.com/adriankubinyete/aegis/commit/5850db81f8461eaf3f0eaba736bf354810e4624a))
- abre os papeis nas organizacoes num modal ([0fc9905](https://github.com/adriankubinyete/aegis/commit/0fc99050044afdf81af4a50bc05f15f0bc9f9346))
- abre os temas como botoes na aparencia ([92b1616](https://github.com/adriankubinyete/aegis/commit/92b16167640e66895f7d3cd24e57b953b5ca333e))
- alarga a coluna centralizada ([ed78fb5](https://github.com/adriankubinyete/aegis/commit/ed78fb5b7ff7dd28e43d6778d1605ba12fe4cfe8))
- alarga os botoes de tema ([c11d1eb](https://github.com/adriankubinyete/aegis/commit/c11d1eb2c28d8ce196278f30b56a634ba5db1219))
- alinha a busca de membros com o botao adicionar ([8ec90d0](https://github.com/adriankubinyete/aegis/commit/8ec90d0ec5d3a38e8b7b5576d46cf7ef71933e4f))
- alinha as telas de configuracao a esquerda ([4ec0d9e](https://github.com/adriankubinyete/aegis/commit/4ec0d9e6dea1d7c7f1e758cb05a39d2c95e2c828))
- alinha o painel aberto das linhas da tela aegis ([fcddec2](https://github.com/adriankubinyete/aegis/commit/fcddec2acbddf1c640bf024b6fd7a9133446153d))
- alinha os botoes de tema com a linha ([31616a3](https://github.com/adriankubinyete/aegis/commit/31616a3dae1773a3121735c6c7e573dc30580186))
- busca os grupos da organizacao como os membros ([a2a699f](https://github.com/adriankubinyete/aegis/commit/a2a699f729d47b41a5077ec43c049b7d4afb080a))
- censura letras soltas nos avisos do leonardo ([4b6b02e](https://github.com/adriankubinyete/aegis/commit/4b6b02e046ee4a4491940a016e1ada1af9e5ab22))
- censura uma palavra nos avisos do leonardo ([b2e8056](https://github.com/adriankubinyete/aegis/commit/b2e805663ababddf7ab32ebb0d1282177d13bd69))
- centraliza as telas da conta e encurta as descricoes ([ea6b144](https://github.com/adriankubinyete/aegis/commit/ea6b144fe90be739909b249df8eb8f2d623781a7))
- centraliza o aviso de administrador total na altura ([ef19836](https://github.com/adriankubinyete/aegis/commit/ef198368d214691ab8a31b39e5d2b81408e4ba25))
- da ritmo ao espacamento das telas de configuracao ([6d9ac5c](https://github.com/adriankubinyete/aegis/commit/6d9ac5cc57ee649f64e0da8467770213cd6baabb))
- deixa discreta a caixa desmarcada no estilo cgit ([2500d6f](https://github.com/adriankubinyete/aegis/commit/2500d6fe75d83677e77c5e4c512f8982204a730d))
- deixa legiveis os avisos do leonardo ([d445556](https://github.com/adriankubinyete/aegis/commit/d4455568a4765b061915424ef0658687c2a9d54e))
- deixa legivel a permissao com o mouse em cima ([775da9e](https://github.com/adriankubinyete/aegis/commit/775da9ea4ac3da4418d7703547081a2274502f24))
- deixa o feedback so com o icone ([5d81146](https://github.com/adriankubinyete/aegis/commit/5d8114675f9969e103c824e5ed893170c8c1c64e))
- deixa o leonardo aceitar o modo sistema escuro ([b317498](https://github.com/adriankubinyete/aegis/commit/b31749885f625cea5e8e5258c546d0e235bb97b3))
- deixa o modal do grupo do aegis igual ao mock ([4b91b8e](https://github.com/adriankubinyete/aegis/commit/4b91b8ecf5b54ab7a4f54c285e47f8885eb17f1c))
- deixa o nome do usuario editavel e usa duas colunas ([34bdda6](https://github.com/adriankubinyete/aegis/commit/34bdda61e393206fe609bf06e8883156d73610f3))
- destaca o aplicativo dado so a pessoa ([04810d0](https://github.com/adriankubinyete/aegis/commit/04810d0a2a315f6a2c7c84a4008a9483cca2a813))
- destaca o aviso de administrador total ([5283acb](https://github.com/adriankubinyete/aegis/commit/5283acb6d6ae6157cedac705cdf108464a7bd339))
- diminui o espaco entre os grupos de configuracao ([1751b92](https://github.com/adriankubinyete/aegis/commit/1751b92c58c453625c5c67c86de70fca301f252f))
- edita o grupo do aegis como no mock ([7e04984](https://github.com/adriankubinyete/aegis/commit/7e0498453ac76452df76583e3f54de9b6b4f4e4d))
- edita o sistema como no linear ([d7ecfac](https://github.com/adriankubinyete/aegis/commit/d7ecfacfe5aace675bc22bb467078bb3b14aec57))
- edita servidor e porta do e-mail num modal ([22b334d](https://github.com/adriankubinyete/aegis/commit/22b334de6155cc0daa1ae2e0556aeeaae67a72a9))
- edita um campo do e-mail por vez ([fe74925](https://github.com/adriankubinyete/aegis/commit/fe7492539c4d13af1b47e5d3cfaf91e6600df69a))
- edita usuario, links e webhook num modal ([d14f30e](https://github.com/adriankubinyete/aegis/commit/d14f30ed54c3af421108dbfc596e3d606d37e8f7))
- embaralha os avisos do leonardo ([0a2942f](https://github.com/adriankubinyete/aegis/commit/0a2942fff9545c02b8e4224aeea7bc6ed0f69a6b))
- mantem a pessoa escolhida e tinge a borda de excluir ([b43ded2](https://github.com/adriankubinyete/aegis/commit/b43ded2a95453c2fa1e0b4343d4cab1f5790aa2b))
- mostra a linha com o mouse em cima no estilo cgit ([2078a65](https://github.com/adriankubinyete/aegis/commit/2078a65b9f719d8ace43f4f40eb91a000790c1cb))
- mostra as visoes gerais e o usuario como linhas ([6ecd7fe](https://github.com/adriankubinyete/aegis/commit/6ecd7fe0ebb7fcb9c977c472ba999a4a97cd5b5d))
- mostra o acesso ao aegis do usuario como linhas ([e80638b](https://github.com/adriankubinyete/aegis/commit/e80638b63959515b63404f7ebecf11b10e806865))
- mostra o erro na visao geral e arruma a escolha de tema ([eeac7a8](https://github.com/adriankubinyete/aegis/commit/eeac7a8228192372355ad347580fac24d9f7b7c9))
- mostra o nome inteiro no botao de renomear ([ef4137b](https://github.com/adriankubinyete/aegis/commit/ef4137b220963e903d258112b5d2f3161e9c810c))
- mostra o valor e um botao editar em cada linha do sistema ([2c5b849](https://github.com/adriankubinyete/aegis/commit/2c5b8493793c26dc3598f17fc831b9e822a69684))
- mostra os papeis nas organizacoes como linhas ([67b9c9b](https://github.com/adriankubinyete/aegis/commit/67b9c9bde334aedafc8ccce1d871bc62c2122911))
- mostra papel e grupos do membro como linhas ([1c47033](https://github.com/adriankubinyete/aegis/commit/1c47033563936d73f2417fa459bcbe923b365c23))
- mostra um so aviso no leonardo ([8c35b49](https://github.com/adriankubinyete/aegis/commit/8c35b49260c040420b23c34fc5fcd5680d2e39cf))
- pede confirmacao para tirar quem ainda nao tem acesso ([e9e2251](https://github.com/adriankubinyete/aegis/commit/e9e225144b929f0bb14674ffa08555a8808e8453))
- poe o acesso dentro do grupo sistema ([95bb3d7](https://github.com/adriankubinyete/aegis/commit/95bb3d7e5e6e21e11ebca9034c458f9adef6bd4b))
- poe o administrador total numa aba propria ([2175597](https://github.com/adriankubinyete/aegis/commit/21755970377c5314e6d817bc3ce2795eafe22a74))
- poe o cracha ao lado de seus dados e o sair em vermelho ([7631375](https://github.com/adriankubinyete/aegis/commit/76313754472b0aabaed15da809a94144d43de75e))
- poe o cracha do perfil ao lado de seus dados ([e55b0f8](https://github.com/adriankubinyete/aegis/commit/e55b0f8b32dcb8f3bbd7ed5c5dad143be47d359a))
- refaz a aba de aplicativos do membro ([2c05a23](https://github.com/adriankubinyete/aegis/commit/2c05a231a8056193906cf23d7b8fe9968eef3519))
- reforca o glitch do leonardo ([f38cc26](https://github.com/adriankubinyete/aegis/commit/f38cc26cf9a9dc30547d33768dc7fc3cc7429767))
- separa o cabecalho das tabelas no estilo cgit ([08bc2d8](https://github.com/adriankubinyete/aegis/commit/08bc2d8c2893476012b3cb31327095d6118e2314))
- separa os grupos do menu da tela aegis ([c16eb22](https://github.com/adriankubinyete/aegis/commit/c16eb222645a9c62bb0ab11f623ff5aeff39a68f))
- simplifica o glitch do leonardo ([12eb2e4](https://github.com/adriankubinyete/aegis/commit/12eb2e44fa9531a2d16df5d5f60fe4cc1d09b4dc))
- tira a pessoa do aegis pelo modal ([0ab41cc](https://github.com/adriankubinyete/aegis/commit/0ab41ccacef8e60f0dc7740d97828bf37b57d559))
- tira o slug e o status repetidos da visao geral ([9ef6810](https://github.com/adriankubinyete/aegis/commit/9ef6810e043e9877900c5b0c38895d5787bdbb8c))
- tira o tracejado do aviso de administrador total ([bff4832](https://github.com/adriankubinyete/aegis/commit/bff4832a9dda8eb9fa512c82e289719aa37695cd))
- tira os papeis nos aplicativos do convite ([3733487](https://github.com/adriankubinyete/aegis/commit/3733487c25d6012e1eb44a15783849a1359cea7c))
- tira os separadores da lista de pessoas ([2135547](https://github.com/adriankubinyete/aegis/commit/2135547bde7e4758c113e62833ebff321715059e))
- tira uma pessoa do aegis direto na lista ([ef5d3cb](https://github.com/adriankubinyete/aegis/commit/ef5d3cbe68d438bf5ec659bd3ee19be42edb4165))
- troca uma frase do easter egg do leonardo ([2cded92](https://github.com/adriankubinyete/aegis/commit/2cded92a1b6cb2f19e608f7fbd230926506076c3))
- usa o botao de perigo para excluir o grupo ([7be04e9](https://github.com/adriankubinyete/aegis/commit/7be04e986582227e78eee3ad432d1a0673e0a4ad))

### Refatoração

- junta os escolhedores de pessoa num componente so ([be8f052](https://github.com/adriankubinyete/aegis/commit/be8f0527e6980968ada81998bb821b6119f9704b))

## [0.4.2](https://github.com/adriankubinyete/aegis/compare/v0.4.1...v0.4.2) (2026-12-21)

### Funcionalidades

- agrupa as opcoes da tela de seguranca ([2e4a9da](https://github.com/adriankubinyete/aegis/commit/2e4a9daa2df7094b7c88499e6db65b068fb6380b))
- refaz as telas de login ([69952e6](https://github.com/adriankubinyete/aegis/commit/69952e6abf87330530753c24e5322d801397ed43))
- usa as linhas de configuracao em aparencia, usuario e organizacao ([f0e4d58](https://github.com/adriankubinyete/aegis/commit/f0e4d58771340cdf6614cc18980a504dc9270148))

### Correções

- padroniza o termo segundo fator e os avisos do login ([bb92ce9](https://github.com/adriankubinyete/aegis/commit/bb92ce95d0c297c2df1b6878c06b8a9e30e8c79a))

## [0.4.1](https://github.com/adriankubinyete/aegis/compare/v0.4.0...v0.4.1) (2026-12-21)

### Correções

- simplifica o aviso de rede nao autorizada ([371dccd](https://github.com/adriankubinyete/aegis/commit/371dccd133eb33d11a5eb69bcfc023e5b4518e17))

## [0.4.0](https://github.com/adriankubinyete/aegis/compare/v0.3.0...v0.4.0) (2026-12-21)

### Funcionalidades

- permite console, login e api em enderecos separados ([0e4d029](https://github.com/adriankubinyete/aegis/commit/0e4d0294f4184271171c7e3324649d208a8e2331))

## 0.3.0 (2026-12-21)

### Funcionalidades

- abre o console depois de aceitar um convite ([8d95db8](https://github.com/adriankubinyete/aegis/commit/8d95db8a0d6587aac45380545827ad0dac5d9a90))
- aceita http nas uris de redirecionamento ([1bb7394](https://github.com/adriankubinyete/aegis/commit/1bb73940114b618d2b36d93f3486a593916682d6))
- adiciona app autenticador (TOTP) como segundo fator ([27a63ae](https://github.com/adriankubinyete/aegis/commit/27a63ae79b5e9e8292cffb6e20f29378574cb3de))
- adiciona as metricas da pagina de saude e permite renomear usuario ([1b9203e](https://github.com/adriankubinyete/aegis/commit/1b9203ed1c9985a862ed20322c99bdea73a26a99))
- adiciona bun quickstart e comandos de banco na raiz ([03a8f9c](https://github.com/adriankubinyete/aegis/commit/03a8f9c64435d97acd2288d14b6ad2238703d211))
- adiciona cache de leitura com redis ([b714936](https://github.com/adriankubinyete/aegis/commit/b714936d43e397fd434aa93e62f6695288ff8220))
- adiciona codigos de recuperacao e reset de fatores pelo staff ([a5e8b3b](https://github.com/adriankubinyete/aegis/commit/a5e8b3bf9d732361e0207f882b67c7b0ebf7624c))
- adiciona login com google para quem já tem conta ([36c67da](https://github.com/adriankubinyete/aegis/commit/36c67da6cefeefbdbb0b69446835295c8528b167))
- adiciona logs legiveis no console e arquivo json com rotacao ([e101b3a](https://github.com/adriankubinyete/aegis/commit/e101b3a49bcc969cad7edf852e4bc4aee95cc23e))
- adiciona matriz em lote, sub-recursos e excecoes por membro ([0b612f6](https://github.com/adriankubinyete/aegis/commit/0b612f60bbe396183ec562af17cb811a82282bc8))
- adiciona pagina de auditoria no console ([1a367ef](https://github.com/adriankubinyete/aegis/commit/1a367ef64c14e95cf7b3b0c7ec7d6e922dee625c))
- adiciona pagina de convite e envio por email ([8eef94a](https://github.com/adriankubinyete/aegis/commit/8eef94a27b11b9a3d05441c57309fa37e5b8026f))
- adiciona temas modern e cgit com cores configuraveis no console ([9e5e4c8](https://github.com/adriankubinyete/aegis/commit/9e5e4c85f8d23b0e8fa91cbb0e6661453fb6e37c))
- apaga sessões, códigos, tokens e links vencidos há mais de 30 dias ([d61b822](https://github.com/adriankubinyete/aegis/commit/d61b8225dc3732ba5052abdad1e615008fd5ea23))
- aplica a marca e a paleta do design.md ([9bfee9f](https://github.com/adriankubinyete/aegis/commit/9bfee9f652ad028ca15897e6a97c7cbc84225157))
- aplica o tema do console e toasts nas telas do idp ([ebf0af2](https://github.com/adriankubinyete/aegis/commit/ebf0af2240307bbb89f3fe31ffb2aa004f711ce1))
- avisa os aplicativos por webhook quando o acesso muda ([944bc79](https://github.com/adriankubinyete/aegis/commit/944bc790d3f44d4619841f39428dec021510a5de))
- compartilha o rate limit entre replicas com redis opcional ([7197266](https://github.com/adriankubinyete/aegis/commit/71972669bef3abfc8af8fa0375f7a1e17ee1fa41))
- cria a pagina de saude e melhora os erros e a selecao no console ([ebf9c9e](https://github.com/adriankubinyete/aegis/commit/ebf9c9ed581b6b282cf8b6f871a4ed4ce89d8280))
- cria contas sem organização e envia links de ativação e de nova senha ([24a5006](https://github.com/adriankubinyete/aegis/commit/24a50066ffc438be0b5e9fda672d053f47afc886))
- cria grupos de acesso e tira o aegis das organizacoes e dos aplicativos ([0c098b1](https://github.com/adriankubinyete/aegis/commit/0c098b18819b10e96eff9bdca53a5fd37e415946))
- cria o idp aegis com passkeys da fase 2 ([9e74c6b](https://github.com/adriankubinyete/aegis/commit/9e74c6b659ed7ab3d8dd115d0d98e99cdee770ff))
- decide o acesso ao console pelas permissões do aegis ([8faca30](https://github.com/adriankubinyete/aegis/commit/8faca306080e97eaf252cbd2b23923298dcab4eb))
- diz nos avisos por que não há acesso ([fc5c9a1](https://github.com/adriankubinyete/aegis/commit/fc5c9a1a5e6d9eec830945e2e9ce4d65326a4f46))
- encontra e exclui em lote as contas sem uso ([7aaeb31](https://github.com/adriankubinyete/aegis/commit/7aaeb31b8332f196ce91911e7aa69b2e20879b26))
- gera codigos de recuperacao em base32 legivel ([da977d7](https://github.com/adriankubinyete/aegis/commit/da977d73cc76f21628301ac151c8d7a91290ec2a))
- limita o tamanho de todo campo de entrada ([ac7ebc6](https://github.com/adriankubinyete/aegis/commit/ac7ebc61ec8a69eb37b51fc6c250145be442395a))
- lista todas as organizações da pessoa na aba organizações ([7309412](https://github.com/adriankubinyete/aegis/commit/7309412330b2f7201c2d53b5eecb4f01bda37a9b))
- mostra a marca do aplicativo no login e adiciona o demo ramal ([785f745](https://github.com/adriankubinyete/aegis/commit/785f745d26142718cec076a324b7c4935edf6a0d))
- mostra a saida do bun dev com rotulo por processo ([a85c8c6](https://github.com/adriankubinyete/aegis/commit/a85c8c6dd6bde085eb29f7d405342021df8bd79f))
- mostra a versao no console e cria release no github pela tag ([dd67771](https://github.com/adriankubinyete/aegis/commit/dd67771068a0957ccf7604dabd78fe3ddb0fd9a4))
- mostra acessos por dia e pendências na visão geral ([c51d80c](https://github.com/adriankubinyete/aegis/commit/c51d80ceeda26bc3f233a69da863b5c8e252694e))
- mostra nos logs o motivo das falhas e o estado do e-mail ([8430937](https://github.com/adriankubinyete/aegis/commit/84309376e24425ed01d3020ed9187a7e83e7ce43))
- mostra o erro original do navegador nos detalhes ([565a87e](https://github.com/adriankubinyete/aegis/commit/565a87eb7fb84a7dfffc9091d034315d9458d0df))
- mostra o ip e o navegador de cada login no histórico ([f378b71](https://github.com/adriankubinyete/aegis/commit/f378b71d28c94a3d4549a64ef839210474e2ba73))
- organiza a página de segurança em cartões ([883957b](https://github.com/adriankubinyete/aegis/commit/883957bdd7381e20afc663737ad3a2186f66b605))
- padroniza os cards do console com base no shadcn ([ceab077](https://github.com/adriankubinyete/aegis/commit/ceab07761c174bb2a5afc01224d9290d64dd03c9))
- pagina as listas da api e adiciona a auditoria por app ([c49c2e1](https://github.com/adriankubinyete/aegis/commit/c49c2e128900f49ab4b7ee7e12c3aa4c745c2c64))
- permite excluir um usuário ([ed76d7e](https://github.com/adriankubinyete/aegis/commit/ed76d7e8b46077097790909bd7c8323eed754795))
- permite que o aplicativo peça a senha de novo com prompt=login e max_age ([6dfe05e](https://github.com/adriankubinyete/aegis/commit/6dfe05ea83f83be4e4e5b63318ad4ea6ed304a23))
- permite que um aplicativo gerencie empresas e usuários pela api /v1 ([945082f](https://github.com/adriankubinyete/aegis/commit/945082f20895889386735759ea51ae7a4db12e70))
- reconstroi o console sobre shadcn ([421d2b9](https://github.com/adriankubinyete/aegis/commit/421d2b9e283753ba527ec0b6c9268862ea2c0a59))
- redesenha as telas do idp e traduz para portugues ([56b3fbf](https://github.com/adriankubinyete/aegis/commit/56b3fbfb4c7b67fb650459a1aee5087ae8497a92))
- refaz a página de perfil ([77c2852](https://github.com/adriankubinyete/aegis/commit/77c28528ac73491dfeb0a2c3df55130d5f48f0c5))
- reformula o console com listas paginadas, abas e auditoria por app ([232f5c1](https://github.com/adriankubinyete/aegis/commit/232f5c19cc139be04d89d6763a42a9ba961ee859))
- restringe por ip o console da equipe da plataforma ([cc0e7aa](https://github.com/adriankubinyete/aegis/commit/cc0e7aa98e80a7d613c68cd734ff39dec2233e8a))
- separa a configuração de smtp em variáveis simples ([cca3b53](https://github.com/adriankubinyete/aegis/commit/cca3b53235db0b962a2aa463f7d8acc56d23243e))
- traduz o console e o readme para portugues ([448260f](https://github.com/adriankubinyete/aegis/commit/448260f37cb5bc7e73b61e3524460a3b1b1f2664))
- usa root e aegis como dono padrao do seed em dev ([01c85f9](https://github.com/adriankubinyete/aegis/commit/01c85f99130fe3289c04b2e6bd0f8652201e8783))
- usa um só .env na raiz e aceita banco externo ([6c47f28](https://github.com/adriankubinyete/aegis/commit/6c47f281aa17b92179546925e346621dd5871f71))

### Correções

- aceita o clique do mouse na busca do menu ([5b7682f](https://github.com/adriankubinyete/aegis/commit/5b7682f659512597f3a6a5d3d002c4bebb126bd7))
- carrega o .env do IdP nos comandos do prisma ([76b9273](https://github.com/adriankubinyete/aegis/commit/76b9273d28dd4e7e1802db25088f0d91bf75d7f3))
- confirma a copia dos codigos de recuperacao ([af5e213](https://github.com/adriankubinyete/aegis/commit/af5e213d497a2bab6b79ec8c5cf935d54b1785c6))
- conta só a organização escolhida na lista de organizações ([9ff1602](https://github.com/adriankubinyete/aegis/commit/9ff160219d5d585a357b8e186268beee89a5b1b7))
- corrige as falhas da auditoria de segurança ([b13a484](https://github.com/adriankubinyete/aegis/commit/b13a484130223656978b205ca71e3a6a0d91c0dc))
- corrige scripts e testes no windows ([f6a9824](https://github.com/adriankubinyete/aegis/commit/f6a9824ddbeea8eab83cb256d7e596f74c25a71e))
- explica melhor a falha da chave de acesso ([373c32c](https://github.com/adriankubinyete/aegis/commit/373c32c3c6fb31f6a804671ee2cfed4e8bee81db))
- formata o changelog depois de cada release ([69a8f0d](https://github.com/adriankubinyete/aegis/commit/69a8f0dd073f83b99b18e9a062e4c37ac7e12021))
- mantém o modal aberto em cliques rápidos num dropdown ([312d0d3](https://github.com/adriankubinyete/aegis/commit/312d0d3d76acc178844eb4576002e71633edd554))
- mostra a foto de quem agiu na auditoria ([e453a7a](https://github.com/adriankubinyete/aegis/commit/e453a7a646e209e719d9ebca2424841a596e3b12))
- mostra o caminho dos 404 e serve os arquivos de um build novo ([370430b](https://github.com/adriankubinyete/aegis/commit/370430bb25e937cd827c6d59caa93decc39da234))
- mostra os poderes no aegis pelo papel na organizacao ([cc0530f](https://github.com/adriankubinyete/aegis/commit/cc0530f84bf158a88f1f265f42911b40dca8fb81))
- padroniza o nome no autenticador e na chave de acesso ([d27e0b4](https://github.com/adriankubinyete/aegis/commit/d27e0b4839c8cc55ce30d7690df0ec12965ebf08))
- põe o auth_time também no access token ([18ba8eb](https://github.com/adriankubinyete/aegis/commit/18ba8eb21bd396cf0db94c853ad75d82c9b6c05b))
- registra o motivo quando uma passkey falha ([6bec746](https://github.com/adriankubinyete/aegis/commit/6bec746c54986d64b692a5b564120b6baab3d08f))
- remove a versao do contrato openapi gerado ([7fc5cfc](https://github.com/adriankubinyete/aegis/commit/7fc5cfc249ddaa9dc0b796f4aa582efa264c6332))
- remove as animacoes do tema cgit no console ([b8c8b58](https://github.com/adriankubinyete/aegis/commit/b8c8b585765729c212d4a0c6c1f8387de926c3f3))
- tira nomes reais do codigo e exige o ISSUER ([0cad80e](https://github.com/adriankubinyete/aegis/commit/0cad80eb3ed6d72d30c14cf162e3763e4ef2c809))
- usa o ip real atrás do proxy e sobe sem o arquivo de log ([616718e](https://github.com/adriankubinyete/aegis/commit/616718eef54b1282ee0e3d1c88ea5235e125f771))

### Refatoração

- junta as migrations em uma só ([e3a322d](https://github.com/adriankubinyete/aegis/commit/e3a322d85bcf3814ac9f0ed5f06efb3e9660a9b8))
- separa contrato e implementacao dos services ([fa524bc](https://github.com/adriankubinyete/aegis/commit/fa524bcf529f98ee140684b3e665ba6c68603be0))

### Build e ferramentas

- adiciona biome, lefthook e dependency-cruiser ([4d9e482](https://github.com/adriankubinyete/aegis/commit/4d9e4823c11df693a042c845a7ed478d783054d9))
- adiciona versao unica do sistema e release automatico ([bef848b](https://github.com/adriankubinyete/aegis/commit/bef848b617da020905cd3ad81066f6a98d5d5865))
- bloqueia trailer de co-autoria nos commits ([c944ad1](https://github.com/adriankubinyete/aegis/commit/c944ad109d4a3da826816423a7b8800e4049620c))
- corrige a construção da imagem e reinicia os serviços após queda ([04bed0e](https://github.com/adriankubinyete/aegis/commit/04bed0ecbf8a10594250d433be8bc136583a1a8c))
- roda o container sem root e atualiza dependências vulneráveis ([215673f](https://github.com/adriankubinyete/aegis/commit/215673fdb115339cccf5a3684981f39561d05c38))

### Documentação

- atualiza a documentacao com a matriz, as excecoes e a marca ([012b34e](https://github.com/adriankubinyete/aegis/commit/012b34ef84ac76c55c5ff13546eb44f31e6127b9))
- atualiza o progresso e lista o que conferir antes do primeiro deploy ([e1c06a9](https://github.com/adriankubinyete/aegis/commit/e1c06a9b3974c8ca373f6277c6c3f8aaa165035a))
- cria o manual de integração em português ([4e2d8fc](https://github.com/adriankubinyete/aegis/commit/4e2d8fc1ce0694767c6309be5025e0b2cb10fa1b))
- explica os grupos de acesso para quem integra e a migracao ([c03d5ee](https://github.com/adriankubinyete/aegis/commit/c03d5ee7b8a8a4e370bbea7d410df50f16cc16d7))
- reescreve o README e move os detalhes para docs ([db5d7fa](https://github.com/adriankubinyete/aegis/commit/db5d7fadf004e4815db8fb37bda88e74688cbd9e))
- registra as regras de design e o plano das permissões do aegis ([09b9eb2](https://github.com/adriankubinyete/aegis/commit/09b9eb22632c85a1e8db3fb60e31c864801ed03d))
- simplifica o .env.example e atualiza os readmes ([dcf0b40](https://github.com/adriankubinyete/aegis/commit/dcf0b4003732a63da449cfcf82af565646542640))

## [0.2.0-alpha.5](https://github.com/adriankubinyete/aegis/compare/v0.2.0-alpha.4...v0.2.0-alpha.5) (2026-12-21)

### Funcionalidades

- abre o console depois de aceitar um convite ([8d95db8](https://github.com/adriankubinyete/aegis/commit/8d95db8a0d6587aac45380545827ad0dac5d9a90))
- adiciona as metricas da pagina de saude e permite renomear usuario ([1b9203e](https://github.com/adriankubinyete/aegis/commit/1b9203ed1c9985a862ed20322c99bdea73a26a99))
- cria a pagina de saude e melhora os erros e a selecao no console ([ebf9c9e](https://github.com/adriankubinyete/aegis/commit/ebf9c9ed581b6b282cf8b6f871a4ed4ce89d8280))
- cria grupos de acesso e tira o aegis das organizacoes e dos aplicativos ([0c098b1](https://github.com/adriankubinyete/aegis/commit/0c098b18819b10e96eff9bdca53a5fd37e415946))

### Correções

- explica melhor a falha da chave de acesso ([373c32c](https://github.com/adriankubinyete/aegis/commit/373c32c3c6fb31f6a804671ee2cfed4e8bee81db))
- mostra os poderes no aegis pelo papel na organizacao ([cc0530f](https://github.com/adriankubinyete/aegis/commit/cc0530f84bf158a88f1f265f42911b40dca8fb81))
- tira nomes reais do codigo e exige o ISSUER ([0cad80e](https://github.com/adriankubinyete/aegis/commit/0cad80eb3ed6d72d30c14cf162e3763e4ef2c809))

### Documentação

- explica os grupos de acesso para quem integra e a migracao ([c03d5ee](https://github.com/adriankubinyete/aegis/commit/c03d5ee7b8a8a4e370bbea7d410df50f16cc16d7))

## [0.2.0-alpha.4](https://github.com/adriankubinyete/aegis/compare/v0.2.0-alpha.3...v0.2.0-alpha.4) (2026-12-17)

### Funcionalidades

- mostra o erro original do navegador nos detalhes ([565a87e](https://github.com/adriankubinyete/aegis/commit/565a87eb7fb84a7dfffc9091d034315d9458d0df))

## [0.2.0-alpha.3](https://github.com/adriankubinyete/aegis/compare/v0.2.0-alpha.2...v0.2.0-alpha.3) (2026-12-17)

### Correções

- confirma a copia dos codigos de recuperacao ([af5e213](https://github.com/adriankubinyete/aegis/commit/af5e213d497a2bab6b79ec8c5cf935d54b1785c6))
- formata o changelog depois de cada release ([69a8f0d](https://github.com/adriankubinyete/aegis/commit/69a8f0dd073f83b99b18e9a062e4c37ac7e12021))
- mostra a foto de quem agiu na auditoria ([e453a7a](https://github.com/adriankubinyete/aegis/commit/e453a7a646e209e719d9ebca2424841a596e3b12))

## [0.2.0-alpha.2](https://github.com/adriankubinyete/aegis/compare/v0.2.0-alpha.1...v0.2.0-alpha.2) (2026-12-17)

### Funcionalidades

- aceita http nas uris de redirecionamento ([1bb7394](https://github.com/adriankubinyete/aegis/commit/1bb73940114b618d2b36d93f3486a593916682d6))
- adiciona bun quickstart e comandos de banco na raiz ([03a8f9c](https://github.com/adriankubinyete/aegis/commit/03a8f9c64435d97acd2288d14b6ad2238703d211))
- adiciona cache de leitura com redis ([b714936](https://github.com/adriankubinyete/aegis/commit/b714936d43e397fd434aa93e62f6695288ff8220))
- adiciona codigos de recuperacao e reset de fatores pelo staff ([a5e8b3b](https://github.com/adriankubinyete/aegis/commit/a5e8b3bf9d732361e0207f882b67c7b0ebf7624c))
- adiciona login com google para quem já tem conta ([36c67da](https://github.com/adriankubinyete/aegis/commit/36c67da6cefeefbdbb0b69446835295c8528b167))
- adiciona logs legiveis no console e arquivo json com rotacao ([e101b3a](https://github.com/adriankubinyete/aegis/commit/e101b3a49bcc969cad7edf852e4bc4aee95cc23e))
- adiciona matriz em lote, sub-recursos e excecoes por membro ([0b612f6](https://github.com/adriankubinyete/aegis/commit/0b612f60bbe396183ec562af17cb811a82282bc8))
- adiciona pagina de auditoria no console ([1a367ef](https://github.com/adriankubinyete/aegis/commit/1a367ef64c14e95cf7b3b0c7ec7d6e922dee625c))
- adiciona pagina de convite e envio por email ([8eef94a](https://github.com/adriankubinyete/aegis/commit/8eef94a27b11b9a3d05441c57309fa37e5b8026f))
- adiciona temas modern e cgit com cores configuraveis no console ([9e5e4c8](https://github.com/adriankubinyete/aegis/commit/9e5e4c85f8d23b0e8fa91cbb0e6661453fb6e37c))
- apaga sessões, códigos, tokens e links vencidos há mais de 30 dias ([d61b822](https://github.com/adriankubinyete/aegis/commit/d61b8225dc3732ba5052abdad1e615008fd5ea23))
- aplica a marca e a paleta do design.md ([9bfee9f](https://github.com/adriankubinyete/aegis/commit/9bfee9f652ad028ca15897e6a97c7cbc84225157))
- aplica o tema do console e toasts nas telas do idp ([ebf0af2](https://github.com/adriankubinyete/aegis/commit/ebf0af2240307bbb89f3fe31ffb2aa004f711ce1))
- avisa os aplicativos por webhook quando o acesso muda ([944bc79](https://github.com/adriankubinyete/aegis/commit/944bc790d3f44d4619841f39428dec021510a5de))
- compartilha o rate limit entre replicas com redis opcional ([7197266](https://github.com/adriankubinyete/aegis/commit/71972669bef3abfc8af8fa0375f7a1e17ee1fa41))
- cria contas sem organização e envia links de ativação e de nova senha ([24a5006](https://github.com/adriankubinyete/aegis/commit/24a50066ffc438be0b5e9fda672d053f47afc886))
- decide o acesso ao console pelas permissões do aegis ([8faca30](https://github.com/adriankubinyete/aegis/commit/8faca306080e97eaf252cbd2b23923298dcab4eb))
- diz nos avisos por que não há acesso ([fc5c9a1](https://github.com/adriankubinyete/aegis/commit/fc5c9a1a5e6d9eec830945e2e9ce4d65326a4f46))
- encontra e exclui em lote as contas sem uso ([7aaeb31](https://github.com/adriankubinyete/aegis/commit/7aaeb31b8332f196ce91911e7aa69b2e20879b26))
- gera codigos de recuperacao em base32 legivel ([da977d7](https://github.com/adriankubinyete/aegis/commit/da977d73cc76f21628301ac151c8d7a91290ec2a))
- limita o tamanho de todo campo de entrada ([ac7ebc6](https://github.com/adriankubinyete/aegis/commit/ac7ebc61ec8a69eb37b51fc6c250145be442395a))
- lista todas as organizações da pessoa na aba organizações ([7309412](https://github.com/adriankubinyete/aegis/commit/7309412330b2f7201c2d53b5eecb4f01bda37a9b))
- mostra a marca do aplicativo no login e adiciona o demo ramal ([785f745](https://github.com/adriankubinyete/aegis/commit/785f745d26142718cec076a324b7c4935edf6a0d))
- mostra a saida do bun dev com rotulo por processo ([a85c8c6](https://github.com/adriankubinyete/aegis/commit/a85c8c6dd6bde085eb29f7d405342021df8bd79f))
- mostra a versao no console e cria release no github pela tag ([dd67771](https://github.com/adriankubinyete/aegis/commit/dd67771068a0957ccf7604dabd78fe3ddb0fd9a4))
- mostra acessos por dia e pendências na visão geral ([c51d80c](https://github.com/adriankubinyete/aegis/commit/c51d80ceeda26bc3f233a69da863b5c8e252694e))
- mostra nos logs o motivo das falhas e o estado do e-mail ([8430937](https://github.com/adriankubinyete/aegis/commit/84309376e24425ed01d3020ed9187a7e83e7ce43))
- mostra o ip e o navegador de cada login no histórico ([f378b71](https://github.com/adriankubinyete/aegis/commit/f378b71d28c94a3d4549a64ef839210474e2ba73))
- organiza a página de segurança em cartões ([883957b](https://github.com/adriankubinyete/aegis/commit/883957bdd7381e20afc663737ad3a2186f66b605))
- padroniza os cards do console com base no shadcn ([ceab077](https://github.com/adriankubinyete/aegis/commit/ceab07761c174bb2a5afc01224d9290d64dd03c9))
- pagina as listas da api e adiciona a auditoria por app ([c49c2e1](https://github.com/adriankubinyete/aegis/commit/c49c2e128900f49ab4b7ee7e12c3aa4c745c2c64))
- permite excluir um usuário ([ed76d7e](https://github.com/adriankubinyete/aegis/commit/ed76d7e8b46077097790909bd7c8323eed754795))
- permite que o aplicativo peça a senha de novo com prompt=login e max_age ([6dfe05e](https://github.com/adriankubinyete/aegis/commit/6dfe05ea83f83be4e4e5b63318ad4ea6ed304a23))
- permite que um aplicativo gerencie empresas e usuários pela api /v1 ([945082f](https://github.com/adriankubinyete/aegis/commit/945082f20895889386735759ea51ae7a4db12e70))
- reconstroi o console sobre shadcn ([421d2b9](https://github.com/adriankubinyete/aegis/commit/421d2b9e283753ba527ec0b6c9268862ea2c0a59))
- redesenha as telas do idp e traduz para portugues ([56b3fbf](https://github.com/adriankubinyete/aegis/commit/56b3fbfb4c7b67fb650459a1aee5087ae8497a92))
- refaz a página de perfil ([77c2852](https://github.com/adriankubinyete/aegis/commit/77c28528ac73491dfeb0a2c3df55130d5f48f0c5))
- reformula o console com listas paginadas, abas e auditoria por app ([232f5c1](https://github.com/adriankubinyete/aegis/commit/232f5c19cc139be04d89d6763a42a9ba961ee859))
- restringe por ip o console da equipe da plataforma ([cc0e7aa](https://github.com/adriankubinyete/aegis/commit/cc0e7aa98e80a7d613c68cd734ff39dec2233e8a))
- separa a configuração de smtp em variáveis simples ([cca3b53](https://github.com/adriankubinyete/aegis/commit/cca3b53235db0b962a2aa463f7d8acc56d23243e))
- traduz o console e o readme para portugues ([448260f](https://github.com/adriankubinyete/aegis/commit/448260f37cb5bc7e73b61e3524460a3b1b1f2664))
- usa root e aegis como dono padrao do seed em dev ([01c85f9](https://github.com/adriankubinyete/aegis/commit/01c85f99130fe3289c04b2e6bd0f8652201e8783))
- usa um só .env na raiz e aceita banco externo ([6c47f28](https://github.com/adriankubinyete/aegis/commit/6c47f281aa17b92179546925e346621dd5871f71))

### Correções

- aceita o clique do mouse na busca do menu ([5b7682f](https://github.com/adriankubinyete/aegis/commit/5b7682f659512597f3a6a5d3d002c4bebb126bd7))
- carrega o .env do IdP nos comandos do prisma ([76b9273](https://github.com/adriankubinyete/aegis/commit/76b9273d28dd4e7e1802db25088f0d91bf75d7f3))
- conta só a organização escolhida na lista de organizações ([9ff1602](https://github.com/adriankubinyete/aegis/commit/9ff160219d5d585a357b8e186268beee89a5b1b7))
- corrige as falhas da auditoria de segurança ([b13a484](https://github.com/adriankubinyete/aegis/commit/b13a484130223656978b205ca71e3a6a0d91c0dc))
- corrige scripts e testes no windows ([f6a9824](https://github.com/adriankubinyete/aegis/commit/f6a9824ddbeea8eab83cb256d7e596f74c25a71e))
- mantém o modal aberto em cliques rápidos num dropdown ([312d0d3](https://github.com/adriankubinyete/aegis/commit/312d0d3d76acc178844eb4576002e71633edd554))
- mostra o caminho dos 404 e serve os arquivos de um build novo ([370430b](https://github.com/adriankubinyete/aegis/commit/370430bb25e937cd827c6d59caa93decc39da234))
- padroniza o nome no autenticador e na chave de acesso ([d27e0b4](https://github.com/adriankubinyete/aegis/commit/d27e0b4839c8cc55ce30d7690df0ec12965ebf08))
- põe o auth_time também no access token ([18ba8eb](https://github.com/adriankubinyete/aegis/commit/18ba8eb21bd396cf0db94c853ad75d82c9b6c05b))
- registra o motivo quando uma passkey falha ([6bec746](https://github.com/adriankubinyete/aegis/commit/6bec746c54986d64b692a5b564120b6baab3d08f))
- remove as animacoes do tema cgit no console ([b8c8b58](https://github.com/adriankubinyete/aegis/commit/b8c8b585765729c212d4a0c6c1f8387de926c3f3))
- usa o ip real atrás do proxy e sobe sem o arquivo de log ([616718e](https://github.com/adriankubinyete/aegis/commit/616718eef54b1282ee0e3d1c88ea5235e125f771))

### Refatoração

- junta as migrations em uma só ([e3a322d](https://github.com/adriankubinyete/aegis/commit/e3a322d85bcf3814ac9f0ed5f06efb3e9660a9b8))

### Build e ferramentas

- corrige a construção da imagem e reinicia os serviços após queda ([04bed0e](https://github.com/adriankubinyete/aegis/commit/04bed0ecbf8a10594250d433be8bc136583a1a8c))
- roda o container sem root e atualiza dependências vulneráveis ([215673f](https://github.com/adriankubinyete/aegis/commit/215673fdb115339cccf5a3684981f39561d05c38))

### Documentação

- atualiza a documentacao com a matriz, as excecoes e a marca ([012b34e](https://github.com/adriankubinyete/aegis/commit/012b34ef84ac76c55c5ff13546eb44f31e6127b9))
- atualiza o progresso e lista o que conferir antes do primeiro deploy ([e1c06a9](https://github.com/adriankubinyete/aegis/commit/e1c06a9b3974c8ca373f6277c6c3f8aaa165035a))
- cria o manual de integração em português ([4e2d8fc](https://github.com/adriankubinyete/aegis/commit/4e2d8fc1ce0694767c6309be5025e0b2cb10fa1b))
- reescreve o README e move os detalhes para docs ([db5d7fa](https://github.com/adriankubinyete/aegis/commit/db5d7fadf004e4815db8fb37bda88e74688cbd9e))
- registra as regras de design e o plano das permissões do aegis ([09b9eb2](https://github.com/adriankubinyete/aegis/commit/09b9eb22632c85a1e8db3fb60e31c864801ed03d))
- simplifica o .env.example e atualiza os readmes ([dcf0b40](https://github.com/adriankubinyete/aegis/commit/dcf0b4003732a63da449cfcf82af565646542640))

## 0.2.0-alpha.1 (2026-12-14)

### Funcionalidades

- adiciona app autenticador (TOTP) como segundo fator 27a63ae
- cria o idp aegis com passkeys da fase 2 9e74c6b

### Correções

- remove a versao do contrato openapi gerado 7fc5cfc

### Refatoração

- separa contrato e implementacao dos services fa524bc

### Build e ferramentas

- adiciona biome, lefthook e dependency-cruiser 4d9e482
- adiciona versao unica do sistema e release automatico bef848b
- bloqueia trailer de co-autoria nos commits c944ad1
