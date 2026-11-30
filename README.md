# Editor Pixel Art

Um editor genérico para jogos em pixel art que roda no navegador (GitHub Pages). Ele abre o repositório do jogo
(ou uma pasta do computador) e deixa mexer em tudo o que não é código:

- **Pixel art**: abre qualquer PNG do jogo em abas. Lápis, pincel, borracha, linhas, formas, balde, trocar cor,
  conta-gotas (volta ao lápis depois de pegar a cor), seleções (retângulo, círculo e pixel a pixel, com + e −;
  Ctrl+clique também seleciona pixels), mover, distorcer, espelhar, girar, mudar o tamanho da tela e redimensionar sem borrar.
  **Prévia ao vivo**: uma janela que se arrasta e muda de tamanho, com a arte numa cena (fundo de cor ou um mapa,
  junto com outras artes do jogo) ou no jogo de verdade, numa tela escolhida — cada pixel pintado aparece na hora.
  **Testar muralha** (aba Muralha da prévia): para folhas de encaixe automático como a cerca (4 × 4 peças, uma
  para cada combinação de vizinhos). Desenhe muros num canteiro e cada ladrilho escolhe a peça sozinho; a folha
  aberta mostra a grade das 16 peças, a linha do pé e a peça debaixo do mouse, e o canteiro muda enquanto você pinta.
  Salvar grava o PNG de volta no repositório (um commit) e a miniatura da lista, os mapas e a interface já mostram a nova. A aba **+** cria uma arte nova numa pasta do jogo, com
  uma observação do que ela é (fica em `editor/notas-artes.json`). Fechar uma aba não salva pergunta antes.
- **Interface**: o jogo roda em duas telas de celular (em pé e deitado). Em **Editar interface** o jogo para e:
  - a **árvore de nós** (à esquerda) mostra quem é mãe e quem é filho; mover a mãe leva os filhos junto;
  - qualquer elemento pode ser arrastado, aumentado, escondido (👁), ter o texto, a cor e o tamanho da letra trocados;
  - botões têm a aparência de cada **estado**: normal, mouse em cima, apertado, desativado e selecionado
    (cor da escrita, cor de fundo e painel);
  - painéis: qualquer imagem do projeto vira moldura 9-slice;
  - **Ctrl+Z / Ctrl+Y** desfazem e refazem; **zoom** com os botões ou Ctrl + roda;
  - “Original do jogo” e “Como estava salvo” voltam um elemento atrás.
  - **Telas do jogo**: o jogo pode registrar as telas dele (`window.EDITOR_TELAS`) e o editor abre qualquer uma
    direto no modo editar, sem precisar jogar até ela; elementos escondidos aparecem pela árvore (botão ◌).
  Tudo vai para um arquivo `interface.json`, que a `ponte.js` aplica no jogo publicado.
- **Textos**: lê todas as telas do jogo e lista os textos para trocar (vira ajuste da interface).
- **Sons**: o **volume de cada efeito** (uma barra por som, ▶ para ouvir, Salvar grava `editor/sons.json` ou o arquivo de `"volumes"` no editor.json); ouvir, trocar e baixar os sons; gerar efeitos novos no ElevenLabs com a chave da sua conta.
- **Molduras**: a moldura de seleção de cada peça do jogo (os cantinhos que aparecem quando o jogador toca nela). Arraste as bordas ou o meio, ajuste ao desenho com um clique, e Salvar grava `editor/molduras.json` (ou o arquivo de `"molduras"` no editor.json).
- **Arquivos**: renomear, mover, duplicar e apagar, vendo antes onde cada arquivo é usado.
- **Dados**: abre os `.json` do jogo (nomes, textos, preços, vida…) como formulário e grava de volta.
- **Mapas**: mapas de ladrilhos em `mapas/*.json`. Camadas de ladrilhos (no chão ou na frente) e de objetos,
  terrenos pintados por célula (água, terra… o jogo desenha do jeito dele), colisões (retângulo e círculo, em
  vermelho), marcadores (inimigos, pontos de início) e propriedades livres. Peças com nome vêm da biblioteca do
  jogo; qualquer pedaço de qualquer PNG também vira ladrilho ou objeto. Desfazer, duplicar, zoom e encaixe na grade.

## Atalhos

