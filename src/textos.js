// Aba Textos: todos os textos das telas do jogo numa lista, para revisar e trocar sem abrir tela por tela.
// O editor abre o jogo escondido, passa por cada tela que o jogo registrou e anota os textos; o que você trocar
// vira ajuste de texto da interface (vale em pé e deitado) e é salvo no interface.json.
import { $, toast, escHtml } from './util.js';
import { jogoParaMoldura, dadosInterface, SANDBOX_JOGO, textosAtuais, definirTextos, salvarInterface } from './interface.js';
import { registrar } from './comandos.js';

let projeto = null, itens = new Map(), mudancas = {}, lendo = false; // seletor -> { texto, nome, telas: Set }
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; itens = new Map(); mudancas = {}; montar(); });

async function lerTextos() {
  if (!projeto) { $('txEstado').textContent = 'Abra um projeto na aba Projeto.'; return; }
  if (lendo) return; lendo = true;
  $('txEstado').textContent = 'Abrindo o jogo para ler os textos…';
  const j = await jogoParaMoldura(); if (j.erro) { lendo = false; toast(j.erro); $('txEstado').textContent = 'Não deu para abrir o jogo: ' + j.erro; return; }
  itens = new Map(); mudancas = {};
  $('txEstado').textContent = 'Abrindo o jogo…'; $('txLer').disabled = true;
  const fr = document.createElement('iframe'); fr.setAttribute('sandbox', SANDBOX_JOGO); fr.style.cssText = 'position:fixed;left:-3000px;top:0;width:390px;height:844px;';
  document.body.append(fr);
  let telas = [], fila = [], esperando = null, tempo = 0;
  const pedir = (m) => fr.contentWindow.postMessage(Object.assign({ ponte: 'editor' }, m), '*');
  const proxima = () => {
    clearTimeout(tempo);
    if (!fila.length) { fim(); return; }
    esperando = fila.shift(); $('txEstado').textContent = `Lendo: ${esperando}… (${telas.length - fila.length}/${telas.length})`;
    pedir({ tipo: 'abrirTela', nome: esperando });
    tempo = setTimeout(proxima, 8000); // tela que não respondeu: segue
  };
  const fim = () => { lendo = false; window.removeEventListener('message', ouvir); fr.remove(); $('txLer').disabled = false; $('txEstado').textContent = `${itens.size} textos de ${telas.length + 1} telas.`; montar(); };
  const ouvir = (e) => {
    const m = e.data; if (e.source !== fr.contentWindow || !m || m.ponte !== 'jogo') return;
    if (m.tipo === 'ola') pedir({ tipo: 'config', tela: 'retrato', dados: dadosInterface() });
    else if (m.tipo === 'telas') telas = m.nomes || [];
    else if (m.tipo === 'pronto') setTimeout(() => pedir({ tipo: 'listarTextos', pedido: 'Começo' }), 2500);
    else if (m.tipo === 'telaAberta') pedir({ tipo: 'listarTextos', pedido: esperando });
    else if (m.tipo === 'textos') {
      for (const it of m.itens) { const x = itens.get(it.seletor) || { texto: it.texto, nome: it.nome, telas: new Set() }; x.telas.add(m.pedido); itens.set(it.seletor, x); }
      if (m.pedido === 'Começo') { fila = [...telas]; proxima(); } else proxima();
    }
  };
  window.addEventListener('message', ouvir);
  if (j.src) fr.src = j.src; else fr.srcdoc = j.srcdoc;
}
function montar() {
  const box = $('txLista'), q = $('txBusca').value.trim().toLowerCase(), meus = textosAtuais();
  if (!itens.size) { box.innerHTML = '<tr><td colspan="3" class="vazio">Aperte “Ler os textos do jogo”: o editor passa por todas as telas e lista o que está escrito.</td></tr>'; return; }
  const linhas = [...itens].filter(([s, it]) => !q || it.texto.toLowerCase().includes(q) || (meus[s] || '').toLowerCase().includes(q) || [...it.telas].join(' ').toLowerCase().includes(q));
  box.innerHTML = linhas.map(([s, it]) => `<tr><td class="telas">${escHtml([...it.telas].join(', '))}<br><code>${escHtml(it.nome)}</code></td><td>${escHtml(it.texto)}</td><td><input type="text" data-s="${escHtml(s)}" value="${escHtml(mudancas[s] ?? meus[s] ?? '')}" placeholder="(igual)"></td></tr>`).join('');
  $('txSalvar').disabled = !Object.keys(mudancas).length;
}
$('txLista').oninput = (e) => { const i = e.target.closest('input[data-s]'); if (!i) return; mudancas[i.dataset.s] = i.value; $('txSalvar').disabled = false; };
$('txBusca').oninput = montar;
$('txLer').onclick = lerTextos;
$('txSalvar').onclick = async () => {
  if (!Object.keys(mudancas).length) return;
  definirTextos(Object.fromEntries(Object.entries(mudancas).map(([s, v]) => [s, v.trim() || null])));
  mudancas = {}; await salvarInterface(); montar(); toast('Textos salvos (no interface.json).');
};
// Ao abrir a aba, lê sozinho (da primeira vez).
export function mostrarTextos() { if (projeto && !itens.size && !lendo) lerTextos(); }
export const textosNaoSalvos = () => Object.keys(mudancas).length > 0;
registrar([{ id: 'tx.ler', grupo: 'Textos', nome: 'Ler os textos de todas as telas do jogo', fazer: () => { $('abaTextos').click(); lerTextos(); } }]);
