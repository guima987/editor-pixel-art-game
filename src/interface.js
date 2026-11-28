// Aba Interface: o jogo roda em duas telas de celular (em pé e deitado). No modo editar, a ponte.js dentro do
// jogo congela tudo; à esquerda aparece a árvore de nós da tela (mãe e filhos), à direita as propriedades do
// escolhido (posição, tamanho, escrita, cores e painel de cada estado do botão). Ctrl+Z desfaz, zoom aproxima.
import { NOVOS } from './usarNoJogo.js';
import { $, toast, escHtml, imagemDeBytes, dataUrlDeBytes, temCtrl, alterados, perguntar, confirmar } from './util.js';
import { registrar as registrarComandos, registrarDinamicos } from './comandos.js';
import { abrirVersoes } from './versoes.js';
import { escolherArquivo } from './escolherImagem.js';

const TELAS = [
  { id: 'retrato', nome: 'Em pé', w: 390, h: 844 },
  { id: 'paisagem', nome: 'Deitado', w: 844, h: 390 },
];
const ESTADOS = { '': 'Como fica normalmente.', hover: 'Com o mouse em cima (no celular, quase não aparece).', ativo: 'Enquanto está sendo apertado.', desativado: 'Quando o jogo desliga o botão.', foco: 'Quando está selecionado pelo teclado ou controle.' };
const vazio = () => ({ versao: 1, retrato: {}, paisagem: {}, paineis: {} });
const copia = (o) => JSON.parse(JSON.stringify(o));
let projeto = null, salvos = vazio(), dados = vazio(), editando = false, atual = null, ponteTexto = null;
let zoom = null, mostrar = 'ambas', estado = '';
const arvores = { retrato: [], paisagem: [] };
let arvTela = 'retrato';
const fechados = new Set();

const sujo = () => JSON.stringify(dados) !== JSON.stringify(salvos);
export const interfaceNaoSalva = () => !!projeto && sujo();

// --- desfazer / refazer: fotos dos ajustes antes de cada mudança (um arrasto inteiro vira um passo)
const pilha = [], refazer = [];
// Mudanças seguidas no mesmo campo (digitar, arrastar, segurar a seta) viram um passo só.
let ultimo = { t: 0, chave: '', forcar: true }, chaveMexer = '';
function registrar(chave) {
  const agora = Date.now();
  if (ultimo.forcar || chave !== ultimo.chave || agora - ultimo.t > 1200) { pilha.push(JSON.stringify(dados)); if (pilha.length > 300) pilha.shift(); refazer.length = 0; }
  ultimo = { t: agora, chave, forcar: false };
}
function passo(de, para) {
  if (!de.length) return;
  para.push(JSON.stringify(dados));
  dados = JSON.parse(de.pop());
  ultimo.forcar = true;
  enviarTodas({ tipo: 'dados', dados });
  if (atual) { atual.valores = Object.assign({ dx: 0, dy: 0, esc: 1 }, copia((dados[atual.tela] || {})[atual.seletor] || {})); mostrarValores(); }
  atualizarConta(); montarArvore();
}
const desfazer = () => passo(pilha, refazer);
const refazerPasso = () => passo(refazer, pilha);
$('ifDesfazer').onclick = desfazer;
$('ifRefazer').onclick = refazerPasso;

// --- telas e zoom
function montarTelas() {
  const area = $('ifTelas');
  area.innerHTML = '';
  for (const t of TELAS) {
    const box = document.createElement('div'); box.className = 'if-tela';
    box.innerHTML = `<b>${t.nome} <small class="tam">${t.w}×${t.h}</small></b>`;
    const cel = document.createElement('div'); cel.className = 'if-celular';
    const fr = document.createElement('iframe');
    fr.title = `Jogo (${t.nome})`; fr.width = t.w; fr.height = t.h;
    // Sem allow-same-origin: o jogo não enxerga o token guardado pelo editor.
    fr.setAttribute('sandbox', SANDBOX_JOGO);
    fr.setAttribute('allow', 'autoplay; fullscreen');
    cel.append(fr); box.append(cel); area.append(box);
    t.fr = fr; t.cel = cel; t.box = box; t.pronta = false;
  }
  escalar();
}
const visiveis = () => TELAS.filter((t) => mostrar === 'ambas' || mostrar === t.id);
function caber() {
  const area = $('ifTelas'), v = visiveis();
  const larg = area.clientWidth - 32 - 16 * v.length, alt = area.clientHeight - 70;
  if (v.length === 1) return Math.min(larg / v[0].w, alt / v[0].h);
  const lado = Math.min((larg - 24) / (TELAS[0].w + TELAS[1].w), alt / TELAS[0].h);
  return lado;
}
function escalar() {
  const area = $('ifTelas'); if (!TELAS[0].fr || area.offsetParent === null) return;
  for (const t of TELAS) t.box.hidden = !visiveis().includes(t);
  const s = Math.max(0.2, Math.min(4, zoom ?? Math.min(1, caber())));
  for (const t of TELAS) {
    t.cel.style.width = `${Math.round(t.w * s)}px`; t.cel.style.height = `${Math.round(t.h * s)}px`;
    t.fr.style.transform = `scale(${s})`;
  }
  $('ifZoomTxt').textContent = `${Math.round(s * 100)}%`;
}
function mudarZoom(fator) {
  const atualZ = zoom ?? Math.min(1, caber());
  zoom = Math.max(0.2, Math.min(4, Math.round(atualZ * fator * 100) / 100));
  escalar();
}
$('ifZoomMais').onclick = () => mudarZoom(1.2);
$('ifZoomMenos').onclick = () => mudarZoom(1 / 1.2);
$('ifZoomAjustar').onclick = () => { zoom = null; escalar(); };
// Aparelhos: o tamanho das duas telas (em pé e deitado usam os ajustes de cada orientação).
const APARELHOS = { padrao: [390, 844], pequeno: [360, 640], grande: [430, 932], tablet: [820, 1180], computador: [768, 1366] };
function trocarAparelho(k) {
  const [w, h] = APARELHOS[k] || APARELHOS.padrao;
  TELAS[0].w = w; TELAS[0].h = h; TELAS[1].w = h; TELAS[1].h = w;
  for (const t of TELAS) if (t.fr) { t.fr.width = t.w; t.fr.height = t.h; const s = t.box.querySelector('.tam'); if (s) s.textContent = `${t.w}×${t.h}`; }
  $('ifAparelho').value = k; zoom = null; escalar();
}
$('ifAparelho').onchange = (e) => trocarAparelho(e.target.value);
$('ifTelas').addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); mudarZoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });
for (const [id, v] of [['ifVerAmbas', 'ambas'], ['ifVerRetrato', 'retrato'], ['ifVerPaisagem', 'paisagem']]) {
  $(id).onclick = () => { mostrar = v; for (const b of ['ifVerAmbas', 'ifVerRetrato', 'ifVerPaisagem']) $(b).classList.toggle('ativo', b === id); if (v !== 'ambas') trocarArvore(v); escalar(); };
}
window.addEventListener('resize', escalar);
// Voltando à aba depois de salvar artes: recarrega o jogo para ele mostrar as novas.
export const mostrarInterface = () => escalar();
// Arte salva no pixel art: o jogo das duas telas troca na hora, sem recarregar (a ponte troca as imagens).
window.addEventListener('arte-salva', (e) => enviarTodas({ tipo: 'arquivo', caminho: e.detail.caminho, url: e.detail.url }));

