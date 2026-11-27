// Aba Arquivos: renomear, mover, duplicar e apagar arquivos do projeto, sabendo antes onde cada um é usado.
import { $, toast, escHtml, imagemDoProjeto, alterados, perguntar, confirmar } from './util.js';
import { registrar } from './comandos.js';

let projeto = null, atual = '';
const textos = new Map(); // caminho -> texto (cache para a busca de onde é usado)
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; atual = ''; textos.clear(); montarLista(); mostrar(); });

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
  if (!atual) { box.innerHTML = '<p class="vazio">Escolha um arquivo à esquerda.</p>'; return; }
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
