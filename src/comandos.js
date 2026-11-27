// Paleta de comandos (Ctrl+K): busca qualquer comando do editor pelo nome e roda.
// Cada aba registra os seus: { id, nome, grupo, tecla?, quando?() -> bool, fazer() }.
import { $, escHtml, confirmar } from './util.js';

const comandos = new Map();
let fontesDinamicas = []; // funções que devolvem comandos do momento (ex.: telas do jogo)
export function registrar(lista) { for (const c of lista) comandos.set(c.id, c); }
export function registrarDinamicos(fn) { fontesDinamicas.push(fn); }

const sem = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
let lista = [], escolhido = 0;
function todos() {
  const out = [...comandos.values()];
  for (const f of fontesDinamicas) { try { out.push(...f()); } catch { /* ignora */ } }
  return out.filter((c) => !c.quando || c.quando());
}
function montar() {
  const q = sem($('paletaBusca').value.trim());
  const palavras = q.split(/\s+/).filter(Boolean);
  lista = todos().filter((c) => palavras.every((p) => sem(`${c.grupo} ${c.nome}`).includes(p))).slice(0, 60);
  escolhido = Math.min(escolhido, Math.max(0, lista.length - 1));
  $('paletaLista').innerHTML = lista.length
    ? lista.map((c, i) => `<li class="${i === escolhido ? 'ativo' : ''}" data-i="${i}"><span class="grupo">${escHtml(c.grupo)}</span><span class="nome">${escHtml(c.nome)}</span>${teclaDe(c) ? `<kbd>${escHtml(teclaDe(c))}</kbd>` : ''}</li>`).join('')
    : '<li class="vazio">Nenhum comando com esse nome.</li>';
  $('paletaLista').querySelector('li.ativo')?.scrollIntoView({ block: 'nearest' });
}
function rodar(i) {
  const c = lista[i]; if (!c) return;
  fechar();
  setTimeout(() => c.fazer(), 0);
}
export function abrirPaleta() { $('paleta').hidden = false; $('paletaBusca').value = ''; escolhido = 0; montar(); $('paletaBusca').focus(); }
function fechar() { $('paleta').hidden = true; }
$('paletaBusca').oninput = () => { escolhido = 0; montar(); };
$('paletaBusca').onkeydown = (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); escolhido = Math.min(lista.length - 1, escolhido + 1); montar(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); escolhido = Math.max(0, escolhido - 1); montar(); }
  else if (e.key === 'Enter') { e.preventDefault(); rodar(escolhido); }
  else if (e.key === 'Escape') { e.preventDefault(); fechar(); }
};
$('paletaLista').onclick = (e) => { const li = e.target.closest('li[data-i]'); if (li) rodar(+li.dataset.i); };
$('paleta').onclick = (e) => { if (e.target === $('paleta')) fechar(); };
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); if ($('paleta').hidden) abrirPaleta(); else fechar(); }
}, true);

// ------------------------------------------------------------ atalhos editáveis (guardados neste navegador)
let meus = {};
try { meus = JSON.parse(localStorage.getItem('editorpx:atalhos') || '{}') || {}; } catch { meus = {}; }
const guardarMeus = () => { try { localStorage.setItem('editorpx:atalhos', JSON.stringify(meus)); } catch { /* sem armazenamento */ } };
export const teclaDe = (c) => meus[c.id] || c.tecla || '';
function comboDe(e) {
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return '';
  return [(e.ctrlKey || e.metaKey) && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k === ' ' ? 'Espaço' : k].filter(Boolean).join('+');
}
// Um atalho meu roda o comando antes das teclas de sempre.
window.addEventListener('keydown', (e) => {
  if (!$('modalAtalhos').hidden || !$('paleta').hidden) return;
  const combo = comboDe(e); if (!combo) return;
  const id = Object.keys(meus).find((k) => meus[k] === combo); if (!id) return;
  if (e.target.matches('input, select, textarea') && !e.ctrlKey && !e.altKey) return;
  const c = todos().find((x) => x.id === id); if (!c) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); c.fazer();
}, true);
let gravando = null;
function montarAtalhos() {
  const q = sem($('atalhosBusca').value.trim()), lista = [...comandos.values()].filter((c) => !q || sem(`${c.grupo} ${c.nome}`).includes(q));
  $('atalhosLista').innerHTML = lista.map((c) => `<li><span class="grupo">${escHtml(c.grupo)}</span><span class="nome">${escHtml(c.nome)}</span>${c.tecla ? `<kbd class="padrao" title="Padrão">${escHtml(c.tecla)}</kbd>` : ''}<button data-id="${escHtml(c.id)}" class="${gravando === c.id ? 'ativo' : ''}">${gravando === c.id ? 'aperte as teclas…' : meus[c.id] ? escHtml(meus[c.id]) : 'definir'}</button>${meus[c.id] ? `<button class="mini" data-tira="${escHtml(c.id)}" title="Tirar o meu">✕</button>` : ''}</li>`).join('');
}
export function abrirAtalhos() { gravando = null; $('modalAtalhos').hidden = false; $('atalhosBusca').value = ''; montarAtalhos(); $('atalhosBusca').focus(); }
$('atalhosBusca').oninput = montarAtalhos;
$('atalhosLista').onclick = (e) => {
  const t = e.target.closest('[data-tira]'); if (t) { delete meus[t.dataset.tira]; guardarMeus(); montarAtalhos(); return; }
  const b = e.target.closest('button[data-id]'); if (b) { gravando = b.dataset.id; montarAtalhos(); }
};
window.addEventListener('keydown', (e) => {
  if (!gravando || $('modalAtalhos').hidden) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { gravando = null; montarAtalhos(); return; }
  const combo = comboDe(e); if (!combo) return;
  const outro = Object.keys(meus).find((k) => meus[k] === combo && k !== gravando);
  if (outro) delete meus[outro]; // a mesma tecla só faz uma coisa
  meus[gravando] = combo; gravando = null; guardarMeus(); montarAtalhos();
}, true);
$('atalhosFechar').onclick = () => { gravando = null; $('modalAtalhos').hidden = true; };
$('atalhosZerar').onclick = async () => { if (await confirmar('Voltar todos os atalhos ao padrão?')) { meus = {}; guardarMeus(); montarAtalhos(); } };
registrar([{ id: 'geral.atalhos', grupo: 'Geral', nome: 'Atalhos do teclado (mudar)…', fazer: abrirAtalhos }]);