// --- telas do jogo (o jogo registra window.EDITOR_TELAS; a ponte manda a lista)
let telasDoJogo = [], telaAtual = '';
function montarListaTelas() {
  const box = $('ifListaTelas');
  if (!telasDoJogo.length) { box.innerHTML = '<p class="dica">Este jogo não registrou telas. Dá para mostrar qualquer elemento escondido pela árvore de nós (botão ◌). Um jogo registra as telas com <code>window.EDITOR_TELAS</code> (veja o README).</p>'; return; }
  box.innerHTML = '';
  for (const n of telasDoJogo) {
    const b = document.createElement('button'); b.textContent = n; b.className = n === telaAtual ? 'ativo' : '';
    b.onclick = () => abrirTelaJogo(n);
    box.append(b);
  }
}
function abrirTelaJogo(nome) {
  telaAtual = nome; montarListaTelas();
  if (!editando) editar(true);
  atual = null; mostrarSel();
  enviarTodas({ tipo: 'abrirTela', nome });
  $('ifModo').textContent = `Abrindo “${nome}”…`;
}

async function textoDaPonte() {
  if (!ponteTexto) { const r = await fetch(new URL('../ponte/ponte.js', import.meta.url)); ponteTexto = (await r.text()).replace(/<\/script/gi, '<\\/script'); }
  return ponteTexto;
}
// Num iframe sem origem própria, localStorage dá erro: troca por um que guarda na memória.
const SUBSTITUTO_STORAGE = `(function(){try{localStorage.length}catch(e){function M(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}try{Object.defineProperty(window,'localStorage',{value:M(),configurable:true});Object.defineProperty(window,'sessionStorage',{value:M(),configurable:true})}catch(_){}}})();`;

// O jogo para uma moldura: { src } (publicado) ou { srcdoc } (HTML do projeto com a ponte), ou { erro }.
// Também usado pela prévia do pixel art.
export const SANDBOX_JOGO = 'allow-scripts allow-pointer-lock allow-modals allow-popups allow-forms';
export const dadosInterface = () => dados;
let htmlCache = null; // { end, html } do último jogo lido (o arquivo do jogo é grande)
export async function jogoParaMoldura(end = projeto && (projeto.jogo || ''), extraCabeca = '') {
  if (!projeto) return { erro: 'Abra um projeto.' };
  end = (end || '').trim();
  if (!end) return { erro: 'Diga qual é o jogo (campo “Jogo” na aba Projeto).' };
  if (/^https?:\/\//i.test(end)) return { src: end, aviso: 'Jogo publicado: ele precisa ter a ponte.js (veja o README).' };
  let html;
  if (htmlCache && htmlCache.end === end) html = htmlCache.html;
  else {
    try { html = new TextDecoder().decode(await projeto.fonte.ler(end.replace(/^\/+/, ''))); } catch (e) { return { erro: 'Não deu para ler o jogo: ' + e.message }; }
    htmlCache = { end, html };
  }
  const pasta = end.includes('/') ? end.slice(0, end.lastIndexOf('/') + 1) : '';
  const f = projeto.fonte;
  const base = f.tipo === 'github' ? `https://raw.githubusercontent.com/${f.dono}/${f.repo}/${encodeURIComponent(f.ramo)}/${pasta}` : '';
  const aviso = f.tipo === 'github'
    ? 'Rodando o HTML do repositório. Imagens e arquivos ao lado dele carregam; jogos com vários scripts em módulos rodam melhor pelo endereço publicado (GitHub Pages).'
    : 'Rodando o HTML da pasta. Jogos de um arquivo só funcionam direto; para jogos com vários arquivos, use o endereço de um servidor.';
  // Artes salvas nesta sessão vão junto (a ponte troca pela versão nova).
  const novas = JSON.stringify(Object.fromEntries(alterados)).replace(/</g, '\\u003c');
  const raiz = f.tipo === 'github' ? `https://raw.githubusercontent.com/${f.dono}/${f.repo}/${encodeURIComponent(f.ramo)}/` : '';
  if (NOVOS.dados) extraCabeca += `<script>window.NOVOS_EDITOR=${JSON.stringify(NOVOS.dados).replace(/</g, '\\u003c')};<\/script>`;
  const cabeca = `${extraCabeca}${base ? `<base href="${escHtml(base)}">` : ''}<script>window.ARQUIVOS_EDITOR=${novas};window.RAIZ_EDITOR=${JSON.stringify(raiz)};${SUBSTITUTO_STORAGE}<\/script><script>${await textoDaPonte()}<\/script>`;
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + cabeca) : cabeca + html;
  return { srcdoc: html, aviso };
}

async function carregarJogo() {
  const end = $('ifEndereco').value.trim();
  const aviso = $('ifAvisoJogo');
  if (!projeto) return;
  arvores.retrato = []; arvores.paisagem = []; montarArvore();
  telasDoJogo = []; montarListaTelas();
  if (!end) { $('ifTelas').innerHTML = '<p class="vazio">Diga qual é o jogo: um arquivo HTML do projeto ou o endereço do jogo publicado (campo “Jogo” à esquerda, ou na aba Projeto).</p>'; TELAS.forEach((t) => { t.fr = null; }); return; }
  const j = await jogoParaMoldura(end);
  if (j.erro) { aviso.textContent = j.erro; return; }
  montarTelas();
  aviso.textContent = j.aviso;
  if (j.src) for (const t of TELAS) t.fr.src = j.src;
  else for (const t of TELAS) t.fr.srcdoc = j.srcdoc;
  atual = null; mostrarSel();
}

// --- conversa com a ponte
const enviar = (t, m) => { if (t && t.fr && t.fr.contentWindow) t.fr.contentWindow.postMessage(Object.assign({ ponte: 'editor' }, m), '*'); };
const enviarTodas = (m) => TELAS.forEach((t) => enviar(t, m));
const telaDe = (id) => TELAS.find((t) => t.id === id);
window.addEventListener('message', (e) => {
  const m = e.data;
  if (!m || m.ponte !== 'jogo') return;
  const t = TELAS.find((x) => x.fr && x.fr.contentWindow === e.source);
  if (!t) return;
  if (m.tipo === 'ola') { enviar(t, { tipo: 'config', tela: t.id, dados }); if (editando) enviar(t, { tipo: 'editar', ligado: true }); }
  else if (m.tipo === 'pronto') { t.pronta = true; atualizarModo(); if (m.fontes) { fontesJogo = m.fontes; montarFontes(); } }
  else if (m.tipo === 'telas') { telasDoJogo = m.nomes || []; montarListaTelas(); }
  else if (m.tipo === 'telaAberta') { atualizarModo(); if (t.id === arvTela) enviar(t, { tipo: 'arvore' }); }
  else if (m.tipo === 'erroTela') toast(`A tela “${m.nome}” deu erro: ${m.msg}`);
  else if (m.tipo === 'arvore') { arvores[t.id] = m.nos || []; if (t.id === arvTela) montarArvore(); }
  else if (m.tipo === 'sel') {
    if (m.seletor) {
      for (const o of TELAS) if (o !== t) enviar(o, { tipo: 'soltar' });
      atual = { tela: t.id, seletor: m.seletor, nome: m.nome, valores: m.valores || {}, cor: m.cor, fundo: m.fundo, fonte: m.fonte, texto: m.texto, folha: m.folha, botao: m.botao, n: m.n || 1, larg: m.larg, alt: m.alt };
      if (arvTela !== t.id) trocarArvore(t.id); else montarArvore();
    } else if (atual && atual.tela === t.id) { atual = null; montarArvore(); }
    mostrarSel();
  } else if (m.tipo === 'inicioArrasto') ultimo.forcar = true;
  else if (m.tipo === 'ajuste') {
    registrar(m.arrasto ? 'arrasto' : m.lote ? 'lote|' + m.lote : chaveMexer || m.seletor + '|' + Math.random());
    chaveMexer = '';
    dados[t.id] = dados[t.id] || {};
    if (m.valores) dados[t.id][m.seletor] = m.valores; else delete dados[t.id][m.seletor];
    if (atual && atual.tela === t.id && atual.seletor === m.seletor) { atual.valores = m.valores || { dx: 0, dy: 0, esc: 1 }; mostrarValores(); }
    atualizarConta(); marcarMudados();
  } else if (m.tipo === 'tecla') tecla(m.key, m.shift, m.ctrl);
  else if (m.tipo === 'zoom') mudarZoom(m.delta < 0 ? 1.1 : 1 / 1.1);
});

