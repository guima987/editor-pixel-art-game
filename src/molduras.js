// Aba Molduras: a moldura de seleção de cada peça do jogo (os cantinhos que aparecem quando o jogador toca numa
// construção, numa pessoa ou num bicho). Para cada peça da biblioteca (editor/biblioteca.json) guarda a caixa
// [esq, cima, dir, baixo] em px, medida a partir do ponto de apoio da peça (o pé dela no chão).
// Arquivo: editor.json → "molduras" (padrão editor/molduras.json): { "molduras": { "castelo_n1": [-30, -60, 30, 0] } }.
// 'pessoa' e 'animal' valem para todos os moradores/soldados e bichos.
import { $, toast, escHtml, imagemDoProjeto, clamp } from './util.js';
import { registrar } from './comandos.js';

let projeto = null, pecas = [], molduras = {}, salvas = {}, arq = '', escolhida = '', zoom = 6, cantos = null;
const ESPECIAIS = [
  { nome: 'pessoa', w: 16, h: 24, ax: 8, ay: 24, especial: 'Todos os moradores e soldados' },
  { nome: 'animal', w: 22, h: 18, ax: 11, ay: 18, especial: 'Todos os bichos' },
];
const PADRAO_ESP = { pessoa: [-7, -21, 7, 1], animal: [-9, -14, 9, 1] };
const cv = $('moCv'), g = cv.getContext('2d');
const imgs = new Map();
const imagem = (c) => { if (!imgs.has(c)) { const p = imagemDoProjeto(projeto, c); imgs.set(c, null); p.then((im) => { imgs.set(c, im); desenhar(); }).catch(() => {}); } return imgs.get(c); };

window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; carregar(); });
async function lerJson(c) { try { return JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c))); } catch { return null; } }
async function carregar() {
  pecas = []; molduras = {}; salvas = {}; escolhida = '';
  if (!projeto) return montarLista();
  arq = projeto.cfg.molduras || 'editor/molduras.json';
  const bib = projeto.cfg.biblioteca ? await lerJson(projeto.cfg.biblioteca) : null;
  pecas = [...ESPECIAIS, ...((bib?.pecas || []).filter((p) => p.w && p.h && p.w <= 400))];
  const m = projeto.arquivos.some((a) => a.caminho === arq) ? await lerJson(arq) : null;
  molduras = { ...(m?.molduras || {}) }; salvas = JSON.parse(JSON.stringify(molduras));
  const c = projeto.cfg.cantosSelecao || 'assets/ui/selecao_cantos_finos.png';
  cantos = projeto.arquivos.some((a) => a.caminho === c) ? null : false;
  if (cantos === null) imagemDoProjeto(projeto, c).then((im) => { cantos = im; desenhar(); }).catch(() => { cantos = false; });
  escolhida = pecas[0]?.nome || '';
  montarLista(); desenhar();
}
const peca = () => pecas.find((p) => p.nome === escolhida);
// Caixa padrão (sem moldura salva): a do jogo para pessoa/animal; para as peças, a largura e a altura da arte em cima do pé.
const padrao = (p) => PADRAO_ESP[p.nome] || [-Math.round(p.w / 2), -p.h, Math.round(p.w / 2), 0]; // a mesma conta do jogo quando não há moldura
const caixa = (p) => molduras[p.nome] || padrao(p);
const mudou = () => JSON.stringify(molduras) !== JSON.stringify(salvas);

function montarLista() {
  const box = $('moLista');
  if (!projeto) { box.innerHTML = '<p class="dica">Abra um projeto.</p>'; return; }
  if (!pecas.length) { box.innerHTML = '<p class="dica">Sem biblioteca de peças (editor.json → "biblioteca").</p>'; return; }
  const q = $('moBusca').value.trim().toLowerCase(), so = $('moSoAjustadas').checked;
  const lista = pecas.filter((p) => (!q || p.nome.includes(q)) && (!so || molduras[p.nome]));
  box.innerHTML = lista.map((p) => `<div class="so-item ${p.nome === escolhida ? 'ativo' : ''}" data-p="${escHtml(p.nome)}"><span>${molduras[p.nome] ? '●' : '○'}</span><span>${escHtml(p.nome)}</span>${p.especial ? `<small>${escHtml(p.especial)}</small>` : ''}</div>`).join('') || '<p class="dica">Nada com esse nome.</p>';
  $('moSalvar').disabled = $('moDesfazerTudo').disabled = !mudou();
  $('moEstado').textContent = mudou() ? 'Há mudanças não salvas.' : '';
}
$('moBusca').oninput = montarLista; $('moSoAjustadas').onchange = montarLista;
$('moLista').onclick = (e) => { const it = e.target.closest('[data-p]'); if (it) { escolhida = it.dataset.p; montarLista(); desenhar(); } };