| Onde | Atalho | O quê |
| --- | --- | --- |
| Todas | Ctrl+K | Paleta de comandos: busca e roda qualquer comando |
| Todas | Alt+1 … Alt+5 | Troca de aba |
| Pixel art | P B E L R O Y G K I M J U V D H | Ferramentas |
| Pixel art | [ e ] | Tamanho do pincel |
| Pixel art | Alt segurado | Conta-gotas na hora |
| Pixel art | Shift+clique | Linha reta desde o último ponto |
| Pixel art | Ctrl+clique | Seleciona pixel por pixel |
| Mapas | V B E O G R C M F U H | Ferramentas (F balde, U retângulo) |
| Mapas | X / Y / Z | Espelha ↔ / ↕ / gira 90° (escolhidos ou o pincel) |
| Mapas | Shift+clique, arrastar no vazio | Escolher vários |
| Mapas | Ctrl+Enter | Testar no jogo |
| Interface | Shift+clique | Escolher vários (alinhar e mover juntos) |
| Interface | Alt ao arrastar | Solta as guias magnéticas |
| Pixel art | Ctrl+Shift+N, Ctrl+E | Nova camada, juntar com a de baixo |
| Pixel art | S, T, Ctrl+B, Ctrl+U | Sombrear, pincel da seleção, seleção vira pincel, ajustar cores |
| Pixel art | , e . | Quadro anterior e próximo (animação) |
| Mapas | Ctrl+C / Ctrl+V | Carimbo: copiar e colar um pedaço do mapa |
| Todas | Ctrl+Z / Ctrl+Y, Ctrl+S | Desfazer, refazer, salvar |

| Pixel art | W, Q, N, F | Varinha, laço, pontilhado, degradê |
| Mapas | K, A | Caminho, zona/porta |
| Todas | Ctrl+Alt+S | Salvar tudo num commit só |

| Pixel art | Ctrl+O | Galeria de artes |
| Todas | F1 | Guia “Como usar” |

Todos os atalhos podem ser trocados no botão ⌨ do topo. Parando o mouse em cima de qualquer botão aparece o que ele faz.

## Usar

1. Publique este repositório no GitHub Pages: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   ramo `main`, pasta `/ (root)`. O endereço fica `https://<usuario>.github.io/editor-pixel-art-game/`.
2. Abra o endereço, vá na aba **Projeto** e coloque o dono e o nome do repositório do jogo (pode colar o link).
   Sem token dá para ver tudo (repositório público). Para **gravar**, crie um token:
   - GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**;
   - *Repository access*: **Only select repositories** → o repositório do jogo;
   - *Permissions → Repository permissions → Contents*: **Read and write**;
   - copie o token (`github_pat_…`) e cole no campo Token. Ele fica só no seu navegador
     (e só se marcar “Lembrar”); o jogo, rodando dentro do editor, não consegue lê-lo.
3. Atalho: `https://<usuario>.github.io/editor-pixel-art-game/?repo=dono/jogo&ramo=main&aba=Pixel` já abre o projeto.

No Chrome ou Edge do computador também dá para **abrir uma pasta** do disco e editar os arquivos direto.

## Ligar um jogo ao editor

### `editor.json` (opcional, na raiz do jogo)

```json
{
  "nome": "Meu jogo",
  "jogo": "index.html",
  "artes": ["assets/"],
  "paineis": ["assets/ui/"],
  "interface": "editor/interface.json",
  "dados": ["data/"]
}
```

| Campo | Para quê |
| --- | --- |
| `jogo` | O HTML do jogo no repositório, ou o endereço do jogo publicado (`https://…`). |
| `artes` | Pastas com os PNG que aparecem na aba Pixel art (vazio = o repositório todo). |
| `paineis` | Pastas com imagens para usar como painel/moldura na interface. |
| `interface` | Onde o editor grava os ajustes da interface. |
| `dados` | Pastas com os `.json` que aparecem na aba Dados. |
| `mapas` | Pastas dos mapas (padrão `mapas/`). |
| `ladrilho`, `fundoMapa` | Tamanho da célula e cor de fundo dos mapas novos. |
| `grades` | Terrenos que os mapas novos já trazem, com a cor de cada um: `{ "agua": "#3d7fd1" }`. |
| `propsMapa` | Propriedades que os mapas novos já trazem. |
| `biblioteca` | Arquivo com as peças e os marcadores do jogo (abaixo). |
| `pacote` | Pastas com o pacote de artes inteiro (aparece em Pixel art → Pacote inteiro). |
| `categorias` | Abas da galeria de artes: `{ "Inimigos": ["enemies", "goblin"] }` (palavras no caminho do arquivo). |
| `novos` | Onde fica o arquivo do “Usar no jogo” (padrão `editor/novos.json`): inimigos e decorações novos. O jogo precisa ler esse arquivo. |
| `gruposMapas` | Nomes dos grupos de mapas: `{ "campos": "Campos do Portão" }` (campos1, campos2… ficam juntos). |

Dá para preencher tudo pela aba **Projeto** e apertar “Salvar editor.json”.

### Mapas

Formato de `mapas/<nome>.json`:

```json
{ "versao": 1, "nome": "Fase 1", "largura": 30, "altura": 20, "ladrilho": 16, "fundo": "#4f8a3b",
  "folhas": ["assets/tiles.png"],
  "grades": [{ "nome": "agua", "cor": "#3d7fd1", "dados": "0,120,1,8,0,472" }],
  "camadas": [
    { "nome": "Chão", "tipo": "ladrilhos", "itens": [[x, y, folha, sx, sy]] },
    { "nome": "Objetos", "tipo": "objetos", "itens": [{ "f": 0, "sx": 0, "sy": 0, "w": 32, "h": 32, "ax": 16, "ay": 32, "x": 100, "y": 120, "tipo": "arvore" }] },
    { "nome": "Por cima", "tipo": "ladrilhos", "frente": true, "itens": [] } ],
  "colisoes": [{ "x": 0, "y": 0, "w": 32, "h": 16 }, { "t": "c", "x": 50, "y": 50, "r": 10 }],
  "marcadores": [{ "tipo": "inimigo", "x": 200, "y": 90 }],
  "props": { "id": "fase1" } }
```