function mexer(props) {
  if (!atual) return;
  chaveMexer = `${atual.tela}|${atual.seletor}|${props.estado || ''}|${Object.keys(props).join()}`;
  enviar(telaDe(atual.tela), { tipo: 'mexer', props });
}
const ORIGINAL = { dx: 0, dy: 0, esc: 1, cor: null, fundo: null, painel: null, texto: null, fonte: null, oculto: null, estados: null, larg: null, alt: null, anc: null, familia: null, peso: null, espaco: null, contorno: null, sombraTxt: null, estilo: null, anim: null, som: null, icone: null };
function tecla(key, shift, ctrl) {
  const k = key.toLowerCase();
  if (ctrl && k === 'z' && !shift) { desfazer(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && shift))) { refazerPasso(); return; }
  if (!atual || ctrl) return;
  const v = atual.valores || {}, p = shift ? 10 : 1;
  const mov = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[key];
  if (mov) enviar(telaDe(atual.tela), { tipo: 'moverGrupo', dx: mov[0], dy: mov[1] });
  else if (key === '+' || key === '=') mexer({ esc: (v.esc || 1) + 0.05 });
  else if (key === '-' || key === '_') mexer({ esc: (v.esc || 1) - 0.05 });
  else if (key === 'Delete' || key === 'Backspace') mexer(ORIGINAL);
  else if (key === 'Escape') enviarTodas({ tipo: 'soltar' });
}
window.addEventListener('keydown', (e) => {
  if ($('vistaInterface').hidden) return;
  const k = e.key.toLowerCase();
  // Ctrl+Z / Ctrl+Y desfazem a interface inteira, mesmo com o cursor num campo.
  if (temCtrl(e) && (k === 'z' || k === 'y')) { e.preventDefault(); if (e.target.blur) e.target.blur(); tecla(e.key, e.shiftKey, true); return; }
  if (!editando || e.target.matches('input, select, textarea')) return;
  if (/^(Arrow|Delete|Backspace|Escape)/.test(e.key) || '+=-_'.includes(e.key)) { e.preventDefault(); tecla(e.key, e.shiftKey, false); }
});

// --- árvore de nós (mãe e filhos)
function trocarArvore(id) {
  arvTela = id;
  $('ifArvRetrato').classList.toggle('ativo', id === 'retrato'); $('ifArvPaisagem').classList.toggle('ativo', id === 'paisagem');
  if (editando) enviar(telaDe(id), { tipo: 'arvore' });
  montarArvore();
}
$('ifArvRetrato').onclick = () => trocarArvore('retrato');
$('ifArvPaisagem').onclick = () => trocarArvore('paisagem');
$('ifBuscaNo').oninput = () => montarArvore();
function montarArvore() {
  const box = $('ifArvore');
  const nos = arvores[arvTela];
  if (!editando || !nos.length) { box.innerHTML = `<p class="dica">${editando ? 'Esperando o jogo…' : 'Aperte “Editar interface” para ver os elementos da tela, quem é mãe e quem é filho.'}</p>`; return; }
  const busca = $('ifBuscaNo').value.trim().toLowerCase();
  const selS = atual && atual.tela === arvTela ? atual.seletor : '';
  const ajustes = dados[arvTela] || {};
  const casa = (n) => !busca || n.n.toLowerCase().includes(busca) || n.f.some(casa);
  const scroll = box.scrollTop;
  const ul = (lista) => {
    const u = document.createElement('ul');
    for (const n of lista) {
      if (!casa(n)) continue;
      const li = document.createElement('li');
      const abertoPorSel = selS && selS !== n.s && selS.startsWith(n.s + ' >');
      if (fechados.has(n.s) && !abertoPorSel && !busca) li.className = 'fechado';
      const linha = document.createElement('div');
      const a = ajustes[n.s];
      linha.className = 'no' + (n.s === selS ? ' sel' : '') + (a ? ' mudado' : '') + (n.some ? ' some' : '');
      linha.dataset.s = n.s;
      const seta = document.createElement('button');
      seta.textContent = n.f.length ? (li.className === 'fechado' ? '▸' : '▾') : ' ';
      seta.disabled = !n.f.length; seta.setAttribute('aria-label', 'Abrir ou fechar');
      seta.onclick = () => { if (fechados.has(n.s)) fechados.delete(n.s); else fechados.add(n.s); montarArvore(); };
      const rot = document.createElement('span'); rot.className = 'rot'; rot.textContent = n.n; rot.title = n.s;
      rot.onclick = (ev) => enviar(telaDe(arvTela), { tipo: 'escolher', seletor: n.s, somar: ev.shiftKey });
      if (n.some) {
        const rev = document.createElement('button'); rev.textContent = '◌'; rev.title = 'Está escondido no jogo agora: mostrar aqui para editar';
        rev.onclick = () => enviar(telaDe(arvTela), { tipo: 'revelar', seletor: n.s });
        linha.append(rev);
      }
      const olho = document.createElement('button'); olho.className = 'olho' + (a && a.oculto ? ' fechado' : ''); olho.textContent = '👁'; olho.title = a && a.oculto ? 'Mostrar' : 'Esconder';
      olho.onclick = () => { const t = telaDe(arvTela); enviar(t, { tipo: 'escolher', seletor: n.s }); enviar(t, { tipo: 'mexer', props: { oculto: !(a && a.oculto) } }); };
      linha.append(seta, rot, olho); li.append(linha);
      if (n.f.length) li.append(ul(n.f));
      u.append(li);
    }
    return u;
  };
  box.innerHTML = ''; box.append(ul(nos)); box.scrollTop = scroll;
  const s = box.querySelector('.no.sel');
  if (s) { const r = s.getBoundingClientRect(), rb = box.getBoundingClientRect(); if (r.top < rb.top || r.bottom > rb.bottom) s.scrollIntoView({ block: 'nearest' }); }
}
function marcarMudados() {
  const ajustes = dados[arvTela] || {};
  $('ifArvore').querySelectorAll('.no').forEach((l) => { const a = ajustes[l.dataset.s]; l.classList.toggle('mudado', !!a); const o = l.querySelector('.olho'); if (o) o.classList.toggle('fechado', !!(a && a.oculto)); });
}

