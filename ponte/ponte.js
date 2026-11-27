/* Ponte do Editor Pixel Art. Inclua no jogo, o mais cedo possível (no head):
 *   <script src="ponte.js" data-interface="editor/interface.json"></script>
 * ou, num jogo de página única, deixe os ajustes embutidos antes dela:
 *   <script>window.INTERFACE_EDITOR = { ... conteúdo do interface.json ... }</script>
 *
 * O que faz:
 *  1. No jogo publicado: aplica os ajustes da interface (posição, tamanho, cores, letra, painel, texto, estados
 *     dos botões e elementos escondidos), separados por orientação (em pé / deitado).
 *  2. Dentro do editor (numa moldura): conversa com ele por mensagens. No modo editar, congela o jogo
 *     (requestAnimationFrame e animações CSS param; o jogo também pode olhar window.__congelado), manda a
 *     árvore de elementos (mãe e filhos), deixa escolher e arrastar qualquer elemento e devolve os ajustes.
 * Formato do interface.json:
 *   { "versao": 1,
 *     "retrato":  { "<seletor CSS>": { "dx": 0, "dy": 0, "esc": 1, "cor": "#rrggbb", "fundo": "#rrggbb",
 *                   "painel": "<id>" | "nenhum", "texto": "…", "fonte": 16, "oculto": true,
 *                   "estados": { "hover": { "cor", "fundo", "painel" }, "ativo": {…}, "desativado": {…}, "foco": {…} } } },
 *     "paisagem": { ... },
 *     "paineis":  { "<id>": { "src": "data:image/png;base64,…", "corte": [cima, direita, baixo, esquerda] } } }
 */
