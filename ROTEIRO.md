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

## Rodada 3
**Pixel art**: animação (quadros e linha do tempo, onion skin, tocar com fps, folha de sprites) · sombreamento pela paleta ·
pincel personalizado (carimbo da seleção) · ajustar cores (matiz, saturação, brilho, trocar cor em várias artes)
**Mapas**: propriedades livres por objeto · pré-fabricados (grupo salvo e reusado) · minimapa · mapa da vila (lotes e castelo)
**Interface**: temas e estilos reutilizáveis · animações de UI (abrir janela, apertar botão)
**Geral**: atalhos editáveis · versões anteriores (histórico de commits) de artes, mapas e interface
