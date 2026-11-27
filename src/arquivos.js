// Aba Arquivos: renomear, mover, duplicar e apagar arquivos do projeto, sabendo antes onde cada um é usado.
import { $, toast, escHtml, imagemDoProjeto, alterados, perguntar, confirmar } from './util.js';
import { registrar } from './comandos.js';

let projeto = null, atual = '';
const textos = new Map(); // caminho -> texto (cache para a busca de onde é usado)
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; atual = ''; textos.clear(); montarLista(); mostrar(); gravacoes = null; if (modo === 'recentes') montarRecentes(); });

// ------------------------------------------------------------ últimos salvos (gravações no GitHub)
let modo = 'recentes', gravacoes = null;
const detalhes = new Map(); // sha -> Promise<{ pai, arquivos }>
const robo = (msg) => /^Gerar dist\//.test(msg) || /\[bot\]|github-actions/i.test(msg);
function trocarModo(m) {
  modo = m; $('arModoRecentes').classList.toggle('ativo', m === 'recentes'); $('arModoTodos').classList.toggle('ativo', m === 'todos');
  $('arBlocoRecentes').hidden = m !== 'recentes'; $('arBlocoTodos').hidden = m !== 'todos';
  if (m === 'recentes') montarRecentes(); else montarLista();
  mostrar();
}
$('arModoRecentes').onclick = () => trocarModo('recentes');
$('arModoTodos').onclick = () => trocarModo('todos');
$('arRecarregar').onclick = () => { gravacoes = null; detalhes.clear(); montarRecentes(); };
$('arVerGerados').onchange = () => montarRecentes();
const dataBr = (d) => { const x = new Date(d); return `${x.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })} às ${x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
const ROTULO = { added: 'novo', removed: 'apagado', modified: 'mudou', renamed: 'renomeado' };
async function montarRecentes() {
  const box = $('arRecentes');
  if (!projeto) { box.innerHTML = '<p class="dica">Abra um projeto.</p>'; return; }
  if (!projeto.fonte.recentes) { box.innerHTML = '<p class="dica">O histórico só existe quando o projeto é aberto pelo GitHub.</p>'; return; }
  if (!gravacoes) {
    box.innerHTML = '<p class="dica">Buscando as gravações…</p>';
    try { gravacoes = await projeto.fonte.recentes(40); } catch (e) { box.innerHTML = `<p class="dica">Não deu para buscar: ${escHtml(e.message)}</p>`; return; }
  }
  const verRobo = $('arVerGerados').checked;
  const lista = gravacoes.filter((g) => verRobo || !robo(g.msg));
  box.innerHTML = lista.length ? '' : '<p class="dica">Nenhuma gravação ainda.</p>';
  for (const gv of lista) {
    const d = document.createElement('div'); d.className = 'rec' + (robo(gv.msg) ? ' robo' : '');
    d.innerHTML = `<div class="quando">${escHtml(dataBr(gv.data))}</div><div class="msg">${escHtml(gv.msg.split('\n')[0])}</div><div class="arqs"><span class="dica">…</span></div>`;
    box.append(d);
    if (!detalhes.has(gv.sha)) detalhes.set(gv.sha, projeto.fonte.arquivosDe(gv.sha));
    detalhes.get(gv.sha).then((det) => {
      const arqs = d.querySelector('.arqs'); arqs.innerHTML = '';
      const mostrarAte = (n) => { [...arqs.querySelectorAll('button.arq')].forEach((b, i) => { b.hidden = i >= n; }); };
      for (const a of det.arquivos) {
        const b = document.createElement('button'); b.className = 'arq';
        b.innerHTML = `<span class="st">${escHtml(ROTULO[a.status] || a.status)}</span>${escHtml(a.caminho)}`;
        b.title = a.status === 'removed' ? 'Este arquivo foi apagado nesta gravação' : `Abrir ${a.caminho} no editor e mostrar o que mudou nesta gravação`;
        b.disabled = a.status === 'removed';
        b.onclick = () => window.dispatchEvent(new CustomEvent('abrir-mudanca', { detail: { caminho: a.caminho, sha: gv.sha, pai: det.pai, status: a.status, quando: dataBr(gv.data) } }));
        arqs.append(b);
      }
      if (!det.arquivos.length) arqs.innerHTML = '<span class="dica">(sem arquivos)</span>';
      if (det.arquivos.length > 8) {
        mostrarAte(8);
        const mais = document.createElement('button'); mais.className = 'arq'; mais.textContent = `… ver mais ${det.arquivos.length - 8} arquivo(s)`; mais.title = 'Mostrar todos os arquivos desta gravação';
        mais.onclick = () => { mostrarAte(Infinity); mais.remove(); }; arqs.append(mais);
      }
    }).catch(() => { d.querySelector('.arqs').innerHTML = '<span class="dica">não deu para ver os arquivos</span>'; });
  }
}
// Uma gravação feita agora pelo editor entra no topo da lista.
window.addEventListener('arquivo-gravado', () => { gravacoes = null; if (modo === 'recentes' && !$('vistaArquivos').hidden) setTimeout(montarRecentes, 1500); });


function montarLista() {
  const box = $('arLista'); if (!projeto) { box.innerHTML = '<p class="dica">Abra um projeto.</p>'; return; }
  const q = $('arBusca').value.trim().toLowerCase();
  const lista = projeto.arquivos.map((a) => a.caminho).filter((c) => !q || c.toLowerCase().includes(q)).sort();
  box.innerHTML = lista.slice(0, 800).map((c) => `<button data-c="${escHtml(c)}" class="${c === atual ? 'ativo' : ''}">${escHtml(c)}</button>`).join('') + (lista.length > 800 ? `<p class="dica">… e mais ${lista.length - 800}. Use a busca.</p>` : '');
}
$('arBusca').oninput = montarLista;
$('arLista').onclick = (e) => { const b = e.target.closest('button[data-c]'); if (b) { atual = b.dataset.c; montarLista(); mostrar(); } };
async function mostrar() {
  const box = $('arDetalhe');
  if (!atual) { box.innerHTML = modo === 'recentes' ? '<p class="vazio">Aqui ficam as últimas gravações do projeto, da mais nova para a mais velha.<br>Clique num arquivo da lista para abrir ele na aba certa (pixel art, mapa, interface, dados, som) e ver o que mudou.</p>' : '<p class="vazio">Escolha um arquivo à esquerda.</p>'; return; }
  const info = projeto.arquivos.find((a) => a.caminho === atual);
  box.innerHTML = `<h2 style="margin:0 0 6px;font-size:15px;word-break:break-all">${escHtml(atual)}</h2><p class="dica">${info?.tamanho ? `${(info.tamanho / 1024).toFixed(1)} KB` : ''}</p>
    <div id="arPrevia" class="ar-previa"></div>
    <div class="linha"><button id="arRenomear">Renomear / mover…</button><button id="arDuplicar">Duplicar…</button><button id="arApagar" class="perigo">Apagar</button></div>
    <div class="linha"><button id="arUso">Onde é usado?</button><span class="dica" id="arUsoEstado"></span></div><ul class="ar-uso" id="arUsoLista"></ul>`;
  const pv = $('arPrevia');
  if (/\.png$/i.test(atual)) imagemDoProjeto(projeto, atual).then((im) => { const z = Math.max(1, Math.floor(Math.min(256 / im.width, 192 / im.height))); im.style.width = `${im.width * z}px`; im.style.imageRendering = 'pixelated'; pv.append(im); pv.insertAdjacentHTML('beforeend', `<span class="dica">${im.width}×${im.height}</span>`); }).catch(() => {});
  else if (/\.(mp3|ogg|wav)$/i.test(atual)) projeto.fonte.ler(atual).then((b) => { const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(new Blob([b])); pv.append(a); });
  else if (/\.(json|js|mjs|css|html|md|txt)$/i.test(atual) && (info?.tamanho || 0) < 200000) projeto.fonte.ler(atual).then((b) => { pv.innerHTML = `<pre>${escHtml(new TextDecoder().decode(b).slice(0, 3000))}</pre>`; });
  $('arRenomear').onclick = () => renomear(false);
  $('arDuplicar').onclick = () => renomear(true);
  $('arApagar').onclick = apagar;
  $('arUso').onclick = () => ondeUsado(atual, true);
}
// Procura o caminho (e o caminho sem "assets/") nos arquivos de texto do projeto.
async function ondeUsado(c, mostrarLista) {
  const candidatos = projeto.arquivos.filter((a) => /\.(json|js|mjs|css|html|md)$/i.test(a.caminho) && !/^dist\//.test(a.caminho) && (a.tamanho || 0) < 700000 && a.caminho !== c);
  const nomes = [c, c.replace(/^assets\//, '')].filter((v, i, l) => l.indexOf(v) === i), achados = [];
  let n = 0;
  for (const a of candidatos) {
    if (mostrarLista) $('arUsoEstado').textContent = `Procurando… ${++n}/${candidatos.length}`;
    if (!textos.has(a.caminho)) { try { textos.set(a.caminho, new TextDecoder().decode(await projeto.fonte.ler(a.caminho))); } catch { textos.set(a.caminho, ''); } }
    const t = textos.get(a.caminho), vezes = nomes.reduce((s, nm) => s + (t.split(nm).length - 1), 0);
    if (vezes) achados.push({ caminho: a.caminho, vezes });
  }
  if (mostrarLista) {
    $('arUsoEstado').textContent = achados.length ? `Usado em ${achados.length} arquivo(s):` : 'Não achei em nenhum arquivo de texto (pode ser montado no código).';
    $('arUsoLista').innerHTML = achados.map((x) => `<li><code>${escHtml(x.caminho)}</code> <span class="dica">${x.vezes}×</span></li>`).join('');
  }
  return achados;
}
async function renomear(duplicar) {
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token na aba Projeto.'); return; }
  const novo = await perguntar(duplicar ? 'Caminho da cópia:' : 'Novo caminho (renomear ou mover de pasta):', duplicar ? atual.replace(/(\.\w+)$/, '_copia$1') : atual);
  if (!novo || novo === atual) return;
  if (projeto.arquivos.some((a) => a.caminho === novo)) { toast('Já existe um arquivo com esse caminho.'); return; }
  try {
    const bytes = alterados.has(atual) ? new Uint8Array(await (await fetch(alterados.get(atual))).arrayBuffer()) : await projeto.fonte.ler(atual);
    let refs = [];
    if (!duplicar) {
      $('arUsoEstado').textContent = 'Vendo onde é usado…'; refs = await ondeUsado(atual, false);
      if (refs.length && !await confirmar(`“${atual}” aparece em ${refs.length} arquivo(s):\n${refs.map((r) => '• ' + r.caminho).join('\n')}\n\nTrocar o caminho nesses arquivos também?`)) refs = [];
    }
    const itens = [{ caminho: novo, dados: bytes }];
    for (const r of refs) { const t = textos.get(r.caminho); itens.push({ caminho: r.caminho, dados: t.split(atual).join(novo) }); textos.set(r.caminho, t.split(atual).join(novo)); }
    await projeto.fonte.gravarVarios(itens, duplicar ? `Editor: cópia de ${atual} em ${novo}` : `Editor: ${atual} → ${novo}${refs.length ? ` (e ${refs.length} referência(s))` : ''}`);
    projeto.arquivos.push({ caminho: novo, tamanho: bytes.length });
    if (!duplicar) { await projeto.fonte.apagar(atual, `Editor: ${atual} → ${novo}`); projeto.arquivos = projeto.arquivos.filter((a) => a.caminho !== atual); }
    toast(duplicar ? `Cópia criada: ${novo}` : `Agora é ${novo}${refs.length ? ` (${refs.length} referência(s) trocadas)` : ''}.`);
    atual = novo; montarLista(); mostrar();
    window.dispatchEvent(new CustomEvent('arquivos-mudaram'));
  } catch (e) { toast('Não deu: ' + e.message); }
}
async function apagar() {
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token na aba Projeto.'); return; }
  $('arUsoEstado').textContent = 'Vendo onde é usado…';
  const refs = await ondeUsado(atual, true);
  if (!await confirmar(`Apagar “${atual}”?${refs.length ? `\n\nAtenção: ele é usado em ${refs.length} arquivo(s). O jogo pode quebrar.` : ''}\n\n(Dá para trazer de volta pelas versões do GitHub.)`)) return;
  try {
    await projeto.fonte.apagar(atual, `Editor: apagar ${atual}`);
    projeto.arquivos = projeto.arquivos.filter((a) => a.caminho !== atual);
    toast(`Apagado: ${atual}`); atual = ''; montarLista(); mostrar();
    window.dispatchEvent(new CustomEvent('arquivos-mudaram'));
  } catch (e) { toast('Não deu: ' + e.message); }
}
registrar([{ id: 'ar.aba', grupo: 'Arquivos', nome: 'Renomear, mover ou apagar arquivos', fazer: () => $('abaArquivos').click() }]);
