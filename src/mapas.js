// Aba Mapas: mapas de ladrilhos em arquivos .json do projeto (pasta "mapas" do editor.json).
// Um mapa tem: tamanho em células, camadas de ladrilhos e de objetos (recortes de qualquer PNG, com ponto de
// apoio e um "tipo" que o jogo entende), grades (um valor por célula: terreno, água… que o jogo desenha do seu
// jeito), colisões (retângulos e círculos), marcadores (inimigos, pontos de início…) e propriedades livres.
// Formato do arquivo:
// { "versao": 1, "nome": "…", "largura": 30, "altura": 20, "ladrilho": 16, "fundo": "#4f8a3b",
//   "folhas": ["assets/tiles.png", …],
//   "grades": [{ "nome": "agua", "cor": "#3d7fd1", "dados": "RLE: valor,quantos,valor,quantos…" }],
//   "camadas": [{ "nome": "Chão", "tipo": "ladrilhos", "itens": [[x, y, folha, sx, sy], …] },
//               { "nome": "Objetos", "tipo": "objetos", "itens": [{ "f", "sx", "sy", "w", "h", "ax", "ay", "x", "y", "tipo", "n", "fps", "chao" }] },
//               { "nome": "Por cima", "tipo": "ladrilhos", "frente": true, "itens": [] }],
//   "colisoes": [{ "x", "y", "w", "h" } | { "t": "c", "x", "y", "r" }],
//   "marcadores": [{ "tipo": "inimigo", "x", "y" }],
//   "props": { "chave": "valor" } }
import { $, clamp, temCtrl, toast, escHtml, imagemDeBytes, alterados, canvasDe, imagemDoProjeto } from './util.js';
import { icone } from './icones.js';

let projeto = null, bib = { pecas: [], marcadores: [] };
let mapa = null, caminho = '', salvoTxt = '';
const imgs = new Map(); // caminho -> Promise<Image>
const prontas = new Map(); // caminho -> Image (já carregada)
const cv = $('mpCv'), g = cv.getContext('2d');
const cam = { x: 0, y: 0, z: 2 };
const ui = {
  ferr: 'sel', camada: 0, grade: 0, gradeTam: 1, marcador: '', encaixe: true,
  pincel: null, // { f: caminho da folha, sx, sy, w, h, ax, ay, n, tipo }
  vis: { grades: true, colisoes: true, marcadores: true, grade: true }, ocultas: new Set(),
  sel: null, // { tipo: 'obj'|'col'|'mar', camada, i }
  mouse: { x: -1, y: -1, wx: 0, wy: 0, dentro: false }, arr: null, pan: null, espaco: false,
};
const FERR = [
  ['sel', 'Selecionar', 'V'], ['ladrilho', 'Ladrilho', 'B'], ['borracha', 'Borracha', 'E'],
  ['objeto', 'Objeto', 'O'], ['grade', 'Terreno', 'G'], ['colRet', 'Colisão ▭', 'R'],
  ['colCirc', 'Colisão ◯', 'C'], ['marcador', 'Marcador', 'M'], ['mao', 'Mover tela', 'H'],
];
const COR_COLISAO = 'rgba(255,0,0,0.55)';

// ------------------------------------------------------------ RLE das grades
const rle = (v) => { const o = []; let i = 0; while (i < v.length) { let j = i; while (j < v.length && v[j] === v[i]) j++; o.push(v[i], j - i); i = j; } return o.join(','); };
function unrle(s, n) { const v = new Uint8Array(n), p = String(s || '').split(',').map(Number); let i = 0; for (let k = 0; k + 1 < p.length; k += 2) { v.fill(p[k], i, Math.min(n, i + p[k + 1])); i += p[k + 1]; } return v; }

// ------------------------------------------------------------ imagens do projeto
function imagem(c) {
  if (!c) return null;
  if (!imgs.has(c)) {
    const p = imagemDoProjeto(projeto, c);
    imgs.set(c, p); p.then((im) => prontas.set(c, im)).catch(() => {});
  }
  return prontas.get(c) || null;
}

// ------------------------------------------------------------ abrir, criar, salvar
const pastas = () => projeto.mapas;
const arquivosMapas = () => projeto.arquivos.filter((a) => /\.json$/i.test(a.caminho) && pastas().some((p) => a.caminho.startsWith(p))).map((a) => a.caminho).sort();
function serializar(m) {
  const s = { ...m, grades: m.grades.map((gr) => ({ nome: gr.nome, cor: gr.cor, dados: rle(gr.v) })) };
  return JSON.stringify(s).replace(/\},\{/g, '},\n{').replace(/\],\[/g, '],\n[') + '\n';
}
const sujo = () => !!mapa && serializar(mapa) !== salvoTxt;
export const mapaNaoSalvo = () => sujo();
function preparar(m) {
  const n = m.largura * m.altura;
  m.ladrilho ||= projeto.cfg.ladrilho || 16;
  m.folhas ||= []; m.camadas ||= []; m.colisoes ||= []; m.marcadores ||= []; m.props ||= {};
  m.grades = (m.grades || []).map((gr) => ({ nome: gr.nome, cor: gr.cor || '#888888', v: gr.v || unrle(gr.dados, n) }));
  if (!m.camadas.length) m.camadas.push({ nome: 'Chão', tipo: 'ladrilhos', itens: [] }, { nome: 'Objetos', tipo: 'objetos', itens: [] });
  return m;
}
async function abrir(c) {
  if (sujo() && !confirm('O mapa aberto tem mudanças não salvas. Abrir outro mesmo assim?')) { $('mpLista').value = caminho; return; }
  let m;
  try { m = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c))); } catch (e) { toast(`Não deu para abrir ${c}: ${e.message}`); return; }
  if (!m.largura || !m.altura) { toast(`${c} não parece um mapa (falta largura e altura).`); return; }
  mapa = preparar(m); caminho = c; salvoTxt = serializar(mapa);
  pilha.length = 0; refazer.length = 0; ui.sel = null; ui.camada = Math.max(0, mapa.camadas.findIndex((k) => k.tipo === 'objetos'));
  for (const f of mapa.folhas) imagem(f);
  for (const p of bib.pecas.slice(0, 1)) imagem(p.folha);
  centralizar(); montarTudo();
}
function novo() {
  if (sujo() && !confirm('O mapa aberto tem mudanças não salvas. Criar outro mesmo assim?')) return;
  const nome = prompt('Nome do arquivo do mapa novo:', 'novo-mapa');
  if (!nome) return;
  const t = prompt('Tamanho em células (largura x altura):', '30x20');
  const mm = t && t.match(/(\d+)\s*[x×*]\s*(\d+)/i);
  if (!mm) return;
  const w = clamp(+mm[1], 1, 1000), h = clamp(+mm[2], 1, 1000);
  const cfgGrades = projeto.cfg.grades || {};
  mapa = preparar({
    versao: 1, nome, largura: w, altura: h, ladrilho: projeto.cfg.ladrilho || 16, fundo: projeto.cfg.fundoMapa || '#2b3040', folhas: [],
    grades: Object.entries(cfgGrades).map(([k, cor]) => ({ nome: k, cor, dados: `0,${w * h}` })),
    camadas: [{ nome: 'Chão', tipo: 'ladrilhos', itens: [] }, { nome: 'Objetos', tipo: 'objetos', itens: [] }, { nome: 'Por cima', tipo: 'ladrilhos', frente: true, itens: [] }],
    props: { id: nome.replace(/[^\w-]/g, '_'), ...(projeto.cfg.propsMapa || {}) },
  });
  caminho = (pastas()[0] || 'mapas/') + nome.replace(/\.json$/i, '') + '.json';
  salvoTxt = ''; pilha.length = 0; refazer.length = 0; ui.sel = null; ui.camada = 1;
  centralizar(); montarTudo();
}
async function salvar() {
  if (!mapa) return;
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token do GitHub na aba Projeto para gravar.'); return; }
  // Folhas que nenhum item usa saem da lista (os índices são refeitos).
  const usadas = new Set();
  for (const k of mapa.camadas) for (const it of k.itens) usadas.add(k.tipo === 'ladrilhos' ? it[2] : it.f);
  const novas = mapa.folhas.filter((_, i) => usadas.has(i)), ind = new Map(mapa.folhas.map((f, i) => [i, novas.indexOf(f)]));
  for (const k of mapa.camadas) for (const it of k.itens) { if (k.tipo === 'ladrilhos') it[2] = ind.get(it[2]); else it.f = ind.get(it.f); }
  mapa.folhas = novas;
  const txt = serializar(mapa);
  try {
    $('mpSalvar').disabled = true;
    await projeto.fonte.gravar(caminho, txt, `Editor de mapas: ${caminho}`);
    salvoTxt = txt;
    if (!projeto.arquivos.some((a) => a.caminho === caminho)) { projeto.arquivos.push({ caminho, tamanho: txt.length }); montarLista(); }
    toast(`Mapa salvo: ${caminho}`);
  } catch (e) { toast('Não deu para salvar: ' + e.message); } finally { $('mpSalvar').disabled = false; atualizarInfo(); }
}
$('mpNovo').onclick = novo;
$('mpSalvar').onclick = salvar;
$('mpLista').onchange = (e) => { if (e.target.value) abrir(e.target.value); };

