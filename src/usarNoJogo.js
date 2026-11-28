// “Usar no jogo”: põe uma arte (do pacote ou do jogo) dentro do jogo, sem mexer em código.
// - Inimigo novo: a arte de uma folha de sprites com a força e o jeito de lutar de um inimigo que já existe;
//   depois é só pôr nos mapas com a ferramenta Marcador.
// - Decoração: um recorte da imagem à venda na loja da vila (aba Decoração).
// Tudo fica em editor/novos.json (ou o caminho de "novos" no editor.json); o jogo lê esse arquivo.
import { $, toast, escHtml, canvasDe, imagemDoProjeto, alterados, dataUrlDeBytes, confirmar } from './util.js';

export const caminhoNovos = (projeto) => projeto?.cfg?.novos || 'editor/novos.json';
// Os novos do projeto aberto (para o teste no jogo e os marcadores dos mapas).
export const NOVOS = { dados: null };

export async function lerNovos(projeto) {
  NOVOS.dados = null;
  const c = caminhoNovos(projeto);
  if (!projeto.arquivos.some((a) => a.caminho === c)) return null;
  try { NOVOS.dados = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c))); } catch { NOVOS.dados = null; }
  await prepararImagens(projeto);
  window.dispatchEvent(new CustomEvent('novos-mudaram'));
  return NOVOS.dados;
}
// As imagens dos novos vão junto quando o editor abre o jogo para testar (mesmo antes de o jogo ser montado de novo).
async function prepararImagens(projeto) {
  for (const n of [...(NOVOS.dados?.inimigos || []), ...(NOVOS.dados?.decoracoes || [])]) {
    if (!n.folha || alterados.has(n.folha)) continue;
    try { alterados.set(n.folha, await dataUrlDeBytes(await projeto.fonte.ler(n.folha))); } catch { /* imagem que sumiu */ }
  }
}

const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'novo';

// Tamanho do quadro de uma folha (pela distância entre os desenhos da primeira linha) e quantos quadros cada linha tem.
function analisar(im) {
  const W = im.width, H = im.height, [, g] = canvasDe(W, H); g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, W, H).data, cheio = (x, y) => px[(y * W + x) * 4 + 3] > 8;
  let y0 = 0; const linhaTem = (y) => { for (let x = 0; x < W; x++) if (cheio(x, y)) return true; return false; };
  while (y0 < H && !linhaTem(y0)) y0++;
  let y1 = y0; while (y1 < H && linhaTem(y1)) y1++;
  const inicios = []; let dentro = false;
  for (let x = 0; x <= W; x++) { let oc = false; if (x < W) for (let y = y0; y < y1 && !oc; y++) oc = cheio(x, y); if (oc && !dentro) inicios.push(x); dentro = oc; }
  const passo = inicios.length >= 2 ? inicios[1] - inicios[0] : W;
  const S = [16, 24, 32, 48, 64, 80, 96, 128, 192].filter((c) => W % c === 0).sort((a, b) => Math.abs(a - passo) - Math.abs(b - passo))[0] || W;
  const qh = H % S === 0 ? S : y1 - y0 + 4;
  const tem = (cx, cy) => { for (let y = cy; y < Math.min(H, cy + qh); y++) for (let x = cx; x < Math.min(W, cx + S); x++) if (cheio(x, y)) return true; return false; };
  const porLinha = [];
  for (let l = 0; l * qh < H; l++) { let n = 0; for (let c = 0; c * S < W; c++) if (tem(c * S, l * qh)) n = c + 1; porLinha.push(n); }
  // Pé: a última linha com desenho no primeiro quadro.
  let pe = qh; while (pe > 1 && ![...Array(S).keys()].some((x) => cheio(x, pe - 1))) pe--;
  // Primeiro desenho (para a decoração): a caixa do que tem no primeiro quadro.
  let bx0 = S, by0 = qh, bx1 = 0, by1 = 0;
  for (let y = 0; y < Math.min(H, qh); y++) for (let x = 0; x < Math.min(W, S); x++) if (cheio(x, y)) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x + 1); by1 = Math.max(by1, y + 1); }
  return { w: S, h: qh, porLinha, pe, folha: W / S >= 2 && porLinha.length >= 2, caixa: bx1 > bx0 ? [bx0, by0, bx1 - bx0, by1 - by0] : [0, 0, W, H] };
}

