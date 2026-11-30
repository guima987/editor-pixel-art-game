// Editor de pixel art: abas com várias artes, lápis, pincel, borracha, linhas e formas, balde, trocar cor,
// conta-gotas, seleções, mover, distorcer, espelhar, girar, mudar tela e redimensionar, copiar e colar entre
// abas, desfazer. As artes vêm do projeto aberto (GitHub ou pasta do computador) e voltam para ele ao salvar.
import { $, clamp, temCtrl, canvasDe, miniatura, toast, imagemDeBytes, alterados, escHtml, imagemDoProjeto, perguntar, confirmar, janelaInfo } from './util.js';
import { ligarPrevia, abrirPrevia, guiaEncaixe, abrirTesteMuralha } from './previa.js';
import { DICAS_PIXEL } from './dicas.js';
import { abrirUsarNoJogo } from './usarNoJogo.js';
import { registrar } from './comandos.js';
import { abrirVersoes } from './versoes.js';
import { icone } from './icones.js';

let projeto = null;
const px = {
  docs: [], ativo: null, esq: 'lapis', dir: 'borracha', cor: [[63, 40, 50, 255], [255, 255, 255, 0]], corEditada: 0,
  tamanho: 1, preenchido: false, selModo: 1, fundo: '#cfcfcf', fundo2: '#a6a6a6', gradeCor: '#000000', grade: 0.5, clip: null, arr: null, pan: null, mouse: { x: -1, y: -1 },
  perfeito: true, sim: { h: false, v: false }, ladrilho: false, gradeTam: 16, ultimo: null, padrao: 'xadrez',
};
const cvX = $('cvPixel'), ctxX = cvX.getContext('2d');
const FERR_PIXEL = [
  ['lapis', 'Lápis', 'P'], ['pincel', 'Pincel', 'B'], ['borracha', 'Borracha', 'E'], ['linha', 'Linha', 'L'],
  ['retangulo', 'Retângulo', 'R'], ['elipse', 'Círculo', 'O'], ['triangulo', 'Triângulo', 'Y'], ['balde', 'Balde', 'G'],
  ['trocar', 'Trocar cor', 'K'], ['conta', 'Conta-gotas', 'I'], ['selRet', 'Seleção ▭', 'M'], ['selCirc', 'Seleção ◯', 'J'], ['selPixel', 'Seleção pixel', 'U'],
  ['mover', 'Mover', 'V'], ['distorcer', 'Distorcer', 'D'], ['sombreado', 'Sombrear', 'S'], ['carimbo', 'Pincel da seleção', 'T'], ['varinha', 'Varinha', 'W'], ['laco', 'Laço', 'Q'], ['pontilhado', 'Pontilhado', 'N'], ['degrade', 'Degradê', 'F'], ['mao', 'Mover tela', 'H'],
];
// Fundo xadrez atrás da arte (duas cores) e grade (cor e opacidade). Padrão de fábrica e o padrão de quem usa.
const VIS_FABRICA = { fundo: '#cfcfcf', fundo2: '#a6a6a6', gradeCor: '#000000', grade: 0.5, gradeEsp: 1, gradeTam: 16, gradeGCor: '#f2b33d', gradeG: 0.6, gradeGEsp: 2, alcaCor: '#ff2bd6' };
const CHAVES_VIS = Object.keys(VIS_FABRICA);
const visAtual = () => Object.fromEntries(CHAVES_VIS.map((k) => [k, px[k]]));
const lerVis = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
Object.assign(px, VIS_FABRICA, lerVis('editorpx:visPadrao') || {}, lerVis('editorpx:vis') || {});
let padraoFundo = null, chaveFundo = '';
// Pinta o xadrez no retângulo (coordenadas da arte). Cada casa tem 1 pixel da arte; com pouco zoom, casas maiores.
function pintarFundo(g, x, y, w, h, zoom = 8) {
  const casa = Math.max(1, Math.ceil(6 / Math.max(zoom, 0.01))), chave = `${px.fundo}|${px.fundo2}|${casa}`;
  if (chave !== chaveFundo) {
    const [c, cg] = canvasDe(casa * 2, casa * 2);
    cg.fillStyle = px.fundo; cg.fillRect(0, 0, casa * 2, casa * 2);
    cg.fillStyle = px.fundo2; cg.fillRect(casa, 0, casa, casa); cg.fillRect(0, casa, casa, casa);
    padraoFundo = g.createPattern(c, 'repeat'); chaveFundo = chave;
  }
  g.save(); g.translate(x, y); g.fillStyle = padraoFundo; g.fillRect(0, 0, w, h); g.restore();
}
// Guarda sem reescrever o campo que está sendo digitado.
function mostrarVisSemCampo() { try { localStorage.setItem('editorpx:vis', JSON.stringify(visAtual())); } catch { /* sem armazenamento */ } }
function mostrarVis() {
  $('pxFundo').value = px.fundo; $('pxFundo2').value = px.fundo2; $('pxGradeCor').value = px.gradeCor;
  $('pxGrade').value = Math.round(px.grade * 100); $('pxGradeTxt').textContent = Math.round(px.grade * 100) + '%';
  $('pxGradeEsp').value = px.gradeEsp; $('pxGradeTam').value = px.gradeTam; $('pxGradeGCor').value = px.gradeGCor;
  $('pxGradeG').value = Math.round(px.gradeG * 100); $('pxGradeGTxt').textContent = Math.round(px.gradeG * 100) + '%'; $('pxGradeGEsp').value = px.gradeGEsp;
  $('pxAlcaCor').value = px.alcaCor;
  try { localStorage.setItem('editorpx:vis', JSON.stringify(visAtual())); } catch { /* sem armazenamento */ }
}
const rgbaDe = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const docAtivo = () => px.docs.find((d) => d.id === px.ativo) || null;

// --- documento: pixels RGBA num Uint8ClampedArray
function novoDoc(origem, nome, im, reg) {
  const w = reg ? reg.w : im.width, h = reg ? reg.h : im.height, [c, g] = canvasDe(w, h);
  g.drawImage(im, reg ? reg.x : 0, reg ? reg.y : 0, w, h, 0, 0, w, h);
  const d = { id: 'd' + Math.random().toString(36).slice(2, 8), nome, origem, w, h, dados: g.getImageData(0, 0, w, h).data, desfazer: [], refazer: [], sujo: false, cam: null, sel: null, flut: null, quad: null, salvo: null };
  d.cv = c; d.g = g;
  // Camadas: d.dados é sempre a camada ativa (as ferramentas pintam nela); d.cv é o resultado de todas.
  d.camadas = [camadaNova(d, 'Camada 1', d.dados)]; d.ativa = 0;
  guardarOriginal(d);
  return d;
}
function camadaNova(d, nome, dados) {
  const [cv, g] = canvasDe(d.w, d.h);
  return { nome, dados: dados || new Uint8ClampedArray(d.w * d.h * 4), visivel: true, opacidade: 1, travada: false, cv, g };
}
const sincronizar = (d) => { d.camadas[d.ativa].dados = d.dados; };
function atualizarCv(d, todas = false) {
  sincronizar(d);
  if (d.cv.width !== d.w || d.cv.height !== d.h) { d.cv.width = d.w; d.cv.height = d.h; todas = true; }
  d.camadas.forEach((c, i) => {
    if (c.cv.width !== d.w || c.cv.height !== d.h) { c.cv.width = d.w; c.cv.height = d.h; }
    if (todas || i === d.ativa) c.g.putImageData(new ImageData(new Uint8ClampedArray(c.dados), d.w, d.h), 0, 0);
  });
  d.g.clearRect(0, 0, d.w, d.h);
  for (const c of d.camadas) if (c.visivel) { d.g.globalAlpha = c.opacidade; d.g.drawImage(c.cv, 0, 0); }
  d.g.globalAlpha = 1;
  d.mudou = (d.mudou || 0) + 1;
}
const fotoPx = (d) => { sincronizar(d); return { w: d.w, h: d.h, ativa: d.ativa, camadas: d.camadas.map(({ cv, g, ...c }) => ({ ...c, dados: new Uint8ClampedArray(c.dados) })) }; };
function guardarPx(d) { d.desfazer.push(fotoPx(d)); if (d.desfazer.length > 200) d.desfazer.shift(); d.refazer = []; d.sujo = true; montarDocs(); }
function voltarPx(d, de, para) {
  if (!de.length) return;
  para.push(fotoPx(d));
  const s = de.pop(); d.w = s.w; d.h = s.h;
  d.camadas = s.camadas.map((c) => { const n = camadaNova(d, c.nome, c.dados); return Object.assign(n, { visivel: c.visivel, opacidade: c.opacidade, travada: c.travada }); });
  d.ativa = Math.min(s.ativa, d.camadas.length - 1); d.dados = d.camadas[d.ativa].dados;
  d.sel = null; d.flut = null; d.quad = null;
  atualizarCv(d, true); atualizarPaleta(); d.sujo = true; montarDocs(); montarOpcoesPixel(); montarCamadasPx();
}
function guardarOriginal(d) { const [c, g] = canvasDe(d.w, d.h); g.drawImage(d.cv, 0, 0); d.original = c; }
const pegar = (d, x, y) => { const i = (y * d.w + x) * 4; return [d.dados[i], d.dados[i + 1], d.dados[i + 2], d.dados[i + 3]]; };
// Modo ladrilho: o que passa da borda volta pelo outro lado (para chão e parede que emendam).
const dobra = (d, x, y) => (px.ladrilho ? [((x % d.w) + d.w) % d.w, ((y % d.h) + d.h) % d.h] : [x, y]);
// Espelho: o mesmo ponto do outro lado do eixo (no meio da arte).
function pontosSim(d, x, y) {
  const out = [[x, y]], mx = d.w - 1 - x, my = d.h - 1 - y;
  if (px.sim.h) out.push([mx, y]);
  if (px.sim.v) out.push([x, my]);
  if (px.sim.h && px.sim.v) out.push([mx, my]);
  return out;
}
const pintarSim = (d, x, y, c) => { for (const [a, b] of pontosSim(d, x, y)) pintarPx(d, a, b, c); };
const carimboSim = (d, x, y, c, tam) => { for (const [a, b] of pontosSim(d, x, y)) carimboPx(d, a, b, c, tam, true); };
// Lápis pixel-perfect: quando três pixels seguidos fazem um "L", o do canto volta à cor de antes.
function lapisPonto(d, a, x, y, cor) {
  const ult = a.pts[a.pts.length - 1];
  if (ult && ult[0] === x && ult[1] === y) return;
  for (const [sx, sy] of pontosSim(d, x, y)) {
    const [wx, wy] = dobra(d, sx, sy), k = wy * d.w + wx;
    if (wx >= 0 && wy >= 0 && wx < d.w && wy < d.h && !a.orig.has(k)) a.orig.set(k, pegar(d, wx, wy));
    pintarPx(d, sx, sy, cor);
  }
  a.pts.push([x, y]);
  if (!px.perfeito || a.pts.length < 3) return;
  const [c, b, n] = a.pts.slice(-3);
  const canto = (b[0] === c[0] || b[1] === c[1]) && (b[0] === n[0] || b[1] === n[1]) && Math.abs(c[0] - n[0]) === 1 && Math.abs(c[1] - n[1]) === 1;
  if (!canto) return;
  for (const [sx, sy] of pontosSim(d, b[0], b[1])) {
    const [wx, wy] = dobra(d, sx, sy), o = a.orig.get(wy * d.w + wx);
    if (o) { const i = (wy * d.w + wx) * 4; d.dados[i] = o[0]; d.dados[i + 1] = o[1]; d.dados[i + 2] = o[2]; d.dados[i + 3] = o[3]; }
  }
  a.pts.splice(-2, 1);
}
function pintarPx(d, x, y, c) {
  if (d.camadas[d.ativa].travada) return; // camada travada não muda
  [x, y] = dobra(d, x, y);
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  if (d.sel && !d.sel.mask[y * d.w + x]) return; // com seleção, só pinta dentro dela
  const i = (y * d.w + x) * 4; d.dados[i] = c[0]; d.dados[i + 1] = c[1]; d.dados[i + 2] = c[2]; d.dados[i + 3] = c[3];
}
function carimboPx(d, x, y, c, tam, redondo) {
  if (tam <= 1) { pintarPx(d, x, y, c); return; }
  const r = (tam - 1) / 2;
  for (let j = -Math.floor(r); j <= Math.ceil(r); j++) for (let i = -Math.floor(r); i <= Math.ceil(r); i++) if (!redondo || i * i + j * j <= r * r + 0.5) pintarPx(d, x + i, y + j, c);
}
function linhaPts(x0, y0, x1, y1) {
  const pts = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy, x = x0, y = y0;
  for (;;) { pts.push([x, y]); if (x === x1 && y === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x += sx; } if (e2 <= dx) { e += dx; y += sy; } }
  return pts;
}
function elipsePts(x0, y0, x1, y1, cheia) {
  const pts = [], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2 + 0.5, ry = Math.abs(y1 - y0) / 2 + 0.5;
  const mx0 = Math.min(x0, x1), mx1 = Math.max(x0, x1), my0 = Math.min(y0, y1), my1 = Math.max(y0, y1);
  const den = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  for (let y = my0; y <= my1; y++) for (let x = mx0; x <= mx1; x++) {
    if (!den(x, y)) continue;
    if (cheia || !den(x - 1, y) || !den(x + 1, y) || !den(x, y - 1) || !den(x, y + 1)) pts.push([x, y]);
  }
  return pts;
}
function retPts(x0, y0, x1, y1, cheio) {
  const pts = [], a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1);
  for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) if (cheio || x === a || x === b || y === c || y === d) pts.push([x, y]);
  return pts;
}
function trianguloPts(x0, y0, x1, y1, cheio) {
  const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1), topo = [Math.round((a + b) / 2), c];
  const contorno = [...linhaPts(topo[0], topo[1], a, d), ...linhaPts(a, d, b, d), ...linhaPts(b, d, topo[0], topo[1])];
  if (!cheio) return contorno;
  const pts = [...contorno];
  for (let y = c; y <= d; y++) { const t = d === c ? 1 : (y - c) / (d - c), xa = Math.round(topo[0] - (topo[0] - a) * t), xb = Math.round(topo[0] + (b - topo[0]) * t); for (let x = xa; x <= xb; x++) pts.push([x, y]); }
  return pts;
}
const iguais = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
function balde(d, x, y, c) {
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  const alvo = pegar(d, x, y); if (iguais(alvo, c)) return;
  const vistos = new Uint8Array(d.w * d.h), pilha = [[x, y]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    if (a < 0 || b < 0 || a >= d.w || b >= d.h || vistos[b * d.w + a] || !iguais(pegar(d, a, b), alvo)) continue;
    if (d.sel && !d.sel.mask[b * d.w + a]) continue;
    vistos[b * d.w + a] = 1; pintarPx(d, a, b, c);
    pilha.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
  }
}
function trocarCor(d, x, y, c) {
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  const alvo = pegar(d, x, y);
  for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (iguais(pegar(d, i, j), alvo)) pintarPx(d, i, j, c);
}

// --- seleção (máscara) e camada flutuante (colar, mover, distorcer)
// Seleção pixel a pixel: liga (1) ou desliga (0) um pixel da seleção, sem refazer a caixa a cada pixel.
function marcarPixelSel(d, x, y, v) {
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  if (!d.sel) { if (!v) return; d.sel = { mask: new Uint8Array(d.w * d.h), x, y, w: 1, h: 1 }; }
  d.sel.mask[y * d.w + x] = v;
  if (v) { const s = d.sel, x1 = Math.max(s.x + s.w, x + 1), y1 = Math.max(s.y + s.h, y + 1); s.x = Math.min(s.x, x); s.y = Math.min(s.y, y); s.w = x1 - s.x; s.h = y1 - s.y; }
}
function ajustarCaixaSel(d) { // depois de tirar pixels: caixa justa (ou nenhuma seleção)
  if (!d.sel) return;
  const pts = []; for (let i = 0; i < d.sel.mask.length; i++) if (d.sel.mask[i]) pts.push([i % d.w, Math.floor(i / d.w)]);
  selecionar(d, pts);
}
function selecionar(d, pts) {
  const mask = new Uint8Array(d.w * d.h); let x0 = d.w, y0 = d.h, x1 = -1, y1 = -1;
  for (const [x, y] of pts) if (x >= 0 && y >= 0 && x < d.w && y < d.h) { mask[y * d.w + x] = 1; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  d.sel = x1 < 0 ? null : { mask, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function recortarSel(d, limpar) {
  const s = d.sel || { x: 0, y: 0, w: d.w, h: d.h, mask: null }, out = new Uint8ClampedArray(s.w * s.h * 4);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const gx = s.x + x, gy = s.y + y; if (s.mask && !s.mask[gy * d.w + gx]) continue;
    const i = (gy * d.w + gx) * 4, o = (y * s.w + x) * 4;
    for (let k = 0; k < 4; k++) out[o + k] = d.dados[i + k];
    if (limpar) d.dados[i + 3] = 0, d.dados[i] = d.dados[i + 1] = d.dados[i + 2] = 0;
  }
  return { w: s.w, h: s.h, dados: out, x: s.x, y: s.y };
}
function fixarFlut(d) {
  const f = d.flut; if (!f) return;
  const img = d.quad ? distorcida(f, d.quad) : { ...f };
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const o = (y * img.w + x) * 4; if (!img.dados[o + 3]) continue;
    const gx = img.x + x, gy = img.y + y; if (gx < 0 || gy < 0 || gx >= d.w || gy >= d.h) continue;
    const i = (gy * d.w + gx) * 4; for (let k = 0; k < 4; k++) d.dados[i + k] = img.dados[o + k];
  }
  d.flut = null; d.quad = null; d.sel = null; atualizarCv(d); atualizarPaleta();
}
// Distorção livre: os 4 cantos viram um quadrilátero; cada pixel de destino busca a origem por bilinear inversa (vizinho mais próximo).
function distorcida(f, q) {
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), x1 = Math.ceil(Math.max(...xs)), y1 = Math.ceil(Math.max(...ys));
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), out = new Uint8ClampedArray(w * h * 4);
  const [A, B, C, D] = q; // topo-esq, topo-dir, base-dir, base-esq
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const uv = bilinearInversa(x0 + x + 0.5, y0 + y + 0.5, A, B, C, D);
    if (!uv) continue;
    const [u, v] = uv; if (u < 0 || v < 0 || u > 1 || v > 1) continue;
    const sx = Math.min(f.w - 1, Math.floor(u * f.w)), sy = Math.min(f.h - 1, Math.floor(v * f.h)), i = (sy * f.w + sx) * 4, o = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) out[o + k] = f.dados[i + k];
  }
  return { x: x0, y: y0, w, h, dados: out };
}
function bilinearInversa(px0, py0, A, B, C, D) {
  // P = A + u(B-A) + v(D-A) + uv(A-B+C-D)
  const ex = B[0] - A[0], ey = B[1] - A[1], fx = D[0] - A[0], fy = D[1] - A[1], gx = A[0] - B[0] + C[0] - D[0], gy = A[1] - B[1] + C[1] - D[1], hx = px0 - A[0], hy = py0 - A[1];
  const k2 = gx * fy - gy * fx, k1 = ex * fy - ey * fx + hx * gy - hy * gx, k0 = hx * ey - hy * ex;
  let v;
  if (Math.abs(k2) < 1e-9) v = -k0 / k1;
  else { const disc = k1 * k1 - 4 * k0 * k2; if (disc < 0) return null; const s = Math.sqrt(disc), v1 = (-k1 - s) / (2 * k2), v2 = (-k1 + s) / (2 * k2); v = v1 >= -0.001 && v1 <= 1.001 ? v1 : v2; }
  const den = ex + gx * v, deny = ey + gy * v;
  const u = Math.abs(den) > Math.abs(deny) ? (hx - fx * v) / den : (hy - fy * v) / deny;
  return [u, v];
}
function iniciarFlut(d, img, x, y) { d.flut = { ...img, x, y }; d.quad = null; }

