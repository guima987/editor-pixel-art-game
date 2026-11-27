// Paleta de comandos (Ctrl+K): busca qualquer comando do editor pelo nome e roda.
// Cada aba registra os seus: { id, nome, grupo, tecla?, quando?() -> bool, fazer() }.
import { $, escHtml } from './util.js';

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
    ? lista.map((c, i) => `<li class="${i === escolhido ? 'ativo' : ''}" data-i="${i}"><span class="grupo">${escHtml(c.grupo)}</span><span class="nome">${escHtml(c.nome)}</span>${c.tecla ? `<kbd>${escHtml(c.tecla)}</kbd>` : ''}</li>`).join('')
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