// --- painel de propriedades
function mostrarSel() {
  const box = $('ifSel');
  $('ifProps').hidden = !atual;
  if (!atual) { box.innerHTML = `<span class="dica">${editando ? 'Clique num elemento do jogo ou num nó da árvore.' : 'Nada. No modo editar, clique num elemento do jogo ou num nó da árvore.'}</span>`; $('ifGaleria').hidden = true; return; }
  const nome = telaDe(atual.tela).nome;
  box.innerHTML = `<b>${escHtml(atual.nome || '')}</b><code>${escHtml(atual.seletor)}</code><span class="dica">${escHtml(nome)}${atual.botao ? ' · botão' : ''}</span>`;
  mostrarValores();
}
function visualDoEstado() { const v = atual.valores || {}; return estado ? ((v.estados || {})[estado] || {}) : v; }
function mostrarValores() {
  if (!atual) return;
  const v = atual.valores || {}, e = visualDoEstado();
  const pôr = (id, val) => { const el = $(id); if (document.activeElement !== el) el.value = val; };
  pôr('ifDx', Math.round(v.dx || 0)); pôr('ifDy', Math.round(v.dy || 0)); pôr('ifEsc', (v.esc || 1).toFixed(2));
  pôr('ifLarg', v.larg || ''); pôr('ifAlt', v.alt || '');
  $('ifAncora').querySelectorAll('button').forEach((b) => b.classList.toggle('ativo', (v.anc?.p || '') === b.dataset.p));
  $('ifFamilia').value = v.familia || ''; $('ifNegrito').classList.toggle('ativo', +v.peso === 700); pôr('ifEspaco', v.espaco || '');
  $('ifContornoCor').value = v.contorno?.cor || '#000000'; pôr('ifContornoPx', v.contorno?.px || '');
  $('ifSombraCor').value = v.sombraTxt?.cor || '#000000'; pôr('ifSombraX', v.sombraTxt?.x ?? ''); pôr('ifSombraY', v.sombraTxt?.y ?? '');
  $('ifApagarNovo').hidden = !/^#ed-[\w-]+$/.test(atual.seletor);
  montarEstilos(); $('ifEstilo').value = v.estilo || '';
  $('ifAnimAbrir').value = v.anim?.abrir || ''; $('ifAnimToque').value = v.anim?.toque || '';
  $('ifSomClique').textContent = v.som?.clique ? v.som.clique.split('/').pop() : 'nenhum'; $('ifSomPassar').textContent = v.som?.passar ? v.som.passar.split('/').pop() : 'nenhum';
  $('ifIconeAtual').textContent = v.icone?.src ? v.icone.src.split('/').pop() : 'nenhum';
  $('ifIconeLado').value = v.icone?.lado || 'antes'; if (document.activeElement !== $('ifIconeTam')) $('ifIconeTam').value = v.icone?.tam || 16;
  $('ifEditarBordas').hidden = !(visualDoEstado().painel && dados.paineis[visualDoEstado().painel]); $('ifLarg').placeholder = atual.larg || ''; $('ifAlt').placeholder = atual.alt || '';
  $('ifGrupoInfo').textContent = atual.n > 1 ? `${atual.n} escolhidos (Shift+clique põe ou tira): alinhar e mover valem para todos.` : 'Um escolhido: alinha em relação ao bloco de fora. Shift+clique escolhe vários.';
  $('ifDistH').disabled = $('ifDistV').disabled = atual.n < 3;
  $('ifOculto').checked = !!v.oculto;
  pôr('ifTexto', typeof v.texto === 'string' ? v.texto : '');
  $('ifTexto').disabled = !atual.folha;
  $('ifTexto').placeholder = atual.folha ? (atual.texto || '(o do jogo)') : '(tem filhos: escolha o texto na árvore)';
  pôr('ifFonte', v.fonte || ''); $('ifFonte').placeholder = atual.fonte || '';
  $('ifCor').value = e.cor || v.cor || atual.cor || '#000000';
  $('ifFundo').value = e.fundo || v.fundo || atual.fundo || '#000000';
  $('ifPainelAtual').textContent = e.painel === 'nenhum' ? 'nenhum' : e.painel ? e.painel.split('/').pop().replace(/\.png$/i, '') : (estado ? 'igual ao normal' : 'padrão');
  const p = e.painel && dados.paineis[e.painel];
  $('ifCorteLinha').hidden = !p;
  if (p && document.activeElement !== $('ifCorte')) $('ifCorte').value = p.corte[0];
  $('ifEstadoDica').textContent = ESTADOS[estado] + (estado && !atual.botao ? ' Este elemento não parece um botão.' : '');
  marcarGaleria();
}
const comEstado = (o) => (estado ? { ...o, estado } : o);
$('ifDx').oninput = (e) => mexer({ dx: +e.target.value || 0 });
$('ifLarg').oninput = (e) => mexer({ larg: +e.target.value > 0 ? +e.target.value : null });
$('ifAlt').oninput = (e) => mexer({ alt: +e.target.value > 0 ? +e.target.value : null });
$('ifTamAuto').onclick = () => mexer({ larg: null, alt: null });
// Âncora: preso a um canto ou ao meio da tela (fica no lugar em qualquer celular)
$('ifSemAncora').onclick = () => { if (atual) { ultimo.forcar = true; enviar(telaDe(atual.tela), { tipo: 'ancorar', p: '' }); } };
$('ifAncora').onclick = (e) => { const b = e.target.closest('button[data-p]'); if (b && atual) { ultimo.forcar = true; enviar(telaDe(atual.tela), { tipo: 'ancorar', p: b.dataset.p }); } };
// Fonte, negrito, espaço entre letras, contorno e sombra do texto
let fontesJogo = [];
const FONTES = ['', 'system-ui, sans-serif', 'monospace', 'serif', "'Courier New', monospace", "'Trebuchet MS', sans-serif", "Georgia, serif", "Impact, sans-serif"];
function montarFontes() {
  const sel = $('ifFamilia'), v = sel.value;
  sel.innerHTML = [...fontesJogo.map((f) => `'${f}'`), ...FONTES].map((f) => `<option value="${escHtml(f)}">${f ? escHtml(f.replace(/'/g, '')) + (fontesJogo.some((j) => `'${j}'` === f) ? ' (do jogo)' : '') : 'padrão do jogo'}</option>`).join('');
  sel.value = v;
}
montarFontes();
$('ifFamilia').onchange = (e) => mexer({ familia: e.target.value || null });
$('ifNegrito').onclick = () => { const v = atual?.valores || {}; mexer({ peso: +v.peso === 700 ? null : 700 }); };
$('ifEspaco').oninput = (e) => mexer({ espaco: +e.target.value || null });
const contornoAtual = () => ({ cor: $('ifContornoCor').value, px: +$('ifContornoPx').value || 0 });
$('ifContornoCor').oninput = () => mexer({ contorno: contornoAtual().px ? contornoAtual() : { ...contornoAtual(), px: 1 } });
$('ifContornoPx').oninput = () => mexer({ contorno: contornoAtual().px ? contornoAtual() : null });
const sombraAtual = () => ({ cor: $('ifSombraCor').value, x: +$('ifSombraX').value || 0, y: +$('ifSombraY').value || 0 });
$('ifSombraCor').oninput = () => { const s = sombraAtual(); if (!s.x && !s.y) { s.x = 1; s.y = 1; } mexer({ sombraTxt: s }); };
$('ifSombraX').oninput = $('ifSombraY').oninput = () => { const s = sombraAtual(); mexer({ sombraTxt: s.x || s.y ? s : null }); };
$('ifTextoPadrao').onclick = () => mexer({ familia: null, peso: null, espaco: null, contorno: null, sombraTxt: null });

