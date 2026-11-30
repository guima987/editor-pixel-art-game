"""Junta o editor inteiro num arquivo HTML só (dist/editor.html), para abrir direto no navegador sem servidor.
Uso: python3 tools/empacotar.py
Cada módulo de src/ vira um bloco com as suas exportações; os imports viram leituras desses blocos.
A ponte (ponte/ponte.js) vai junto como texto, para o editor pôr dentro do jogo."""
import json, pathlib, re

raiz = pathlib.Path(__file__).resolve().parent.parent
ORDEM = ['util', 'dicas', 'ajuda', 'usarNoJogo', 'icones', 'comandos', 'fontes', 'versoes', 'escolherImagem', 'interface', 'previa', 'pixel', 'mapas', 'dados', 'textos', 'arquivos', 'sons', 'molduras', 'app']
IMPORT = re.compile(r"^import\s+(?:\{([^}]*)\}\s+from\s+)?'\./(\w+)\.js';\n", re.M)

def renomear(nomes):
    return re.sub(r'\b(\w+)\s+as\s+(\w+)', r'\1: \2', nomes)

def modulo(nome):
    src = (raiz / 'src' / f'{nome}.js').read_text(encoding='utf8')
    usados = []
    def imp(m):
        usados.append(m.group(2))
        return f"const {{{renomear(m.group(1))}}} = M_{m.group(2)};\n" if m.group(1) else ''
    src = IMPORT.sub(imp, src)
    for u in usados:
        assert ORDEM.index(u) < ORDEM.index(nome), f'{nome} importa {u}, que vem depois'
    nomes = re.findall(r'^export\s+(?:const|let|function|async\s+function)\s+([\w$]+)', src, re.M)
    for grupo in re.findall(r'^export\s*\{([^}]*)\};?\s*$', src, re.M):
        nomes += [re.sub(r'^(\w+)\s+as\s+(\w+)$', r'\2: \1', n.strip()) for n in grupo.split(',') if n.strip()]
    src = re.sub(r'^export\s*\{[^}]*\};?\s*$', '', src, flags=re.M)
    src = re.sub(r'^export\s+', '', src, flags=re.M)
    assert not re.search(r'^\s*import\s', src, re.M), f'import que sobrou em {nome}'
    return f"const M_{nome} = (() => {{\n{src}\nreturn {{ {', '.join(nomes)} }};\n}})();\n"

ponte = (raiz / 'ponte' / 'ponte.js').read_text(encoding='utf8')
js = f"const PONTE_TEXTO = {json.dumps(ponte)};\n" + '\n'.join(modulo(n) for n in ORDEM)
# A ponte vem do texto embutido (no lugar de buscar ../ponte/ponte.js).
alvo = "const r = await fetch(new URL('../ponte/ponte.js', import.meta.url)); ponteTexto = (await r.text())"
assert alvo in js, 'mudou o jeito de ler a ponte em interface.js'
js = js.replace(alvo, "ponteTexto = PONTE_TEXTO")
assert 'import.meta' not in js
js = js.replace('</script', '<\\/script')
html = (raiz / 'index.html').read_text(encoding='utf8')
html = html.replace('<script type="module" src="src/app.js"></script>', f'<script type="module">\n{js}</script>')
assert 'src/app.js' not in html
(raiz / 'dist').mkdir(exist_ok=True)
(raiz / 'dist' / 'editor.html').write_text(html, encoding='utf8')
print(len(html), 'bytes')

# Uma cópia do editor para cada jogo de jogos.json: já presa ao repositório do jogo (não pede dono nem repositório;
# o token, só uma vez por aparelho). Fica em jogos/<pasta>/index.html → https://<usuario>.github.io/editor-pixel-art-game/jogos/<pasta>/
lista = raiz / 'jogos.json'
if lista.is_file():
    for jg in json.loads(lista.read_text(encoding='utf8')):
        fixo = {k: jg[k] for k in ('dono', 'repo', 'ramo', 'nome') if jg.get(k)}
        copia = html.replace('<script type="module">', '<script>window.EDITOR_FIXO = ' + json.dumps(fixo, ensure_ascii=False) + ';</script>\n<script type="module">', 1)
        copia = re.sub(r'<title>[^<]*</title>', f"<title>Editor — {jg.get('nome') or jg['repo']}</title>", copia, count=1)
        destino = raiz / 'jogos' / jg['pasta'] / 'index.html'
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(copia, encoding='utf8')
        print('cópia do jogo', jg.get('nome') or jg['repo'], '→', destino.relative_to(raiz))
