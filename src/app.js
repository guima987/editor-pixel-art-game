// Começo do editor: abas, abrir projeto (GitHub ou pasta), configuração (editor.json) e avisos de não salvo.
import { $, toast, estado, escHtml, confirmar, diferencasJson, janelaInfo, resumoValor } from './util.js';
import { fonteGitHub, fontePasta, abrirProjeto } from './fontes.js';
import { iniciarPixel, definirProjetoPixel, artesNaoSalvas, pendentesPixel, rascunhoPixel, restaurarPixel, mostrarMudancasArte } from './pixel.js';
import { definirProjetoInterface, interfaceNaoSalva, mostrarInterface, pendenteInterface, rascunhoInterface, restaurarInterface } from './interface.js';
import { definirProjetoDados, dadosNaoSalvos, pendenteDados, rascunhoDados, restaurarDados, abrirDados } from './dados.js';
import { definirProjetoMapas, mapaNaoSalvo, mostrarMapas, pendenteMapa, rascunhoMapa, restaurarMapa, mostrarMudancasMapa } from './mapas.js';
import { textosNaoSalvos, mostrarTextos } from './textos.js';
import './arquivos.js';
import { iniciarDicas } from './dicas.js';
import { abrirAjuda } from './ajuda.js';
import { lerNovos } from './usarNoJogo.js';
import './sons.js';
import './molduras.js';
import { registrar, abrirPaleta, abrirAtalhos } from './comandos.js';

