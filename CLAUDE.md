# Personal Organizer

PWA pessoal (Vite + React + TypeScript + Supabase + react-query), publicado no
GitHub Pages. Tudo em português: nomes de variáveis, funções, comentários,
mensagens de commit e textos de interface.

## Antes de escrever qualquer código de interface

Todo pedido que crie ou altere tela, formulário, campo, botão, anexo, lista,
modal ou item de lista passa pela skill `padrao-ps` (ex-`padrao-ui`) ANTES da primeira linha de
código. Fluxo obrigatório:

1. Ler a skill `padrao-ps` por inteiro (o arquivo `.claude/skills/padrao-ui/SKILL.md` não existe neste repo).
2. Fazer o bloco de perguntas de lá em UMA mensagem só, numerada, com a opção
   padrão já marcada em cada item.
3. Esperar a resposta. Se a resposta cobrir só parte das perguntas, assumir o
   padrão no restante e listar essas premissas em três linhas antes de começar.
4. Implementar seguindo o padrão ao pé da letra. Qualquer variação "melhorada"
   precisa ser proposta antes, não entregue pronta.

## Estrutura de pastas (não criar pasta nova sem perguntar)

```
src/
  auth/            AuthContext (login por email/senha)
  components/      componentes de UI reutilizáveis
  hooks/           acesso a dados (Supabase + react-query), um arquivo por entidade
  lib/             lógica pura testável (parser, normalização, storage, datas)
  pages/
    financas/      extrato, fatura, resumos, importação
    apartamento/   itens (com nota fiscal e garantias), projetos, manutenção
    settings/      categorias, contas, banco de lançamentos, classificações
  styles/          CSS puro, um arquivo por área
supabase/
  migrations/      schema versionado (aplicado também via MCP do Supabase)
```

## Reuso obrigatório

Antes de criar componente novo, procurar em `src/components`. Já existem e
devem ser usados sempre que couber:

- `ModalBase` para qualquer modal.
- `useDialogos()` para confirmação (`confirmar`) e pergunta de texto (`pedirTexto`).
- `useToast()` para todo retorno de sucesso e de erro.
- `IconeSupabase` e `IconePng` para qualquer ícone.
- `ArquivoLink` para abrir arquivo de bucket privado (gera URL assinada).
- `TagMultiSelect` e `TagsChips` quando houver seleção de tags.

## Ícones

Todos vêm do bucket `icones` do Supabase Storage (público para leitura, ver
migration 0009), via `<IconeSupabase arquivo="nome.svg" />` (SVG, aceita máscara
com `currentColor`) ou `<IconePng arquivo="PNG/nome.png" />` (ilustração colorida).

- Nunca usar emoji, caractere solto (`✎`, `×`, `👁`) ou biblioteca de ícones,
  exceto os substitutos provisórios descritos abaixo.
- Em uso hoje: `broomstick.svg` (modo de edição), `save.svg` (salvar),
  `trash3.svg` (excluir).
- Ícone de ação (salvar, editar, excluir, adicionar, mover, copiar, fechar,
  confirmar, atualizar, selecionar): sempre `<IconeFuncao funcao="salvar" />`,
  nunca `<IconeSupabase arquivo="save.svg" />`. O arquivo de cada função é
  escolhido em Settings > Ícones > Ícones (Settings) e vale para o app todo
  (registro em `src/lib/iconesFuncoes.ts`). Função nova entra nesse registro.
- Ícone que ilustra título (categoria, aba): `<IconeUso alvoTipo alvoId rotulo />`,
  com `modoEdicao`/`onEditar` abrindo `ModalIcone`. Dados em `icones_usos`.
- Abas (principais e sub-abas) usam `<NavAbas grupo="..." />`; nome, ícone e
  ordem vêm de `abas_config`. Aba nova entra em `src/lib/abas.ts`.
- Se o ícone necessário não existir no bucket, NÃO parar. Usar um substituto
  provisório: SVG inline simples, criado só em `src/components/IconesProvisorios.tsx`,
  com o comentário `// PROVISORIO: trocar por <nome-sugerido>.svg`. Nunca emoji
  nem caractere solto.
- Todo substituto provisório entra na tabela "Ícones pendentes" da aba
  personal-organizer do backlog compartilhado (ver o fim deste arquivo), com o
  nome sugerido e, quando der, a imagem do ícone. Essa lista mora só lá: não
  existe mais `ICONES_PENDENTES.md` no repositório. Citar o ícone na resposta
  final, para o usuário enviar o arquivo depois.
