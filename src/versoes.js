// Versões anteriores de um arquivo do projeto (pelo histórico de commits do GitHub): lista as gravações e abre
// a escolhida no editor (sem gravar; para ela voltar a valer, é só salvar).
import { $, toast, escHtml } from './util.js';

let projeto = null;
window.addEventListener('projeto-pixel', (e) => { projeto = e.detail; });

export async function historico(caminho) {
  if (!projeto || !projeto.fonte.historico) throw new Error('Versões só existem em projetos do GitHub.');
  return projeto.fonte.historico(caminho);
}
// aoEscolher(bytes Uint8Array → texto ou imagem, quem chamou decide) recebe o conteúdo da versão.
export async function abrirVersoes(caminho, aoEscolher, binario = false) {
  const box = $('versoesLista');
  $('versoesNome').textContent = caminho; box.innerHTML = '<li class="dica">Buscando as versões…</li>'; $('modalVersoes').hidden = false;
  let lista;
  try { lista = await historico(caminho); } catch (e) { box.innerHTML = `<li class="dica">${escHtml(e.message)}</li>`; return; }
  if (!lista.length) { box.innerHTML = '<li class="dica">Nenhuma versão gravada ainda.</li>'; return; }
  box.innerHTML = '';
  lista.forEach((v, i) => {
    const li = document.createElement('li');
    const quando = v.data ? new Date(v.data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    li.innerHTML = `<b>${escHtml(quando)}</b><span>${escHtml(v.msg.split('\n')[0].slice(0, 90))}</span>${i === 0 ? '<em>atual</em>' : ''}<button>Abrir</button>`;
    li.querySelector('button').onclick = async () => {
      try {
        const bytes = await projeto.fonte.lerEm(caminho, v.sha);
        $('modalVersoes').hidden = true;
        await aoEscolher(binario ? bytes : new TextDecoder().decode(bytes), quando);
      } catch (e) { toast('Não deu para abrir essa versão: ' + e.message); }
    };
    box.append(li);
  });
}
$('versoesFechar').onclick = () => { $('modalVersoes').hidden = true; };
