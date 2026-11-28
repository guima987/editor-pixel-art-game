// Aba Mapas: mapas de ladrilhos em arquivos .json do projeto (pasta "mapas" do editor.json).
// Um mapa tem: tamanho em células, camadas de ladrilhos e de objetos (recortes de qualquer PNG, com ponto de
// apoio e um "tipo" que o jogo entende), grades (um valor por célula: terreno, água… que o jogo desenha do seu
// jeito), colisões (retângulos e círculos), marcadores (inimigos, pontos de início…) e propriedades livres.
// Formato do arquivo:
// { "versao": 1, "nome": "…", "largura": 30, "altura": 20, "ladrilho": 16, "fundo": "#4f8a3b",
//   "folhas": ["assets/tiles.png", …],
//   "grades": [{ "nome": "agua", "cor": "#3d7fd1", "dados": "RLE: valor,quantos,valor,quantos…" }],
//   "camadas": [{ "nome": "Chão", "tipo": "ladrilhos", "itens": [[x, y, folha, sx, sy, giro?], …] },   giro: 1 espelhado ↔, 2 ↕, +4 por 90°
//               { "nome": "Objetos", "tipo": "objetos", "itens": [{ "f", "sx", "sy", "w", "h", "ax", "ay", "x", "y", "tipo", "n", "fps", "chao", "fh", "fv", "rot" }] },
//               { "nome": "Por cima", "tipo": "ladrilhos", "frente": true, "itens": [] }],
//   "colisoes": [{ "x", "y", "w", "h" } | { "t": "c", "x", "y", "r" }],
//   "marcadores": [{ "tipo": "inimigo", "x", "y" }],
//   "zonas": [{ "nome", "tipo": "zona"|"porta", "x", "y", "w", "h", "destino": "mapas/outro.json", "props" }],
//   "props": { "chave": "valor" } }
import { $, clamp, temCtrl, toast, escHtml, imagemDeBytes, alterados, canvasDe, imagemDoProjeto, perguntar, confirmar } from './util.js';
import { icone } from './icones.js';
import { DICAS_MAPA } from './dicas.js';
import { NOVOS } from './usarNoJogo.js';
import { registrar } from './comandos.js';
import { jogoParaMoldura, dadosInterface, SANDBOX_JOGO } from './interface.js';
import { historico, abrirVersoes } from './versoes.js';

