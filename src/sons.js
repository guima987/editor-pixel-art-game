// Aba Sons: ouvir, trocar e baixar os sons do jogo; gerar efeitos sonoros novos no ElevenLabs (com a chave da sua
// conta, guardada só neste navegador). Músicas não: só efeitos.
import { $, toast, escHtml, confirmar } from './util.js';
import { registrar } from './comandos.js';

let projeto = null, atual = '', gerado = null; // gerado: Blob do último efeito gerado
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; atual = ''; montarLista(); mostrar(); });
window.addEventListener('arquivos-mudaram', () => montarLista());
const ehSom = (c) => /\.(mp3|ogg|wav|m4a)$/i.test(c);
const tipoDe = (c) => (/\.ogg$/i.test(c) ? 'audio/ogg' : /\.wav$/i.test(c) ? 'audio/wav' : 'audio/mpeg');
const chave = { ler: () => { try { return localStorage.getItem('editorpx:elevenlabs') || ''; } catch { return ''; } }, pôr: (v) => { try { if (v) localStorage.setItem('editorpx:elevenlabs', v); else localStorage.removeItem('editorpx:elevenlabs'); } catch { /* sem armazenamento */ } } };

function montarLista() {
  const box = $('soLista'); if (!projeto) { box.innerHTML = '<p class="dica">Abra um projeto.</p>'; return; }
  const q = $('soBusca').value.trim().toLowerCase(), lista = projeto.arquivos.map((a) => a.caminho).filter((c) => ehSom(c) && (!q || c.toLowerCase().includes(q))).sort();
  box.innerHTML = lista.length ? lista.map((c) => `<div class="so-item ${c === atual ? 'ativo' : ''}" data-c="${escHtml(c)}"><button class="mini" data-tocar="${escHtml(c)}" title="Ouvir">▶</button><span>${escHtml(c.split('/').pop())}</span><small>${escHtml(c.slice(0, c.lastIndexOf('/')))}</small></div>`).join('') : '<p class="dica">Nenhum som (.mp3, .ogg, .wav) no projeto.</p>';
}
const tocar = async (c) => { try { const b = await projeto.fonte.ler(c); const a = new Audio(URL.createObjectURL(new Blob([b], { type: tipoDe(c) }))); a.play().catch(() => {}); } catch (e) { toast('Não deu para tocar: ' + e.message); } };
$('soBusca').oninput = montarLista;
$('soLista').onclick = (e) => {
  const t = e.target.closest('[data-tocar]'); if (t) { e.stopPropagation(); tocar(t.dataset.tocar); return; }
  const it = e.target.closest('.so-item'); if (it) { atual = it.dataset.c; montarLista(); mostrar(); }
};
function mostrar() {
  $('soAtual').textContent = atual || 'nenhum (gerar cria um arquivo novo)';
  $('soOuvir').disabled = $('soTrocar').disabled = $('soBaixar').disabled = !atual;
  if (atual && !$('soSalvarComo').value) $('soSalvarComo').value = atual;
}
$('soOuvir').onclick = () => atual && tocar(atual);
$('soBaixar').onclick = async () => { const b = await projeto.fonte.ler(atual); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: tipoDe(atual) })); a.download = atual.split('/').pop(); a.click(); };
$('soTrocar').onclick = () => $('soArquivo').click();
$('soArquivo').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !atual) return;
  if (!await confirmar(`Trocar “${atual}” por “${f.name}”?`)) return;
  try { await projeto.fonte.gravar(atual, new Uint8Array(await f.arrayBuffer()), `Editor: som trocado ${atual}`); toast(`Som trocado: ${atual}`); } catch (er) { toast('Não deu: ' + er.message); }
};