// ---------- desenho: a peça ampliada, o pé (ponto de apoio), a caixa com alças e os cantinhos do jogo
let orig = [0, 0]; // onde fica o pé da peça na tela
function desenhar() {
  const p = peca(), r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  if (!r.width) return;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
  g.fillStyle = '#4f8a3b'; g.fillRect(0, 0, r.width, r.height);
  $('moInfo').textContent = '';
  if (!p) return;
  const b = caixa(p), z = zoom;
  orig = [Math.round(r.width / 2), Math.round(r.height / 2 + (p.h * z) / 2 - 10)];
  // grade de ladrilhos de 16 px
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
  for (let x = orig[0] % (16 * z); x < r.width; x += 16 * z) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, r.height); g.stroke(); }
  for (let y = orig[1] % (16 * z); y < r.height; y += 16 * z) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(r.width, y + 0.5); g.stroke(); }
  if (p.folha) { const im = imagem(p.folha); if (im) g.drawImage(im, p.x, p.y, p.w, p.h, orig[0] - p.ax * z, orig[1] - p.ay * z, p.w * z, p.h * z); }
  else { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(orig[0] - p.ax * z, orig[1] - p.ay * z, p.w * z, p.h * z); g.fillStyle = '#fff'; g.font = '12px system-ui'; g.fillText(p.especial, orig[0] - p.ax * z, orig[1] - p.ay * z - 6); }
  // caixa
  const [x0, y0, x1, y1] = [orig[0] + b[0] * z, orig[1] + b[1] * z, orig[0] + b[2] * z, orig[1] + b[3] * z];
  g.strokeStyle = '#ff2bd6'; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
  // cantinhos do jogo (8×8, 2 px para fora), como o jogador vê
  if (cantos) for (const [c, x, y] of [[0, b[0] - 2, b[1] - 2], [1, b[2] - 6, b[1] - 2], [2, b[0] - 2, b[3] - 6], [3, b[2] - 6, b[3] - 6]]) g.drawImage(cantos, c * 8, 0, 8, 8, orig[0] + x * z, orig[1] + y * z, 8 * z, 8 * z);
  for (const [hx, hy] of alcas(x0, y0, x1, y1)) { g.fillStyle = '#ff2bd6'; g.fillRect(hx - 5, hy - 5, 10, 10); g.strokeStyle = '#000'; g.strokeRect(hx - 5, hy - 5, 10, 10); }
  // o pé
  g.fillStyle = '#ffe38a'; g.beginPath(); g.arc(orig[0], orig[1], 4, 0, 7); g.fill(); g.strokeStyle = '#000'; g.stroke();
  $('moInfo').textContent = `${p.nome} · ${p.w}×${p.h} px · moldura ${molduras[p.nome] ? 'ajustada' : 'padrão (tamanho da arte)'}: esq ${b[0]}, cima ${b[1]}, dir ${b[2]}, baixo ${b[3]}`;
}
const alcas = (x0, y0, x1, y1) => { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; return [[x0, y0], [mx, y0], [x1, y0], [x1, my], [x1, y1], [mx, y1], [x0, y1], [x0, my]]; };
new ResizeObserver(desenhar).observe(cv);