export async function abrirUsarNoJogo(projeto, caminho, bases) {
  if (!projeto) return;
  if (!bases) { // os inimigos que o jogo já tem (biblioteca dos mapas)
    bases = [];
    const b = projeto.cfg.biblioteca;
    if (b && projeto.arquivos.some((a) => a.caminho === b)) { try { bases = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(b))).marcadores || []; } catch { /* sem biblioteca */ } }
    const novos = new Set((NOVOS.dados?.inimigos || []).map((x) => x.id));
    bases = bases.filter((m) => !novos.has(m.tipo));
    if (!bases.length) { toast('O jogo não tem uma lista de inimigos (biblioteca no editor.json); só dá para pôr decorações.'); }
  }
  if (!projeto.fonte.podeGravar) { toast('Para pôr artes no jogo, abra o projeto com um token (aba Projeto).'); return; }
  let im; try { im = await imagemDoProjeto(projeto, caminho); } catch (e) { toast('Não deu para abrir a arte: ' + e.message); return; }
  const an = analisar(im), nomeArq = caminho.split('/').pop().replace(/\.png$/i, '').replace(/_/g, ' ');
  const dir = an.porLinha.length >= 9, L = (l) => ({ linha: l, n: an.porLinha[l] || 1 });
  const fundo = document.createElement('div'); fundo.className = 'modal'; fundo.style.zIndex = 45;
  const opcoesBase = bases.map((b) => `<option value="${escHtml(b.tipo)}">${escHtml(b.nome || b.tipo)}</option>`).join('');
  fundo.innerHTML = `<div class="caixa" style="width:min(900px,100%);max-height:94vh" role="dialog" aria-label="Usar no jogo">
    <div class="cab"><b>➕ Usar no jogo: ${escHtml(caminho.split('/').pop())}</b><span style="flex:1"></span><button data-f title="Fechar sem salvar (Esc)">✕</button></div>
    <div class="unj">
      <div class="unj-form">
        <div class="abas-artes" role="tablist"><button data-t="inimigo" title="Inimigo novo: esta folha de sprites luta nas batalhas, com a força de um inimigo que já existe">⚔ Inimigo</button><button data-t="decoracao" title="Decoração: um recorte desta imagem à venda na loja da vila">🌳 Decoração</button></div>
        <label>Nome no jogo <input data-c="nome" value="${escHtml(nomeArq)}" title="Como aparece no livro de batalhas e na loja"></label>
        <div data-p="inimigo">
          <label>Luta como <select data-c="base" title="O inimigo novo copia a vida, a força, a velocidade e o jeito de lutar deste (alcance, voar, explodir…)">${opcoesBase}</select></label>
          <div class="linha"><label>Vida × <input data-c="vida" type="number" step="0.1" min="0.1" value="1" class="num" title="Multiplica a vida do inimigo base (1 = igual)"></label><label>Força × <input data-c="forca" type="number" step="0.1" min="0" value="1" class="num" title="Multiplica o dano do inimigo base"></label><label>Ouro <input data-c="ouro" type="number" min="0" value="" placeholder="igual" class="num" title="Ouro que dá ao morrer (vazio = igual ao base)"></label></div>
          <h4>Folha de sprites</h4>
          <div class="linha"><label>Quadro <input data-c="qw" type="number" min="4" value="${an.w}" class="num" title="Largura de cada quadro">×<input data-c="qh" type="number" min="4" value="${an.h}" class="num" title="Altura de cada quadro"></label><label>Pé <input data-c="pe" type="number" min="1" value="${an.pe}" class="num" title="Altura do pé dentro do quadro (onde o boneco pisa)"></label><label>Tamanho <input data-c="escala" type="number" step="0.1" min="0.3" value="1" class="num" title="Maior ou menor na batalha (1 = normal)"></label></div>
          <label class="linha dica"><input type="checkbox" data-c="direcoes" ${dir ? 'checked' : ''}> Cada animação tem 3 linhas (de frente, de lado e de costas)</label>
          <table class="tabela-dif unj-anims"><tr><th>Animação</th><th>Linha</th><th>Quadros</th></tr>
            ${[['parado', 'Parado', L(0)], ['andando', 'Andando', L(dir ? 3 : 1)], ['ataque', 'Ataque', L(dir ? 6 : 2)], ['queda', 'Queda', L(dir ? 9 : 3)]].map(([k, t, v]) => `<tr><td><label><input type="checkbox" data-usa="${k}" ${k === 'parado' || v.n > 1 ? 'checked' : ''}> ${t}</label></td><td><input data-l="${k}" type="number" min="0" value="${v.linha}" class="num"></td><td><input data-n="${k}" type="number" min="1" value="${v.n}" class="num"></td></tr>`).join('')}</table>
          <p class="dica">A linha conta de cima para baixo, começando em 0. Clique numa animação para ver na prévia. Depois de salvar, ponha o inimigo nos mapas de batalha com a ferramenta <b>Marcador</b>.</p>
        </div>
        <div data-p="decoracao" hidden>
          <div class="linha"><label>Recorte x <input data-c="dx" type="number" min="0" value="${an.caixa[0]}" class="num"></label><label>y <input data-c="dy" type="number" min="0" value="${an.caixa[1]}" class="num"></label><label>larg. <input data-c="dw" type="number" min="1" value="${an.caixa[2]}" class="num"></label><label>alt. <input data-c="dh" type="number" min="1" value="${an.caixa[3]}" class="num"></label></div>
          <div class="linha"><button data-tudo title="Usar a imagem inteira">Imagem inteira</button><label>Quadros <input data-c="dn" type="number" min="1" value="1" class="num" title="Se for animada: quantos quadros lado a lado (da largura acima)"></label><label>fps <input data-c="dfps" type="number" min="1" value="8" class="num"></label></div>
          <div class="linha"><label>Preço <input data-c="preco" type="number" min="0" value="20" class="num" title="Quanto custa na loja (ouro)"></label></div>
          <label>Descrição <input data-c="desc" value="Enfeite." title="Texto da carta na loja"></label>
        </div>
      </div>
      <div class="unj-previa"><canvas width="220" height="220"></canvas><span class="dica" data-info></span><div class="unj-ja"></div></div>
    </div>
    <div class="pe"><span class="dica" data-aviso></span><span style="flex:1"></span><button data-f>Cancelar</button><button class="primario" data-salvar title="Grava em editor/novos.json; o jogo é montado de novo em 1 ou 2 minutos">Salvar no jogo</button></div></div>`;
  document.body.append(fundo);
  const q = (s) => fundo.querySelector(s), c = (k) => q(`[data-c="${k}"]`);
  let tipo = an.folha ? 'inimigo' : 'decoracao', animVer = 'parado';
  const trocarTipo = (t) => { tipo = t; fundo.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('ativo', b.dataset.t === t)); q('[data-p="inimigo"]').hidden = t !== 'inimigo'; q('[data-p="decoracao"]').hidden = t !== 'decoracao'; };
  fundo.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => trocarTipo(b.dataset.t));
  trocarTipo(tipo);
  q('[data-tudo]').onclick = () => { c('dx').value = 0; c('dy').value = 0; c('dw').value = im.width; c('dh').value = im.height; };
  fundo.querySelectorAll('.unj-anims tr').forEach((tr) => { const k = tr.querySelector('[data-l]')?.dataset.l; if (k) tr.onclick = () => { animVer = k; }; });
  const num = (k, p = 0) => { const v = parseFloat(c(k).value); return Number.isFinite(v) ? v : p; };
  const dados = () => {
    const nome = c('nome').value.trim() || nomeArq, id = slug(nome);
    if (tipo === 'decoracao') return { id, nome, folha: caminho, x: num('dx'), y: num('dy'), w: num('dw', 16), h: num('dh', 16), n: Math.max(1, num('dn', 1)), fps: num('dfps', 8), preco: num('preco', 20), desc: c('desc').value.trim() || 'Enfeite.' };
    const anim = {};
    for (const k of ['parado', 'andando', 'ataque', 'queda']) if (q(`[data-usa="${k}"]`).checked) anim[k] = { linha: +q(`[data-l="${k}"]`).value || 0, n: Math.max(1, +q(`[data-n="${k}"]`).value || 1) };
    const o = { id, nome, base: c('base').value, folha: caminho, quadro: { w: num('qw', 32), h: num('qh', 32), pe: num('pe', 28) }, direcoes: c('direcoes').checked, anim, escala: num('escala', 1), vida: num('vida', 1), forca: num('forca', 1) };
    if (c('ouro').value !== '') o.ouro = num('ouro');
    return o;
  };
  // Prévia: a animação escolhida (de lado), ou o recorte da decoração.
  const cv = q('canvas'), g = cv.getContext('2d'); g.imageSmoothingEnabled = false; let quadro = 0, vivo = true;
  const desenhar = () => {
    if (!vivo) return;
    const d = dados(); g.clearRect(0, 0, cv.width, cv.height);
    let sx, sy, w, h, n, info;
    if (tipo === 'inimigo') {
      const a = d.anim[animVer] || d.anim.parado || { linha: 0, n: 1 }, lin = a.linha + (d.direcoes && animVer !== 'queda' ? 1 : 0);
      w = d.quadro.w; h = d.quadro.h; n = a.n; sx = (quadro % n) * w; sy = lin * h;
      info = `${({ parado: 'Parado', andando: 'Andando', ataque: 'Ataque', queda: 'Queda' })[animVer]} · linha ${lin} · quadro ${quadro % n + 1}/${n}`;
    } else { w = d.w; h = d.h; n = d.n; sx = d.x + (quadro % n) * w; sy = d.y; info = `${w}×${h} px${n > 1 ? ` · ${n} quadros` : ''}`; }
    const z = Math.max(1, Math.floor(Math.min(200 / w, 200 / h)));
    g.drawImage(im, sx, sy, w, h, Math.round((cv.width - w * z) / 2), Math.round((cv.height - h * z) / 2), w * z, h * z);
    if (tipo === 'inimigo') { g.fillStyle = 'rgba(242,179,61,0.8)'; g.fillRect(Math.round((cv.width - w * z) / 2), Math.round((cv.height - h * z) / 2) + d.quadro.pe * z, w * z, 1); }
    q('[data-info]').textContent = info;
  };
  const t = setInterval(() => { quadro++; desenhar(); }, 140); desenhar();
  fundo.addEventListener('input', desenhar);
  // O que já foi posto no jogo (para trocar ou tirar).
  const c0 = caminhoNovos(projeto);
  const atual = async () => { try { return JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(c0))); } catch { return { inimigos: [], decoracoes: [] }; } };
  const montarJa = async () => {
    const a = NOVOS.dados || await atual(), it = [...(a.inimigos || []).map((x) => ['inimigos', '⚔', x]), ...(a.decoracoes || []).map((x) => ['decoracoes', '🌳', x])];
    const box = q('.unj-ja'); box.innerHTML = it.length ? '<h4>Já no jogo</h4>' : '';
    for (const [lista, ic, x] of it) {
      const l = document.createElement('div'); l.className = 'linha';
      const deco = lista === 'decoracoes';
      l.innerHTML = `<span style="flex:1">${ic} ${escHtml(x.nome)}${x.oculta ? ' <small class="dica">(fora da loja)</small>' : ''} <small class="dica">${escHtml(x.folha.split('/').pop())}</small></span>` +
        (deco ? `<button title="${x.oculta ? 'Voltar a vender na loja da vila' : 'Parar de vender na loja. Quem já construiu continua com ela na vila (apagar de vez estragaria os jogos salvos).'}">${x.oculta ? 'Voltar à loja' : 'Tirar da loja'}</button>`
          : '<button class="perigo" title="Tirar do jogo: os mapas que usam este inimigo ficam sem ele">Tirar</button>');
      l.querySelector('button').onclick = async () => {
        const d = await atual();
        if (deco) {
          const y = (d.decoracoes || []).find((k) => k.id === x.id); if (!y) return;
          y.oculta = !y.oculta; if (!y.oculta) delete y.oculta;
          await gravar(d, `Editor: ${y.oculta ? 'tirar da loja' : 'voltar à loja'} ${x.nome}`); montarJa(); return;
        }
        if (!await confirmar(`Tirar “${x.nome}” do jogo? Os mapas que usam este inimigo ficam sem ele.`, { sim: 'Tirar', perigo: true })) return;
        d[lista] = (d[lista] || []).filter((y) => y.id !== x.id);
        await gravar(d, `Editor: tirar ${x.nome} do jogo`); montarJa();
      };
      box.append(l);
    }
  };
  const gravar = async (d, msg) => {
    await projeto.fonte.gravar(c0, JSON.stringify(d, null, 2) + '\n', msg);
    if (!projeto.arquivos.some((a) => a.caminho === c0)) projeto.arquivos.push({ caminho: c0, tamanho: 1 });
    NOVOS.dados = d; await prepararImagens(projeto); window.dispatchEvent(new CustomEvent('novos-mudaram'));
  };
  montarJa();
  const fechar = () => { vivo = false; clearInterval(t); fundo.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
  document.addEventListener('keydown', tecla, true);
  fundo.querySelectorAll('[data-f]').forEach((b) => b.onclick = fechar);
  q('[data-salvar]').onclick = async () => {
    const novo = dados(), d = await atual(), lista = tipo === 'inimigo' ? 'inimigos' : 'decoracoes';
    d.inimigos ||= []; d.decoracoes ||= [];
    const outro = d[lista].find((x) => x.id === novo.id);
    if (outro && !await confirmar(`Já existe “${outro.nome}” no jogo. Trocar pelo novo?`, { sim: 'Trocar' })) return;
    d[lista] = [...d[lista].filter((x) => x.id !== novo.id), novo];
    q('[data-salvar]').disabled = true;
    try {
      await gravar(d, `Editor: ${novo.nome} no jogo (${tipo === 'inimigo' ? 'inimigo' : 'decoração'})`);
      toast(tipo === 'inimigo' ? `“${novo.nome}” salvo. Ponha nos mapas de batalha com a ferramenta Marcador (aba Mapas).` : `“${novo.nome}” salvo: aparece na loja da vila, aba Decoração, quando o jogo for montado de novo.`);
      fechar();
    } catch (e) { toast('Não deu para salvar: ' + e.message); q('[data-salvar]').disabled = false; }
  };
}
