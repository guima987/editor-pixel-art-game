// Prévia ao vivo do pixel art: uma janelinha que se arrasta pela tela e muda de tamanho.
//  - Cena: um fundo (cor ou um mapa do projeto) com a arte que está sendo editada e outras artes do jogo, para
//    ver como ela fica ao lado das outras (ex.: a parede horizontal encostada na vertical). Tudo ao vivo: cada
//    pixel pintado aparece na hora. Roda: zoom; roda apertada (ou direito): arrastar a vista; esquerdo: mover peças.
//  - No jogo: o jogo de verdade numa moldura, na tela escolhida, com a arte ao vivo no lugar da original.
import { $, clamp, toast, escHtml, imagemDoProjeto, confirmar } from './util.js';
import { jogoParaMoldura, dadosInterface, SANDBOX_JOGO } from './interface.js';

let projeto = null, fonteDocs = { docs: () => [], ativo: () => null };
const el = $('previa'), cv = $('pvCv'), g = cv.getContext('2d');
const cena = { fundo: { tipo: 'cor', cor: '#4f8a3b' }, itens: [], cam: { x: -40, y: -40, z: 3 }, encaixe: 1 };
let sel = -1, arr = null, pan = null, modo = 'cena';
const imgs = new Map(), prontas = new Map();
let mapaFundo = null; // { caminho, m }

export function ligarPrevia(f) { fonteDocs = f; }
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; imgs.clear(); prontas.clear(); mapaFundo = null; carregarCena(); });
window.addEventListener('arte-salva', (e) => { imgs.delete(e.detail.caminho); prontas.delete(e.detail.caminho); });

// ------------------------------------------------------------ imagens: a aba aberta (ao vivo) ou o arquivo
function imagem(c) {
  if (!c) return null;
  const aberto = fonteDocs.docs().find((d) => d.origem === c);
  if (aberto) return aberto.cv; // ao vivo
  if (!imgs.has(c) && projeto) { const p = imagemDoProjeto(projeto, c); imgs.set(c, p); p.then((im) => prontas.set(c, im)).catch(() => {}); }
  return prontas.get(c) || null;
}
function imagemDoItem(it) {
  if (it.doc) { const d = fonteDocs.docs().find((x) => x.id === it.doc); if (d) return d.cv; }
  return imagem(it.caminho);
}

// ------------------------------------------------------------ guardar a cena (por projeto, neste navegador)
const chave = () => projeto && `editorpx:previa:${projeto.fonte.nome}`;
function guardarCena() {
  try { localStorage.setItem(chave(), JSON.stringify({ fundo: cena.fundo, itens: cena.itens.map(({ doc, ...r }) => r), cam: cena.cam, encaixe: cena.encaixe, pos: posJanela() })); } catch { /* sem armazenamento */ }
}
function carregarCena() {
  try {
    const s = JSON.parse(localStorage.getItem(chave()) || 'null');
    if (s) { Object.assign(cena, { fundo: s.fundo || cena.fundo, itens: s.itens || [], cam: s.cam || cena.cam, encaixe: s.encaixe || 1 }); if (s.pos) aplicarPos(s.pos); }
  } catch { /* começa vazia */ }
  if (cena.fundo.tipo === 'mapa') carregarMapa(cena.fundo.caminho);
}

// ------------------------------------------------------------ janela: arrastar pelo título, redimensionar no canto
const posJanela = () => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
function aplicarPos(p) {
  const W = innerWidth, H = innerHeight;
  el.style.width = `${clamp(p.w, 260, W)}px`; el.style.height = `${clamp(p.h, 200, H)}px`;
  el.style.left = `${clamp(p.x, 0, W - 120)}px`; el.style.top = `${clamp(p.y, 0, H - 60)}px`;
}
$('pvCab').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, select, input')) return;
  const ini = { mx: e.clientX, my: e.clientY, x: el.offsetLeft, y: el.offsetTop };
  $('pvCab').setPointerCapture(e.pointerId);
  const mover = (ev) => { el.style.left = `${clamp(ini.x + ev.clientX - ini.mx, 0, innerWidth - 120)}px`; el.style.top = `${clamp(ini.y + ev.clientY - ini.my, 0, innerHeight - 40)}px`; };
  const soltar = () => { $('pvCab').removeEventListener('pointermove', mover); $('pvCab').removeEventListener('pointerup', soltar); guardarCena(); };
  $('pvCab').addEventListener('pointermove', mover); $('pvCab').addEventListener('pointerup', soltar);
});
new ResizeObserver(() => { if (!el.hidden) guardarCena(); }).observe(el);
export function abrirPrevia() {
  if (!projeto) { toast('Abra um projeto primeiro.'); return; }
  el.hidden = !el.hidden;
  if (!el.hidden) {
    if (!el.style.left) aplicarPos({ x: innerWidth - 560, y: 90, w: 480, h: 380 });
    montarControles();
    if (!cena.itens.length) adicionarAtiva();
  }
}
$('pvFechar').onclick = () => { el.hidden = true; };

