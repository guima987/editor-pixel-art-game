// Guia “Como usar”: um passo a passo de cada aba. Abre no botão ❓ do topo (ou F1), já na aba em que você está.
import { $, escHtml } from './util.js';

const PARTES = [
  ['Começo', `
    <p>O editor mexe no jogo que está no GitHub. Tudo o que você salva vira uma gravação (um “commit”) no repositório,
    e o GitHub monta o jogo de novo sozinho em 1 ou 2 minutos. No topo aparece <b>“No jogo ✓”</b> quando ficou pronto.</p>
    <ol>
      <li>Na aba <b>Projeto</b>, preencha <b>Dono</b> (<code>guima987</code>), <b>Repositório</b> (<code>incremental-medieval-simples</code>) e o <b>Token</b>.</li>
      <li>Deixe marcado <b>“Lembrar e abrir sozinho”</b>: da próxima vez o editor já abre o jogo e volta para a aba em que você estava.</li>
      <li>Escolha uma aba lá em cima e comece. Pare o mouse em cima de qualquer botão para ver o que ele faz.</li>
    </ol>
    <p><b>Salvar tudo</b> (no topo, ou Ctrl+Alt+S) grava tudo o que mudou de uma vez. Se fechar a página sem salvar, o editor guarda um rascunho e oferece recuperar.</p>`],
  ['Pixel art', `
    <ol>
      <li>Clique em <b>🖼 Escolher arte</b> (Ctrl+O). Abre a galeria com o desenho de cada arte.</li>
      <li>No alto da galeria: <b>Do jogo</b> (as que o jogo usa), <b>Pacote inteiro</b> (todas as do pacote, mesmo as não usadas) ou <b>Todas</b>.
        Embaixo, as categorias: <b>Inimigos</b>, <b>Personagens</b>, <b>Construções</b>… ou <b>Pastas</b> para navegar.</li>
      <li>Clique numa arte para abrir. Escolha uma ferramenta à esquerda (P lápis, E borracha, G balde, I conta-gotas…) e pinte.
        Botão esquerdo pinta com a cor 1, o direito com a cor 2.</li>
      <li>Roda do mouse dá zoom; Espaço (ou H) e arrastar move a tela. Ctrl+Z desfaz.</li>
      <li><b>Salvar</b> grava a arte no jogo. <b>Versões…</b> mostra as gravações antigas e volta para uma delas.</li>
    </ol>
    <p><b>➕ Usar no jogo</b> (no canto de cada arte da galeria, ou no painel da direita): põe a arte no jogo como
    <b>inimigo novo</b> (escolha com qual inimigo ele luta igual, ajuste vida, força e ouro, e diga as linhas das animações)
    ou como <b>decoração</b> à venda na loja da vila. Depois de salvar, ponha o inimigo nos mapas com a ferramenta Marcador.</p>
    <p>Folha de sprites (vários quadros): marque “Esta arte é uma folha de sprites”, diga o tamanho do quadro e aperte ▶ Tocar para ver a animação.</p>`],
  ['Mapas', `
    <ol>
      <li>Escolha o mapa na lista do alto: a <b>Vila</b> e cada campo de batalha, agrupados por região (Campos do Portão 1, 2…).</li>
      <li>À direita, em <b>Peças do jogo</b>, clique numa peça (árvore, pedra, casa). Ela vira o “pincel”.</li>
      <li>Use <b>Objeto</b> (O) para colocar a peça, <b>Terreno</b> (G) para pintar terra, água ou pedra, <b>Borracha</b> (E) para tirar.</li>
      <li><b>Selecionar</b> (V): clique para escolher e arraste para mover. Delete apaga, Ctrl+D duplica, X/Y espelham, Z gira.</li>
      <li><b>Marcador</b> (M) coloca inimigos: onde você puser, eles aparecem na batalha.</li>
      <li><b>▶ Testar no jogo</b> abre a batalha deste mapa sem salvar. <b>Salvar mapa</b> grava.</li>
    </ol>
    <p>O mapa da vila vale para jogos novos (quem já tem um jogo salvo continua com a vila que construiu).</p>`],
  ['Interface', `
    <ol>
      <li>O jogo aparece em dois celulares: em pé e deitado. Jogue normalmente até a tela que quer mudar, ou escolha a tela na lista <b>Telas do jogo</b>.</li>
      <li>Aperte <b>Editar interface</b>: o jogo para e dá para clicar em qualquer botão, texto ou janela.</li>
      <li>Arraste para mover, puxe os cantos para mudar o tamanho. À direita: texto, cor, letra, ícone, som e animação.</li>
      <li>A árvore à esquerda mostra todos os elementos da tela (até os escondidos, com ◌).</li>
      <li><b>Salvar no projeto</b> grava. Em pé e deitado são separados.</li>
    </ol>`],
  ['Textos', `<p>Ao abrir a aba, o editor passa sozinho por todas as telas e lista os textos. Troque na coluna <b>Novo texto</b> e aperte <b>Salvar textos</b>.
    Use a busca para achar uma palavra.</p>`],
  ['Sons', `<p>Ouça cada som, troque por um arquivo seu (<b>Trocar</b>) ou gere um efeito novo descrevendo em inglês (precisa da chave do ElevenLabs).</p>`],
  ['Dados', `<p>Os números e nomes do jogo (preços, vida, força…) em formulário. Escolha o arquivo à esquerda, mude e aperte <b>Salvar</b>.</p>`],
  ['Arquivos', `
    <p><b>🕘 Últimos salvos</b>: as gravações do jogo, da mais nova para a mais velha, com dia e hora. Clique num arquivo:
    ele abre na aba certa e mostra o que mudou (no mapa, o que entrou pisca em amarelo e o que saiu em vermelho; na pixel art, os pixels mudados ficam em rosa).</p>
    <p><b>Todos os arquivos</b>: renomear, mover, duplicar e apagar, vendo antes onde cada arquivo é usado.</p>`],
  ['Atalhos', `
    <table class="tabela-dif"><tr><td>Ctrl+K</td><td>Procurar e rodar qualquer comando</td></tr><tr><td>Alt+1…8</td><td>Trocar de aba</td></tr>
    <tr><td>Ctrl+Z / Ctrl+Y</td><td>Desfazer / refazer</td></tr><tr><td>Ctrl+S</td><td>Salvar o que está aberto</td></tr><tr><td>Ctrl+Alt+S</td><td>Salvar tudo</td></tr>
    <tr><td>Ctrl+O</td><td>Galeria de artes</td></tr><tr><td>F1</td><td>Este guia</td></tr></table>
    <p>Todos os atalhos podem ser trocados no botão ⌨ do topo.</p>`],
];
const PARA_ABA = { Projeto: 'Começo', Pixel: 'Pixel art', Interface: 'Interface', Mapas: 'Mapas', Textos: 'Textos', Sons: 'Sons', Dados: 'Dados', Arquivos: 'Arquivos' };

