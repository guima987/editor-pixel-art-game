// Dicas: o que cada botão faz, num balão que aparece ao parar o mouse em cima (em todo o editor).
// Os elementos com `title` mostram o title; os que não têm ganham a descrição daqui (pelo id).

export const DICAS_PIXEL = {
  lapis: 'Pinta pixel por pixel com a cor escolhida. Botão esquerdo usa a cor 1, o direito a cor 2.',
  pincel: 'Pinta com um pincel maior (tamanho nas opções, ou [ e ]).',
  borracha: 'Apaga pixels (deixa transparente).',
  linha: 'Arraste para fazer uma linha reta.',
  retangulo: 'Arraste para fazer um retângulo (contorno ou cheio, nas opções).',
  elipse: 'Arraste para fazer um círculo ou elipse.',
  triangulo: 'Arraste para fazer um triângulo.',
  balde: 'Enche de cor a área de mesma cor em que você clicar.',
  trocar: 'Troca uma cor por outra na arte inteira (ou só na seleção).',
  conta: 'Clique num pixel para pegar a cor dele.',
  selRet: 'Arraste para escolher um retângulo da arte (para mover, copiar, apagar…).',
  selCirc: 'Arraste para escolher um círculo da arte.',
  selPixel: 'Clique ou arraste para escolher pixels soltos.',
  mover: 'Arraste para mover a seleção (ou a camada inteira).',
  distorcer: 'Puxe os cantos da seleção para entortar ou esticar.',
  sombreado: 'Passe por cima para escurecer (botão esquerdo) ou clarear (direito) usando as cores da paleta.',
  carimbo: 'Pinta com o desenho da seleção, como um carimbo.',
  varinha: 'Clique numa cor para escolher toda a área daquela cor.',
  laco: 'Desenhe à mão a borda do que quer escolher.',
  pontilhado: 'Pinta num padrão xadrez (efeito de meio-tom).',
  degrade: 'Arraste para fazer um degradê em pixels entre a cor 1 e a cor 2.',
  mao: 'Arraste para mover a tela (ou segure Espaço).',
};
export const DICAS_MAPA = {
  sel: 'Clique num objeto, marcador ou colisão para escolher e mover. Arraste no vazio para escolher vários.',
  ladrilho: 'Pinta ladrilhos (o pedaço escolhido à direita) célula por célula.',
  borracha: 'Apaga ladrilhos, objetos ou terreno onde clicar.',
  objeto: 'Coloca o objeto escolhido (árvore, casa, pedra…) onde clicar.',
  grade: 'Pinta terreno (terra, água, pedra…) — o jogo desenha as bordas sozinho.',
  colRet: 'Arraste para criar uma parede invisível retangular (onde ninguém passa).',
  colCirc: 'Arraste para criar uma parede invisível redonda.',
  marcador: 'Coloca um marcador: inimigos, ponto de início, etc.',
  balde: 'Enche a área com o ladrilho ou terreno escolhido.',
  retangulo: 'Arraste para pintar um retângulo de ladrilhos ou terreno.',
  caminho: 'Arraste para desenhar um caminho (estrada, rio) com o terreno escolhido.',
  zona: 'Arraste para marcar uma área especial ou porta que leva a outro mapa.',
  mao: 'Arraste para mover a tela (ou segure Espaço).',
};