let projeto = null, bib = { pecas: [], marcadores: [] };
let mapa = null, caminho = '', salvoTxt = '';
const imgs = new Map(); // caminho -> Promise<Image>
const prontas = new Map(); // caminho -> Image (já carregada)
const cv = $('mpCv'), gPrincipal = cv.getContext('2d');
let g = gPrincipal; // o minimapa troca por um instante
const cam = { x: 0, y: 0, z: 2 };
const ui = {
  ferr: 'sel', camada: 0, grade: 0, gradeTam: 1, marcador: '', encaixe: true,
  pincel: null, // { f: caminho da folha, sx, sy, w, h, ax, ay, n, tipo }
  vis: { grades: true, colisoes: true, marcadores: true, grade: true, jogo: true }, ocultas: new Set(),
  variantes: [], // pincel aleatório: várias peças, sorteia uma a cada vez
  clip: null, colando: false, ultimaCaixa: null, // carimbo
  sel: null, // { tipo: 'obj'|'col'|'mar', camada, i }
  grupo: [], // seleção de vários: [{ tipo, camada, o }]
  alvo: 'ladrilho', // balde e retângulo: 'ladrilho' ou 'terreno'
  largCaminho: 2, // ferramenta de caminho: largura em células
  vis2: { zonas: true },
  mouse: { x: -1, y: -1, wx: 0, wy: 0, dentro: false }, arr: null, pan: null, espaco: false,
};
const FERR = [
  ['sel', 'Selecionar', 'V'], ['ladrilho', 'Ladrilho', 'B'], ['borracha', 'Borracha', 'E'],
  ['objeto', 'Objeto', 'O'], ['grade', 'Terreno', 'G'], ['colRet', 'Colisão ▭', 'R'],
  ['colCirc', 'Colisão ◯', 'C'], ['marcador', 'Marcador', 'M'], ['balde', 'Balde', 'F'], ['retangulo', 'Retângulo', 'U'], ['caminho', 'Caminho', 'K'], ['zona', 'Zona/porta', 'A'], ['mao', 'Mover tela', 'H'],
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
  m.folhas ||= []; m.camadas ||= []; m.colisoes ||= []; m.marcadores ||= []; m.props ||= {}; m.zonas ||= [];
  m.grades = (m.grades || []).map((gr) => ({ nome: gr.nome, cor: gr.cor || '#888888', v: gr.v || unrle(gr.dados, n) }));
  if (!m.camadas.length) m.camadas.push({ nome: 'Chão', tipo: 'ladrilhos', itens: [] }, { nome: 'Objetos', tipo: 'objetos', itens: [] });
  return m;
}
async function abrir(c) {
  if (sujo() && !await confirmar('O mapa aberto tem mudanças não salvas. Abrir outro mesmo assim?')) { $('mpLista').value = caminho; return; }
  let m;
  try { m = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c))); } catch (e) { toast(`Não deu para abrir ${c}: ${e.message}`); return; }
  if (!m.largura || !m.altura) { toast(`${c} não parece um mapa (falta largura e altura).`); return; }
  mapa = preparar(m); caminho = c; salvoTxt = serializar(mapa);
  pilha.length = 0; refazer.length = 0; ui.sel = null; ui.camada = Math.max(0, mapa.camadas.findIndex((k) => k.tipo === 'objetos'));
  for (const f of mapa.folhas) imagem(f);
  for (const p of bib.pecas.slice(0, 1)) imagem(p.folha);
  try { localStorage.setItem('editorpx:ultimoMapa:' + projeto.fonte.nome, c); } catch { /* sem armazenamento */ }
  centralizar(); montarTudo();
}
async function novo() {
  if (sujo() && !await confirmar('O mapa aberto tem mudanças não salvas. Criar outro mesmo assim?')) return;
  const nome = await perguntar('Nome do arquivo do mapa novo:', 'novo-mapa');
  if (!nome) return;
  const t = await perguntar('Tamanho em células (largura x altura):', '30x20');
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
  const txt = prepararSalvar();
  try {
    $('mpSalvar').disabled = true;
    await projeto.fonte.gravar(caminho, txt, `Editor de mapas: ${caminho}`);
    depoisDeSalvar(txt);
    toast(`Mapa salvo: ${caminho}`);
  } catch (e) { toast('Não deu para salvar: ' + e.message); } finally { $('mpSalvar').disabled = false; atualizarInfo(); }
}
function depoisDeSalvar(txt) { salvoTxt = txt; if (!projeto.arquivos.some((a) => a.caminho === caminho)) { projeto.arquivos.push({ caminho, tamanho: txt.length }); montarLista(); } atualizarInfo(); }
function prepararSalvar() {
  // Folhas que nenhum item usa saem da lista (os índices são refeitos).
  const usadas = new Set();
  for (const k of mapa.camadas) for (const it of k.itens) usadas.add(k.tipo === 'ladrilhos' ? it[2] : it.f);
  const novas = mapa.folhas.filter((_, i) => usadas.has(i)), ind = new Map(mapa.folhas.map((f, i) => [i, novas.indexOf(f)]));
  for (const k of mapa.camadas) for (const it of k.itens) { if (k.tipo === 'ladrilhos') it[2] = ind.get(it[2]); else it.f = ind.get(it.f); }
  mapa.folhas = novas;
  return serializar(mapa);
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
// Câmera: com a aba escondida a tela não tem tamanho; o pedido fica guardado e é feito quando ela aparecer.
let camPendente = null;
function focar(x0, y0, x1, y1) {
  const r = cv.getBoundingClientRect();
  if (!r.width) { camPendente = [x0, y0, x1, y1]; return; }
  camPendente = null;
  cam.z = Math.max(0.5, Math.min(6, Math.min((r.width - 80) / Math.max(48, x1 - x0), (r.height - 80) / Math.max(48, y1 - y0))));
  cam.x = (x0 + x1) / 2 - r.width / 2 / cam.z; cam.y = (y0 + y1) / 2 - r.height / 2 / cam.z;
}
function centralizar() {
  if (!mapa) return;
  const W = mapa.largura * mapa.ladrilho, H = mapa.altura * mapa.ladrilho, r = cv.getBoundingClientRect();
  if (!r.width) { camPendente = 'centro'; return; }
  camPendente = null;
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
// Recorte com espelho e giro em volta do ponto de apoio (gira primeiro o espelho, depois os 90°).
function recorte(im, sx, sy, w, h, x, y, ax, ay, fh, fv, rot) {
  if (!fh && !fv && !rot) { g.drawImage(im, sx, sy, w, h, Math.round(x - ax), Math.round(y - ay), w, h); return; }
  g.save(); g.translate(Math.round(x), Math.round(y)); if (rot) g.rotate(rot * Math.PI / 2); if (fh || fv) g.scale(fh ? -1 : 1, fv ? -1 : 1);
  g.drawImage(im, sx, sy, w, h, -ax, -ay, w, h); g.restore();
}
function desenharObj(o, alfa = 1) {
  const im = prontas.get(mapa.folhas[o.f]); if (!im) { imagem(mapa.folhas[o.f]); return; }
  g.globalAlpha = alfa;
  recorte(im, o.sx, o.sy, o.w, o.h, o.x, o.y, o.ax, o.ay, o.fh, o.fv, o.rot);
  g.globalAlpha = 1;
}
function desenharLadrilho(T, [x, y, f, sx, sy, t]) {
  const im = prontas.get(mapa.folhas[f]); if (!im) { imagem(mapa.folhas[f]); return; }
  if (!t) g.drawImage(im, sx, sy, T, T, x * T, y * T, T, T);
  else recorte(im, sx, sy, T, T, x * T + T / 2, y * T + T / 2, T / 2, T / 2, t & 1, t & 2, (t >> 2) & 3);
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
// Autotile: para cada célula do terreno, a peça de borda certa olhando os vizinhos (bloco 3×3 de bordas e,
// logo abaixo, 2×2 de cantos de dentro — o modelo mais comum dos pacotes de pixel art; fora do mapa conta como cheio).
function pecaAuto(v, W, H, x, y) {
  const tem = (a, b) => (a < 0 || b < 0 || a >= W || b >= H ? 1 : v[b * W + a]);
  const n = tem(x, y - 1), s = tem(x, y + 1), o = tem(x - 1, y), l = tem(x + 1, y);
  if (n && s && o && l) {
    if (!tem(x + 1, y + 1)) return [0, 3];
    if (!tem(x - 1, y + 1)) return [1, 3];
    if (!tem(x + 1, y - 1)) return [0, 4];
    if (!tem(x - 1, y - 1)) return [1, 4];
    return [1, 1];
  }
  return [!o && l ? 0 : o && !l ? 2 : 1, !n && s ? 0 : n && !s ? 2 : 1];
}
function desenharTerreno(v, esp, im, T) {
  const W = mapa.largura, H = mapa.altura;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!v[y * W + x]) continue;
    let [cx, cy] = pecaAuto(v, W, H, x, y), sx, sy;
    if (cy >= 3 && esp.cantos === null) { cx = 1; cy = 1; }
    if (cx === 1 && cy === 1 && esp.centro) { sx = esp.centro.x; sy = esp.centro.y; }
    else if (cy >= 3 && esp.cantos) { sx = esp.cantos.x + cx * T; sy = esp.cantos.y + (cy - 3) * T; }
    else { sx = esp.x + cx * T; sy = esp.y + cy * T; }
    g.drawImage(im, sx, sy, T, T, x * T, y * T, T, T);
  }
}
function caixaObj(o) {
  if (!o.rot && !o.fh && !o.fv) return { x: o.x - o.ax, y: o.y - o.ay, w: o.w, h: o.h };
  // Caixa do objeto girado: os quatro cantos transformados
  const c = Math.round(Math.cos(o.rot * Math.PI / 2 || 0)), s = Math.round(Math.sin(o.rot * Math.PI / 2 || 0));
  const xs = [], ys = [];
  for (const [px_, py_] of [[-o.ax, -o.ay], [o.w - o.ax, -o.ay], [-o.ax, o.h - o.ay], [o.w - o.ax, o.h - o.ay]]) {
    const qx = o.fh ? -px_ : px_, qy = o.fv ? -py_ : py_;
    xs.push(o.x + qx * c - qy * s); ys.push(o.y + qx * s + qy * c);
  }
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}
function desenharConteudo(T, W, H) {
  g.fillStyle = mapa.fundo || '#2b3040'; g.fillRect(0, 0, W, H);
  const ter = bib.terrenos || {}, comJogo = ui.vis.jogo && Object.keys(ter).length;
  // Chão de base do jogo (ex.: grama), se a biblioteca disser qual é
  const base = comJogo && ter.base && ter.base[mapa.props.base || 'grama'];
  if (base) { const im = imagem(base.folha); if (im) for (let y = 0; y < mapa.altura; y++) for (let x = 0; x < mapa.largura; x++) g.drawImage(im, base.x, base.y, T, T, x * T, y * T, T, T); }
  // Terrenos: com o desenho do jogo (bordas e cantos escolhidos sozinhos) ou como cor por célula
  if (ui.vis.grades) {
    const ordem = mapa.grades.map((gr, k) => [gr, k]).sort((a, b) => ((ter[a[0].nome]?.ordem ?? 50) - (ter[b[0].nome]?.ordem ?? 50)));
    for (const [gr, k] of ordem) {
      if (ui.ocultas.has('g' + k)) continue;
      const esp = comJogo && ter[gr.nome], im = esp && imagem(esp.folha);
      if (im) { desenharTerreno(gr.v, esp, im, T); continue; }
      g.fillStyle = gr.cor; g.globalAlpha = 0.85;
      for (let y = 0; y < mapa.altura; y++) for (let x = 0; x < mapa.largura; x++) if (gr.v[y * mapa.largura + x]) g.fillRect(x * T, y * T, T, T);
      g.globalAlpha = 1;
    }
  }
  // Camadas na ordem: ladrilhos e objetos (objetos ordenados pela base; os de chão antes)
  mapa.camadas.forEach((k, ci) => {
    if (ui.ocultas.has('c' + ci)) return;
    const alfa = ci === ui.camada || ui.ferr === 'sel' ? 1 : 0.9;
    if (k.tipo === 'ladrilhos') {
      for (const it of k.itens) desenharLadrilho(T, it);
    } else {
      const ord = k.itens.map((o, i) => [o, i]).sort((a, b) => (b[0].chao ? 1 : 0) - (a[0].chao ? 1 : 0) || a[0].y - b[0].y);
      for (const [o] of ord) desenharObj(o, alfa);
    }
  });
  if (ui.vis2.zonas) for (const z of mapa.zonas) {
    const porta = z.tipo === 'porta';
    g.fillStyle = porta ? 'rgba(242,179,61,0.18)' : 'rgba(74,163,255,0.14)'; g.fillRect(z.x, z.y, z.w, z.h);
    g.strokeStyle = porta ? '#f2b33d' : '#4aa3ff'; g.lineWidth = 1 / cam.z; g.setLineDash([5 / cam.z, 3 / cam.z]); g.strokeRect(z.x, z.y, z.w, z.h); g.setLineDash([]);
    g.fillStyle = porta ? '#f2b33d' : '#9cc9ff'; g.font = `${Math.max(5, 11 / cam.z)}px system-ui`; g.textAlign = 'left';
    g.fillText((porta ? '🚪 ' : '') + (z.nome || '') + (porta && z.destino ? ` → ${z.destino.split('/').pop().replace(/\.json$/, '')}` : ''), z.x + 2 / cam.z, z.y + 12 / cam.z);
  }
  if (ui.vis.colisoes) {
    g.fillStyle = COR_COLISAO;
    for (const c of mapa.colisoes) { g.beginPath(); if (c.t === 'c') g.arc(c.x, c.y, c.r, 0, Math.PI * 2); else g.rect(c.x, c.y, c.w, c.h); g.fill(); }
  }
  if (ui.vis.marcadores) mapa.marcadores.forEach((m, i) => desenharMarcador(m, (ui.sel && ui.sel.tipo === 'mar' && ui.sel.i === i) || ui.grupo.some((r) => r.o === m)));
}
function quadro() {
  requestAnimationFrame(quadro);
  if ($('vistaMapas').hidden) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0e0f13'; g.fillRect(0, 0, cv.width, cv.height);
  if (!mapa) return;
  if (camPendente && r.width) { const p = camPendente; camPendente = null; if (p === 'centro') centralizar(); else focar(...p); }
  const T = mapa.ladrilho, W = mapa.largura * T, H = mapa.altura * T;
  g.setTransform(cam.z * dpr, 0, 0, cam.z * dpr, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
  g.imageSmoothingEnabled = false;
  desenharConteudo(T, W, H);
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
  if (ui.grupo.length) {
    g.strokeStyle = '#4aa3ff'; g.lineWidth = 1.5 / cam.z; g.setLineDash([4 / cam.z, 3 / cam.z]);
    for (const r of ui.grupo) { const o = r.o; g.beginPath(); if (r.tipo === 'obj') { const b = caixaObj(o); g.rect(b.x, b.y, b.w, b.h); } else if (r.tipo === 'col') { if (o.t === 'c') g.arc(o.x, o.y, o.r, 0, Math.PI * 2); else g.rect(o.x, o.y, o.w, o.h); } else g.arc(o.x, o.y, 6, 0, Math.PI * 2); g.stroke(); }
    g.setLineDash([]);
  }
  if (ui.arr && ui.arr.zona) { const q = retMundo(ui.arr.wx, ui.arr.wy, ui.mouse.wx, ui.mouse.wy); g.strokeStyle = '#4aa3ff'; g.lineWidth = 1 / cam.z; g.strokeRect(q.x, q.y, q.w, q.h); }
  if (ui.arr && (ui.arr.caixa || ui.arr.ret)) { // retângulo de seleção ou de pintura
    const a = ui.arr, r_ = a.caixa ? retMundo(a.wx, a.wy, ui.mouse.wx, ui.mouse.wy) : retCelulas(a.cx, a.cy, Math.floor(ui.mouse.wx / T), Math.floor(ui.mouse.wy / T));
    g.fillStyle = 'rgba(74,163,255,0.12)'; g.strokeStyle = '#4aa3ff'; g.lineWidth = 1 / cam.z;
    if (a.caixa) { g.fillRect(r_.x, r_.y, r_.w, r_.h); g.strokeRect(r_.x, r_.y, r_.w, r_.h); }
    else { g.fillRect(r_.x0 * T, r_.y0 * T, (r_.x1 - r_.x0 + 1) * T, (r_.y1 - r_.y0 + 1) * T); g.strokeRect(r_.x0 * T, r_.y0 * T, (r_.x1 - r_.x0 + 1) * T, (r_.y1 - r_.y0 + 1) * T); }
  }
  desenharDestaques();
  // Prévia da ferramenta
  const { wx, wy } = ui.mouse;
  if (ui.colando && ui.clip && ui.mouse.dentro) desenharClip(Math.floor(wx / T), Math.floor(wy / T));
  if (ui.mouse.dentro && !ui.pan) {
    const cx = Math.floor(wx / T), cy = Math.floor(wy / T), p = ui.pincel;
    if ((ui.ferr === 'ladrilho' || ui.ferr === 'balde') && p) {
      const im = prontas.get(p.f), cel = celulasPincel(p);
      g.globalAlpha = 0.6;
      if (im) for (const c of cel) recorte(im, c.sx, c.sy, T, T, (cx + c.di) * T + T / 2, (cy + c.dj) * T + T / 2, T / 2, T / 2, p.fh, p.fv, p.rot);
      g.globalAlpha = 1;
      const [pw, ph] = tamPincel(p); g.strokeStyle = '#f2b33d'; g.strokeRect(cx * T, cy * T, pw * T, ph * T);
    } else if (ui.ferr === 'objeto' && p) {
      const [px_, py_] = posObjeto(wx, wy), im = prontas.get(p.f);
      if (im) { g.globalAlpha = 0.6; recorte(im, p.sx, p.sy, p.w, p.h, px_, py_, p.ax, p.ay, p.fh, p.fv, p.rot); g.globalAlpha = 1; }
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
// Células do pincel (recorte de vários ladrilhos) já espelhadas e giradas: destino (di, dj) e origem (sx, sy).
function celulasPincel(p) {
  const T = mapa.ladrilho, cw = Math.max(1, Math.round(p.w / T)), ch = Math.max(1, Math.round(p.h / T)), out = [];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    let di = p.fh ? cw - 1 - i : i, dj = p.fv ? ch - 1 - j : j, w = cw, h = ch;
    for (let r = 0; r < (p.rot || 0); r++) { [di, dj, w, h] = [h - 1 - dj, di, h, w]; }
    out.push({ di, dj, sx: p.sx + i * T, sy: p.sy + j * T });
  }
  return out;
}
const tamPincel = (p) => { const T = mapa.ladrilho, cw = Math.max(1, Math.round(p.w / T)), ch = Math.max(1, Math.round(p.h / T)); return (p.rot || 0) % 2 ? [ch, cw] : [cw, ch]; };
const giroPincel = (p) => (p.fh ? 1 : 0) | (p.fv ? 2 : 0) | ((p.rot || 0) << 2);
function porLadrilho(k, x, y, f, sx, sy, t) {
  if (x < 0 || y < 0 || x >= mapa.largura || y >= mapa.altura) return;
  k.itens = k.itens.filter((it) => it[0] !== x || it[1] !== y);
  if (f >= 0) k.itens.push(t ? [x, y, f, sx, sy, t] : [x, y, f, sx, sy]);
}
function pintarLadrilho(cx, cy, apagar) {
  const k = camadaAtiva(); if (!k || k.tipo !== 'ladrilhos') { toast('Escolha uma camada de ladrilhos.'); return false; }
  if (apagar) { porLadrilho(k, cx, cy, -1); return true; }
  const p = sortear(), f = folhaIdx(p.f), t = giroPincel(p);
  for (const c of celulasPincel(p)) porLadrilho(k, cx + c.di, cy + c.dj, f, c.sx, c.sy, t);
  return true;
}
// Ladrilho do padrão do pincel para a célula (x, y), com o padrão começando em (x0, y0).
function padraoEm(p, x0, y0) {
  const cel = celulasPincel(p), [pw, ph] = tamPincel(p), mapaCel = new Map(cel.map((c) => [`${c.di},${c.dj}`, c]));
  return (x, y) => mapaCel.get(`${((x - x0) % pw + pw) % pw},${((y - y0) % ph + ph) % ph}`);
}
// Balde: preenche as células ligadas que têm o mesmo ladrilho (ou o mesmo terreno).
function baldeMapa(cx, cy, apagar) {
  if (cx < 0 || cy < 0 || cx >= mapa.largura || cy >= mapa.altura) return false;
  const W = mapa.largura, H = mapa.altura, vistos = new Uint8Array(W * H), fila = [[cx, cy]], cels = [];
  let chave;
  if (ui.alvo === 'terreno') {
    const gr = mapa.grades[ui.grade]; if (!gr) { toast('Este mapa não tem terrenos.'); return false; }
    const alvo = gr.v[cy * W + cx]; chave = (x, y) => gr.v[y * W + x] === alvo;
  } else {
    const k = camadaAtiva(); if (!k || k.tipo !== 'ladrilhos') { toast('Escolha uma camada de ladrilhos.'); return false; }
    if (!ui.pincel && !apagar) { toast('Escolha um ladrilho na folha à direita.'); return false; }
    const porCel = new Map(k.itens.map((it) => [it[1] * W + it[0], `${it[2]}|${it[3]}|${it[4]}|${it[5] || 0}`]));
    const alvo = porCel.get(cy * W + cx) || ''; chave = (x, y) => (porCel.get(y * W + x) || '') === alvo;
  }
  while (fila.length) {
    const [x, y] = fila.pop();
    if (x < 0 || y < 0 || x >= W || y >= H || vistos[y * W + x] || !chave(x, y)) continue;
    vistos[y * W + x] = 1; cels.push([x, y]);
    fila.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  preencher(cels, cx, cy, apagar);
  return true;
}
function preencher(cels, x0, y0, apagar) {
  if (ui.alvo === 'terreno') { const gr = mapa.grades[ui.grade]; if (gr) for (const [x, y] of cels) gr.v[y * mapa.largura + x] = apagar ? 0 : 1; return; }
  const k = camadaAtiva(); if (!k || k.tipo !== 'ladrilhos') return;
  const fora = new Set(cels.map(([x, y]) => y * mapa.largura + x));
  k.itens = k.itens.filter((it) => !fora.has(it[1] * mapa.largura + it[0]));
  if (apagar) return;
  const p = ui.pincel, f = folhaIdx(p.f), t = giroPincel(p), pad = padraoEm(p, x0, y0);
  if (ui.variantes.length > 1) { // aleatório: cada célula sorteia (variações de 1 célula)
    for (const [x, y] of cels) { const v = sortear(), c = celulasPincel(v)[0]; k.itens.push(t ? [x, y, folhaIdx(v.f), c.sx, c.sy, t] : [x, y, folhaIdx(v.f), c.sx, c.sy]); }
    return;
  }
  for (const [x, y] of cels) { const c = pad(x, y); if (c) k.itens.push(t ? [x, y, f, c.sx, c.sy, t] : [x, y, f, c.sx, c.sy]); }
}
const retCelulas = (ax, ay, bx, by) => ({ x0: Math.max(0, Math.min(ax, bx)), y0: Math.max(0, Math.min(ay, by)), x1: Math.min(mapa.largura - 1, Math.max(ax, bx)), y1: Math.min(mapa.altura - 1, Math.max(ay, by)) });
const retMundo = (ax, ay, bx, by) => ({ x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) });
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
  if (ui.vis2.zonas) for (let i = mapa.zonas.length - 1; i >= 0; i--) { const z = mapa.zonas[i]; if (wx >= z.x && wy >= z.y && wx < z.x + z.w && wy < z.y + z.h) return { tipo: 'zon', i }; }
  return null;
}
function selecionado() {
  const s = ui.sel; if (!s || !mapa) return null;
  if (s.tipo === 'obj') return mapa.camadas[s.camada]?.itens[s.i] || null;
  if (s.tipo === 'col') return mapa.colisoes[s.i] || null;
  if (s.tipo === 'mar') return mapa.marcadores[s.i] || null;
  if (s.tipo === 'zon') return mapa.zonas[s.i] || null;
  return null;
}
// Seleção: um item (ui.sel, por índice) ou vários (ui.grupo, por referência).
const listaDe = (r) => (r.tipo === 'obj' ? mapa.camadas[r.camada].itens : r.tipo === 'col' ? mapa.colisoes : r.tipo === 'zon' ? mapa.zonas : mapa.marcadores);
function refDe(s) { const l = listaDe(s); return { tipo: s.tipo, camada: s.camada, o: l[s.i] }; }
const selDe = (r) => ({ tipo: r.tipo, camada: r.camada, i: listaDe(r).indexOf(r.o) });
function refsAtuais() { return ui.grupo.length ? ui.grupo : ui.sel && selecionado() ? [refDe(ui.sel)] : []; }
function definirGrupo(refs) {
  if (refs.length === 1) { ui.sel = selDe(refs[0]); ui.grupo = []; }
  else { ui.sel = null; ui.grupo = refs; }
  montarSel();
}
function apagarSel() {
  const refs = refsAtuais(); if (!refs.length) return;
  guardar();
  for (const r of refs) { const l = listaDe(r), i = l.indexOf(r.o); if (i >= 0) l.splice(i, 1); }
  ui.sel = null; ui.grupo = []; montarSel(); atualizarInfo(); montarCamadas();
}
function duplicarSel() {
  const refs = refsAtuais(); if (!refs.length) return;
  guardar();
  const novos = refs.map((r) => { const c = JSON.parse(JSON.stringify(r.o)); c.x += mapa.ladrilho; c.y += mapa.ladrilho; listaDe(r).push(c); return { ...r, o: c }; });
  definirGrupo(novos); montarCamadas();
}
// X, Y, Z: espelha ↔, ↕ ou gira 90° os objetos escolhidos (ou o pincel, se nada estiver escolhido).
function girar(qual) {
  const refs = refsAtuais().filter((r) => r.tipo === 'obj');
  const muda = (o) => { if (qual === 'h') o.fh = !o.fh || undefined; else if (qual === 'v') o.fv = !o.fv || undefined; else o.rot = ((o.rot || 0) + 1) % 4 || undefined; for (const k of ['fh', 'fv', 'rot']) if (!o[k]) delete o[k]; };
  if (refs.length) { guardar(); refs.forEach((r) => muda(r.o)); montarSel(); return; }
  if (ui.pincel) { muda(ui.pincel); mostrarPincel(); toast(qual === 'z' ? 'Pincel girado 90°' : 'Pincel espelhado'); }
}

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (!mapa) return;
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, [wx, wy] = paraMundo(mx, my);
  const T = mapa.ladrilho, cx = Math.floor(wx / T), cy = Math.floor(wy / T), dir = e.button === 2;
  if (e.button === 1 || ui.espaco || ui.ferr === 'mao') { ui.pan = { mx, my, x: cam.x, y: cam.y }; return; }
  if (ui.colando) { if (dir) ui.colando = false; else { guardar(); colarPedaco(cx, cy); montarCamadas(); } return; }
  const f = ui.ferr;
  if (f === 'sel') {
    const p = pegar(wx, wy), r = p && refDe(p);
    if (e.shiftKey) { // Shift+clique: põe ou tira do grupo
      const refs = refsAtuais().slice();
      if (r) { const j = refs.findIndex((x) => x.o === r.o); if (j >= 0) refs.splice(j, 1); else refs.push(r); }
      if (refs.length) definirGrupo(refs); else { ui.sel = null; ui.grupo = []; montarSel(); }
      return;
    }
    if (r && ui.grupo.some((x) => x.o === r.o)) { guardar(); ui.arr = { wx, wy, grupo: ui.grupo.map((x) => ({ o: x.o, x: x.o.x, y: x.o.y })), mexeu: false }; return; }
    ui.grupo = []; ui.sel = p; montarSel();
    const o = selecionado();
    if (o) { guardar(); ui.arr = { wx, wy, x: o.x, y: o.y, mexeu: false }; }
    else ui.arr = { caixa: true, wx, wy }; // arrastar no vazio: escolher vários com um retângulo
    return;
  }
  if (f === 'balde') { guardar(); if (!baldeMapa(cx, cy, dir)) pilha.pop(); montarCamadas(); return; }
  if (f === 'retangulo') {
    if (ui.alvo === 'ladrilho' && !ui.pincel && !dir) { toast('Escolha um ladrilho na folha à direita.'); return; }
    ui.arr = { ret: true, cx, cy, dir }; return;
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
    const p = sortear(), [x, y] = posObjeto(wx, wy);
    const o = { f: folhaIdx(p.f), sx: p.sx, sy: p.sy, w: p.w, h: p.h, ax: p.ax, ay: p.ay, x, y };
    if (p.tipo) o.tipo = p.tipo;
    if (p.n > 1) { o.n = p.n; o.fps = 6; }
    k.itens.push(o); ui.sel = { tipo: 'obj', camada: ui.camada, i: k.itens.length - 1 }; montarSel();
  } else if (f === 'grade') { guardar(); pintarGrade(cx, cy, dir ? 0 : 1); ui.arr = { grade: dir ? 0 : 1 }; }
  else if (f === 'caminho') { if (!mapa.grades[ui.grade]) { toast('Crie um terreno (ex.: terra ou água) em “+ Terreno”.'); return; } guardar(); pintarCaminho(cx, cy, dir ? 0 : 1); ui.arr = { caminho: dir ? 0 : 1, cx, cy }; }
  else if (f === 'zona') { ui.arr = { zona: true, wx, wy }; }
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
  if (ui.ferr === 'sel' && (a.caixa)) return;
  if (ui.ferr === 'sel' && a.grupo) {
    let dx = wx - a.wx, dy = wy - a.wy;
    if (!a.mexeu && Math.abs(dx) + Math.abs(dy) < 2 / cam.z) return;
    a.mexeu = true;
    if (ui.encaixe && !e.altKey) { dx = Math.round(dx / (T / 2)) * (T / 2); dy = Math.round(dy / (T / 2)) * (T / 2); }
    for (const it of a.grupo) { it.o.x = Math.round(it.x + dx); it.o.y = Math.round(it.y + dy); }
    return;
  }
  if (ui.ferr === 'sel') {
    const o = selecionado(); if (!o) return;
    let dx = wx - a.wx, dy = wy - a.wy;
    if (!a.mexeu && Math.abs(dx) + Math.abs(dy) < 2 / cam.z) return;
    a.mexeu = true;
    if (ui.encaixe && !e.altKey) { dx = Math.round(dx / (T / 2)) * (T / 2); dy = Math.round(dy / (T / 2)) * (T / 2); }
    o.x = Math.round(a.x + dx); o.y = Math.round(a.y + dy); montarSelValores();
  } else if (ui.ferr === 'ladrilho' && (cx !== a.cx || cy !== a.cy)) { pintarLadrilho(cx, cy, a.dir); a.cx = cx; a.cy = cy; }
  else if (ui.ferr === 'grade') pintarGrade(cx, cy, a.grade);
  else if (ui.ferr === 'caminho' && (cx !== a.cx || cy !== a.cy)) { for (const [x, y] of linhaCel(a.cx, a.cy, cx, cy)) pintarCaminho(x, y, a.caminho); a.cx = cx; a.cy = cy; }
  else if (ui.ferr === 'borracha') {
    const k = camadaAtiva();
    if (k && k.tipo === 'objetos') { const p = pegar(wx, wy); if (p && p.tipo === 'obj') mapa.camadas[p.camada].itens.splice(p.i, 1); }
    else if (k) k.itens = k.itens.filter((it) => it[0] !== cx || it[1] !== cy);
  }
});
cv.addEventListener('pointerleave', () => { ui.mouse.dentro = false; });
cv.addEventListener('pointerup', () => {
  if (ui.arr && mapa && ui.ferr === 'zona') {
    const T = mapa.ladrilho, a = ui.arr, x0 = Math.floor(Math.min(a.wx, ui.mouse.wx) / T) * T, y0 = Math.floor(Math.min(a.wy, ui.mouse.wy) / T) * T;
    const x1 = Math.ceil(Math.max(a.wx, ui.mouse.wx) / T) * T, y1 = Math.ceil(Math.max(a.wy, ui.mouse.wy) / T) * T;
    guardar(); mapa.zonas.push({ nome: `Zona ${mapa.zonas.length + 1}`, tipo: 'zona', x: x0, y: y0, w: Math.max(T, x1 - x0), h: Math.max(T, y1 - y0) });
    ui.sel = { tipo: 'zon', i: mapa.zonas.length - 1 }; ui.grupo = []; montarSel();
  }
  if (ui.arr && mapa && (ui.ferr === 'colRet' || ui.ferr === 'colCirc')) {
    const c = colisaoDoArrasto(); guardar(); mapa.colisoes.push(c); ui.sel = { tipo: 'col', i: mapa.colisoes.length - 1 }; montarSel();
  }
  if (ui.arr && ui.ferr === 'sel' && ui.arr.caixa) { // escolher todos dentro do retângulo
    const q = retMundo(ui.arr.wx, ui.arr.wy, ui.mouse.wx, ui.mouse.wy), dentro = (b) => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y;
    const refs = [];
    if (q.w + q.h > 2 / cam.z) {
      if (ui.vis.marcadores) for (const m of mapa.marcadores) if (m.x >= q.x && m.y >= q.y && m.x <= q.x + q.w && m.y <= q.y + q.h) refs.push({ tipo: 'mar', o: m });
      mapa.camadas.forEach((k, ci) => { if (k.tipo === 'objetos' && !ui.ocultas.has('c' + ci)) for (const o of k.itens) if (dentro(caixaObj(o))) refs.push({ tipo: 'obj', camada: ci, o }); });
      if (ui.vis.colisoes) for (const c of mapa.colisoes) if (dentro(c.t === 'c' ? { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 } : c)) refs.push({ tipo: 'col', o: c });
    }
    if (refs.length) definirGrupo(refs);
    ui.ultimaCaixa = q.w + q.h > 2 / cam.z ? q : null;
  } else if (ui.arr && ui.arr.ret) { // retângulo cheio
    const a = ui.arr, q = retCelulas(a.cx, a.cy, Math.floor(ui.mouse.wx / mapa.ladrilho), Math.floor(ui.mouse.wy / mapa.ladrilho)), cels = [];
    for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++) cels.push([x, y]);
    guardar(); preencher(cels, q.x0, q.y0, a.dir);
  } else if (ui.arr && ui.ferr === 'sel' && !ui.arr.mexeu) pilha.pop(); // só clicou: nada mudou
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
  if (k === 'escape') { if (ui.colando) { ui.colando = false; toast('Carimbo guardado.'); return; } ui.sel = null; ui.grupo = []; montarSel(); return; }
  if (ctrl && k === 'c') { e.preventDefault(); copiarPedaco(); return; }
  if (ctrl && k === 'v') { e.preventDefault(); if (ui.clip) { ui.colando = true; toast('Carimbo: clique para pôr (quantas vezes quiser). Esc ou botão direito termina.'); } else toast('Nada copiado: escolha um pedaço com Selecionar (arraste no vazio) e Ctrl+C.'); return; }
  if (!ctrl && (k === 'x' || k === 'y' || k === 'z')) { girar(k === 'x' ? 'h' : k === 'y' ? 'v' : 'z'); return; }
  if (ctrl && k === 'a') { e.preventDefault(); const refs = []; mapa.camadas.forEach((c, ci) => { if (c.tipo === 'objetos' && ci === ui.camada) for (const o of c.itens) refs.push({ tipo: 'obj', camada: ci, o }); }); if (refs.length) definirGrupo(refs); return; }
  const refs = refsAtuais(), mov = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (refs.length && mov) { e.preventDefault(); guardar(); const p = e.shiftKey ? mapa.ladrilho : 1; for (const r of refs) { r.o.x += mov[0] * p; r.o.y += mov[1] * p; } montarSelValores(); return; }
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
    b.innerHTML = `${icone(id === 'borracha' ? 'borracha' : id === 'mao' ? 'mao' : id)}<span class="nome">${nome}</span><span class="tecla">${t}</span>`; b.title = `${nome} (tecla ${t}): ${DICAS_MAPA[id] || ''}`; b.onclick = () => trocarFerramenta(id);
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
  if (ui.ferr === 'balde' || ui.ferr === 'retangulo') {
    box.innerHTML = `<h3>Preencher com</h3><label class="linha"><input type="radio" name="mpAlvo" value="ladrilho" ${ui.alvo === 'ladrilho' ? 'checked' : ''}> Ladrilho do pincel (camada ativa)</label>
      <label class="linha"><input type="radio" name="mpAlvo" value="terreno" ${ui.alvo === 'terreno' ? 'checked' : ''}> Terreno: <select id="mpAlvoGrade">${(mapa?.grades || []).map((gr, i) => `<option value="${i}" ${i === ui.grade ? 'selected' : ''}>${escHtml(gr.nome)}</option>`).join('')}</select></label>
      <span class="dica">${ui.ferr === 'balde' ? 'Clique: enche a área igual ligada. Direito: esvazia.' : 'Arraste: enche o retângulo. Direito: esvazia.'} O padrão do pincel se repete.</span>`;
    box.querySelectorAll('input[name=mpAlvo]').forEach((r) => { r.onchange = () => { ui.alvo = r.value; }; });
    const sg = $('mpAlvoGrade'); if (sg) sg.onchange = (e) => { ui.grade = +e.target.value; ui.alvo = 'terreno'; montarOpcoes(); };
    return;
  }
  if (ui.ferr === 'caminho') {
    box.innerHTML = `<h3>Caminho</h3><div class="linha"><select id="mpCamGrade">${(mapa?.grades || []).map((gr, i) => `<option value="${i}" ${i === ui.grade ? 'selected' : ''}>${escHtml(gr.nome)}</option>`).join('')}</select><label>Largura <input type="number" id="mpCamLarg" min="1" max="8" value="${ui.largCaminho}" style="width:52px"></label></div><span class="dica">Arraste para desenhar estrada, rio ou trilha: as bordas e curvas saem sozinhas. Direito apaga.</span>`;
    if ($('mpCamGrade')) $('mpCamGrade').onchange = (e) => { ui.grade = +e.target.value; };
    $('mpCamLarg').oninput = (e) => { ui.largCaminho = clamp(+e.target.value || 1, 1, 8); };
    return;
  }
  if (ui.ferr === 'zona') { box.innerHTML = '<h3>Zona ou porta</h3><span class="dica">Arraste para marcar uma área com nome (onde inimigos nascem, área segura…). No painel da direita, mude para “porta” e diga para qual mapa ela leva. Duplo clique numa porta abre o mapa de destino.</span>'; return; }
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
    d.querySelectorAll('.mini').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      const a = b.dataset.a;
      if (a === 'nome') { const n = await perguntar('Nome da camada:', k.nome); if (n) { guardar(); k.nome = n; } }
      else if (a === 'tira') { if (await confirmar(`Apagar a camada “${k.nome}” com ${k.itens.length} itens?`)) { guardar(); mapa.camadas.splice(i, 1); ui.camada = clamp(ui.camada, 0, mapa.camadas.length - 1); ui.sel = null; montarSel(); } }
      else { const j = a === 'sobe' ? i + 1 : i - 1; if (j >= 0 && j < mapa.camadas.length) { guardar(); [mapa.camadas[i], mapa.camadas[j]] = [mapa.camadas[j], mapa.camadas[i]]; if (ui.camada === i) ui.camada = j; ui.sel = null; montarSel(); } }
      montarCamadas();
    });
  });
  const sep = document.createElement('div'); sep.className = 'dica'; sep.textContent = 'Fixas:'; box.append(sep);
  linha(`Marcadores <small>${mapa.marcadores.length}</small>`, false, !ui.vis.marcadores, null, () => { ui.vis.marcadores = !ui.vis.marcadores; });
  linha(`Colisões <small>${mapa.colisoes.length}</small>`, false, !ui.vis.colisoes, null, () => { ui.vis.colisoes = !ui.vis.colisoes; });
  linha(`Zonas e portas <small>${mapa.zonas.length}</small>`, false, !ui.vis2.zonas, null, () => { ui.vis2.zonas = !ui.vis2.zonas; });
  mapa.grades.forEach((gr, i) => {
    const d = linha(`<span class="amostra" style="background:${escHtml(gr.cor)}"></span>Terreno: ${escHtml(gr.nome)}`, ui.ferr === 'grade' && ui.grade === i, ui.ocultas.has('g' + i),
      () => { ui.grade = i; if (ui.ferr !== 'grade') trocarFerramenta('grade'); }, () => { const id = 'g' + i; if (ui.ocultas.has(id)) ui.ocultas.delete(id); else ui.ocultas.add(id); },
      '<button class="mini" data-a="tira" title="Apagar terreno">✕</button>');
    d.querySelector('[data-a=tira]').onclick = async (e) => { e.stopPropagation(); if (await confirmar(`Apagar o terreno “${gr.nome}”?`)) { guardar(); mapa.grades.splice(i, 1); ui.grade = 0; montarCamadas(); montarOpcoes(); } };
  });
  if (Object.keys(bib.terrenos || {}).length) linha('Terreno com o desenho do jogo', false, !ui.vis.jogo, null, () => { ui.vis.jogo = !ui.vis.jogo; });
  linha('Linhas da grade', false, !ui.vis.grade, null, () => { ui.vis.grade = !ui.vis.grade; });
}
$('mpNovaCamadaL').onclick = async () => { if (!mapa) return; const n = await perguntar('Nome da camada de ladrilhos:', 'Ladrilhos'); if (!n) return; guardar(); mapa.camadas.push({ nome: n, tipo: 'ladrilhos', itens: [] }); ui.camada = mapa.camadas.length - 1; montarCamadas(); };
$('mpNovaCamadaO').onclick = async () => { if (!mapa) return; const n = await perguntar('Nome da camada de objetos:', 'Objetos'); if (!n) return; guardar(); mapa.camadas.push({ nome: n, tipo: 'objetos', itens: [] }); ui.camada = mapa.camadas.length - 1; montarCamadas(); };
$('mpNovoTerreno').onclick = async () => {
  if (!mapa) return;
  const n = await perguntar('Nome do terreno (o jogo usa esse nome, ex.: agua):', 'agua'); if (!n) return;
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
  $('mpNovaProp').onclick = async () => { const k = await perguntar('Nome da propriedade:'); if (!k) return; guardar(); mapa.props[k] = ''; montarPropsMapa(); };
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
  if (ui.grupo.length > 1) {
    const n = { obj: 0, col: 0, mar: 0 }; for (const r of ui.grupo) n[r.tipo]++;
    $('mpSel').innerHTML = `<b>${ui.grupo.length} escolhidos</b><span class="dica">${[n.obj && `${n.obj} objeto(s)`, n.mar && `${n.mar} marcador(es)`, n.col && `${n.col} colisão(ões)`].filter(Boolean).join(' · ')}</span>
      <div class="linha"><button id="mpGH" title="X">Espelhar ↔</button><button id="mpGV" title="Y">Espelhar ↕</button><button id="mpGZ" title="Z">Girar 90°</button></div>
      <div class="linha"><button id="mpSelDup" title="Ctrl+D">Duplicar</button><button id="mpSelApaga" class="perigo" title="Delete">Apagar</button></div>
      <span class="dica">Arraste qualquer um para mover todos. Setas: 1 px (Shift: uma célula). Shift+clique põe ou tira.</span>`;
    $('mpGH').onclick = () => girar('h'); $('mpGV').onclick = () => girar('v'); $('mpGZ').onclick = () => girar('z');
    $('mpSelDup').onclick = duplicarSel; $('mpSelApaga').onclick = apagarSel;
    return;
  }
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
  } else if (s.tipo === 'zon') {
    const mapas = arquivosMapas().filter((c) => c !== caminho);
    h = `<b>${o.tipo === 'porta' ? 'Porta' : 'Zona'}</b>
      <div class="campo"><label>Nome</label><input type="text" id="mpZNome" value="${escHtml(o.nome || '')}"></div>
      <div class="campo"><label>Tipo</label><select id="mpZTipo"><option value="zona" ${o.tipo !== 'porta' ? 'selected' : ''}>zona (área com nome)</option><option value="porta" ${o.tipo === 'porta' ? 'selected' : ''}>porta (leva a outro mapa)</option></select></div>
      ${o.tipo === 'porta' ? `<div class="campo"><label>Leva a</label><select id="mpZDestino"><option value="">(escolha o mapa)</option>${mapas.map((c) => `<option ${c === o.destino ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}</select></div>${o.destino ? '<button id="mpZAbrir">Abrir o mapa de destino</button>' : ''}` : ''}
      <div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}</div><div class="linha">${num('mpSelW', 'Larg.', o.w)}${num('mpSelH', 'Alt.', o.h)}</div>
      <h3 style="margin-top:6px">Propriedades (o jogo lê)</h3><div id="mpSelProps"></div><button id="mpSelPropNova">+ Propriedade</button>`;
  } else {
    h = o.t === 'c' ? `<b>Colisão redonda</b><div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}${num('mpSelR', 'Raio', o.r)}</div>`
      : `<b>Colisão</b><div class="linha">${num('mpSelX', 'X', o.x)}${num('mpSelY', 'Y', o.y)}</div><div class="linha">${num('mpSelW', 'Larg.', o.w)}${num('mpSelH', 'Alt.', o.h)}</div>`;
  }
  if (s.tipo === 'obj' || s.tipo === 'mar') h += `<h3 style="margin-top:6px">Propriedades (o jogo lê)</h3><div id="mpSelProps"></div><button id="mpSelPropNova">+ Propriedade</button>`;
  if (s.tipo === 'obj') h += `<div class="linha"><button id="mpGH" class="${o.fh ? 'ativo' : ''}" title="X">Espelhar ↔</button><button id="mpGV" class="${o.fv ? 'ativo' : ''}" title="Y">Espelhar ↕</button><button id="mpGZ" title="Z">Girar 90°${o.rot ? ` (${o.rot * 90}°)` : ''}</button></div>`;
  h += '<div class="linha"><button id="mpSelDup" title="Ctrl+D">Duplicar</button><button id="mpSelApaga" class="perigo" title="Delete">Apagar</button></div>';
  box.innerHTML = h;
  const liga = (id, campo, conv = (v) => Math.round(+v || 0)) => { const el = $(id); if (el) el.onchange = (e) => { guardar(); const v = conv(e.target.value); if (v === undefined) delete o[campo]; else o[campo] = v; }; };
  liga('mpSelX', 'x'); liga('mpSelY', 'y'); liga('mpSelAx', 'ax'); liga('mpSelAy', 'ay'); liga('mpSelR', 'r'); liga('mpSelW', 'w'); liga('mpSelH', 'h');
  liga('mpSelN', 'n', (v) => (+v > 1 ? Math.round(+v) : undefined)); liga('mpSelFps', 'fps', (v) => (+v > 0 ? +v : undefined));
  liga('mpSelTipo', 'tipo', (v) => v.trim() || undefined);
  const ch = $('mpSelChao'); if (ch) ch.onchange = (e) => { guardar(); if (e.target.checked) o.chao = true; else delete o.chao; };
  $('mpSelDup').onclick = duplicarSel; $('mpSelApaga').onclick = apagarSel;
  if ($('mpSelProps')) montarPropsObj(o);
  if ($('mpZNome')) {
    $('mpZNome').onchange = (e) => { guardar(); o.nome = e.target.value; };
    $('mpZTipo').onchange = (e) => { guardar(); o.tipo = e.target.value; if (o.tipo !== 'porta') delete o.destino; montarSel(); };
    if ($('mpZDestino')) $('mpZDestino').onchange = (e) => { guardar(); o.destino = e.target.value || undefined; montarSel(); };
    if ($('mpZAbrir')) $('mpZAbrir').onclick = () => { $('mpLista').value = o.destino; abrir(o.destino); };
  }
  if ($('mpGH')) { $('mpGH').onclick = () => girar('h'); $('mpGV').onclick = () => girar('v'); $('mpGZ').onclick = () => girar('z'); }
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
    b.onclick = (e) => {
      const novo = { f: p.folha, sx: p.x, sy: p.y, w: p.w, h: p.h, ax: p.ax ?? Math.round(p.w / 2), ay: p.ay ?? p.h, n: p.n || 1, tipo: p.nome };
      escolherPincel(novo, temCtrl(e));
      if (ui.ferr !== 'ladrilho' && ui.ferr !== 'balde' && ui.ferr !== 'retangulo') trocarFerramenta('objeto');
      montarPecas();
    };
    if (ui.variantes.some((v) => v.tipo === p.nome)) b.classList.add('ativo');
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
  const [x, y] = naFolha(e); fl.arr = { x0: x, y0: y, x1: x, y1: y, ctrl: temCtrl(e) };
});
fcv.addEventListener('pointermove', (e) => {
  if (fl.pan) { fl.x = fl.pan.x - (e.clientX - fl.pan.mx) / fl.z; fl.y = fl.pan.y - (e.clientY - fl.pan.my) / fl.z; return; }
  if (fl.arr) { const [x, y] = naFolha(e); fl.arr.x1 = x; fl.arr.y1 = y; }
});
fcv.addEventListener('pointerup', () => {
  if (fl.arr) {
    const s = retFolha(), somar = fl.arr.ctrl; fl.arr = null;
    escolherPincel({ f: fl.c, sx: s.x, sy: s.y, w: s.w, h: s.h, ax: Math.round(s.w / 2), ay: s.h, n: 1, tipo: '' }, somar);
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
// Ctrl+clique numa peça (ou Ctrl+arrastar na folha) soma ao pincel aleatório.
function escolherPincel(novo, somar) {
  if (somar) { if (!ui.variantes.length && ui.pincel) ui.variantes = [ui.pincel]; ui.variantes.push(novo); }
  else ui.variantes = [];
  ui.pincel = novo; mostrarPincel();
}
const sortear = () => (ui.variantes.length > 1 ? { ...ui.variantes[Math.floor(Math.random() * ui.variantes.length)], fh: ui.pincel.fh, fv: ui.pincel.fv, rot: ui.pincel.rot } : ui.pincel);
function mostrarPincel() {
  if (ui.variantes.length > 1) { $('mpPincel').textContent = `aleatório entre ${ui.variantes.length} (Ctrl+clique soma)`; return; }
  const p = ui.pincel;
  $('mpPincel').textContent = p ? `${p.tipo ? p.tipo + ' · ' : ''}${p.f.split('/').pop()} (${p.sx}, ${p.sy}, ${p.w}×${p.h})${p.fh ? ' ↔' : ''}${p.fv ? ' ↕' : ''}${p.rot ? ` ${p.rot * 90}°` : ''}` : 'nada';
}

// ------------------------------------------------------------ geral
function montarLista() {
  const sel = $('mpLista'), lista = arquivosMapas();
  // Agrupados pelo nome sem o número (campos1, campos2… → “campos”), em ordem de número; o editor.json pode dar
  // nomes aos grupos: "gruposMapas": { "campos": "Campos do Portão" }.
  const nomes = projeto?.cfg?.gruposMapas || {}, grupos = new Map();
  for (const c of lista) {
    const base = c.split('/').pop().replace(/\.json$/i, ''), m = base.match(/^(.*?)[-_ ]?(\d+)$/);
    const g = m ? m[1] : base;
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push({ c, n: m ? +m[2] : 0, rot: m ? `${nomes[g] || g} ${m[2]}` : nomes[g] || base });
  }
  const ordem = Object.keys(nomes);
  const gs = [...grupos.keys()].sort((a, b) => ((ordem.indexOf(a) + 1 || 999) - (ordem.indexOf(b) + 1 || 999)) || a.localeCompare(b, 'pt'));
  const op = (x) => `<option value="${escHtml(x.c)}" title="${escHtml(x.c)}" ${x.c === caminho ? 'selected' : ''}>${escHtml(x.rot)}</option>`;
  sel.innerHTML = `<option value="">${lista.length ? `(escolha um mapa — ${lista.length} no projeto)` : '(nenhum mapa ainda)'}</option>` +
    gs.map((g) => { const it = grupos.get(g).sort((a, b) => a.n - b.n); return it.length > 1 ? `<optgroup label="${escHtml(nomes[g] || g)}">${it.map(op).join('')}</optgroup>` : op(it[0]); }).join('');
  if (caminho && !lista.includes(caminho)) sel.insertAdjacentHTML('beforeend', `<option selected>${escHtml(caminho)} (novo)</option>`);
}
function atualizarInfo() {
  $('mpInfo').textContent = mapa ? `${caminho} · ${mapa.largura}×${mapa.altura} células de ${mapa.ladrilho}px${sujo() ? ' · não salvo' : ''}` : '';
  $('mpVazio').hidden = !!mapa;
}
function montarTudo() { montarLista(); montarFerramentas(); montarOpcoes(); montarCamadas(); montarPropsMapa(); montarSel(); atualizarInfo(); }
setInterval(() => { if (!$('vistaMapas').hidden) atualizarInfo(); }, 1000);
export const mostrarMapas = () => {};

// Inimigos novos postos no jogo pelo editor (Usar no jogo) também viram marcadores, com o desenho deles.
function juntarNovos() {
  bib.marcadores = bib.marcadores.filter((m) => !m.novo);
  for (const n of NOVOS.dados?.inimigos || []) {
    const q = n.quadro || { w: 32, h: 32 }, lin = (n.anim?.parado?.linha || 0) + (n.direcoes ? 1 : 0);
    bib.marcadores.push({ tipo: n.id, nome: `${n.nome} (novo)`, folha: n.folha, x: 0, y: lin * q.h, w: q.w, h: q.h, ax: Math.round(q.w / 2), ay: q.pe ?? q.h, novo: true });
    imagem(n.folha);
  }
}
window.addEventListener('novos-mudaram', () => { if (projeto) { juntarNovos(); montarOpcoes(); } });
export async function definirProjetoMapas(p) {
  projeto = p; mapa = null; caminho = ''; salvoTxt = ''; imgs.clear(); prontas.clear(); ui.pincel = null; fl.c = '';
  bib = { pecas: [], marcadores: [] };
  if (p.cfg.biblioteca && p.arquivos.some((a) => a.caminho === p.cfg.biblioteca)) {
    try { bib = Object.assign(bib, JSON.parse(new TextDecoder().decode(await p.fonte.ler(p.cfg.biblioteca)))); } catch (e) { toast(`${p.cfg.biblioteca} com erro: ${e.message}`); }
  }
  juntarNovos();
  for (const f of new Set(bib.pecas.map((x) => x.folha))) imagem(f);
  montarFolhas(); montarPecas(); mostrarPincel(); montarTudo();
  // Abre sozinho o último mapa editado (ou o primeiro da lista).
  let ultimo = null; try { ultimo = localStorage.getItem('editorpx:ultimoMapa:' + p.fonte.nome); } catch { /* sem armazenamento */ }
  const lista = arquivosMapas(), alvo = lista.includes(ultimo) ? ultimo : lista[0];
  if (alvo && !mapa) abrir(alvo);
}
// Arte salva no pixel art: o mapa e as peças já mostram a nova.
window.addEventListener('arte-salva', (e) => {
  const c = e.detail.caminho;
  if (!projeto || !imgs.has(c)) return;
  imgs.delete(c); prontas.delete(c); imagem(c);
  if (bib.pecas.some((p) => p.folha === c)) imgs.get(c).then(() => montarPecas()).catch(() => {});
});
requestAnimationFrame(quadro); requestAnimationFrame(quadroFolha);

// ------------------------------------------------------------ testar no jogo (sem salvar)
let teste = null; // { fr }
async function testarNoJogo() {
  if (!mapa) { toast('Abra um mapa primeiro.'); return; }
  const vila = mapa.props.tipo === 'vila';
  const j = await jogoParaMoldura(undefined, vila ? `<script>window.MAPAS_EDITOR=${JSON.stringify({ [mapa.props.id || 'vila']: JSON.parse(serializar(mapa)) }).replace(/</g, '\\u003c')};<\/script>` : '');
  if (j.erro) { toast(j.erro); return; }
  $('mpTeste').hidden = false;
  const box = $('mpTesteMoldura'); box.innerHTML = '';
  const fr = document.createElement('iframe'); fr.title = 'Teste do mapa'; fr.setAttribute('sandbox', SANDBOX_JOGO);
  teste = { fr, enviado: vila };
  if (j.src) fr.src = j.src; else fr.srcdoc = j.srcdoc;
  box.append(fr);
  $('mpTesteInfo').textContent = `Carregando o jogo com “${mapa.nome || caminho}”…`;
}
const enviarTeste = (m) => teste && teste.fr.contentWindow && teste.fr.contentWindow.postMessage(Object.assign({ ponte: 'editor' }, m), '*');
window.addEventListener('message', (e) => {
  const m = e.data;
  if (!teste || e.source !== teste.fr.contentWindow || !m || m.ponte !== 'jogo') return;
  if (m.tipo === 'ola') { const r = teste.fr.getBoundingClientRect(); enviarTeste({ tipo: 'config', tela: r.height >= r.width ? 'retrato' : 'paisagem', dados: dadosInterface() }); }
  else if (m.tipo === 'pronto' && !teste.enviado) { teste.enviado = true; enviarTeste({ tipo: 'testarMapa', caminho, mapa: JSON.parse(serializar(mapa)) }); }
  else if (m.tipo === 'pronto' && teste.enviado) $('mpTesteInfo').textContent = `Jogo novo com a vila “${mapa.nome || caminho}” (sem salvar).`;
  else if (m.tipo === 'mapaTestado') $('mpTesteInfo').textContent = `Testando “${mapa.nome || caminho}” (sem salvar).`;
  else if (m.tipo === 'erroMapa') $('mpTesteInfo').textContent = 'Não deu para testar: ' + m.msg;
});
$('mpTestar').onclick = testarNoJogo;
$('mpTesteFechar').onclick = () => { $('mpTeste').hidden = true; $('mpTesteMoldura').innerHTML = ''; teste = null; };
$('mpTesteDeNovo').onclick = testarNoJogo;

// ------------------------------------------------------------ comandos (Ctrl+K)
const naAba = () => !$('vistaMapas').hidden;
const comMapa = () => naAba() && !!mapa;
registrar([
  ...FERR.map(([id, nome, t]) => ({ id: 'mp.f.' + id, grupo: 'Mapas', nome: `Ferramenta: ${nome}`, tecla: t, quando: comMapa, fazer: () => trocarFerramenta(id) })),
  { id: 'mp.salvar', grupo: 'Mapas', nome: 'Salvar mapa', tecla: 'Ctrl+S', quando: comMapa, fazer: salvar },
  { id: 'mp.novo', grupo: 'Mapas', nome: 'Novo mapa…', quando: naAba, fazer: novo },
  { id: 'mp.testar', grupo: 'Mapas', nome: 'Testar no jogo', tecla: 'Ctrl+Enter', quando: comMapa, fazer: testarNoJogo },
  { id: 'mp.girarH', grupo: 'Mapas', nome: 'Espelhar ↔ (escolhidos ou pincel)', tecla: 'X', quando: comMapa, fazer: () => girar('h') },
  { id: 'mp.girarV', grupo: 'Mapas', nome: 'Espelhar ↕ (escolhidos ou pincel)', tecla: 'Y', quando: comMapa, fazer: () => girar('v') },
  { id: 'mp.girarZ', grupo: 'Mapas', nome: 'Girar 90° (escolhidos ou pincel)', tecla: 'Z', quando: comMapa, fazer: () => girar('z') },
  { id: 'mp.dup', grupo: 'Mapas', nome: 'Duplicar escolhidos', tecla: 'Ctrl+D', quando: comMapa, fazer: duplicarSel },
  { id: 'mp.apagar', grupo: 'Mapas', nome: 'Apagar escolhidos', tecla: 'Delete', quando: comMapa, fazer: apagarSel },
  { id: 'mp.tudo', grupo: 'Mapas', nome: 'Escolher todos os objetos da camada', tecla: 'Ctrl+A', quando: comMapa, fazer: () => { const ci = ui.camada, k = mapa.camadas[ci]; if (k?.tipo === 'objetos') definirGrupo(k.itens.map((o) => ({ tipo: 'obj', camada: ci, o }))); } },
  { id: 'mp.ver', grupo: 'Mapas', nome: 'Ver o mapa inteiro', tecla: '0', quando: comMapa, fazer: centralizar },
]);
window.addEventListener('keydown', (e) => { if (!$('vistaMapas').hidden && mapa && temCtrl(e) && e.key === 'Enter') { e.preventDefault(); testarNoJogo(); } });

// ------------------------------------------------------------ carimbo: copiar um pedaço do mapa e colar (até em outro mapa)
// Leva os objetos, marcadores e colisões escolhidos e, se a escolha foi por retângulo, os ladrilhos e terrenos dele.
function copiarPedaco(quieto = false) {
  if (!mapa) return;
  const T = mapa.ladrilho, refs = refsAtuais(), q = ui.ultimaCaixa;
  if (!refs.length && !q) { toast('Escolha um pedaço com Selecionar: arraste no vazio por cima dele.'); return; }
  let x0, y0, x1, y1;
  if (q) { x0 = Math.floor(q.x / T); y0 = Math.floor(q.y / T); x1 = Math.ceil((q.x + q.w) / T); y1 = Math.ceil((q.y + q.h) / T); }
  else { const bs = refs.map((r) => (r.tipo === 'obj' ? caixaObj(r.o) : r.tipo === 'col' ? (r.o.t === 'c' ? { x: r.o.x - r.o.r, y: r.o.y - r.o.r, w: r.o.r * 2, h: r.o.r * 2 } : r.o) : { x: r.o.x, y: r.o.y, w: 1, h: 1 })); x0 = Math.floor(Math.min(...bs.map((b) => b.x)) / T); y0 = Math.floor(Math.min(...bs.map((b) => b.y)) / T); x1 = Math.ceil(Math.max(...bs.map((b) => b.x + b.w)) / T); y1 = Math.ceil(Math.max(...bs.map((b) => b.y + b.h)) / T); }
  const ox = x0 * T, oy = y0 * T, clip = { T, w: x1 - x0, h: y1 - y0, objetos: [], marcadores: [], colisoes: [], ladrilhos: [], grades: [] };
  for (const r of refs) {
    const c = JSON.parse(JSON.stringify(r.o)); c.x -= ox; c.y -= oy;
    if (r.tipo === 'obj') { c.folha = mapa.folhas[c.f]; delete c.f; clip.objetos.push({ camada: mapa.camadas[r.camada].nome, o: c }); }
    else if (r.tipo === 'mar') clip.marcadores.push(c); else clip.colisoes.push(c);
  }
  if (q) {
    for (const k of mapa.camadas) if (k.tipo === 'ladrilhos') for (const [x, y, f, sx, sy, t] of k.itens) if (x >= x0 && y >= y0 && x < x1 && y < y1) clip.ladrilhos.push({ camada: k.nome, frente: !!k.frente, x: x - x0, y: y - y0, folha: mapa.folhas[f], sx, sy, t: t || 0 });
    for (const gr of mapa.grades) { const v = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v.push(x >= 0 && y >= 0 && x < mapa.largura && y < mapa.altura ? gr.v[y * mapa.largura + x] : 0); if (v.some(Boolean)) clip.grades.push({ nome: gr.nome, cor: gr.cor, v }); }
  }
  ui.clip = clip;
  if (!quieto) toast(`Copiado: ${clip.objetos.length} objeto(s), ${clip.ladrilhos.length} ladrilho(s)${clip.grades.length ? ', terreno' : ''}. Ctrl+V cola (até em outro mapa).`);
}
function camadaPorNome(nome, tipo, frente) {
  let i = mapa.camadas.findIndex((k) => k.nome === nome && k.tipo === tipo);
  if (i < 0) i = mapa.camadas.findIndex((k) => k.tipo === tipo && !!k.frente === !!frente);
  if (i < 0) { mapa.camadas.push({ nome, tipo, itens: [], ...(frente ? { frente: true } : {}) }); i = mapa.camadas.length - 1; }
  return mapa.camadas[i];
}
function colarPedaco(cx, cy) {
  const c = ui.clip, T = mapa.ladrilho, ox = cx * T, oy = cy * T;
  for (const l of c.ladrilhos) porLadrilho(camadaPorNome(l.camada, 'ladrilhos', l.frente), cx + l.x, cy + l.y, folhaIdx(l.folha), l.sx, l.sy, l.t);
  for (const gc of c.grades) {
    let gr = mapa.grades.find((x) => x.nome === gc.nome);
    if (!gr) { gr = { nome: gc.nome, cor: gc.cor, v: new Uint8Array(mapa.largura * mapa.altura) }; mapa.grades.push(gr); }
    gc.v.forEach((val, i) => { const x = cx + (i % c.w), y = cy + Math.floor(i / c.w); if (val && x >= 0 && y >= 0 && x < mapa.largura && y < mapa.altura) gr.v[y * mapa.largura + x] = val; });
  }
  const novos = [];
  for (const { camada, o } of c.objetos) { const n = JSON.parse(JSON.stringify(o)); n.f = folhaIdx(n.folha); delete n.folha; n.x += ox; n.y += oy; const k = camadaPorNome(camada, 'objetos'); k.itens.push(n); novos.push({ tipo: 'obj', camada: mapa.camadas.indexOf(k), o: n }); }
  for (const m of c.marcadores) { const n = { ...m, x: m.x + ox, y: m.y + oy }; mapa.marcadores.push(n); novos.push({ tipo: 'mar', o: n }); }
  for (const k of c.colisoes) { const n = { ...k, x: k.x + ox, y: k.y + oy }; mapa.colisoes.push(n); novos.push({ tipo: 'col', o: n }); }
  if (novos.length) definirGrupo(novos);
}
function desenharClip(cx, cy) {
  const c = ui.clip, T = mapa.ladrilho, ox = cx * T, oy = cy * T;
  g.globalAlpha = 0.65;
  for (const l of c.ladrilhos) { const im = imagem(l.folha); if (im) recorte(im, l.sx, l.sy, T, T, (cx + l.x) * T + T / 2, (cy + l.y) * T + T / 2, T / 2, T / 2, l.t & 1, l.t & 2, (l.t >> 2) & 3); }
  for (const { o } of c.objetos) { const im = imagem(o.folha); if (im) recorte(im, o.sx, o.sy, o.w, o.h, o.x + ox, o.y + oy, o.ax, o.ay, o.fh, o.fv, o.rot); }
  g.globalAlpha = 1;
  g.strokeStyle = '#4aa3ff'; g.lineWidth = 1 / cam.z; g.setLineDash([4 / cam.z, 3 / cam.z]); g.strokeRect(ox, oy, c.w * T, c.h * T); g.setLineDash([]);
}
registrar([
  { id: 'mp.copiar', grupo: 'Mapas', nome: 'Copiar pedaço do mapa (carimbo)', tecla: 'Ctrl+C', quando: comMapa, fazer: copiarPedaco },
  { id: 'mp.colar', grupo: 'Mapas', nome: 'Colar pedaço (carimbo)', tecla: 'Ctrl+V', quando: () => comMapa() && !!ui.clip, fazer: () => { ui.colando = true; } },
  { id: 'mp.visual', grupo: 'Mapas', nome: 'Terreno com o desenho do jogo / em cores', quando: comMapa, fazer: () => { ui.vis.jogo = !ui.vis.jogo; montarCamadas(); } },
]);

// ------------------------------------------------------------ propriedades livres de um objeto ou marcador
function montarPropsObj(o) {
  const box = $('mpSelProps'); box.innerHTML = '';
  for (const [k, v] of Object.entries(o.props || {})) {
    const d = document.createElement('div'); d.className = 'campo';
    d.innerHTML = `<label title="${escHtml(k)}">${escHtml(k)}</label><div class="linha"><input type="text" value="${escHtml(typeof v === 'string' ? v : JSON.stringify(v))}" style="flex:1;min-width:0"><button class="mini" title="Tirar">✕</button></div>`;
    d.querySelector('input').onchange = (e) => { guardar(); let val = e.target.value; try { if (/^(-?\d+(\.\d+)?|true|false|null|\[.*\]|\{.*\})$/.test(val)) val = JSON.parse(val); } catch { /* texto */ } o.props[k] = val; };
    d.querySelector('button').onclick = () => { guardar(); delete o.props[k]; if (!Object.keys(o.props).length) delete o.props; montarPropsObj(o); };
    box.append(d);
  }
  $('mpSelPropNova').onclick = async () => { const k = await perguntar('Nome da propriedade (ex.: madeira, nivel, leva_para):'); if (!k) return; guardar(); o.props = o.props || {}; o.props[k] = ''; montarPropsObj(o); };
}

// ------------------------------------------------------------ pré-fabricados (editor/prefabs.json): grupos salvos para reusar
let prefabs = [];
const arqPrefabs = () => (projeto && projeto.cfg.prefabs) || 'editor/prefabs.json';
async function lerPrefabs() {
  prefabs = [];
  if (projeto && projeto.arquivos.some((a) => a.caminho === arqPrefabs())) { try { prefabs = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqPrefabs()))) || []; } catch { prefabs = []; } }
  montarPrefabs();
}
async function gravarPrefabs() {
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token na aba Projeto.'); return; }
  try { await projeto.fonte.gravar(arqPrefabs(), JSON.stringify(prefabs, null, 1) + '\n', 'Editor: pré-fabricados dos mapas'); if (!projeto.arquivos.some((a) => a.caminho === arqPrefabs())) projeto.arquivos.push({ caminho: arqPrefabs(), tamanho: 0 }); } catch (e) { toast('Não deu para salvar: ' + e.message); }
}
function montarPrefabs() {
  const box = $('mpPrefabs'); box.innerHTML = prefabs.length ? '' : '<p class="dica">Nenhum ainda. Escolha vários objetos (ou arraste um retângulo com Selecionar) e salve como pré-fabricado.</p>';
  prefabs.forEach((p, i) => {
    const l = document.createElement('div'); l.className = 'mp-camada';
    l.innerHTML = `<span class="rot"></span><small>${p.clip.objetos.length} obj.${p.clip.ladrilhos.length ? ` · ${p.clip.ladrilhos.length} lad.` : ''}</small><button class="mini" title="Apagar">✕</button>`;
    l.querySelector('.rot').textContent = p.nome;
    l.onclick = () => { if (!mapa) return; ui.clip = p.clip; ui.colando = true; toast(`“${p.nome}”: clique no mapa para pôr. Esc termina.`); };
    l.querySelector('button').onclick = async (e) => { e.stopPropagation(); if (!await confirmar(`Apagar o pré-fabricado “${p.nome}”?`)) return; prefabs.splice(i, 1); montarPrefabs(); await gravarPrefabs(); };
    box.append(l);
  });
}
$('mpPrefabNovo').onclick = async () => {
  if (!mapa) return;
  const antes = ui.clip; copiarPedaco(true);
  if (!ui.clip || ui.clip === antes) return;
  const nome = await perguntar('Nome do pré-fabricado (ex.: acampamento):'); if (!nome) { ui.clip = antes; return; }
  prefabs.push({ nome, clip: ui.clip }); montarPrefabs(); await gravarPrefabs(); toast(`Pré-fabricado “${nome}” salvo.`);
};

// ------------------------------------------------------------ minimapa: o mapa inteiro pequeno; clique leva a vista
const mini = $('mpMini'), gMini = mini.getContext('2d');
let fotoMini = null;
function desenharMini() {
  if ($('vistaMapas').hidden || !mapa || mini.hidden) return;
  const T = mapa.ladrilho, W = mapa.largura * T, H = mapa.altura * T, s = Math.min(180 / W, 130 / H);
  const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
  if (!fotoMini || fotoMini.width !== w || fotoMini.height !== h) { fotoMini = document.createElement('canvas'); fotoMini.width = w; fotoMini.height = h; }
  const gf = fotoMini.getContext('2d'); gf.setTransform(s, 0, 0, s, 0, 0); gf.imageSmoothingEnabled = false;
  const guardaG = g; g = gf; try { desenharConteudo(T, W, H); } finally { g = guardaG; }
  mini.width = w; mini.height = h; gMini.drawImage(fotoMini, 0, 0);
  const r = cv.getBoundingClientRect();
  gMini.strokeStyle = '#f2b33d'; gMini.lineWidth = 1.5; gMini.strokeRect(cam.x * s, cam.y * s, r.width / cam.z * s, r.height / cam.z * s);
}
setInterval(desenharMini, 300);
function irMini(e) { const r = mini.getBoundingClientRect(), T = mapa.ladrilho, s = mini.width / (mapa.largura * T), c = cv.getBoundingClientRect(); cam.x = (e.clientX - r.left) / s - c.width / 2 / cam.z; cam.y = (e.clientY - r.top) / s - c.height / 2 / cam.z; desenharMini(); }
mini.addEventListener('pointerdown', (e) => { if (!mapa) return; mini.setPointerCapture(e.pointerId); irMini(e); mini.onpointermove = (ev) => { if (ev.buttons & 1) irMini(ev); }; });
$('mpMiniChave').onclick = () => { mini.hidden = !mini.hidden; $('mpMiniChave').textContent = mini.hidden ? '▣' : '▢'; };

// ------------------------------------------------------------ mapa da vila: importar a vila do começo do jogo
async function importarVila() {
  if (sujo() && !await confirmar('O mapa aberto tem mudanças não salvas. Continuar?')) return;
  const j = await jogoParaMoldura(); if (j.erro) { toast(j.erro); return; }
  toast('Abrindo o jogo para pegar a vila do começo…');
  const fr = document.createElement('iframe'); fr.setAttribute('sandbox', SANDBOX_JOGO); fr.style.cssText = 'position:fixed;left:-2000px;top:0;width:844px;height:390px;';
  document.body.append(fr);
  const fim = (msg) => { window.removeEventListener('message', ouvir); fr.remove(); if (msg) toast(msg); };
  const ouvir = (e) => {
    const m = e.data; if (e.source !== fr.contentWindow || !m || m.ponte !== 'jogo') return;
    if (m.tipo === 'ola') fr.contentWindow.postMessage({ ponte: 'editor', tipo: 'config', tela: 'paisagem', dados: {} }, '*');
    else if (m.tipo === 'pronto') fr.contentWindow.postMessage({ ponte: 'editor', tipo: 'exportarVila' }, '*');
    else if (m.tipo === 'vilaExportada') {
      mapa = preparar(m.mapa); caminho = (pastas()[0] || 'mapas/') + 'vila.json'; salvoTxt = projeto.arquivos.some((a) => a.caminho === caminho) ? '' : '';
      pilha.length = 0; refazer.length = 0; ui.sel = null; ui.grupo = []; ui.camada = Math.max(0, mapa.camadas.findIndex((k) => k.tipo === 'objetos'));
      for (const f of mapa.folhas) imagem(f);
      centralizar(); montarTudo();
      fim(`Vila importada (${mapa.largura}×${mapa.altura}). Mexa e salve: um jogo novo começa com ela.`);
    } else if (m.tipo === 'erroMapa') fim('Não deu: ' + m.msg);
  };
  window.addEventListener('message', ouvir);
  if (j.src) fr.src = j.src; else fr.srcdoc = j.srcdoc;
  setTimeout(() => { if (fr.isConnected) fim('O jogo não respondeu (ele precisa de window.EDITOR_EXPORTAR_VILA).'); }, 40000);
}
$('mpVila').onclick = importarVila;
$('mpVersoes').onclick = () => { if (!mapa || !caminho) return; abrirVersoes(caminho, async (texto) => { mapa = preparar(JSON.parse(texto)); pilha.length = 0; refazer.length = 0; ui.sel = null; ui.grupo = []; centralizar(); montarTudo(); toast('Versão antiga aberta. Salve para ela voltar a valer.'); }); };

registrar([
  { id: 'mp.prefab', grupo: 'Mapas', nome: 'Salvar escolhidos como pré-fabricado', quando: comMapa, fazer: () => $('mpPrefabNovo').click() },
  { id: 'mp.mini', grupo: 'Mapas', nome: 'Minimapa: mostrar/esconder', quando: comMapa, fazer: () => $('mpMiniChave').click() },
  { id: 'mp.vila', grupo: 'Mapas', nome: 'Importar a vila do jogo', quando: naAba, fazer: importarVila },
  { id: 'mp.versoes', grupo: 'Mapas', nome: 'Versões anteriores deste mapa…', quando: comMapa, fazer: () => $('mpVersoes').click() },
]);
window.addEventListener('projeto-pixel', () => lerPrefabs());

// ------------------------------------------------------------ caminho: terreno pintado ao longo do arraste, com largura
function linhaCel(x0, y0, x1, y1) {
  const pts = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (;;) { pts.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  return pts;
}
function pintarCaminho(cx, cy, v) {
  const gr = mapa.grades[ui.grade]; if (!gr) return;
  const L = ui.largCaminho, r = (L - 1) / 2;
  for (let j = -Math.ceil(r); j <= Math.ceil(r); j++) for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) {
    if (L > 2 && i * i + j * j > (r + 0.5) * (r + 0.5)) continue;
    if (L <= 2 && (i < 0 || j < 0 || i >= L || j >= L)) continue;
    const x = cx + i, y = cy + j; if (x >= 0 && y >= 0 && x < mapa.largura && y < mapa.altura) gr.v[y * mapa.largura + x] = v;
  }
}
// Duplo clique numa porta abre o mapa de destino.
cv.addEventListener('dblclick', (e) => {
  if (!mapa) return;
  const r = cv.getBoundingClientRect(), [wx, wy] = paraMundo(e.clientX - r.left, e.clientY - r.top);
  const z = mapa.zonas.find((q) => q.tipo === 'porta' && q.destino && wx >= q.x && wy >= q.y && wx < q.x + q.w && wy < q.y + q.h);
  if (z) { $('mpLista').value = z.destino; abrir(z.destino); }
});

// ------------------------------------------------------------ colisão automática: árvores, pedras e prédios ganham a sua
function colisoesAuto(quieto = false) {
  if (!mapa) return 0;
  guardar();
  mapa.colisoes = mapa.colisoes.filter((c) => !c.auto);
  let n = 0;
  for (const k of mapa.camadas) if (k.tipo === 'objetos') for (const o of k.itens) {
    if (o.chao) continue;
    const peca = o.tipo && bib.pecas.find((p) => p.nome === o.tipo);
    if (peca && peca.colisao === false) continue;
    if (peca && peca.colisao) { const c = peca.colisao; mapa.colisoes.push(c.t === 'c' ? { t: 'c', x: Math.round(o.x + (c.dx || 0)), y: Math.round(o.y + (c.dy || 0)), r: c.r, auto: true } : { x: Math.round(o.x + c.x), y: Math.round(o.y + c.y), w: c.w, h: c.h, auto: true }); n++; continue; }
    if (o.w < 20 && o.h < 20) continue; // enfeite pequeno (flor, capim) não bloqueia
    const r = Math.max(3, Math.round(Math.min(o.w, o.h) * 0.22));
    mapa.colisoes.push({ t: 'c', x: Math.round(o.x), y: Math.round(o.y - r * 0.6), r, auto: true }); n++;
  }
  montarCamadas(); if (!quieto) toast(`${n} colisão(ões) automática(s). As feitas à mão continuam; rodar de novo refaz só as automáticas.`);
  return n;
}
$('mpColAuto').onclick = () => colisoesAuto();

// ------------------------------------------------------------ gerar mapa: árvores, pedras, flores, lago e trilha sorteados
function sorteio(semente) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const GRUPOS = { arvores: /^(arv|arvore|tree)/i, pedras: /^(rocha|rock|stone|pedra_m)/i, flores: /^(flor\d|capim\d|cogu\d|pedrinha|erva|grass|flower)/i, arbustos: /^(arbusto|bush)/i };
function gerarMapa(op) {
  const rnd = sorteio(op.semente || Date.now()), W = mapa.largura, H = mapa.altura, T = mapa.ladrilho;
  guardar();
  const gTerra = mapa.grades.find((g) => /terra|dirt|caminho/i.test(g.nome)), gAgua = mapa.grades.find((g) => /agua|água|water/i.test(g.nome));
  for (const gr of mapa.grades) gr.v.fill(0);
  const ocupado = new Uint8Array(W * H);
  if (op.trilha && gTerra) { // trilha de um lado ao outro, serpenteando
    let y = Math.floor(H * (0.3 + rnd() * 0.4));
    for (let x = 0; x < W; x++) { if (rnd() < 0.3) y = clamp(y + (rnd() < 0.5 ? -1 : 1), 2, H - 4); for (let j = 0; j < 3; j++) { gTerra.v[(y + j) * W + x] = 1; ocupado[(y + j) * W + x] = 1; } }
  }
  if (op.lago && gAgua) { // lago: um círculo irregular longe das bordas
    const cx = Math.floor(W * (0.2 + rnd() * 0.6)), cy = Math.floor(H * (0.2 + rnd() * 0.6)), r = 2 + rnd() * Math.min(W, H) / 7;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot((x - cx) * 0.9, y - cy) + (rnd() - 0.5) * 1.2; if (d < r && !ocupado[y * W + x]) { gAgua.v[y * W + x] = 1; ocupado[y * W + x] = 1; } }
    // folga de uma célula em volta da água
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gAgua.v[y * W + x]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + a, yy = y + b; if (xx >= 0 && yy >= 0 && xx < W && yy < H) ocupado[yy * W + xx] = 1; }
  }
  let k = mapa.camadas.find((c) => c.tipo === 'objetos'); if (!k) { k = { nome: 'Objetos', tipo: 'objetos', itens: [] }; mapa.camadas.push(k); }
  k.itens = [];
  const por = (grupo, dens, distancia) => {
    const pecas = bib.pecas.filter((p) => GRUPOS[grupo].test(p.nome) && !/^toco/.test(p.nome)); if (!pecas.length || !dens) return 0;
    let n = 0;
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
      if (rnd() > dens / 100 * (grupo === 'arvores' ? 0.12 : 0.08)) continue;
      const p = pecas[Math.floor(rnd() * pecas.length)], larg = Math.max(1, Math.ceil(p.w / T / 2)), alt = 1;
      let livre = true; for (let j = -distancia; j <= 0 && livre; j++) for (let i = -larg; i <= larg && livre; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H || ocupado[yy * W + xx]) livre = false; }
      if (!livre) continue;
      for (let j = -distancia; j <= alt - 1; j++) for (let i = -larg; i <= larg; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H) ocupado[yy * W + xx] = 1; }
      const o = { f: folhaIdx(p.folha), sx: p.x, sy: p.y, w: p.w, h: p.h, ax: p.ax ?? Math.round(p.w / 2), ay: p.ay ?? p.h, x: x * T + T / 2, y: (y + 1) * T - 2, tipo: p.nome };
      if (grupo === 'flores') o.chao = true;
      if (p.n > 1) { o.n = p.n; o.fps = 6; }
      k.itens.push(o); n++;
    }
    return n;
  };
  const n = por('arvores', op.arvores, 2) + por('arbustos', op.arvores / 2, 1) + por('pedras', op.pedras, 1) + por('flores', op.flores, 0);
  if (op.colisoes) colisoesAuto(true);
  ui.sel = null; ui.grupo = []; montarTudo();
  toast(`Mapa gerado: ${n} objeto(s). Ctrl+Z desfaz; “Gerar” de novo sorteia outro.`);
}
$('mpGerar').onclick = () => { if (!mapa) { toast('Abra ou crie um mapa primeiro.'); return; } $('gmSemente').value = Math.floor(Math.random() * 99999); $('modalGerar').hidden = false; };
$('gmCancelar').onclick = () => { $('modalGerar').hidden = true; };
$('gmOk').onclick = () => {
  $('modalGerar').hidden = true;
  gerarMapa({ semente: +$('gmSemente').value, arvores: +$('gmArvores').value, pedras: +$('gmPedras').value, flores: +$('gmFlores').value, lago: $('gmLago').checked, trilha: $('gmTrilha').checked, colisoes: $('gmColisoes').checked });
};
registrar([
  { id: 'mp.colAuto', grupo: 'Mapas', nome: 'Colisões automáticas (árvores, pedras, prédios)', quando: comMapa, fazer: () => colisoesAuto() },
  { id: 'mp.gerar', grupo: 'Mapas', nome: 'Gerar mapa…', quando: comMapa, fazer: () => $('mpGerar').click() },
]);

// --- para "Salvar tudo" e para o rascunho automático
// ------------------------------------------------------------ o que mudou numa gravação (aba Arquivos → Últimos salvos)
let destaques = null; // { novos: [caixa], tirados: [caixa], ate }
export async function mostrarMudancasMapa(c, antesTxt, depoisTxt) {
  if (caminho !== c || sujo()) await abrir(c);
  if (caminho !== c || !mapa) return;
  if (!antesTxt) { toast('Este mapa é novo nesta gravação (não tem versão de antes).'); return; }
  let antes, dep; try { antes = preparar(JSON.parse(antesTxt)); dep = depoisTxt ? preparar(JSON.parse(depoisTxt)) : mapa; } catch { return; }
  const T = mapa.ladrilho, novos = [], tirados = [], partes = [];
  const chaveObj = (m, o) => [m.folhas[o.f], o.sx, o.sy, o.w, o.h, o.x, o.y, o.fh ? 1 : 0, o.fv ? 1 : 0, o.rot || 0, o.tipo || ''].join('|');
  const comparar = (la, lb, chave, caixa, nome) => {
    const ka = new Map(la.map((x) => [chave(x), x])), kb = new Map(lb.map((x) => [chave(x), x]));
    let n = 0, t = 0;
    for (const [k, x] of kb) if (!ka.has(k)) { novos.push(caixa(x)); n++; }
    for (const [k, x] of ka) if (!kb.has(k)) { tirados.push(caixa(x)); t++; }
    if (n || t) partes.push(`${nome}: ${n ? `${n} novo(s)` : ''}${n && t ? ', ' : ''}${t ? `${t} tirado(s) ou mudado(s)` : ''}`);
  };
  const todos = (m, tipo) => m.camadas.filter((k) => k.tipo === tipo).flatMap((k) => k.itens.map((it) => ({ k: k.nome, it })));
  comparar(todos(antes, 'objetos').map((x) => ({ ...x, m: antes })), todos(dep, 'objetos').map((x) => ({ ...x, m: dep })), (x) => x.k + '|' + chaveObj(x.m, x.it), (x) => caixaObj(x.it), 'Objetos');
  comparar(todos(antes, 'ladrilhos').map((x) => ({ ...x, m: antes })), todos(dep, 'ladrilhos').map((x) => ({ ...x, m: dep })),
    (x) => [x.k, x.it[0], x.it[1], x.m.folhas[x.it[2]], x.it[3], x.it[4], x.it[5] || 0].join('|'), (x) => ({ x: x.it[0] * T, y: x.it[1] * T, w: T, h: T }), 'Ladrilhos');
  comparar(antes.marcadores || [], dep.marcadores || [], (m) => [m.tipo, m.x, m.y].join('|'), (m) => ({ x: m.x - 8, y: m.y - 8, w: 16, h: 16 }), 'Marcadores');
  comparar(antes.colisoes || [], dep.colisoes || [], (c) => JSON.stringify(c), (c) => (c.t === 'c' ? { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 } : c), 'Colisões');
  const n = dep.largura * dep.altura;
  for (const gr of dep.grades || []) {
    const ga = (antes.grades || []).find((x) => x.nome === gr.nome);
    const va = unrle(ga?.dados, n), vb = unrle(gr.dados, n); let k = 0;
    for (let i = 0; i < n; i++) if (va[i] !== vb[i]) { (vb[i] ? novos : tirados).push({ x: (i % dep.largura) * T, y: Math.floor(i / dep.largura) * T, w: T, h: T }); k++; }
    if (k) partes.push(`Terreno “${gr.nome}”: ${k} célula(s)`);
  }
  if (JSON.stringify(antes.props || {}) !== JSON.stringify(dep.props || {})) partes.push('Propriedades do mapa');
  if (antes.largura !== dep.largura || antes.altura !== dep.altura) partes.push(`Tamanho: ${antes.largura}×${antes.altura} → ${dep.largura}×${dep.altura}`);
  destaques = { novos, tirados, ate: performance.now() + 20000 };
  const tudo = [...novos, ...tirados];
  if (tudo.length) { // mostra a região que mudou
    const x0 = Math.min(...tudo.map((b) => b.x)), y0 = Math.min(...tudo.map((b) => b.y)), x1 = Math.max(...tudo.map((b) => b.x + b.w)), y1 = Math.max(...tudo.map((b) => b.y + b.h));
    focar(x0, y0, x1, y1);
  }
  toast(partes.length ? `O que mudou: ${partes.join(' · ')}. Em amarelo o que entrou, em vermelho o que saiu.` : 'Nada mudou no desenho do mapa nesta gravação.');
}
function desenharDestaques() {
  if (!destaques) return;
  const resta = destaques.ate - performance.now();
  if (resta <= 0) { destaques = null; return; }
  const pulso = 0.55 + 0.45 * Math.sin(performance.now() / 180);
  g.lineWidth = 2 / cam.z;
  for (const [lista, cor] of [[destaques.tirados, '229,83,75'], [destaques.novos, '255,225,77']]) {
    g.fillStyle = `rgba(${cor},${0.22 * pulso})`; g.strokeStyle = `rgba(${cor},${pulso})`;
    for (const b of lista) { g.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); g.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); }
  }
}

export function pendenteMapa() { if (!sujo()) return null; const txt = prepararSalvar(); return { caminho, dados: txt, depois: () => depoisDeSalvar(txt) }; }
export const rascunhoMapa = () => (sujo() ? { caminho, texto: serializar(mapa) } : null);
export function restaurarMapa(r) { if (!r) return; mapa = preparar(JSON.parse(r.texto)); caminho = r.caminho; salvoTxt = ''; pilha.length = 0; refazer.length = 0; ui.sel = null; ui.grupo = []; for (const f of mapa.folhas) imagem(f); centralizar(); montarTudo(); }
