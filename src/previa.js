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
// Botão ☰: oculta/mostra a barra de opções da prévia (fica lembrado).
function barraPrevia(mostrar) {
  el.classList.toggle('sem-barra', !mostrar); $('pvOpcoes').setAttribute('aria-pressed', String(mostrar));
  try { localStorage.setItem('editorpx:previaBarra', mostrar ? '1' : '0'); } catch { /* sem armazenamento */ }
}
$('pvOpcoes').onclick = () => barraPrevia(el.classList.contains('sem-barra'));
try { if (localStorage.getItem('editorpx:previaBarra') === '0') barraPrevia(false); } catch { /* sem armazenamento */ }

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
  $('pvAbaCena').classList.toggle('ativo', m === 'cena'); $('pvAbaJogo').classList.toggle('ativo', m === 'jogo'); $('pvAbaMuro').classList.toggle('ativo', m === 'muro');
  $('pvCena').hidden = m !== 'cena'; $('pvJogo').hidden = m !== 'jogo'; $('pvMuro').hidden = m !== 'muro';
  if (m === 'muro') montarFolhasMuro();
  if (m === 'jogo' && !fr) carregarJogo();
}
$('pvAbaCena').onclick = () => modoAba('cena');
$('pvAbaJogo').onclick = () => modoAba('jogo');
$('pvAbaMuro').onclick = () => modoAba('muro');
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