// ------------------------------------------------------------ controles
function montarControles() {
  const mapas = projeto.arquivos.filter((a) => /\.json$/i.test(a.caminho) && projeto.mapas.some((p) => a.caminho.startsWith(p))).map((a) => a.caminho);
  const f = cena.fundo;
  $('pvFundo').innerHTML = `<option value="cor">Fundo: cor</option>${mapas.map((c) => `<option value="mapa:${escHtml(c)}" ${f.tipo === 'mapa' && f.caminho === c ? 'selected' : ''}>Mapa: ${escHtml(c.split('/').pop().replace(/\.json$/i, ''))}</option>`).join('')}`;
  $('pvCor').value = f.cor || '#4f8a3b'; $('pvCor').hidden = f.tipo !== 'cor';
  $('pvArtes').innerHTML = projeto.imagens().slice(0, 1500).map((a) => `<option value="${escHtml(a.caminho)}">`).join('');
  $('pvEncaixe').value = String(cena.encaixe);
  modoAba(modo);
}
$('pvFundo').onchange = (e) => {
  const v = e.target.value;
  if (v === 'cor') { cena.fundo = { tipo: 'cor', cor: $('pvCor').value }; mapaFundo = null; }
  else { cena.fundo = { tipo: 'mapa', caminho: v.slice(5) }; carregarMapa(cena.fundo.caminho); }
  $('pvCor').hidden = cena.fundo.tipo !== 'cor'; guardarCena();
};
$('pvCor').oninput = (e) => { cena.fundo.cor = e.target.value; guardarCena(); };
$('pvEncaixe').onchange = (e) => { cena.encaixe = +e.target.value || 1; guardarCena(); };
function centroVista() { const r = cv.getBoundingClientRect(); return [cena.cam.x + r.width / 2 / cena.cam.z, cena.cam.y + r.height / 2 / cena.cam.z]; }
function adicionarAtiva() {
  const d = fonteDocs.ativo(); if (!d) { toast('Abra uma arte para pôr na prévia.'); return; }
  const [x, y] = centroVista();
  cena.itens.push({ doc: d.id, caminho: d.origem || '', x: Math.round(x - d.w / 2), y: Math.round(y - d.h / 2) });
  sel = cena.itens.length - 1; guardarCena();
}
$('pvPorEsta').onclick = adicionarAtiva;
$('pvPorOutra').onclick = () => {
  const c = $('pvOutra').value.trim(); if (!c) { $('pvOutra').focus(); return; }
  if (!projeto.arquivos.some((a) => a.caminho === c)) { toast('Não achei essa arte no projeto.'); return; }
  const im = imagem(c), [x, y] = centroVista();
  const por = (w, h) => { cena.itens.push({ caminho: c, x: Math.round(x - w / 2), y: Math.round(y - h / 2) }); sel = cena.itens.length - 1; guardarCena(); };
  if (im) por(im.width, im.height); else imgs.get(c)?.then((i) => por(i.width, i.height)).catch(() => toast('Não deu para abrir essa arte.'));
  $('pvOutra').value = '';
};
$('pvTirar').onclick = () => { if (sel >= 0) { cena.itens.splice(sel, 1); sel = -1; guardarCena(); } };
$('pvLimpar').onclick = async () => { if (await confirmar('Tirar todas as artes da cena?')) { cena.itens = []; sel = -1; guardarCena(); } };
$('pvVer').onclick = () => verTudo();
function verTudo() {
  const r = cv.getBoundingClientRect();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of cena.itens) { const im = imagemDoItem(it); if (!im) continue; x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x + im.width); y1 = Math.max(y1, it.y + im.height); }
  if (!isFinite(x0)) { x0 = 0; y0 = 0; x1 = 64; y1 = 64; }
  const z = clamp(Math.min((r.width - 20) / (x1 - x0), (r.height - 20) / (y1 - y0)), 0.25, 16);
  cena.cam = { z, x: (x0 + x1) / 2 - r.width / 2 / z, y: (y0 + y1) / 2 - r.height / 2 / z };
}