(function () {
  'use strict';
  if (window.__ponteEditor) return;
  window.__ponteEditor = true;
  const SEL_OK = /^[#\w\s>:().-]+$/, COR_OK = /^#[0-9a-f]{6}$/i;
  // Estado do botão -> pseudo-classe do CSS (e o atributo que força a prévia no editor).
  const ESTADOS = { hover: ':hover', ativo: ':active', desativado: ':disabled', foco: ':focus-visible' };
  let dados = window.INTERFACE_EDITOR || null, tela = null, editando = false, sel = null, arr = null, mira = null, ver = '';

  // --- artes vindas do editor: ARQUIVOS_EDITOR (caminho no projeto -> data URL). O jogo pede a arte pelo caminho
  // (img.src = 'assets/x.png') ou consulta ARQUIVOS_EDITOR[caminho] antes de usar a sua (como o Bastião). A ponte
  // anota qual imagem mostra qual arte, para trocar ao vivo quando o editor manda uma versão nova.
  const novas = Object.assign({}, window.ARQUIVOS_EDITOR || {});
  const raiz = window.RAIZ_EDITOR || '';
  let pedido = null; // último caminho consultado (vale só até o fim desta tarefa)
  window.ARQUIVOS_EDITOR = new Proxy(novas, { get(o, k) { if (typeof k === 'string' && /\.(png|gif|webp|jpe?g)$/i.test(k)) { pedido = k; queueMicrotask(() => { pedido = null; }); } return o[k]; } });
  const imagensDe = new Map(); // caminho -> Set<WeakRef<img>>
  const caminhoDe = (v) => {
    try {
      const u = new URL(v, document.baseURI).href;
      if (raiz && u.startsWith(raiz)) return decodeURIComponent(u.slice(raiz.length));
      if (u.startsWith(location.origin + '/')) return decodeURIComponent(u.slice(location.origin.length + 1));
    } catch { /* fica como veio */ }
    return String(v).replace(/^\.?\//, '');
  };
  const descSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (descSrc && descSrc.set) {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, enumerable: descSrc.enumerable, get: descSrc.get,
      set(v) {
        let c = null;
        if (typeof v === 'string') c = /^(data|blob):/.test(v) ? pedido : caminhoDe(v);
        if (c && typeof WeakRef === 'function') { if (!imagensDe.has(c)) imagensDe.set(c, new Set()); imagensDe.get(c).add(new WeakRef(this)); }
        if (c && novas[c]) v = novas[c];
        descSrc.set.call(this, v);
      },
    });
  }
  function trocarArquivo(c, url) {
    novas[c] = url;
    for (const r of imagensDe.get(c) || []) { const im = r.deref(); if (im) descSrc.set.call(im, url); else imagensDe.get(c).delete(r); }
  }

  // --- telas do jogo: o jogo pode registrar window.EDITOR_TELAS = { 'Nome': () => abrir a tela }, e o editor
  // mostra a lista para abrir qualquer tela sem precisar jogar até ela.
  let telasJogo = window.EDITOR_TELAS || null;
  Object.defineProperty(window, 'EDITOR_TELAS', {
    configurable: true, get: () => telasJogo,
    set: (v) => { telasJogo = v; enviar({ tipo: 'telas', nomes: Object.keys(v || {}) }); },
  });

  // --- congelar: o que o jogo pedir de quadro espera até sair do modo editar
  const rafOriginal = window.requestAnimationFrame.bind(window);
  let fila = [];
  window.requestAnimationFrame = (cb) => { if (editando) { fila.push(cb); return 0; } return rafOriginal(cb); };
  function congelar(sim) {
    editando = sim; window.__congelado = sim;
    if (!sim) { const f = fila; fila = []; for (const cb of f) rafOriginal(cb); }
    aplicar();
  }

  // --- CSS dos ajustes
  function visual(a, paineis) { // cor, fundo e painel (vale para o normal e para cada estado)
    let r = '';
    if (COR_OK.test(a.cor || '')) r += `color:${a.cor}!important;`;
    const p = paineis && paineis[a.painel];
    if (p && /^data:image\/png;base64,[\w+/=]+$/.test(p.src || '') && Array.isArray(p.corte)) {
      const [t, d, b, e] = p.corte.map((n) => Math.max(0, Math.round(+n || 0)));
      r += `border-style:solid!important;border-width:${t}px ${d}px ${b}px ${e}px!important;border-image:url("${p.src}") ${t} ${d} ${b} ${e} fill / ${t}px ${d}px ${b}px ${e}px!important;image-rendering:pixelated;background:${COR_OK.test(a.fundo || '') ? a.fundo : 'none'}!important;box-shadow:none!important;border-radius:0!important;`;
    } else if (a.painel === 'nenhum') r += 'border-image:none!important;border-color:transparent!important;background:none!important;box-shadow:none!important;';
    if (!p && COR_OK.test(a.fundo || '')) r += `background:${a.fundo}!important;`;
    return r;
  }
  function regra(a, paineis) {
    let r = `translate:${Math.round(+a.dx || 0)}px ${Math.round(+a.dy || 0)}px!important;`;
    if (a.esc && a.esc !== 1) r += `scale:${(+a.esc).toFixed(2)}!important;`;
    if (a.fonte > 0) r += `font-size:${Math.round(+a.fonte)}px!important;`;
    if (a.oculto) r += 'visibility:hidden!important;';
    return r + visual(a, paineis);
  }
  function css() {
    let s = '';
    if (dados) for (const [t, ori] of [['retrato', 'portrait'], ['paisagem', 'landscape']]) {
      let rs = '';
      for (const [k, a] of Object.entries(dados[t] || {})) {
        if (!SEL_OK.test(k) || !a) continue;
        rs += `${k}{${regra(a, dados.paineis)}}`;
        for (const [e, pseudo] of Object.entries(ESTADOS)) {
          const v = a.estados && a.estados[e] && visual(a.estados[e], dados.paineis);
          if (v) rs += `${k}${pseudo},${k}[data-ponte-ver="${e}"]{${v}}`;
        }
      }
      if (rs) s += `@media (orientation:${ori}){${rs}}`;
    }
    if (editando) s += '*{animation-play-state:paused!important;transition:none!important;pointer-events:auto!important}[data-ponte-sel]{outline:2px dashed #4aa3ff!important;outline-offset:1px}[data-ponte-mira]{outline:1px solid rgba(242,179,61,.9)!important}';
    return s;
  }
  // Textos trocados: só em elementos sem filhos (um botão, um título); reaplica quando o jogo reescreve.
  const ORIG = '__ponteTextoOriginal';
  let aplicandoTexto = false;
  function aplicarTextos() {
    if (aplicandoTexto || !document.body) return;
    aplicandoTexto = true;
    const t = tela || (matchMedia('(orientation: portrait)').matches ? 'retrato' : 'paisagem');
    const quer = new Map();
    for (const [k, a] of Object.entries((dados || {})[t] || {})) {
      if (!a || typeof a.texto !== 'string' || !SEL_OK.test(k)) continue;
      try { document.querySelectorAll(k).forEach((el) => { if (!el.children.length) quer.set(el, a.texto); }); } catch { /* seletor inválido */ }
    }
    document.querySelectorAll('[data-ponte-texto]').forEach((el) => {
      if (!quer.has(el)) { if (ORIG in el) el.textContent = el[ORIG]; delete el[ORIG]; el.removeAttribute('data-ponte-texto'); }
    });
    for (const [el, txt] of quer) {
      if (!(ORIG in el)) { el[ORIG] = el.textContent; el.setAttribute('data-ponte-texto', ''); }
      if (el.textContent !== txt) el.textContent = txt;
    }
    aplicandoTexto = false;
  }
  let pendente = false, arvoreT = 0;
  const vigia = new MutationObserver(() => {
    if (aplicandoTexto) return;
    if (editando) { clearTimeout(arvoreT); arvoreT = setTimeout(mandarArvore, 400); }
    if (pendente) return;
    pendente = true;
    Promise.resolve().then(() => { pendente = false; aplicarTextos(); });
  });
  matchMedia('(orientation: portrait)').addEventListener?.('change', () => aplicarTextos());
  function aplicar() {
    if (document.body && !aplicar.vigiando) { aplicar.vigiando = true; vigia.observe(document.body, { childList: true, subtree: true, characterData: true }); }
    aplicarTextos();
    let st = document.getElementById('ponteEditorCss');
    if (!st) { st = document.createElement('style'); st.id = 'ponteEditorCss'; (document.head || document.documentElement).appendChild(st); }
    st.textContent = css();
    // Sempre por último, para valer sobre o CSS do jogo.
    if (st.parentNode && st !== st.parentNode.lastElementChild) st.parentNode.appendChild(st);
  }

  // --- interface.json do jogo publicado
  const script = document.currentScript;
  if (!dados && script && script.dataset.interface) {
    fetch(new URL(script.dataset.interface, location.href)).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && !tela) { dados = j; aplicar(); } }).catch(() => {});
  }
  if (dados) aplicar();
  document.addEventListener('DOMContentLoaded', aplicar);

  // --- conversa com o editor
  const enviar = (m) => { if (window.parent !== window) window.parent.postMessage(Object.assign({ ponte: 'jogo', tela }, m), '*'); };
  const PULAR = /^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT|BR)$/;
  function seletorDe(el) {
    const partes = [];
    while (el && el.nodeType === 1 && !el.id && el.tagName !== 'BODY') {
      const pai = el.parentElement;
      if (!pai) break;
      partes.unshift(`${el.tagName.toLowerCase()}:nth-child(${Array.prototype.indexOf.call(pai.children, el) + 1})`);
      el = pai;
    }
    const raiz = el && el.id && /^[\w-]+$/.test(el.id) ? `#${el.id}` : 'body';
    return partes.length ? `${raiz} > ${partes.join(' > ')}` : raiz;
  }
  function nomeDe(el) {
    let n = el.tagName.toLowerCase();
    if (el.id) n += '#' + el.id;
    else if (typeof el.className === 'string' && el.className.trim()) n += '.' + el.className.trim().split(/\s+/)[0];
    const txt = !el.children.length ? ((ORIG in el ? el[ORIG] : el.textContent) || '').trim() : '';
    return txt ? `${n} “${txt.slice(0, 24)}”` : n;
  }
  // Árvore dos elementos da tela: mãe e filhos, como a árvore de nós de um motor de jogo.
  function mandarArvore() {
    if (!document.body) return;
    let conta = 0;
    const andar = (el, fundo) => {
      const nos = [];
      for (const f of el.children) {
        if (PULAR.test(f.tagName) || f.id === 'ponteEditorCss' || conta > 1500) continue;
        conta++;
        nos.push({ s: seletorDe(f), n: nomeDe(f), some: getComputedStyle(f).display === 'none', f: fundo < 14 ? andar(f, fundo + 1) : [] });
      }
      return nos;
    };
    enviar({ tipo: 'arvore', nos: andar(document.body, 0), sel: sel && sel.seletor });
  }
  const hex = (rgb) => { const m = String(rgb).match(/[\d.]+/g); if (!m || m.length < 3 || (m.length > 3 && +m[3] === 0)) return ''; return '#' + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, '0')).join(''); };
  const valores = (s) => JSON.parse(JSON.stringify(Object.assign({ dx: 0, dy: 0, esc: 1 }, ((dados || {})[tela] || {})[s] || {})));
  function escolher(el) {
    document.querySelectorAll('[data-ponte-sel]').forEach((x) => x.removeAttribute('data-ponte-sel'));
    document.querySelectorAll('[data-ponte-ver]').forEach((x) => x.removeAttribute('data-ponte-ver'));
    sel = el ? { el, seletor: seletorDe(el) } : null;
    if (!el) { enviar({ tipo: 'sel', seletor: null }); return; }
    el.removeAttribute('data-ponte-mira'); el.setAttribute('data-ponte-sel', '');
    if (ver) el.setAttribute('data-ponte-ver', ver);
    const cs = getComputedStyle(el);
    const botao = /^(BUTTON|A|INPUT|SELECT|SUMMARY)$/.test(el.tagName) || el.getAttribute('role') === 'button' || typeof el.onclick === 'function';
    enviar({ tipo: 'sel', seletor: sel.seletor, nome: nomeDe(el), valores: valores(sel.seletor), cor: hex(cs.color), fundo: hex(cs.backgroundColor), fonte: Math.round(parseFloat(cs.fontSize) || 0), texto: ((ORIG in el ? el[ORIG] : el.textContent) || '').trim().slice(0, 80), folha: !el.children.length, botao });
  }
  function limpar(o) { for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null || (o[k] === '' && k !== 'texto') || o[k] === false) delete o[k]; return o; }
  function mexer(mud) {
    if (!sel || !tela) return;
    dados = dados || {}; dados[tela] = dados[tela] || {};
    const a = valores(sel.seletor);
    const { estado, arrasto, ...resto } = mud;
    if (estado && ESTADOS[estado]) {
      a.estados = a.estados || {};
      a.estados[estado] = limpar(Object.assign(a.estados[estado] || {}, resto));
      if (!Object.keys(a.estados[estado]).length) delete a.estados[estado];
      if (!Object.keys(a.estados).length) delete a.estados;
    } else Object.assign(a, resto);
    a.dx = Math.round(+a.dx || 0); a.dy = Math.round(+a.dy || 0);
    limpar(a);
    a.esc = Math.max(0.3, Math.min(3, Math.round((a.esc || 1) * 100) / 100));
    const vazio = !a.dx && !a.dy && a.esc === 1 && !a.cor && !a.fundo && !a.painel && typeof a.texto !== 'string' && !a.fonte && !a.oculto && !a.estados;
    if (vazio) delete dados[tela][sel.seletor]; else dados[tela][sel.seletor] = a;
    aplicar();
    enviar({ tipo: 'ajuste', seletor: sel.seletor, valores: vazio ? null : a, arrasto: !!arrasto });
  }
  const alvo = (e) => { const el = e.target; return !el || el.nodeType !== 1 || /^(HTML|BODY|CANVAS)$/.test(el.tagName) ? null : el; };
  const bloquear = (e) => { if (!editando) return false; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return true; };
  window.addEventListener('pointerdown', (e) => {
    if (!bloquear(e)) return;
    const el = alvo(e);
    // Clicar dentro do que já está escolhido arrasta o escolhido: escolha a mãe na árvore e arraste por qualquer filho.
    if (!(el && sel && sel.el.contains(el))) escolher(el);
    if (sel) { const a = valores(sel.seletor); arr = { x: e.clientX, y: e.clientY, dx: a.dx || 0, dy: a.dy || 0, mexeu: false }; }
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!editando) return;
    e.preventDefault(); e.stopPropagation();
    const el = alvo(e);
    if (mira !== el) { if (mira) mira.removeAttribute('data-ponte-mira'); mira = el; if (el && !el.hasAttribute('data-ponte-sel')) el.setAttribute('data-ponte-mira', ''); }
    if (arr && sel && (e.buttons & 1)) {
      if (!arr.mexeu && Math.abs(e.clientX - arr.x) + Math.abs(e.clientY - arr.y) < 2) return;
      if (!arr.mexeu) enviar({ tipo: 'inicioArrasto' });
      arr.mexeu = true;
      mexer({ dx: arr.dx + (e.clientX - arr.x), dy: arr.dy + (e.clientY - arr.y), arrasto: true });
    }
  }, true);
  window.addEventListener('pointerup', (e) => { if (bloquear(e)) arr = null; }, true);
  for (const t of ['click', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu', 'dblclick']) {
    window.addEventListener(t, (e) => {
      if (t === 'wheel' && e.ctrlKey && editando) { e.preventDefault(); e.stopPropagation(); enviar({ tipo: 'zoom', delta: e.deltaY }); return; }
      bloquear(e);
    }, { capture: true, passive: false });
  }
  window.addEventListener('keydown', (e) => { if (editando) { bloquear(e); enviar({ tipo: 'tecla', key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey }); } }, true);

  async function abrirTela(nome) {
    const f = telasJogo && telasJogo[nome];
    if (typeof f !== 'function') return;
    const estava = editando;
    if (estava) congelar(false); // a tela precisa de alguns quadros para se montar
    escolher(null);
    document.querySelectorAll('[data-ponte-revelado]').forEach((el) => { el.removeAttribute('data-ponte-revelado'); el.style.removeProperty('display'); });
    try { await f(); } catch (err) { enviar({ tipo: 'erroTela', nome, msg: String(err && err.message || err) }); }
    await new Promise((ok) => setTimeout(ok, 600));
    if (estava) { congelar(true); mandarArvore(); }
    enviar({ tipo: 'telaAberta', nome });
  }
  // Mostra um elemento escondido (só aqui, para editar).
  function revelar(seletor) {
    let el = null; try { el = document.querySelector(seletor); } catch { return; }
    if (!el) return;
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      if (x.hidden) x.hidden = false;
      if (getComputedStyle(x).display === 'none') { x.style.setProperty('display', 'block', 'important'); x.setAttribute('data-ponte-revelado', ''); }
    }
    escolher(el); mandarArvore();
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || m.ponte !== 'editor') return;
    if (m.tipo === 'config') { tela = m.tela; dados = m.dados || {}; aplicar(); enviar({ tipo: 'pronto' }); if (telasJogo) enviar({ tipo: 'telas', nomes: Object.keys(telasJogo) }); }
    else if (m.tipo === 'telas') enviar({ tipo: 'telas', nomes: Object.keys(telasJogo || {}) });
    else if (m.tipo === 'abrirTela') abrirTela(m.nome);
    else if (m.tipo === 'revelar') revelar(m.seletor);
    else if (m.tipo === 'arquivo') trocarArquivo(m.caminho, m.url);
    else if (m.tipo === 'dados') { dados = m.dados || {}; aplicar(); if (sel && document.contains(sel.el)) escolher(sel.el); }
    else if (m.tipo === 'editar') { congelar(!!m.ligado); if (!m.ligado) { escolher(null); if (mira) mira.removeAttribute('data-ponte-mira'); } else mandarArvore(); }
    else if (m.tipo === 'mexer') mexer(m.props || {});
    else if (m.tipo === 'pai') { const p = sel && sel.el.parentElement; if (p && p.tagName !== 'BODY') escolher(p); }
    else if (m.tipo === 'escolher') { let el = null; try { el = m.seletor && document.querySelector(m.seletor); } catch { /* inválido */ } escolher(el); }
    else if (m.tipo === 'ver') { ver = m.estado || ''; if (sel) escolher(sel.el); }
    else if (m.tipo === 'arvore') mandarArvore();
    else if (m.tipo === 'soltar') escolher(null);
  });
  if (window.parent !== window) enviar({ tipo: 'ola' });
})();