const DICAS = {
  abaProjeto: 'Projeto: abrir o jogo (GitHub ou pasta) e as configurações do editor.',
  abaPixel: 'Pixel art: desenhar e editar as artes do jogo e do pacote (Alt+2).',
  abaInterface: 'Interface: mexer nos botões, janelas e textos das telas do jogo, em pé e deitado (Alt+3).',
  abaMapas: 'Mapas: editar a vila e os campos de batalha (Alt+4).',
  abaTextos: 'Textos: todos os textos das telas do jogo numa lista, para trocar (Alt+5).',
  abaSons: 'Sons: ouvir, trocar e gerar os sons do jogo (Alt+6).',
  abaDados: 'Dados: preços, nomes, vida e outros números do jogo, como formulário (Alt+7).',
  abaArquivos: 'Arquivos: últimos salvos, renomear, mover e apagar arquivos (Alt+8).',
  salvarTudo: 'Salvar tudo: grava todas as mudanças (artes, mapa, interface, dados) num envio só (Ctrl+Alt+S).',
  abrirAtalhos: 'Atalhos do teclado: ver e trocar as teclas de cada comando.',
  abrirAjuda: 'Como usar: um guia rápido de cada parte do editor.',
  ghDono: 'Dono do repositório no GitHub (o seu usuário). Pode colar o link inteiro do repositório aqui.',
  ghRepo: 'Nome do repositório do jogo no GitHub.',
  ghRamo: 'Ramo (branch) do repositório. Vazio = o ramo principal.',
  ghToken: 'Token do GitHub: a senha que deixa o editor ler e gravar no repositório. Fica só neste navegador.',
  ghAbrir: 'Abre o repositório do jogo no editor.',
  pastaAbrir: 'Abre uma pasta do computador (Chrome ou Edge) e edita os arquivos direto nela.',
  cfgNome: 'Nome do jogo (aparece no topo).', cfgJogo: 'O arquivo HTML do jogo (ou o endereço publicado).',
  cfgArtes: 'Pastas com as artes que o jogo usa.', cfgPaineis: 'Pastas com imagens para usar como moldura de janela na interface.',
  cfgInterface: 'Onde ficam salvos os ajustes da interface.', cfgDados: 'Pastas com os arquivos de dados (.json).',
  cfgSalvar: 'Grava estas configurações no editor.json do jogo.', cfgRecarregar: 'Lê de novo a lista de arquivos do repositório.',
  cor1: 'Cor 1: a do botão esquerdo do mouse. Clique para escolher.', cor2: 'Cor 2: a do botão direito do mouse. Clique para escolher.',
  seletorCor: 'Escolher a cor com o seletor do navegador.', alfaCor: 'Transparência da cor (0 = invisível, 255 = sólida).',
  pxPaletaSel: 'Paleta de cores: escolha qual conjunto de cores usar.', pxPaletaSalvar: 'Guarda a paleta no projeto.',
  pxEspelharH: 'Vira a arte (ou a seleção) de lado, como num espelho.', pxEspelharV: 'Vira a arte (ou a seleção) de cabeça para baixo.',
  pxGirar: 'Gira a arte (ou a seleção) 90 graus.', pxLarg: 'Largura da tela da arte, em pixels.', pxAlt: 'Altura da tela da arte, em pixels.',
  pxAncora: 'De que lado a tela cresce ou encolhe ao mudar o tamanho.', pxTela: 'Muda o tamanho da tela sem esticar o desenho.',
  pxEscalar: 'Aumenta ou diminui o desenho (sem borrar os pixels).', pxArquivo: 'Abrir uma imagem do computador.',
  pxExportarTipo: 'Formato para baixar (PNG ou GIF animado).', pxExportarZ: 'Quantas vezes maior baixar.',
  pxContorno8: 'Faz o contorno também nas diagonais.', artesZoom: 'Tamanho dos desenhos na galeria.',
  
  pxGradeTam: 'Grade grande: uma linha a cada tantos pixels. Digite qualquer valor (0 esconde).', pxGradeGCor: 'Cor da grade grande.', pxGradeG: 'Opacidade da grade grande.', pxGradeGEsp: 'Espessura da grade grande (pixels da tela).', pxGradeEsp: 'Espessura da grade (pixels da tela).', pxAlcaCor: 'Cor dos quadradinhos de redimensionar e distorcer.', pxLadrilho: 'Modo ladrilho: mostra a arte repetida em volta, para ver se emenda bem.',
  pxGuiasLimpar: 'Tira as linhas-guia.', pxNova: 'Cria uma pixel art nova, em branco.',
  pxAnimLigar: 'Marque se esta arte é uma folha de sprites (vários quadros de uma animação).', pxQw: 'Largura de cada quadro da animação.', pxQh: 'Altura de cada quadro da animação.',
  pxFps: 'Velocidade da animação (quadros por segundo).', pxLinha: 'Qual linha da folha é a animação.', pxTocar: 'Toca a animação.',
  pxOnion: 'Mostra o quadro anterior clarinho por baixo, para desenhar o próximo.', pxQNovo: 'Cria um quadro vazio.', pxQApagar: 'Apaga o quadro atual.',
  pxOpacidade: 'Transparência da camada.', pxCamDup: 'Copia a camada.', pxCamAchatar: 'Junta todas as camadas numa só.', pxCamApagar: 'Apaga a camada.',
  ifEditar: 'Para o jogo e deixa mexer nos elementos da tela: arrastar, mudar tamanho, cor e texto.',
  ifParar: 'Volta a jogar normalmente (as mudanças continuam).', ifSalvar: 'Grava as mudanças da interface no jogo.', ifDescartar: 'Desfaz tudo o que não foi salvo.',
  ifNovoTexto: 'Cria um texto novo na tela.', ifNovoBotao: 'Cria um botão novo na tela.', ifNovoPainel: 'Cria um painel (moldura) novo.', ifNovaImagem: 'Coloca uma imagem do projeto na tela.',
  ifApagarNovo: 'Apaga o elemento que você criou.', ifArvRetrato: 'Árvore dos elementos da tela em pé.', ifArvPaisagem: 'Árvore dos elementos da tela deitada.',
  ifBuscaNo: 'Procura um elemento pelo nome.', ifEndereco: 'Endereço do jogo para carregar.', ifCarregar: 'Carrega o jogo deste endereço.', ifRecarregar: 'Recomeça o jogo.',
  ifTudo: 'Volta a interface inteira ao original do jogo.', ifZoomAjustar: 'Ajusta o zoom para caber.', ifVerAmbas: 'Mostra o celular em pé e deitado.',
  ifVerRetrato: 'Mostra só o celular em pé.', ifVerPaisagem: 'Mostra só o celular deitado.',
  ifDx: 'Move o elemento para os lados (pixels).', ifDy: 'Move o elemento para cima e para baixo (pixels).', ifEsc: 'Aumenta ou diminui o elemento (1 = normal).',
  ifLarg: 'Largura do elemento.', ifAlt: 'Altura do elemento.', ifOculto: 'Esconde o elemento no jogo.',
  ifIconeEsc: 'Escolhe uma imagem para pôr como ícone no botão.', ifIconeLado: 'De que lado do texto fica o ícone.', ifIconeTam: 'Tamanho do ícone.',
  ifSomCliqueEsc: 'Escolhe o som que toca ao clicar.', ifSomPassarEsc: 'Escolhe o som que toca ao passar o mouse.', ifSomOuvir: 'Ouve o som escolhido.', ifSomTirar: 'Tira o som.',
  ifEstilo: 'Estilo salvo para aplicar (a mesma aparência em vários elementos).', ifAnimAbrir: 'Animação quando o elemento aparece.', ifAnimToque: 'Animação quando é tocado.', ifAnimVer: 'Mostra a animação.',
  ifTexto: 'O texto escrito no elemento.', ifFonte: 'Tamanho da letra.', ifFontePadrao: 'Volta o tamanho da letra ao do jogo.', ifFamilia: 'Tipo de letra.',
  ifContornoCor: 'Cor do contorno da letra.', ifSombraCor: 'Cor da sombra da letra.', ifTextoPadrao: 'Volta a escrita ao que era no jogo.',
  ifCor: 'Cor da letra.', ifCorPadrao: 'Volta a cor da letra à do jogo.', ifFundo: 'Cor de fundo.', ifFundoPadrao: 'Volta o fundo ao do jogo.',
  ifTrocarPainel: 'Escolhe outra imagem de moldura para o painel.', ifCorte: 'Espessura das bordas da moldura (9-slice).',
  mpLista: 'Escolha o mapa para editar: a vila e cada campo de batalha.', mpNovo: 'Cria um mapa novo.',
  mpNovaCamadaL: 'Nova camada de ladrilhos.', mpNovaCamadaO: 'Nova camada de objetos.', mpNovoTerreno: 'Novo tipo de terreno.',
  mpFolha: 'Imagem de onde recortar peças.', mpFolhaGrade: 'Tamanho dos pedaços ao recortar.',
  txLer: 'Abre o jogo escondido e lê os textos de todas as telas.', txBusca: 'Procura um texto ou tela.', txSalvar: 'Grava os textos trocados.',
  soBusca: 'Procura um som pelo nome.', soOuvir: 'Toca o som.', soBaixar: 'Baixa o som para o computador.', soArquivo: 'Troca o som por um arquivo do computador.',
  soChave: 'Chave da sua conta do ElevenLabs (para gerar efeitos sonoros).', soDuracao: 'Duração do som gerado, em segundos.', soGerar: 'Gera um efeito sonoro novo a partir da descrição.',
  soSalvarComo: 'Onde salvar o som gerado.', soSalvarGerado: 'Grava o som gerado no projeto.',
  filtroCampos: 'Procura um campo (nome, preço…).', dadosSalvar: 'Grava o arquivo de dados.',
  arBusca: 'Procura um arquivo pelo nome ou pasta.',
};

