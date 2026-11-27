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
registrar([{ id: 'so.aba', grupo: 'Sons', nome: 'Sons do jogo: ouvir, trocar, gerar efeito', fazer: () => $('abaSons').click() }]);