// ------------------------------------------------------------ desfazer
const pilha = [], refazer = [];
function guardar() { pilha.push(serializar(mapa)); if (pilha.length > 150) pilha.shift(); refazer.length = 0; }
function voltar(de, para) {
  if (!de.length || !mapa) return;
  para.push(serializar(mapa));
  const m = JSON.parse(de.pop()); mapa = preparar(m); ui.sel = null; montarTudo();
}

// ------------------------------------------------------------ câmera e coordenadas
function centralizar() {
  if (!mapa) return;
  const W = mapa.largura * mapa.ladrilho, H = mapa.altura * mapa.ladrilho, r = cv.getBoundingClientRect();
  cam.z = Math.max(0.25, Math.min(8, Math.floor(Math.min((r.width - 40) / W, (r.height - 40) / H) * 4) / 4 || 1));
  cam.x = W / 2 - r.width / 2 / cam.z; cam.y = H / 2 - r.height / 2 / cam.z;
}
const paraMundo = (mx, my) => [cam.x + mx / cam.z, cam.y + my / cam.z];
function zoomEm(mx, my, f) {
  const [wx, wy] = paraMundo(mx, my);
  cam.z = clamp(cam.z * f, 0.25, 12);
  cam.x = wx - mx / cam.z; cam.y = wy - my / cam.z;
}

