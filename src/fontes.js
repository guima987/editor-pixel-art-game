// De onde o editor lê e onde grava os arquivos do jogo:
//  - um repositório do GitHub (ler funciona em repositório público sem token; gravar precisa de token, e cada
//    gravação vira um commit no ramo escolhido);
//  - uma pasta do computador (Chrome/Edge no computador: File System Access API).
// Cada fonte tem: nome, podeGravar, listar() → [{ caminho, tamanho }], ler(caminho) → Uint8Array,
// gravar(caminho, Uint8Array | string, mensagem).

const API = 'https://api.github.com';
const utf8 = (t) => new TextEncoder().encode(t);
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const caminhoUrl = (c) => c.split('/').map(encodeURIComponent).join('/');

export function fonteGitHub({ dono, repo, ramo = '', token = '' }) {
  const cab = (accept = 'application/vnd.github+json') => ({ Accept: accept, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'X-GitHub-Api-Version': '2022-11-28' });
  const shas = new Map(); // caminho -> sha do arquivo (para gravar por cima)
  const erro = async (r, oque) => {
    let msg = ''; try { msg = (await r.json()).message || ''; } catch { /* sem corpo */ }
    if (r.status === 401) return new Error('Token recusado pelo GitHub (confira se ele ainda vale).');
    if (r.status === 403 && /rate limit/i.test(msg)) return new Error('Limite de leituras do GitHub sem token: coloque um token.');
    if (r.status === 404) return new Error(`${oque}: não encontrado (repositório privado sem token, nome ou ramo errado).`);
    return new Error(`${oque}: ${r.status} ${msg}`);
  };
  const fonte = {
    tipo: 'github', nome: `${dono}/${repo}`, podeGravar: !!token, dono, repo, ramo,
    async listar() {
      if (!ramo) { // sem ramo: o padrão do repositório
        const r = await fetch(`${API}/repos/${dono}/${repo}`, { headers: cab() });
        if (!r.ok) throw await erro(r, 'Abrir o repositório');
        ramo = (await r.json()).default_branch || 'main';
      }
      fonte.ramo = ramo; fonte.nome = `${dono}/${repo} (${ramo})`;
      const r = await fetch(`${API}/repos/${dono}/${repo}/git/trees/${encodeURIComponent(ramo)}?recursive=1`, { headers: cab() });
      if (!r.ok) throw await erro(r, 'Listar o repositório');
      const j = await r.json();
      shas.clear();
      const out = [];
      for (const t of j.tree || []) if (t.type === 'blob') { shas.set(t.path, t.sha); out.push({ caminho: t.path, tamanho: t.size || 0 }); }
      return out;
    },
    async ler(caminho) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}?ref=${encodeURIComponent(ramo)}`, { headers: cab('application/vnd.github.raw') });
      if (!r.ok) throw await erro(r, caminho);
      return new Uint8Array(await r.arrayBuffer());
    },
    async gravar(caminho, dados, mensagem) {
      if (!token) throw new Error('Para gravar no GitHub, coloque um token (aba Projeto).');
      const bytes = typeof dados === 'string' ? utf8(dados) : dados;
      let sha = shas.get(caminho);
      if (!sha) { // arquivo novo ou lista antiga: pergunta o sha atual
        const r = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}?ref=${encodeURIComponent(ramo)}`, { headers: cab() });
        if (r.ok) sha = (await r.json()).sha;
      }
      const corpo = { message: mensagem || `Editor: ${caminho}`, content: base64(bytes), branch: ramo, ...(sha ? { sha } : {}) };
      const r = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}`, { method: 'PUT', headers: { ...cab(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      if (!r.ok) throw await erro(r, `Gravar ${caminho}`);
      const j = await r.json();
      if (j.content?.sha) shas.set(caminho, j.content.sha);
      return j.commit?.html_url || '';
    },
    async apagar(caminho, mensagem) {
      if (!token) throw new Error('Para apagar no GitHub, coloque um token (aba Projeto).');
      let sha = shas.get(caminho);
      if (!sha) { const r0 = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}?ref=${encodeURIComponent(ramo)}`, { headers: cab() }); if (r0.ok) sha = (await r0.json()).sha; }
      const r = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}`, { method: 'DELETE', headers: { ...cab(), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: mensagem || `Editor: apagar ${caminho}`, sha, branch: ramo }) });
      if (!r.ok) throw await erro(r, `Apagar ${caminho}`);
      shas.delete(caminho);
    },
    // Vários arquivos num commit só (API de dados do Git): [{ caminho, dados: Uint8Array | string }].
    async gravarVarios(itens, mensagem) {
      if (!token) throw new Error('Para gravar no GitHub, coloque um token (aba Projeto).');
      const j = async (r, oque) => { if (!r.ok) throw await erro(r, oque); return r.json(); };
      const h = { ...cab(), 'Content-Type': 'application/json' }, base = `${API}/repos/${dono}/${repo}/git`;
      const ref = await j(await fetch(`${base}/ref/heads/${encodeURIComponent(ramo)}`, { headers: cab() }), 'Ler o ramo');
      const pai = await j(await fetch(`${base}/commits/${ref.object.sha}`, { headers: cab() }), 'Ler o último commit');
      const arvore = [];
      for (const it of itens) {
        const bytes = typeof it.dados === 'string' ? utf8(it.dados) : it.dados;
        const blob = await j(await fetch(`${base}/blobs`, { method: 'POST', headers: h, body: JSON.stringify({ content: base64(bytes), encoding: 'base64' }) }), `Enviar ${it.caminho}`);
        arvore.push({ path: it.caminho, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const nova = await j(await fetch(`${base}/trees`, { method: 'POST', headers: h, body: JSON.stringify({ base_tree: pai.tree.sha, tree: arvore }) }), 'Montar a árvore');
      const commit = await j(await fetch(`${base}/commits`, { method: 'POST', headers: h, body: JSON.stringify({ message: mensagem, tree: nova.sha, parents: [ref.object.sha] }) }), 'Criar o commit');
      await j(await fetch(`${base}/refs/heads/${encodeURIComponent(ramo)}`, { method: 'PATCH', headers: h, body: JSON.stringify({ sha: commit.sha }) }), 'Atualizar o ramo');
      for (const a of arvore) shas.set(a.path, a.sha);
      return commit.html_url || '';
    },
    // Gravações de um arquivo (mais nova primeiro): [{ sha, data, msg }].
    async historico(caminho) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/commits?path=${encodeURIComponent(caminho)}&sha=${encodeURIComponent(ramo)}&per_page=40`, { headers: cab() });
      if (!r.ok) throw await erro(r, 'Ver as versões');
      return (await r.json()).map((c) => ({ sha: c.sha, data: c.commit?.committer?.date || c.commit?.author?.date, msg: c.commit?.message || '' }));
    },
    // O arquivo como estava numa gravação.
    async lerEm(caminho, sha) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/contents/${caminhoUrl(caminho)}?ref=${encodeURIComponent(sha)}`, { headers: cab('application/vnd.github.raw') });
      if (!r.ok) throw await erro(r, caminho);
      return new Uint8Array(await r.arrayBuffer());
    },
    // Últimas gravações do projeto (mais nova primeiro): [{ sha, data, msg }].
    async recentes(n = 30) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/commits?sha=${encodeURIComponent(ramo)}&per_page=${n}`, { headers: cab() });
      if (!r.ok) throw await erro(r, 'Ver as gravações');
      return (await r.json()).map((c) => ({ sha: c.sha, data: c.commit?.committer?.date || c.commit?.author?.date, msg: c.commit?.message || '' }));
    },
    // Arquivos de uma gravação e a gravação de antes: { pai, arquivos: [{ caminho, status }] }.
    async arquivosDe(sha) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/commits/${sha}`, { headers: cab() });
      if (!r.ok) throw await erro(r, 'Ver a gravação');
      const j = await r.json();
      return { pai: j.parents?.[0]?.sha || null, arquivos: (j.files || []).map((f) => ({ caminho: f.filename, status: f.status })) };
    },
    // Último commit que mexeu num arquivo: { sha, data } (para saber quando o jogo foi gerado de novo).
    async ultimoCommit(caminho) {
      const r = await fetch(`${API}/repos/${dono}/${repo}/commits?path=${encodeURIComponent(caminho)}&sha=${encodeURIComponent(ramo)}&per_page=1`, { headers: cab() });
      if (!r.ok) throw await erro(r, 'Ver commits');
      const j = await r.json();
      return j[0] ? { sha: j[0].sha, data: j[0].commit?.committer?.date } : null;
    },
  };
  return fonte;
}

export async function fontePasta(dir) {
  dir ||= await window.showDirectoryPicker({ mode: 'readwrite' });
  const pegarArquivo = async (caminho, criar = false) => {
    const partes = caminho.split('/'); let d = dir;
    for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: criar });
    return d.getFileHandle(partes.at(-1), { create: criar });
  };
  return {
    tipo: 'pasta', nome: `pasta "${dir.name}"`, podeGravar: true, dir,
    async listar() {
      const out = [];
      async function andar(d, pre) {
        for await (const [nome, h] of d.entries()) {
          if (nome.startsWith('.') || nome === 'node_modules') continue;
          if (h.kind === 'directory') await andar(h, pre + nome + '/');
          else out.push({ caminho: pre + nome, tamanho: 0 });
        }
      }
      await andar(dir, '');
      return out;
    },
    async ler(caminho) { const f = await (await pegarArquivo(caminho)).getFile(); return new Uint8Array(await f.arrayBuffer()); },
    async gravar(caminho, dados) {
      const h = await pegarArquivo(caminho, true), w = await h.createWritable();
      await w.write(typeof dados === 'string' ? utf8(dados) : dados); await w.close();
      return '';
    },
    async gravarVarios(itens) { for (const it of itens) await this.gravar(it.caminho, it.dados); return ''; },
    async apagar(caminho) {
      const partes = caminho.split('/'); let d = dir;
      for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p);
      await d.removeEntry(partes.at(-1));
    },
  };
}

// Projeto: a fonte, a lista de arquivos e a configuração do jogo (editor.json na raiz, opcional).
//   { "nome": "Meu jogo",
//     "jogo": "dist/jogo.html"   (arquivo de página única no projeto) ou "https://…" (jogo publicado com a ponte),
//     "artes": ["assets/"],      (pastas com as artes; vazio = o projeto todo)
//     "pacote": ["pacote/"],     (pastas do pacote de artes inteiro, usado ou não no jogo)
//     "categorias": { "Inimigos": ["enemies"] },  (abas da lista de artes, por palavra no caminho)
//     "interface": "editor/interface.json",
//     "paineis": ["assets/ui/"], (pastas com painéis para a interface; vazio = as artes)
//     "dados": ["data/"],        (pastas com os .json de nomes, textos e números; vazio = o projeto todo)
//     "mapas": ["mapas/"],       (pastas dos mapas; padrão: mapas/)
//     "ladrilho": 16, "fundoMapa": "#4f8a3b", (tamanho da célula e cor de fundo dos mapas novos)
//     "grades": { "agua": "#3d7fd1" },          (terrenos que os mapas novos já trazem)
//     "propsMapa": { "tipo": "batalha" },       (propriedades que os mapas novos já trazem)
//     "biblioteca": "editor/biblioteca.json",   (peças com nome e marcadores do jogo, para a aba Mapas)
//     "publicacao": { "arquivo": "dist/jogo.html", "ignorar": ["editor/notas-artes.json"] } }
//        (o arquivo que uma automação do repositório gera de novo a cada gravação: o editor avisa quando ficou pronto)
export async function abrirProjeto(fonte) {
  const arquivos = await fonte.listar();
  let cfg = {};
  if (arquivos.some((a) => a.caminho === 'editor.json')) {
    try { cfg = JSON.parse(new TextDecoder().decode(await fonte.ler('editor.json'))); } catch (e) { throw new Error('editor.json com erro: ' + e.message); }
  }
  const lista = (v, padrao) => {
    const l = Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : padrao;
    return l && l.length ? l.map((p) => String(p).trim().replace(/^\.?\/+/, '')).map((p) => (p && !p.endsWith('/') ? p + '/' : p)) : padrao;
  };
  const projeto = {
    fonte, arquivos, cfg,
    nome: cfg.nome || fonte.nome,
    artes: lista(cfg.artes, ['']),
    paineis: lista(cfg.paineis, null) || null,
    jogo: cfg.jogo || '',
    interface: cfg.interface || 'editor/interface.json',
    dados: lista(cfg.dados, ['']),
    mapas: lista(cfg.mapas, ['mapas/']),
    pacote: lista(cfg.pacote, []),
    categorias: cfg.categorias && typeof cfg.categorias === 'object' ? cfg.categorias : null,
  };
  projeto.paineis ||= projeto.artes;
  // Artes do jogo (pastas `artes`) e do pacote de artes (pastas `pacote`: o pacote inteiro, usado ou não no jogo).
  const png = (a) => /\.png$/i.test(a.caminho);
  projeto.doPacote = (c) => projeto.pacote.some((p) => c.startsWith(p));
  projeto.imagensDoJogo = () => projeto.arquivos.filter((a) => png(a) && !projeto.doPacote(a.caminho) && projeto.artes.some((p) => a.caminho.startsWith(p)));
  projeto.imagensDoPacote = () => projeto.arquivos.filter((a) => png(a) && projeto.doPacote(a.caminho));
  projeto.imagens = () => projeto.arquivos.filter((a) => png(a) && (projeto.doPacote(a.caminho) || projeto.artes.some((p) => a.caminho.startsWith(p))));
  // Categoria de uma arte: a primeira de `categorias` ({ "Inimigos": ["enemies", "goblin"] }) com uma palavra no caminho;
  // sem `categorias`, a primeira pasta.
  projeto.categoriaDe = (c) => {
    const lc = c.toLowerCase();
    if (projeto.categorias) {
      for (const [nome, palavras] of Object.entries(projeto.categorias)) if ([].concat(palavras).some((w) => lc.includes(String(w).toLowerCase()))) return nome;
      return 'Outras';
    }
    const raiz = [...projeto.pacote, ...projeto.artes].filter((p) => c.startsWith(p)).sort((a, b) => b.length - a.length)[0] || '';
    const resto = c.slice(raiz.length).split('/');
    return resto.length > 1 ? resto[0] : 'Outras';
  };
  projeto.recarregar = async () => { projeto.arquivos = await fonte.listar(); };
  return projeto;
}
