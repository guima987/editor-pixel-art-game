// Janela para escolher uma imagem (ou um som) do projeto: busca, pastas e miniaturas que carregam quando aparecem.
import { $, escHtml, imagemDoProjeto, miniatura, canvasDe } from './util.js';

let projeto = null, resolver = null, tipo = 'imagem';
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; });
const ehSom = (c) => /\.(mp3|ogg|wav|m4a)$/i.test(c);
const vigia = new IntersectionObserver((itens) => {
  for (const it of itens) {
    if (!it.isIntersecting) continue;
    vigia.unobserve(it.target);
    const c = it.target.dataset.caminho, g = it.target.querySelector('canvas')?.getContext('2d');
    if (g) imagemDoProjeto(projeto, c).then((im) => g.drawImage(miniatura(im, 0, 0, im.width, im.height, 40), 0, 0)).catch(() => {});
  }
});
function montar() {
  const q = $('eiBusca').value.trim().toLowerCase(), box = $('eiLista');
  const lista = projeto.arquivos.map((a) => a.caminho).filter((c) => (tipo === 'som' ? ehSom(c) : /\.png$/i.test(c)) && (!q || c.toLowerCase().includes(q))).slice(0, 300);
  box.innerHTML = lista.length ? '' : '<p class="dica">Nada com esse nome.</p>';
  for (const c of lista) {
    const b = document.createElement('button'); b.className = 'ei-item'; b.dataset.caminho = c; b.title = c;
    if (tipo === 'som') b.innerHTML = `<span class="ic">♪</span><span>${escHtml(c.split('/').pop())}</span><small>${escHtml(c.slice(0, c.lastIndexOf('/')))}</small>`;
    else { const [cv] = canvasDe(40, 40); b.append(cv); const s = document.createElement('span'); s.textContent = c.split('/').pop().replace(/\.png$/i, ''); b.append(s); vigia.observe(b); }
    b.onclick = () => fechar(c);
    if (tipo === 'som') b.oncontextmenu = (e) => { e.preventDefault(); projeto.fonte.ler(c).then((bytes) => { const a = new Audio(URL.createObjectURL(new Blob([bytes]))); a.play().catch(() => {}); }); };
    box.append(b);
  }
}
function fechar(c) { $('modalImagem').hidden = true; const r = resolver; resolver = null; if (r) r(c || null); }
// Devolve o caminho escolhido (ou null). tipo: 'imagem' ou 'som'.
export function escolherArquivo(titulo, t = 'imagem', busca = '') {
  if (!projeto) return Promise.resolve(null);
  tipo = t; $('eiTitulo').textContent = titulo; $('eiBusca').value = busca;
  $('eiDica').textContent = t === 'som' ? 'Clique para escolher; botão direito ouve.' : 'Clique para escolher.';
  $('modalImagem').hidden = false; montar(); $('eiBusca').focus();
  return new Promise((ok) => { resolver = ok; });
}
$('eiBusca').oninput = montar;
$('eiFechar').onclick = () => fechar(null);