// ---------- mouse: alças mudam as bordas; dentro move a caixa; roda: zoom
let arr = null;
const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', (e) => {
  const p = peca(); if (!p) return; cv.setPointerCapture(e.pointerId); cv.focus();
  const [mx, my] = pt(e), b = caixa(p), z = zoom, x0 = orig[0] + b[0] * z, y0 = orig[1] + b[1] * z, x1 = orig[0] + b[2] * z, y1 = orig[1] + b[3] * z;
  const k = alcas(x0, y0, x1, y1).findIndex(([hx, hy]) => Math.abs(hx - mx) <= 8 && Math.abs(hy - my) <= 8);
  if (k >= 0) arr = { k, b0: [...b] };
  else if (mx > x0 && mx < x1 && my > y0 && my < y1) arr = { k: -1, b0: [...b], mx, my };
});
cv.addEventListener('pointermove', (e) => {
  if (!arr) return;
  const p = peca(), [mx, my] = pt(e), z = zoom, wx = Math.round((mx - orig[0]) / z), wy = Math.round((my - orig[1]) / z), b = [...arr.b0];
  if (arr.k < 0) { const dx = Math.round((mx - arr.mx) / z), dy = Math.round((my - arr.my) / z); b[0] += dx; b[2] += dx; b[1] += dy; b[3] += dy; }
  else {
    if ([0, 6, 7].includes(arr.k)) b[0] = Math.min(wx, b[2] - 2);
    if ([2, 3, 4].includes(arr.k)) b[2] = Math.max(wx, b[0] + 2);
    if ([0, 1, 2].includes(arr.k)) b[1] = Math.min(wy, b[3] - 2);
    if ([4, 5, 6].includes(arr.k)) b[3] = Math.max(wy, b[1] + 2);
  }
  molduras[p.nome] = b; desenhar(); montarLista();
});
cv.addEventListener('pointerup', () => { arr = null; });
cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom + (e.deltaY < 0 ? 1 : -1), 1, 16); $('moZoom').value = zoom; desenhar(); }, { passive: false });
$('moZoom').oninput = (e) => { zoom = +e.target.value; desenhar(); };
// Setas: movem a caixa 1 px (Shift: só a borda de baixo/direita, para mudar o tamanho).
cv.addEventListener('keydown', (e) => {
  const p = peca(), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!p || !d) return;
  e.preventDefault(); const b = [...caixa(p)];
  if (e.shiftKey) { b[2] = Math.max(b[0] + 2, b[2] + d[0]); b[3] = Math.max(b[1] + 2, b[3] + d[1]); } else { b[0] += d[0]; b[2] += d[0]; b[1] += d[1]; b[3] += d[1]; }
  molduras[p.nome] = b; desenhar(); montarLista();
});

// ---------- botões
// Ajustar ao desenho: a caixa colada no contorno dos pixels da arte (sem a margem transparente).
$('moAjustar').onclick = () => {
  const p = peca(); if (!p?.folha) { toast('Pessoa e animal não têm uma arte só: ajuste à mão.'); return; }
  const im = imagem(p.folha); if (!im) return;
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; const cg = c.getContext('2d'); cg.drawImage(im, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
  const d = cg.getImageData(0, 0, p.w, p.h).data; let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (d[(y * p.w + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return;
  molduras[p.nome] = [x0 - p.ax, y0 - p.ay, x1 + 1 - p.ax, y1 + 1 - p.ay]; desenhar(); montarLista();
};
$('moPadrao').onclick = () => { const p = peca(); if (p) { delete molduras[p.nome]; desenhar(); montarLista(); } };
$('moDesfazerTudo').onclick = () => { molduras = JSON.parse(JSON.stringify(salvas)); desenhar(); montarLista(); };
$('moSalvar').onclick = async () => {
  try {
    $('moSalvar').disabled = true; $('moEstado').textContent = 'Salvando…';
    const ord = Object.fromEntries(Object.entries(molduras).sort(([a], [b]) => a.localeCompare(b)));
    await projeto.fonte.gravar(arq, JSON.stringify({ sobre: 'Moldura de seleção de cada peça: [esq, cima, dir, baixo] em px a partir do pé da peça. A aba Molduras do editor de pixel art muda.', molduras: ord }, null, 1) + '\n', 'Editor: molduras de seleção');
    if (!projeto.arquivos.some((a) => a.caminho === arq)) projeto.arquivos.push({ caminho: arq, tamanho: 0 });
    salvas = JSON.parse(JSON.stringify(molduras)); montarLista(); toast('Molduras salvas. O jogo usa na próxima montagem.');
  } catch (e) { toast('Não deu para salvar: ' + e.message); montarLista(); }
};
window.addEventListener('beforeunload', (e) => { if (projeto && mudou()) { e.preventDefault(); e.returnValue = ''; } });
registrar([{ id: 'mo.aba', grupo: 'Molduras', nome: 'Molduras de seleção das peças do jogo', fazer: () => $('abaMolduras').click() }]);