const guardar = {
  ler(k, padrao = null) { try { const v = localStorage.getItem('editorpx:' + k); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } },
  pôr(k, v) { try { if (v === null) localStorage.removeItem('editorpx:' + k); else localStorage.setItem('editorpx:' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};

// --- abas
const ABAS = { Projeto: 'vistaProjeto', Pixel: 'vistaPixel', Interface: 'vistaInterface', Mapas: 'vistaMapas', Textos: 'vistaTextos', Sons: 'vistaSons', Molduras: 'vistaMolduras', Dados: 'vistaDados', Arquivos: 'vistaArquivos' };
function abrirAba(nome) {
  for (const [n, v] of Object.entries(ABAS)) { $('aba' + n).classList.toggle('ativo', n === nome); $(v).hidden = n !== nome; }
  if (nome === 'Interface') requestAnimationFrame(mostrarInterface);
  if (nome === 'Mapas') requestAnimationFrame(mostrarMapas);
  if (nome === 'Textos') requestAnimationFrame(mostrarTextos);
  guardar.pôr('aba', nome);
}
for (const n of Object.keys(ABAS)) $('aba' + n).onclick = () => abrirAba(n);
$('abrirPaleta').onclick = () => abrirPaleta();
$('abrirAtalhos').onclick = () => abrirAtalhos();
const NOMES_ABAS = { Projeto: 'Projeto', Pixel: 'Pixel art', Interface: 'Interface', Mapas: 'Mapas', Textos: 'Textos', Sons: 'Sons', Molduras: 'Molduras', Dados: 'Dados', Arquivos: 'Arquivos' };
registrar(Object.entries(NOMES_ABAS).map(([n, nome], i) => ({ id: 'aba.' + n, grupo: 'Abas', nome: `Ir para ${nome}`, tecla: `Alt+${i + 1}`, fazer: () => abrirAba(n) })));
window.addEventListener('keydown', (e) => { if (e.altKey && !e.ctrlKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); abrirAba(Object.keys(NOMES_ABAS)[+e.key - 1]); } });

// --- projeto
let projeto = null;
// Cada gravação: o editor acompanha até a mudança estar no jogo (quando o projeto diz qual arquivo é gerado).
const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
let pub = null; // { base: sha antes, t: timeout, tent }
function marcarPub(txt, cls) { const b = $('pubEstado'); b.textContent = txt; b.className = 'pub ' + (cls || ''); b.hidden = false; }
async function aoGravar(caminho) {
  window.dispatchEvent(new CustomEvent('arquivo-gravado', { detail: { caminho } }));
  const cfg = projeto?.cfg.publicacao, f = projeto?.fonte;
  if (!cfg?.arquivo || f?.tipo !== 'github' || !f.ultimoCommit || caminho === cfg.arquivo || (cfg.ignorar || []).some((p) => (p.endsWith('/') ? caminho.startsWith(p) : caminho === p))) { marcarPub(`Salvo ✓ ${hora()}`, 'ok'); return; }
  if (!pub) { pub = { base: null, tent: 0 }; try { pub.base = (await f.ultimoCommit(cfg.arquivo))?.sha || ''; } catch { pub.base = ''; } }
  pub.tent = 0; clearTimeout(pub.t);
  marcarPub('Salvo · indo para o jogo…', 'indo');
  const olhar = async () => {
    if (!pub) return;
    try {
      const u = await f.ultimoCommit(cfg.arquivo);
      if (u && u.sha !== pub.base) { pub = null; marcarPub(`No jogo ✓ ${hora()}`, 'ok'); toast('Pronto: as mudanças já estão no jogo.'); return; }
    } catch { /* tenta de novo */ }
    if (++pub.tent > 45) { pub = null; marcarPub('Salvo; o jogo ainda não foi gerado (veja Actions no GitHub)', 'erro'); return; }
    pub.t = setTimeout(olhar, 8000);
  };
  pub.t = setTimeout(olhar, 10000);
}
function acompanhar(fonte) {
  if (fonte.acompanhada) return;
  fonte.acompanhada = true;
  const gravar = fonte.gravar.bind(fonte);
  fonte.gravar = async (...a) => { const r = await gravar(...a); aoGravar(a[0]); return r; };
}
async function usarFonte(fonte, lembrar) {
  acompanhar(fonte);
  estado('Abrindo ' + fonte.nome + '…');
  try {
    projeto = await abrirProjeto(fonte);
  } catch (e) { estado('Nenhum projeto aberto'); toast(e.message); return false; }
  estado(`${projeto.nome}${fonte.podeGravar ? '' : ' · só leitura'}`);
  document.title = `${projeto.nome} · Editor Pixel Art`;
  if (lembrar) {
    const r = guardar.ler('recentes', []).filter((x) => JSON.stringify(x) !== JSON.stringify(lembrar));
    guardar.pôr('recentes', [lembrar, ...r].slice(0, 6)); montarRecentes();
  }
  mostrarConfig();
  await lerNovos(projeto);
  definirProjetoPixel(projeto); definirProjetoDados(projeto); definirProjetoMapas(projeto);
  await definirProjetoInterface(projeto);
  oferecerRascunho();
  toast(`Projeto aberto: ${projeto.arquivos.length} arquivos, ${projeto.imagens().length} artes.`);
  return true;
}

async function abrirGitHub(dono, repo, ramo, token) {
  if (!dono || !repo) { toast('Preencha o dono e o repositório.'); return; }
  const ok = await usarFonte(fonteGitHub({ dono, repo, ramo, token }), { tipo: 'github', dono, repo, ramo: ramo || '' });
  if (ok && $('ghLembrar').checked) {
    if (token) guardar.pôr(`token:${dono}/${repo}`, token);
    guardar.pôr('abrirSozinho', { dono, repo, ramo: ramo || '' });
  }
}
$('ghAbrir').onclick = () => {
  let dono = $('ghDono').value.trim(), repo = $('ghRepo').value.trim();
  // Aceita colar o endereço inteiro: https://github.com/dono/repo
  const m = (dono + '/' + repo).match(/github\.com\/([\w.-]+)\/([\w.-]+)/) || dono.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (m) { dono = m[1]; repo = m[2].replace(/\.git$/, ''); $('ghDono').value = dono; $('ghRepo').value = repo; }
  abrirGitHub(dono, repo, $('ghRamo').value.trim(), $('ghToken').value.trim());
};
$('ghLembrar').onchange = (e) => {
  const dono = $('ghDono').value.trim(), repo = $('ghRepo').value.trim(), token = $('ghToken').value.trim();
  if (!dono || !repo) return;
  if (!e.target.checked) { guardar.pôr(`token:${dono}/${repo}`, null); guardar.pôr('abrirSozinho', null); toast('Token esquecido neste navegador.'); }
  else if (token) { guardar.pôr(`token:${dono}/${repo}`, token); toast('Token guardado neste navegador.'); }
};
for (const id of ['ghDono', 'ghRepo']) $(id).addEventListener('change', () => {
  const t = guardar.ler(`token:${$('ghDono').value.trim()}/${$('ghRepo').value.trim()}`);
  if (t) { $('ghToken').value = t; $('ghLembrar').checked = true; }
});

if (!('showDirectoryPicker' in window)) { $('pastaAbrir').disabled = true; $('pastaAviso').textContent = 'Este navegador não abre pastas. Use o Chrome ou o Edge no computador, ou abra pelo GitHub.'; }
$('pastaAbrir').onclick = async () => {
  try { await usarFonte(await fontePasta(), null); } catch (e) { if (e.name !== 'AbortError') toast('Não deu para abrir a pasta: ' + e.message); }
};

function montarRecentes() {
  const box = $('recentes'), r = guardar.ler('recentes', []);
  box.innerHTML = r.length ? '' : '<span class="dica">Nenhum ainda.</span>';
  for (const x of r) {
    const b = document.createElement('button');
    b.textContent = `${x.dono}/${x.repo}${x.ramo ? ` (${x.ramo})` : ''}`;
    b.onclick = () => { $('ghDono').value = x.dono; $('ghRepo').value = x.repo; $('ghRamo').value = x.ramo; const t = guardar.ler(`token:${x.dono}/${x.repo}`); $('ghToken').value = t || ''; $('ghLembrar').checked = !!t; abrirGitHub(x.dono, x.repo, x.ramo, t || ''); };
    box.append(b);
  }
}

// --- configuração (editor.json)
const juntar = (l) => (l || []).filter(Boolean).join(', ');
function mostrarConfig() {
  $('cartaoConfig').hidden = !projeto;
  if (!projeto) return;
  const c = projeto.cfg;
  $('cfgNome').value = c.nome || ''; $('cfgJogo').value = c.jogo || '';
  $('cfgArtes').value = juntar([].concat(c.artes || [])); $('cfgPaineis').value = juntar([].concat(c.paineis || []));
  $('cfgInterface').value = c.interface || ''; $('cfgDados').value = juntar([].concat(c.dados || [])); $('cfgPacote').value = juntar([].concat(c.pacote || []));
  const linhas = [
    ['Origem', projeto.fonte.nome], ['Gravar', projeto.fonte.podeGravar ? 'sim' : 'não (sem token)'],
    ['Arquivos', projeto.arquivos.length], ['Artes do jogo', projeto.imagensDoJogo().length], ['Artes do pacote', projeto.imagensDoPacote().length],
    ['editor.json', projeto.arquivos.some((a) => a.caminho === 'editor.json') ? 'sim' : 'ainda não (usando o padrão)'],
  ];
  $('infoProjeto').innerHTML = linhas.map(([a, b]) => `<dt>${escHtml(a)}</dt><dd>${escHtml(b)}</dd>`).join('');
}
const separar = (t) => t.split(',').map((x) => x.trim()).filter(Boolean);
$('cfgSalvar').onclick = async () => {
  if (!projeto) return;
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token do GitHub para gravar.'); return; }
  const c = { ...projeto.cfg };
  const pôr = (k, v) => { if (v === '' || (Array.isArray(v) && !v.length)) delete c[k]; else c[k] = v; };
  pôr('nome', $('cfgNome').value.trim()); pôr('jogo', $('cfgJogo').value.trim());
  pôr('artes', separar($('cfgArtes').value)); pôr('paineis', separar($('cfgPaineis').value));
  pôr('interface', $('cfgInterface').value.trim()); pôr('dados', separar($('cfgDados').value)); pôr('pacote', separar($('cfgPacote').value));
  try {
    await projeto.fonte.gravar('editor.json', JSON.stringify(c, null, 2) + '\n', 'Editor: configuração do projeto');
    toast('editor.json salvo.');
    await usarFonte(projeto.fonte, null);
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
};
$('cfgRecarregar').onclick = async () => { if (projeto) await usarFonte(projeto.fonte, null); };

window.addEventListener('beforeunload', (e) => { if (artesNaoSalvas() || interfaceNaoSalva() || dadosNaoSalvos() || mapaNaoSalvo() || textosNaoSalvos()) { e.preventDefault(); e.returnValue = ''; } });

// --- início: ?repo=dono/nome&ramo=… abre direto (só leitura se não houver token lembrado)
iniciarPixel();
iniciarDicas();
$('abrirAjuda').onclick = () => abrirAjuda(guardar.ler('aba', 'Projeto'));
if (!window.EDITOR_FIXO && !guardar.ler('viuAjuda')) { guardar.pôr('viuAjuda', true); setTimeout(() => abrirAjuda('Projeto'), 400); } // primeira vez: o guia abre sozinho
document.addEventListener('keydown', (e) => { if (e.key === 'F1') { e.preventDefault(); abrirAjuda(guardar.ler('aba', 'Projeto')); } });
montarRecentes();
const q = new URLSearchParams(location.search);
const pedido = q.get('repo');
// Cópia do editor feita para um jogo (tools/empacotar.py --jogo): já sabe o repositório; só pede o token uma vez
// por aparelho. O "link pessoal" (#acesso=…) traz o token de volta se o navegador tiver apagado os dados.
const FIXO = window.EDITOR_FIXO || null;
if (FIXO) {
  const chaveT = `token:${FIXO.dono}/${FIXO.repo}`;
  document.title = `Editor — ${FIXO.nome || FIXO.repo}`;
  $('cartaoFixo').hidden = false; $('cartaoGitHub').hidden = true; $('cartaoPasta').hidden = true;
  $('fixoTitulo').textContent = `Editor do ${FIXO.nome || FIXO.repo}`; $('fixoRepo').textContent = `${FIXO.dono}/${FIXO.repo}`;
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('acesso')) { guardar.pôr(chaveT, h.get('acesso')); history.replaceState(null, '', location.pathname + location.search); }
  $('ghDono').value = FIXO.dono; $('ghRepo').value = FIXO.repo; $('ghRamo').value = FIXO.ramo || ''; $('ghLembrar').checked = true;
  const entrar = async (t) => {
    $('ghToken').value = t;
    const ok = await usarFonte(fonteGitHub({ dono: FIXO.dono, repo: FIXO.repo, ramo: FIXO.ramo || '', token: t }), { tipo: 'github', dono: FIXO.dono, repo: FIXO.repo, ramo: FIXO.ramo || '' });
    if (ok) { guardar.pôr(chaveT, t); $('fixoPedir').hidden = true; $('fixoAberto').hidden = false; $('fixoTexto').textContent = 'Aberto e pronto para gravar. Da próxima vez o editor abre sozinho neste aparelho.'; }
    else { guardar.pôr(chaveT, null); $('fixoTexto').textContent = 'O token não abriu o repositório (vencido ou sem permissão). Cole um novo.'; abrirAba('Projeto'); }
    return ok;
  };
  $('fixoEntrar').onclick = async () => { const t = $('fixoToken').value.trim(); if (!t) { $('fixoToken').focus(); return; } if (await entrar(t)) abrirAba('Pixel'); };
  $('fixoToken').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('fixoEntrar').click(); });
  $('fixoSair').onclick = () => { guardar.pôr(chaveT, null); $('fixoPedir').hidden = false; $('fixoAberto').hidden = true; $('fixoToken').value = ''; toast('Token esquecido neste aparelho.'); };
  $('fixoLink').onclick = async () => {
    const t = guardar.ler(chaveT); if (!t) return;
    const link = `${location.origin}${location.pathname}#acesso=${encodeURIComponent(t)}`;
    try { await navigator.clipboard.writeText(link); toast('Link pessoal copiado: guarde nos favoritos (só para você).'); } catch { prompt('Copie o seu link pessoal:', link); }
  };
  const t = guardar.ler(chaveT);
  if (t) { const aba = guardar.ler('aba', 'Pixel'); abrirAba('Projeto'); entrar(t).then((ok) => ok && abrirAba(ABAS[aba] && aba !== 'Projeto' ? aba : 'Pixel')); }
  else { abrirAba('Projeto'); setTimeout(() => $('fixoToken').focus(), 300); }
} else if (pedido && /^[\w.-]+\/[\w.-]+$/.test(pedido)) {
  const [dono, repo] = pedido.split('/');
  $('ghDono').value = dono; $('ghRepo').value = repo; $('ghRamo').value = q.get('ramo') || '';
  const t = guardar.ler(`token:${dono}/${repo}`); if (t) { $('ghToken').value = t; $('ghLembrar').checked = true; }
  abrirGitHub(dono, repo, q.get('ramo') || '', t || '').then(() => abrirAba(q.get('aba') || 'Pixel'));
} else if (guardar.ler('abrirSozinho')) {
  // Abre sozinho o último projeto (com o token guardado) e volta para a aba em que estava.
  const x = guardar.ler('abrirSozinho'), t = guardar.ler(`token:${x.dono}/${x.repo}`) || '', aba = guardar.ler('aba', 'Pixel');
  $('ghDono').value = x.dono; $('ghRepo').value = x.repo; $('ghRamo').value = x.ramo || ''; $('ghToken').value = t;
  abrirAba('Projeto');
  abrirGitHub(x.dono, x.repo, x.ramo || '', t).then(() => abrirAba(ABAS[aba] ? aba : 'Pixel'));
} else {
  // Sem nada guardado: já deixa preenchido o último projeto aberto.
  const x = guardar.ler('recentes', [])[0];
  if (x) { $('ghDono').value = x.dono; $('ghRepo').value = x.repo; $('ghRamo').value = x.ramo || ''; const t = guardar.ler(`token:${x.dono}/${x.repo}`); if (t) $('ghToken').value = t; }
  abrirAba('Projeto');
}