// Criar elementos novos (texto, imagem, painel, botão) dentro do escolhido ou da tela
function criarElemento(tipo, extra = {}) {
  if (!editando) editar(true);
  const t = atual ? telaDe(atual.tela) : TELAS[0];
  const id = Math.random().toString(36).slice(2, 8);
  const pai = atual ? atual.seletor : 'body';
  registrar('novo|' + id); ultimo.forcar = true;
  dados.novos = Array.isArray(dados.novos) ? dados.novos : [];
  const base = { texto: { w: 0, h: 0, texto: 'Texto novo' }, botao: { w: 0, h: 0, texto: 'Botão' }, painel: { w: 120, h: 60 }, imagem: {} }[tipo];
  dados.novos.push(Object.assign({ id, tipo, pai }, base, extra));
  for (const k of Object.keys(dados.novos.at(-1))) if (dados.novos.at(-1)[k] === 0) delete dados.novos.at(-1)[k];
  enviarTodas({ tipo: 'dados', dados });
  setTimeout(() => { enviar(t, { tipo: 'escolher', seletor: '#ed-' + id }); enviarTodas({ tipo: 'arvore' }); }, 120);
  atualizarConta();
}
$('ifNovoTexto').onclick = () => criarElemento('texto');
$('ifNovoBotao').onclick = () => criarElemento('botao');
$('ifNovoPainel').onclick = () => criarElemento('painel');
$('ifNovaImagem').onclick = async () => {
  const imgs = projeto.arquivos.filter((a) => /\.png$/i.test(a.caminho)).map((a) => a.caminho);
  const c = await perguntar(`Caminho da imagem no projeto (ex.: ${imgs[0] || 'assets/ui/icone.png'}):`, imgs.find((x) => /ui\//.test(x)) || imgs[0] || '');
  if (!c) return;
  if (!projeto.arquivos.some((a) => a.caminho === c)) { toast('Não achei essa imagem no projeto.'); return; }
  try { const bytes = await projeto.fonte.ler(c), im = await imagemDeBytes(bytes); criarElemento('imagem', { src: await dataUrlDeBytes(bytes), w: im.width * 2, h: im.height * 2, origem: c }); } catch (e) { toast('Não deu para usar essa imagem: ' + e.message); }
};
$('ifApagarNovo').onclick = () => {
  if (!atual || !/^#ed-/.test(atual.seletor)) return;
  const id = atual.seletor.slice(4);
  registrar('apaga|' + id); ultimo.forcar = true;
  dados.novos = (dados.novos || []).filter((n) => n.id !== id);
  for (const t of ['retrato', 'paisagem']) if (dados[t]) delete dados[t][atual.seletor];
  atual = null; mostrarSel(); enviarTodas({ tipo: 'dados', dados }); enviarTodas({ tipo: 'arvore' }); atualizarConta();
};
$('ifAlinhar').onclick = (e) => { const b = e.target.closest('button[data-al]'); if (b && atual) enviar(telaDe(atual.tela), { tipo: 'alinhar', modo: b.dataset.al }); };
$('ifDy').oninput = (e) => mexer({ dy: +e.target.value || 0 });
$('ifEsc').oninput = (e) => mexer({ esc: +e.target.value || 1 });
$('ifOculto').onchange = (e) => mexer({ oculto: e.target.checked });
$('ifTexto').oninput = (e) => {
  // Elemento criado no editor: o texto é dele (vale em pé e deitado); nos do jogo, é um ajuste por orientação.
  const novo = atual && /^#ed-/.test(atual.seletor) && (dados.novos || []).find((n) => '#ed-' + n.id === atual.seletor);
  if (novo) { registrar('textoNovo|' + novo.id); novo.texto = e.target.value; enviarTodas({ tipo: 'dados', dados }); atualizarConta(); return; }
  mexer({ texto: e.target.value === '' ? null : e.target.value });
};
$('ifFonte').oninput = (e) => mexer({ fonte: +e.target.value > 0 ? +e.target.value : null });
$('ifFontePadrao').onclick = () => mexer({ fonte: null });
$('ifCor').oninput = (e) => mexer(comEstado({ cor: e.target.value }));
$('ifFundo').oninput = (e) => mexer(comEstado({ fundo: e.target.value }));
$('ifCorPadrao').onclick = () => mexer(comEstado({ cor: null }));
$('ifFundoPadrao').onclick = () => mexer(comEstado({ fundo: null }));
$('ifPai').onclick = () => { if (atual) enviar(telaDe(atual.tela), { tipo: 'pai' }); };
$('ifOriginal').onclick = () => { ultimo.forcar = true; mexer(ORIGINAL); };
$('ifComoSalvo').onclick = () => { if (!atual) return; ultimo.forcar = true; mexer(Object.assign({}, ORIGINAL, copia((salvos[atual.tela] || {})[atual.seletor] || {}))); };
$('ifEstados').onclick = (e) => {
  const b = e.target.closest('button[data-estado]'); if (!b) return;
  estado = b.dataset.estado;
  $('ifEstados').querySelectorAll('button').forEach((x) => x.classList.toggle('ativo', x === b));
  enviarTodas({ tipo: 'ver', estado }); // mostra o elemento escolhido nesse estado
  mostrarValores();
};
$('ifCorte').oninput = (e) => {
  const v = atual && visualDoEstado(), p = v && v.painel && dados.paineis[v.painel];
  if (!p) return;
  registrar('corte:' + v.painel);
  const c = Math.max(0, Math.min(64, Math.round(+e.target.value || 0)));
  p.corte = [c, c, c, c];
  enviarTodas({ tipo: 'dados', dados }); atualizarConta();
};

// --- galeria de painéis (imagens das pastas de painéis do projeto)
function montarGaleria() {
  const gal = $('ifGaleria');
  gal.innerHTML = '';
  const fixo = document.createElement('div'); fixo.className = 'linha';
  fixo.innerHTML = '<button data-painel="">Padrão</button><button data-painel="nenhum">Sem painel</button>';
  gal.append(fixo);
  const imgs = projeto.arquivos.filter((a) => /\.png$/i.test(a.caminho) && projeto.paineis.some((p) => a.caminho.startsWith(p)));
  if (!imgs.length) gal.insertAdjacentHTML('beforeend', '<p class="dica">Nenhuma imagem nas pastas de painéis. Diga quais são em “Painéis”, na aba Projeto.</p>');
  const grupos = new Map();
  for (const a of imgs.slice(0, 600)) { const g = a.caminho.slice(0, a.caminho.lastIndexOf('/') + 1) || '/'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(a.caminho); }
  for (const [g, lista] of grupos) {
    const h = document.createElement('h4'); h.textContent = g; gal.append(h);
    const grade = document.createElement('div'); grade.className = 'if-grade'; gal.append(grade);
    for (const c of lista) {
      const b = document.createElement('button'); b.dataset.painel = c; b.title = c;
      const im = document.createElement('img'); im.alt = c.split('/').pop(); b.append(im); grade.append(b);
      projeto.fonte.ler(c).then((bytes) => dataUrlDeBytes(bytes)).then((u) => { im.src = u; }).catch(() => { b.remove(); });
    }
  }
  marcarGaleria();
}
function marcarGaleria() {
  const atualP = (atual && visualDoEstado().painel) || '';
  $('ifGaleria').querySelectorAll('button[data-painel]').forEach((b) => b.classList.toggle('ativo', b.dataset.painel === atualP));
}
$('ifTrocarPainel').onclick = () => { const g = $('ifGaleria'); g.hidden = !g.hidden; if (!g.hidden && !g.querySelector('.if-grade, .dica')) montarGaleria(); };
$('ifGaleria').onclick = async (e) => {
  const b = e.target.closest('button[data-painel]'); if (!b || !atual) return;
  const id = b.dataset.painel;
  if (id && id !== 'nenhum' && !dados.paineis[id]) {
    try {
      const bytes = await projeto.fonte.ler(id), im = await imagemDeBytes(bytes);
      const c = Math.max(1, Math.floor(Math.min(im.width, im.height) / 3));
      dados.paineis[id] = { src: await dataUrlDeBytes(bytes), corte: [c, c, c, c] };
      enviarTodas({ tipo: 'dados', dados });
    } catch (err) { toast('Não deu para usar esse painel: ' + err.message); return; }
  }
  ultimo.forcar = true;
  mexer(comEstado({ painel: id || null }));
};

// --- modo editar, salvar, descartar
function atualizarModo() {
  const m = $('ifModo');
  m.classList.toggle('ativo', editando);
  m.textContent = editando ? 'Modo editar: o jogo está parado' : 'Jogando';
  $('ifEditar').hidden = editando; $('ifParar').hidden = !editando;
  TELAS.forEach((t) => t.cel && t.cel.classList.toggle('editando', editando));
}
function editar(sim) {
  editando = sim; enviarTodas({ tipo: 'editar', ligado: sim });
  if (!sim) { atual = null; $('ifGaleria').hidden = true; }
  else if (estado) enviarTodas({ tipo: 'ver', estado });
  atualizarModo(); mostrarSel(); montarArvore();
  if (sim && !TELAS.some((t) => t.pronta)) toast('O jogo não respondeu: ele precisa da ponte.js (o README explica).');
}
$('ifEditar').onclick = () => editar(true);
$('ifParar').onclick = () => editar(false);
function atualizarConta() {
  const n = (t) => Object.keys(dados[t] || {}).length;
  $('ifConta').textContent = `${n('retrato')} ajuste(s) em pé · ${n('paisagem')} deitado${sujo() ? ' · não salvo' : ''}`;
  $('ifSalvar').disabled = !sujo(); $('ifDescartar').disabled = !sujo();
  $('ifDesfazer').disabled = !pilha.length; $('ifRefazer').disabled = !refazer.length;
}
function limparPaineis(d) {
  const usados = new Set();
  for (const a of [...Object.values(d.retrato || {}), ...Object.values(d.paisagem || {}), ...Object.values(d.estilos || {})]) {
    if (!a) continue;
    if (a.painel) usados.add(a.painel);
    for (const e of Object.values(a.estados || {})) if (e.painel) usados.add(e.painel);
  }
  for (const k of Object.keys(d.paineis || {})) if (!usados.has(k)) delete d.paineis[k];
  const sons = new Set(), imgs = new Set();
  for (const a of [...Object.values(d.retrato || {}), ...Object.values(d.paisagem || {}), ...Object.values(d.estilos || {})]) { if (a?.som) Object.values(a.som).forEach((c) => sons.add(c)); if (a?.icone?.src) imgs.add(a.icone.src); }
  for (const k of Object.keys(d.sons || {})) if (!sons.has(k)) delete d.sons[k];
  for (const k of Object.keys(d.imagens || {})) if (!imgs.has(k)) delete d.imagens[k];
  return d;
}
$('ifSalvar').onclick = async () => {
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token do GitHub na aba Projeto para gravar.'); return; }
  const d = limparPaineis(copia(dados));
  try {
    $('ifSalvar').disabled = true;
    await projeto.fonte.gravar(projeto.interface, JSON.stringify(d, null, 1) + '\n', 'Editor: ajustes da interface');
    interfaceSalva(d);
    toast(`Interface salva em ${projeto.interface}.`);
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
  atualizarConta();
};
function trocarTudo(novo) {
  registrar('*'); ultimo.forcar = true;
  dados = novo; enviarTodas({ tipo: 'dados', dados });
  if (atual) { atual.valores = Object.assign({ dx: 0, dy: 0, esc: 1 }, copia((dados[atual.tela] || {})[atual.seletor] || {})); mostrarValores(); }
  atualizarConta(); montarArvore();
}
$('ifDescartar').onclick = () => trocarTudo(copia(salvos));
$('ifTudo').onclick = async () => { if (await confirmar('Voltar toda a interface ao original do jogo? (Dá para desfazer com Ctrl+Z.)')) trocarTudo(vazio()); };
$('ifCarregar').onclick = () => carregarJogo();
$('ifRecarregar').onclick = () => { htmlCache = null; carregarJogo(); };
$('ifEndereco').onkeydown = (e) => { if (e.key === 'Enter') carregarJogo(); };

export async function definirProjetoInterface(p) {
  projeto = p; htmlCache = null; salvos = vazio(); editando = false; atual = null; pilha.length = 0; refazer.length = 0; ultimo.forcar = true;
  if (p.arquivos.some((a) => a.caminho === p.interface)) {
    try { salvos = Object.assign(vazio(), JSON.parse(new TextDecoder().decode(await p.fonte.ler(p.interface)))); } catch (e) { toast(`${p.interface} com erro: ${e.message}`); }
  }
  dados = copia(salvos);
  $('ifEndereco').value = p.jogo || '';
  $('ifGaleria').innerHTML = ''; $('ifGaleria').hidden = true;
  atualizarModo(); atualizarConta(); mostrarSel();
  await carregarJogo();
}

// ------------------------------------------------------------ comandos (Ctrl+K)
const naAba = () => !$('vistaInterface').hidden;
const comSel = () => naAba() && !!atual;
const AL = { esq: 'Alinhar à esquerda', centroH: 'Centralizar na horizontal', dir: 'Alinhar à direita', topo: 'Alinhar em cima', centroV: 'Centralizar na vertical', base: 'Alinhar embaixo', distH: 'Distribuir na horizontal', distV: 'Distribuir na vertical' };
registrarComandos([
  { id: 'if.editar', grupo: 'Interface', nome: 'Editar interface (congelar o jogo)', quando: () => naAba() && !editando, fazer: () => editar(true) },
  { id: 'if.jogar', grupo: 'Interface', nome: 'Voltar a jogar', quando: () => naAba() && editando, fazer: () => editar(false) },
  { id: 'if.salvar', grupo: 'Interface', nome: 'Salvar interface no projeto', quando: () => naAba() && sujo(), fazer: () => $('ifSalvar').click() },
  { id: 'if.desfazer', grupo: 'Interface', nome: 'Desfazer', tecla: 'Ctrl+Z', quando: naAba, fazer: desfazer },
  { id: 'if.refazer', grupo: 'Interface', nome: 'Refazer', tecla: 'Ctrl+Y', quando: naAba, fazer: refazerPasso },
  { id: 'if.mae', grupo: 'Interface', nome: 'Escolher a mãe', quando: comSel, fazer: () => $('ifPai').click() },
  { id: 'if.original', grupo: 'Interface', nome: 'Voltar o escolhido ao original do jogo', quando: comSel, fazer: () => $('ifOriginal').click() },
  { id: 'if.tamAuto', grupo: 'Interface', nome: 'Tamanho automático (tirar largura e altura)', quando: comSel, fazer: () => $('ifTamAuto').click() },
  ...Object.entries(AL).map(([k, nome]) => ({ id: 'if.al.' + k, grupo: 'Interface', nome, quando: comSel, fazer: () => enviar(telaDe(atual.tela), { tipo: 'alinhar', modo: k }) })),
  ...Object.keys(APARELHOS).map((k) => ({ id: 'if.ap.' + k, grupo: 'Interface', nome: `Aparelho: ${$('ifAparelho').querySelector(`option[value=${k}]`)?.textContent || k}`, quando: naAba, fazer: () => trocarAparelho(k) })),
  { id: 'if.zoomCaber', grupo: 'Interface', nome: 'Zoom: caber', quando: naAba, fazer: () => $('ifZoomAjustar').click() },
]);
registrarDinamicos(() => telasDoJogo.map((n) => ({ id: 'if.tela.' + n, grupo: 'Telas', nome: `Abrir tela: ${n}`, fazer: () => { document.getElementById('abaInterface').click(); abrirTelaJogo(n); } })));

registrarComandos([
  { id: 'if.novoTexto', grupo: 'Interface', nome: 'Criar texto novo', quando: naAba, fazer: () => $('ifNovoTexto').click() },
  { id: 'if.novoBotao', grupo: 'Interface', nome: 'Criar botão novo', quando: naAba, fazer: () => $('ifNovoBotao').click() },
  { id: 'if.novoPainel', grupo: 'Interface', nome: 'Criar painel novo', quando: naAba, fazer: () => $('ifNovoPainel').click() },
  { id: 'if.novaImagem', grupo: 'Interface', nome: 'Criar imagem nova', quando: naAba, fazer: () => $('ifNovaImagem').click() },
  ...[['tl', 'canto de cima à esquerda'], ['tc', 'meio de cima'], ['tr', 'canto de cima à direita'], ['ml', 'meio da esquerda'], ['mc', 'centro da tela'], ['mr', 'meio da direita'], ['bl', 'canto de baixo à esquerda'], ['bc', 'meio de baixo'], ['br', 'canto de baixo à direita'], ['', 'solto (sem âncora)']]
    .map(([p, n]) => ({ id: 'if.anc.' + (p || 'nenhuma'), grupo: 'Interface', nome: `Âncora: ${n}`, quando: comSel, fazer: () => enviar(telaDe(atual.tela), { tipo: 'ancorar', p }) })),
]);

// ------------------------------------------------------------ estilos (temas): visual com nome, usado por vários elementos
const VISUAIS = ['cor', 'fundo', 'painel', 'fonte', 'familia', 'peso', 'espaco', 'contorno', 'sombraTxt', 'estados'];
function montarEstilos() {
  const nomes = Object.keys(dados.estilos || {}), sel = $('ifEstilo'), v = sel.value;
  sel.innerHTML = '<option value="">(nenhum)</option>' + nomes.map((n) => `<option>${escHtml(n)}</option>`).join('');
  sel.value = nomes.includes(v) ? v : '';
  $('ifEstiloInfo').textContent = nomes.length ? `${nomes.length} estilo(s). Mudar um estilo muda todos os que usam.` : 'Nenhum estilo ainda.';
}
function visualDeAtual() { const v = atual.valores || {}, e = {}; for (const k of VISUAIS) if (v[k] !== undefined) e[k] = JSON.parse(JSON.stringify(v[k])); return e; }
$('ifEstilo').onchange = (e) => { if (atual) mexer({ estilo: e.target.value || null }); };
$('ifEstiloNovo').onclick = async () => {
  if (!atual) return;
  const nome = await perguntar('Nome do estilo (ex.: Botão verde, Título):'); if (!nome) return;
  registrar('estilo|' + nome); ultimo.forcar = true;
  dados.estilos = dados.estilos || {}; dados.estilos[nome] = visualDeAtual();
  enviarTodas({ tipo: 'dados', dados });
  // O elemento passa a usar o estilo (sem repetir as mesmas cores nele mesmo)
  const limpar = { estilo: nome }; for (const k of VISUAIS) limpar[k] = null;
  setTimeout(() => mexer(limpar), 60);
  montarEstilos(); atualizarConta(); toast(`Estilo “${nome}” criado. Escolha outros elementos e aplique o mesmo estilo.`);
};
$('ifEstiloAtualizar').onclick = () => {
  const nome = $('ifEstilo').value; if (!atual || !nome) { toast('Escolha um estilo na lista.'); return; }
  const proprio = visualDeAtual(); if (!Object.keys(proprio).length) { toast('Mude a aparência deste elemento e depois atualize o estilo com ela.'); return; }
  registrar('estilo|' + nome); ultimo.forcar = true;
  dados.estilos[nome] = Object.assign({}, dados.estilos[nome], proprio);
  enviarTodas({ tipo: 'dados', dados });
  const limpar = {}; for (const k of VISUAIS) limpar[k] = null; setTimeout(() => mexer(limpar), 60);
  atualizarConta(); toast(`Estilo “${nome}” atualizado em todos os elementos que usam.`);
};
$('ifEstiloApagar').onclick = async () => {
  const nome = $('ifEstilo').value; if (!nome || !await confirmar(`Apagar o estilo “${nome}”? Os elementos voltam à aparência do jogo.`)) return;
  registrar('estilo|' + nome); ultimo.forcar = true;
  delete dados.estilos[nome];
  for (const t of ['retrato', 'paisagem']) for (const a of Object.values(dados[t] || {})) if (a.estilo === nome) delete a.estilo;
  enviarTodas({ tipo: 'dados', dados }); montarEstilos(); atualizarConta();
};

// ------------------------------------------------------------ animações de interface (ao aparecer e ao apertar)
function mudarAnim() {
  const abrir = $('ifAnimAbrir').value, toque = $('ifAnimToque').value;
  mexer({ anim: abrir || toque ? { ...(abrir ? { abrir } : {}), ...(toque ? { toque } : {}) } : null });
}
$('ifAnimAbrir').onchange = () => { mudarAnim(); if ($('ifAnimAbrir').value) $('ifAnimVer').click(); };
$('ifAnimToque').onchange = () => { mudarAnim(); if ($('ifAnimToque').value && atual) enviar(telaDe(atual.tela), { tipo: 'tocarAnim', nome: $('ifAnimToque').value, qual: 'toque' }); };
$('ifAnimVer').onclick = () => { if (!atual) return; const t = telaDe(atual.tela), a = $('ifAnimAbrir').value, b = $('ifAnimToque').value; if (a) enviar(t, { tipo: 'tocarAnim', nome: a, qual: 'abrir' }); if (b) setTimeout(() => enviar(t, { tipo: 'tocarAnim', nome: b, qual: 'toque' }), a ? 450 : 0); };

// ------------------------------------------------------------ versões anteriores da interface
$('ifVersoes').onclick = () => {
  if (!projeto) return;
  abrirVersoes(projeto.interface, async (texto) => {
    registrar('versao'); ultimo.forcar = true;
    dados = Object.assign(vazio(), JSON.parse(texto)); enviarTodas({ tipo: 'dados', dados });
    atual = null; mostrarSel(); atualizarConta(); toast('Versão antiga aberta. Salve para ela voltar a valer.');
  });
};
registrarComandos([
  { id: 'if.estiloNovo', grupo: 'Interface', nome: 'Criar estilo com a aparência do escolhido', quando: comSel, fazer: () => $('ifEstiloNovo').click() },
  { id: 'if.versoes', grupo: 'Interface', nome: 'Versões anteriores da interface…', quando: naAba, fazer: () => $('ifVersoes').click() },
  ...['aparecer', 'crescer', 'subir', 'descer', 'deslizar', 'pulo'].map((n) => ({ id: 'if.animA.' + n, grupo: 'Interface', nome: `Animação ao aparecer: ${n}`, quando: comSel, fazer: () => { $('ifAnimAbrir').value = n; $('ifAnimAbrir').onchange(); } })),
]);

// ------------------------------------------------------------ sons por elemento (clique e passar o mouse)
async function escolherSom(qual) {
  if (!atual) return;
  const c = await escolherArquivo(qual === 'clique' ? 'Som ao apertar' : 'Som ao passar o mouse', 'som', 'son');
  if (!c) return;
  try {
    const bytes = await projeto.fonte.ler(c), tipo = /\.ogg$/i.test(c) ? 'audio/ogg' : /\.wav$/i.test(c) ? 'audio/wav' : 'audio/mpeg';
    dados.sons = dados.sons || {}; dados.sons[c] = await dataUrlDeBytes(bytes, tipo);
    enviarTodas({ tipo: 'dados', dados });
    mexer({ som: { ...(atual.valores.som || {}), [qual]: c } });
    new Audio(dados.sons[c]).play().catch(() => {});
  } catch (e) { toast('Não deu para usar esse som: ' + e.message); }
}
$('ifSomCliqueEsc').onclick = () => escolherSom('clique');
$('ifSomPassarEsc').onclick = () => escolherSom('passar');
$('ifSomTirar').onclick = () => mexer({ som: null });
$('ifSomOuvir').onclick = () => { const s = atual?.valores?.som; const c = s?.clique || s?.passar; if (c && dados.sons?.[c]) new Audio(dados.sons[c]).play().catch(() => {}); };

// ------------------------------------------------------------ ícone dentro do elemento (antes ou depois do texto)
$('ifIconeEsc').onclick = async () => {
  if (!atual) return;
  const c = await escolherArquivo('Ícone para o elemento', 'imagem', 'ui/'); if (!c) return;
  try {
    const bytes = await projeto.fonte.ler(c), im = await imagemDeBytes(bytes);
    dados.imagens = dados.imagens || {}; dados.imagens[c] = await dataUrlDeBytes(bytes);
    enviarTodas({ tipo: 'dados', dados });
    mexer({ icone: { src: c, lado: $('ifIconeLado').value, tam: Math.min(64, Math.max(8, im.height <= 32 ? im.height * 2 : 24)) } });
  } catch (e) { toast('Não deu para usar essa imagem: ' + e.message); }
};
$('ifIconeLado').onchange = () => { const i = atual?.valores?.icone; if (i) mexer({ icone: { ...i, lado: $('ifIconeLado').value } }); };
$('ifIconeTam').oninput = () => { const i = atual?.valores?.icone; if (i) mexer({ icone: { ...i, tam: +$('ifIconeTam').value || 16 } }); };
$('ifIconeTirar').onclick = () => mexer({ icone: null });

// ------------------------------------------------------------ bordas do painel (9-slice): arrastar as linhas de corte
const c9 = $('b9Cv'), g9 = c9.getContext('2d');
let b9 = null; // { id, im, corte:[t,r,b,l], arr }
async function abrirBordas() {
  const v = atual && visualDoEstado(), id = v && v.painel, p = id && dados.paineis[id];
  if (!p) return;
  const im = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = p.src; });
  b9 = { id, im, corte: [...p.corte], arr: null, antes: [...p.corte] };
  $('modalBordas').hidden = false; $('b9Nome').textContent = id.split('/').pop();
  desenharBordas();
}
const escala9 = () => Math.max(1, Math.floor(Math.min(300 / b9.im.width, 300 / b9.im.height)));
function desenharBordas() {
  const { im, corte } = b9, z = escala9(), W = im.width * z, H = im.height * z;
  c9.width = W + 20; c9.height = H + 20; g9.imageSmoothingEnabled = false;
  g9.fillStyle = '#0e0f13'; g9.fillRect(0, 0, c9.width, c9.height); g9.drawImage(im, 10, 10, W, H);
  const [t, r, b, l] = corte; g9.strokeStyle = '#ff3d9a'; g9.lineWidth = 2; g9.beginPath();
  g9.moveTo(10, 10 + t * z); g9.lineTo(10 + W, 10 + t * z); g9.moveTo(10, 10 + H - b * z); g9.lineTo(10 + W, 10 + H - b * z);
  g9.moveTo(10 + l * z, 10); g9.lineTo(10 + l * z, 10 + H); g9.moveTo(10 + W - r * z, 10); g9.lineTo(10 + W - r * z, 10 + H); g9.stroke();
  for (const [id, v] of [['b9T', t], ['b9R', r], ['b9B', b], ['b9L', l]]) if (document.activeElement !== $(id)) $(id).value = v;
  const css = `border-style:solid;border-width:${t}px ${r}px ${b}px ${l}px;border-image:url('${b9.im.src}') ${t} ${r} ${b} ${l} fill / ${t}px ${r}px ${b}px ${l}px;image-rendering:pixelated;`;
  $('b9Previa').innerHTML = [[60, 40], [140, 60], [240, 100]].map(([w, h]) => `<div style="width:${w}px;height:${h}px;box-sizing:border-box;${css}"></div>`).join('');
}
c9.addEventListener('pointerdown', (e) => {
  if (!b9) return; c9.setPointerCapture(e.pointerId);
  const r = c9.getBoundingClientRect(), x = e.clientX - r.left - 10, y = e.clientY - r.top - 10, z = escala9(), W = b9.im.width * z, H = b9.im.height * z;
  const d = [['t', Math.abs(y - b9.corte[0] * z)], ['b', Math.abs(y - (H - b9.corte[2] * z))], ['l', Math.abs(x - b9.corte[3] * z)], ['r', Math.abs(x - (W - b9.corte[1] * z))]].sort((a, b) => a[1] - b[1])[0];
  b9.arr = d[1] < 12 ? d[0] : null;
});
c9.addEventListener('pointermove', (e) => {
  if (!b9?.arr || !(e.buttons & 1)) return;
  const r = c9.getBoundingClientRect(), z = escala9(), x = (e.clientX - r.left - 10) / z, y = (e.clientY - r.top - 10) / z, { width: w, height: h } = b9.im;
  const i = { t: 0, r: 1, b: 2, l: 3 }[b9.arr], v = { t: y, b: h - y, l: x, r: w - x }[b9.arr];
  b9.corte[i] = Math.round(clampN(v, 0, (i % 2 ? w : h) - 1)); desenharBordas();
});
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
for (const [id, i] of [['b9T', 0], ['b9R', 1], ['b9B', 2], ['b9L', 3]]) $(id).oninput = (e) => { if (b9) { b9.corte[i] = Math.max(0, Math.round(+e.target.value || 0)); desenharBordas(); } };
$('b9Cancelar').onclick = () => { $('modalBordas').hidden = true; b9 = null; };
$('b9Ok').onclick = () => {
  if (!b9) return;
  registrar('corte:' + b9.id); ultimo.forcar = true;
  dados.paineis[b9.id].corte = [...b9.corte]; enviarTodas({ tipo: 'dados', dados });
  $('modalBordas').hidden = true; b9 = null; atualizarConta(); mostrarValores();
};
$('ifEditarBordas').onclick = abrirBordas;

// ------------------------------------------------------------ para a aba Textos
export function textosAtuais() { const o = {}; for (const t of ['retrato', 'paisagem']) for (const [k, a] of Object.entries(dados[t] || {})) if (typeof a.texto === 'string') o[k] = a.texto; return o; }
export function definirTextos(mudancas) {
  registrar('textos|' + Date.now()); ultimo.forcar = true;
  for (const [seletor, texto] of Object.entries(mudancas)) for (const t of ['retrato', 'paisagem']) {
    dados[t] = dados[t] || {};
    const a = dados[t][seletor] || { dx: 0, dy: 0, esc: 1 };
    if (texto === null || texto === '') delete a.texto; else a.texto = texto;
    dados[t][seletor] = a;
  }
  enviarTodas({ tipo: 'dados', dados }); atualizarConta();
}
export const salvarInterface = () => $('ifSalvar').onclick();
registrarComandos([
  { id: 'if.bordas', grupo: 'Interface', nome: 'Editar as bordas do painel (9-slice)…', quando: () => comSel() && !$('ifEditarBordas').hidden, fazer: abrirBordas },
  { id: 'if.icone', grupo: 'Interface', nome: 'Pôr um ícone no elemento…', quando: comSel, fazer: () => $('ifIconeEsc').click() },
  { id: 'if.som', grupo: 'Interface', nome: 'Som ao apertar o elemento…', quando: comSel, fazer: () => escolherSom('clique') },
]);

function interfaceSalva(d) { salvos = copia(d); dados = copia(d); if (!projeto.arquivos.some((a) => a.caminho === projeto.interface)) projeto.arquivos.push({ caminho: projeto.interface, tamanho: 0 }); atualizarConta(); }
export function pendenteInterface() { if (!projeto || !sujo()) return null; const d = limparPaineis(copia(dados)); return { caminho: projeto.interface, dados: JSON.stringify(d, null, 1) + '\n', depois: () => interfaceSalva(d) }; }
export const rascunhoInterface = () => (projeto && sujo() ? JSON.stringify(dados) : null);
export function restaurarInterface(texto) { if (!texto) return; registrar('rascunho'); ultimo.forcar = true; dados = Object.assign(vazio(), JSON.parse(texto)); enviarTodas({ tipo: 'dados', dados }); atualizarConta(); }
