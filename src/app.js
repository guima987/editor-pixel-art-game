// Começo do editor: abas, abrir projeto (GitHub ou pasta), configuração (editor.json) e avisos de não salvo.
import { $, toast, estado, escHtml } from './util.js';
import { fonteGitHub, fontePasta, abrirProjeto } from './fontes.js';
import { iniciarPixel, definirProjetoPixel, artesNaoSalvas } from './pixel.js';
import { definirProjetoInterface, interfaceNaoSalva, mostrarInterface } from './interface.js';
import { definirProjetoDados, dadosNaoSalvos } from './dados.js';
import { definirProjetoMapas, mapaNaoSalvo, mostrarMapas } from './mapas.js';
import { registrar, abrirPaleta, abrirAtalhos } from './comandos.js';

const guardar = {
  ler(k, padrao = null) { try { const v = localStorage.getItem('editorpx:' + k); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } },
  pôr(k, v) { try { if (v === null) localStorage.removeItem('editorpx:' + k); else localStorage.setItem('editorpx:' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};

// --- abas
const ABAS = { Projeto: 'vistaProjeto', Pixel: 'vistaPixel', Interface: 'vistaInterface', Mapas: 'vistaMapas', Dados: 'vistaDados' };
function abrirAba(nome) {
  for (const [n, v] of Object.entries(ABAS)) { $('aba' + n).classList.toggle('ativo', n === nome); $(v).hidden = n !== nome; }
  if (nome === 'Interface') requestAnimationFrame(mostrarInterface);
  if (nome === 'Mapas') requestAnimationFrame(mostrarMapas);
  guardar.pôr('aba', nome);
}
for (const n of Object.keys(ABAS)) $('aba' + n).onclick = () => abrirAba(n);
$('abrirPaleta').onclick = () => abrirPaleta();
$('abrirAtalhos').onclick = () => abrirAtalhos();
const NOMES_ABAS = { Projeto: 'Projeto', Pixel: 'Pixel art', Interface: 'Interface', Mapas: 'Mapas', Dados: 'Dados' };
registrar(Object.entries(NOMES_ABAS).map(([n, nome], i) => ({ id: 'aba.' + n, grupo: 'Abas', nome: `Ir para ${nome}`, tecla: `Alt+${i + 1}`, fazer: () => abrirAba(n) })));
window.addEventListener('keydown', (e) => { if (e.altKey && !e.ctrlKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); abrirAba(Object.keys(NOMES_ABAS)[+e.key - 1]); } });

// --- projeto
let projeto = null;
// Cada gravação: o editor acompanha até a mudança estar no jogo (quando o projeto diz qual arquivo é gerado).
const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
let pub = null; // { base: sha antes, t: timeout, tent }
function marcarPub(txt, cls) { const b = $('pubEstado'); b.textContent = txt; b.className = 'pub ' + (cls || ''); b.hidden = false; }
async function aoGravar(caminho) {
  const cfg = projeto?.cfg.publicacao, f = projeto?.fonte;
  if (!cfg?.arquivo || f?.tipo !== 'github' || !f.ultimoCommit || caminho === cfg.arquivo || (cfg.ignorar || []).includes(caminho)) { marcarPub(`Salvo ✓ ${hora()}`, 'ok'); return; }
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
  definirProjetoPixel(projeto); definirProjetoDados(projeto); definirProjetoMapas(projeto);
  await definirProjetoInterface(projeto);
  toast(`Projeto aberto: ${projeto.arquivos.length} arquivos, ${projeto.imagens().length} artes.`);
  return true;
}

async function abrirGitHub(dono, repo, ramo, token) {
  if (!dono || !repo) { toast('Preencha o dono e o repositório.'); return; }
  const ok = await usarFonte(fonteGitHub({ dono, repo, ramo, token }), { tipo: 'github', dono, repo, ramo: ramo || '' });
  if (ok && token && $('ghLembrar').checked) guardar.pôr(`token:${dono}/${repo}`, token);
}
$('ghAbrir').onclick = () => {
  let dono = $('ghDono').value.trim(), repo = $('ghRepo').value.trim();
  // Aceita colar o endereço inteiro: https://github.com/dono/repo
  const m = (dono + '/' + repo).match(/github\.com\/([\w.-]+)\/([\w.-]+)/) || dono.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (m) { dono = m[1]; repo = m[2].replace(/\.git$/, ''); $('ghDono').value = dono; $('ghRepo').value = repo; }
  abrirGitHub(dono, repo, $('ghRamo').value.trim(), $('ghToken').value.trim());
};
$('ghLembrar').onchange = (e) => {
  const dono = $('ghDono').value.trim(), repo = $('ghRepo').value.trim();
  if (!e.target.checked && dono && repo) { guardar.pôr(`token:${dono}/${repo}`, null); toast('Token esquecido neste navegador.'); }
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
  $('cfgInterface').value = c.interface || ''; $('cfgDados').value = juntar([].concat(c.dados || []));
  const linhas = [
    ['Origem', projeto.fonte.nome], ['Gravar', projeto.fonte.podeGravar ? 'sim' : 'não (sem token)'],
    ['Arquivos', projeto.arquivos.length], ['Artes PNG', projeto.imagens().length],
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
  pôr('interface', $('cfgInterface').value.trim()); pôr('dados', separar($('cfgDados').value));
  try {
    await projeto.fonte.gravar('editor.json', JSON.stringify(c, null, 2) + '\n', 'Editor: configuração do projeto');
    toast('editor.json salvo.');
    await usarFonte(projeto.fonte, null);
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
};
$('cfgRecarregar').onclick = async () => { if (projeto) await usarFonte(projeto.fonte, null); };

window.addEventListener('beforeunload', (e) => { if (artesNaoSalvas() || interfaceNaoSalva() || dadosNaoSalvos() || mapaNaoSalvo()) { e.preventDefault(); e.returnValue = ''; } });

// --- início: ?repo=dono/nome&ramo=… abre direto (só leitura se não houver token lembrado)
iniciarPixel();
montarRecentes();
const q = new URLSearchParams(location.search);
const pedido = q.get('repo');
if (pedido && /^[\w.-]+\/[\w.-]+$/.test(pedido)) {
  const [dono, repo] = pedido.split('/');
  $('ghDono').value = dono; $('ghRepo').value = repo; $('ghRamo').value = q.get('ramo') || '';
  const t = guardar.ler(`token:${dono}/${repo}`); if (t) { $('ghToken').value = t; $('ghLembrar').checked = true; }
  abrirGitHub(dono, repo, q.get('ramo') || '', t || '').then(() => abrirAba(q.get('aba') || 'Pixel'));
} else abrirAba('Projeto');
