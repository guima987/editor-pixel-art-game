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
