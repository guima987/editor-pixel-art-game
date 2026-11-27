// Aba Dados: abre os arquivos .json do jogo (nomes, textos, preços, vida, opções…) como um formulário.
// Só muda valores; não cria nem apaga campos, para não quebrar o jogo.
import { $, toast, escHtml, confirmar } from './util.js';

let projeto = null, aberto = null; // { caminho, obj, original }

const pastasDados = () => projeto.dados;
function arquivosDados() {
  const busca = $('buscaDados').value.trim().toLowerCase();
  return projeto.arquivos
    .filter((a) => /\.json$/i.test(a.caminho) && a.caminho !== 'editor.json' && a.caminho !== projeto.interface && a.caminho !== projeto.cfg.biblioteca && a.caminho !== (projeto.cfg.notas || 'editor/notas-artes.json') && a.caminho !== (projeto.cfg.paletas || 'editor/paletas.json') && !a.caminho.startsWith('editor/camadas/') && !projeto.mapas.some((p) => a.caminho.startsWith(p)) && !/(^|\/)(package(-lock)?|tsconfig|jsconfig|manifest)\.json$/i.test(a.caminho))
    .filter((a) => pastasDados().some((p) => a.caminho.startsWith(p)))
    .filter((a) => !busca || a.caminho.toLowerCase().includes(busca));
}
function montarLista() {
  const lista = $('listaDados');
  lista.innerHTML = '';
  if (!projeto) { lista.innerHTML = '<p class="dica">Abra um projeto na aba Projeto.</p>'; return; }
  const arqs = arquivosDados();
  if (!arqs.length) { lista.innerHTML = '<p class="dica">Nenhum arquivo .json aqui. Se os dados do jogo ficam em outra pasta, diga qual em “Dados”, na aba Projeto.</p>'; return; }
  for (const a of arqs.slice(0, 500)) {
    const b = document.createElement('button'); b.textContent = a.caminho; b.classList.toggle('ativo', aberto && aberto.caminho === a.caminho);
    b.onclick = () => abrir(a.caminho); lista.append(b);
  }
}
$('buscaDados').oninput = () => montarLista();

const mudou = () => aberto && JSON.stringify(aberto.obj) !== aberto.original;
export const dadosNaoSalvos = () => !!mudou();
function atualizarBotao() { $('dadosSalvar').disabled = !mudou(); $('dadosNome').textContent = aberto ? aberto.caminho + (mudou() ? ' •' : '') : ''; }

async function abrir(caminho) {
  if (mudou() && !await confirmar('Há mudanças não salvas neste arquivo. Abrir outro mesmo assim?')) return;
  let obj;
  try { obj = JSON.parse(new TextDecoder().decode(await projeto.fonte.ler(caminho))); } catch (e) { toast(`Não deu para abrir ${caminho}: ${e.message}`); return; }
  aberto = { caminho, obj, original: JSON.stringify(obj) };
  $('filtroCampos').value = '';
  montarArvore(); montarLista(); atualizarBotao();
}