export function abrirAjuda(aba) {
  const fundo = document.createElement('div'); fundo.className = 'modal'; fundo.style.zIndex = 50;
  fundo.innerHTML = `<div class="caixa ajuda" style="width:min(860px,100%);height:min(640px,92vh)" role="dialog" aria-label="Como usar">
    <div class="cab"><b>❓ Como usar o editor</b><span style="flex:1"></span><button data-f title="Fechar (Esc)">✕ Fechar</button></div>
    <div class="ajuda-corpo"><nav>${PARTES.map(([t], i) => `<button data-i="${i}">${escHtml(t)}</button>`).join('')}</nav><article></article></div></div>`;
  const art = fundo.querySelector('article');
  const ir = (i) => { art.innerHTML = `<h2>${escHtml(PARTES[i][0])}</h2>${PARTES[i][1]}`; fundo.querySelectorAll('nav button').forEach((b) => b.classList.toggle('ativo', +b.dataset.i === i)); };
  fundo.querySelectorAll('nav button').forEach((b) => b.onclick = () => ir(+b.dataset.i));
  const fim = () => { fundo.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(); } };
  fundo.querySelector('[data-f]').onclick = fim;
  fundo.onpointerdown = (e) => { if (e.target === fundo) fim(); };
  document.addEventListener('keydown', tecla, true);
  document.body.append(fundo);
  ir(Math.max(0, PARTES.findIndex(([t]) => t === PARA_ABA[aba])));
}