// Balão de dica: aparece depois de um instante com o mouse parado em cima.
const balao = document.createElement('div');
balao.className = 'balao-dica'; balao.hidden = true; balao.setAttribute('role', 'tooltip');
let alvo = null, timer = 0;
function textoDe(el) {
  if (el.dataset.dica) return el.dataset.dica;
  const t = el.getAttribute('title');
  if (t) { el.dataset.dica = t; el.removeAttribute('title'); return t; } // o balão no lugar do do navegador
  if (el.id && DICAS[el.id]) return (el.dataset.dica = DICAS[el.id]);
  return '';
}
function mostrar(el) {
  const t = textoDe(el); if (!t) return;
  const [cab, ...resto] = t.split('\n');
  const m = cab.match(/^([^:]{2,40}):\s(.+)$/);
  balao.innerHTML = '';
  const b = document.createElement('b'), p = document.createElement('span');
  if (m) { b.textContent = m[1]; p.textContent = m[2]; } else { b.textContent = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40); p.textContent = cab; }
  if (b.textContent && b.textContent !== p.textContent) balao.append(b);
  balao.append(p);
  for (const r of resto) { const d = document.createElement('small'); d.textContent = r; balao.append(d); }
  balao.hidden = false;
  const r = el.getBoundingClientRect(), bw = balao.offsetWidth, bh = balao.offsetHeight;
  let x = Math.min(window.innerWidth - bw - 8, Math.max(8, r.left + r.width / 2 - bw / 2)), y = r.bottom + 8;
  if (y + bh > window.innerHeight - 8) y = r.top - bh - 8;
  balao.style.left = x + 'px'; balao.style.top = Math.max(8, y) + 'px';
}
function esconder() { clearTimeout(timer); balao.hidden = true; alvo = null; }
export function iniciarDicas() {
  document.body.append(balao);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.('[title], [data-dica], button[id], input[id], select[id], label');
    const real = el && el.tagName === 'LABEL' ? (el.querySelector('input,select') || el) : el;
    if (real === alvo) return;
    esconder();
    if (!real || !textoDe(real)) return;
    alvo = real; timer = setTimeout(() => { if (alvo === real && real.isConnected) mostrar(real); }, 450);
  });
  document.addEventListener('pointerdown', esconder, true);
  document.addEventListener('keydown', esconder, true);
  document.addEventListener('scroll', esconder, true);
}
