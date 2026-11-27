// Pequenas ferramentas usadas em todo o editor.
export const $ = (id) => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const temCtrl = (e) => e.ctrlKey || e.metaKey;
export function canvasDe(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
// Miniatura de uma região de uma imagem, cabendo em `lado` px (escala inteira quando cabe).
export function miniatura(im, sx, sy, w, h, lado = 48) {
  const [c, g] = canvasDe(lado, lado), z = Math.min(lado / w, lado / h), e = z >= 1 ? Math.floor(z) : z;
  g.imageSmoothingEnabled = e < 1;
  g.drawImage(im, sx, sy, w, h, Math.round((lado - w * e) / 2), Math.round((lado - h * e) / 2), w * e, h * e);
  return c;
}
// Arquivos gravados nesta sessão (caminho no projeto -> data URL), para o jogo de teste usar a versão nova.
export const alterados = new Map();
// Imagem de um arquivo do projeto: a versão salva nesta sessão, se houver (o GitHub demora a mostrar a nova).
export function imagemDoProjeto(projeto, c) {
  if (alterados.has(c)) return new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error('imagem inválida')); im.src = alterados.get(c); });
  return projeto.fonte.ler(c).then((b) => imagemDeBytes(b));
}
let toastT = 0;
export function toast(txt) { const el = $('toast'); el.textContent = txt; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3200); }
export const estado = (txt) => { $('estado').textContent = txt; };
// Imagem a partir dos bytes de um arquivo (PNG).
export function imagemDeBytes(bytes, tipo = 'image/png') {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  return new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error('imagem inválida')); im.src = url; });
}
export const dataUrlDeBytes = (bytes, tipo = 'image/png') => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob([bytes], { type: tipo })); });
export const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Janelas de pergunta dentro da página (prompt/confirm do navegador não funcionam em todo lugar, ex.: dentro de iframes).
// perguntar(texto, padrao) -> texto digitado ou null; confirmar(texto, {sim, perigo}) -> true/false.
function janela(texto, { campo = false, padrao = '', sim = 'OK', perigo = false } = {}) {
  return new Promise((ok) => {
    const fundo = document.createElement('div'); fundo.className = 'modal'; fundo.style.zIndex = 60;
    fundo.innerHTML = `<div class="caixa" style="width:min(520px,100%)" role="${campo ? 'dialog' : 'alertdialog'}" aria-modal="true">
      <div class="grupo" style="padding:14px 14px 10px"><p style="margin:0 0 8px;white-space:pre-wrap">${escHtml(texto)}</p>${campo ? '<input style="width:100%" spellcheck="false">' : ''}</div>
      <div class="pe"><span style="flex:1"></span><button data-r="nao">Cancelar</button><button data-r="sim" class="${perigo ? 'perigo' : 'primario'}">${escHtml(sim)}</button></div></div>`;
    const inp = fundo.querySelector('input'), antes = document.activeElement;
    const fim = (r) => { fundo.remove(); document.removeEventListener('keydown', tecla, true); antes?.focus?.(); ok(campo ? (r ? inp.value : null) : r); };
    const tecla = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(false); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); fim(true); }
      else e.stopPropagation();
    };
    fundo.querySelector('[data-r=nao]').onclick = () => fim(false);
    fundo.querySelector('[data-r=sim]').onclick = () => fim(true);
    fundo.onpointerdown = (e) => { if (e.target === fundo) fim(false); };
    document.addEventListener('keydown', tecla, true);
    document.body.append(fundo);
    if (inp) { inp.value = padrao ?? ''; inp.focus(); inp.select(); } else fundo.querySelector('[data-r=sim]').focus();
  });
}
export const perguntar = (texto, padrao = '') => janela(texto, { campo: true, padrao });
export const confirmar = (texto, op = {}) => janela(texto, op);
// Diferenças entre dois valores JSON: [{ caminho: 'retrato.#botao.texto', antes, depois }] (até `max`).
export function diferencasJson(a, b, max = 200) {
  const out = [];
  const ir = (x, y, cam) => {
    if (out.length >= max) return;
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) ir(x[k], y[k], cam ? `${cam}.${k}` : k);
      return;
    }
    out.push({ caminho: cam || '(tudo)', antes: x, depois: y });
  };
  ir(a, b, '');
  return out;
}
// Janela simples com um título, um texto e um HTML (lista, imagens…); fecha no botão, no Esc ou fora.
export function janelaInfo(titulo, html, largura = 640) {
  const fundo = document.createElement('div'); fundo.className = 'modal'; fundo.style.zIndex = 55;
  fundo.innerHTML = `<div class="caixa" style="width:min(${largura}px,100%);max-height:90vh" role="dialog" aria-modal="true">
    <div class="cab"><b>${escHtml(titulo)}</b><span style="flex:1"></span><button data-f title="Fechar (Esc)">✕</button></div>
    <div class="grupo" style="padding:12px;overflow:auto">${html}</div></div>`;
  const fim = () => { fundo.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(); } };
  fundo.querySelector('[data-f]').onclick = fim;
  fundo.onpointerdown = (e) => { if (e.target === fundo) fim(); };
  document.addEventListener('keydown', tecla, true); document.body.append(fundo);
  return { fundo, fechar: fim };
}
export const resumoValor = (v) => v === undefined ? '—' : typeof v === 'string' ? `“${v.length > 60 ? v.slice(0, 60) + '…' : v}”` : JSON.stringify(v)?.slice(0, 80);
