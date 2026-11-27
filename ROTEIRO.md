# Roteiro do Editor Pixel Art

Ferramentas escolhidas na entrevista de 27/11/2026, a partir do que editores conhecidos oferecem: Aseprite e Pixelorama
(pixel art), Tiled, LDtk e o TileMap do Godot (mapas), e os Control/Theme/StyleBox do Godot e o Figma (interface).
Feito primeiro para computador (mouse e teclado). Ordem: um pouco de cada aba em cada rodada.

## Rodada 1 — o que mais ajuda no dia a dia (feita)
**Pixel art**
- [x] Pixel-perfect no lápis (tira os degraus duplos das linhas à mão)
- [x] Espelho/simetria (eixo vertical, horizontal ou os dois)
- [x] Modo ladrilho (arte repetida 3×3 enquanto pinta)
- [x] Grade com tamanho escolhido e guias arrastáveis
- [x] Atalhos: `[` e `]` tamanho do pincel · Alt segurado = conta-gotas · Shift+clique = linha reta do último ponto

**Mapas**
- [x] Balde e retângulo cheio (ladrilhos e terrenos)
- [x] Seleção múltipla (retângulo, Shift+clique): mover, duplicar, apagar juntos
- [x] Girar e espelhar objetos e ladrilhos
- [x] Testar no jogo (abre a batalha com o mapa na hora, sem salvar)

**Interface**
- [x] Alças de tamanho (largura e altura pelos cantos)
- [x] Alinhar e distribuir vários, com guias magnéticas
- [ ] Medidas de distância entre elementos ao arrastar (ficou para depois)
- [x] Vários celulares (pequeno, grande, tablet, computador)

**Geral**
- [x] Paleta de comandos (Ctrl+K: buscar e rodar qualquer comando)

## Rodada 2 (feita)
**Pixel art**
- [x] Camadas: esconder, opacidade, travar, renomear, subir/descer, duplicar, juntar, achatar (guardadas em editor/camadas/)
- [x] Paletas do jogo (editor/paletas.json): escolher cor, pôr cores, aviso de pixels fora e "ajustar à paleta"
- [x] Contorno automático (cor 1, com ou sem diagonais) e sombra ↘ (cor 2)
- [x] Antes e depois (como abriu ou foi salva, ao lado)

**Mapas**
- [x] Autotile com o desenho do jogo (biblioteca.terrenos: bloco 3×3 de bordas + 2×2 cantos), com chave para ver em cores
- [x] Pincel aleatório (Ctrl+clique nas peças ou Ctrl+arrastar na folha)
- [x] Carimbo: Ctrl+C no pedaço escolhido (objetos, ladrilhos e terrenos), Ctrl+V cola até em outro mapa

**Interface**
- [x] Âncoras (9 pontos da tela ou solto)
- [x] Fonte (do jogo ou comuns), negrito, espaço entre letras, contorno e sombra do texto
- [x] Criar elementos novos: texto, botão, painel e imagem

## Rodada 3 (feita)
**Pixel art**
- [x] Animação: folha de sprites em quadros (largura × altura), linha da folha, onion skin, tocar com fps, duplicar/vazio/apagar/mover quadros (guardado em editor/animacoes.json)
- [x] Sombrear pela paleta (S): esquerdo clareia, direito escurece, na cor vizinha do mesmo tom
- [x] Pincel da seleção (Ctrl+B e ferramenta T): a seleção vira carimbo
- [x] Ajustar cores (Ctrl+U): matiz, saturação, brilho; nesta arte ou em várias (por cima ou cópias com sufixo)

**Mapas**
- [x] Propriedades livres por objeto e marcador
- [x] Pré-fabricados (editor/prefabs.json)
- [x] Minimapa (clique leva a vista)
- [x] Mapa da vila: importar a vila do começo do jogo, editar, testar num jogo novo e salvar em mapas/vila.json

**Interface**
- [x] Estilos (temas): visual com nome usado por vários elementos; mudar o estilo muda todos
- [x] Animações de interface: ao aparecer e ao apertar, com prévia
- [x] Medidas de distância até o bloco de fora ao arrastar (pendente da rodada 1)

**Geral**
- [x] Atalhos editáveis (⌨ no topo ou Ctrl+K → "Atalhos")
- [x] Versões anteriores de artes, mapas e interface (histórico do GitHub)

## Rodada 4 (segunda entrevista — feita)
**Pixel art**
- [x] Varinha mágica (W; Shift: a cor em toda a arte) e laço (Q); Ctrl soma, Alt tira
- [x] Girar em qualquer ângulo sem borrar (RotSprite), na arte ou na seleção
- [x] Pontilhado (N: xadrez, ralo, cheio, linhas) e degradê pontilhado (F: da cor 1 à cor 2)
- [x] Importar (arrastar imagem para a área de pintura, colar ou botão) e exportar PNG 1×–8× e GIF animado

**Mapas**
- [x] Caminho (K): estrada ou rio arrastando, com largura; bordas e curvas pelo autotile
- [x] Zonas e portas (A): áreas com nome e portas que levam a outro mapa (duplo clique abre o destino)
- [x] Gerar mapa: árvores, pedras, flores, lago e trilha sorteados (o mesmo número gera o mesmo mapa)
- [x] Colisões automáticas para árvores, pedras e prédios (a biblioteca pode dizer a colisão de cada peça)

**Interface**
- [x] Aba Textos: lê todas as telas do jogo e lista o que está escrito para trocar
- [x] Sons por elemento: ao apertar e ao passar o mouse
- [x] Ícone dentro do elemento (antes ou depois do texto, com tamanho)
- [x] Editor visual das bordas do painel (9-slice) com prévia em três tamanhos

**Geral**
- [x] Aba Arquivos: renomear/mover (trocando o caminho onde é usado), duplicar, apagar, "onde é usado"
- [x] Salvar tudo num commit só (Ctrl+Alt+S)
- [x] Rascunho automático no navegador (oferece recuperar ao abrir o projeto)
- [x] Aba Sons: ouvir, trocar, baixar e gerar efeitos no ElevenLabs (só efeitos, com a chave da sua conta)