// ------------------------------------------------------------ desenho
const camadaAtiva = () => mapa && mapa.camadas[ui.camada];
function folhaIdx(c) { let i = mapa.folhas.indexOf(c); if (i < 0) { mapa.folhas.push(c); i = mapa.folhas.length - 1; } return i; }
function desenharObj(o, alfa = 1) {
  const im = prontas.get(mapa.folhas[o.f]); if (!im) { imagem(mapa.folhas[o.f]); return; }
  g.globalAlpha = alfa;
  g.drawImage(im, o.sx, o.sy, o.w, o.h, Math.round(o.x - o.ax), Math.round(o.y - o.ay), o.w, o.h);
  g.globalAlpha = 1;
}
function desenharMarcador(m, sel) {
  const d = bib.marcadores.find((b) => b.tipo === m.tipo);
  const im = d && d.folha && imagem(d.folha);
  if (im) g.drawImage(im, d.x, d.y, d.w, d.h, Math.round(m.x - d.ax), Math.round(m.y - d.ay), d.w, d.h);
  g.strokeStyle = sel ? '#4aa3ff' : '#f2b33d'; g.lineWidth = 1.5 / cam.z;
  g.beginPath(); g.arc(m.x, m.y, 4, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#fff'; g.font = `${Math.max(4, 10 / cam.z)}px system-ui`; g.textAlign = 'center';
  g.fillText(d?.nome || m.tipo || '?', m.x, m.y + 6 + 10 / cam.z);
}
function caixaObj(o) { return { x: o.x - o.ax, y: o.y - o.ay, w: o.w, h: o.h }; }
function quadro() {
  requestAnimationFrame(quadro);
  if ($('vistaMapas').hidden) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0e0f13'; g.fillRect(0, 0, cv.width, cv.height);
  if (!mapa) return;
  const T = mapa.ladrilho, W = mapa.largura * T, H = mapa.altura * T;
  g.setTransform(cam.z * dpr, 0, 0, cam.z * dpr, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
  g.imageSmoothingEnabled = false;
  g.fillStyle = mapa.fundo || '#2b3040'; g.fillRect(0, 0, W, H);
  // Grades (terreno): cor por célula
  if (ui.vis.grades) for (let k = 0; k < mapa.grades.length; k++) {
    const gr = mapa.grades[k]; if (ui.ocultas.has('g' + k)) continue;
    g.fillStyle = gr.cor; g.globalAlpha = 0.85;
    for (let y = 0; y < mapa.altura; y++) for (let x = 0; x < mapa.largura; x++) if (gr.v[y * mapa.largura + x]) g.fillRect(x * T, y * T, T, T);
    g.globalAlpha = 1;
  }
  // Camadas na ordem: ladrilhos e objetos (objetos ordenados pela base; os de chão antes)
  mapa.camadas.forEach((k, ci) => {
    if (ui.ocultas.has('c' + ci)) return;
    const alfa = ci === ui.camada || ui.ferr === 'sel' ? 1 : 0.9;
    if (k.tipo === 'ladrilhos') {
      for (const [x, y, f, sx, sy] of k.itens) { const im = prontas.get(mapa.folhas[f]); if (im) g.drawImage(im, sx, sy, T, T, x * T, y * T, T, T); else imagem(mapa.folhas[f]); }
    } else {
      const ord = k.itens.map((o, i) => [o, i]).sort((a, b) => (b[0].chao ? 1 : 0) - (a[0].chao ? 1 : 0) || a[0].y - b[0].y);
      for (const [o] of ord) desenharObj(o, alfa);
    }
  });
  if (ui.vis.colisoes) {
    g.fillStyle = COR_COLISAO;
    for (const c of mapa.colisoes) { g.beginPath(); if (c.t === 'c') g.arc(c.x, c.y, c.r, 0, Math.PI * 2); else g.rect(c.x, c.y, c.w, c.h); g.fill(); }
  }
  if (ui.vis.marcadores) mapa.marcadores.forEach((m, i) => desenharMarcador(m, ui.sel && ui.sel.tipo === 'mar' && ui.sel.i === i));
  // Grade de células
  if (ui.vis.grade && cam.z * T >= 6) {
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1 / cam.z; g.beginPath();
    for (let x = 0; x <= mapa.largura; x++) { g.moveTo(x * T, 0); g.lineTo(x * T, H); }
    for (let y = 0; y <= mapa.altura; y++) { g.moveTo(0, y * T); g.lineTo(W, y * T); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(242,179,61,0.8)'; g.lineWidth = 1 / cam.z; g.strokeRect(0, 0, W, H);
  // Selecionado
  const s = selecionado();
  if (s) {
    g.strokeStyle = '#4aa3ff'; g.lineWidth = 1.5 / cam.z; g.setLineDash([4 / cam.z, 3 / cam.z]);
    if (ui.sel.tipo === 'obj') { const b = caixaObj(s); g.strokeRect(b.x, b.y, b.w, b.h); }
    else if (ui.sel.tipo === 'col') { g.beginPath(); if (s.t === 'c') g.arc(s.x, s.y, s.r, 0, Math.PI * 2); else g.rect(s.x, s.y, s.w, s.h); g.stroke(); }
    g.setLineDash([]);
  }
  // Prévia da ferramenta
  const { wx, wy } = ui.mouse;
  if (ui.mouse.dentro && !ui.pan) {
    const cx = Math.floor(wx / T), cy = Math.floor(wy / T), p = ui.pincel;
    if (ui.ferr === 'ladrilho' && p) {
      const im = prontas.get(p.f);
      if (im) { g.globalAlpha = 0.6; g.drawImage(im, p.sx, p.sy, p.w, p.h, cx * T, cy * T, p.w, p.h); g.globalAlpha = 1; }
      g.strokeStyle = '#f2b33d'; g.strokeRect(cx * T, cy * T, p.w, p.h);
    } else if (ui.ferr === 'objeto' && p) {
      const [px_, py_] = posObjeto(wx, wy), im = prontas.get(p.f);
      if (im) { g.globalAlpha = 0.6; g.drawImage(im, p.sx, p.sy, p.w, p.h, Math.round(px_ - p.ax), Math.round(py_ - p.ay), p.w, p.h); g.globalAlpha = 1; }
    } else if (ui.ferr === 'grade' || ui.ferr === 'borracha') {
      const t = ui.ferr === 'grade' ? ui.gradeTam : 1, o = Math.floor((t - 1) / 2);
      g.strokeStyle = ui.ferr === 'grade' ? '#fff' : '#e5534b'; g.strokeRect((cx - o) * T, (cy - o) * T, t * T, t * T);
    }
    if (ui.arr && (ui.ferr === 'colRet' || ui.ferr === 'colCirc')) {
      g.fillStyle = COR_COLISAO; g.beginPath();
      const c = colisaoDoArrasto(); if (c.t === 'c') g.arc(c.x, c.y, c.r, 0, Math.PI * 2); else g.rect(c.x, c.y, c.w, c.h); g.fill();
    }
  }
  $('mpRodape').textContent = `${Math.floor(wx / T)}, ${Math.floor(wy / T)} · ${Math.round(wx)}, ${Math.round(wy)} px · ${Math.round(cam.z * 100)}%`;
}

// ------------------------------------------------------------ edição no mapa
const encaixar = (v, e) => (ui.encaixe ? Math.round(v / e) * e : Math.round(v));
function posObjeto(wx, wy) {
  if (!ui.encaixe) return [Math.round(wx), Math.round(wy)];
  const T = mapa.ladrilho, p = ui.pincel;
  // Com encaixe, a caixa do objeto cai na grade.
  return [Math.round(Math.round((wx - p.w / 2) / T) * T + p.ax), Math.round(Math.round((wy - p.h / 2) / T) * T + p.ay)];
}
function colisaoDoArrasto() {
  const a = ui.arr, T = mapa.ladrilho, { wx, wy } = ui.mouse;
  if (ui.ferr === 'colCirc') return { t: 'c', x: Math.round(a.wx), y: Math.round(a.wy), r: Math.max(2, Math.round(Math.hypot(wx - a.wx, wy - a.wy))) };
  const x0 = encaixar(Math.min(a.wx, wx), T), y0 = encaixar(Math.min(a.wy, wy), T);
  const x1 = encaixar(Math.max(a.wx, wx), T), y1 = encaixar(Math.max(a.wy, wy), T);
  return { x: x0, y: y0, w: Math.max(ui.encaixe ? T : 2, x1 - x0), h: Math.max(ui.encaixe ? T : 2, y1 - y0) };
}
function pintarLadrilho(cx, cy, apagar) {
  const k = camadaAtiva(); if (!k || k.tipo !== 'ladrilhos') { toast('Escolha uma camada de ladrilhos.'); return false; }
  const T = mapa.ladrilho, p = ui.pincel;
  const cw = apagar ? 1 : Math.max(1, Math.round(p.w / T)), ch = apagar ? 1 : Math.max(1, Math.round(p.h / T));
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const x = cx + i, y = cy + j;
    if (x < 0 || y < 0 || x >= mapa.largura || y >= mapa.altura) continue;
    k.itens = k.itens.filter((it) => it[0] !== x || it[1] !== y);
    if (!apagar) k.itens.push([x, y, folhaIdx(p.f), p.sx + i * T, p.sy + j * T]);
  }
  return true;
}
function pintarGrade(cx, cy, valor) {
  const gr = mapa.grades[ui.grade]; if (!gr) { toast('Este mapa não tem terrenos. Crie um em “Terrenos”.'); return; }
  const t = ui.gradeTam, o = Math.floor((t - 1) / 2);
  for (let y = cy - o; y < cy - o + t; y++) for (let x = cx - o; x < cx - o + t; x++) if (x >= 0 && y >= 0 && x < mapa.largura && y < mapa.altura) gr.v[y * mapa.largura + x] = valor;
}
// O que está debaixo do mouse (de cima para baixo): marcadores, objetos das camadas visíveis, colisões.
function pegar(wx, wy) {
  if (ui.vis.marcadores) for (let i = mapa.marcadores.length - 1; i >= 0; i--) { const m = mapa.marcadores[i]; if (Math.hypot(m.x - wx, m.y - wy) <= Math.max(6, 8 / cam.z)) return { tipo: 'mar', i }; }
  const ordem = [ui.camada, ...mapa.camadas.map((_, i) => i).reverse().filter((i) => i !== ui.camada)];
  for (const ci of ordem) {
    const k = mapa.camadas[ci]; if (!k || k.tipo !== 'objetos' || ui.ocultas.has('c' + ci)) continue;
    const ord = k.itens.map((o, i) => [o, i]).sort((a, b) => b[0].y - a[0].y);
    for (const [o, i] of ord) { const b = caixaObj(o); if (wx >= b.x && wy >= b.y && wx < b.x + b.w && wy < b.y + b.h) return { tipo: 'obj', camada: ci, i }; }
  }
  if (ui.vis.colisoes) for (let i = mapa.colisoes.length - 1; i >= 0; i--) {
    const c = mapa.colisoes[i];
    if (c.t === 'c' ? Math.hypot(c.x - wx, c.y - wy) <= c.r : wx >= c.x && wy >= c.y && wx < c.x + c.w && wy < c.y + c.h) return { tipo: 'col', i };
  }
  return null;
}
function selecionado() {
  const s = ui.sel; if (!s || !mapa) return null;
  if (s.tipo === 'obj') return mapa.camadas[s.camada]?.itens[s.i] || null;
  if (s.tipo === 'col') return mapa.colisoes[s.i] || null;
  if (s.tipo === 'mar') return mapa.marcadores[s.i] || null;
  return null;
}
function apagarSel() {
  const s = ui.sel; if (!s) return;
  guardar();
  if (s.tipo === 'obj') mapa.camadas[s.camada].itens.splice(s.i, 1);
  else if (s.tipo === 'col') mapa.colisoes.splice(s.i, 1);
  else mapa.marcadores.splice(s.i, 1);
  ui.sel = null; montarSel(); atualizarInfo();
}
function duplicarSel() {
  const o = selecionado(); if (!o) return;
  guardar();
  const c = JSON.parse(JSON.stringify(o)); c.x += mapa.ladrilho; c.y += mapa.ladrilho;
  const s = ui.sel;
  if (s.tipo === 'obj') { mapa.camadas[s.camada].itens.push(c); ui.sel = { ...s, i: mapa.camadas[s.camada].itens.length - 1 }; }
  else if (s.tipo === 'col') { mapa.colisoes.push(c); ui.sel = { ...s, i: mapa.colisoes.length - 1 }; }
  else { mapa.marcadores.push(c); ui.sel = { ...s, i: mapa.marcadores.length - 1 }; }
  montarSel();
}

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (!mapa) return;
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, [wx, wy] = paraMundo(mx, my);
  const T = mapa.ladrilho, cx = Math.floor(wx / T), cy = Math.floor(wy / T), dir = e.button === 2;
  if (e.button === 1 || ui.espaco || ui.ferr === 'mao') { ui.pan = { mx, my, x: cam.x, y: cam.y }; return; }
  const f = ui.ferr;
  if (f === 'sel') {
    ui.sel = pegar(wx, wy); montarSel();
    const o = selecionado();
    if (o) { guardar(); ui.arr = { wx, wy, x: o.x, y: o.y, mexeu: false }; }
    return;
  }
  if (f === 'ladrilho') { if (!ui.pincel && !dir) { toast('Escolha um ladrilho na folha à direita.'); return; } guardar(); if (pintarLadrilho(cx, cy, dir)) ui.arr = { dir, cx, cy }; else pilha.pop(); }
  else if (f === 'borracha') {
    guardar();
    const k = camadaAtiva();
    if (k && k.tipo === 'objetos') { const p = pegar(wx, wy); if (p && p.tipo === 'obj') mapa.camadas[p.camada].itens.splice(p.i, 1); }
    else if (k) { k.itens = k.itens.filter((it) => it[0] !== cx || it[1] !== cy); }
    ui.arr = { borracha: true };
  } else if (f === 'objeto') {
    if (dir) { const p = pegar(wx, wy); if (p && p.tipo === 'obj') { guardar(); mapa.camadas[p.camada].itens.splice(p.i, 1); } return; }
    const k = camadaAtiva(); if (!k || k.tipo !== 'objetos') { toast('Escolha uma camada de objetos.'); return; }
    if (!ui.pincel) { toast('Escolha uma peça ou um recorte da folha à direita.'); return; }
    guardar();
    const p = ui.pincel, [x, y] = posObjeto(wx, wy);
    const o = { f: folhaIdx(p.f), sx: p.sx, sy: p.sy, w: p.w, h: p.h, ax: p.ax, ay: p.ay, x, y };
    if (p.tipo) o.tipo = p.tipo;
    if (p.n > 1) { o.n = p.n; o.fps = 6; }
    k.itens.push(o); ui.sel = { tipo: 'obj', camada: ui.camada, i: k.itens.length - 1 }; montarSel();
  } else if (f === 'grade') { guardar(); pintarGrade(cx, cy, dir ? 0 : 1); ui.arr = { grade: dir ? 0 : 1 }; }
  else if (f === 'colRet' || f === 'colCirc') {
    if (dir) { const p = pegar(wx, wy); if (p && p.tipo === 'col') { guardar(); mapa.colisoes.splice(p.i, 1); } return; }
    ui.arr = { wx, wy };
  } else if (f === 'marcador') {
    if (dir) { const p = pegar(wx, wy); if (p && p.tipo === 'mar') { guardar(); mapa.marcadores.splice(p.i, 1); } return; }
    const tipo = ui.marcador || $('mpMarcTipo').value.trim();
    if (!tipo) { toast('Escolha o tipo do marcador nas opções.'); return; }
    guardar(); mapa.marcadores.push({ tipo, x: encaixar(wx, ui.encaixe ? mapa.ladrilho / 2 : 1), y: encaixar(wy, ui.encaixe ? mapa.ladrilho / 2 : 1) });
    ui.sel = { tipo: 'mar', i: mapa.marcadores.length - 1 }; montarSel();
  }
  atualizarInfo();
});
cv.addEventListener('pointermove', (e) => {
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, [wx, wy] = paraMundo(mx, my);
  Object.assign(ui.mouse, { x: mx, y: my, wx, wy, dentro: true });
  if (!mapa) return;
  if (ui.pan) { cam.x = ui.pan.x - (mx - ui.pan.mx) / cam.z; cam.y = ui.pan.y - (my - ui.pan.my) / cam.z; return; }
  const a = ui.arr; if (!a) return;
  const T = mapa.ladrilho, cx = Math.floor(wx / T), cy = Math.floor(wy / T);
  if (ui.ferr === 'sel') {
    const o = selecionado(); if (!o) return;
    let dx = wx - a.wx, dy = wy - a.wy;
    if (!a.mexeu && Math.abs(dx) + Math.abs(dy) < 2 / cam.z) return;
    a.mexeu = true;
    if (ui.encaixe && !e.altKey) { dx = Math.round(dx / (T / 2)) * (T / 2); dy = Math.round(dy / (T / 2)) * (T / 2); }
    o.x = Math.round(a.x + dx); o.y = Math.round(a.y + dy); montarSelValores();
  } else if (ui.ferr === 'ladrilho' && (cx !== a.cx || cy !== a.cy)) { pintarLadrilho(cx, cy, a.dir); a.cx = cx; a.cy = cy; }
  else if (ui.ferr === 'grade') pintarGrade(cx, cy, a.grade);
  else if (ui.ferr === 'borracha') {
    const k = camadaAtiva();
    if (k && k.tipo === 'objetos') { const p = pegar(wx, wy); if (p && p.tipo === 'obj') mapa.camadas[p.camada].itens.splice(p.i, 1); }
    else if (k) k.itens = k.itens.filter((it) => it[0] !== cx || it[1] !== cy);
  }
});
cv.addEventListener('pointerleave', () => { ui.mouse.dentro = false; });
cv.addEventListener('pointerup', () => {
  if (ui.arr && mapa && (ui.ferr === 'colRet' || ui.ferr === 'colCirc')) {
    const c = colisaoDoArrasto(); guardar(); mapa.colisoes.push(c); ui.sel = { tipo: 'col', i: mapa.colisoes.length - 1 }; montarSel();
  }
  if (ui.arr && ui.ferr === 'sel' && !ui.arr.mexeu) pilha.pop(); // só clicou: nada mudou
  const editou = !!ui.arr;
  ui.arr = null; ui.pan = null; atualizarInfo(); if (editou && mapa) montarCamadas();
});
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = cv.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) zoomEm(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  else { cam.x += e.deltaX / cam.z; }
}, { passive: false });