// ------------------------------------------------------------ fundo de mapa (o mesmo formato da aba Mapas)
function unrle(s, n) { const v = new Uint8Array(n), p = String(s || '').split(',').map(Number); let i = 0; for (let k = 0; k + 1 < p.length; k += 2) { v.fill(p[k], i, Math.min(n, i + p[k + 1])); i += p[k + 1]; } return v; }
async function carregarMapa(c) {
  try {
    const m = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c)));
    m.grades = (m.grades || []).map((gr) => ({ ...gr, v: unrle(gr.dados, m.largura * m.altura) }));
    mapaFundo = { caminho: c, m };
  } catch (e) { toast('Não deu para abrir o mapa: ' + e.message); }
}
function desenharMapa() {
  const m = mapaFundo.m, T = m.ladrilho || 16;
  g.fillStyle = m.fundo || '#2b3040'; g.fillRect(0, 0, m.largura * T, m.altura * T);
  for (const gr of m.grades) { g.fillStyle = gr.cor; g.globalAlpha = 0.85; for (let i = 0; i < gr.v.length; i++) if (gr.v[i]) g.fillRect((i % m.largura) * T, Math.floor(i / m.largura) * T, T, T); g.globalAlpha = 1; }
  for (const k of m.camadas || []) {
    if (k.tipo === 'ladrilhos') for (const [x, y, f, sx, sy] of k.itens) { const im = imagem(m.folhas[f]); if (im) g.drawImage(im, sx, sy, T, T, x * T, y * T, T, T); }
    else for (const o of [...k.itens].sort((a, b) => (b.chao ? 1 : 0) - (a.chao ? 1 : 0) || a.y - b.y)) { const im = imagem(m.folhas[o.f]); if (im) g.drawImage(im, o.sx, o.sy, o.w, o.h, Math.round(o.x - o.ax), Math.round(o.y - o.ay), o.w, o.h); }
  }
}

// ------------------------------------------------------------ desenho e mouse da cena
function quadro() {
  requestAnimationFrame(quadro);
  if (el.hidden || modo !== 'cena') return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const { x, y, z } = cena.cam;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = cena.fundo.tipo === 'cor' ? cena.fundo.cor : '#0e0f13'; g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(z * dpr, 0, 0, z * dpr, -x * z * dpr, -y * z * dpr); g.imageSmoothingEnabled = false;
  if (cena.fundo.tipo === 'mapa' && mapaFundo) desenharMapa();
  cena.itens.forEach((it, i) => {
    const im = imagemDoItem(it); if (!im) return;
    g.drawImage(im, it.x, it.y);
    if (i === sel) { g.strokeStyle = '#4aa3ff'; g.lineWidth = 1 / z; g.setLineDash([3 / z, 2 / z]); g.strokeRect(it.x, it.y, im.width, im.height); g.setLineDash([]); }
  });
  const a = fonteDocs.ativo();
  $('pvInfo').textContent = `${Math.round(z * 100)}%${a ? ` · editando ${a.nome}` : ''}`;
}
const noMundo = (e) => { const r = cv.getBoundingClientRect(); return [cena.cam.x + (e.clientX - r.left) / cena.cam.z, cena.cam.y + (e.clientY - r.top) / cena.cam.z]; };
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId); cv.focus();
  if (e.button !== 0) { pan = { mx: e.clientX, my: e.clientY, x: cena.cam.x, y: cena.cam.y }; e.preventDefault(); return; }
  const [wx, wy] = noMundo(e);
  sel = -1;
  for (let i = cena.itens.length - 1; i >= 0; i--) {
    const it = cena.itens[i], im = imagemDoItem(it); if (!im) continue;
    if (wx >= it.x && wy >= it.y && wx < it.x + im.width && wy < it.y + im.height) { sel = i; break; }
  }
  if (sel >= 0) { const it = cena.itens[sel]; arr = { wx, wy, x: it.x, y: it.y }; }
});
cv.addEventListener('pointermove', (e) => {
  if (pan) { cena.cam.x = pan.x - (e.clientX - pan.mx) / cena.cam.z; cena.cam.y = pan.y - (e.clientY - pan.my) / cena.cam.z; return; }
  if (!arr || sel < 0) return;
  const [wx, wy] = noMundo(e), s = e.altKey ? 1 : cena.encaixe, it = cena.itens[sel];
  it.x = Math.round((arr.x + wx - arr.wx) / s) * s; it.y = Math.round((arr.y + wy - arr.wy) / s) * s;
});
cv.addEventListener('pointerup', () => { if (arr || pan) guardarCena(); arr = null; pan = null; });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, [wx, wy] = noMundo(e);
  cena.cam.z = clamp(cena.cam.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.25, 24); cena.cam.x = wx - mx / cena.cam.z; cena.cam.y = wy - my / cena.cam.z;
}, { passive: false });
cv.addEventListener('keydown', (e) => {
  const it = cena.itens[sel];
  if ((e.key === 'Delete' || e.key === 'Backspace') && it) { e.preventDefault(); e.stopPropagation(); $('pvTirar').click(); return; }
  const mov = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mov && it) { e.preventDefault(); e.stopPropagation(); const p = e.shiftKey ? 16 : 1; it.x += mov[0] * p; it.y += mov[1] * p; guardarCena(); }
});