// ------------------------------------------------------------ muralha: teste de encaixe automático (como a cerca)
// A folha tem 4 × 4 peças (largura/4 × altura/4). Cada ladrilho do canteiro olha os vizinhos (C=1 D=2 B=4 E=8) e
// usa a peça daquela combinação; a peça fica com o pé (as últimas `largura/4` linhas) no ladrilho e sobe por cima
// do ladrilho de trás. Com a folha aberta no editor, cada pixel pintado aparece na hora.
// Duas formas de folha:
//  · modelo padrão (7 ladrilhos de 16 px de largura = 112 px): um DESENHO de exemplo — na coluna 0 um trecho em pé
//    de 5 e uma sozinha; nas colunas 2–6 uma fileira deitada de 5 e um quadrado 5 × 5 com cruz. Cada peça é a coluna
//    de 16 × H que termina no pé do ladrilho do exemplo com aqueles vizinhos (H = 16 × (folga + 1)).
//  · grade antiga 4 × 4 (uma peça por célula).
export function posModeloMuro(h) {
  const r = 2 * h + 1;
  return { 4: [0, h], 5: [0, h + 1], 1: [0, h + 4], 0: [0, 2 * h + 5], 2: [2, h], 10: [3, h], 8: [6, h],
    6: [2, r], 14: [4, r], 12: [6, r], 7: [2, r + 2], 15: [4, r + 2], 13: [6, r + 2], 3: [2, r + 4], 11: [4, r + 4], 9: [6, r + 4] };
}
export function encaixeDe(im) {
  if (!im) return null;
  const lin = im.height / 16;
  if (im.width === 112 && Number.isInteger(lin) && lin >= 8 && !((lin - 6) % 2)) {
    const h = (lin - 6) / 2, H = 16 * (h + 1), P = posModeloMuro(h);
    return { modelo: true, T: 16, H, pe: 16, rect: (m) => [P[m][0] * 16, (P[m][1] + 1) * 16 - H, 16, H], cel: (m) => P[m] };
  }
  if (im.width % 4 || im.height % 4) return null;
  const cw = im.width / 4, ch = im.height / 4;
  return { modelo: false, T: cw, H: ch, pe: cw, cw, ch, rect: (m) => [POS_ENCAIXE[m][0] * cw, POS_ENCAIXE[m][1] * ch, cw, ch], cel: (m) => POS_ENCAIXE[m] };
}
export const POS_ENCAIXE = { 0: [0, 3], 1: [0, 2], 2: [1, 0], 4: [0, 0], 8: [3, 0], 5: [0, 1], 10: [2, 0], 6: [1, 1], 12: [3, 1], 3: [1, 3], 9: [3, 3], 14: [2, 1], 7: [1, 2], 13: [3, 2], 11: [2, 3], 15: [2, 2] };
export const nomeEncaixe = (m) => (['C', 'D', 'B', 'E'].filter((k, i) => m & (1 << i)).join('+') || 'sozinha');
const mcv = $('pvMuroCv'), mg = mcv.getContext('2d');
const ML = 28, MA = 16; // canteiro em ladrilhos
const muro = { grade: new Uint8Array(ML * MA), folha: '', cam: { x: -8, y: -8, z: 3 }, sob: -1 };
let pintaMuro = 0, panMuro = null;
const chaveMuro = () => projeto && `editorpx:muro:${projeto.fonte.nome}`;
function guardarMuro() { try { localStorage.setItem(chaveMuro(), JSON.stringify({ g: [...muro.grade].join(''), folha: muro.folha, cam: muro.cam })); } catch { /* sem armazenamento */ } }
function lerMuro() {
  try { const s = JSON.parse(localStorage.getItem(chaveMuro()) || 'null'); if (s) { muro.grade = Uint8Array.from(String(s.g || '').padEnd(ML * MA, '0').slice(0, ML * MA), (c) => +c); muro.folha = s.folha || ''; muro.cam = s.cam || muro.cam; return true; } } catch { /* começa com o exemplo */ }
  return false;
}
window.addEventListener('projeto-pixel', () => { if (!lerMuro()) exemploMuro('todas'); });
// Folhas que parecem de encaixe (muralha, cerca, encaixe no nome) e a arte aberta.
function montarFolhasMuro() {
  const lista = projeto ? projeto.imagens().filter((a) => /muralh|cerca|encaixe|autotile/i.test(a.caminho)).map((a) => a.caminho) : [];
  $('pvMuroFolha').innerHTML = `<option value="">A arte aberta (ao vivo)</option>${lista.map((c) => `<option value="${escHtml(c)}" ${c === muro.folha ? 'selected' : ''}>${escHtml(c.replace(/^assets\//, ''))}</option>`).join('')}`;
  if (muro.folha && !lista.includes(muro.folha)) muro.folha = '';
}
$('pvMuroFolha').onchange = (e) => { muro.folha = e.target.value; guardarMuro(); };
// A folha em uso: a escolhida (ao vivo se estiver aberta) ou a arte ativa.
function folhaMuro() {
  if (muro.folha) return imagem(muro.folha);
  const d = fonteDocs.ativo(); return d ? d.cv : null;
}
const temMuro = (x, y) => x >= 0 && y >= 0 && x < ML && y < MA && muro.grade[y * ML + x] > 0;
const mascaraMuro = (x, y) => (temMuro(x, y - 1) ? 1 : 0) | (temMuro(x + 1, y) ? 2 : 0) | (temMuro(x, y + 1) ? 4 : 0) | (temMuro(x - 1, y) ? 8 : 0);
function exemploMuro(qual) {
  muro.grade.fill(0);
  const pinta = (x, y) => { if (x >= 0 && y >= 0 && x < ML && y < MA) muro.grade[y * ML + x] = 1; };
  if (qual === 'todas') {
    // o desenho do modelo padrão: trecho em pé de 5, sozinha, fileira de 5 e quadrado 5 × 5 com cruz
    const ox = 2, oy = 1;
    for (let y = 1; y <= 5; y++) pinta(ox, oy + y);
    pinta(ox, oy + 7);
    for (let x = 2; x <= 6; x++) pinta(ox + x, oy + 1);
    for (let y = 3; y <= 7; y++) for (let x = 2; x <= 6; x++) if (y === 3 || y === 5 || y === 7 || x === 2 || x === 4 || x === 6) pinta(ox + x, oy + y);
    // e uma fileira com muralha subindo das pontas
    for (let x = 12; x <= 16; x++) pinta(x, 5); pinta(16, 4); pinta(12, 3); pinta(12, 4);
  } else if (qual === 'patio') {
    for (let x = 3; x <= 22; x++) { pinta(x, 3); pinta(x, 13); }
    for (let y = 3; y <= 13; y++) { pinta(3, y); pinta(22, y); pinta(13, y); }
    for (let x = 13; x <= 22; x++) pinta(x, 8);
  }
  guardarMuro();
}
$('pvMuroTodas').onclick = () => exemploMuro('todas');
$('pvMuroPatio').onclick = () => exemploMuro('patio');
$('pvMuroLimpar').onclick = () => exemploMuro('nada');
// Na arte aberta: contorno das 16 peças, a linha do pé e a peça debaixo do mouse no canteiro (pixel.js desenha).
export function guiaEncaixe(d) {
  if (el.hidden || modo !== 'muro' || !$('pvMuroGuia').checked || !d) return null;
  const f = folhaMuro(); if (f !== d.cv) return null;
  const e = encaixeDe(d.cv); if (!e) return null;
  let destaque = null;
  if (muro.sob >= 0 && muro.grade[muro.sob]) destaque = e.rect(mascaraMuro(muro.sob % ML, Math.floor(muro.sob / ML)));
  // modelo: grade de ladrilhos de 16, sem linha de pé (o pé é o próprio ladrilho); antiga: células cw × ch
  return e.modelo ? { cw: 16, ch: 16, pe: 16, destaque } : { cw: e.cw, ch: e.ch, pe: e.pe, destaque };
}
function quadroMuro() {
  const r = mcv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  if (mcv.width !== Math.round(r.width * dpr) || mcv.height !== Math.round(r.height * dpr)) { mcv.width = Math.round(r.width * dpr); mcv.height = Math.round(r.height * dpr); }
  const { x, y, z } = muro.cam, im = folhaMuro();
  mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#0e0f13'; mg.fillRect(0, 0, mcv.width, mcv.height);
  mg.setTransform(z * dpr, 0, 0, z * dpr, -x * z * dpr, -y * z * dpr); mg.imageSmoothingEnabled = false;
  const e = encaixeDe(im), T = e ? e.T : 16;
  mg.fillStyle = cena.fundo.cor || '#4f8a3b'; mg.fillRect(0, 0, ML * T, MA * T);
  mg.strokeStyle = 'rgba(0,0,0,0.15)'; mg.lineWidth = 1 / z; mg.beginPath();
  for (let i = 0; i <= ML; i++) { mg.moveTo(i * T, 0); mg.lineTo(i * T, MA * T); } for (let j = 0; j <= MA; j++) { mg.moveTo(0, j * T); mg.lineTo(ML * T, j * T); }
  mg.stroke();
  // De trás para a frente: o muro de baixo passa por cima do de trás.
  for (let j = 0; j < MA; j++) for (let i = 0; i < ML; i++) {
    if (!muro.grade[j * ML + i]) continue;
    const [sx, sy, cw, ch] = e ? e.rect(mascaraMuro(i, j)) : [0, 0, T, T];
    if (e) mg.drawImage(im, sx, sy, cw, ch, i * T, j * T + T - ch, cw, ch);
    if (j * ML + i === muro.sob) { mg.strokeStyle = '#ff2bd6'; mg.lineWidth = 1 / z; mg.strokeRect(i * T, j * T + T - ch, cw, ch); }
  }
  if ($('pvMuroPe').checked) { mg.fillStyle = 'rgba(80, 220, 130, 0.35)'; for (let k = 0; k < ML * MA; k++) if (muro.grade[k]) mg.fillRect((k % ML) * T, Math.floor(k / ML) * T, T, T); }
  if ($('pvMuroNomes').checked) {
    mg.setTransform(dpr, 0, 0, dpr, 0, 0); mg.font = '600 10px system-ui, sans-serif'; mg.textAlign = 'center';
    for (let k = 0; k < ML * MA; k++) if (muro.grade[k]) {
      const sx = ((k % ML) * T + T / 2 - x) * z, sy = ((Math.floor(k / ML) + 1) * T - y) * z - 3, t = nomeEncaixe(mascaraMuro(k % ML, Math.floor(k / ML))), w = mg.measureText(t).width + 6;
      mg.fillStyle = 'rgba(0,0,0,0.7)'; mg.fillRect(sx - w / 2, sy - 11, w, 14); mg.fillStyle = '#ffe38a'; mg.fillText(t, sx, sy);
    }
  }
  const a = fonteDocs.ativo();
  let info = `${Math.round(z * 100)}%`;
  if (!im) info += ' · abra a folha da muralha (ou escolha uma acima)';
  else if (!e) info += ` · a folha precisa ser o modelo (112 px de largura) ou dividir em 4 × 4 (esta tem ${im.width} × ${im.height})`;
  else info += ` · ${e.modelo ? 'modelo desenhado' : 'grade 4 × 4'}, muro de ${e.T} × ${e.H}${a && !muro.folha ? ` · ${a.nome}` : ''}`;
  if (e && muro.sob >= 0 && muro.grade[muro.sob]) { const m = mascaraMuro(muro.sob % ML, Math.floor(muro.sob / ML)), [cx, cy] = e.cel(m); info += ` · peça ${nomeEncaixe(m)} (${e.modelo ? 'ladrilho' : 'coluna'} ${cx + 1}, linha ${cy + 1})`; }
  if ($('pvInfo').textContent !== info) { $('pvInfo').textContent = info; $('pvInfo').title = info; }
}
const celulaMuro = (e) => {
  const r = mcv.getBoundingClientRect(), enc = encaixeDe(folhaMuro()), T = enc ? enc.T : 16;
  const wx = muro.cam.x + (e.clientX - r.left) / muro.cam.z, wy = muro.cam.y + (e.clientY - r.top) / muro.cam.z, i = Math.floor(wx / T), j = Math.floor(wy / T);
  return i >= 0 && j >= 0 && i < ML && j < MA ? j * ML + i : -1;
};
mcv.addEventListener('contextmenu', (e) => e.preventDefault());
mcv.addEventListener('pointerdown', (e) => {
  mcv.setPointerCapture(e.pointerId);
  if (e.button === 1) { pan = null; panMuro = { mx: e.clientX, my: e.clientY, x: muro.cam.x, y: muro.cam.y }; e.preventDefault(); return; }
  pintaMuro = e.button === 2 ? 2 : 1; const k = celulaMuro(e); if (k >= 0) muro.grade[k] = pintaMuro === 1 ? 1 : 0;
});
mcv.addEventListener('pointermove', (e) => {
  if (panMuro) { muro.cam.x = panMuro.x - (e.clientX - panMuro.mx) / muro.cam.z; muro.cam.y = panMuro.y - (e.clientY - panMuro.my) / muro.cam.z; return; }
  const k = celulaMuro(e); muro.sob = k;
  if (pintaMuro && k >= 0) muro.grade[k] = pintaMuro === 1 ? 1 : 0;
});
mcv.addEventListener('pointerup', () => { if (pintaMuro || panMuro) guardarMuro(); pintaMuro = 0; panMuro = null; });
mcv.addEventListener('pointerleave', () => { muro.sob = -1; });
mcv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = mcv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, wx = muro.cam.x + mx / muro.cam.z, wy = muro.cam.y + my / muro.cam.z;
  muro.cam.z = clamp(muro.cam.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.5, 16); muro.cam.x = wx - mx / muro.cam.z; muro.cam.y = wy - my / muro.cam.z;
}, { passive: false });
// Abre a prévia direto no teste de muralha (comando e botão da aba Pixel).
export function abrirTesteMuralha() {
  if (!projeto) { toast('Abra um projeto primeiro.'); return; }
  if (el.hidden) { el.hidden = false; if (!el.style.left) aplicarPos({ x: innerWidth - 600, y: 90, w: 540, h: 420 }); montarControles(); }
  modoAba('muro');
}
(function laçoMuro() { requestAnimationFrame(laçoMuro); if (!el.hidden && modo === 'muro') quadroMuro(); })();
