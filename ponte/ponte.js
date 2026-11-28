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
 *                   "painel": "<id>" | "nenhum", "texto": "…", "fonte": 16, "oculto": true, "larg": 120, "alt": 40,
 *                   "estados": { "hover": { "cor", "fundo", "painel" }, "ativo": {…}, "desativado": {…}, "foco": {…} } } },
 *     "paisagem": { ... },
 *                   "anc": { "p": "tl|tc|tr|ml|mc|mr|bl|bc|br", "x": 0, "y": 0 }, (preso a um canto ou ao centro da tela)
 *                   "familia": "…", "peso": 700, "espaco": 1, "contorno": { "cor", "px" }, "sombraTxt": { "cor", "x", "y" } } },
 *     "paineis":  { "<id>": { "src": "data:image/png;base64,…", "corte": [cima, direita, baixo, esquerda] } },
 *     "estilos":  { "<nome>": { cor, fundo, painel, fonte, familia, peso, espaco, contorno, sombraTxt, estados } },
 *                 (um ajuste com "estilo": "<nome>" usa o estilo; o que o próprio elemento tiver vale por cima)
 *     "anim" num ajuste: { "abrir": "aparecer|crescer|subir|descer|deslizar|pulo", "toque": "apertar|pulo|tremer|brilho" }
 *     "som" num ajuste: { "clique": "<caminho>", "passar": "<caminho>" } (o som fica em "sons": { "<caminho>": "data:audio/…" })
 *     "icone" num ajuste: { "src": "<caminho>", "lado": "antes|depois", "tam": 16 } (a imagem fica em "imagens": { "<caminho>": "data:image/png…" })
 *     "novos":    [{ "id": "a1b2", "tipo": "texto|imagem|painel|botao", "pai": "<seletor>", "texto": "…", "src": "data:…", "w": 120, "h": 40 }] }
 *   (os novos são elementos criados no editor: aparecem com o id "ed-<id>" e se ajustam como qualquer outro)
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
    trocarNoCss(c, url);
  }
  // Artes usadas no CSS (background-image: url(...)): troca o url nas regras e nos style="" que usam o arquivo.
  // Num jogo de arquivo único as imagens do CSS viram data URLs; o jogo pode dizer qual é qual em
  // window.ARTES_CSS = { 'assets/x.png': '<um pedaço do data URL>' }.
  const URL_CSS = /url\((["']?)([^"')]*)\1\)/g;
  function eDoArquivo(u, c) {
    if (u.startsWith('data:')) { const pedaco = (window.ARTES_CSS || {})[c]; return !!pedaco && u.includes(pedaco); }
    return caminhoDe(u) === c || u === c || u.endsWith('/' + c);
  }
  function trocarValor(v, c, url) { let mudou = false; const n = v.replace(URL_CSS, (m, q, u) => (eDoArquivo(u, c) ? ((mudou = true), `url("${url}")`) : m)); return mudou ? n : null; }
  function trocarNoCss(c, url) {
    const regras = (lista) => {
      for (const r of lista) {
        if (r.cssRules) regras(r.cssRules);
        if (!r.style) continue;
        for (let i = 0; i < r.style.length; i++) {
          const prop = r.style[i], v = r.style.getPropertyValue(prop);
          if (!v.includes('url(')) continue;
          const n = trocarValor(v, c, url); if (n) r.style.setProperty(prop, n, r.style.getPropertyPriority(prop));
        }
      }
    };
    for (const f of document.styleSheets) { try { regras(f.cssRules); } catch { /* folha de outro site */ } }
    for (const el of document.querySelectorAll('[style*="url("]')) {
      for (let i = 0; i < el.style.length; i++) { const prop = el.style[i], n = trocarValor(el.style.getPropertyValue(prop), c, url); if (n) el.style.setProperty(prop, n); }
    }
  }
  // As artes que já vieram trocadas (salvas nesta sessão) entram no CSS assim que a página carregar.
  document.addEventListener('DOMContentLoaded', () => { for (const [c, u] of Object.entries(novas)) trocarNoCss(c, u); });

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
    if (alcas) alcas.hidden = true; if (guias) guias.innerHTML = '';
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
  const FAMILIA_OK = /^[\w\s,'"-]+$/;
  // Animações de interface: ao aparecer (abrir) e ao apertar (toque).
  const ANIMS = {
    aparecer: [{ opacity: 0 }, { opacity: 1 }],
    crescer: [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }],
    subir: [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }],
    descer: [{ opacity: 0, transform: 'translateY(-24px)' }, { opacity: 1, transform: 'none' }],
    deslizar: [{ opacity: 0, transform: 'translateX(32px)' }, { opacity: 1, transform: 'none' }],
    pulo: [{ transform: 'scale(.6)' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'scale(1)' }],
    apertar: [{ transform: 'scale(1)' }, { transform: 'scale(.9)', offset: 0.5 }, { transform: 'scale(1)' }],
    tremer: [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)', offset: 0.25 }, { transform: 'translateX(3px)', offset: 0.75 }, { transform: 'translateX(0)' }],
    brilho: [{ filter: 'brightness(1)' }, { filter: 'brightness(1.6)', offset: 0.5 }, { filter: 'brightness(1)' }],
  };
  const quadroCss = (q) => Object.entries(q).filter(([k]) => k !== 'offset').map(([k, v]) => `${k}:${v}`).join(';');
  const ANIMS_CSS = Object.entries(ANIMS).map(([n, qs]) => `@keyframes ed-${n}{${qs.map((q, i) => `${Math.round((q.offset ?? i / (qs.length - 1)) * 100)}%{${quadroCss(q)}}`).join('')}}`).join('');
  const animCss = (an) => (an && ANIMS[an.abrir] ? `animation:ed-${an.abrir} .3s ease-out both!important;` : '');
  function regra(a, paineis) {
    const anc = a.anc && /^[tmb][lcr]$/.test(a.anc.p) ? a.anc : null;
    const cx = anc && anc.p[1] === 'c', cy = anc && anc.p[0] === 'm';
    const tx = cx ? `calc(-50% + ${Math.round(+a.dx || 0)}px)` : `${Math.round(+a.dx || 0)}px`, ty = cy ? `calc(-50% + ${Math.round(+a.dy || 0)}px)` : `${Math.round(+a.dy || 0)}px`;
    let r = `translate:${tx} ${ty}!important;`;
    if (anc) {
      const x = Math.round(+anc.x || 0), y = Math.round(+anc.y || 0);
      r += 'position:fixed!important;margin:0!important;inset:auto!important;';
      r += anc.p[1] === 'l' ? `left:${x}px!important;` : anc.p[1] === 'r' ? `right:${x}px!important;` : `left:calc(50% + ${x}px)!important;`;
      r += anc.p[0] === 't' ? `top:${y}px!important;` : anc.p[0] === 'b' ? `bottom:${y}px!important;` : `top:calc(50% + ${y}px)!important;`;
    }
    if (a.familia && FAMILIA_OK.test(a.familia)) r += `font-family:${a.familia}!important;`;
    if (a.peso) r += `font-weight:${+a.peso === 700 ? 700 : 400}!important;`;
    if (a.espaco) r += `letter-spacing:${+a.espaco}px!important;`;
    const sombras = [];
    if (a.contorno && COR_OK.test(a.contorno.cor || '') && +a.contorno.px > 0) { const p = Math.min(4, +a.contorno.px); for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) sombras.push(`${i * p}px ${j * p}px 0 ${a.contorno.cor}`); }
    if (a.sombraTxt && COR_OK.test(a.sombraTxt.cor || '')) sombras.push(`${+a.sombraTxt.x || 0}px ${+a.sombraTxt.y || 0}px 0 ${a.sombraTxt.cor}`);
    if (sombras.length) r += `text-shadow:${sombras.join(',')}!important;`;
    if (a.esc && a.esc !== 1) r += `scale:${(+a.esc).toFixed(2)}!important;`;
    if (a.fonte > 0) r += `font-size:${Math.round(+a.fonte)}px!important;`;
    if (a.oculto) r += 'visibility:hidden!important;';
    if (a.larg > 0) r += `width:${Math.round(a.larg)}px!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important;`;
    if (a.alt > 0) r += `height:${Math.round(a.alt)}px!important;min-height:0!important;max-height:none!important;box-sizing:border-box!important;`;
    return r + visual(a, paineis);
  }
  function css() {
    let s = '';
    if (dados) for (const [t, ori] of [['retrato', 'portrait'], ['paisagem', 'landscape']]) {
      let rs = '';
      for (const [k, a0] of Object.entries(dados[t] || {})) {
        if (!SEL_OK.test(k) || !a0) continue;
        const est = a0.estilo && dados.estilos && dados.estilos[a0.estilo];
        const a = est ? Object.assign({}, est, a0, { estados: Object.assign({}, est.estados, a0.estados) }) : a0;
        rs += `${k}{${regra(a, dados.paineis)}${editando ? "" : animCss(a.anim)}}`; // no modo editar, nada some animando
        const ic = a.icone, src = ic && dados.imagens && dados.imagens[ic.src];
        if (src && /^data:image\/png;base64,[\w+/=]+$/.test(src)) {
          const t = Math.max(4, Math.min(128, Math.round(+ic.tam || 16))), depois = ic.lado === 'depois';
          rs += `${k}::${depois ? 'after' : 'before'}{content:''!important;display:inline-block!important;width:${t}px!important;height:${t}px!important;background:url("${src}") center/contain no-repeat!important;image-rendering:pixelated;vertical-align:middle!important;${depois ? 'margin-left' : 'margin-right'}:4px!important;}`;
        }
        if (a.anim && ANIMS[a.anim.toque]) rs += `${k}:active{animation:ed-${a.anim.toque} .2s ease-out!important}`;
        for (const [e, pseudo] of Object.entries(ESTADOS)) {
          const v = a.estados && a.estados[e] && visual(a.estados[e], dados.paineis);
          if (v) rs += `${k}${pseudo},${k}[data-ponte-ver="${e}"]{${v}}`;
        }
      }
      s += ANIMS_CSS;
      if (rs) s += `@media (orientation:${ori}){${rs}}`;
    }
    if (editando) s += '*{animation-play-state:paused!important;transition:none!important;pointer-events:auto!important}[data-ponte-sel]{outline:2px dashed #4aa3ff!important;outline-offset:1px}[data-ponte-mira]{outline:1px solid rgba(242,179,61,.9)!important}'
      + '#ponteAlcas{position:fixed;z-index:2147483646;pointer-events:none!important;outline:1px solid #4aa3ff}#ponteAlcas[hidden]{display:none}#ponteAlcas i{position:absolute;width:8px;height:8px;margin:-5px 0 0 -5px;background:#fff;border:1px solid #2b6cb0;pointer-events:auto!important}'
      + '#ponteAlcas i[data-a=nw]{left:0;top:0;cursor:nwse-resize}#ponteAlcas i[data-a=n]{left:50%;top:0;cursor:ns-resize}#ponteAlcas i[data-a=ne]{left:100%;top:0;cursor:nesw-resize}#ponteAlcas i[data-a=e]{left:100%;top:50%;cursor:ew-resize}'
      + '#ponteAlcas i[data-a=se]{left:100%;top:100%;cursor:nwse-resize}#ponteAlcas i[data-a=s]{left:50%;top:100%;cursor:ns-resize}#ponteAlcas i[data-a=sw]{left:0;top:100%;cursor:nesw-resize}#ponteAlcas i[data-a=w]{left:0;top:50%;cursor:ew-resize}'
      + '#ponteGuias,#ponteGuias *{pointer-events:none!important}#ponteGuias{position:fixed;inset:0;z-index:2147483645}#ponteGuias i{position:absolute;background:#ff3d9a}#ponteGuias i.m{background:#4aa3ff}#ponteGuias b{position:absolute;transform:translate(-50%,-50%);font:600 10px/1 system-ui,sans-serif;color:#fff;background:#4aa3ff;padding:2px 4px;border-radius:3px}';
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
    Promise.resolve().then(() => { pendente = false; aplicandoTexto = true; try { garantirNovos(); } finally { aplicandoTexto = false; } aplicarTextos(); });
  });
  matchMedia('(orientation: portrait)').addEventListener?.('change', () => aplicarTextos());
  // Elementos criados no editor: existem enquanto estiverem em dados.novos.
  function garantirNovos() {
    if (!document.body) return;
    const lista = (dados && Array.isArray(dados.novos)) ? dados.novos : [], ids = new Set();
    for (const n of lista) {
      if (!n || !/^[\w-]+$/.test(n.id || '')) continue;
      ids.add('ed-' + n.id);
      let el = document.getElementById('ed-' + n.id);
      let pai = null; try { pai = n.pai && SEL_OK.test(n.pai) ? document.querySelector(n.pai) : null; } catch { /* inválido */ }
      pai = pai || document.body;
      if (!el) {
        el = document.createElement(n.tipo === 'botao' ? 'button' : n.tipo === 'imagem' ? 'img' : 'div');
        el.id = 'ed-' + n.id; el.setAttribute('data-ed-novo', n.tipo);
        el.style.cssText = 'position:absolute;left:0;top:0;z-index:40;box-sizing:border-box;';
        pai.appendChild(el);
      } else if (el.parentElement !== pai) pai.appendChild(el);
      if (n.w) el.style.width = `${+n.w}px`; if (n.h) el.style.height = `${+n.h}px`;
      if (n.tipo === 'imagem') { if (/^data:image\/png;base64,[\w+/=]+$/.test(n.src || '') && el.getAttribute('src') !== n.src) el.setAttribute('src', n.src); el.style.imageRendering = 'pixelated'; el.alt = ''; }
      else if (n.tipo === 'painel') { if (!el.style.background) el.style.background = 'rgba(0,0,0,.35)'; }
      else if (!el.hasAttribute('data-ponte-texto') && el.textContent !== (n.texto || '')) el.textContent = n.texto || '';
      if (n.tipo === 'texto') { el.style.color = el.style.color || '#fff'; el.style.whiteSpace = 'nowrap'; }
    }
    document.querySelectorAll('[data-ed-novo]').forEach((el) => { if (!ids.has(el.id)) el.remove(); });
  }
  function aplicar() {
    if (document.body && !aplicar.vigiando) { aplicar.vigiando = true; vigia.observe(document.body, { childList: true, subtree: true, characterData: true }); }
    aplicandoTexto = true; try { garantirNovos(); } finally { aplicandoTexto = false; }
    aplicarTextos();
    let st = document.getElementById('ponteEditorCss');
    if (!st) { st = document.createElement('style'); st.id = 'ponteEditorCss'; (document.head || document.documentElement).appendChild(st); }
    st.textContent = css();
    // Sempre por último, para valer sobre o CSS do jogo.
    if (st.parentNode && st !== st.parentNode.lastElementChild) st.parentNode.appendChild(st);
  }

  // --- sons por elemento (clique e passar o mouse), fora do modo editar
  const audios = new Map();
  function tocarSom(c) {
    const url = dados && dados.sons && dados.sons[c]; if (!url || !/^data:audio\//.test(url)) return;
    let a = audios.get(c); if (!a) { a = new Audio(url); audios.set(c, a); }
    try { a.currentTime = 0; a.volume = 0.8; a.play().catch(() => {}); } catch { /* sem som */ }
  }
  function somDe(el, qual) {
    if (!dados || !el || el.nodeType !== 1) return null;
    const t = tela || (matchMedia('(orientation: portrait)').matches ? 'retrato' : 'paisagem');
    for (const [k, a] of Object.entries(dados[t] || {})) {
      const est = a && a.estilo && dados.estilos && dados.estilos[a.estilo];
      const som = (a && a.som) || (est && est.som);
      if (!som || !som[qual] || !SEL_OK.test(k)) continue;
      try { const alvoEl = el.closest(k); if (alvoEl) return { el: alvoEl, c: som[qual] }; } catch { /* seletor inválido */ }
    }
    return null;
  }
  document.addEventListener('pointerdown', (e) => { if (editando) return; const s = somDe(e.target, 'clique'); if (s) tocarSom(s.c); }, true);
  document.addEventListener('pointerover', (e) => {
    if (editando) return; const s = somDe(e.target, 'passar');
    if (s && !(e.relatedTarget && s.el.contains(e.relatedTarget))) tocarSom(s.c);
  }, true);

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
  // Escolhidos: o principal (sel) e, com Shift+clique, vários (grupo) para mover e alinhar juntos.
  let grupo = [];
  function marcarSel() {
    document.querySelectorAll('[data-ponte-sel]').forEach((x) => x.removeAttribute('data-ponte-sel'));
    for (const el of grupo) el.setAttribute('data-ponte-sel', '');
    desenharAlcas();
  }
  function enviarSel() {
    if (!sel) { enviar({ tipo: 'sel', seletor: null }); return; }
    const el = sel.el, cs = getComputedStyle(el);
    const botao = /^(BUTTON|A|INPUT|SELECT|SUMMARY)$/.test(el.tagName) || el.getAttribute('role') === 'button' || typeof el.onclick === 'function';
    enviar({ tipo: 'sel', seletor: sel.seletor, nome: nomeDe(el), valores: valores(sel.seletor), cor: hex(cs.color), fundo: hex(cs.backgroundColor), fonte: Math.round(parseFloat(cs.fontSize) || 0), texto: ((ORIG in el ? el[ORIG] : el.textContent) || '').trim().slice(0, 80), folha: !el.children.length, botao, n: grupo.length, larg: Math.round(parseFloat(cs.width) || 0), alt: Math.round(parseFloat(cs.height) || 0) });
  }
  function escolher(el, somar = false) {
    document.querySelectorAll('[data-ponte-ver]').forEach((x) => x.removeAttribute('data-ponte-ver'));
    if (somar && el) { const i = grupo.indexOf(el); if (i >= 0) grupo.splice(i, 1); else grupo.push(el); el = grupo[grupo.length - 1] || null; }
    else grupo = el ? [el] : [];
    sel = el ? { el, seletor: seletorDe(el) } : null;
    if (el) { el.removeAttribute('data-ponte-mira'); if (ver) el.setAttribute('data-ponte-ver', ver); }
    marcarSel(); enviarSel();
  }
  function limpar(o) { for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null || (o[k] === '' && k !== 'texto') || o[k] === false) delete o[k]; return o; }
  function mexerEl(el, mud, lote) {
    if (!tela) return;
    dados = dados || {}; dados[tela] = dados[tela] || {};
    const seletor = seletorDe(el), a = valores(seletor);
    const { estado, arrasto, ...resto } = mud;
    if (estado && ESTADOS[estado]) {
      a.estados = a.estados || {};
      a.estados[estado] = limpar(Object.assign(a.estados[estado] || {}, resto));
      if (!Object.keys(a.estados[estado]).length) delete a.estados[estado];
      if (!Object.keys(a.estados).length) delete a.estados;
    } else Object.assign(a, resto);
    a.dx = Math.round(+a.dx || 0); a.dy = Math.round(+a.dy || 0);
    if (a.larg) a.larg = Math.max(1, Math.round(+a.larg)); if (a.alt) a.alt = Math.max(1, Math.round(+a.alt));
    limpar(a);
    a.esc = Math.max(0.3, Math.min(3, Math.round((a.esc || 1) * 100) / 100));
    const vazio = !a.dx && !a.dy && a.esc === 1 && !a.cor && !a.fundo && !a.painel && typeof a.texto !== 'string' && !a.fonte && !a.oculto && !a.estados && !a.larg && !a.alt && !a.anc && !a.familia && !a.peso && !a.espaco && !a.contorno && !a.sombraTxt && !a.estilo && !a.anim && !a.som && !a.icone;
    if (vazio) delete dados[tela][seletor]; else dados[tela][seletor] = a;
    aplicar();
    enviar({ tipo: 'ajuste', seletor, valores: vazio ? null : a, arrasto: !!arrasto, lote: lote || 0 });
  }
  function mexer(mud) { if (sel) { mexerEl(sel.el, mud); desenharAlcas(); } }
  // Prender ao canto/centro sem pular: calcula a distância de agora até o ponto escolhido.
  function ancorar(p) {
    if (!sel) return;
    const el = sel.el, v = valores(sel.seletor);
    if (!p) { mexer({ anc: null, dx: 0, dy: 0 }); enviarSel(); return; }
    const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, cs = getComputedStyle(el);
    const x = p[1] === 'l' ? r.left : p[1] === 'r' ? W - r.right : r.left + r.width / 2 - W / 2;
    const y = p[0] === 't' ? r.top : p[0] === 'b' ? H - r.bottom : r.top + r.height / 2 - H / 2;
    mexer({ anc: { p, x: Math.round(x), y: Math.round(y) }, dx: 0, dy: 0, larg: v.larg || Math.round(parseFloat(cs.width) || 0) || null });
    enviarSel();
  }

  // --- alças de tamanho (8 quadradinhos em volta do escolhido)
  let alcas = null, guias = null;
  function desenharAlcas() {
    if (!alcas) {
      alcas = document.createElement('div'); alcas.id = 'ponteAlcas'; alcas.hidden = true;
      alcas.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((k) => `<i data-a="${k}"></i>`).join('');
      document.documentElement.appendChild(alcas);
    }
    const ok = editando && sel && grupo.length === 1 && document.contains(sel.el);
    alcas.hidden = !ok;
    if (!ok) return;
    const r = sel.el.getBoundingClientRect();
    Object.assign(alcas.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }
  // --- guias magnéticas: bordas e meios dos outros elementos e da tela
  function linhasAlvo(fora) {
    const xs = [0, innerWidth / 2, innerWidth], ys = [0, innerHeight / 2, innerHeight];
    let n = 0;
    for (const el of document.body.querySelectorAll('*')) {
      if (n > 700) break;
      if (fora.some((f) => f.contains(el) || el === f)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
      n++; xs.push(r.left, r.left + r.width / 2, r.right); ys.push(r.top, r.top + r.height / 2, r.bottom);
    }
    return { xs, ys };
  }
  const uniao = (rs) => { const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), d = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom)); return { left: l, top: t, right: d, bottom: b, width: d - l, height: b - t }; };
  function encaixarArrasto(u, ddx, ddy, alvos) {
    const linhas = [];
    const melhor = (cands, lista) => { let m = null; for (const c of cands) for (const v of lista) { const d = v - c; if (Math.abs(d) <= 5 && (!m || Math.abs(d) < Math.abs(m.d))) m = { d, v }; } return m; };
    const mx = melhor([u.left + ddx, u.left + u.width / 2 + ddx, u.right + ddx], alvos.xs);
    if (mx) { ddx += mx.d; linhas.push({ x: mx.v }); }
    const my = melhor([u.top + ddy, u.top + u.height / 2 + ddy, u.bottom + ddy], alvos.ys);
    if (my) { ddy += my.d; linhas.push({ y: my.v }); }
    return { ddx, ddy, linhas };
  }
  function mostrarGuias(linhas, medidas) {
    if (!guias) { guias = document.createElement('div'); guias.id = 'ponteGuias'; document.documentElement.appendChild(guias); }
    let h = linhas.map((l) => (l.x !== undefined ? `<i style="left:${l.x}px;top:0;width:1px;height:100%"></i>` : `<i style="top:${l.y}px;left:0;height:1px;width:100%"></i>`)).join('');
    // Medidas: do que está sendo arrastado até as bordas do bloco de fora
    if (medidas) {
      const { r, p } = medidas, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const linha = (x, y, w, hh, v, lx, ly) => `<i class="m" style="left:${x}px;top:${y}px;width:${Math.max(1, w)}px;height:${Math.max(1, hh)}px"></i><b style="left:${lx}px;top:${ly}px">${Math.round(v)}</b>`;
      if (r.left - p.left > 0) h += linha(p.left, cy, r.left - p.left, 1, r.left - p.left, (p.left + r.left) / 2, cy);
      if (p.right - r.right > 0) h += linha(r.right, cy, p.right - r.right, 1, p.right - r.right, (r.right + p.right) / 2, cy);
      if (r.top - p.top > 0) h += linha(cx, p.top, 1, r.top - p.top, r.top - p.top, cx, (p.top + r.top) / 2);
      if (p.bottom - r.bottom > 0) h += linha(cx, r.bottom, 1, p.bottom - r.bottom, p.bottom - r.bottom, cx, (r.bottom + p.bottom) / 2);
    }
    guias.innerHTML = h;
  }
  // --- alinhar e distribuir os escolhidos (um só: em relação ao bloco de fora)
  function alinhar(modo) {
    if (!grupo.length) return;
    const lote = Date.now(), itens = grupo.map((el) => ({ el, r: el.getBoundingClientRect(), v: valores(seletorDe(el)) }));
    const ref = itens.length === 1 ? (itens[0].el.parentElement || document.body).getBoundingClientRect() : uniao(itens.map((i) => i.r));
    if (modo === 'distH' || modo === 'distV') {
      if (itens.length < 3) return;
      const h = modo === 'distH', ord = itens.sort((a, b) => (h ? a.r.left - b.r.left : a.r.top - b.r.top));
      const total = ord.reduce((t, i) => t + (h ? i.r.width : i.r.height), 0);
      const primeiro = ord[0].r, ultimo = ord[ord.length - 1].r;
      const vao = ((h ? ultimo.right - primeiro.left : ultimo.bottom - primeiro.top) - total) / (ord.length - 1);
      let pos = h ? primeiro.left : primeiro.top;
      for (const i of ord) { const d = pos - (h ? i.r.left : i.r.top); mexerEl(i.el, h ? { dx: i.v.dx + d } : { dy: i.v.dy + d }, lote); pos += (h ? i.r.width : i.r.height) + vao; }
    } else {
      for (const i of itens) {
        const r = i.r, d = {
          esq: [ref.left - r.left, 0], dir: [ref.right - r.right, 0], centroH: [ref.left + ref.width / 2 - (r.left + r.width / 2), 0],
          topo: [0, ref.top - r.top], base: [0, ref.bottom - r.bottom], centroV: [0, ref.top + ref.height / 2 - (r.top + r.height / 2)],
        }[modo];
        if (d) mexerEl(i.el, { dx: i.v.dx + d[0], dy: i.v.dy + d[1] }, lote);
      }
    }
    desenharAlcas(); enviarSel();
  }
  function moverGrupo(ddx, ddy) {
    const lote = Date.now();
    for (const el of grupo) { const v = valores(seletorDe(el)); mexerEl(el, { dx: v.dx + ddx, dy: v.dy + ddy }, lote); }
    desenharAlcas(); enviarSel();
  }

  const alvo = (e) => { const el = e.target; return !el || el.nodeType !== 1 || /^(HTML|BODY|CANVAS)$/.test(el.tagName) || el.closest('#ponteAlcas, #ponteGuias') ? null : el; };
  const bloquear = (e) => { if (!editando) return false; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return true; };
  window.addEventListener('pointerdown', (e) => {
    if (!bloquear(e)) return;
    const h = e.target.closest && e.target.closest('#ponteAlcas i');
    if (h && sel) {
      const cs = getComputedStyle(sel.el), a = valores(sel.seletor);
      arr = { modo: 'alca', lado: h.dataset.a, x: e.clientX, y: e.clientY, w: parseFloat(cs.width) || 0, h: parseFloat(cs.height) || 0, dx: a.dx || 0, dy: a.dy || 0, esc: a.esc || 1, mexeu: false };
      return;
    }
    const el = alvo(e);
    if (e.shiftKey && el) { escolher(el, true); arr = null; return; }
    // Clicar dentro do que já está escolhido arrasta o escolhido: escolha a mãe na árvore e arraste por qualquer filho.
    if (!(el && grupo.some((g) => g.contains(el)))) escolher(el);
    if (sel) arr = { modo: 'mover', x: e.clientX, y: e.clientY, itens: grupo.map((g) => { const v = valores(seletorDe(g)); return { el: g, dx: v.dx || 0, dy: v.dy || 0, r: g.getBoundingClientRect() }; }), mexeu: false };
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!editando) return;
    e.preventDefault(); e.stopPropagation();
    const el = alvo(e);
    if (mira !== el) { if (mira) mira.removeAttribute('data-ponte-mira'); mira = el; if (el && !el.hasAttribute('data-ponte-sel')) el.setAttribute('data-ponte-mira', ''); }
    if (!arr || !sel || !(e.buttons & 1)) return;
    let ddx = e.clientX - arr.x, ddy = e.clientY - arr.y;
    if (!arr.mexeu && Math.abs(ddx) + Math.abs(ddy) < 2) return;
    if (!arr.mexeu) { enviar({ tipo: 'inicioArrasto' }); if (arr.modo === 'mover') { arr.alvos = linhasAlvo(arr.itens.map((i) => i.el)); arr.u = uniao(arr.itens.map((i) => i.r)); } }
    arr.mexeu = true;
    if (arr.modo === 'alca') {
      const L = arr.lado, z = arr.esc, m = { arrasto: true };
      if (L.includes('e')) m.larg = arr.w + ddx / z;
      if (L.includes('w')) { m.larg = arr.w - ddx / z; m.dx = arr.dx + ddx; }
      if (L.includes('s')) m.alt = arr.h + ddy / z;
      if (L.includes('n')) { m.alt = arr.h - ddy / z; m.dy = arr.dy + ddy; }
      mexer(m); enviarSel(); return;
    }
    let linhas = [];
    if (!e.altKey) { const s_ = encaixarArrasto(arr.u, ddx, ddy, arr.alvos); ddx = s_.ddx; ddy = s_.ddy; linhas = s_.linhas; }
    const pai = (arr.itens[0].el.parentElement || document.body).getBoundingClientRect();
    const u = arr.u, r = { left: u.left + ddx, top: u.top + ddy, right: u.right + ddx, bottom: u.bottom + ddy, width: u.width, height: u.height };
    mostrarGuias(linhas, { r, p: pai.width > 0 ? pai : { left: 0, top: 0, right: innerWidth, bottom: innerHeight } });
    for (const it of arr.itens) mexerEl(it.el, { dx: it.dx + ddx, dy: it.dy + ddy, arrasto: true });
    desenharAlcas();
  }, true);
  window.addEventListener('pointerup', (e) => { if (bloquear(e)) { if (arr && arr.mexeu) enviarSel(); arr = null; mostrarGuias([]); } }, true);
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
  // Testar um mapa sem salvar: o jogo registra window.EDITOR_TESTAR_MAPA(mapa, caminho) (espera até 20 s o jogo carregar).
  async function testarMapa(mapa, caminho) {
    for (let t = 0; t < 80 && typeof window.EDITOR_TESTAR_MAPA !== 'function'; t++) await new Promise((ok) => setTimeout(ok, 250));
    if (typeof window.EDITOR_TESTAR_MAPA !== 'function') { enviar({ tipo: 'erroMapa', msg: 'este jogo não sabe testar mapas (falta window.EDITOR_TESTAR_MAPA).' }); return; }
    try { await window.EDITOR_TESTAR_MAPA(mapa, caminho); enviar({ tipo: 'mapaTestado' }); } catch (err) { enviar({ tipo: 'erroMapa', msg: String(err && err.message || err) }); }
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
    if (m.tipo === 'config') { tela = m.tela; dados = m.dados || {}; aplicar(); enviar({ tipo: 'pronto', fontes: [...new Set([...(document.fonts || [])].map((f) => f.family.replace(/["']/g, '')))] }); if (telasJogo) enviar({ tipo: 'telas', nomes: Object.keys(telasJogo) }); }
    else if (m.tipo === 'telas') enviar({ tipo: 'telas', nomes: Object.keys(telasJogo || {}) });
    else if (m.tipo === 'abrirTela') abrirTela(m.nome);
    else if (m.tipo === 'revelar') revelar(m.seletor);
    else if (m.tipo === 'arquivo') trocarArquivo(m.caminho, m.url);
    else if (m.tipo === 'testarMapa') testarMapa(m.mapa, m.caminho);
    else if (m.tipo === 'listarTextos') {
      const itens = [];
      for (const el of document.body.querySelectorAll('*')) {
        if (el.children.length || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName) || el.closest('#ponteAlcas, #ponteGuias')) continue;
        const rr = el.getBoundingClientRect(); if (rr.width < 1 || rr.height < 1 || getComputedStyle(el).visibility === 'hidden') continue; // só o que aparece nesta tela
        const txt = ((ORIG in el ? el[ORIG] : el.textContent) || '').trim();
        if (!txt || txt.length > 300 || /^[\d\s.,:%/+×x−-]+$/.test(txt)) continue; // números mudam no jogo
        itens.push({ seletor: seletorDe(el), texto: txt, nome: nomeDe(el) });
      }
      enviar({ tipo: 'textos', itens, pedido: m.pedido });
    }
    else if (m.tipo === 'exportarVila') (async () => {
      for (let t = 0; t < 80 && typeof window.EDITOR_EXPORTAR_VILA !== 'function'; t++) await new Promise((ok) => setTimeout(ok, 250));
      if (typeof window.EDITOR_EXPORTAR_VILA !== 'function') { enviar({ tipo: 'erroMapa', msg: 'este jogo não exporta a vila (falta window.EDITOR_EXPORTAR_VILA).' }); return; }
      try { enviar({ tipo: 'vilaExportada', mapa: JSON.parse(JSON.stringify(window.EDITOR_EXPORTAR_VILA())) }); } catch (err) { enviar({ tipo: 'erroMapa', msg: String(err && err.message || err) }); }
    })();
    else if (m.tipo === 'dados') { dados = m.dados || {}; aplicar(); if (sel && document.contains(sel.el)) { marcarSel(); enviarSel(); } }
    else if (m.tipo === 'editar') { congelar(!!m.ligado); if (!m.ligado) { escolher(null); if (mira) mira.removeAttribute('data-ponte-mira'); } else mandarArvore(); }
    else if (m.tipo === 'mexer') mexer(m.props || {});
    else if (m.tipo === 'alinhar') alinhar(m.modo);
    else if (m.tipo === 'ancorar') ancorar(m.p);
    else if (m.tipo === 'tocarAnim') { const q = ANIMS[m.nome]; if (q && sel) sel.el.animate(q, { duration: m.qual === 'toque' ? 200 : 300, easing: 'ease-out' }); }
    else if (m.tipo === 'moverGrupo') moverGrupo(m.dx || 0, m.dy || 0);
    else if (m.tipo === 'pai') { const p = sel && sel.el.parentElement; if (p && p.tagName !== 'BODY') escolher(p); }
    else if (m.tipo === 'escolher') { let el = null; try { el = m.seletor && document.querySelector(m.seletor); } catch { /* inválido */ } escolher(el, !!m.somar); }
    else if (m.tipo === 'ver') { ver = m.estado || ''; if (sel) escolher(sel.el); }
    else if (m.tipo === 'arvore') mandarArvore();
    else if (m.tipo === 'soltar') escolher(null);
  });
  if (window.parent !== window) enviar({ tipo: 'ola' });
})();