- Todo ícone novo incluído (função, título, aba, substituto provisório ou arquivo
  do bucket) deve aparecer na aba Settings > Ícones, na seção correspondente:
  "Ícones (Settings)" para ícone de função (entra em `FUNCOES_ICONE`), "Ícones (UI)"
  para ícone de título/aba (entra via `icones_usos`) e "Ícones (Galeria)" para arquivo
  do bucket: cada pasta do bucket `icones` é uma subseção (arquivos soltos ficam em
  "Sem pasta") e a máscara é um liga/desliga da galeria. Conferir a aba
  antes de dar o trabalho como pronto e citar em qual seção o ícone ficou.
- Ao escolher um ícone no `ModalIcone`, o arquivo é copiado para a pasta `em-uso` do
  bucket (`copiarParaEmUso` em `src/hooks/useIcones.ts`) e o uso (`icones_usos`) aponta
  para a cópia, para que apagar ou renomear a pasta de origem não afete quem já usa o
  ícone. Nunca gravar um uso apontando direto para a pasta de origem.
- Quando o arquivo for enviado ao bucket, trocar o uso pelo ícone real, remover
  o substituto de `IconesProvisorios.tsx` e apagar a linha da tabela no backlog.

## Estilo

CSS puro, um arquivo por área em `src/styles`. Sem `style` inline, sem Tailwind,
sem biblioteca de componentes. Usar apenas as variáveis já existentes
(`var(--bg)`, `var(--bg-raised)`, `var(--border)`, `var(--text)`, `var(--text-h)`,
`var(--danger)`, `var(--accent-border)`). Cor ou token novo só com aprovação
explícita.

Classes já disponíveis, preferir a criar equivalente: `.btn-icone`,
`.btn-icone-perigo`, `.icone-mascarado`, `.modal-acoes`, `.modal-edicao`,
`.lista-documentos`, `.documentos-secao`, `.upload-form`, `.hierarquia-vazio`.

## Dados

- Um hook por entidade em `src/hooks`, react-query direto sobre o Supabase.
- Tipos em `src/types/index.ts`, nunca declarados soltos na página.
- Toda mudança de schema vira migration numerada em `supabase/migrations`.
- Caminho de arquivo no Storage sempre por função em `src/lib/storage.ts`
  (padrão `caminhoXxx(...)`), nunca string montada dentro do componente.
- Bucket sempre privado, acesso só autenticado, com policy na migration.

## Leitor de documentos

- Formulário que lê arquivo usa `useLeitor`, `ArquivosNovos`, `BotaoLerDocumento` e `RotuloLido`
  (README, seção "Leitor de documentos"). Campo preenchido nunca é trocado (`completarVazios`/`completarLinhas`)
  e o arquivo só sobe ao salvar.
- Mudou o nome de um campo em `src/lib/documentosPadrao.ts`: mudar também em `src/lib/leitorPessoais.ts`.
- Teste do leitor só com dados inventados (`folha()` em `src/lib/leitorFolhaDeTeste.ts`), nunca com documento real.
- Sub-aba que repete o conteúdo de outra entra em `MESMA_PERMISSAO` (`src/lib/permissoesAbas.ts`).

## Offline (Apartamento, Documentos e Finanças)

Apartamento e Documentos abrem sem internet; Finanças abre só para leitura (README, seção "Uso offline"). O que isso exige de quem mexe:

- Consulta nova de Apartamento, Documentos ou Finanças entra na lista fechada
  `CONSULTAS_OFFLINE` (`src/lib/offline/persistencia.ts`) E no aquecimento
  (`src/components/AquecimentoOffline.tsx`), senão não existe offline.
- Consulta de Finanças leva o id de quem está logado (`useAuth().session?.user.id`)
  no segundo elemento da queryKey: o cache do aparelho é um só e não pode misturar
  logins. O escopo (eu, pessoa, Conjunto) é filtrado no cliente, a partir do que a
  RLS devolve (`src/lib/financas.ts`). Busca de uso único (ex.: regras da importação)
  usa chave fora da lista, para não encher o cache.