// --- abrir artes

function centralizarDoc(d) {
  const r = cvX.getBoundingClientRect(), z = clamp(Math.floor(Math.min((r.width - 40) / d.w, (r.height - 80) / d.h)), 1, 48);
  d.cam = { z, x: d.w / 2 - r.width / 2 / z, y: d.h / 2 - (r.height + 30) / 2 / z };
}
function montarDocs() {
  const el = $('docs'); el.innerHTML = '';
  for (const d of px.docs) {
    const b = document.createElement('div'); b.className = 'doc' + (d.id === px.ativo ? ' ativo' : '');
    b.innerHTML = `${d.sujo ? '<span class="sujo" title="Não salvo"></span>' : ''}<span></span><button class="x" aria-label="Fechar aba">✕</button>`;
    b.querySelector('span:not(.sujo)').textContent = d.nome;
    b.onclick = () => { px.ativo = d.id; montarDocs(); atualizarPaleta(); montarOpcoesPixel(); montarCamadasPx(); montarAnim(); };
    b.querySelector('.x').onclick = (e) => { e.stopPropagation(); fecharDoc(d); };
    b.onauxclick = (e) => { if (e.button === 1) { e.preventDefault(); fecharDoc(d); } };
    el.append(b);
  }
  const mais = document.createElement('button'); mais.className = 'doc nova'; mais.textContent = '+'; mais.title = 'Criar uma pixel art nova';
  mais.onclick = () => abrirModalNova(); el.append(mais);
  $('semDoc').hidden = !!px.docs.length;
  if (!px.docs.length && projeto && !galeriaVista) abrirGaleria();
  const d = docAtivo();
  mostrarNota();
  if (d) { $('pxLarg').value = d.w; $('pxAlt').value = d.h; $('pxInfoSalvo').textContent = d.origem ? `${d.origem}${d.sujo ? ' · não salva' : d.salvo ? ' · salva ' + d.salvo : ''}` : 'Arte nova: ainda não salva.'; }
}
function atualizarPaleta() {
  const d = docAtivo(), el = $('paletaArte'); el.innerHTML = '';
  if (!d) return;
  const cores = new Map();
  for (let i = 0; i < d.dados.length; i += 4) { if (!d.dados[i + 3]) continue; const k = `${d.dados[i]},${d.dados[i + 1]},${d.dados[i + 2]},${d.dados[i + 3]}`; cores.set(k, (cores.get(k) || 0) + 1); if (cores.size > 96) break; }
  for (const k of [...cores.keys()].slice(0, 96)) {
    const c = k.split(',').map(Number), b = document.createElement('button');
    b.style.background = `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`; b.title = 'Esquerdo: cor do botão esquerdo · direito: cor do botão direito';
    b.onclick = () => definirCor(0, c); b.oncontextmenu = (e) => { e.preventDefault(); definirCor(1, c); };
    el.append(b);
  }
}
const hex = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
function definirCor(k, c) {
  px.cor[k] = [...c]; px.corEditada = k;
  for (const [i, id] of [[0, 'cor1'], [1, 'cor2']]) { const b = $(id), cc = px.cor[i]; b.style.background = cc[3] ? `rgba(${cc[0]},${cc[1]},${cc[2]},${cc[3] / 255})` : 'repeating-conic-gradient(#888 0 25%, #555 0 50%) 0 0 / 8px 8px'; b.style.outline = i === px.corEditada ? '2px solid #4aa3ff' : ''; }
  $('seletorCor').value = hex(px.cor[px.corEditada]); $('alfaCor').value = px.cor[px.corEditada][3];
}
function montarFerramentasPixel() {
  const el = $('ferrPixel'); el.innerHTML = '';
  for (const [id, nome, tecla] of FERR_PIXEL) {
    const b = document.createElement('button');
    b.className = (px.esq === id ? 'ativo' : '') + (px.dir === id ? ' dir' : ''); b.innerHTML = `${icone(id)}<span class="nome">${nome}</span><span class="tecla">${tecla}</span>`; b.title = `${nome} (tecla ${tecla}): ${DICAS_PIXEL[id] || ''}\nClique com o esquerdo para usar no botão esquerdo do mouse; com o direito, no botão direito.`;
    b.onclick = () => { trocarFerramentaPixel(id, 0); };
    b.oncontextmenu = (e) => { e.preventDefault(); trocarFerramentaPixel(id, 1); };
    el.append(b);
  }
}
function trocarFerramentaPixel(id, botao) {
  const d = docAtivo();
  if (d?.flut && !['mover', 'distorcer'].includes(id)) { guardarPx(d); fixarFlut(d); }
  if (botao) px.dir = id; else px.esq = id;
  if (id === 'distorcer' && d) iniciarDistorcao(d);
  montarFerramentasPixel(); montarOpcoesPixel();
}
function iniciarDistorcao(d) {
  if (!d.flut) { const img = recortarSel(d, true); guardarPx(d); iniciarFlut(d, img, img.x, img.y); d.sel = null; atualizarCv(d); }
  const f = d.flut; d.quad = [[f.x, f.y], [f.x + f.w, f.y], [f.x + f.w, f.y + f.h], [f.x, f.y + f.h]];
}
function montarOpcoesPixel() {
  const el = $('opcoesPixel'); el.innerHTML = '<h3>Opções</h3>';
  const usa = (...f) => f.includes(px.esq) || f.includes(px.dir);
  const linha = (html) => { const d = document.createElement('div'); d.className = 'linha'; d.innerHTML = html; el.append(d); return d; };
  if (usa('pincel', 'borracha')) { const d = linha(`<label for="optPxTam">Tamanho</label><input type="range" id="optPxTam" min="1" max="16" value="${px.tamanho}"><span>${px.tamanho}</span>`); d.querySelector('input').oninput = (e) => { px.tamanho = +e.target.value; d.querySelector('span').textContent = px.tamanho; }; }
  if (usa('lapis')) { const d = linha(`<label title="Tira os degraus duplos das linhas feitas à mão"><input type="checkbox" ${px.perfeito ? 'checked' : ''}> Pixel-perfect</label>`); d.querySelector('input').onchange = (e) => { px.perfeito = e.target.checked; }; }
  if (usa('lapis', 'pincel', 'borracha', 'linha', 'retangulo', 'elipse', 'triangulo', 'balde')) {
    const d = linha(`<span class="dica">Espelho</span><button data-s="h" class="${px.sim.h ? 'ativo' : ''}" title="Pinta também do outro lado (esquerda ↔ direita)">↔</button><button data-s="v" class="${px.sim.v ? 'ativo' : ''}" title="Pinta também em cima ↕ embaixo">↕</button>`);
    d.querySelectorAll('button').forEach((b) => { b.onclick = () => { px.sim[b.dataset.s] = !px.sim[b.dataset.s]; montarOpcoesPixel(); }; });
  }
  if (usa('lapis', 'pincel', 'borracha')) linha('<span class="dica">Shift+clique: linha reta desde o último ponto · Alt: pega a cor · [ e ]: tamanho</span>');
  if (usa('retangulo', 'elipse', 'triangulo')) { const d = linha(`<label><input type="checkbox" id="optPxCheio" ${px.preenchido ? 'checked' : ''}> Preenchido</label>`); d.querySelector('input').onchange = (e) => { px.preenchido = e.target.checked; }; }
  if (usa('distorcer')) linha('<span class="dica">Arraste um canto ou o meio de uma aresta. Shift no canto: aumenta mantendo a proporção. Alt: o lado oposto acompanha (centro fixo). Enter aplica; Esc desfaz.</span>');
  if (usa('mover')) linha('<span class="dica">Arraste a seleção para mover. Puxe os quadrados dos cantos ou das arestas para mudar o tamanho: Shift mantém a proporção, Alt mantém o centro. Enter aplica; Esc desfaz.</span>');
  if (usa('selRet', 'selCirc')) linha('<span class="dica">Ctrl+A seleciona tudo, Esc tira a seleção. Ctrl+C, Ctrl+X, Ctrl+V, Delete.</span>');
  if (usa('selPixel')) {
    const d = linha(`<button data-m="1" class="${px.selModo ? 'ativo' : ''}" title="Os pixels clicados entram na seleção">＋ Pôr</button><button data-m="0" class="${px.selModo ? '' : 'ativo'}" title="Os pixels clicados saem da seleção">− Tirar</button>`);
    d.querySelectorAll('button').forEach((b) => { b.onclick = () => { px.selModo = +b.dataset.m; montarOpcoesPixel(); }; });
    linha('<span class="dica">Clique ou arraste sobre os pixels. Com qualquer ferramenta, Ctrl+clique também põe pixels (Ctrl+Alt+clique tira). Depois: Ctrl+C e Ctrl+V em outra arte, Ctrl+X, Delete, Mover.</span>');
  }
  if (usa('varinha')) linha('<span class="dica">Clique: área ligada da mesma cor. Shift: todos os pixels dessa cor. Ctrl soma, Alt tira.</span>');
  if (usa('laco')) linha('<span class="dica">Arraste em volta do que quer escolher. Ctrl soma, Alt tira.</span>');
  if (usa('pontilhado')) { const d = linha(`<label>Padrão <select>${[['xadrez', 'Xadrez 50%'], ['ralo', 'Ralo 25%'], ['cheio', 'Cheio 75%'], ['linhas', 'Linhas']].map(([v, n]) => `<option value="${v}" ${px.padrao === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`); d.querySelector('select').onchange = (e) => { px.padrao = e.target.value; }; linha('<span class="dica">Pinta só nos pixels do padrão (o tamanho do pincel vale aqui).</span>'); }
  if (usa('degrade')) linha('<span class="dica">Arraste da cor 1 até a cor 2: enche a seleção (ou a área da mesma cor) com degradê pontilhado.</span>');
  if (usa('sombreado')) linha('<span class="dica">Esquerdo clareia, direito escurece: troca pela cor vizinha do mesmo tom na paleta do jogo (ou nas cores da arte).</span>');
  if (usa('carimbo')) linha(`<span class="dica">${px.carimbo ? `Pincel ${px.carimbo.w}×${px.carimbo.h}.` : 'Sem pincel ainda.'} Faça uma seleção e aperte “Seleção vira pincel” (Ctrl+B).</span>`);
  if (usa('trocar')) linha('<span class="dica">Pinta todos os pixels da arte que têm a cor clicada.</span>');
}

// --- desenho da área de pintura
let dprX = 1;
function quadroPixel() {
  requestAnimationFrame(quadroPixel);
  if ($('vistaPixel').hidden) return;
  const d = docAtivo();
  dprX = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(cvX.clientWidth * dprX), H = Math.round(cvX.clientHeight * dprX);
  if (cvX.width !== W || cvX.height !== H) { cvX.width = W; cvX.height = H; }
  const g = ctxX; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0e0f13'; g.fillRect(0, 0, W, H);
  if (!d) return;
  if (!d.cam) centralizarDoc(d);
  const z = d.cam.z * dprX;
  g.setTransform(z, 0, 0, z, -Math.round(d.cam.x * z), -Math.round(d.cam.y * z)); g.imageSmoothingEnabled = false;
  pintarFundo(g, 0, 0, d.w, d.h, d.cam.z);
  g.drawImage(d.cv, 0, 0);
  if (px.comparar && d.original) { // antes (como abriu ou foi salva), ao lado
    const ox = d.w + Math.max(2, Math.ceil(d.w / 16));
    pintarFundo(g, ox, 0, d.original.width, d.original.height, d.cam.z); g.drawImage(d.original, ox, 0);
    g.strokeStyle = 'rgba(154,160,174,0.6)'; g.lineWidth = 1 / d.cam.z; g.strokeRect(ox, 0, d.original.width, d.original.height);
    g.fillStyle = '#9aa0ae'; g.font = `${12 / d.cam.z}px system-ui`; g.fillText('antes', ox, -4 / d.cam.z); g.fillText('agora', 0, -4 / d.cam.z);
  }
  if (px.ladrilho) { // a arte repetida em volta, um pouco apagada
    for (const [ox, oy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { pintarFundo(g, ox * d.w, oy * d.h, d.w, d.h, d.cam.z); g.drawImage(d.cv, ox * d.w, oy * d.h); }
    g.fillStyle = 'rgba(14,15,19,0.35)';
    g.fillRect(-d.w, -d.h, d.w * 3, d.h); g.fillRect(-d.w, d.h, d.w * 3, d.h); g.fillRect(-d.w, 0, d.w, d.h); g.fillRect(d.w, 0, d.w, d.h);
  }
  const p1 = 1 / d.cam.z;
  if (d.anim) desenharAnimNaTela(g, d, p1);
  if ((px.esq === 'carimbo' || px.dir === 'carimbo') && px.carimbo && px.mouse.x >= -999) {
    const c = px.carimbo; if (!c.cv) { const [cc, cg] = canvasDe(c.w, c.h); cg.putImageData(new ImageData(new Uint8ClampedArray(c.dados), c.w, c.h), 0, 0); c.cv = cc; }
    g.globalAlpha = 0.6; g.drawImage(c.cv, px.mouse.x - Math.floor(c.w / 2), px.mouse.y - Math.floor(c.h / 2)); g.globalAlpha = 1;
  }
  if (d.flut) {
    const img = d.quad ? distorcida(d.flut, d.quad) : d.flut, [c, cg] = canvasDe(img.w, img.h);
    cg.putImageData(new ImageData(new Uint8ClampedArray(img.dados), img.w, img.h), 0, 0); g.drawImage(c, img.x, img.y);
    g.strokeStyle = '#4aa3ff'; g.lineWidth = p1; g.setLineDash([3 * p1, 2 * p1]);
    if (d.quad) { g.beginPath(); d.quad.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }
    else g.strokeRect(img.x, img.y, img.w, img.h);
    g.setLineDash([]);
    // Alças nos cantos e no meio das arestas: cor forte (escolhida em Visualização) com contorno preto e branco.
    if (usaFerr('mover', 'distorcer')) for (const [x, y] of alcas(d)) {
      const r = 5 * p1;
      g.fillStyle = '#000'; g.fillRect(x - r - p1, y - r - p1, 2 * r + 2 * p1, 2 * r + 2 * p1);
      g.fillStyle = '#fff'; g.fillRect(x - r, y - r, 2 * r, 2 * r);
      g.fillStyle = px.alcaCor; g.fillRect(x - r + p1, y - r + p1, 2 * r - 2 * p1, 2 * r - 2 * p1);
    }
  }
  if (px.arr?.f === 'laco' && px.arr.pts.length > 1) { g.strokeStyle = '#ffffff'; g.lineWidth = p1; g.setLineDash([2 * p1, 2 * p1]); g.beginPath(); px.arr.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]); }
  if (px.arr?.f === 'degrade') { const a = px.arr; g.strokeStyle = '#f2b33d'; g.lineWidth = p1; g.beginPath(); g.moveTo(a.x0 + 0.5, a.y0 + 0.5); g.lineTo(a.x1 + 0.5, a.y1 + 0.5); g.stroke(); g.fillStyle = '#f2b33d'; g.fillRect(a.x0, a.y0, 1, 1); g.fillRect(a.x1, a.y1, 1, 1); }
  // Prévia da forma sendo desenhada
  if (px.arr?.previa) { const c = px.cor[px.arr.botao]; g.fillStyle = c[3] ? `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0.35, c[3] / 255)})` : 'rgba(255,255,255,0.4)'; for (const [x0, y0] of px.arr.previa) for (const [x, y] of (px.arr.f.startsWith('sel') ? [[x0, y0]] : pontosSim(d, x0, y0))) g.fillRect(x, y, 1, 1); }
  // Grade
  if (px.grade > 0 && d.cam.z >= 4) {
    g.strokeStyle = rgbaDe(px.gradeCor, px.grade); g.lineWidth = p1 * px.gradeEsp; g.beginPath();
    for (let x = 0; x <= d.w; x++) { g.moveTo(x, 0); g.lineTo(x, d.h); } for (let y = 0; y <= d.h; y++) { g.moveTo(0, y); g.lineTo(d.w, y); }
    g.stroke();
  }
  // Grade grande: a cada tantos pixels (qualquer valor), com cor, opacidade e espessura próprias; aparece em qualquer zoom.
  const G = Math.floor(px.gradeTam);
  if (G >= 2 && px.gradeG > 0 && (d.w > G || d.h > G)) {
    g.strokeStyle = rgbaDe(px.gradeGCor, px.gradeG); g.lineWidth = p1 * px.gradeGEsp; g.beginPath();
    for (let x = 0; x <= d.w; x += G) { g.moveTo(x, 0); g.lineTo(x, d.h); } for (let y = 0; y <= d.h; y += G) { g.moveTo(0, y); g.lineTo(d.w, y); }
    g.stroke();
  }
  // Teste de muralha aberto: a grade (ladrilhos do modelo ou as 16 células), a linha do pé (verde) e a peça que o canteiro está usando.
  const ge = guiaEncaixe(d);
  if (ge) {
    g.lineWidth = p1 * 1.5; g.strokeStyle = 'rgba(255, 43, 214, 0.8)'; g.beginPath();
    for (let x = 0; x <= d.w; x += ge.cw) { g.moveTo(x, 0); g.lineTo(x, d.h); } for (let y = 0; y <= d.h; y += ge.ch) { g.moveTo(0, y); g.lineTo(d.w, y); }
    g.stroke();
    g.strokeStyle = 'rgba(80, 220, 130, 0.9)'; g.setLineDash([2 * p1, 2 * p1]); g.beginPath();
    for (let y = ge.ch - ge.pe; y < d.h; y += ge.ch) if (y > 0 && ge.pe < ge.ch) { g.moveTo(0, y); g.lineTo(d.w, y); }
    g.stroke(); g.setLineDash([]);
    if (ge.destaque) { const [dx, dy, dw, dh] = ge.destaque; g.strokeStyle = '#ffe38a'; g.lineWidth = p1 * 3; g.strokeRect(dx, dy, dw, dh); }
  }
  // Seleção (formigas)
  if (d.sel) {
    g.strokeStyle = '#ffffff'; g.lineWidth = p1; g.setLineDash([2 * p1, 2 * p1]); g.lineDashOffset = -(performance.now() / 120) % 4 * p1; g.beginPath();
    const s = d.sel;
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
      if (!s.mask[y * d.w + x]) continue;
      if (!s.mask[(y - 1) * d.w + x] || y === 0) { g.moveTo(x, y); g.lineTo(x + 1, y); }
      if (y === d.h - 1 || !s.mask[(y + 1) * d.w + x]) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); }
      if (x === 0 || !s.mask[y * d.w + x - 1]) { g.moveTo(x, y); g.lineTo(x, y + 1); }
      if (x === d.w - 1 || !s.mask[y * d.w + x + 1]) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); }
    }
    g.stroke(); g.setLineDash([]);
  }
  // Eixos do espelho e guias
  if (px.sim.h || px.sim.v) {
    g.strokeStyle = 'rgba(229,83,75,0.9)'; g.lineWidth = p1; g.setLineDash([4 * p1, 3 * p1]); g.beginPath();
    if (px.sim.h) { g.moveTo(d.w / 2, -2); g.lineTo(d.w / 2, d.h + 2); }
    if (px.sim.v) { g.moveTo(-2, d.h / 2); g.lineTo(d.w + 2, d.h / 2); }
    g.stroke(); g.setLineDash([]);
  }
  if (d.guias) {
    g.strokeStyle = 'rgba(74,163,255,0.9)'; g.lineWidth = p1; g.beginPath();
    for (const x of d.guias.v) { g.moveTo(x, -1e4); g.lineTo(x, 1e4); }
    for (const y of d.guias.h) { g.moveTo(-1e4, y); g.lineTo(1e4, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(242,179,61,0.5)'; g.lineWidth = p1; g.strokeRect(0, 0, d.w, d.h);
  if (px.mouse.x >= 0 && px.mouse.x < d.w && px.mouse.y >= 0 && px.mouse.y < d.h) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.strokeRect(px.mouse.x, px.mouse.y, 1, 1); }
  const c = px.mouse.x >= 0 && px.mouse.x < d.w && px.mouse.y >= 0 && px.mouse.y < d.h ? pegar(d, px.mouse.x, px.mouse.y) : null;
  $('rodapePixel').textContent = `${d.w}×${d.h} · ${px.mouse.x},${px.mouse.y}${c ? ` · ${hex(c)} α${c[3]}` : ''} · zoom ${Math.round(d.cam.z * 100)}%${d.sel ? ` · seleção ${d.sel.w}×${d.sel.h}` : ''}`;
}
const usaFerr = (...f) => f.includes(px.esq) || f.includes(px.dir);
// Quadrilátero da camada solta: o da distorção ou, sem ela, o retângulo da camada.
const quadDe = (d) => d.quad || (d.flut ? [[d.flut.x, d.flut.y], [d.flut.x + d.flut.w, d.flut.y], [d.flut.x + d.flut.w, d.flut.y + d.flut.h], [d.flut.x, d.flut.y + d.flut.h]] : null);
function alcaEm(d, p) { const a = alcas(d); if (!a.length) return -1; let k = -1, m = 9 / d.cam.z + 0.5; a.forEach(([x, y], i) => { const dd = Math.hypot(x - p.fx, y - p.fy); if (dd < m) { m = dd; k = i; } }); return k; }
// Redimensionar pela alça k (0-3 cantos tl,tr,br,bl; 4-7 arestas topo,dir,base,esq). Shift: mantém a proporção; Alt: centro fixo.
function escalarQuad(q0, k, dx, dy, shift, alt) {
  const xs = q0.map((v) => v[0]), ys = q0.map((v) => v[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0 || 1, h = y1 - y0 || 1;
  const L = [0, 3, 7].includes(k), R = [1, 2, 5].includes(k), T = [0, 1, 4].includes(k), B = [2, 3, 6].includes(k);
  let nx0 = x0, nx1 = x1, ny0 = y0, ny1 = y1;
  if (L) { nx0 += dx; if (alt) nx1 -= dx; } if (R) { nx1 += dx; if (alt) nx0 -= dx; }
  if (T) { ny0 += dy; if (alt) ny1 -= dy; } if (B) { ny1 += dy; if (alt) ny0 -= dy; }
  if (shift) {
    // Proporção: o eixo que mais mudou manda; o outro acompanha (preso ao lado oposto, ou ao centro com Alt).
    let s = Math.abs(nx1 - nx0) / w, sy = Math.abs(ny1 - ny0) / h;
    if (k >= 4) s = k % 2 ? s : sy; else s = Math.max(s, sy);
    const nw = w * s, nh = h * s, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (alt || k === 4 || k === 6) { nx0 = cx - nw / 2; nx1 = cx + nw / 2; } else if (L) { nx1 = x1; nx0 = x1 - nw; } else { nx0 = x0; nx1 = x0 + nw; }
    if (alt || k === 5 || k === 7) { ny0 = cy - nh / 2; ny1 = cy + nh / 2; } else if (T) { ny1 = y1; ny0 = y1 - nh; } else { ny0 = y0; ny1 = y0 + nh; }
  }
  const sx = (nx1 - nx0) / w, sy = (ny1 - ny0) / h;
  return q0.map(([x, y]) => [Math.round(nx0 + (x - x0) * sx), Math.round(ny0 + (y - y0) * sy)]);
}
function alcas(d) { const q = quadDe(d); if (!q) return [];
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [...q, m(q[0], q[1]), m(q[1], q[2]), m(q[2], q[3]), m(q[3], q[0])]; }

// --- mouse na pintura
const noPx = (e, d) => { const r = cvX.getBoundingClientRect(); const x = d.cam.x + (e.clientX - r.left) / d.cam.z, y = d.cam.y + (e.clientY - r.top) / d.cam.z; return { fx: x, fy: y, x: Math.floor(x), y: Math.floor(y) }; };
cvX.addEventListener('contextmenu', (e) => e.preventDefault());
cvX.addEventListener('pointerdown', (e) => {
  const d = docAtivo(); if (!d) return;
  cvX.setPointerCapture(e.pointerId);
  const botao = e.button === 2 ? 1 : 0, f = botao ? px.dir : px.esq, p = noPx(e, d), cor = px.cor[botao];
  // Guias: com Mover tela (H) ou Espaço, arraste uma guia (para fora da arte apaga).
  if ((f === 'mao' || espacoApertado) && e.button === 0 && d.guias) {
    const perto = (v, w) => Math.abs(v - w) * d.cam.z < 5;
    const gv = d.guias.v.findIndex((x) => perto(p.fx, x)), gh = gv < 0 ? d.guias.h.findIndex((y) => perto(p.fy, y)) : -1;
    if (gv >= 0 || gh >= 0) { px.arr = { f: 'guia', eixo: gv >= 0 ? 'v' : 'h', i: gv >= 0 ? gv : gh }; return; }
  }
  if (e.button === 1 || (e.button === 0 && espacoApertado)) { px.pan = { x: e.clientX, y: e.clientY, cx: d.cam.x, cy: d.cam.y }; e.preventDefault(); return; }
  // Alt segurado: conta-gotas na hora, sem trocar de ferramenta.
  if (e.altKey && !temCtrl(e) && !['selRet', 'selCirc', 'selPixel', 'varinha', 'laco', 'mover', 'distorcer', 'mao'].includes(f)) {
    const [wx, wy] = dobra(d, p.x, p.y); definirCor(botao, pegar(d, clamp(wx, 0, d.w - 1), clamp(wy, 0, d.h - 1))); return;
  }
  if (f === 'mao') { px.pan = { x: e.clientX, y: e.clientY, cx: d.cam.x, cy: d.cam.y }; return; }
  if (f === 'conta') {
    const c = pegar(d, clamp(p.x, 0, d.w - 1), clamp(p.y, 0, d.h - 1)); definirCor(botao, c);
    if (botao) px.dir = 'lapis'; else px.esq = 'lapis'; // pegou a cor: volta a pintar
    montarFerramentasPixel(); montarOpcoesPixel(); return;
  }
  if (f === 'distorcer' && d.quad) {
    const k = alcaEm(d, p);
    if (k >= 0) { px.arr = { f, botao, alca: k, x0: p.fx, y0: p.fy, q0: d.quad.map((v) => [...v]) }; return; }
    guardarPx(d); fixarFlut(d); return;
  }
  if (f === 'mover') {
    // Com a camada solta: as alças redimensionam (Shift mantém a proporção, Alt mantém o centro); o resto move.
    if (d.flut) { const k = alcaEm(d, p); if (k >= 0) { px.arr = { f: 'escala', botao, alca: k, x0: p.fx, y0: p.fy, q0: quadDe(d).map((v) => [...v]) }; return; } }
    if (!d.flut) { if (!d.sel) return; guardarPx(d); const img = recortarSel(d, true); iniciarFlut(d, img, img.x, img.y); d.sel = null; atualizarCv(d); }
    px.arr = { f, botao, x0: p.x, y0: p.y, fx0: d.flut.x, fy0: d.flut.y, q0: d.quad?.map((v) => [...v]) }; return;
  }
  if (d.flut) { guardarPx(d); fixarFlut(d); }
  if (f === 'selRet' || f === 'selCirc') { px.arr = { f, botao, x0: p.x, y0: p.y, ctrl: temCtrl(e) }; return; }
  if (f === 'varinha') { varinha(d, p.x, p.y, e.shiftKey, temCtrl(e) ? 1 : e.altKey ? -1 : 0); return; }
  if (f === 'laco') { px.arr = { f, botao, pts: [[p.fx, p.fy]], modo: temCtrl(e) ? 1 : e.altKey ? -1 : 0 }; return; }
  if (f === 'degrade') { px.arr = { f, botao, x0: p.x, y0: p.y, x1: p.x, y1: p.y }; return; }
  if (f === 'selPixel' || temCtrl(e)) {
    // Ferramenta de seleção pixel (modo ＋/−; o botão direito faz o contrário) ou Ctrl+clique com qualquer ferramenta.
    const v = f === 'selPixel' && !temCtrl(e) ? (botao ? 1 - px.selModo : px.selModo) : e.altKey ? 0 : 1;
    marcarPixelSel(d, p.x, p.y, v); px.arr = { f: 'selPixel', botao, v, ux: p.x, uy: p.y }; return;
  }
  guardarPx(d);
  // Shift+clique: linha reta desde o último ponto pintado.
  const ini = e.shiftKey && px.ultimo && px.ultimo.doc === d.id ? px.ultimo : null;
  if (f === 'lapis') {
    px.arr = { f, botao, ux: p.x, uy: p.y, pts: [], orig: new Map() };
    if (ini) for (const [x, y] of linhaPts(ini.x, ini.y, p.x, p.y)) lapisPonto(d, px.arr, x, y, cor); else lapisPonto(d, px.arr, p.x, p.y, cor);
  } else if (f === 'pincel' || f === 'borracha') {
    const c = f === 'borracha' ? [0, 0, 0, 0] : cor;
    if (ini) for (const [x, y] of linhaPts(ini.x, ini.y, p.x, p.y)) carimboSim(d, x, y, c, px.tamanho); else carimboSim(d, p.x, p.y, c, px.tamanho);
    px.arr = { f, botao, ux: p.x, uy: p.y, c };
  } else if (f === 'balde') { for (const [x, y] of pontosSim(d, p.x, p.y)) { const [wx, wy] = dobra(d, x, y); balde(d, wx, wy, cor); } }
  else if (f === 'trocar') trocarCor(d, p.x, p.y, cor);
  else if (f === 'pontilhado') { const c = botao ? px.cor[1] : px.cor[0]; px.arr = { f, botao, ux: p.x, uy: p.y, c }; pontilhar(d, p.x, p.y, c); }
  else if (f === 'sombreado') { px.arr = { f, botao, ux: p.x, uy: p.y, feitos: new Set() }; sombrearPonto(d, px.arr, p.x, p.y); }
  else if (f === 'carimbo') { if (!px.carimbo) { toast('Escolha um pedaço com uma seleção e aperte “Seleção vira pincel” (Ctrl+B).'); pilhaVolta(d); return; } carimbar(d, p.x, p.y); px.arr = { f, botao, ux: p.x, uy: p.y }; }
  else if (['linha', 'retangulo', 'elipse', 'triangulo'].includes(f)) px.arr = { f, botao, x0: p.x, y0: p.y, previa: [[p.x, p.y]] };
  atualizarCv(d);
});
cvX.addEventListener('pointermove', (e) => {
  const d = docAtivo(); if (!d) return;
  if (px.pan) { d.cam.x = px.pan.cx - (e.clientX - px.pan.x) / d.cam.z; d.cam.y = px.pan.cy - (e.clientY - px.pan.y) / d.cam.z; return; }
  const p = noPx(e, d); px.mouse = { x: p.x, y: p.y };
  const a = px.arr; if (!a) return;
  const cor = px.cor[a.botao];
  if (a.f === 'guia') { d.guias[a.eixo][a.i] = Math.round(a.eixo === 'v' ? p.fx : p.fy); return; }
  if (a.f === 'lapis') { for (const [x, y] of linhaPts(a.ux, a.uy, p.x, p.y).slice(1)) lapisPonto(d, a, x, y, cor); a.ux = p.x; a.uy = p.y; atualizarCv(d); }
  else if (a.f === 'sombreado') { for (const [x, y] of linhaPts(a.ux, a.uy, p.x, p.y)) sombrearPonto(d, a, x, y); a.ux = p.x; a.uy = p.y; atualizarCv(d); }
  else if (a.f === 'carimbo') { if (p.x !== a.ux || p.y !== a.uy) { carimbar(d, p.x, p.y); a.ux = p.x; a.uy = p.y; atualizarCv(d); } }
  else if (a.f === 'pincel' || a.f === 'borracha') { for (const [x, y] of linhaPts(a.ux, a.uy, p.x, p.y)) carimboSim(d, x, y, a.c, px.tamanho); a.ux = p.x; a.uy = p.y; atualizarCv(d); }
  else if (a.f === 'linha') a.previa = linhaPts(a.x0, a.y0, p.x, p.y);
  else if (a.f === 'retangulo') a.previa = retPts(a.x0, a.y0, p.x, p.y, px.preenchido);
  else if (a.f === 'elipse') a.previa = elipsePts(a.x0, a.y0, p.x, p.y, px.preenchido);
  else if (a.f === 'triangulo') a.previa = trianguloPts(a.x0, a.y0, p.x, p.y, px.preenchido);
  else if (a.f === 'laco') { const u = a.pts[a.pts.length - 1]; if (Math.hypot(u[0] - p.fx, u[1] - p.fy) > 0.5) a.pts.push([p.fx, p.fy]); }
  else if (a.f === 'degrade') { a.x1 = p.x; a.y1 = p.y; }
  else if (a.f === 'pontilhado') { for (const [x, y] of linhaPts(a.ux, a.uy, p.x, p.y)) pontilhar(d, x, y, a.c); a.ux = p.x; a.uy = p.y; atualizarCv(d); }
  else if (a.f === 'selRet') a.previa = retPts(a.x0, a.y0, p.x, p.y, false);
  else if (a.f === 'selCirc') a.previa = elipsePts(a.x0, a.y0, p.x, p.y, false);
  else if (a.f === 'selPixel') { for (const [x, y] of linhaPts(a.ux, a.uy, p.x, p.y)) marcarPixelSel(d, x, y, a.v); a.ux = p.x; a.uy = p.y; }
  else if (a.f === 'mover' && d.flut) { const mx = p.x - a.x0, my = p.y - a.y0; d.flut.x = a.fx0 + mx; d.flut.y = a.fy0 + my; if (a.q0) d.quad = a.q0.map(([x, y]) => [x + mx, y + my]); }
  else if (a.f === 'escala' && d.flut) d.quad = escalarQuad(a.q0, a.alca, Math.round(p.fx - a.x0), Math.round(p.fy - a.y0), e.shiftKey, e.altKey);
  else if (a.f === 'distorcer') {
    const dx = p.fx - a.x0, dy = p.fy - a.y0, q = a.q0.map((v) => [...v]);
    // Shift no canto: redimensiona mantendo a proporção. Alt: o lado oposto anda ao contrário (centro fixo).
    if (e.shiftKey && a.alca < 4) { d.quad = escalarQuad(a.q0, a.alca, Math.round(dx), Math.round(dy), true, e.altKey); return; }
    const mexe = a.alca < 4 ? [a.alca] : [[0, 1], [1, 2], [2, 3], [3, 0]][a.alca - 4];
    const oposto = a.alca < 4 ? [(a.alca + 2) % 4] : [[2, 3], [3, 0], [0, 1], [1, 2]][a.alca - 4];
    for (const k of mexe) { q[k][0] = Math.round(a.q0[k][0] + dx); q[k][1] = Math.round(a.q0[k][1] + dy); }
    if (e.altKey) for (const k of oposto) { q[k][0] = Math.round(a.q0[k][0] - dx); q[k][1] = Math.round(a.q0[k][1] - dy); }
    d.quad = q;
  }
});
cvX.addEventListener('pointerup', (e) => {
  const d = docAtivo(); if (!d) return;
  if (px.pan) { px.pan = null; return; }
  const a = px.arr; px.arr = null; if (!a) return;
  const p = noPx(e, d), cor = px.cor[a.botao];
  if (a.f === 'guia') { const v = d.guias[a.eixo][a.i], lim = a.eixo === 'v' ? d.w : d.h; if (v < 0 || v > lim) d.guias[a.eixo].splice(a.i, 1); return; }
  if (['lapis', 'pincel', 'borracha'].includes(a.f)) px.ultimo = { doc: d.id, x: a.ux, y: a.uy };
  if (a.f === 'selPixel') { if (!a.v) ajustarCaixaSel(d); return; }
  if (['linha', 'retangulo', 'elipse', 'triangulo'].includes(a.f)) { for (const [x, y] of a.previa) pintarSim(d, x, y, cor); atualizarCv(d); atualizarPaleta(); }
  else if (a.f === 'laco') { if (a.pts.length > 2) selecionarPoligono(d, a.pts, a.modo); else if (!a.modo) d.sel = null; }
  else if (a.f === 'degrade') { guardarPx(d); degrade(d, a.x0, a.y0, a.x1, a.y1); atualizarCv(d); atualizarPaleta(); }
  else if (a.f === 'selRet' || a.f === 'selCirc') {
    if (a.x0 === p.x && a.y0 === p.y) { d.sel = null; return; }
    const pts = a.f === 'selRet' ? retPts(a.x0, a.y0, p.x, p.y, true) : elipsePts(a.x0, a.y0, p.x, p.y, true);
    if (a.ctrl && d.sel) { for (let i = 0; i < d.sel.mask.length; i++) if (d.sel.mask[i]) pts.push([i % d.w, Math.floor(i / d.w)]); }
    selecionar(d, pts);
  } else atualizarPaleta();
});
cvX.addEventListener('wheel', (e) => {
  e.preventDefault(); const d = docAtivo(); if (!d) return;
  const r = cvX.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, wx = d.cam.x + mx / d.cam.z, wy = d.cam.y + my / d.cam.z;
  d.cam.z = clamp(d.cam.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.5, 96); d.cam.x = wx - mx / d.cam.z; d.cam.y = wy - my / d.cam.z;
}, { passive: false });

// --- copiar, recortar, colar (vale entre abas)
function copiarPx(d, cortar) {
  if (d.flut) { px.clip = { w: d.flut.w, h: d.flut.h, dados: new Uint8ClampedArray(d.flut.dados) }; toast('Copiado.'); return; }
  if (cortar) guardarPx(d);
  const img = recortarSel(d, cortar); px.clip = { w: img.w, h: img.h, dados: img.dados };
  if (cortar) { atualizarCv(d); d.sel = null; }
  toast(cortar ? 'Recortado.' : 'Copiado.');
}
function colarPx(d) {
  if (!px.clip) { toast('Nada copiado.'); return; }
  if (d.flut) { guardarPx(d); fixarFlut(d); }
  guardarPx(d);
  const x = clamp(Math.floor(d.cam.x + cvX.clientWidth / 2 / d.cam.z - px.clip.w / 2), 0, Math.max(0, d.w - px.clip.w)), y = clamp(Math.floor(d.cam.y + cvX.clientHeight / 2 / d.cam.z - px.clip.h / 2), 0, Math.max(0, d.h - px.clip.h));
  iniciarFlut(d, { ...px.clip, dados: new Uint8ClampedArray(px.clip.dados) }, x, y); d.sel = null;
  px.esq = 'mover'; montarFerramentasPixel(); montarOpcoesPixel();
}

// --- imagem: espelhar, girar, tela, redimensionar
// Espelhar, girar, mudar tela e redimensionar valem para todas as camadas.
function transformar(d, fn) {
  if (d.flut) fixarFlut(d);
  guardarPx(d); sincronizar(d);
  const w0 = d.w, h0 = d.h; let w1 = w0, h1 = h0;
  for (const c of d.camadas) { d.w = w0; d.h = h0; d.dados = c.dados; fn(); c.dados = d.dados; w1 = d.w; h1 = d.h; }
  d.w = w1; d.h = h1; d.dados = d.camadas[d.ativa].dados;
  atualizarCv(d, true); montarDocs();
}
$('pxEspelharH').onclick = () => { const d = docAtivo(); if (!d) return; transformar(d, () => { const o = new Uint8ClampedArray(d.dados.length); for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) for (let k = 0; k < 4; k++) o[(y * d.w + x) * 4 + k] = d.dados[(y * d.w + d.w - 1 - x) * 4 + k]; d.dados = o; }); };
$('pxEspelharV').onclick = () => { const d = docAtivo(); if (!d) return; transformar(d, () => { const o = new Uint8ClampedArray(d.dados.length); for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) for (let k = 0; k < 4; k++) o[(y * d.w + x) * 4 + k] = d.dados[((d.h - 1 - y) * d.w + x) * 4 + k]; d.dados = o; }); };
$('pxGirar').onclick = () => { const d = docAtivo(); if (!d) return; transformar(d, () => { const o = new Uint8ClampedArray(d.dados.length), w = d.h, h = d.w; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) for (let k = 0; k < 4; k++) o[(x * w + (w - 1 - y)) * 4 + k] = d.dados[(y * d.w + x) * 4 + k]; d.dados = o; d.w = w; d.h = h; }); };
$('pxTela').onclick = () => {
  const d = docAtivo(); if (!d) return;
  const w = clamp(+$('pxLarg').value || d.w, 1, 1024), h = clamp(+$('pxAlt').value || d.h, 1, 1024), [ax, ay] = $('pxAncora').value.split(',').map(Number);
  transformar(d, () => {
    const o = new Uint8ClampedArray(w * h * 4), ox = Math.round((w - d.w) * ax), oy = Math.round((h - d.h) * ay);
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; for (let k = 0; k < 4; k++) o[(ny * w + nx) * 4 + k] = d.dados[(y * d.w + x) * 4 + k]; }
    d.dados = o; d.w = w; d.h = h;
  });
};
$('pxEscalar').onclick = () => { const d = docAtivo(); if (!d) return; $('escLarg').value = d.w; $('escAlt').value = d.h; $('modalEscala').hidden = false; };
$('escLarg').oninput = () => { const d = docAtivo(); if (d && $('escProp').checked) $('escAlt').value = Math.max(1, Math.round(+$('escLarg').value * d.h / d.w)); };
$('escAlt').oninput = () => { const d = docAtivo(); if (d && $('escProp').checked) $('escLarg').value = Math.max(1, Math.round(+$('escAlt').value * d.w / d.h)); };
$('escCancelar').onclick = () => { $('modalEscala').hidden = true; };
$('escOk').onclick = () => {
  const d = docAtivo(); $('modalEscala').hidden = true; if (!d) return;
  const w = clamp(+$('escLarg').value, 1, 2048), h = clamp(+$('escAlt').value, 1, 2048);
  transformar(d, () => { const o = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = Math.floor(x * d.w / w), sy = Math.floor(y * d.h / h); for (let k = 0; k < 4; k++) o[(y * w + x) * 4 + k] = d.dados[(sy * d.w + sx) * 4 + k]; } d.dados = o; d.w = w; d.h = h; });
};
$('pxFundo').oninput = (e) => { px.fundo = e.target.value; mostrarVis(); };
$('pxFundo2').oninput = (e) => { px.fundo2 = e.target.value; mostrarVis(); };
$('pxGradeCor').oninput = (e) => { px.gradeCor = e.target.value; mostrarVis(); };
$('pxGrade').oninput = (e) => { px.grade = +e.target.value / 100; mostrarVis(); };
$('pxGradeEsp').oninput = (e) => { px.gradeEsp = clamp(+e.target.value || 1, 1, 8); mostrarVis(); };
$('pxGradeGCor').oninput = (e) => { px.gradeGCor = e.target.value; mostrarVis(); };
$('pxGradeG').oninput = (e) => { px.gradeG = +e.target.value / 100; mostrarVis(); };
$('pxGradeGEsp').oninput = (e) => { px.gradeGEsp = clamp(+e.target.value || 1, 1, 8); mostrarVis(); };
$('pxAlcaCor').oninput = (e) => { px.alcaCor = e.target.value; mostrarVis(); };
$('pxVisPadrao').onclick = () => { Object.assign(px, VIS_FABRICA, lerVis('editorpx:visPadrao') || {}); mostrarVis(); toast('Fundo e grade voltaram ao padrão.'); };
$('pxVisSalvar').onclick = () => {
  try { localStorage.setItem('editorpx:visPadrao', JSON.stringify(visAtual())); } catch { /* sem armazenamento */ }
  toast('Pronto: o fundo, as grades e a cor das alças agora são o seu padrão.');
};
mostrarVis();
$('cor1').onclick = () => definirCor(0, px.cor[0]);
$('cor2').onclick = () => definirCor(1, px.cor[1]);
$('trocaCores').onclick = () => { const a = px.cor[0]; px.cor[0] = px.cor[1]; px.cor[1] = a; definirCor(px.corEditada, px.cor[px.corEditada]); };
$('seletorCor').oninput = (e) => { const v = e.target.value, c = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), +$('alfaCor').value || 255]; definirCor(px.corEditada, c); };
$('alfaCor').oninput = (e) => { const c = [...px.cor[px.corEditada]]; c[3] = +e.target.value; definirCor(px.corEditada, c); };


// --- abrir, criar e salvar (pelo projeto)
async function abrirArte(caminho) {
  fecharGaleria();
  const ja = px.docs.find((d) => d.origem === caminho);
  if (ja) { px.ativo = ja.id; montarDocs(); return; }
  let im;
  try { im = await imagemDoProjeto(projeto, caminho); } catch (e) { toast('Não deu para abrir: ' + e.message); return; }
  const d = novoDoc(caminho, caminho.split('/').pop(), im);
  await lerCamadas(d);
  if (anims === null) await lerAnims();
  if (anims[caminho]) d.anim = Object.assign({ atual: 0, onion: true }, anims[caminho]);
  px.docs.push(d); px.ativo = d.id; montarDocs(); centralizarDoc(d); atualizarPaleta(); montarOpcoesPixel(); montarCamadasPx(); montarAnim();
}
// Camadas ficam num arquivo ao lado (editor/camadas/<arte>.json); o PNG do jogo é sempre o resultado de todas.
const arqCamadas = (c) => `editor/camadas/${c}.json`;
async function lerCamadas(d) {
  if (!projeto || !projeto.arquivos.some((a) => a.caminho === arqCamadas(d.origem))) return;
  try {
    const j = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqCamadas(d.origem))));
    if (!j.camadas || j.camadas.length < 2 || j.w !== d.w || j.h !== d.h) return;
    const lista = [];
    for (const c of j.camadas) {
      const im = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = c.png; });
      const [cv, g] = canvasDe(d.w, d.h); g.drawImage(im, 0, 0);
      lista.push(Object.assign(camadaNova(d, c.nome, g.getImageData(0, 0, d.w, d.h).data), { visivel: c.visivel !== false, opacidade: c.opacidade ?? 1, travada: !!c.travada }));
    }
    d.camadas = lista; d.ativa = clamp(j.ativa || 0, 0, lista.length - 1); d.dados = lista[d.ativa].dados;
    atualizarCv(d, true); guardarOriginal(d);
  } catch { /* fica com uma camada */ }
}
async function gravarCamadas(d, caminho) {
  const tem = projeto.arquivos.some((a) => a.caminho === arqCamadas(caminho));
  if (d.camadas.length < 2 && !tem) return;
  sincronizar(d);
  const j = { w: d.w, h: d.h, ativa: d.ativa, camadas: d.camadas.length < 2 ? [] : d.camadas.map((c) => { c.g.putImageData(new ImageData(new Uint8ClampedArray(c.dados), d.w, d.h), 0, 0); return { nome: c.nome, visivel: c.visivel, opacidade: c.opacidade, travada: c.travada, png: c.cv.toDataURL('image/png') }; }) };
  await projeto.fonte.gravar(arqCamadas(caminho), JSON.stringify(j) + '\n', `Editor de pixel art: camadas de ${caminho}`);
  if (!tem) projeto.arquivos.push({ caminho: arqCamadas(caminho), tamanho: 0 });
}
// Observações das artes (para que serve cada uma no jogo): um arquivo só, caminho -> { nota, criada }.
let notas = {};
const arqNotas = () => (projeto && projeto.cfg.notas) || 'editor/notas-artes.json';
async function lerNotas() {
  notas = {};
  if (!projeto || !projeto.arquivos.some((a) => a.caminho === arqNotas())) return;
  try { notas = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqNotas()))) || {}; } catch { notas = {}; }
}
async function gravarNota(caminho, nota) {
  await lerNotas(); // pega a versão mais nova antes de mudar
  if (nota) notas[caminho] = { ...(notas[caminho] || { criada: new Date().toISOString().slice(0, 10) }), nota }; else delete notas[caminho];
  await projeto.fonte.gravar(arqNotas(), JSON.stringify(notas, null, 2) + '\n', `Editor: observação de ${caminho}`);
  if (!projeto.arquivos.some((a) => a.caminho === arqNotas())) projeto.arquivos.push({ caminho: arqNotas(), tamanho: 0 });
}
function mostrarNota() {
  const d = docAtivo(), box = $('pxNota');
  if (!d) { box.hidden = true; return; }
  const n = d.notaPendente ?? (d.origem && notas[d.origem]?.nota) ?? '';
  box.hidden = false;
  box.innerHTML = `<h3>Observação</h3><p class="dica">${n ? escHtml(n) : 'Nenhuma. Diga para que serve esta arte no jogo.'}</p><button id="pxNotaEditar">${n ? 'Editar observação' : 'Escrever observação'}</button>`;
  $('pxNotaEditar').onclick = async () => {
    const t = await perguntar('Observação (para que serve esta arte no jogo):', n);
    if (t === null) return;
    if (!d.origem || !projeto?.fonte.podeGravar) { d.notaPendente = t.trim(); mostrarNota(); toast('A observação vai junto quando a arte for salva.'); return; }
    try { await gravarNota(d.origem, t.trim()); toast('Observação salva.'); } catch (e) { toast('Não deu para salvar a observação: ' + e.message); }
    mostrarNota();
  };
}
function pastasDeArte() {
  const s = new Set(projeto ? projeto.artes.filter(Boolean) : []);
  if (projeto) for (const a of projeto.imagens()) s.add(a.caminho.slice(0, a.caminho.lastIndexOf('/') + 1));
  return [...s].filter(Boolean).sort();
}
function abrirModalNova() {
  if (!projeto) { toast('Abra um projeto (aba Projeto) primeiro.'); return; }
  $('novaPastas').innerHTML = pastasDeArte().map((p) => `<option value="${escHtml(p)}">`).join('');
  if (!$('novaPasta').value) $('novaPasta').value = pasta || projeto.artes.find(Boolean) || '';
  $('novaNome').value = ''; $('novaObs').value = '';
  $('modalNova').hidden = false; $('novaNome').focus();
}
$('novaCancelar').onclick = () => { $('modalNova').hidden = true; };
$('novaCriar').onclick = async () => {
  const nome = $('novaNome').value.trim().replace(/\.png$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
  if (!nome) { toast('Dê um nome para a arte.'); $('novaNome').focus(); return; }
  let p = $('novaPasta').value.trim().replace(/^\/+/, ''); if (p && !p.endsWith('/')) p += '/';
  const caminho = p + nome + '.png';
  if (projeto.arquivos.some((a) => a.caminho === caminho) && !await confirmar(`Já existe ${caminho}. Abrir a que existe em vez de criar?`)) return;
  if (projeto.arquivos.some((a) => a.caminho === caminho)) { $('modalNova').hidden = true; abrirArte(caminho); return; }
  const w = clamp(+$('novaLarg').value || 32, 1, 2048), h = clamp(+$('novaAlt').value || 32, 1, 2048);
  const [c] = canvasDe(w, h);
  const d = novoDoc(caminho, nome + '.png', c);
  d.novo = true; d.sujo = true; d.notaPendente = $('novaObs').value.trim();
  $('modalNova').hidden = true;
  px.docs.push(d); px.ativo = d.id; montarDocs(); centralizarDoc(d); atualizarPaleta(); montarOpcoesPixel();
  if (projeto.fonte.podeGravar) await salvarArte(false, d); // já fica na pasta do jogo
  else toast('Arte criada. Para gravar no projeto, coloque um token na aba Projeto.');
};
$('novaNome').onkeydown = (e) => { if (e.key === 'Enter') $('novaCriar').click(); };

// Fechar aba: se tiver mudança, pergunta antes.
function fecharDoc(d) {
  const tirar = () => { px.docs = px.docs.filter((x) => x !== d); if (px.ativo === d.id) px.ativo = px.docs.at(-1)?.id || null; montarDocs(); atualizarPaleta(); montarOpcoesPixel(); };
  if (!d.sujo) { tirar(); return; }
  px.ativo = d.id; montarDocs();
  $('fecharNome').textContent = d.nome;
  $('modalFechar').hidden = false;
  $('fecharSalvar').focus();
  $('fecharSalvar').onclick = async () => { $('modalFechar').hidden = true; if (await salvarArte(false, d)) tirar(); };
  $('fecharSem').onclick = () => { $('modalFechar').hidden = true; tirar(); };
  $('fecharVoltar').onclick = () => { $('modalFechar').hidden = true; };
}
async function salvarArte(comoNova = false, d = docAtivo()) {
  if (!d) return false;
  if (!projeto) { toast('Abra um projeto (aba Projeto) para salvar.'); return false; }
  if (!projeto.fonte.podeGravar) { toast('Este projeto está só para leitura: coloque um token do GitHub na aba Projeto.'); return false; }
  if (d.flut) { guardarPx(d); fixarFlut(d); }
  atualizarCv(d);
  let caminho = d.origem;
  if (comoNova || !caminho) {
    caminho = await perguntar('Salvar como (caminho dentro do projeto):', caminho || d.sugestao || (projeto.artes[0] || '') + 'nova.png');
    if (!caminho) return false;
    caminho = caminho.replace(/^\/+/, ''); if (!/\.png$/i.test(caminho)) caminho += '.png';
  }
  const blob = await new Promise((ok) => d.cv.toBlob(ok, 'image/png'));
  try {
    $('pxSalvar').disabled = true;
    await projeto.fonte.gravar(caminho, new Uint8Array(await blob.arrayBuffer()), `Editor de pixel art: ${caminho}`);
    if (!projeto.arquivos.some((a) => a.caminho === caminho)) { projeto.arquivos.push({ caminho, tamanho: blob.size }); montarListaArtes(); }
    miniaturas.delete(caminho);
    const url = d.cv.toDataURL('image/png');
    alterados.set(caminho, url);
    // A miniatura da lista já mostra a arte nova, e as outras abas (interface, mapas, prévia) trocam na hora.
    miniaturas.set(caminho, Promise.resolve(d.cv));
    document.querySelectorAll('#listaArtes .asset').forEach((el) => {
      if (el.dataset.caminho !== caminho) return;
      const c = el.querySelector('canvas'), gc = c.getContext('2d'); gc.clearRect(0, 0, c.width, c.height); gc.drawImage(miniatura(d.cv, 0, 0, d.w, d.h, c.width), 0, 0);
    });
    window.dispatchEvent(new CustomEvent('arte-salva', { detail: { caminho, url } }));
    d.origem = caminho; d.nome = caminho.split('/').pop(); d.sujo = false; d.novo = false; d.salvo = new Date().toLocaleTimeString('pt-BR');
    try { await gravarCamadas(d, caminho); } catch (e) { toast('A arte foi salva, mas as camadas não: ' + e.message); }
    guardarOriginal(d);
    if (d.notaPendente) { try { await gravarNota(caminho, d.notaPendente); } catch (e) { toast('A arte foi salva, mas a observação não: ' + e.message); } }
    d.notaPendente = undefined;
    montarDocs(); montarOpcoesPixel();
    toast(projeto.fonte.tipo === 'github' ? `Salvo no GitHub: ${caminho} (um commit).` : `Salvo: ${caminho}`);
    return true;
  } catch (e) { toast('Não deu para salvar: ' + e.message); return false; } finally { $('pxSalvar').disabled = false; }
}
$('pxSalvar').onclick = () => salvarArte();
$('pxUsarNoJogo').onclick = () => { const d = docAtivo(); if (!d?.origem) { toast('Salve a arte no projeto antes de pôr no jogo.'); return; } abrirUsarNoJogo(projeto, d.origem); };
$('pxSalvarComo').onclick = () => salvarArte(true);
$('pxNova').onclick = () => abrirModalNova();

// --- lista de artes do projeto: pastas e miniaturas (carregadas quando aparecem)
let pasta = '';
const miniaturas = new Map();
// Pedaço da imagem que vai na miniatura: numa folha de sprites, o primeiro desenho (separado dos outros por
// linhas e colunas vazias); numa imagem comum, ela toda.
const recortes = new WeakMap();
function primeiroDesenho(im) {
  if (recortes.has(im)) return recortes.get(im);
  let r = [0, 0, im.width, im.height];
  if (im.width * im.height <= 4e6 && (im.width > 48 || im.height > 48)) {
    const [c, g] = canvasDe(im.width, im.height); g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, im.width, im.height).data, W = im.width, H = im.height;
    const cheio = (x, y) => px[(y * W + x) * 4 + 3] > 8;
    const faixa = (n, ocupado) => { let a = 0; while (a < n && !ocupado(a)) a++; let b = a; while (b < n && ocupado(b)) b++; return [a, b]; };
    const [y0, y1] = faixa(H, (y) => { for (let x = 0; x < W; x++) if (cheio(x, y)) return true; return false; });
    const [x0, x1] = faixa(W, (x) => { for (let y = y0; y < y1; y++) if (cheio(x, y)) return true; return false; });
    const [y2, y3] = faixa(y1 - y0, (k) => { for (let x = x0; x < x1; x++) if (cheio(x, y0 + k)) return true; return false; });
    if (x1 - x0 >= 6 && y3 - y2 >= 6 && (x1 - x0 < W || y3 - y2 < H)) r = [x0, y0 + y2, x1 - x0, y3 - y2];
  }
  recortes.set(im, r); return r;
}
// Quadros de uma folha de sprites (para a galeria tocar a animação ao passar o mouse): acha o tamanho do quadro
// pela distância entre os desenhos da primeira linha e pega os quadros seguidos dessa linha. null se não parece folha.
const quadrosFolha = new WeakMap();
function quadrosDaFolha(im) {
  if (quadrosFolha.has(im)) return quadrosFolha.get(im);
  let res = null;
  const W = im.width, H = im.height;
  if (W * H <= 4e6 && W >= 32) {
    const [, g] = canvasDe(W, H); g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, W, H).data, cheio = (x, y) => px[(y * W + x) * 4 + 3] > 8;
    let y0 = 0; while (y0 < H && ![...Array(W).keys()].some((x) => cheio(x, y0))) y0++;
    let y1 = y0; while (y1 < H && [...Array(W).keys()].some((x) => cheio(x, y1))) y1++;
    const segs = []; let dentro = false;
    for (let x = 0; x <= W; x++) {
      let oc = false; if (x < W) for (let y = y0; y < y1 && !oc; y++) oc = cheio(x, y);
      if (oc && !dentro) segs.push(x); dentro = oc;
    }
    if (segs.length >= 2) {
      const passo = segs[1] - segs[0];
      const S = [16, 24, 32, 48, 64, 80, 96, 128, 192].filter((c) => W % c === 0).sort((a, b) => Math.abs(a - passo) - Math.abs(b - passo))[0];
      if (S && Math.abs(S - passo) <= S * 0.3 && W / S >= 2) {
        const sy = Math.floor(y0 / S) * S, h = Math.min(S, H - sy), tem = (cx) => { for (let y = sy; y < sy + h; y++) for (let x = cx; x < cx + S; x++) if (cheio(x, y)) return true; return false; };
        const quadros = []; let i = 0;
        while (i * S < W && !tem(i * S)) i++;
        for (; i * S < W && tem(i * S); i++) quadros.push(i * S);
        if (quadros.length >= 2) {
          let ux0 = S, uy0 = h, ux1 = 0, uy1 = 0; // caixa que cabe o desenho de todos os quadros
          for (const qx of quadros) for (let y = 0; y < h; y++) for (let x = 0; x < S; x++) if (cheio(qx + x, sy + y)) { ux0 = Math.min(ux0, x); uy0 = Math.min(uy0, y); ux1 = Math.max(ux1, x + 1); uy1 = Math.max(uy1, y + 1); }
          res = quadros.map((qx) => [qx + ux0, sy + uy0, ux1 - ux0, uy1 - uy0]);
        }
      }
    }
  }
  quadrosFolha.set(im, res); return res;
}
let tocandoGaleria = null;
function tocarNaGaleria(el) {
  pararGaleria();
  const p = miniaturas.get(el.dataset.caminho); if (!p) return;
  p.then((im) => {
    if (!el.matches(':hover')) return;
    const q = quadrosDaFolha(im); if (!q) return;
    const c = el.querySelector('canvas'), g = c.getContext('2d'); let i = 0;
    const passo = () => { const [x, y, w, h] = q[i++ % q.length]; g.clearRect(0, 0, c.width, c.height); g.drawImage(miniatura(im, x, y, w, h, c.width), 0, 0); };
    passo(); tocandoGaleria = { el, im, t: setInterval(passo, 125) };
  }).catch(() => {});
}
function pararGaleria() {
  if (!tocandoGaleria) return;
  const { el, im, t } = tocandoGaleria; clearInterval(t); tocandoGaleria = null;
  const c = el.querySelector('canvas'), g = c.getContext('2d'), [x, y, w, h] = primeiroDesenho(im);
  g.clearRect(0, 0, c.width, c.height); g.drawImage(miniatura(im, x, y, w, h, c.width), 0, 0);
}
const vigia = new IntersectionObserver((itens) => {
  for (const it of itens) {
    if (!it.isIntersecting) continue;
    vigia.unobserve(it.target);
    const caminho = it.target.dataset.caminho, g = it.target.querySelector('canvas').getContext('2d');
    if (!miniaturas.has(caminho)) miniaturas.set(caminho, imagemDoProjeto(projeto, caminho));
    miniaturas.get(caminho).then((im) => { const [sx, sy, w, h] = primeiroDesenho(im); g.drawImage(miniatura(im, sx, sy, w, h, g.canvas.width), 0, 0); it.target.title += `\n${im.width}×${im.height} px`; }).catch(() => {});
  }
});
let origemArtes = 'jogo', categoriaArtes = '', galeriaVista = false;
// Galeria de artes: ocupa o meio da tela; abre sozinha quando não há arte aberta.
function abrirGaleria() { galeriaVista = true; $('galeriaArtes').hidden = false; montarListaArtes(); $('buscaArtes').focus(); }
function fecharGaleria() { $('galeriaArtes').hidden = true; }
$('pxGaleria').onclick = () => abrirGaleria();
$('galFechar').onclick = () => fecharGaleria();
$('galNova').onclick = () => { fecharGaleria(); abrirModalNova(); };
$('galeriaArtes').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fecharGaleria(); } });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o' && !$('vistaPixel').hidden) { e.preventDefault(); abrirGaleria(); }
});
try { origemArtes = localStorage.getItem('editorpx:origemArtes') || 'jogo'; } catch {}
function montarListaArtes() {
  const lista = $('listaArtes'), busca = $('buscaArtes').value.trim().toLowerCase();
  lista.innerHTML = '';
  if (!projeto) { lista.innerHTML = '<p class="dica">Abra um projeto na aba Projeto.</p>'; $('trilhaArtes').textContent = ''; $('artesCats').innerHTML = ''; return; }
  const temPacote = projeto.pacote.length > 0;
  $('artesOrigem').hidden = !temPacote;
  if (!temPacote) origemArtes = 'jogo';
  document.querySelectorAll('#artesOrigem button').forEach((b) => b.classList.toggle('ativo', b.dataset.o === origemArtes));
  const imgs = origemArtes === 'pacote' ? projeto.imagensDoPacote() : origemArtes === 'todas' ? projeto.imagens() : projeto.imagensDoJogo();
  // Abas de categoria (com quantas artes cada uma tem).
  const conta = new Map();
  for (const a of imgs) { const c = projeto.categoriaDe(a.caminho); conta.set(c, (conta.get(c) || 0) + 1); }
  if (categoriaArtes && !conta.has(categoriaArtes)) categoriaArtes = '';
  const cats = $('artesCats'); cats.innerHTML = '';
  const nomesCat = [...conta.keys()].sort((a, b) => (a === 'Outras') - (b === 'Outras') || a.localeCompare(b, 'pt'));
  for (const c of ['', ...nomesCat]) {
    const b = document.createElement('button'); b.className = c === categoriaArtes ? 'ativo' : '';
    b.innerHTML = `${escHtml(c || 'Pastas')}<small>${c ? conta.get(c) : ''}</small>`;
    b.title = c ? `Mostrar só as artes de “${c}” (todas juntas, sem pastas)` : 'Navegar pelas pastas';
    b.onclick = () => { categoriaArtes = c; pasta = ''; montarListaArtes(); };
    cats.append(b);
  }
  let mostrar, pastas = [];
  if (busca) mostrar = imgs.filter((a) => a.caminho.toLowerCase().includes(busca) && (!categoriaArtes || projeto.categoriaDe(a.caminho) === categoriaArtes));
  else if (categoriaArtes) mostrar = imgs.filter((a) => projeto.categoriaDe(a.caminho) === categoriaArtes);
  else {
    mostrar = imgs.filter((a) => a.caminho.startsWith(pasta) && !a.caminho.slice(pasta.length).includes('/'));
    pastas = [...new Set(imgs.filter((a) => a.caminho.startsWith(pasta) && a.caminho.slice(pasta.length).includes('/')).map((a) => a.caminho.slice(pasta.length).split('/')[0]))].sort();
  }
  const trilha = $('trilhaArtes'); trilha.innerHTML = '';
  const ir = (p) => { pasta = p; montarListaArtes(); };
  if (!categoriaArtes && !busca) {
    const raiz = document.createElement('button'); raiz.textContent = projeto.nome; raiz.title = 'Voltar para o começo'; raiz.onclick = () => ir(''); trilha.append(raiz);
    let acum = '';
    for (const parte of pasta.split('/').filter(Boolean)) { acum += parte + '/'; const b = document.createElement('button'); b.textContent = parte; b.title = 'Voltar para esta pasta'; const alvo = acum; b.onclick = () => ir(alvo); trilha.append(' / ', b); }
  }
  const pl = document.createElement('div'); pl.className = 'pastas';
  for (const p of pastas) { const b = document.createElement('button'); b.textContent = '📁 ' + p; b.title = 'Abrir a pasta ' + p; b.onclick = () => ir(pasta + p + '/'); pl.append(b); }
  lista.append(pl);
  const grade = document.createElement('div'); grade.className = 'grade-assets'; lista.append(grade);
  const lado = +$('artesZoom').value || 64;
  for (const a of mostrar.slice(0, 1500)) {
    const d = document.createElement('div'); d.className = 'asset'; d.dataset.caminho = a.caminho;
    d.title = `${a.caminho}${projeto.doPacote(a.caminho) ? '\n(do pacote de artes)' : ''}\nClique para abrir e editar`;
    const [c] = canvasDe(lado, lado); d.append(c);
    const s = document.createElement('span'); s.textContent = a.caminho.split('/').pop().replace(/\.png$/i, ''); d.append(s);
    d.onclick = () => abrirArte(a.caminho);
    const usar = document.createElement('button'); usar.className = 'usar'; usar.textContent = '➕'; usar.title = 'Usar no jogo: pôr esta arte no jogo como inimigo novo ou decoração da loja';
    usar.onclick = (e) => { e.stopPropagation(); abrirUsarNoJogo(projeto, a.caminho); }; d.append(usar);
    d.onpointerenter = () => tocarNaGaleria(d); d.onpointerleave = () => { if (tocandoGaleria?.el === d) pararGaleria(); };
    grade.append(d); vigia.observe(d);
  }
  if (mostrar.length > 1500) grade.insertAdjacentHTML('beforeend', `<p class="dica">E mais ${mostrar.length - 1500}… use a busca ou uma categoria.</p>`);
  if (!mostrar.length && !pastas.length) grade.innerHTML = '<p class="dica">Nenhuma imagem PNG aqui.</p>';
}
document.querySelectorAll('#artesOrigem button').forEach((b) => b.onclick = () => {
  origemArtes = b.dataset.o; categoriaArtes = ''; pasta = '';
  try { localStorage.setItem('editorpx:origemArtes', origemArtes); } catch {}
  montarListaArtes();
});
$('artesZoom').oninput = () => { $('listaArtes').style.setProperty('--mini', $('artesZoom').value + 'px'); montarListaArtes(); };
$('buscaArtes').oninput = () => montarListaArtes();

// --- teclado
let espacoApertado = false;
window.addEventListener('keyup', (e) => { if (e.code === 'Space') espacoApertado = false; });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (!$('modalNova').hidden || !$('modalFechar').hidden)) { $('modalNova').hidden = true; $('modalFechar').hidden = true; return; }
  if (e.target.matches('input, select, textarea') || $('vistaPixel').hidden || !$('modalNova').hidden || !$('modalFechar').hidden) return;
  if (e.code === 'Space') { espacoApertado = true; e.preventDefault(); return; }
  const d = docAtivo(), k = e.key.toLowerCase(), ctrl = temCtrl(e);
  if (!d) return;
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); voltarPx(d, d.desfazer, d.refazer); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); voltarPx(d, d.refazer, d.desfazer); return; }
  if (ctrl && k === 'c') { e.preventDefault(); copiarPx(d, false); return; }
  if (ctrl && k === 'x') { e.preventDefault(); copiarPx(d, true); return; }
  if (ctrl && k === 'v') { e.preventDefault(); colarPx(d); return; }
  if (ctrl && k === 'a') { e.preventDefault(); selecionar(d, retPts(0, 0, d.w - 1, d.h - 1, true)); return; }
  if (ctrl && k === 's') { e.preventDefault(); salvarArte(e.shiftKey); return; }
  if (k === 'enter') { if (d.flut) { fixarFlut(d); px.esq = 'lapis'; montarFerramentasPixel(); montarOpcoesPixel(); } return; }
  if (k === 'escape') { if (d.flut) voltarPx(d, d.desfazer, d.refazer); else d.sel = null; return; }
  if (k === 'delete' || k === 'backspace') { if (d.sel) { guardarPx(d); recortarSel(d, true); atualizarCv(d); } return; }
  if (k === 'x' && !ctrl) { $('trocaCores').click(); return; }
  if (e.key === '[' || e.key === ']') { px.tamanho = clamp(px.tamanho + (e.key === ']' ? 1 : -1), 1, 16); montarOpcoesPixel(); toast(`Tamanho do pincel: ${px.tamanho}`); return; }
  if (!ctrl) { const f = FERR_PIXEL.find(([, , t]) => t.toLowerCase() === k); if (f) trocarFerramentaPixel(f[0], 0); }
});

// --- início
$('pxPrevia').onclick = () => abrirPrevia();
$('pxMuralha').onclick = () => abrirTesteMuralha();
export function iniciarPixel() {
  ligarPrevia({ docs: () => px.docs, ativo: docAtivo });
  montarFerramentasPixel(); montarOpcoesPixel(); definirCor(0, px.cor[0]); montarListaArtes();
  requestAnimationFrame(quadroPixel);
}
export function definirProjetoPixel(p) { projeto = p; window.dispatchEvent(new CustomEvent('projeto-pixel', { detail: p })); pasta = ''; miniaturas.clear(); montarListaArtes(); lerNotas().then(mostrarNota); if (!px.docs.length) abrirGaleria(); }
export const artesNaoSalvas = () => px.docs.some((d) => d.sujo);
export { montarCamadasPx };

// --- visualização: grade grande, modo ladrilho, guias
$('pxGradeTam').oninput = (e) => { px.gradeTam = Math.max(0, Math.floor(+e.target.value || 0)); mostrarVisSemCampo(); };
$('pxLadrilho').onchange = (e) => { px.ladrilho = e.target.checked; };
function novaGuia(eixo) { const d = docAtivo(); if (!d) return; d.guias ||= { v: [], h: [] }; d.guias[eixo].push(Math.round((eixo === 'v' ? d.w : d.h) / 2)); toast('Guia nova no meio. Arraste com Mover tela (H) ou segurando Espaço; para fora da arte apaga.'); }
$('pxGuiaV').onclick = () => novaGuia('v');
$('pxGuiaH').onclick = () => novaGuia('h');
$('pxGuiasLimpar').onclick = () => { const d = docAtivo(); if (d) d.guias = { v: [], h: [] }; };

// --- comandos (Ctrl+K)
const naPixel = () => !$('vistaPixel').hidden;
const comDoc = () => naPixel() && !!docAtivo();
registrar([
  ...FERR_PIXEL.map(([id, nome, t]) => ({ id: 'px.f.' + id, grupo: 'Pixel art', nome: `Ferramenta: ${nome}`, tecla: t, quando: naPixel, fazer: () => trocarFerramentaPixel(id, 0) })),
  { id: 'px.salvar', grupo: 'Pixel art', nome: 'Salvar arte', tecla: 'Ctrl+S', quando: comDoc, fazer: () => salvarArte() },
  { id: 'px.salvarComo', grupo: 'Pixel art', nome: 'Salvar como…', tecla: 'Ctrl+Shift+S', quando: comDoc, fazer: () => salvarArte(true) },
  { id: 'px.nova', grupo: 'Pixel art', nome: 'Nova arte…', quando: naPixel, fazer: () => abrirModalNova() },
  { id: 'px.previa', grupo: 'Pixel art', nome: 'Prévia ao vivo', quando: naPixel, fazer: () => abrirPrevia() },
  { id: 'px.muralha', grupo: 'Pixel art', nome: 'Testar muralha (encaixe automático, como a cerca)', quando: naPixel, fazer: () => abrirTesteMuralha() },
  { id: 'px.perfeito', grupo: 'Pixel art', nome: 'Ligar/desligar pixel-perfect no lápis', quando: naPixel, fazer: () => { px.perfeito = !px.perfeito; montarOpcoesPixel(); toast(`Pixel-perfect ${px.perfeito ? 'ligado' : 'desligado'}`); } },
  { id: 'px.simH', grupo: 'Pixel art', nome: 'Espelho esquerda ↔ direita', quando: naPixel, fazer: () => { px.sim.h = !px.sim.h; montarOpcoesPixel(); } },
  { id: 'px.simV', grupo: 'Pixel art', nome: 'Espelho cima ↕ baixo', quando: naPixel, fazer: () => { px.sim.v = !px.sim.v; montarOpcoesPixel(); } },
  { id: 'px.ladrilho', grupo: 'Pixel art', nome: 'Modo ladrilho (3×3)', quando: naPixel, fazer: () => { px.ladrilho = !px.ladrilho; $('pxLadrilho').checked = px.ladrilho; } },
  { id: 'px.guiaV', grupo: 'Pixel art', nome: 'Nova guia vertical', quando: comDoc, fazer: () => novaGuia('v') },
  { id: 'px.guiaH', grupo: 'Pixel art', nome: 'Nova guia horizontal', quando: comDoc, fazer: () => novaGuia('h') },
  { id: 'px.espelharH', grupo: 'Pixel art', nome: 'Espelhar a arte ↔', quando: comDoc, fazer: () => $('pxEspelharH').click() },
  { id: 'px.espelharV', grupo: 'Pixel art', nome: 'Espelhar a arte ↕', quando: comDoc, fazer: () => $('pxEspelharV').click() },
  { id: 'px.girar', grupo: 'Pixel art', nome: 'Girar 90°', quando: comDoc, fazer: () => $('pxGirar').click() },
  { id: 'px.escalar', grupo: 'Pixel art', nome: 'Redimensionar arte…', quando: comDoc, fazer: () => $('pxEscalar').click() },
  { id: 'px.trocaCores', grupo: 'Pixel art', nome: 'Trocar as duas cores', tecla: 'X', quando: naPixel, fazer: () => $('trocaCores').click() },
]);

// --- camadas (painel da direita)
function montarCamadasPx() {
  const box = $('pxCamadas'), d = docAtivo();
  if (!d) { box.innerHTML = '<p class="dica">Abra uma arte.</p>'; return; }
  box.innerHTML = '';
  [...d.camadas].map((c, i) => [c, i]).reverse().forEach(([c, i]) => {
    const l = document.createElement('div'); l.className = 'px-camada' + (i === d.ativa ? ' ativo' : '');
    const [mc, mg] = canvasDe(28, 28); mg.drawImage(miniatura(c.cv, 0, 0, d.w, d.h, 28), 0, 0); mc.className = 'mini';
    l.innerHTML = `<button class="olho ${c.visivel ? '' : 'fechado'}" title="Mostrar ou esconder">👁</button><span class="rot"></span><button class="trava ${c.travada ? 'ativo' : ''}" title="Travar (não pinta)">🔒</button>`;
    l.insertBefore(mc, l.querySelector('.rot')); l.querySelector('.rot').textContent = c.nome;
    l.onclick = () => { sincronizar(d); d.ativa = i; d.dados = c.dados; d.sel = null; montarCamadasPx(); atualizarPaleta(); };
    l.ondblclick = async () => { const n = await perguntar('Nome da camada:', c.nome); if (n) { c.nome = n; montarCamadasPx(); } };
    l.querySelector('.olho').onclick = (e) => { e.stopPropagation(); c.visivel = !c.visivel; atualizarCv(d, true); montarCamadasPx(); };
    l.querySelector('.trava').onclick = (e) => { e.stopPropagation(); c.travada = !c.travada; montarCamadasPx(); };
    box.append(l);
  });
  const c = d.camadas[d.ativa];
  $('pxOpacidade').value = Math.round(c.opacidade * 100); $('pxOpacidadeTxt').textContent = `${Math.round(c.opacidade * 100)}%`;
}
function opCamada(fn) { const d = docAtivo(); if (!d) return; if (d.flut) { guardarPx(d); fixarFlut(d); } guardarPx(d); sincronizar(d); fn(d); d.dados = d.camadas[d.ativa].dados; d.sel = null; atualizarCv(d, true); montarCamadasPx(); atualizarPaleta(); }
$('pxCamNova').onclick = () => opCamada((d) => { d.camadas.splice(d.ativa + 1, 0, camadaNova(d, `Camada ${d.camadas.length + 1}`)); d.ativa++; });
$('pxCamDup').onclick = () => opCamada((d) => { const c = d.camadas[d.ativa], n = Object.assign(camadaNova(d, c.nome + ' (cópia)', new Uint8ClampedArray(c.dados)), { opacidade: c.opacidade }); d.camadas.splice(d.ativa + 1, 0, n); d.ativa++; });
$('pxCamApagar').onclick = () => { const d = docAtivo(); if (!d || d.camadas.length < 2) { toast('A arte precisa de pelo menos uma camada.'); return; } opCamada((d_) => { d_.camadas.splice(d_.ativa, 1); d_.ativa = Math.max(0, d_.ativa - 1); }); };
$('pxCamSobe').onclick = () => opCamada((d) => { const i = d.ativa; if (i < d.camadas.length - 1) { [d.camadas[i], d.camadas[i + 1]] = [d.camadas[i + 1], d.camadas[i]]; d.ativa++; } });
$('pxCamDesce').onclick = () => opCamada((d) => { const i = d.ativa; if (i > 0) { [d.camadas[i], d.camadas[i - 1]] = [d.camadas[i - 1], d.camadas[i]]; d.ativa--; } });
$('pxCamJuntar').onclick = () => {
  const d = docAtivo(); if (!d || d.ativa === 0) { toast('Escolha uma camada que tenha outra embaixo.'); return; }
  opCamada((d_) => {
    const cima = d_.camadas[d_.ativa], baixo = d_.camadas[d_.ativa - 1];
    cima.g.putImageData(new ImageData(new Uint8ClampedArray(cima.dados), d_.w, d_.h), 0, 0);
    baixo.g.putImageData(new ImageData(new Uint8ClampedArray(baixo.dados), d_.w, d_.h), 0, 0);
    baixo.g.globalAlpha = cima.visivel ? cima.opacidade : 0; baixo.g.drawImage(cima.cv, 0, 0); baixo.g.globalAlpha = 1;
    baixo.dados = baixo.g.getImageData(0, 0, d_.w, d_.h).data;
    d_.camadas.splice(d_.ativa, 1); d_.ativa--;
  });
};
$('pxCamAchatar').onclick = () => { const d = docAtivo(); if (!d || d.camadas.length < 2) return; opCamada((d_) => { atualizarCv(d_, true); const n = camadaNova(d_, 'Camada 1', d_.g.getImageData(0, 0, d_.w, d_.h).data); d_.camadas = [n]; d_.ativa = 0; }); };
$('pxOpacidade').oninput = (e) => { const d = docAtivo(); if (!d) return; d.camadas[d.ativa].opacidade = +e.target.value / 100; $('pxOpacidadeTxt').textContent = `${e.target.value}%`; d.sujo = true; atualizarCv(d, true); };

// --- contorno e sombra automáticos (na camada ativa; com seleção, só dentro dela)
function contorno(d, cor, oito) {
  const o = new Uint8ClampedArray(d.dados), opaco = (x, y) => x >= 0 && y >= 0 && x < d.w && y < d.h && d.dados[(y * d.w + x) * 4 + 3] > 0;
  const viz = oito ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (opaco(x, y) || (d.sel && !d.sel.mask[y * d.w + x])) continue;
    if (viz.some(([a, b]) => opaco(x + a, y + b))) { const i = (y * d.w + x) * 4; o.set(cor, i); }
  }
  d.dados = o;
}
function sombra(d, cor, dx, dy) {
  const o = new Uint8ClampedArray(d.dados);
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    const sx = x - dx, sy = y - dy, i = (y * d.w + x) * 4;
    if (sx < 0 || sy < 0 || sx >= d.w || sy >= d.h || d.dados[i + 3] > 0 || (d.sel && !d.sel.mask[y * d.w + x])) continue;
    if (d.dados[(sy * d.w + sx) * 4 + 3] > 0) o.set(cor, i);
  }
  d.dados = o;
}
const corOuPadrao = (c, p) => (c[3] ? c : p);
$('pxContorno').onclick = () => { const d = docAtivo(); if (!d) return; guardarPx(d); contorno(d, corOuPadrao(px.cor[0], [34, 28, 40, 255]), $('pxContorno8').checked); atualizarCv(d); atualizarPaleta(); };
$('pxSombra').onclick = () => { const d = docAtivo(); if (!d) return; guardarPx(d); sombra(d, corOuPadrao(px.cor[1], [0, 0, 0, 110]), 1, 1); atualizarCv(d); atualizarPaleta(); };
$('pxComparar').onclick = () => { px.comparar = !px.comparar; $('pxComparar').classList.toggle('ativo', px.comparar); };

// --- paletas do jogo (editor/paletas.json: { "Nome": ["#rrggbb", …] })
let paletas = {}, paletaAtual = '';
const arqPaletas = () => (projeto && projeto.cfg.paletas) || 'editor/paletas.json';
const hexDe = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
const rgbDe = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
async function lerPaletas() {
  paletas = {}; paletaAtual = '';
  if (projeto && projeto.arquivos.some((a) => a.caminho === arqPaletas())) { try { paletas = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqPaletas()))) || {}; } catch { paletas = {}; } }
  paletaAtual = Object.keys(paletas)[0] || '';
  montarPaletaJogo();
}
function foraDaPaleta(d) {
  const lista = paletas[paletaAtual]; if (!d || !lista || !lista.length) return 0;
  const ok = new Set(lista.map((h) => h.toLowerCase())); let n = 0;
  for (let i = 0; i < d.dados.length; i += 4) if (d.dados[i + 3] && !ok.has(hexDe([d.dados[i], d.dados[i + 1], d.dados[i + 2]]))) n++;
  return n;
}
function montarPaletaJogo() {
  const sel = $('pxPaletaSel');
  sel.innerHTML = Object.keys(paletas).length ? Object.keys(paletas).map((n) => `<option ${n === paletaAtual ? 'selected' : ''}>${escHtml(n)}</option>`).join('') : '<option value="">(nenhuma ainda)</option>';
  const box = $('pxPaletaJogo'); box.innerHTML = '';
  for (const h of paletas[paletaAtual] || []) {
    const b = document.createElement('button'); b.style.background = h; b.title = `${h} · esquerdo: cor 1 · direito: cor 2 · Shift+clique: tirar`;
    b.onclick = (e) => { if (e.shiftKey) { paletas[paletaAtual] = paletas[paletaAtual].filter((x) => x !== h); montarPaletaJogo(); return; } definirCor(0, [...rgbDe(h), 255]); };
    b.oncontextmenu = (e) => { e.preventDefault(); definirCor(1, [...rgbDe(h), 255]); };
    box.append(b);
  }
  const n = foraDaPaleta(docAtivo());
  $('pxForaPaleta').textContent = paletas[paletaAtual]?.length ? (n ? `${n} pixel(s) fora da paleta` : 'Tudo dentro da paleta ✓') : '';
  $('pxAjustarPaleta').hidden = !n;
}
$('pxPaletaSel').onchange = (e) => { paletaAtual = e.target.value; montarPaletaJogo(); };
$('pxPaletaNova').onclick = async () => { const n = await perguntar('Nome da paleta nova:', 'Paleta do jogo'); if (!n) return; paletas[n] = paletas[n] || []; paletaAtual = n; montarPaletaJogo(); };
$('pxPaletaMais').onclick = () => { if (!paletaAtual) { $('pxPaletaNova').click(); if (!paletaAtual) return; } const h = hexDe(px.cor[0]); if (!paletas[paletaAtual].includes(h)) paletas[paletaAtual].push(h); montarPaletaJogo(); };
$('pxPaletaDaArte').onclick = () => {
  const d = docAtivo(); if (!d) return; if (!paletaAtual) { $('pxPaletaNova').click(); if (!paletaAtual) return; }
  const l = paletas[paletaAtual];
  for (let i = 0; i < d.dados.length && l.length < 256; i += 4) if (d.dados[i + 3]) { const h = hexDe([d.dados[i], d.dados[i + 1], d.dados[i + 2]]); if (!l.includes(h)) l.push(h); }
  montarPaletaJogo();
};
$('pxPaletaSalvar').onclick = async () => {
  if (!projeto?.fonte.podeGravar) { toast('Só leitura: coloque um token na aba Projeto.'); return; }
  try {
    await projeto.fonte.gravar(arqPaletas(), JSON.stringify(paletas, null, 1) + '\n', 'Editor: paletas do jogo');
    if (!projeto.arquivos.some((a) => a.caminho === arqPaletas())) projeto.arquivos.push({ caminho: arqPaletas(), tamanho: 0 });
    toast('Paletas salvas.');
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
};
$('pxAjustarPaleta').onclick = () => {
  const d = docAtivo(), l = (paletas[paletaAtual] || []).map(rgbDe); if (!d || !l.length) return;
  guardarPx(d);
  for (let i = 0; i < d.dados.length; i += 4) {
    if (!d.dados[i + 3]) continue;
    let m = l[0], md = Infinity;
    for (const c of l) { const dd = (c[0] - d.dados[i]) ** 2 * 0.3 + (c[1] - d.dados[i + 1]) ** 2 * 0.59 + (c[2] - d.dados[i + 2]) ** 2 * 0.11; if (dd < md) { md = dd; m = c; } }
    d.dados[i] = m[0]; d.dados[i + 1] = m[1]; d.dados[i + 2] = m[2];
  }
  atualizarCv(d); atualizarPaleta(); montarPaletaJogo();
};
setInterval(() => { if (!$('vistaPixel').hidden && paletas[paletaAtual]?.length) { const n = foraDaPaleta(docAtivo()); $('pxForaPaleta').textContent = n ? `${n} pixel(s) fora da paleta` : 'Tudo dentro da paleta ✓'; $('pxAjustarPaleta').hidden = !n; } }, 1500);
window.addEventListener('projeto-pixel', () => lerPaletas());

registrar([
  { id: 'px.camNova', grupo: 'Pixel art', nome: 'Nova camada', tecla: 'Ctrl+Shift+N', quando: comDoc, fazer: () => $('pxCamNova').click() },
  { id: 'px.camDup', grupo: 'Pixel art', nome: 'Duplicar camada', quando: comDoc, fazer: () => $('pxCamDup').click() },
  { id: 'px.camJuntar', grupo: 'Pixel art', nome: 'Juntar com a camada de baixo', tecla: 'Ctrl+E', quando: comDoc, fazer: () => $('pxCamJuntar').click() },
  { id: 'px.camAchatar', grupo: 'Pixel art', nome: 'Achatar todas as camadas', quando: comDoc, fazer: () => $('pxCamAchatar').click() },
  { id: 'px.contorno', grupo: 'Pixel art', nome: 'Contorno automático (cor 1)', quando: comDoc, fazer: () => $('pxContorno').click() },
  { id: 'px.sombra', grupo: 'Pixel art', nome: 'Sombra automática ↘ (cor 2)', quando: comDoc, fazer: () => $('pxSombra').click() },
  { id: 'px.comparar', grupo: 'Pixel art', nome: 'Antes e depois', quando: comDoc, fazer: () => $('pxComparar').click() },
  { id: 'px.ajustarPaleta', grupo: 'Pixel art', nome: 'Ajustar a arte à paleta do jogo', quando: comDoc, fazer: () => $('pxAjustarPaleta').click() },
]);
window.addEventListener('keydown', (e) => {
  if ($('vistaPixel').hidden || e.target.matches('input, select, textarea') || !docAtivo()) return;
  const k = e.key.toLowerCase();
  if (temCtrl(e) && e.shiftKey && k === 'n') { e.preventDefault(); $('pxCamNova').click(); }
  else if (temCtrl(e) && !e.shiftKey && k === 'e') { e.preventDefault(); $('pxCamJuntar').click(); }
});

// --- sombrear pela paleta: esquerdo clareia, direito escurece (a cor mais perto, do mesmo tom, na paleta do jogo
// ou nas cores da arte)
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgbDeHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function coresParaSombrear(d) {
  const lista = (paletas[paletaAtual] || []).map(rgbDe);
  if (lista.length) return lista;
  const vistas = new Map();
  for (let i = 0; i < d.dados.length && vistas.size < 256; i += 4) if (d.dados[i + 3]) vistas.set(`${d.dados[i]},${d.dados[i + 1]},${d.dados[i + 2]}`, [d.dados[i], d.dados[i + 1], d.dados[i + 2]]);
  return [...vistas.values()];
}
function proximaCor(c, lista, clarear) {
  const [h, s, l] = hsl(c); let melhor = null, md = Infinity;
  for (const o of lista) {
    const [h2, s2, l2] = hsl(o), dl = l2 - l;
    if (clarear ? dl <= 0.01 : dl >= -0.01) continue;
    const dh = Math.min(Math.abs(h - h2), 360 - Math.abs(h - h2));
    if (dh > 40 && s > 0.12 && s2 > 0.12) continue;
    const custo = Math.abs(dl) + dh / 360;
    if (custo < md) { md = custo; melhor = o; }
  }
  return melhor;
}
function sombrearPonto(d, a, x, y) {
  for (const [sx, sy] of pontosSim(d, x, y)) {
    const [wx, wy] = dobra(d, sx, sy); if (wx < 0 || wy < 0 || wx >= d.w || wy >= d.h) continue;
    const k = wy * d.w + wx; if (a.feitos.has(k)) continue; a.feitos.add(k);
    const c = pegar(d, wx, wy); if (!c[3]) continue;
    a.lista ||= coresParaSombrear(d);
    const n = proximaCor(c, a.lista, a.botao === 0);
    if (n) pintarPx(d, wx, wy, [...n, c[3]]);
  }
}
// --- pincel feito da seleção (carimbo)
function pilhaVolta(d) { d.desfazer.pop(); }
function carimbar(d, x, y) {
  const c = px.carimbo, ox = x - Math.floor(c.w / 2), oy = y - Math.floor(c.h / 2);
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) { const k = (j * c.w + i) * 4; if (c.dados[k + 3]) pintarSim(d, ox + i, oy + j, [c.dados[k], c.dados[k + 1], c.dados[k + 2], c.dados[k + 3]]); }
}
function selecaoViraPincel() {
  const d = docAtivo(); if (!d) return;
  if (!d.sel && !d.flut) { toast('Faça uma seleção primeiro (M, J ou U).'); return; }
  const img = d.flut ? { w: d.flut.w, h: d.flut.h, dados: new Uint8ClampedArray(d.flut.dados) } : recortarSel(d, false);
  px.carimbo = { w: img.w, h: img.h, dados: img.dados };
  px.esq = 'carimbo'; montarFerramentasPixel(); montarOpcoesPixel();
  toast(`Pincel da seleção: ${img.w}×${img.h}. Clique ou arraste para carimbar (vale em qualquer arte aberta).`);
}
$('pxCarimbo').onclick = selecaoViraPincel;

// --- animação: a arte é uma folha de sprites dividida em quadros (largura × altura); a ordem é por linhas
const arqAnims = () => (projeto && projeto.cfg.animacoes) || 'editor/animacoes.json';
let anims = null;
async function lerAnims() { anims = {}; if (projeto && projeto.arquivos.some((a) => a.caminho === arqAnims())) { try { anims = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqAnims()))) || {}; } catch { anims = {}; } } }
window.addEventListener('projeto-pixel', () => lerAnims());
// n: quantos quadros a folha tem (os últimos da grade podem estar vazios); linha: tocar só uma linha da folha
// (folhas costumam ter uma animação por linha: parado, andar, atacar…).
function gradeAnim(d) {
  const a = d.anim, cols = Math.max(1, Math.floor(d.w / a.qw)), linhas = Math.max(1, Math.floor(d.h / a.qh));
  const n = a.n ? Math.min(a.n, cols * linhas) : cols * linhas;
  const todos = [...Array(n).keys()], lista = a.linha != null && a.linha < linhas ? todos.filter((k) => Math.floor(k / cols) === a.linha) : todos;
  return { cols, linhas, n, lista, pos: (k) => [(k % cols) * a.qw, Math.floor(k / cols) * a.qh] };
}
function ligarAnim(d, cfg) {
  const quadrado = d.w > d.h && d.w % d.h === 0;
  d.anim = Object.assign({ qw: quadrado ? d.h : d.w, qh: d.h, fps: 8, atual: 0, onion: true }, cfg || {});
  montarAnim();
}
function tintado(d, k, cor) {
  const a = d.anim, [x, y] = gradeAnim(d).pos(k), [c, g] = canvasDe(a.qw, a.qh);
  g.drawImage(d.cv, x, y, a.qw, a.qh, 0, 0, a.qw, a.qh); g.globalCompositeOperation = 'source-atop'; g.fillStyle = cor; g.fillRect(0, 0, a.qw, a.qh);
  return c;
}
function desenharAnimNaTela(g, d, p1) {
  const a = d.anim, gr = gradeAnim(d), [x, y] = gr.pos(a.atual);
  g.fillStyle = 'rgba(14,15,19,0.55)'; // os outros quadros ficam apagados
  for (let k = 0; k < gr.n; k++) if (k !== a.atual) { const [qx, qy] = gr.pos(k); g.fillRect(qx, qy, a.qw, a.qh); }
  if (a.onion) {
    g.globalAlpha = 0.35;
    if (a.atual > 0) g.drawImage(tintado(d, a.atual - 1, 'rgba(229,83,75,0.65)'), x, y);
    if (a.atual < gr.n - 1) g.drawImage(tintado(d, a.atual + 1, 'rgba(74,163,255,0.65)'), x, y);
    g.globalAlpha = 1; g.drawImage(d.cv, x, y, a.qw, a.qh, x, y, a.qw, a.qh);
  }
  g.strokeStyle = 'rgba(242,179,61,0.9)'; g.lineWidth = 2 * p1; g.strokeRect(x, y, a.qw, a.qh);
  g.strokeStyle = 'rgba(242,179,61,0.25)'; g.lineWidth = p1;
  for (let k = 0; k < gr.n; k++) { const [qx, qy] = gr.pos(k); g.strokeRect(qx, qy, a.qw, a.qh); }
}
function irQuadro(k) {
  const d = docAtivo(); if (!d?.anim) return;
  const n = gradeAnim(d).n; d.anim.atual = ((k % n) + n) % n;
  const lista = gradeAnim(d).lista; if (!lista.includes(d.anim.atual)) d.anim.atual = lista[0] ?? 0;
  const [x, y] = gradeAnim(d).pos(d.anim.atual), r = cvX.getBoundingClientRect();
  // a câmera mostra o quadro escolhido
  d.cam.x = x + d.anim.qw / 2 - r.width / 2 / d.cam.z; d.cam.y = y + d.anim.qh / 2 - r.height / 2 / d.cam.z;
  montarAnim();
}
// Mudar quadros: refaz a folha com a lista nova (índices dos quadros antigos; -1 = vazio), em todas as camadas.
function opQuadros(fn) {
  const d = docAtivo(); if (!d?.anim) return;
  const a = d.anim, gr0 = gradeAnim(d), ordem = fn([...Array(gr0.n).keys()]);
  if (!ordem.length) { toast('A animação precisa de pelo menos um quadro.'); return; }
  if (a.linha != null && gr0.linhas > 1) { toast('Para mudar a ordem ou a quantidade de quadros, escolha “Linha: todas”.'); return; }
  const cols = Math.min(gr0.cols, Math.max(1, ordem.length)), linhas = Math.ceil(ordem.length / cols);
  transformar(d, () => {
    const w = cols * a.qw, h = linhas * a.qh, o = new Uint8ClampedArray(w * h * 4);
    ordem.forEach((k, i) => {
      if (k < 0) return;
      const [sx, sy] = gr0.pos(k), dx = (i % cols) * a.qw, dy = Math.floor(i / cols) * a.qh;
      for (let y = 0; y < a.qh; y++) for (let x = 0; x < a.qw; x++) { const si = ((sy + y) * d.w + sx + x) * 4, di = ((dy + y) * w + dx + x) * 4; for (let c = 0; c < 4; c++) o[di + c] = d.dados[si + c]; }
    });
    d.dados = o; d.w = w; d.h = h;
  });
  a.n = ordem.length;
  montarAnim();
}
let tocando = 0, ultimoQuadro = 0;
function montarAnim() {
  const d = docAtivo(), box = $('pxAnim');
  $('pxAnimLigar').checked = !!d?.anim; box.hidden = !d?.anim;
  if (!d?.anim) return;
  const a = d.anim, gr = gradeAnim(d);
  for (const [id, v] of [['pxQw', a.qw], ['pxQh', a.qh], ['pxFps', a.fps]]) if (document.activeElement !== $(id)) $(id).value = v;
  $('pxOnion').checked = a.onion;
  $('pxQuadroInfo').textContent = `Quadro ${gr.lista.indexOf(a.atual) + 1} de ${gr.lista.length}`;
  const sl = $('pxLinha'); sl.hidden = gr.linhas < 2;
  sl.innerHTML = '<option value="">Linha: todas</option>' + [...Array(gr.linhas).keys()].map((i) => `<option value="${i}">Linha ${i + 1}</option>`).join('');
  sl.value = a.linha ?? '';
  const fita = $('pxQuadros'); fita.innerHTML = '';
  for (const k of gr.lista) {
    const [x, y] = gr.pos(k), b = document.createElement('button'); b.className = 'quadro' + (k === a.atual ? ' ativo' : ''); b.title = `Quadro ${k + 1}`;
    const [c] = canvasDe(36, 36); c.getContext('2d').drawImage(miniatura(d.cv, x, y, a.qw, a.qh, 36), 0, 0); b.append(c);
    const n = document.createElement('span'); n.textContent = k + 1; b.append(n);
    b.onclick = () => irQuadro(k); fita.append(b);
  }
  fita.querySelector('.ativo')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function animarPrevia(t) {
  requestAnimationFrame(animarPrevia);
  const d = docAtivo(); if (!d?.anim || $('vistaPixel').hidden) return;
  const a = d.anim, gr = gradeAnim(d), c = $('pxAnimPrevia'), g = c.getContext('2d');
  let k = a.atual;
  if (tocando) { const l = gr.lista; if (t - ultimoQuadro > 1000 / Math.max(1, a.fps)) { ultimoQuadro = t; tocando = tocando % l.length + 1; } k = l[(tocando - 1) % l.length]; }
  const [x, y] = gr.pos(k), z = Math.max(1, Math.floor(Math.min(c.width / a.qw, c.height / a.qh)));
  g.imageSmoothingEnabled = false; pintarFundo(g, 0, 0, c.width, c.height, 1); chaveFundo = '';
  g.drawImage(d.cv, x, y, a.qw, a.qh, Math.round((c.width - a.qw * z) / 2), Math.round((c.height - a.qh * z) / 2), a.qw * z, a.qh * z);
}
requestAnimationFrame(animarPrevia);
$('pxAnimLigar').onchange = (e) => { const d = docAtivo(); if (!d) { e.target.checked = false; return; } if (e.target.checked) ligarAnim(d, d.origem && anims?.[d.origem]); else { d.anim = null; montarAnim(); } };
$('pxQw').onchange = $('pxQh').onchange = () => { const d = docAtivo(); if (!d?.anim) return; d.anim.qw = clamp(+$('pxQw').value || d.w, 1, d.w); d.anim.qh = clamp(+$('pxQh').value || d.h, 1, d.h); d.anim.atual = 0; montarAnim(); };
$('pxFps').oninput = () => { const d = docAtivo(); if (d?.anim) d.anim.fps = clamp(+$('pxFps').value || 8, 1, 60); };
$('pxOnion').onchange = (e) => { const d = docAtivo(); if (d?.anim) d.anim.onion = e.target.checked; };
function passoQuadro(p) { const d = docAtivo(); if (!d?.anim) return; const l = gradeAnim(d).lista, i = l.indexOf(d.anim.atual); irQuadro(l[((i + p) % l.length + l.length) % l.length]); }
$('pxQAnt').onclick = () => passoQuadro(-1);
$('pxQProx').onclick = () => passoQuadro(1);
$('pxLinha').onchange = (e) => { const d = docAtivo(); if (!d?.anim) return; d.anim.linha = e.target.value === '' ? null : +e.target.value; irQuadro(gradeAnim(d).lista[0] ?? 0); };
$('pxTocar').onclick = () => { tocando = tocando ? 0 : 1; $('pxTocar').textContent = tocando ? '■ Parar' : '▶ Tocar'; };
$('pxQDup').onclick = () => { const k = docAtivo()?.anim?.atual ?? 0; opQuadros((l) => { l.splice(k + 1, 0, k); return l; }); irQuadro(k + 1); };
$('pxQNovo').onclick = () => { const k = docAtivo()?.anim?.atual ?? 0; opQuadros((l) => { l.splice(k + 1, 0, -1); return l; }); irQuadro(k + 1); };
$('pxQApagar').onclick = () => { const k = docAtivo()?.anim?.atual ?? 0; opQuadros((l) => { l.splice(k, 1); return l; }); irQuadro(Math.max(0, k - 1)); };
$('pxQEsq').onclick = () => { const k = docAtivo()?.anim?.atual ?? 0; if (k < 1) return; opQuadros((l) => { [l[k - 1], l[k]] = [l[k], l[k - 1]]; return l; }); irQuadro(k - 1); };
$('pxQDir').onclick = () => { const d = docAtivo(), k = d?.anim?.atual ?? 0; if (!d || k >= gradeAnim(d).n - 1) return; opQuadros((l) => { [l[k + 1], l[k]] = [l[k], l[k + 1]]; return l; }); irQuadro(k + 1); };
$('pxAnimSalvar').onclick = async () => {
  const d = docAtivo(); if (!d?.anim || !d.origem) { toast('Salve a arte primeiro.'); return; }
  await lerAnims(); anims[d.origem] = { qw: d.anim.qw, qh: d.anim.qh, fps: d.anim.fps, ...(d.anim.n ? { n: d.anim.n } : {}) };
  try { await projeto.fonte.gravar(arqAnims(), JSON.stringify(anims, null, 1) + '\n', `Editor: animação de ${d.origem}`); if (!projeto.arquivos.some((a) => a.caminho === arqAnims())) projeto.arquivos.push({ caminho: arqAnims(), tamanho: 0 }); toast('Quadros e velocidade guardados.'); } catch (e) { toast('Não deu para salvar: ' + e.message); }
};
setInterval(() => { const d = docAtivo(); if (d?.anim && !$('vistaPixel').hidden && d.mudou !== d.anim.vistoMudou) { d.anim.vistoMudou = d.mudou; montarAnim(); } }, 700);

// --- ajustar cores: matiz, saturação e brilho (na arte, na seleção ou em várias artes de uma vez)
let ajuste = null; // { d, original }
function ajustarDados(dados, mask, dh, ds, dl) {
  for (let i = 0, p = 0; i < dados.length; i += 4, p++) {
    if (!dados[i + 3] || (mask && !mask[p])) continue;
    const [h, s, l] = hsl([dados[i], dados[i + 1], dados[i + 2]]);
    const s2 = ds >= 0 ? s + (1 - s) * ds : s * (1 + ds), l2 = dl >= 0 ? l + (1 - l) * dl : l * (1 + dl);
    const [r, g, b] = rgbDeHsl(h + dh, s2, l2); dados[i] = r; dados[i + 1] = g; dados[i + 2] = b;
  }
}
const valoresAjuste = () => [+$('cjMatiz').value, +$('cjSat').value / 100, +$('cjBrilho').value / 100];
function previaAjuste() {
  if (!ajuste) return;
  const { d } = ajuste, [dh, ds, dl] = valoresAjuste();
  $('cjMatizTxt').textContent = `${dh}°`; $('cjSatTxt').textContent = `${Math.round(ds * 100)}`; $('cjBrilhoTxt').textContent = `${Math.round(dl * 100)}`;
  d.dados = new Uint8ClampedArray(ajuste.original); ajustarDados(d.dados, d.sel?.mask, dh, ds, dl); atualizarCv(d);
}
function abrirAjuste() {
  const d = docAtivo(); if (!d) { toast('Abra uma arte.'); return; }
  guardarPx(d); ajuste = { d, original: new Uint8ClampedArray(d.dados) };
  for (const id of ['cjMatiz', 'cjSat', 'cjBrilho']) $(id).value = 0;
  $('cjFiltro').value = d.origem ? d.origem.slice(0, d.origem.lastIndexOf('/') + 1) : ''; contarVarias();
  $('modalCores').hidden = false; previaAjuste();
}
function contarVarias() {
  const f = $('cjFiltro').value.trim().toLowerCase();
  const lista = projeto ? projeto.imagens().map((a) => a.caminho).filter((c) => f && c.toLowerCase().includes(f)) : [];
  $('cjConta').textContent = f ? `${lista.length} arte(s)` : '';
  return lista;
}
for (const id of ['cjMatiz', 'cjSat', 'cjBrilho']) $(id).oninput = previaAjuste;
$('cjFiltro').oninput = contarVarias;
$('cjCancelar').onclick = () => { if (ajuste) { ajuste.d.dados = ajuste.original; atualizarCv(ajuste.d); ajuste.d.desfazer.pop(); } ajuste = null; $('modalCores').hidden = true; };
$('cjOk').onclick = async () => {
  if (!ajuste) return;
  const [dh, ds, dl] = valoresAjuste(), varias = $('cjOnde').value === 'varias';
  $('modalCores').hidden = true;
  if (!varias) { atualizarPaleta(); ajuste = null; return; }
  // várias artes: a aberta volta como estava; cada arte da lista é ajustada e gravada (por cima ou como cópia)
  ajuste.d.dados = ajuste.original; atualizarCv(ajuste.d); ajuste.d.desfazer.pop(); ajuste = null;
  if (!projeto?.fonte.podeGravar) { toast('Só leitura: coloque um token na aba Projeto.'); return; }
  const lista = contarVarias(), sufixo = $('cjSufixo').value.trim();
  if (!lista.length || !await confirmar(`Ajustar ${lista.length} arte(s) ${sufixo ? `e salvar como cópias com “${sufixo}”` : 'e gravar por cima'}?`)) return;
  let n = 0;
  for (const c of lista) {
    try {
      const im = await imagemDoProjeto(projeto, c), [cv, g] = canvasDe(im.width, im.height); g.drawImage(im, 0, 0);
      const id = g.getImageData(0, 0, im.width, im.height); ajustarDados(id.data, null, dh, ds, dl); g.putImageData(id, 0, 0);
      const destino = sufixo ? c.replace(/\.png$/i, `${sufixo}.png`) : c, blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
      await projeto.fonte.gravar(destino, new Uint8Array(await blob.arrayBuffer()), `Editor: cores ajustadas em ${destino}`);
      const url = cv.toDataURL('image/png'); alterados.set(destino, url); miniaturas.delete(destino);
      if (!projeto.arquivos.some((a) => a.caminho === destino)) projeto.arquivos.push({ caminho: destino, tamanho: blob.size });
      window.dispatchEvent(new CustomEvent('arte-salva', { detail: { caminho: destino, url } }));
      toast(`Ajustando… ${++n}/${lista.length}`);
    } catch (e) { toast(`Não deu em ${c}: ${e.message}`); }
  }
  montarListaArtes(); toast(`Pronto: ${n} arte(s) ajustada(s).`);
};
$('pxAjustarCores').onclick = abrirAjuste;

registrar([
  { id: 'px.carimbo', grupo: 'Pixel art', nome: 'Seleção vira pincel', tecla: 'Ctrl+B', quando: comDoc, fazer: selecaoViraPincel },
  { id: 'px.ajustarCores', grupo: 'Pixel art', nome: 'Ajustar cores (matiz, saturação, brilho)…', tecla: 'Ctrl+U', quando: comDoc, fazer: abrirAjuste },
  { id: 'px.anim', grupo: 'Pixel art', nome: 'Animação: ligar/desligar (folha de sprites)', quando: comDoc, fazer: () => { $('pxAnimLigar').click(); } },
  { id: 'px.tocar', grupo: 'Pixel art', nome: 'Animação: tocar/parar', quando: () => comDoc() && !!docAtivo().anim, fazer: () => $('pxTocar').click() },
  { id: 'px.qAnt', grupo: 'Pixel art', nome: 'Animação: quadro anterior', tecla: ',', quando: () => comDoc() && !!docAtivo().anim, fazer: () => $('pxQAnt').click() },
  { id: 'px.qProx', grupo: 'Pixel art', nome: 'Animação: próximo quadro', tecla: '.', quando: () => comDoc() && !!docAtivo().anim, fazer: () => $('pxQProx').click() },
  { id: 'px.qDup', grupo: 'Pixel art', nome: 'Animação: duplicar quadro', quando: () => comDoc() && !!docAtivo().anim, fazer: () => $('pxQDup').click() },
]);
window.addEventListener('keydown', (e) => {
  if ($('vistaPixel').hidden || e.target.matches('input, select, textarea') || !docAtivo()) return;
  const k = e.key.toLowerCase();
  if (temCtrl(e) && k === 'b') { e.preventDefault(); selecaoViraPincel(); }
  else if (temCtrl(e) && k === 'u') { e.preventDefault(); abrirAjuste(); }
  else if (!temCtrl(e) && docAtivo().anim && (e.key === ',' || e.key === '.')) { e.preventDefault(); passoQuadro(e.key === '.' ? 1 : -1); }
});

// --- versões anteriores da arte (abre numa aba nova; salvar faz ela voltar a valer)
$('pxVersoes').onclick = () => {
  const d = docAtivo(); if (!d?.origem) { toast('Esta arte ainda não foi salva.'); return; }
  abrirVersoes(d.origem, async (bytes, quando) => {
    const im = await imagemDeBytes(bytes), n = novoDoc(d.origem, `${d.nome} (${quando})`, im);
    n.sujo = true; px.docs.push(n); px.ativo = n.id; montarDocs(); centralizarDoc(n); atualizarPaleta(); montarCamadasPx(); montarAnim();
    toast('Versão antiga aberta numa aba. Salve para ela voltar a valer no jogo.');
  }, true);
};
registrar([{ id: 'px.versoes', grupo: 'Pixel art', nome: 'Versões anteriores desta arte…', quando: comDoc, fazer: () => $('pxVersoes').click() }]);

// --- varinha mágica e laço
function juntarSel(d, mask, modo) {
  if (modo && d.sel) { const m0 = d.sel.mask; for (let i = 0; i < mask.length; i++) mask[i] = modo > 0 ? (m0[i] || mask[i]) : (m0[i] && !mask[i] ? 1 : 0); }
  const pts = []; for (let i = 0; i < mask.length; i++) if (mask[i]) pts.push([i % d.w, Math.floor(i / d.w)]);
  selecionar(d, pts);
}
function varinha(d, x, y, global, modo) {
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  const alvo = pegar(d, x, y), mask = new Uint8Array(d.w * d.h);
  const igual = (i) => d.dados[i * 4] === alvo[0] && d.dados[i * 4 + 1] === alvo[1] && d.dados[i * 4 + 2] === alvo[2] && d.dados[i * 4 + 3] === alvo[3];
  if (global) { for (let i = 0; i < mask.length; i++) if (igual(i)) mask[i] = 1; }
  else {
    const pilha = [y * d.w + x];
    while (pilha.length) { const i = pilha.pop(); if (mask[i] || !igual(i)) continue; mask[i] = 1; const cx = i % d.w; if (cx > 0) pilha.push(i - 1); if (cx < d.w - 1) pilha.push(i + 1); if (i >= d.w) pilha.push(i - d.w); if (i < d.w * (d.h - 1)) pilha.push(i + d.w); }
  }
  juntarSel(d, mask, modo);
}
function selecionarPoligono(d, pts, modo) {
  const mask = new Uint8Array(d.w * d.h), n = pts.length;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    const px_ = x + 0.5, py = y + 0.5; let dentro = false;
    for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px_ < ((xj - xi) * (py - yi)) / (yj - yi) + xi) dentro = !dentro; }
    if (dentro) mask[y * d.w + x] = 1;
  }
  juntarSel(d, mask, modo);
}
// --- pontilhado e degradê (com a matriz de Bayer 4×4, o jeito de fazer meio-tom em pixel art)
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const noPadrao = (x, y) => { const v = BAYER[(y & 3) * 4 + (x & 3)]; return px.padrao === 'ralo' ? v < 4 : px.padrao === 'cheio' ? v < 12 : px.padrao === 'linhas' ? (y & 1) === 0 : ((x + y) & 1) === 0; };
function pontilhar(d, x, y, c) {
  const t = Math.max(1, px.tamanho), r = Math.floor((t - 1) / 2);
  for (let j = -r; j < t - r; j++) for (let i = -r; i < t - r; i++) for (const [sx, sy] of pontosSim(d, x + i, y + j)) { const [wx, wy] = dobra(d, sx, sy); if (noPadrao(wx, wy)) pintarPx(d, sx, sy, c); }
}
function degrade(d, x0, y0, x1, y1) {
  let mask = d.sel ? d.sel.mask : null;
  if (!mask) { // sem seleção: a área ligada da mesma cor do ponto de partida
    mask = new Uint8Array(d.w * d.h); const alvo = pegar(d, clamp(x0, 0, d.w - 1), clamp(y0, 0, d.h - 1)), pilha = [clamp(y0, 0, d.h - 1) * d.w + clamp(x0, 0, d.w - 1)];
    const igual = (i) => d.dados[i * 4] === alvo[0] && d.dados[i * 4 + 1] === alvo[1] && d.dados[i * 4 + 2] === alvo[2] && d.dados[i * 4 + 3] === alvo[3];
    while (pilha.length) { const i = pilha.pop(); if (mask[i] || !igual(i)) continue; mask[i] = 1; const cx = i % d.w; if (cx > 0) pilha.push(i - 1); if (cx < d.w - 1) pilha.push(i + 1); if (i >= d.w) pilha.push(i - d.w); if (i < d.w * (d.h - 1)) pilha.push(i + d.w); }
  }
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, c1 = px.cor[0], c2 = px.cor[1];
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (!mask[y * d.w + x]) continue;
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / L, 0, 1), limiar = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    const c = t > limiar ? c2 : c1, i = (y * d.w + x) * 4;
    if (d.camadas[d.ativa].travada) return;
    d.dados[i] = c[0]; d.dados[i + 1] = c[1]; d.dados[i + 2] = c[2]; d.dados[i + 3] = c[3];
  }
}

// --- girar em qualquer ângulo sem borrar (RotSprite: aumenta 8× com Scale2x, gira e volta ao tamanho)
function scale2x(src, w, h) {
  const o = new Uint32Array(w * h * 4), W = w * 2, at = (x, y) => src[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
    let e0 = P, e1 = P, e2 = P, e3 = P;
    if (A !== D && C !== B) { if (C === A) e0 = C; if (A === B) e1 = B; if (C === D) e2 = C; if (D === B) e3 = B; }
    o[y * 2 * W + x * 2] = e0; o[y * 2 * W + x * 2 + 1] = e1; o[(y * 2 + 1) * W + x * 2] = e2; o[(y * 2 + 1) * W + x * 2 + 1] = e3;
  }
  return o;
}
function rotsprite(dados, w, h, graus) {
  let src = new Uint32Array(new Uint8ClampedArray(dados).buffer), sw = w, sh = h;
  for (let k = 0; k < 3; k++) { src = scale2x(src, sw, sh); sw *= 2; sh *= 2; }
  const a = -graus * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), o = new Uint32Array(w * h), cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rx = x + 0.5 - cx, ry = y + 0.5 - cy, ox = (rx * cs - ry * sn + cx) * 8, oy = (rx * sn + ry * cs + cy) * 8;
    const ix = Math.floor(ox), iy = Math.floor(oy);
    if (ix >= 0 && iy >= 0 && ix < sw && iy < sh) o[y * w + x] = src[iy * sw + ix];
  }
  return new Uint8ClampedArray(o.buffer);
}
function girarAngulo(graus) {
  const d = docAtivo(); if (!d || !graus) return;
  if (d.sel || d.flut) { // a seleção gira e fica solta (Mover para ajustar, Enter fixa)
    if (!d.flut) { guardarPx(d); const img = recortarSel(d, true); iniciarFlut(d, img, img.x, img.y); d.sel = null; }
    const f = d.flut, lado = Math.ceil(Math.hypot(f.w, f.h)), ox = Math.floor((lado - f.w) / 2), oy = Math.floor((lado - f.h) / 2);
    const big = new Uint8ClampedArray(lado * lado * 4);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) for (let k = 0; k < 4; k++) big[((y + oy) * lado + x + ox) * 4 + k] = f.dados[(y * f.w + x) * 4 + k];
    f.dados = rotsprite(big, lado, lado, graus); f.x -= ox; f.y -= oy; f.w = lado; f.h = lado;
    px.esq = 'mover'; montarFerramentasPixel(); montarOpcoesPixel(); atualizarCv(d); return;
  }
  transformar(d, () => { d.dados = rotsprite(d.dados, d.w, d.h, graus); });
}
$('pxGirarAngulo').onclick = async () => { const g = await perguntar('Girar quantos graus? (ex.: 15, 30, 45, -22.5)', '45'); if (g !== null && +g) girarAngulo(+g); };

// --- importar imagem do computador (arrastar para a área de pintura, colar ou botão) e exportar
async function importarArquivo(arq) {
  if (!/^image\//.test(arq.type)) { toast('Só imagens (PNG, GIF, JPG).'); return; }
  const im = await imagemDeBytes(new Uint8Array(await arq.arrayBuffer()), arq.type);
  const nome = arq.name.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '_') + '.png', base = pasta || projeto?.artes.find(Boolean) || '';
  const d = novoDoc(null, nome, im); d.sujo = true; d.sugestao = base + nome;
  px.docs.push(d); px.ativo = d.id; montarDocs(); centralizarDoc(d); atualizarPaleta(); montarOpcoesPixel(); montarCamadasPx(); montarAnim();
  toast(`Imagem ${im.width}×${im.height} aberta. Salve para escolher onde fica no jogo.`);
}
const centroPx = document.querySelector('#vistaPixel .centro');
centroPx.addEventListener('dragover', (e) => { e.preventDefault(); centroPx.classList.add('soltando'); });
centroPx.addEventListener('dragleave', () => centroPx.classList.remove('soltando'));
centroPx.addEventListener('drop', (e) => { e.preventDefault(); centroPx.classList.remove('soltando'); for (const f of e.dataTransfer.files) importarArquivo(f); });
window.addEventListener('paste', (e) => {
  if ($('vistaPixel').hidden || e.target.matches('input, textarea')) return;
  const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type));
  if (f && !px.clip) { e.preventDefault(); importarArquivo(f); }
});
$('pxImportar').onclick = () => $('pxArquivo').click();
$('pxArquivo').onchange = (e) => { for (const f of e.target.files) importarArquivo(f); e.target.value = ''; };
function baixar(nome, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function exportarPng(z) {
  const d = docAtivo(); if (!d) return;
  const [c, g] = canvasDe(d.w * z, d.h * z); g.drawImage(d.cv, 0, 0, d.w * z, d.h * z);
  c.toBlob((b) => baixar(d.nome.replace(/\.png$/i, '') + (z > 1 ? `@${z}x` : '') + '.png', b), 'image/png');
}
// GIF animado: os quadros da animação (ou a arte toda), com transparência, em escala z.
function gifDe(quadros, w, h, atrasoCs) {
  const cores = new Map(); cores.set('t', 0); const paleta = [[0, 0, 0]];
  const idx = quadros.map((q) => { const o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { if (q[i * 4 + 3] < 128) continue; const k = (q[i * 4] >> 3 << 10) | (q[i * 4 + 1] >> 3 << 5) | (q[i * 4 + 2] >> 3); let v = cores.get(k); if (v === undefined) { if (paleta.length >= 256) { v = 1; } else { v = paleta.length; cores.set(k, v); paleta.push([q[i * 4], q[i * 4 + 1], q[i * 4 + 2]]); } } o[i] = v; } return o; });
  const bits = Math.max(1, Math.ceil(Math.log2(paleta.length))), tam = 1 << bits;
  const out = []; const b = (...v) => out.push(...v); const w16 = (v) => b(v & 255, v >> 8);
  b(...'GIF89a'.split('').map((c) => c.charCodeAt(0))); w16(w); w16(h); b(0xf0 | (bits - 1), 0, 0);
  for (let i = 0; i < tam; i++) b(...(paleta[i] || [0, 0, 0]));
  b(0x21, 0xff, 11, ...'NETSCAPE2.0'.split('').map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const q of idx) {
    b(0x21, 0xf9, 4, 0x09, atrasoCs & 255, atrasoCs >> 8, 0, 0); // fundo transparente (índice 0), apaga a cada quadro
    b(0x2c); w16(0); w16(0); w16(w); w16(h); b(0);
    const min = Math.max(2, bits); b(min);
    // LZW
    const clear = 1 << min, eoi = clear + 1; let dic = new Map(), prox = eoi + 1, tamCod = min + 1, acc = 0, nb = 0; const bytes = [];
    const emit = (c) => { acc |= c << nb; nb += tamCod; while (nb >= 8) { bytes.push(acc & 255); acc >>= 8; nb -= 8; } };
    emit(clear); let w_ = String(q[0]);
    for (let i = 1; i < q.length; i++) {
      const k = q[i], wk = w_ + ',' + k;
      if (dic.has(wk)) { w_ = wk; continue; }
      emit(w_.includes(',') ? dic.get(w_) : +w_);
      if (prox < 4096) { dic.set(wk, prox++); if (prox > (1 << tamCod) && tamCod < 12) tamCod++; } else { emit(clear); dic = new Map(); prox = eoi + 1; tamCod = min + 1; }
      w_ = String(k);
    }
    emit(w_.includes(',') ? dic.get(w_) : +w_); emit(eoi); if (nb > 0) bytes.push(acc & 255);
    for (let i = 0; i < bytes.length; i += 255) { const p = bytes.slice(i, i + 255); b(p.length, ...p); }
    b(0);
  }
  b(0x3b);
  return new Blob([new Uint8Array(out)], { type: 'image/gif' });
}
function exportarGif(z) {
  const d = docAtivo(); if (!d) return;
  const a = d.anim, lista = a ? gradeAnim(d).lista : [0], qw = a ? a.qw : d.w, qh = a ? a.qh : d.h;
  const quadros = lista.map((k) => { const [x, y] = a ? gradeAnim(d).pos(k) : [0, 0], [c, g] = canvasDe(qw * z, qh * z); g.drawImage(d.cv, x, y, qw, qh, 0, 0, qw * z, qh * z); return g.getImageData(0, 0, qw * z, qh * z).data; });
  baixar(d.nome.replace(/\.png$/i, '') + '.gif', gifDe(quadros, qw * z, qh * z, Math.round(100 / Math.max(1, a ? a.fps : 8))));
}
$('pxExportar').onclick = () => { const z = +$('pxExportarZ').value || 1; if ($('pxExportarTipo').value === 'gif') exportarGif(z); else exportarPng(z); };

registrar([
  { id: 'px.girarAngulo', grupo: 'Pixel art', nome: 'Girar em qualquer ângulo (sem borrar)…', quando: comDoc, fazer: () => $('pxGirarAngulo').click() },
  { id: 'px.importar', grupo: 'Pixel art', nome: 'Importar imagem do computador…', quando: naPixel, fazer: () => $('pxImportar').click() },
  { id: 'px.expPng', grupo: 'Pixel art', nome: 'Exportar PNG 4× (baixar)', quando: comDoc, fazer: () => exportarPng(4) },
  { id: 'px.expGif', grupo: 'Pixel art', nome: 'Exportar GIF animado 4× (baixar)', quando: comDoc, fazer: () => exportarGif(4) },
]);

// --- para "Salvar tudo" (um commit só) e para o rascunho automático
export async function pendentesPixel() {
  const out = [];
  for (const d of px.docs) {
    if (!d.sujo || !d.origem) continue;
    if (d.flut) { guardarPx(d); fixarFlut(d); }
    atualizarCv(d, true);
    const blob = await new Promise((ok) => d.cv.toBlob(ok, 'image/png')), bytes = new Uint8Array(await blob.arrayBuffer()), caminho = d.origem;
    out.push({ caminho, dados: bytes, depois: () => {
      const url = d.cv.toDataURL('image/png'); alterados.set(caminho, url); miniaturas.set(caminho, Promise.resolve(d.cv));
      d.sujo = false; d.salvo = new Date().toLocaleTimeString('pt-BR'); guardarOriginal(d);
      if (!projeto.arquivos.some((a) => a.caminho === caminho)) projeto.arquivos.push({ caminho, tamanho: bytes.length });
      window.dispatchEvent(new CustomEvent('arte-salva', { detail: { caminho, url } })); montarDocs(); montarListaArtes();
    } });
    if (d.camadas.length > 1) {
      sincronizar(d);
      const j = { w: d.w, h: d.h, ativa: d.ativa, camadas: d.camadas.map((c) => { c.g.putImageData(new ImageData(new Uint8ClampedArray(c.dados), d.w, d.h), 0, 0); return { nome: c.nome, visivel: c.visivel, opacidade: c.opacidade, travada: c.travada, png: c.cv.toDataURL('image/png') }; }) };
      out.push({ caminho: arqCamadas(caminho), dados: JSON.stringify(j) + '\n', depois: () => { if (!projeto.arquivos.some((a) => a.caminho === arqCamadas(caminho))) projeto.arquivos.push({ caminho: arqCamadas(caminho), tamanho: 0 }); } });
    }
  }
  return out;
}
export function rascunhoPixel() {
  return px.docs.filter((d) => d.sujo).map((d) => {
    sincronizar(d);
    return { origem: d.origem, nome: d.nome, sugestao: d.sugestao, w: d.w, h: d.h, ativa: d.ativa, anim: d.anim ? { qw: d.anim.qw, qh: d.anim.qh, fps: d.anim.fps, n: d.anim.n } : null,
      camadas: d.camadas.map((c) => { c.g.putImageData(new ImageData(new Uint8ClampedArray(c.dados), d.w, d.h), 0, 0); return { nome: c.nome, visivel: c.visivel, opacidade: c.opacidade, travada: c.travada, png: c.cv.toDataURL('image/png') }; }) };
  });
}
export async function restaurarPixel(lista) {
  for (const r of lista || []) {
    const ims = await Promise.all(r.camadas.map((c) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = c.png; })));
    const [c0] = canvasDe(r.w, r.h), d = novoDoc(r.origem, r.nome, c0);
    d.camadas = r.camadas.map((c, k) => { const [cv, g] = canvasDe(r.w, r.h); g.drawImage(ims[k], 0, 0); return Object.assign(camadaNova(d, c.nome, g.getImageData(0, 0, r.w, r.h).data), { visivel: c.visivel, opacidade: c.opacidade, travada: c.travada }); });
    d.ativa = Math.min(r.ativa || 0, d.camadas.length - 1); d.dados = d.camadas[d.ativa].dados; d.sugestao = r.sugestao; d.sujo = true;
    if (r.anim) d.anim = Object.assign({ atual: 0, onion: true }, r.anim);
    atualizarCv(d, true);
    const ja = px.docs.findIndex((x) => x.origem && x.origem === r.origem); if (ja >= 0) px.docs.splice(ja, 1);
    px.docs.push(d); px.ativo = d.id;
  }
  if (px.docs.length) { montarDocs(); const d = docAtivo(); if (d) centralizarDoc(d); atualizarPaleta(); montarCamadasPx(); montarAnim(); }
}

// O que mudou numa arte numa gravação (aba Arquivos → Últimos salvos): abre a arte e mostra antes e depois,
// com os pixels mudados marcados.
export async function mostrarMudancasArte(c, antes, depois) {
  await abrirArte(c);
  const [ia, ib] = await Promise.all([antes ? imagemDeBytes(antes).catch(() => null) : null, depois ? imagemDeBytes(depois).catch(() => null) : null]);
  if (!ib) return;
  const W = Math.max(ib.width, ia?.width || 0), H = Math.max(ib.height, ia?.height || 0);
  const z = Math.max(1, Math.min(12, Math.floor(Math.min(300 / W, 300 / H))));
  const pegar = (im) => { const [cv_, gg] = canvasDe(W, H); if (im) gg.drawImage(im, 0, 0); return gg.getImageData(0, 0, W, H).data; };
  const a = pegar(ia), b = pegar(ib);
  const [marca, gm] = canvasDe(W * z, H * z); let n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  gm.drawImage(ib, 0, 0, ib.width * z, ib.height * z);
  gm.fillStyle = 'rgba(255,60,200,0.55)';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) { n++; gm.fillRect(x * z, y * z, z, z); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  if (n) { gm.strokeStyle = '#ff3cc8'; gm.lineWidth = 2; gm.strokeRect(x0 * z - 2, y0 * z - 2, (x1 - x0 + 1) * z + 4, (y1 - y0 + 1) * z + 4); }
  const [ca, ga] = canvasDe(W * z, H * z); if (ia) ga.drawImage(ia, 0, 0, ia.width * z, ia.height * z);
  const estilo = 'image-rendering:pixelated;background:repeating-conic-gradient(#2b3040 0 25%,#232733 0 50%) 0 0/16px 16px;border:1px solid var(--borda);max-width:100%';
  const j = janelaInfo(`O que mudou em ${c.split('/').pop()}`, `<p class="dica" style="margin:0 0 8px">${!ia ? 'Arte nova nesta gravação.' : n ? `${n} pixel(s) mudaram (em rosa), na região ${x0},${y0} até ${x1},${y1}.` : 'Nenhum pixel mudou.'}${ia && (ia.width !== ib.width || ia.height !== ib.height) ? ` Tamanho: ${ia.width}×${ia.height} → ${ib.width}×${ib.height}.` : ''}</p>
    <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start"><figure style="margin:0"><figcaption class="dica">Antes</figcaption><div data-a></div></figure><figure style="margin:0"><figcaption class="dica">Depois (mudanças em rosa)</figcaption><div data-b></div></figure></div>
    <p class="dica">A arte já está aberta para editar (na versão mais nova).</p>`, 760);
  ca.style.cssText = estilo; marca.style.cssText = estilo;
  j.fundo.querySelector('[data-a]').append(ca); j.fundo.querySelector('[data-b]').append(marca);
}