// ------------------------------------------------------------ teclado
window.addEventListener('keyup', (e) => { if (e.code === 'Space') ui.espaco = false; });
window.addEventListener('keydown', (e) => {
  if ($('vistaMapas').hidden || !mapa) return;
  const k = e.key.toLowerCase(), ctrl = temCtrl(e);
  if (ctrl && k === 's') { e.preventDefault(); salvar(); return; }
  if (ctrl && (k === 'z' || k === 'y')) {
    e.preventDefault(); if (e.target.blur) e.target.blur();
    if (k === 'y' || e.shiftKey) voltar(refazer, pilha); else voltar(pilha, refazer);
    return;
  }
  if (e.target.matches('input, select, textarea')) return;
  if (e.code === 'Space') { ui.espaco = true; e.preventDefault(); return; }
  if (ctrl && k === 'd') { e.preventDefault(); duplicarSel(); return; }
  if (k === 'delete' || k === 'backspace') { apagarSel(); return; }
  if (k === 'escape') { ui.sel = null; montarSel(); return; }
  const o = selecionado(), mov = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (o && mov) { e.preventDefault(); guardar(); const p = e.shiftKey ? mapa.ladrilho : 1; o.x += mov[0] * p; o.y += mov[1] * p; montarSelValores(); return; }
  if (k === '0') { centralizar(); return; }
  if (!ctrl) { const f = FERR.find(([, , t]) => t.toLowerCase() === k); if (f) trocarFerramenta(f[0]); }
});

