# Editor Pixel Art

Um editor genérico para jogos em pixel art que roda no navegador (GitHub Pages). Ele abre o repositório do jogo
(ou uma pasta do computador) e deixa mexer em tudo o que não é código:

- **Pixel art**: abre qualquer PNG do jogo em abas. Lápis, pincel, borracha, linhas, formas, balde, trocar cor,
  conta-gotas, seleções, mover, distorcer, espelhar, girar, mudar o tamanho da tela e redimensionar sem borrar.
  Salvar grava o PNG de volta no repositório (um commit).
- **Interface**: o jogo roda em duas telas de celular (em pé e deitado). Em **Editar interface** o jogo para e:
  - a **árvore de nós** (à esquerda) mostra quem é mãe e quem é filho; mover a mãe leva os filhos junto;
  - qualquer elemento pode ser arrastado, aumentado, escondido (👁), ter o texto, a cor e o tamanho da letra trocados;
  - botões têm a aparência de cada **estado**: normal, mouse em cima, apertado, desativado e selecionado
    (cor da escrita, cor de fundo e painel);
  - painéis: qualquer imagem do projeto vira moldura 9-slice;
  - **Ctrl+Z / Ctrl+Y** desfazem e refazem; **zoom** com os botões ou Ctrl + roda;
  - “Original do jogo” e “Como estava salvo” voltam um elemento atrás.
  Tudo vai para um arquivo `interface.json`, que a `ponte.js` aplica no jogo publicado.
- **Dados**: abre os `.json` do jogo (nomes, textos, preços, vida…) como formulário e grava de volta.
- **Mapas**: chega numa próxima versão.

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

Dá para preencher tudo pela aba **Projeto** e apertar “Salvar editor.json”.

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
src/dados.js      aba Dados (formulário dos .json)
ponte/ponte.js    vai dentro do jogo
exemplo/          jogo de exemplo
```

Sem dependências e sem etapa de build: são arquivos estáticos.