// --- gerar efeito no ElevenLabs
$('soChave').value = chave.ler();
$('soChave').onchange = (e) => chave.pôr(e.target.value.trim());
$('soGerar').onclick = async () => {
  const k = $('soChave').value.trim(), texto = $('soTexto').value.trim();
  if (!k) { toast('Cole a chave da API do ElevenLabs (fica só neste navegador).'); $('soChave').focus(); return; }
  if (!texto) { toast('Descreva o efeito (em inglês funciona melhor, ex.: "wooden button click, short").'); $('soTexto').focus(); return; }
  $('soGerar').disabled = true; $('soEstadoGerar').textContent = 'Gerando… (gasta créditos da sua conta)';
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation', { method: 'POST', headers: { 'xi-api-key': k, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: texto, duration_seconds: Math.max(0.5, Math.min(22, +$('soDuracao').value || 1)), prompt_influence: 0.4 }) });
    if (!r.ok) throw new Error(r.status === 401 ? 'chave recusada' : `${r.status} ${(await r.text()).slice(0, 120)}`);
    gerado = await r.blob();
    const a = $('soPrevia'); a.src = URL.createObjectURL(gerado); a.hidden = false; a.play().catch(() => {});
    $('soEstadoGerar').textContent = 'Pronto. Ouça e, se gostar, salve no projeto.'; $('soSalvarGerado').disabled = false;
    if (!$('soSalvarComo').value) $('soSalvarComo').value = 'assets/sons/novo_efeito.mp3';
  } catch (e) { $('soEstadoGerar').textContent = 'Não deu para gerar: ' + e.message + (/Failed to fetch/i.test(e.message) ? ' (o navegador bloqueou a chamada)' : ''); }
  $('soGerar').disabled = false;
};
$('soSalvarGerado').onclick = async () => {
  if (!gerado) return;
  let c = $('soSalvarComo').value.trim().replace(/^\/+/, ''); if (!c) return; if (!/\.mp3$/i.test(c)) c += '.mp3';
  if (projeto.arquivos.some((a) => a.caminho === c) && !await confirmar(`Já existe ${c}. Trocar pelo gerado?`)) return;
  try {
    await projeto.fonte.gravar(c, new Uint8Array(await gerado.arrayBuffer()), `Editor: efeito sonoro gerado ${c}`);
    if (!projeto.arquivos.some((a) => a.caminho === c)) projeto.arquivos.push({ caminho: c, tamanho: gerado.size });
    atual = c; montarLista(); mostrar(); toast(`Salvo: ${c}`);
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
};
// --- volume de cada efeito: um arquivo .json do jogo (editor.json → "volumes", padrão editor/sons.json)
//   { "escalaJogo": 0.18, "volumes": { "martelo": 0.5, … } }  — o nome é o do arquivo sem a extensão.
//   "Ouvir" toca no volume escolhido, para comparar um efeito com o outro.
let vols = null, volsOrig = null, escalaJogo = 1, arqVols = '';
window.addEventListener('projeto-pixel', () => lerVolumes());
async function lerVolumes() {
  vols = null; arqVols = (projeto?.cfg?.volumes) || 'editor/sons.json';
  if (!projeto) return mostrarVolumes();
  try {
    if (projeto.arquivos.some((a) => a.caminho === arqVols)) {
      const d = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(arqVols)));
      vols = { ...(d.volumes || {}) }; escalaJogo = +d.escalaJogo || 1; volsOrig = d;
    } else { vols = {}; volsOrig = { volumes: {} }; escalaJogo = 1; }
  } catch (e) { toast('Não deu para ler os volumes: ' + e.message); vols = {}; volsOrig = { volumes: {} }; }
  // Todo som do projeto entra na lista (os que o arquivo não tem começam em 60%).
  for (const c of projeto.arquivos.map((a) => a.caminho).filter(ehSom)) { const n = nomeSom(c); if (!(n in vols)) vols[n] = 0.6; }
  mostrarVolumes();
}
const nomeSom = (c) => c.split('/').pop().replace(/\.[^.]+$/, '');
const caminhoDe = (n) => projeto.arquivos.map((a) => a.caminho).find((c) => ehSom(c) && nomeSom(c) === n);
function mudouAlgo() { return vols && Object.entries(vols).some(([n, v]) => v !== (volsOrig.volumes?.[n] ?? 0.6)); }
function mostrarVolumes() {
  const box = $('soVols');
  if (!vols) { box.innerHTML = ''; $('soVolInfo').textContent = 'Abra um projeto.'; return; }
  const q = $('soBusca').value.trim().toLowerCase();
  const nomes = Object.keys(vols).filter((n) => caminhoDe(n) && (!q || n.includes(q))).sort();
  $('soVolInfo').textContent = `${nomes.length} efeitos · ${arqVols}${projeto.arquivos.some((a) => a.caminho === arqVols) ? '' : ' (será criado ao salvar)'}. ▶ toca no volume escolhido, para comparar os efeitos.`;
  box.innerHTML = nomes.map((n) => {
    const v = vols[n], mudou = v !== (volsOrig.volumes?.[n] ?? 0.6);
    return `<div class="so-vol ${mudou ? 'mudou' : ''}"><button class="mini" data-vtocar="${escHtml(n)}" title="Ouvir no volume escolhido">▶</button><span title="${escHtml(caminhoDe(n))}">${escHtml(n)}</span><input type="range" min="0" max="150" step="5" value="${Math.round(v * 100)}" data-vol="${escHtml(n)}" aria-label="Volume de ${escHtml(n)}"><b>${Math.round(v * 100)}%</b></div>`;
  }).join('');
  const m = mudouAlgo(); $('soVolSalvar').disabled = $('soVolDesfazer').disabled = !m;
  $('soVolEstado').textContent = m ? 'Há mudanças não salvas.' : '';
}
async function ouvirNoVolume(n) {
  const c = caminhoDe(n); if (!c) return;
  try {
    const b = await projeto.fonte.ler(c), ac = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ac.decodeAudioData(b.slice().buffer), src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; g.gain.value = Math.min(1.5, vols[n]); // o volume escolhido (no jogo ainda passa pelas Opções do jogador)
    src.connect(g).connect(ac.destination); src.start(); src.onended = () => ac.close();
  } catch (e) { toast('Não deu para tocar: ' + e.message); }
}
$('soVols').addEventListener('input', (e) => {
  const r = e.target.closest('[data-vol]'); if (!r) return;
  vols[r.dataset.vol] = +r.value / 100; r.nextElementSibling.textContent = r.value + '%';
  r.parentElement.classList.toggle('mudou', vols[r.dataset.vol] !== (volsOrig.volumes?.[r.dataset.vol] ?? 0.6));
  const m = mudouAlgo(); $('soVolSalvar').disabled = $('soVolDesfazer').disabled = !m; $('soVolEstado').textContent = m ? 'Há mudanças não salvas.' : '';
});
$('soVols').addEventListener('change', (e) => { const r = e.target.closest('[data-vol]'); if (r) ouvirNoVolume(r.dataset.vol); });
$('soVols').addEventListener('click', (e) => { const t = e.target.closest('[data-vtocar]'); if (t) ouvirNoVolume(t.dataset.vtocar); });
$('soBusca').addEventListener('input', mostrarVolumes);
$('soVolDesfazer').onclick = () => { vols = { ...(volsOrig.volumes || {}) }; lerVolumes(); };
$('soVolSalvar').onclick = async () => {
  const d = { ...volsOrig, escalaJogo: volsOrig.escalaJogo ?? escalaJogo, volumes: Object.fromEntries(Object.entries(vols).sort(([a], [b]) => a.localeCompare(b)).map(([n, v]) => [n, +v.toFixed(2)])) };
  try {
    $('soVolSalvar').disabled = true; $('soVolEstado').textContent = 'Salvando…';
    await projeto.fonte.gravar(arqVols, JSON.stringify(d, null, 1) + '\n', 'Editor: volume dos efeitos sonoros');
    if (!projeto.arquivos.some((a) => a.caminho === arqVols)) projeto.arquivos.push({ caminho: arqVols, tamanho: 0 });
    volsOrig = d; mostrarVolumes(); toast('Volumes salvos. O jogo usa na próxima montagem.');
  } catch (e) { toast('Não deu para salvar: ' + e.message); mostrarVolumes(); }
};
window.addEventListener('beforeunload', (e) => { if (mudouAlgo()) { e.preventDefault(); e.returnValue = ''; } });

registrar([{ id: 'so.aba', grupo: 'Sons', nome: 'Sons do jogo: ouvir, trocar, gerar efeito', fazer: () => $('abaSons').click() }]);