// ------------------------------------------------------------ painéis da esquerda
function trocarFerramenta(f) {
  ui.ferr = f;
  if (f === 'ladrilho' || f === 'borracha') { if (camadaAtiva()?.tipo !== 'ladrilhos') { const i = mapa.camadas.findIndex((k) => k.tipo === 'ladrilhos'); if (i >= 0) ui.camada = i; } }
  if (f === 'objeto') { if (camadaAtiva()?.tipo !== 'objetos') { const i = mapa.camadas.findIndex((k) => k.tipo === 'objetos'); if (i >= 0) ui.camada = i; } }
  montarFerramentas(); montarOpcoes(); montarCamadas();
}
function montarFerramentas() {
  const box = $('mpFerr'); box.innerHTML = '';
  for (const [id, nome, t] of FERR) {
    const b = document.createElement('button'); b.className = ui.ferr === id ? 'ativo' : '';
    b.innerHTML = `${icone(id === 'borracha' ? 'borracha' : id === 'mao' ? 'mao' : id)}<span class="nome">${nome}</span><span class="tecla">${t}</span>`; b.title = `${nome} (${t})`; b.onclick = () => trocarFerramenta(id);
    box.append(b);
  }
}
function montarOpcoes() {
  const box = $('mpOpcoes'); box.innerHTML = '';
  const enc = `<label class="linha dica"><input type="checkbox" id="mpEncaixe" ${ui.encaixe ? 'checked' : ''}> Encaixar na grade (Alt solta ao arrastar)</label>`;
  if (ui.ferr === 'grade') {
    box.innerHTML = `<h3>Terreno</h3><div class="linha"><select id="mpGradeSel">${(mapa?.grades || []).map((gr, i) => `<option value="${i}" ${i === ui.grade ? 'selected' : ''}>${escHtml(gr.nome)}</option>`).join('')}</select><label>Pincel <input type="number" id="mpGradeTam" min="1" max="15" value="${ui.gradeTam}" style="width:52px"></label></div><span class="dica">Esquerdo pinta, direito apaga.</span>`;
    $('mpGradeSel') && ($('mpGradeSel').onchange = (e) => { ui.grade = +e.target.value; });
    $('mpGradeTam').oninput = (e) => { ui.gradeTam = clamp(+e.target.value || 1, 1, 15); };
    return;
  }
  if (ui.ferr === 'marcador') {
    const tipos = [...new Set([...bib.marcadores.map((m) => m.tipo), ...(mapa?.marcadores || []).map((m) => m.tipo)])];
    box.innerHTML = `<h3>Marcador</h3><input type="text" id="mpMarcTipo" list="mpMarcTipos" placeholder="tipo (ex.: inimigo)" value="${escHtml(ui.marcador)}"><datalist id="mpMarcTipos">${tipos.map((t) => `<option value="${escHtml(t)}">${escHtml(bib.marcadores.find((m) => m.tipo === t)?.nome || '')}</option>`).join('')}</datalist>${enc}<span class="dica">Esquerdo coloca, direito tira.</span>`;
    $('mpMarcTipo').oninput = (e) => { ui.marcador = e.target.value.trim(); };
  } else if (['objeto', 'colRet', 'colCirc', 'sel'].includes(ui.ferr)) box.innerHTML = enc;
  const ch = $('mpEncaixe'); if (ch) ch.onchange = (e) => { ui.encaixe = e.target.checked; };
}
function montarCamadas() {
  const box = $('mpCamadas'); box.innerHTML = '';
  if (!mapa) return;
  const linha = (rot, ativo, oculto, onAtivar, onOlho, extra = '') => {
    const d = document.createElement('div'); d.className = 'mp-camada' + (ativo ? ' ativo' : '');
    d.innerHTML = `<button class="olho ${oculto ? 'fechado' : ''}" title="Mostrar ou esconder">👁</button><span class="rot">${rot}</span>${extra}`;
    d.querySelector('.olho').onclick = (e) => { e.stopPropagation(); onOlho(); montarCamadas(); };
    if (onAtivar) d.onclick = () => { onAtivar(); montarCamadas(); montarOpcoes(); };
    box.append(d); return d;
  };
  [...mapa.camadas].map((k, i) => [k, i]).reverse().forEach(([k, i]) => {
    const d = linha(`${escHtml(k.nome)} <small>${k.tipo === 'ladrilhos' ? (k.frente ? 'ladrilhos · na frente' : 'ladrilhos') : 'objetos'} · ${k.itens.length}</small>`, i === ui.camada, ui.ocultas.has('c' + i),
      () => { ui.camada = i; }, () => { const id = 'c' + i; if (ui.ocultas.has(id)) ui.ocultas.delete(id); else ui.ocultas.add(id); },
      `<button class="mini" data-a="sobe" title="Subir">▲</button><button class="mini" data-a="desce" title="Descer">▼</button><button class="mini" data-a="nome" title="Renomear">✎</button><button class="mini" data-a="tira" title="Apagar camada">✕</button>`);
    d.querySelectorAll('.mini').forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const a = b.dataset.a;
      if (a === 'nome') { const n = prompt('Nome da camada:', k.nome); if (n) { guardar(); k.nome = n; } }
      else if (a === 'tira') { if (confirm(`Apagar a camada “${k.nome}” com ${k.itens.length} itens?`)) { guardar(); mapa.camadas.splice(i, 1); ui.camada = clamp(ui.camada, 0, mapa.camadas.length - 1); ui.sel = null; montarSel(); } }
      else { const j = a === 'sobe' ? i + 1 : i - 1; if (j >= 0 && j < mapa.camadas.length) { guardar(); [mapa.camadas[i], mapa.camadas[j]] = [mapa.camadas[j], mapa.camadas[i]]; if (ui.camada === i) ui.camada = j; ui.sel = null; montarSel(); } }
      montarCamadas();
    });
  });
  const sep = document.createElement('div'); sep.className = 'dica'; sep.textContent = 'Fixas:'; box.append(sep);
  linha(`Marcadores <small>${mapa.marcadores.length}</small>`, false, !ui.vis.marcadores, null, () => { ui.vis.marcadores = !ui.vis.marcadores; });
  linha(`Colisões <small>${mapa.colisoes.length}</small>`, false, !ui.vis.colisoes, null, () => { ui.vis.colisoes = !ui.vis.colisoes; });
  mapa.grades.forEach((gr, i) => {
    const d = linha(`<span class="amostra" style="background:${escHtml(gr.cor)}"></span>Terreno: ${escHtml(gr.nome)}`, ui.ferr === 'grade' && ui.grade === i, ui.ocultas.has('g' + i),
      () => { ui.grade = i; if (ui.ferr !== 'grade') trocarFerramenta('grade'); }, () => { const id = 'g' + i; if (ui.ocultas.has(id)) ui.ocultas.delete(id); else ui.ocultas.add(id); },
      '<button class="mini" data-a="tira" title="Apagar terreno">✕</button>');
    d.querySelector('[data-a=tira]').onclick = (e) => { e.stopPropagation(); if (confirm(`Apagar o terreno “${gr.nome}”?`)) { guardar(); mapa.grades.splice(i, 1); ui.grade = 0; montarCamadas(); montarOpcoes(); } };
  });
  linha('Linhas da grade', false, !ui.vis.grade, null, () => { ui.vis.grade = !ui.vis.grade; });
}
$('mpNovaCamadaL').onclick = () => { if (!mapa) return; const n = prompt('Nome da camada de ladrilhos:', 'Ladrilhos'); if (!n) return; guardar(); mapa.camadas.push({ nome: n, tipo: 'ladrilhos', itens: [] }); ui.camada = mapa.camadas.length - 1; montarCamadas(); };
$('mpNovaCamadaO').onclick = () => { if (!mapa) return; const n = prompt('Nome da camada de objetos:', 'Objetos'); if (!n) return; guardar(); mapa.camadas.push({ nome: n, tipo: 'objetos', itens: [] }); ui.camada = mapa.camadas.length - 1; montarCamadas(); };
$('mpNovoTerreno').onclick = () => {
  if (!mapa) return;
  const n = prompt('Nome do terreno (o jogo usa esse nome, ex.: agua):', 'agua'); if (!n) return;
  guardar(); mapa.grades.push({ nome: n, cor: '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), v: new Uint8Array(mapa.largura * mapa.altura) });
  ui.grade = mapa.grades.length - 1; trocarFerramenta('grade');
};

// Propriedades do mapa: nome, tamanho, ladrilho, fundo e propriedades livres.
function montarPropsMapa() {
  const box = $('mpPropsMapa'); box.innerHTML = '';
  if (!mapa) return;
  box.innerHTML = `<div class="campo"><label>Nome</label><input type="text" id="mpNome" value="${escHtml(mapa.nome || '')}"></div>
    <div class="campo"><label>Tamanho</label><div class="linha"><input type="number" id="mpLarg" min="1" max="1000" value="${mapa.largura}" style="width:62px">×<input type="number" id="mpAlt" min="1" max="1000" value="${mapa.altura}" style="width:62px"><button id="mpRedim">Mudar</button></div></div>
    <div class="campo"><label>Ladrilho</label><div class="linha"><input type="number" id="mpTam" min="2" max="256" value="${mapa.ladrilho}" style="width:62px"> px <label>Fundo <input type="color" id="mpFundo" value="${escHtml(mapa.fundo || '#2b3040')}"></label></div></div>
    <h3 style="margin-top:6px">Propriedades (o jogo lê)</h3><div id="mpPropsLivres"></div><button id="mpNovaProp">+ Propriedade</button>`;
  $('mpNome').onchange = (e) => { guardar(); mapa.nome = e.target.value; };
  $('mpFundo').oninput = (e) => { mapa.fundo = e.target.value; };
  $('mpTam').onchange = (e) => { guardar(); mapa.ladrilho = clamp(+e.target.value || 16, 2, 256); };
  $('mpRedim').onclick = () => redimensionar(clamp(+$('mpLarg').value || 1, 1, 1000), clamp(+$('mpAlt').value || 1, 1, 1000));
  const livres = $('mpPropsLivres');
  for (const [k, v] of Object.entries(mapa.props)) {
    const d = document.createElement('div'); d.className = 'campo';
    d.innerHTML = `<label title="${escHtml(k)}">${escHtml(k)}</label><div class="linha"><input type="text" value="${escHtml(typeof v === 'string' ? v : JSON.stringify(v))}" style="flex:1"><button class="mini" title="Tirar">✕</button></div>`;
    d.querySelector('input').onchange = (e) => { guardar(); let val = e.target.value; try { if (/^(-?\d+(\.\d+)?|true|false|null|\[.*\]|\{.*\})$/.test(val)) val = JSON.parse(val); } catch { /* texto */ } mapa.props[k] = val; };
    d.querySelector('button').onclick = () => { guardar(); delete mapa.props[k]; montarPropsMapa(); };
    livres.append(d);
  }
  $('mpNovaProp').onclick = () => { const k = prompt('Nome da propriedade:'); if (!k) return; guardar(); mapa.props[k] = ''; montarPropsMapa(); };
}
function redimensionar(w, h) {
  if (w === mapa.largura && h === mapa.altura) return;
  guardar();
  for (const gr of mapa.grades) { const v = new Uint8Array(w * h); for (let y = 0; y < Math.min(h, mapa.altura); y++) for (let x = 0; x < Math.min(w, mapa.largura); x++) v[y * w + x] = gr.v[y * mapa.largura + x]; gr.v = v; }
  for (const k of mapa.camadas) if (k.tipo === 'ladrilhos') k.itens = k.itens.filter(([x, y]) => x < w && y < h);
  mapa.largura = w; mapa.altura = h; ui.sel = null; montarTudo();
}

// ------------------------------------------------------------ painel da direita: selecionado
function montarSel() {
  const box = $('mpSel'), o = selecionado();
  if (!o) { box.innerHTML = '<span class="dica">Nada. Use a ferramenta Selecionar (V) e clique num objeto, marcador ou colisão.</span>'; return; }
  const s = ui.sel, num = (id, rot, v) => `<label>${rot} <input type="number" id="${id}" value="${v}" style="width:58px"></label>`;
  let h = '';
  if (s.tipo === 'obj') {
    h = `<b>Objeto</b> <span class="dica">camada ${escHtml(mapa.camadas[s.camada].nome)}</span>
      <div class="campo"><label>Tipo</label><input type="text" id="mpSelTipo" list="mpTiposPeca" value="${escHtml(o.tipo || '')}" placeholder="(o jogo usa para saber o que é)"></div>
      <div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}</div>
      <div class="linha">${num('mpSelAx', 'Apoio X', o.ax)}${num('mpSelAy', 'Apoio Y', o.ay)}</div>
      <div class="linha">${num('mpSelN', 'Quadros', o.n || 1)}${num('mpSelFps', 'Vel.', o.fps || 0)}</div>
      <label class="linha dica"><input type="checkbox" id="mpSelChao" ${o.chao ? 'checked' : ''}> No chão (desenha antes dos outros)</label>
      <span class="dica">Recorte: ${escHtml(mapa.folhas[o.f] || '?')} (${o.sx}, ${o.sy}, ${o.w}×${o.h})</span>`;
  } else if (s.tipo === 'mar') {
    h = `<b>Marcador</b><div class="campo"><label>Tipo</label><input type="text" id="mpSelTipo" list="mpMarcTipos2" value="${escHtml(o.tipo || '')}"></div>
      <datalist id="mpMarcTipos2">${bib.marcadores.map((m) => `<option value="${escHtml(m.tipo)}">${escHtml(m.nome || '')}</option>`).join('')}</datalist>
      <div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}</div>`;
  } else {
    h = o.t === 'c' ? `<b>Colisão redonda</b><div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}${num('mpSelR', 'Raio', o.r)}</div>`
      : `<b>Colisão</b><div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}</div><div class="linha">${num('mpSelW', 'Larg.', o.w)}${num('mpSelH', 'Alt.', o.h)}</div>`;
  }
  h += '<div class="linha"><button id="mpSelDup" title="Ctrl+D">Duplicar</button><button id="mpSelApaga" class="perigo" title="Delete">Apagar</button></div>';
  box.innerHTML = h;
  const liga = (id, campo, conv = (v) => Math.round(+v || 0)) => { const el = $(id); if (el) el.onchange = (e) => { guardar(); const v = conv(e.target.value); if (v === undefined) delete o[campo]; else o[campo] = v; }; };
  liga('mpSelX', 'x'); liga('mpSelY', 'y'); liga('mpSelAx', 'ax'); liga('mpSelAy', 'ay'); liga('mpSelR', 'r'); liga('mpSelW', 'w'); liga('mpSelH', 'h');
  liga('mpSelN', 'n', (v) => (+v > 1 ? Math.round(+v) : undefined)); liga('mpSelFps', 'fps', (v) => (+v > 0 ? +v : undefined));
  liga('mpSelTipo', 'tipo', (v) => v.trim() || undefined);
  const ch = $('mpSelChao'); if (ch) ch.onchange = (e) => { guardar(); if (e.target.checked) o.chao = true; else delete o.chao; };
  $('mpSelDup').onclick = duplicarSel; $('mpSelApaga').onclick = apagarSel;
}
function montarSelValores() {
  const o = selecionado(); if (!o) return;
  for (const [id, k] of [['mpSelX', 'x'], ['mpSelY', 'y']]) { const el = $(id); if (el && document.activeElement !== el) el.value = o[k]; }
}

// ------------------------------------------------------------ painel da direita: peças e folha
function montarPecas() {
  const box = $('mpPecas'), busca = $('mpBuscaPeca').value.trim().toLowerCase();
  box.innerHTML = '';
  $('mpTiposPeca').innerHTML = bib.pecas.map((p) => `<option value="${escHtml(p.nome)}">`).join('');
  if (!bib.pecas.length) { box.innerHTML = '<p class="dica">Sem biblioteca de peças. Um jogo pode ter uma (campo “biblioteca” do editor.json); sem ela, recorte direto da folha abaixo.</p>'; return; }
  const lista = bib.pecas.filter((p) => !busca || p.nome.toLowerCase().includes(busca)).slice(0, 240);
  for (const p of lista) {
    const b = document.createElement('button'); b.className = 'peca' + (ui.pincel && ui.pincel.tipo === p.nome ? ' ativo' : ''); b.title = p.nome;
    const [c, gc] = canvasDe(40, 40); b.append(c);
    const s = document.createElement('span'); s.textContent = p.nome; b.append(s);
    const desenhar = (im) => { const z = Math.min(40 / p.w, 40 / p.h, 2); gc.imageSmoothingEnabled = false; gc.drawImage(im, p.x, p.y, p.w, p.h, (40 - p.w * z) / 2, (40 - p.h * z) / 2, p.w * z, p.h * z); };
    const im = imagem(p.folha); if (im) desenhar(im); else imgs.get(p.folha)?.then(desenhar).catch(() => {});
    b.onclick = () => {
      ui.pincel = { f: p.folha, sx: p.x, sy: p.y, w: p.w, h: p.h, ax: p.ax ?? Math.round(p.w / 2), ay: p.ay ?? p.h, n: p.n || 1, tipo: p.nome };
      if (ui.ferr !== 'ladrilho') trocarFerramenta('objeto');
      montarPecas(); mostrarPincel();
    };
    box.append(b);
  }
}
$('mpBuscaPeca').oninput = () => montarPecas();

const fl = { c: '', z: 2, x: 0, y: 0, arr: null, pan: null, grade: 0 }; // folha aberta à direita
const fcv = $('mpFolhaCv'), fg = fcv.getContext('2d');
function montarFolhas() {
  const sel = $('mpFolha'), busca = $('mpBuscaFolha').value.trim().toLowerCase();
  const lista = projeto.imagens().map((a) => a.caminho).filter((c) => !busca || c.toLowerCase().includes(busca)).slice(0, 500);
  sel.innerHTML = '<option value="">(escolha uma imagem)</option>' + lista.map((c) => `<option ${c === fl.c ? 'selected' : ''}>${escHtml(c)}</option>`).join('');
}
$('mpBuscaFolha').oninput = () => montarFolhas();
$('mpFolha').onchange = (e) => { fl.c = e.target.value; fl.x = 0; fl.y = 0; if (fl.c) imagem(fl.c); };
$('mpFolhaGrade').onchange = (e) => { fl.grade = +e.target.value; };
const passoFolha = () => fl.grade || (mapa ? mapa.ladrilho : 16);
function quadroFolha() {
  requestAnimationFrame(quadroFolha);
  if ($('vistaMapas').hidden) return;
  const r = fcv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (fcv.width !== Math.round(r.width * dpr) || fcv.height !== Math.round(r.height * dpr)) { fcv.width = Math.round(r.width * dpr); fcv.height = Math.round(r.height * dpr); }
  fg.setTransform(1, 0, 0, 1, 0, 0); fg.fillStyle = '#0e0f13'; fg.fillRect(0, 0, fcv.width, fcv.height);
  const im = fl.c && prontas.get(fl.c); if (!im) return;
  fg.setTransform(fl.z * dpr, 0, 0, fl.z * dpr, -fl.x * fl.z * dpr, -fl.y * fl.z * dpr); fg.imageSmoothingEnabled = false;
  fg.fillStyle = '#2b3040'; fg.fillRect(0, 0, im.width, im.height); fg.drawImage(im, 0, 0);
  const p = passoFolha();
  if (p > 1 && fl.z * p >= 6) { fg.strokeStyle = 'rgba(255,255,255,0.15)'; fg.lineWidth = 1 / fl.z; fg.beginPath(); for (let x = 0; x <= im.width; x += p) { fg.moveTo(x, 0); fg.lineTo(x, im.height); } for (let y = 0; y <= im.height; y += p) { fg.moveTo(0, y); fg.lineTo(im.width, y); } fg.stroke(); }
  const s = fl.arr ? retFolha() : ui.pincel && ui.pincel.f === fl.c ? { x: ui.pincel.sx, y: ui.pincel.sy, w: ui.pincel.w, h: ui.pincel.h } : null;
  if (s) { fg.strokeStyle = '#f2b33d'; fg.lineWidth = 2 / fl.z; fg.strokeRect(s.x, s.y, s.w, s.h); }
}
function retFolha() {
  const a = fl.arr, p = passoFolha();
  const x0 = Math.floor(Math.min(a.x0, a.x1) / p) * p, y0 = Math.floor(Math.min(a.y0, a.y1) / p) * p;
  const x1 = (Math.floor(Math.max(a.x0, a.x1) / p) + 1) * p, y1 = (Math.floor(Math.max(a.y0, a.y1) / p) + 1) * p;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const naFolha = (e) => { const r = fcv.getBoundingClientRect(); return [fl.x + (e.clientX - r.left) / fl.z, fl.y + (e.clientY - r.top) / fl.z]; };
fcv.addEventListener('contextmenu', (e) => e.preventDefault());
fcv.addEventListener('pointerdown', (e) => {
  if (!fl.c) return;
  fcv.setPointerCapture(e.pointerId);
  if (e.button !== 0) { fl.pan = { mx: e.clientX, my: e.clientY, x: fl.x, y: fl.y }; return; }
  const [x, y] = naFolha(e); fl.arr = { x0: x, y0: y, x1: x, y1: y };
});
fcv.addEventListener('pointermove', (e) => {
  if (fl.pan) { fl.x = fl.pan.x - (e.clientX - fl.pan.mx) / fl.z; fl.y = fl.pan.y - (e.clientY - fl.pan.my) / fl.z; return; }
  if (fl.arr) { const [x, y] = naFolha(e); fl.arr.x1 = x; fl.arr.y1 = y; }
});
fcv.addEventListener('pointerup', () => {
  if (fl.arr) {
    const s = retFolha(); fl.arr = null;
    ui.pincel = { f: fl.c, sx: s.x, sy: s.y, w: s.w, h: s.h, ax: Math.round(s.w / 2), ay: s.h, n: 1, tipo: '' };
    if (ui.ferr !== 'ladrilho' && ui.ferr !== 'objeto') trocarFerramenta('ladrilho');
    montarPecas(); mostrarPincel();
  }
  fl.pan = null;
});
fcv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = fcv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const wx = fl.x + mx / fl.z, wy = fl.y + my / fl.z;
  fl.z = clamp(fl.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 0.25, 12); fl.x = wx - mx / fl.z; fl.y = wy - my / fl.z;
}, { passive: false });
function mostrarPincel() {
  const p = ui.pincel;
  $('mpPincel').textContent = p ? `${p.tipo ? p.tipo + ' · ' : ''}${p.f.split('/').pop()} (${p.sx}, ${p.sy}, ${p.w}×${p.h})` : 'nada';
}

// ------------------------------------------------------------ geral
function montarLista() {
  const sel = $('mpLista'), lista = arquivosMapas();
  sel.innerHTML = `<option value="">${lista.length ? '(escolha um mapa)' : '(nenhum mapa ainda)'}</option>` + lista.map((c) => `<option ${c === caminho ? 'selected' : ''}>${escHtml(c)}</option>`).join('');
  if (caminho && !lista.includes(caminho)) sel.insertAdjacentHTML('beforeend', `<option selected>${escHtml(caminho)} (novo)</option>`);
}
function atualizarInfo() {
  $('mpInfo').textContent = mapa ? `${caminho} · ${mapa.largura}×${mapa.altura} células de ${mapa.ladrilho}px${sujo() ? ' · não salvo' : ''}` : '';
  $('mpVazio').hidden = !!mapa;
}
function montarTudo() { montarLista(); montarFerramentas(); montarOpcoes(); montarCamadas(); montarPropsMapa(); montarSel(); atualizarInfo(); }
setInterval(() => { if (!$('vistaMapas').hidden) atualizarInfo(); }, 1000);
export const mostrarMapas = () => { if (mapa && !$('mpCv').dataset.visto) { $('mpCv').dataset.visto = '1'; centralizar(); } };

export async function definirProjetoMapas(p) {
  projeto = p; mapa = null; caminho = ''; salvoTxt = ''; imgs.clear(); prontas.clear(); ui.pincel = null; fl.c = '';
  bib = { pecas: [], marcadores: [] };
  if (p.cfg.biblioteca && p.arquivos.some((a) => a.caminho === p.cfg.biblioteca)) {
    try { bib = Object.assign(bib, JSON.parse(new TextDecoder().decode(await p.fonte.ler(p.cfg.biblioteca)))); } catch (e) { toast(`${p.cfg.biblioteca} com erro: ${e.message}`); }
  }
  for (const f of new Set(bib.pecas.map((x) => x.folha))) imagem(f);
  montarFolhas(); montarPecas(); mostrarPincel(); montarTudo();
}
// Arte salva no pixel art: o mapa e as peças já mostram a nova.
window.addEventListener('arte-salva', (e) => {
  const c = e.detail.caminho;
  if (!projeto || !imgs.has(c)) return;
  imgs.delete(c); prontas.delete(c); imagem(c);
  if (bib.pecas.some((p) => p.folha === c)) imgs.get(c).then(() => montarPecas()).catch(() => {});
});
requestAnimationFrame(quadro); requestAnimationFrame(quadroFolha);