// ------------------------------------------------------------ no jogo
let fr = null, enviados = new Map(), telas = [];
function modoAba(m) {
  modo = m;
  $('pvAbaCena').classList.toggle('ativo', m === 'cena'); $('pvAbaJogo').classList.toggle('ativo', m === 'jogo');
  $('pvCena').hidden = m !== 'cena'; $('pvJogo').hidden = m !== 'jogo';
  if (m === 'jogo' && !fr) carregarJogo();
}
$('pvAbaCena').onclick = () => modoAba('cena');
$('pvAbaJogo').onclick = () => modoAba('jogo');
async function carregarJogo() {
  const box = $('pvMoldura');
  box.innerHTML = '<p class="vazio">Carregando o jogo…</p>';
  const j = await jogoParaMoldura();
  if (j.erro) { box.innerHTML = `<p class="vazio">${escHtml(j.erro)}</p>`; return; }
  box.innerHTML = '';
  fr = document.createElement('iframe'); fr.title = 'Jogo (prévia)'; fr.setAttribute('sandbox', SANDBOX_JOGO);
  enviados = new Map(); telas = []; montarTelas();
  if (j.src) fr.src = j.src; else fr.srcdoc = j.srcdoc;
  box.append(fr);
}
$('pvRecarregar').onclick = () => { fr = null; carregarJogo(); };
function montarTelas() {
  $('pvTela').innerHTML = `<option value="">${telas.length ? 'Abrir tela do jogo…' : '(o jogo não registrou telas)'}</option>` + telas.map((t) => `<option>${escHtml(t)}</option>`).join('');
}
$('pvTela').onchange = (e) => { if (e.target.value && fr) fr.contentWindow.postMessage({ ponte: 'editor', tipo: 'abrirTela', nome: e.target.value }, '*'); };
const enviarJogo = (m) => { if (fr && fr.contentWindow) fr.contentWindow.postMessage(Object.assign({ ponte: 'editor' }, m), '*'); };
window.addEventListener('message', (e) => {
  const m = e.data;
  if (!fr || e.source !== fr.contentWindow || !m || m.ponte !== 'jogo') return;
  if (m.tipo === 'ola') { const r = fr.getBoundingClientRect(); enviarJogo({ tipo: 'config', tela: r.height >= r.width ? 'retrato' : 'paisagem', dados: dadosInterface() }); enviados = new Map(); }
  else if (m.tipo === 'telas') { telas = m.nomes || []; montarTelas(); }
});
// A cada pouco, as artes abertas que mudaram vão para o jogo (a ponte troca a imagem na hora).
setInterval(() => {
  if (el.hidden || modo !== 'jogo' || !fr) return;
  for (const d of fonteDocs.docs()) {
    if (!d.origem || enviados.get(d.id) === d.mudou || (!d.mudou && !d.sujo)) continue;
    enviados.set(d.id, d.mudou);
    enviarJogo({ tipo: 'arquivo', caminho: d.origem, url: d.cv.toDataURL('image/png') });
  }
}, 350);

requestAnimationFrame(quadro);