// ------------------------------------------------------------ salvar tudo: artes, mapa, interface e dados num commit só
async function salvarTudo() {
  if (!projeto) return;
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token do GitHub na aba Projeto.'); return; }
  const itens = [...await pendentesPixel(), pendenteMapa(), pendenteInterface(), pendenteDados()].filter(Boolean);
  if (!itens.length) { toast('Nada para salvar: está tudo gravado.'); return; }
  $('salvarTudo').disabled = true; marcarPub(`Salvando ${itens.length} arquivo(s)…`, 'indo');
  try {
    const nomes = itens.map((i) => i.caminho.split('/').pop());
    await projeto.fonte.gravarVarios(itens.map(({ caminho, dados }) => ({ caminho, dados })), `Editor: ${nomes.slice(0, 4).join(', ')}${nomes.length > 4 ? ` e mais ${nomes.length - 4}` : ''}`);
    for (const i of itens) i.depois();
    toast(`Salvo num commit só: ${itens.length} arquivo(s).`);
    aoGravar(itens[0].caminho); limparRascunho();
  } catch (e) { toast('Não deu para salvar: ' + e.message); marcarPub('Não salvou', 'erro'); }
  $('salvarTudo').disabled = false;
}
$('salvarTudo').onclick = salvarTudo;
window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); salvarTudo(); } });
registrar([{ id: 'geral.salvarTudo', grupo: 'Geral', nome: 'Salvar tudo (um commit só)', tecla: 'Ctrl+Alt+S', fazer: salvarTudo }]);