`grades.dados` é RLE (valor, quantas células, valor, quantas…). `ax`/`ay` é o ponto de apoio do objeto (o pé).

A biblioteca (opcional) dá nomes às peças e desenho aos marcadores:

```json
{ "pecas": [{ "nome": "arvore", "folha": "assets/tiles.png", "x": 0, "y": 0, "w": 32, "h": 32, "ax": 16, "ay": 32, "n": 1 }],
  "marcadores": [{ "tipo": "slime", "nome": "Slime", "folha": "assets/slime.png", "x": 0, "y": 0, "w": 16, "h": 16, "ax": 8, "ay": 14 }] }
```

### Telas do jogo (opcional)

Para a aba Interface abrir qualquer tela sem precisar jogar, o jogo registra uma função para cada uma:

```js
window.EDITOR_TELAS = {
  'Menu principal': () => abrirMenu(),
  'Loja': () => abrirLoja(),
  'Resultado da batalha': async () => { await abrirBatalhaDeExemplo(); mostrarResultado(); },
};
```

### Publicação

Com `"publicacao": { "arquivo": "dist/jogo.html" }` no `editor.json`, depois de cada gravação o editor acompanha
até esse arquivo ser gerado de novo (por exemplo, por um GitHub Actions) e avisa “No jogo ✓”.

### `ponte.js` (para a aba Interface)

Copie `ponte/ponte.js` para o jogo e inclua no `<head>`, antes dos scripts do jogo:

```html
<script src="ponte.js" data-interface="editor/interface.json"></script>
```

- No jogo publicado, ela lê o `interface.json` e aplica os ajustes (em pé e deitado separados).
- Dentro do editor, ela congela o jogo no modo editar (pausa o `requestAnimationFrame` e as animações; o jogo pode
  olhar `window.__congelado` para parar o resto) e conversa com o editor.

Jogo de **um arquivo só**: embuta os ajustes antes da ponte, sem precisar de outro arquivo:

```html
<script>window.INTERFACE_EDITOR = { /* conteúdo do interface.json */ };</script>
<script>/* conteúdo da ponte.js */</script>
```

Quando `jogo` é um HTML do repositório, o editor injeta a ponte sozinho e carrega as imagens ao lado dele. Jogos com
vários scripts em módulos rodam melhor pelo endereço publicado (GitHub Pages do jogo), com a ponte incluída.

## Exemplo

A pasta `exemplo/` tem um jogo pequeno já ligado (o `editor.json` da raiz aponta para ele). Abra este próprio
repositório no editor para testar: `?repo=guima987/editor-pixel-art-game`.

## Estrutura

```
index.html        a página do editor (estilos e telas)
src/app.js        abas, abrir projeto, editor.json
src/fontes.js     GitHub (API REST) e pasta do computador
src/pixel.js      editor de pixel art
src/interface.js  aba Interface (telas, árvore de nós, propriedades, desfazer)
src/mapas.js      aba Mapas
src/dados.js      aba Dados (formulário dos .json)
ponte/ponte.js    vai dentro do jogo
exemplo/          jogo de exemplo
```

Sem dependências e sem etapa de build: são arquivos estáticos.

`python3 tools/empacotar.py` gera `dist/editor.html`, o editor inteiro num arquivo só (abre direto no navegador,
sem servidor). As perguntas do editor são janelas próprias da página, então funcionam também dentro de iframes.

## Uma cópia do editor para cada jogo

O editor genérico fica na raiz. Cada jogo ganha a sua cópia, já presa ao repositório dele: não pede dono, repositório
nem ramo, só o token **uma vez por aparelho** (fica guardado no navegador e o editor abre sozinho daí em diante).

- A lista fica em `jogos.json`: `{ "pasta", "nome", "dono", "repo", "ramo" }` por jogo.
- `python3 tools/empacotar.py` gera o editor genérico (`dist/editor.html`) e uma cópia por jogo em `jogos/<pasta>/index.html`.
- Endereço: `https://<usuario>.github.io/editor-pixel-art-game/jogos/<pasta>/` (ex.: `jogos/bastiao/`).
- **Link pessoal** (aba Projeto, depois de entrar): um endereço com `#acesso=<token>` que abre direto mesmo se o navegador
  apagar os dados. Ele leva o seu token: guarde só para você.
- O token nunca vai dentro do editor publicado: a página é pública e o repositório do jogo pode ser privado.

Para outro jogo: acrescente uma linha em `jogos.json` e rode o empacotar.