// Um campo por valor simples; objetos e listas viram grupos que abrem e fecham.
function montarArvore() {
  const raiz = $('arvoreDados');
  raiz.innerHTML = '';
  if (!aberto) return;
  let n = 0;
  function nó(pai, chave, alvo, k, caminho, fundo) {
    const v = alvo[k];
    if (v !== null && typeof v === 'object') {
      const det = document.createElement('details'); det.open = fundo < 1 || Object.keys(v).length <= 6;
      const resumo = Array.isArray(v) ? `[${v.length}]` : `{${Object.keys(v).length}}`;
      const nome = v.nome || v.name || v.titulo || v.title || v.id;
      det.innerHTML = `<summary>${escHtml(chave)} <span class="dica">${resumo}${typeof nome === 'string' ? ' · ' + escHtml(nome) : ''}</span></summary>`;
      det.dataset.busca = caminho.toLowerCase();
      for (const kk of Object.keys(v)) nó(det, kk, v, kk, `${caminho}.${kk}`, fundo + 1);
      pai.append(det); return;
    }
    if (++n > 4000) return;
    const linha = document.createElement('label'); linha.className = 'campo-dado'; linha.dataset.busca = caminho.toLowerCase();
    const rot = document.createElement('span'); rot.textContent = chave; rot.title = caminho; linha.append(rot);
    let inp;
    if (typeof v === 'boolean') { inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = v; inp.onchange = () => { alvo[k] = inp.checked; atualizarBotao(); }; }
    else if (typeof v === 'number') { inp = document.createElement('input'); inp.type = 'number'; inp.step = 'any'; inp.value = v; inp.oninput = () => { if (inp.value !== '' && Number.isFinite(+inp.value)) { alvo[k] = +inp.value; atualizarBotao(); } }; }
    else if (/^#[0-9a-f]{6}$/i.test(v || '')) { inp = document.createElement('input'); inp.type = 'color'; inp.value = v; inp.oninput = () => { alvo[k] = inp.value; atualizarBotao(); }; }
    else if (v === null) { inp = document.createElement('span'); inp.className = 'dica'; inp.textContent = 'vazio'; }
    else { inp = document.createElement('input'); inp.type = 'text'; inp.value = v; inp.oninput = () => { alvo[k] = inp.value; atualizarBotao(); }; }
    linha.append(inp); pai.append(linha);
  }
  const caixa = { r: aberto.obj };
  if (aberto.obj !== null && typeof aberto.obj === 'object') for (const k of Object.keys(aberto.obj)) nó(raiz, k, aberto.obj, k, k, 0);
  else nó(raiz, '(valor)', caixa, 'r', 'valor', 0);
  if (n > 4000) raiz.insertAdjacentHTML('afterbegin', '<p class="dica">Arquivo grande: mostrando os primeiros 4000 campos. Use o filtro.</p>');
}
$('filtroCampos').oninput = (e) => {
  const q = e.target.value.trim().toLowerCase();
  const raiz = $('arvoreDados');
  raiz.querySelectorAll('.campo-dado').forEach((el) => el.classList.toggle('escondido', !!q && !el.dataset.busca.includes(q) && !(el.querySelector('input[type=text]')?.value || '').toLowerCase().includes(q)));
  raiz.querySelectorAll('details').forEach((d) => { const algum = d.querySelector('.campo-dado:not(.escondido)'); d.classList.toggle('escondido', !!q && !algum); if (q && algum) d.open = true; });
};
$('dadosSalvar').onclick = async () => {
  if (!aberto) return;
  if (!projeto.fonte.podeGravar) { toast('Só leitura: coloque um token do GitHub na aba Projeto para gravar.'); return; }
  // Mantém o recuo do arquivo original (2 espaços é o mais comum).
  try {
    $('dadosSalvar').disabled = true;
    const bruto = new TextDecoder().decode(await projeto.fonte.ler(aberto.caminho));
    const recuo = (bruto.match(/\n( +|\t)"/) || [, '  '])[1];
    await projeto.fonte.gravar(aberto.caminho, JSON.stringify(aberto.obj, null, recuo) + (bruto.endsWith('\n') ? '\n' : ''), `Editor: dados ${aberto.caminho}`);
    aberto.original = JSON.stringify(aberto.obj);
    toast(`Salvo: ${aberto.caminho}`);
  } catch (e) { toast('Não deu para salvar: ' + e.message); }
  atualizarBotao();
};

export function definirProjetoDados(p) {
  projeto = p; aberto = null;
  $('arvoreDados').innerHTML = '<p class="vazio">Escolha um arquivo .json à esquerda: nomes, textos, números e opções do jogo aparecem aqui para editar.</p>';
  montarLista(); atualizarBotao();
}

// --- para "Salvar tudo" e para o rascunho automático
export function pendenteDados() { if (!mudou()) return null; const a = aberto, txt = JSON.stringify(a.obj, null, 2) + '\n'; return { caminho: a.caminho, dados: txt, depois: () => { a.original = JSON.stringify(a.obj); atualizarBotao(); } }; }
export const rascunhoDados = () => (mudou() ? { caminho: aberto.caminho, texto: JSON.stringify(aberto.obj) } : null);
export function restaurarDados(r) { if (!r) return; aberto = { caminho: r.caminho, obj: JSON.parse(r.texto), original: '' }; montarArvore(); montarLista(); atualizarBotao(); }
export { abrir as abrirDados };