// ------------------------------------------------------------ rascunho automático (no navegador): volta o que não foi salvo
const bd = () => new Promise((ok, erro) => { const r = indexedDB.open('editorpx', 1); r.onupgradeneeded = () => r.result.createObjectStore('rascunhos'); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
async function bdFazer(modo, fn) { const db = await bd(); return new Promise((ok, erro) => { const t = db.transaction('rascunhos', modo), q = fn(t.objectStore('rascunhos')); t.oncomplete = () => ok(q?.result); t.onerror = () => erro(t.error); }); }
const chaveRascunho = () => projeto && projeto.fonte.nome;
let ultimoRascunho = '';
async function guardarRascunho() {
  if (!projeto) return;
  try {
    const r = { pixel: rascunhoPixel(), mapa: rascunhoMapa(), interface: rascunhoInterface(), dados: rascunhoDados() };
    const vazio = !r.pixel.length && !r.mapa && !r.interface && !r.dados;
    const txt = vazio ? '' : JSON.stringify(r);
    if (txt === ultimoRascunho) return;
    ultimoRascunho = txt;
    if (vazio) await bdFazer('readwrite', (s) => s.delete(chaveRascunho()));
    else await bdFazer('readwrite', (s) => s.put({ ...r, quando: Date.now() }, chaveRascunho()));
  } catch { /* sem armazenamento: segue sem rascunho */ }
}
async function limparRascunho() { ultimoRascunho = ''; try { await bdFazer('readwrite', (s) => s.delete(chaveRascunho())); } catch { /* nada */ } }
setInterval(guardarRascunho, 5000);
async function oferecerRascunho() {
  let r; try { r = await bdFazer('readonly', (s) => s.get(chaveRascunho())); } catch { return; }
  if (!r) return;
  const partes = [r.pixel?.length && `${r.pixel.length} arte(s)`, r.mapa && 'o mapa', r.interface && 'a interface', r.dados && 'dados'].filter(Boolean).join(', ');
  const quando = new Date(r.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  if (!await confirmar(`Tem um rascunho não salvo de ${quando} (${partes}).\n\nRecuperar? (Cancelar apaga o rascunho.)`)) { limparRascunho(); return; }
  await restaurarPixel(r.pixel); restaurarMapa(r.mapa); restaurarInterface(r.interface); restaurarDados(r.dados);
  toast('Rascunho recuperado. Confira e salve (Ctrl+Alt+S salva tudo).');
}


// ------------------------------------------------------------ abrir uma mudança (aba Arquivos → Últimos salvos)
// Abre o arquivo na aba dele e mostra o que mudou naquela gravação.
window.addEventListener('abrir-mudanca', async (e) => {
  if (!projeto) return;
  const { caminho: c, sha, pai, status, quando } = e.detail, f = projeto.fonte;
  const ler = async (ref) => { if (!ref) return null; try { return await f.lerEm(c, ref); } catch { return null; } };
  toast(`Abrindo ${c}…`);
  const [antes, depois] = await Promise.all([status === 'added' ? null : ler(pai), ler(sha)]);
  const txt = (b) => (b ? new TextDecoder().decode(b) : null);
  const naPasta = (lista) => lista.some((p) => c.startsWith(p));
  if (/\.png$/i.test(c)) { abrirAba('Pixel'); await mostrarMudancasArte(c, antes, depois); return; }
  if (/\.json$/i.test(c) && naPasta(projeto.mapas)) { abrirAba('Mapas'); await mostrarMudancasMapa(c, txt(antes), txt(depois)); return; }
  if (/\.(mp3|ogg|wav)$/i.test(c)) {
    abrirAba('Sons');
    const url = (b) => (b ? URL.createObjectURL(new Blob([b])) : '');
    janelaInfo(`Som: ${c.split('/').pop()} (${quando})`, `${antes ? `<p class="dica">Antes</p><audio controls src="${url(antes)}"></audio>` : '<p class="dica">Som novo nesta gravação.</p>'}<p class="dica">Depois</p><audio controls src="${url(depois)}"></audio>`);
    return;
  }
  let linhas = '', aba = null;
  if (/\.json$/i.test(c)) {
    let a = null, b = null; try { a = antes ? JSON.parse(txt(antes)) : {}; b = JSON.parse(txt(depois)); } catch { /* não é JSON válido */ }
    if (b) {
      const dif = diferencasJson(a, b);
      linhas = dif.length ? `<table class="tabela-dif"><tr><th>Onde</th><th>Antes</th><th>Depois</th></tr>${dif.map((d) => `<tr><td><code>${escHtml(d.caminho)}</code></td><td>${escHtml(resumoValor(d.antes))}</td><td>${escHtml(resumoValor(d.depois))}</td></tr>`).join('')}</table>` : '<p class="dica">Nada mudou.</p>';
    }
    if (c === projeto.interface) aba = 'Interface'; else if (naPasta(projeto.dados)) aba = 'Dados';
  }
  if (!linhas) { // texto: linhas que entraram e saíram
    const la = (txt(antes) || '').split('\n'), lb = (txt(depois) || '').split('\n'), sa = new Set(la), sb = new Set(lb);
    const dif = [...la.filter((l) => !sb.has(l)).map((l) => `<div style="color:#e5534b">− ${escHtml(l.slice(0, 200))}</div>`), ...lb.filter((l) => !sa.has(l)).map((l) => `<div style="color:#57ab5a">+ ${escHtml(l.slice(0, 200))}</div>`)];
    linhas = `<pre style="white-space:pre-wrap;font-size:11px">${dif.slice(0, 300).join('') || 'Nada mudou.'}</pre>`;
  }
  const j = janelaInfo(`O que mudou em ${c} (${quando})`, linhas + (aba ? `<div class="linha" style="margin-top:10px"><button class="primario" data-ir>Abrir na aba ${aba}</button></div>` : ''), 820);
  if (aba) j.fundo.querySelector('[data-ir]').onclick = () => { j.fechar(); abrirAba(aba); if (aba === 'Dados') abrirDados(c); };
});