- Lista de anexos nova (campo `arquivo_url`) entra em `BUCKET_POR_CONSULTA`
  (`src/lib/offline/arquivos.ts`); o arquivo é guardado pela chave bucket +
  caminho, nunca pela URL assinada. Abrir ou baixar arquivo passa por
  `ArquivoLink`/`BotaoBaixarArquivo`, que já usam a cópia local.
- Mudou o formato de dados de uma consulta guardada: aumentar `VERSAO_DO_CACHE`.
- Nunca passar de 2^31 - 1 ms em `setTimeout` nem em `gcTime` (cerca de 24,8 dias):
  o temporizador dispara na hora e o react-query descarta as consultas.
- O service worker não guarda resposta da API nem arquivo privado (`vite.config.ts`).
  Dado pessoal guardado no aparelho precisa ser apagado ao sair da conta
  (`src/lib/offline/limpar.ts`).
- Sem internet toda alteração é recusada na hora (`onMutate` em `src/main.tsx`).
  Editar offline com fila é um item do backlog compartilhado, não está feito.

## Segurança

- O repositório é público: nunca commitar chave, senha, token, `.env` nem arquivo pessoal.
- Tabela nova de Apartamento, Storage, Documentos ou Gatos nasce com as policies da aba dona
  (`pode_aba('<chave>', false|true)`, migration 0037), nunca com "qualquer login autenticado".
  Documentos pessoais seguem `nivel_documento`/`nivel_vistos` (1 ver, 2 criar e editar, 3 excluir;
  nem o admin vê os de quem tem login), espelhadas em `src/lib/pessoasVisiveis.ts`.
  Arquivo novo em bucket privado entra em `pode_objeto` pela pasta.
- Domínio externo novo (script, API, imagem, iframe) precisa entrar na Content Security Policy
  (`politicaDeSeguranca` em `vite.config.ts`), senão o navegador bloqueia no app publicado.
- Função `security definer` nova: `set search_path = public` e `revoke ... from public, anon`.
- Tabela nova em `public` também leva a policy restritiva `exige_mfa` (migration 0038): quem tem app
  autenticador só acessa com sessão que passou pelo código (aal2).

- `mfa_ok()` também confere se a sessão existe e tem menos de 90 dias (migration 0042). Ao mudar a validade,
  mudar junto `VALIDADE_DO_LOGIN_DIAS` em `src/lib/aparelhos.ts`.
- Nada é gravado no aparelho quando o login não é lembrado: código novo que guarda dado pessoal no aparelho
  confere `loginTemporario()` (`src/lib/loginDoAparelho.ts`) e entra em `limparTudoAoSair`.

## Feedback, erros e estados

- Sucesso e erro sempre com `mostrarToast(...)`, erro formatado por
  `mensagemDeErro(err)`.
- Ação destrutiva sempre com `confirmar({ ..., perigoso: true })`.
- Toda tela ou seção trata os três estados: carregando (`Carregando…`), vazio
  (frase curta com a classe de vazio) e erro.
- Todo botão de ícone leva `title` e `aria-label`.

## Git

O branch principal é **`main-po`** (não existe `main` nem `master`). PR, merge, rebase
e comparações usam sempre `main-po` como base. O deploy no GitHub Pages roda a partir
dele (`.github/workflows/deploy.yml`). Merge de PR neste repositório é por commit de merge.

## Antes de dizer que terminou

Rodar `npm run lint`, `npm test` e `npm run build`. Se algum falhar, corrigir ou
avisar de forma explícita. Não declarar pronto sem ter rodado.

Se alguma parte do pedido não foi feita, dizer qual e por quê. Entregar parcial
dizendo que está completo é o pior resultado possível.

## Backlog compartilhado

O que combinamos fazer "depois", de todos os projetos, fica no documento
compartilhado "Backlog dos projetos" (Claude Docs):
https://claude.ai/code/artifact/16715225-4af5-4a33-8479-1837e75eb556
Cada projeto tem uma aba (esta é "personal-organizer"), mais a aba "Brain dump"
para ideias soltas. Regras:

- Quando a usuária disser que algo fica para depois, registrar lá na hora, sem
  ela precisar pedir. Ao fazer um item, apagar a linha.
- Ler o tópico antes de propor algo novo, para não repetir o que já foi
  combinado ou descartado.
- Se não conseguir abrir o documento, avisar a usuária em vez de seguir sem ele.
