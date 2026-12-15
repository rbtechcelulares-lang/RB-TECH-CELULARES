/* RB Tech Celulares — painel administrativo
 * As alterações ficam num rascunho neste navegador e são publicadas
 * gravando data/catalogo.json (e as fotos) no GitHub, o que dispara o deploy da Vercel. */
(function () {
  'use strict';
  const { money, esc } = RB;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const SESSION_KEY = 'rbtech_admin_ok';
  const GH_KEY = 'rbtech_github';
  const PUB_KEY = 'rbtech_ultimo_publicado';
  const ARMAZENAMENTOS = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
  let filtroCat = 'todas'; // filtro da lista de produtos no admin
  const CONDICOES = ['Seminovo', 'Novo lacrado', 'Vitrine'];
  const CORES = [
    ['Preto', '#22201f'], ['Branco', '#f2efe9'], ['Meia-noite', '#1f2430'], ['Estelar', '#ece5da'],
    ['Azul', '#a7c1d9'], ['Azul-sierra', '#9bb5ce'], ['Verde', '#b9cdb5'], ['Roxo', '#cdbfdc'],
    ['Rosa', '#f1cfd4'], ['Amarelo', '#f3e3a5'], ['(PRODUCT)RED', '#c2283b'], ['Grafite', '#4a4845'],
    ['Dourado', '#ead9b9'], ['Prateado', '#e3e3e0'], ['Titânio natural', '#bdb7ab'], ['Titânio preto', '#3a3836'],
    ['Titânio branco', '#ecebe7'], ['Titânio azul', '#3f4a5c'], ['Titânio deserto', '#c8ae93'], ['Ultramarino', '#5c6fd6'],
    ['Verde-acinzentado', '#a9bfb6'], ['Laranja cósmico', '#d9793b'], ['Azul-intenso', '#2f3c5a'],
    ['Bordeaux', '#5b1a2a'], ['Silver', '#d9dadc'], ['Índigo', '#3a3f6b'], ['Citrus', '#d6d26a'], ['Sky Blue', '#a9c8e6']
  ];
  const MODELOS = {
    iphone: [
      'iPhone 11', 'iPhone 11 Pro', 'iPhone 11 Pro Max', 'iPhone SE (2ª geração)', 'iPhone SE (3ª geração)',
      'iPhone 12', 'iPhone 12 mini', 'iPhone 12 Pro', 'iPhone 12 Pro Max',
      'iPhone 13', 'iPhone 13 mini', 'iPhone 13 Pro', 'iPhone 13 Pro Max',
      'iPhone 14', 'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max',
      'iPhone 15', 'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max',
      'iPhone 16e', 'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max',
      'iPhone 17', 'iPhone Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max', 'iPhone 18 Pro', 'iPhone 18 Pro Max'
    ],
    macbook: ['MacBook Neo', 'MacBook Air M5', 'MacBook Air M4', 'MacBook Pro M5', 'MacBook Pro M4'],
    xiaomi: ['Xiaomi 15', 'Xiaomi 15T', 'Xiaomi 15T Pro', 'Redmi Note 14', 'Redmi Note 14 Pro', 'Redmi Note 14 Pro+', 'Redmi 15C', 'Poco X7', 'Poco X7 Pro', 'Poco F7'],
    ipad: ['iPad (11ª geração)', 'iPad mini (A17 Pro)', 'iPad Air M3', 'iPad Pro M5']
  };

  let publicado = null; // catálogo que está no ar
  let cat = null; // rascunho em edição
  let aba = 'produtos';
  let senhaSessao = '';

  // Publicação pelo servidor (api/publicar na Vercel, com o token guardado lá)
  let servidorOk = null;
  let motivoServidor = ''; // por que a publicação pelo servidor não está ativa
  async function modoServidor() {
    if (servidorOk !== null) return servidorOk;
    try {
      const r = await fetch('api/publicar', { cache: 'no-store' });
      const d = r.ok ? await r.json().catch(() => ({})) : {};
      servidorOk = d.configurado === true;
      motivoServidor = !r.ok ? 'funcao' : servidorOk ? '' : 'variavel';
    } catch (e) { servidorOk = false; motivoServidor = 'funcao'; }
    return servidorOk;
  }

  boot();

  // Junta o rascunho com o publicado: em cada seção (e em cada campo das seções-objeto),
  // vale o rascunho só onde ele mudou em relação à versão em que foi criado.
  function mesclarRascunho(base, rasc, pub) {
    const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const objeto = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const out = clone(rasc);
    Object.keys(pub).forEach((k) => {
      const r = rasc[k], b = base ? base[k] : undefined, pv = pub[k];
      if (r === undefined || (objeto(r) && !Object.keys(r).length && objeto(pv) && Object.keys(pv).length)) { out[k] = clone(pv); return; }
      if (!base) {
        if (objeto(r) && objeto(pv)) Object.keys(pv).forEach((c) => { if (out[k][c] === undefined) out[k][c] = clone(pv[c]); });
        return;
      }
      if (igual(r, b)) { out[k] = clone(pv); return; }
      if (objeto(r) && objeto(pv)) {
        Object.keys(pv).forEach((c) => {
          if (r[c] === undefined || (objeto(b) && igual(r[c], b[c]))) out[k][c] = clone(pv[c]);
        });
      }
    });
    return out;
  }

  async function boot() {
    try {
      publicado = await RB.carregarCatalogo();
    } catch (e) {
      publicado = null;
    }
    let rasc = RB.lerRascunho();
    // rascunho sem nada pendente (igual ao último publicado daqui) dá lugar à versão do site,
    // que pode ter mudado por outro aparelho ou por atualização do sistema
    let ultimo = null;
    try { ultimo = localStorage.getItem(PUB_KEY); } catch (e) { /* ignora */ }
    if (rasc && publicado && ultimo && JSON.stringify(rasc) === ultimo) {
      rasc = null;
      try { localStorage.removeItem(RB.DRAFT_KEY); localStorage.setItem(PUB_KEY, JSON.stringify(publicado)); } catch (e) { /* ignora */ }
    }
    // rascunho antigo: só fica o que foi mudado nele; o resto vem do site publicado
    // (assim uma publicação não apaga configurações novas, como o RBChat)
    if (rasc && publicado) rasc = mesclarRascunho(ultimo ? JSON.parse(ultimo) : null, rasc, publicado);
    cat = rasc || clone(publicado);
    // a versão publicada de agora é a base dos próximos rascunhos
    if (publicado) {
      try {
        localStorage.setItem(PUB_KEY, JSON.stringify(publicado));
        if (rasc) localStorage.setItem(RB.DRAFT_KEY, JSON.stringify(rasc));
      } catch (e) { /* ignora */ }
    }
    if (!cat) { document.body.innerHTML = '<p style="padding:24px">Não foi possível carregar data/catalogo.json.</p>'; return; }

    $('#login-form').addEventListener('submit', entrar);
    if (sessionStorage.getItem(SESSION_KEY) === '1') abrirApp();
    else $('#senha').focus();
  }

  async function entrar(e) {
    e.preventDefault();
    const hash = await RB.sha256('rbtech:' + $('#senha').value);
    const alvo = (publicado || cat).loja.senhaHash;
    if (hash !== alvo && hash !== cat.loja.senhaHash) {
      $('#login-err').hidden = false;
      return;
    }
    sessionStorage.setItem(SESSION_KEY, '1');
    try { localStorage.setItem('rbtech_admin_dispositivo', '1'); } catch (e) { /* ignora */ }
    senhaSessao = $('#senha').value; // só na memória, para publicar pelo servidor
    abrirApp();
  }

  function abrirApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    $$('#tabs button').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.tab)));
    menuLateral();
    $$('[data-goto]').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.goto)));
    atualizarBarra();
    render();
  }

  // Barra lateral: no celular abre como gaveta pelo ☰ e fecha ao tocar fora ou escolher uma aba
  function menuLateral() {
    const shell = $('#app'), back = $('#a-side-back'), botao = $('#a-menu');
    const nomeAba = () => { const b = $('#tabs button.on'); $('#a-mob-aba').textContent = b ? b.textContent : ''; };
    const abrirMenu = (sim) => {
      shell.classList.toggle('menu-aberto', sim);
      back.hidden = !sim;
      botao.setAttribute('aria-expanded', sim ? 'true' : 'false');
      document.body.classList.toggle('no-scroll', sim);
    };
    botao.addEventListener('click', () => abrirMenu(!shell.classList.contains('menu-aberto')));
    back.addEventListener('click', () => abrirMenu(false));
    $$('#tabs button').forEach((b) => b.addEventListener('click', () => { abrirMenu(false); nomeAba(); }));
    $$('[data-goto]').forEach((b) => b.addEventListener('click', nomeAba));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shell.classList.contains('menu-aberto')) abrirMenu(false); });
    nomeAba();
  }

  function irPara(t) {
    aba = t;
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $$('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== t));
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function render() {
    ({
      produtos: renderProdutos, promocoes: renderPromocoes, cliques: renderCliques, avaliacao: renderAvaliacao,
      pagamento: renderPagamento, loja: renderLoja, ia: renderIA, reparos: renderReparos, clientes: renderClientes, textos: renderTextos, publicar: renderPublicar
    })[aba]();
  }

  /* ---------- Rascunho ---------- */
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  function salvar() {
    try {
      localStorage.setItem(RB.DRAFT_KEY, JSON.stringify(cat));
    } catch (e) {
      toast('Sem espaço no navegador para guardar o rascunho. Publique agora ou use fotos menores.', true);
    }
    atualizarBarra();
  }

  function temAlteracoes() {
    const atual = JSON.stringify(cat);
    const ultimo = localStorage.getItem(PUB_KEY);
    if (ultimo) return atual !== ultimo;
    return atual !== JSON.stringify(publicado);
  }

  function atualizarBarra() {
    $('#draft-bar').hidden = !temAlteracoes();
  }

  function toast(msg, erro) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('bad', !!erro);
    t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(() => (t.hidden = true), erro ? 6000 : 2600);
  }

  // Liga inputs com data-bind="caminho.no.objeto" ao rascunho
  function bind(root, onChange) {
    $$('[data-bind]', root).forEach((el) => {
      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (el.dataset.num !== undefined) v = v === '' ? 0 : Number(String(v).replace(',', '.'));
        setPath(cat, el.dataset.bind, v);
        salvar();
        if (onChange) onChange(el);
      });
    });
  }

  function setPath(obj, path, v) {
    const ks = path.split('.');
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null) o[ks[i]] = {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = v;
  }

  const inp = (path, val, attrs = '') => '<input data-bind="' + path + '" value="' + esc(val) + '" ' + attrs + '>';
  const num = (path, val, attrs = '') => '<input data-bind="' + path + '" data-num type="number" inputmode="decimal" step="any" value="' + esc(val) + '" ' + attrs + '>';

  /* ---------- Produtos ---------- */
  function renderProdutos() {
    const el = $('[data-panel="produtos"]');
    const lista = cat.produtos;
    el.innerHTML =
      '<div class="a-head"><div><h2>Produtos à venda</h2><p class="muted">' + lista.length + ' cadastrados · ' +
      lista.filter(RB.noTopo).length + ' na promoção do topo · ' + lista.filter(RB.naVitrine).length + ' na vitrine · ' +
      lista.filter(RB.noCatalogo).length + ' no catálogo</p></div>' +
      '<div class="a-head-acoes"><button class="btn btn-outline" id="cat-img" title="Gerar o catálogo em imagem (stories e post) e em PDF">🖼️ Catálogo PNG/PDF</button>' +
      '<button class="btn btn-ink" id="novo">+ Cadastrar produto</button></div></div>' +
      '<div class="cat-filtro" id="cat-filtro">' + [{ id: 'todas', nome: 'Todos' }].concat(RB.CATEGORIAS).map((c) =>
        '<button data-cf="' + c.id + '" class="' + (c.id === filtroCat ? 'on' : '') + '">' + (c.icone ? c.icone + ' ' : '') + esc(c.nome) +
        ' <small>' + lista.filter((p) => c.id === 'todas' || RB.categoria(p) === c.id).length + '</small></button>').join('') + '</div>' +
      '<details class="a-card bat-linha"><summary><h3>🔋 Saúde da bateria por linha</h3> <small class="hint">usada nos seminovos sem % informada</small></summary>' +
        '<div class="bl-grid">' + ['11', '12', '13', '14', '15', '16', '17'].map((n) =>
          '<label class="field"><span>iPhone ' + n + '</span>' + inp('bateriaLinha.' + n, (cat.bateriaLinha || {})[n] || '', 'placeholder="ex.: 80% a 83%"') + '</label>').join('') +
        '</div><p class="hint">Aparelhos "Novo lacrado" sempre mostram 100%. Se você informar a % no cadastro do aparelho, vale a do cadastro.</p>' +
      '</details>' +
      '<div class="a-search"><input type="search" id="a-busca" placeholder="Buscar…"></div>' +
      '<div class="plist" id="plist"></div>';

    const desenhar = () => {
      const q = $('#a-busca').value.toLowerCase();
      $('#plist').innerHTML = lista.map((p, i) => ({ p, i }))
        .filter(({ p }) => filtroCat === 'todas' || RB.categoria(p) === filtroCat)
        .filter(({ p }) => !q || [p.modelo, p.cor, p.armazenamento, p.condicao].join(' ').toLowerCase().includes(q))
        .map(({ p, i }) =>
          '<div class="prow' + (RB.ativo(p) ? '' : ' off') + '">' +
            '<div class="prow-img" style="--tint:' + esc(p.corHex || '#ccc') + '">' +
              RB.imagemProduto(p, true) + '</div>' +
            '<div class="prow-info"><strong>' + esc(RB.nomeProduto(p)) + '</strong>' +
              '<span>' + esc(p.cor) + ' · ' + esc(p.condicao) + (!RB.ehIphone(p) ? (p.specs ? ' · ' + esc(p.specs) : '') : ' · 🔋 ' + esc(RB.batTexto(p, cat))) + '</span>' +
              '<span class="prow-price">' + money(p.preco) + '</span></div>' +
            '<div class="onde" role="group" aria-label="Onde aparece">' +
              '<button data-onde="topo" data-i="' + i + '" class="' + (RB.noTopo(p) ? 'on' : '') + '" title="Promoção do topo da página inicial">⭐ Topo</button>' +
              '<button data-onde="vitrine" data-i="' + i + '" class="' + (RB.naVitrine(p) ? 'on' : '') + '" title="Vitrine logo abaixo, na página inicial">🏠 Vitrine</button>' +
              '<button data-onde="catalogo" data-i="' + i + '" class="' + (RB.noCatalogo(p) ? 'on' : '') + '" title="Página Catálogo">📚 Catálogo</button>' +
              '<button data-onde="encomenda" data-i="' + i + '" class="' + (RB.sobEncomenda(p) ? 'on' : '') + '" title="Aparelho sob encomenda (não está em estoque)">📦 Encomenda</button>' +
            '</div>' +
            '<div class="prow-act">' +
              '<button class="btn btn-sm btn-outline" data-ed="' + i + '">Editar</button>' +
              '<button class="btn btn-sm btn-outline" data-dup="' + i + '" title="Duplicar">⧉</button>' +
              '<button class="btn btn-sm btn-danger" data-del="' + i + '" title="Excluir">🗑</button>' +
            '</div>' +
          '</div>'
        ).join('') || '<p class="empty">Nenhum iPhone.</p>';

      $$('[data-onde]').forEach((b) => b.addEventListener('click', () => {
        const p = lista[b.dataset.i];
        if (b.dataset.onde === 'topo') p.topo = !RB.noTopo(p);
        if (b.dataset.onde === 'vitrine') { p.vitrine = !RB.naVitrine(p); delete p.destaque; }
        if (b.dataset.onde === 'catalogo') p.disponivel = !RB.noCatalogo(p);
        if (b.dataset.onde === 'encomenda') p.encomenda = !RB.sobEncomenda(p);
        salvar(); renderProdutos();
      }));
      $$('[data-ed]').forEach((b) => b.addEventListener('click', () => abrirEditor(Number(b.dataset.ed))));
      $$('[data-dup]').forEach((b) => b.addEventListener('click', () => {
        const c = clone(lista[b.dataset.dup]);
        c.id = novoId(c);
        lista.splice(Number(b.dataset.dup) + 1, 0, c);
        salvar(); desenhar(); toast('Duplicado. Edite cor, bateria e fotos.');
      }));
      $$('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const p = lista[b.dataset.del];
        if (!confirm('Excluir ' + RB.nomeProduto(p) + ' ' + p.cor + '?')) return;
        lista.splice(Number(b.dataset.del), 1); salvar(); renderProdutos();
      }));
    };
    bind($('.bat-linha', el), () => desenhar());
    $('#a-busca').addEventListener('input', desenhar);
    $('#novo').addEventListener('click', () => abrirEditor(-1));
    $('#cat-img').addEventListener('click', () => { if (window.RBCatalogoImg) RBCatalogoImg.abrir(cat); else toast('Recarregue a página do admin.', true); });
    $$('[data-cf]', el).forEach((b) => b.addEventListener('click', () => { filtroCat = b.dataset.cf; renderProdutos(); }));
    desenhar();
  }

  function novoId(p) {
    const slug = (RB.nomeProduto(p) + '-' + (p.cor || '')).toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return 'p-' + slug + '-' + Date.now().toString(36).slice(-4);
  }

  function produtoVazio() {
    const ck = {};
    RB.CHECKLIST_ITENS.forEach((it) => (ck[it.id] = { status: 'ok', nota: '' }));
    const c = filtroCat === 'todas' ? 'iphone' : filtroCat;
    const iph = c === 'iphone';
    return {
      id: '', categoria: c, modelo: MODELOS[c][iph ? 9 : 0], armazenamento: iph ? '128GB' : '256GB', cor: iph ? 'Meia-noite' : 'Preto', corHex: iph ? '#1f2430' : '#1c1c1e',
      condicao: iph ? 'Seminovo' : 'Novo lacrado', specs: '',
      bateria: iph ? null : 100, preco: 0, precoAntigo: 0, garantia: iph ? cat.loja.garantiaPadrao || '90 dias' : '1 ano',
      topo: false, vitrine: false, disponivel: true, fotos: [], observacoes: '', checklist: ck
    };
  }

  function abrirEditor(idx) {
    const novo = idx < 0;
    const p = novo ? produtoVazio() : clone(cat.produtos[idx]);
    p.checklist = p.checklist || {};
    RB.CHECKLIST_ITENS.forEach((it) => { if (!p.checklist[it.id]) p.checklist[it.id] = { status: 'ok', nota: '' }; });
    const ed = $('#editor');
    const f = $('#ed-form');

    const opt = (arr, v) => arr.map((x) => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
    f.innerHTML =
      '<div class="ed-head"><h2>' + (novo ? 'Cadastrar iPhone' : 'Editar iPhone') + '</h2>' +
      '<button type="button" class="sheet-close" data-x aria-label="Fechar">×</button></div>' +

      '<div class="ed-sec"><h3>Fotos</h3>' +
        '<div class="photos" id="ed-fotos"></div>' +
        '<div class="photo-add">' +
          '<label class="btn btn-outline btn-sm">📷 Adicionar fotos<input type="file" accept="image/*" multiple id="ed-up" hidden></label>' +
          '<input id="ed-url" placeholder="ou cole o link de uma foto"><button type="button" class="btn btn-sm btn-outline" id="ed-url-add">Adicionar</button>' +
        '</div><p class="hint">A primeira foto é a capa. As fotos são reduzidas automaticamente.</p></div>' +

      '<div class="ed-sec"><h3>Aparelho</h3><div class="ed-grid">' +
        '<label class="field"><span>Categoria</span><select name="categoria">' +
          RB.CATEGORIAS.map((c) => '<option value="' + c.id + '"' + (c.id === RB.categoria(p) ? ' selected' : '') + '>' + c.icone + ' ' + esc(c.nome) + '</option>').join('') + '</select></label>' +
        '<label class="field"><span>Modelo</span><input name="modelo" list="dl-modelos" value="' + esc(p.modelo) + '" required>' +
          '<datalist id="dl-modelos"></datalist></label>' +
        '<label class="field"><span>Armazenamento</span><select name="armazenamento">' + opt(ARMAZENAMENTOS, p.armazenamento) + '</select></label>' +
        '<label class="field"><span>Condição</span><select name="condicao">' + opt(CONDICOES, p.condicao) + '</select></label>' +
        '<label class="field"><span>Garantia</span><input name="garantia" value="' + esc(p.garantia) + '"></label>' +
        '<label class="field ed-mac"><span>Configuração</span><input name="specs" value="' + esc(p.specs || '') + '" placeholder="Ex.: 16 GB de RAM · chip M5 · tela 11&quot;"></label>' +
      '</div>' +
      '<div class="field"><span>Cor <small class="hint" id="cor-dica"></small></span><div class="colors" id="ed-cores"></div>' +
      '</div><div class="ed-grid ed-grid-2">' +
        '<input name="cor" value="' + esc(p.cor) + '" placeholder="Nome da cor">' +
        '<input name="corHex" type="color" value="' + esc(p.corHex || '#cccccc') + '" title="Tom da cor">' +
      '</div><div class="cor-preview" id="cor-preview"></div></div>' +
      '<div class="ed-iphone"><label class="field"><span>Saúde da bateria: <b id="bat-v">' + esc(RB.batTexto(p, cat)) + '</b></span>' +
        '<input name="bateria" type="range" min="50" max="100" value="' + esc(Number(p.bateria) > 0 ? p.bateria : 90) + '"' + (Number(p.bateria) > 0 ? '' : ' disabled') + '></label>' +
      '<label class="check"><input type="checkbox" name="semBateria"' + (Number(p.bateria) > 0 ? '' : ' checked') + '> Não informar a porcentagem (usa a faixa da linha)</label></div>' +
      '</div>' +

      '<div class="ed-sec"><h3>Valores</h3><div class="ed-grid">' +
        '<label class="field"><span>Preço (R$)</span><input name="preco" type="number" inputmode="decimal" step="any" min="0" value="' + esc(p.preco || '') + '" required></label>' +
        '<label class="field"><span>Preço "de" riscado (opcional)</span><input name="precoAntigo" type="number" inputmode="decimal" step="any" min="0" value="' + esc(p.precoAntigo || '') + '"></label>' +
      '</div><div id="ed-sim" class="hint"></div></div>' +

      '<div class="ed-sec ed-iphone"><h3>Checklist</h3><div class="ck-ed">' +
        RB.CHECKLIST_ITENS.map((it) => {
          const c = p.checklist[it.id];
          return '<div class="ck-row"><strong>' + esc(it.label) + '</strong><div class="seg">' +
            Object.keys(RB.STATUS).map((s) =>
              '<label class="seg-' + s + '"><input type="radio" name="ck-' + it.id + '" value="' + s + '"' + (c.status === s ? ' checked' : '') + '><span>' + RB.STATUS[s].icon + ' ' + RB.STATUS[s].label + '</span></label>'
            ).join('') + '</div>' +
            '<input name="nota-' + it.id + '" value="' + esc(c.nota) + '" placeholder="Observação (opcional)"></div>';
        }).join('') +
      '</div></div>' +

      '<div class="ed-sec"><h3>Outros</h3>' +
        '<label class="field"><span>Observações para o cliente</span><textarea name="observacoes" rows="2">' + esc(p.observacoes) + '</textarea></label>' +
        '<div class="ed-checks">' +
          '<label class="check"><input type="checkbox" name="topo"' + (RB.noTopo(p) ? ' checked' : '') + '> ⭐ Promoção (topo da página inicial)</label>' +
          '<label class="check"><input type="checkbox" name="vitrine"' + (RB.naVitrine(p) ? ' checked' : '') + '> 🏠 Vitrine (logo abaixo, na página inicial)</label>' +
          '<label class="check"><input type="checkbox" name="disponivel"' + (RB.noCatalogo(p) ? ' checked' : '') + '> 📚 Visível no catálogo</label>' +
          '<label class="check"><input type="checkbox" name="encomenda"' + (RB.sobEncomenda(p) ? ' checked' : '') + '> 📦 Sob encomenda</label>' +
        '</div>' +
        '<label class="field" id="ed-prazo"><span>Prazo da encomenda (opcional)</span><input name="prazo" value="' + esc(p.prazo || '') + '" placeholder="Ex.: 5 a 10 dias úteis"></label>' +
      '</div>' +

      '<div class="ed-foot"><button type="button" class="btn btn-outline" data-x>Cancelar</button>' +
      '<button type="submit" class="btn btn-ink">Salvar</button></div>';

    const desenharFotos = () => {
      $('#ed-fotos').innerHTML = p.fotos.map((src, i) =>
        '<div class="ph"><img src="' + esc(src) + '" alt="">' +
          (i === 0 ? '<span class="ph-cap">Capa</span>' : '') +
          '<div class="ph-act">' +
            (i > 0 ? '<button type="button" data-l="' + i + '" title="Mover para a esquerda">←</button>' : '') +
            '<button type="button" data-r="' + i + '" title="Remover">×</button>' +
          '</div></div>'
      ).join('') || '<p class="hint">Sem fotos ainda — o site mostra uma ilustração na cor escolhida.</p>';
      $$('[data-l]', f).forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.l); [p.fotos[i - 1], p.fotos[i]] = [p.fotos[i], p.fotos[i - 1]]; desenharFotos();
      }));
      $$('[data-r]', f).forEach((b) => b.addEventListener('click', () => { p.fotos.splice(Number(b.dataset.r), 1); desenharFotos(); }));
    };
    desenharFotos();

    $('#ed-up').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try { p.fotos.push(await comprimir(file)); } catch (err) { toast('Não foi possível ler ' + file.name, true); }
      }
      e.target.value = '';
      desenharFotos();
    });
    $('#ed-url-add').addEventListener('click', () => {
      const u = $('#ed-url').value.trim();
      if (!u) return;
      p.fotos.push(u); $('#ed-url').value = ''; desenharFotos();
    });

    // cores: as oficiais do modelo escolhido (iPhone) ou a lista geral; a foto do site acompanha a cor
    const previewCor = () => {
      const pv = $('#cor-preview', f);
      if (!pv) return;
      const src = RB.fotoModelo({ categoria: f.categoria.value, modelo: f.modelo.value, cor: f.cor.value });
      pv.innerHTML = src && !p.fotos.length ? '<img src="' + src + '" alt="">' : '';
    };
    const desenharCores = () => {
      const oficiais = f.categoria.value === 'iphone' ? RB.coresDoModelo(f.modelo.value) : [];
      const lista = oficiais.length ? oficiais.map((c) => [c[0], c[1]]) : CORES;
      const atual = f.cor.value.trim().toLowerCase();
      $('#ed-cores', f).innerHTML = lista.map(([n, h]) =>
        '<button type="button" class="sw sw-nome' + (n.toLowerCase() === atual ? ' on' : '') + '" data-c="' + esc(n) + '" data-h="' + h + '" title="' + esc(n) + '">' +
        '<i style="background:' + h + '"></i>' + esc(n) + '</button>').join('') +
        '<button type="button" class="sw sw-nome' + (atual === 'cores variadas' ? ' on' : '') + '" data-c="Cores variadas" data-h="#9a9a9a"><i class="sw-var"></i>Cores variadas</button>';
      $('#cor-dica', f).textContent = oficiais.length ? '· cores oficiais do ' + f.modelo.value + ' (a foto do site muda junto)' : '';
      $$('.sw', f).forEach((b) => b.addEventListener('click', () => {
        f.cor.value = b.dataset.c;
        f.corHex.value = b.dataset.h;
        $$('.sw', f).forEach((x) => x.classList.toggle('on', x === b));
        previewCor();
      }));
      previewCor();
    };
    const garantiaAuto = () => {
      const q = { categoria: f.categoria.value, modelo: f.modelo.value, condicao: f.condicao.value };
      const auto = RB.ehIphone(q);
      f.garantia.readOnly = auto;
      if (auto) f.garantia.value = RB.garantia(q, cat);
      f.garantia.title = auto ? 'Automática: novo 1 ano; seminovo do iPhone 13 em diante 6 meses; abaixo do 13, 4 meses.' : '';
    };
    ['input', 'change'].forEach((ev) => [f.modelo, f.condicao, f.categoria].forEach((x) => x.addEventListener(ev, garantiaAuto)));
    garantiaAuto();
    f.modelo.addEventListener('input', desenharCores);
    f.modelo.addEventListener('change', desenharCores);
    f.categoria.addEventListener('change', desenharCores);
    f.cor.addEventListener('input', previewCor);
    desenharCores();
    // iPhone tem bateria e checklist; MacBook, Xiaomi e iPad têm ficha de configuração
    const tipo = () => {
      const iph = f.categoria.value === 'iphone';
      $$('.ed-iphone', f).forEach((x) => (x.hidden = !iph));
      $$('.ed-mac', f).forEach((x) => (x.hidden = iph));
      $('#dl-modelos', f).innerHTML = (MODELOS[f.categoria.value] || []).map((m) => '<option value="' + esc(m) + '">').join('');
    };
    f.categoria.addEventListener('change', tipo); tipo();
    const prazo = () => ($('#ed-prazo', f).hidden = !f.encomenda.checked);
    f.encomenda.addEventListener('change', prazo); prazo();
    f.bateria.addEventListener('input', () => ($('#bat-v').textContent = f.bateria.value + '%'));
    f.semBateria.addEventListener('change', () => {
      f.bateria.disabled = f.semBateria.checked;
      $('#bat-v').textContent = f.semBateria.checked ? RB.batTexto(Object.assign({}, p, { bateria: null, modelo: f.modelo.value, condicao: f.condicao.value }), cat) : f.bateria.value + '%';
    });
    const sim = () => {
      const v = Number(f.preco.value) || 0;
      const l = RB.parcelas(cat, v);
      const u = l[l.length - 1];
      $('#ed-sim').textContent = v ? 'No site: ' + money(RB.valorPix(cat, v)) + ' à vista ou ' + u.n + 'x de ' + money(u.parcela) + ' (total ' + money(u.total) + ')' : '';
    };
    f.preco.addEventListener('input', sim); sim();

    const fechar = () => { ed.hidden = true; document.body.classList.remove('no-scroll'); };
    $$('[data-x]', f).forEach((b) => b.addEventListener('click', fechar));
    $('.sheet-backdrop', ed).onclick = fechar;

    f.onsubmit = (e) => {
      e.preventDefault();
      Object.assign(p, {
        modelo: f.modelo.value.trim(),
        armazenamento: f.armazenamento.value,
        condicao: f.condicao.value,
        categoria: f.categoria.value,
        specs: f.specs.value.trim(),
        garantia: f.garantia.value.trim(),
        cor: f.cor.value.trim(),
        corHex: f.corHex.value,
        bateria: f.semBateria.checked ? null : Number(f.bateria.value),
        preco: Number(f.preco.value) || 0,
        precoAntigo: Number(f.precoAntigo.value) || 0,
        observacoes: f.observacoes.value.trim(),
        topo: f.topo.checked,
        vitrine: f.vitrine.checked,
        disponivel: f.disponivel.checked,
        encomenda: f.encomenda.checked,
        prazo: f.prazo.value.trim()
      });
      RB.CHECKLIST_ITENS.forEach((it) => {
        p.checklist[it.id] = { status: (f['ck-' + it.id].value || 'ok'), nota: f['nota-' + it.id].value.trim() };
      });
      if (novo) { p.id = novoId(p); cat.produtos.unshift(p); } else cat.produtos[idx] = p;
      salvar();
      fechar();
      renderProdutos();
      toast('Salvo no rascunho. Publique para o site atualizar.');
    };

    ed.hidden = false;
    document.body.classList.add('no-scroll');
    $('.sheet-panel', ed).scrollTop = 0;
  }

  // Reduz a foto para no máximo 1200px e converte para WebP (ou JPEG)
  function comprimir(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1200;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let d = c.toDataURL('image/webp', 0.82);
        if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.85);
        resolve(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
      img.src = url;
    });
  }

  /* ---------- Avaliação de entrada ---------- */
  function renderAvaliacao() {
    const el = $('[data-panel="avaliacao"]');
    const av = cat.avaliacao;
    el.innerHTML =
      '<div class="a-head"><div><h2>Pré-avaliação dos aparelhos de entrada</h2>' +
      '<p class="muted">Valor base de cada iPhone aceito (em perfeito estado, bateria acima de 90%) e os descontos aplicados conforme o estado.</p></div></div>' +

      '<div class="a-card"><h3>iPhones aceitos e valor base</h3><div class="tbl">' +
        av.modelos.map((m, i) =>
          '<div class="tm"><div class="tm-name">' + inp('avaliacao.modelos.' + i + '.nome', m.nome, 'placeholder="Modelo"') +
          '<button class="icon-btn" data-delm="' + i + '" title="Remover modelo">🗑</button></div>' +
          '<label class="check sm"><input type="checkbox" data-bind="avaliacao.modelos.' + i + '.whatsapp"' + (m.whatsapp ? ' checked' : '') + '> Avaliar pelo WhatsApp (sem valor fixo no site)</label>' +
          '<div class="tm-vals">' + Object.keys(m.valores).map((a) =>
            '<label class="tv"><span>' + esc(RB.fmtGB(a)) + '</span>' + num('avaliacao.modelos.' + i + '.valores.' + a, m.valores[a], 'min="0"') +
            '<button class="icon-btn sm" data-dela="' + i + '|' + esc(a) + '" title="Remover">×</button></label>'
          ).join('') +
          '<button class="add-sm" data-adda="' + i + '">+ capacidade</button></div></div>'
        ).join('') +
      '</div><button class="btn btn-sm btn-outline" id="addm">+ Adicionar modelo aceito</button></div>' +

      '<div class="a-card"><h3>Saúde da bateria</h3><p class="hint">O cliente escolhe uma faixa. Use 0 para não descontar.</p><div class="rows">' +
        av.bateria.map((b, i) =>
          '<div class="r">' + inp('avaliacao.bateria.' + i + '.label', b.label, 'placeholder="Faixa"') +
          '<label class="money-in"><span>− R$</span>' + num('avaliacao.bateria.' + i + '.desconto', b.desconto, 'min="0"') + '</label>' +
          '<button class="icon-btn" data-delb="' + i + '">🗑</button></div>'
        ).join('') +
      '</div><button class="btn btn-sm btn-outline" id="addb">+ Adicionar faixa</button></div>' +

      '<div class="a-card"><h3>Itens que desvalorizam a avaliação</h3><p class="hint">Marque "recusar" para itens em que o aparelho não é aceito (ex.: bloqueio iCloud).</p><div class="rows">' +
        av.defeitos.map((d, i) =>
          '<div class="r">' + inp('avaliacao.defeitos.' + i + '.label', d.label, 'placeholder="Ex.: Tela trincada"') +
          '<label class="money-in"><span>− R$</span>' + num('avaliacao.defeitos.' + i + '.desconto', d.desconto, 'min="0"') + '</label>' +
          '<label class="check sm"><input type="checkbox" data-bind="avaliacao.defeitos.' + i + '.recusa"' + (d.recusa ? ' checked' : '') + '> recusar</label>' +
          '<button class="icon-btn" data-deld="' + i + '">🗑</button></div>'
        ).join('') +
      '</div><button class="btn btn-sm btn-outline" id="addd">+ Adicionar item</button></div>' +

      '<div class="a-card"><h3>Aviso exibido ao cliente</h3><label class="field">' +
        '<textarea data-bind="avaliacao.observacao" rows="2">' + esc(av.observacao) + '</textarea></label></div>';

    bind(el);
    const re = () => { salvar(); renderAvaliacao(); };
    $$('[data-delm]', el).forEach((b) => b.addEventListener('click', () => {
      if (confirm('Remover ' + av.modelos[b.dataset.delm].nome + '?')) { av.modelos.splice(Number(b.dataset.delm), 1); re(); }
    }));
    $$('[data-dela]', el).forEach((b) => b.addEventListener('click', () => {
      const [i, a] = b.dataset.dela.split('|'); delete av.modelos[i].valores[a]; re();
    }));
    $$('[data-adda]', el).forEach((b) => b.addEventListener('click', () => {
      const a = (prompt('Capacidade em GB (ex.: 128, 256, 512; 1TB = 1024, 2TB = 2048):') || '').replace(/\D/g, '');
      if (a) { av.modelos[b.dataset.adda].valores[a] = 0; re(); }
    }));
    $('#addm', el).addEventListener('click', () => {
      av.modelos.push({ id: 'm' + Date.now().toString(36), nome: 'iPhone ', valores: { 128: 0, 256: 0 } }); re();
    });
    $$('[data-delb]', el).forEach((b) => b.addEventListener('click', () => { av.bateria.splice(Number(b.dataset.delb), 1); re(); }));
    $('#addb', el).addEventListener('click', () => { av.bateria.push({ id: 'b' + Date.now().toString(36), label: '', desconto: 0 }); re(); });
    $$('[data-deld]', el).forEach((b) => b.addEventListener('click', () => { av.defeitos.splice(Number(b.dataset.deld), 1); re(); }));
    $('#addd', el).addEventListener('click', () => { av.defeitos.push({ id: 'd' + Date.now().toString(36), label: '', desconto: 0 }); re(); });
  }

  /* ---------- Pagamento ---------- */
  function renderPagamento() {
    const el = $('[data-panel="pagamento"]');
    const pg = cat.pagamento;
    el.innerHTML =
      '<div class="a-head"><div><h2>Parcelas e taxas da maquininha</h2>' +
      '<p class="muted">Informe o acréscimo (%) cobrado do cliente em cada número de parcelas. O site calcula: valor × (1 + taxa). Deixe em branco as parcelas que você não oferece.</p></div></div>' +
      '<div class="a-card"><div class="ed-grid">' +
        '<label class="field"><span>Desconto no Pix/dinheiro (%)</span>' + num('pagamento.descontoPix', pg.descontoPix, 'min="0" max="50"') + '</label>' +
        '<label class="field"><span>Máximo de parcelas</span><select data-bind="pagamento.maxParcelas" data-num>' +
          Array.from({ length: 24 }, (_, i) => i + 1).map((n) => '<option' + (n === Number(pg.maxParcelas) ? ' selected' : '') + '>' + n + '</option>').join('') +
        '</select></label>' +
        '<label class="field"><span>Simular com o valor (R$)</span><input id="sim-v" type="number" value="3000"></label>' +
      '</div></div>' +
      '<div class="a-card"><div class="taxas">' +
        Array.from({ length: Number(pg.maxParcelas) || 12 }, (_, i) => i + 1).map((n) =>
          '<label class="tx"><span>' + n + 'x</span><span class="pct"><input data-tx="' + n + '" type="number" inputmode="decimal" step="any" min="0" placeholder="não oferece" value="' + esc(pg.taxas[n] ?? '') + '"><i>%</i></span>' +
          '<small id="tx-' + n + '"></small></label>'
        ).join('') +
      '</div></div>';

    const sim = () => {
      const v = Number($('#sim-v').value) || 0;
      RB.parcelas(cat, v).forEach((x) => {
        const s = $('#tx-' + x.n);
        if (s) s.textContent = x.n + 'x ' + money(x.parcela) + ' = ' + money(x.total);
      });
      $$('[data-tx]', el).forEach((i) => { if (i.value === '') $('#tx-' + i.dataset.tx).textContent = 'Não aparece no site'; });
    };
    bind(el, (inpEl) => { if (inpEl.tagName === 'SELECT') renderPagamento(); else sim(); });
    $$('[data-tx]', el).forEach((i) => i.addEventListener('input', () => {
      const v = i.value.trim().replace(',', '.');
      if (v === '') delete pg.taxas[i.dataset.tx]; else pg.taxas[i.dataset.tx] = Number(v);
      salvar(); sim();
    }));
    $('#sim-v').addEventListener('input', sim);
    sim();
  }

  /* ---------- Loja ---------- */
  function renderLoja() {
    const el = $('[data-panel="loja"]');
    const l = cat.loja;
    const campo = (k, rotulo, extra = '', dica = '') =>
      '<label class="field"><span>' + rotulo + '</span>' + inp('loja.' + k, l[k] || '', extra) + (dica ? '<small class="hint">' + dica + '</small>' : '') + '</label>';
    el.innerHTML =
      '<div class="a-head"><div><h2>Loja e contatos</h2><p class="muted">Aparecem no topo, no rodapé e nas mensagens de WhatsApp.</p></div></div>' +
      '<div class="a-card"><div class="ed-grid">' +
        campo('nome', 'Nome da loja') +
        campo('whatsapp', 'WhatsApp (com DDI e DDD)', 'inputmode="tel" placeholder="5511999999999"', 'Apenas números. Ex.: 55 + DDD + número.') +
        campo('slogan', 'Slogan', '', 'Coloque *entre asteriscos* o trecho que fica em amarelo.') +
        campo('regiao', 'Região (aparece acima do slogan)') +
        campo('garantiaPadrao', 'Garantia padrão dos seminovos') +
      '</div><label class="field"><span>Texto de apresentação</span><textarea data-bind="loja.subtitulo" rows="2">' + esc(l.subtitulo) + '</textarea></label>' +
      '<p class="hint" id="wa-test"></p></div>' +
      '<div class="a-card"><h3>Contatos e redes</h3><p class="hint">Deixe em branco o que não quiser mostrar no rodapé.</p><div class="ed-grid">' +
        campo('instagram', 'Instagram', 'placeholder="@sualoja"') +
        campo('tiktok', 'TikTok', 'placeholder="@sualoja"') +
        campo('facebook', 'Facebook', 'placeholder="link ou @pagina"') +
        campo('email', 'E-mail', 'type="email" placeholder="contato@sualoja.com"') +
        campo('endereco', 'Endereço') +
        campo('mapsLink', 'Link do Google Maps', 'placeholder="https://maps.app.goo.gl/…"') +
        campo('horario', 'Horário de atendimento') +
      '</div></div>' +
      '<div class="a-card"><h3>Trocar senha do admin</h3><div class="ed-grid">' +
        '<label class="field"><span>Nova senha</span><input type="password" id="ns1" autocomplete="new-password"></label>' +
        '<label class="field"><span>Repita a nova senha</span><input type="password" id="ns2" autocomplete="new-password"></label>' +
      '</div><button class="btn btn-sm btn-ink" id="trocar">Trocar senha</button>' +
      '<p class="hint">A nova senha passa a valer depois de publicar.</p></div>';
    const wa = () => {
      const n = String(cat.loja.whatsapp || '').replace(/\D/g, '');
      $('#wa-test').innerHTML = n.length >= 12
        ? '<a href="' + RB.linkWhats(cat, 'Teste do site') + '" target="_blank" rel="noopener">Testar link do WhatsApp →</a>'
        : '⚠️ Informe o WhatsApp com 55 + DDD + número.';
    };
    bind(el, wa);
    wa();
    $('#trocar').addEventListener('click', async () => {
      const a = $('#ns1').value, b = $('#ns2').value;
      if (a.length < 6) return toast('Use pelo menos 6 caracteres.', true);
      if (a !== b) return toast('As senhas não conferem.', true);
      cat.loja.senhaHash = await RB.sha256('rbtech:' + a);
      salvar(); $('#ns1').value = $('#ns2').value = '';
      toast('Senha alterada no rascunho. Publique para valer.');
    });
  }


  /* ---------- Reparos: boas-vindas e link do sistema de ordens de serviço ---------- */
  function renderReparos() {
    const el = $('[data-panel="reparos"]');
    cat.reparos = cat.reparos || { ativo: true, boasVindas: true, link: '', frequencia: 'sessao' };
    const r = cat.reparos;
    const opt = (pares, v) => pares.map(([k, t]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + t + '</option>').join('');
    el.innerHTML =
      '<div class="a-head"><div><h2>🔧 Reparos</h2><p class="muted">Conserto e assistência técnica. O cliente pede o orçamento pelo link do seu sistema e a ordem de serviço é criada lá automaticamente.</p></div></div>' +
      '<div class="a-card"><div class="pop-head"><h3>Reparos no site</h3>' +
        '<label class="switch" title="Ligar reparos"><input type="checkbox" data-bind="reparos.ativo"' + (r.ativo !== false ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint">Ligado: o pop-up de boas-vindas mostra o botão de reparo e o RBChat responde que a loja faz conserto, com o botão do orçamento.</p>' +
        '<label class="field"><span>Link do pedido de orçamento (seu sistema)</span>' + inp('reparos.link', r.link || '', 'type="url" placeholder="https://…"') +
          '<small class="hint" id="rep-teste"></small></label>' +
        '<label class="field"><span>Serviços que a loja faz (o RBChat usa para responder)</span><textarea data-bind="reparos.servicos" rows="3" placeholder="Ex.: troca de tela, bateria, conector de carga…">' + esc(r.servicos || '') + '</textarea></label>' +
      '</div>' +
      '<div class="a-card"><div class="pop-head"><h3>👋 Pop-up de boas-vindas</h3>' +
        '<label class="switch" title="Ligar boas-vindas"><input type="checkbox" data-bind="reparos.boasVindas"' + (r.boasVindas ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint">Aparece quando o cliente abre o site, com a logo da loja e dois botões. O pop-up do cupom aparece depois que ele fechar este.</p>' +
        '<label class="field"><span>Título</span>' + inp('reparos.titulo', r.titulo || '', 'placeholder="Bem-vindo à *RB Tech Celulares*!"') + '<small class="hint">Coloque *entre asteriscos* o trecho que fica em amarelo.</small></label>' +
        '<label class="field"><span>Texto</span><textarea data-bind="reparos.texto" rows="2">' + esc(r.texto || '') + '</textarea></label>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Botão de reparo</span>' + inp('reparos.botaoReparo', r.botaoReparo || '', 'placeholder="🔧 Preciso de reparo"') + '</label>' +
          '<label class="field"><span>Botão dos celulares</span>' + inp('reparos.botaoVitrine', r.botaoVitrine || '', 'placeholder="📱 Quero ver celulares disponíveis"') + '</label>' +
          '<label class="field"><span>Mostrar</span><select data-bind="reparos.frequencia">' + opt([['sessao', 'Toda vez que o cliente abrir o site'], ['dia', 'Uma vez por dia']], r.frequencia || 'sessao') + '</select></label>' +
        '</div>' +
        '<p class="hint">Depois de publicar, abra o site numa aba anônima para ver o pop-up (ele aparece uma vez por visita).</p>' +
      '</div>';
    const teste = () => {
      const ok = /^https:\/\//.test(cat.reparos.link || '');
      $('#rep-teste').innerHTML = ok ? '<a href="' + esc(cat.reparos.link) + '" target="_blank" rel="noopener">Abrir o link para testar →</a>' : '⚠️ Cole o link completo, começando com https://';
    };
    bind(el, teste);
    teste();
  }

  /* ---------- IA: RBChat ---------- */
  function renderIA() {
    const el = $('[data-panel="ia"]');
    cat.chat = cat.chat || {};
    const ch = cat.chat;
    el.innerHTML =
      '<div class="a-head"><div><h2>🤖 IA · RBChat</h2><p class="muted">O atendente com IA do site. Ele usa os aparelhos, preços, parcelas e avaliação publicados, mais o que você escrever aqui.</p></div></div>' +
      '<div class="a-card"><div class="pop-head"><h3>RBChat ligado no site</h3>' +
        '<label class="switch" title="Ligar RBChat"><input type="checkbox" data-bind="chat.ativo"' + (ch.ativo ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint">Usa o Claude Haiku: a chave fica na Vercel em <b>Settings › Environment Variables</b> com o nome <code>ANTHROPIC_API_KEY</code> (depois faça Redeploy).</p>' +
        '<p class="hint" id="chat-status"></p>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Nome do chat</span>' + inp('chat.nome', ch.nome || 'RBChat') + '</label>' +
          '<label class="field"><span>Mensagem de boas-vindas</span>' + inp('chat.saudacao', ch.saudacao || '') + '</label>' +
          '<label class="field"><span>Limite de mensagens por visitante por dia</span>' + inp('chat.limiteDia', ch.limiteDia || 40, 'type="number" min="5" max="500" data-num') +
            '<small class="hint">Protege contra abuso. Para valer em todos os servidores, rode <code>supabase/chat_limite.sql</code> no Supabase.</small></label>' +
        '</div></div>' +
      '<div class="a-card"><h3>📝 Informações para a IA</h3>' +
        '<p class="hint">Escreva aqui tudo que a IA deve saber e usar nas respostas: novidades, aparelhos que vão chegar, acessórios que vocês vendem, prazos de entrega, formas de envio, promoções, respostas para perguntas comuns… Um assunto por linha.</p>' +
        '<label class="field"><span>Informações</span><textarea data-bind="chat.informacoes" rows="12" placeholder="Ex.:\n- Chega iPhone 17 Pro Max laranja na próxima semana.\n- Vendemos capinha e película: R$ 49 cada.\n- Entregamos em Florianópolis no mesmo dia (taxa R$ 20).">' + esc(ch.informacoes || '') + '</textarea></label></div>' +
      '<div class="a-card"><h3>🎁 Benefícios enviados no fechamento</h3>' +
        '<p class="hint">A IA manda esta lista quando a negociação estiver quase fechando. A linha da garantia é ajustada sozinha para a garantia do aparelho.</p>' +
        '<label class="field"><span>Benefícios</span><textarea data-bind="chat.beneficios" rows="8">' + esc(ch.beneficios || '') + '</textarea></label></div>' +
      '<div class="a-card"><h3>📋 Políticas da loja</h3>' +
        '<p class="hint">Garantia, trocas, devolução, retirada, entrega… A garantia dos iPhones é automática (novo 1 ano; seminovo do 13 em diante 6 meses; abaixo do 13, 4 meses).</p>' +
        '<label class="field"><span>Políticas</span><textarea data-bind="chat.politicas" rows="8">' + esc(ch.politicas || '') + '</textarea>' +
          '<small class="hint">O chat só afirma o que estiver escrito aqui e nos aparelhos cadastrados. Mudanças valem depois de publicar.</small></label></div>';
    bind(el);
    fetch('api/chat', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const st = $('#chat-status'); if (!st) return;
      st.innerHTML = d && d.configurado ? '🟢 Chave do Claude configurada na Vercel.' : '🟡 Falta a chave <code>ANTHROPIC_API_KEY</code> na Vercel: sem ela, o chat responde que está indisponível.';
    }).catch(() => {});
  }

  /* ---------- Promoções: destaque do topo e pop-up ---------- */
  function renderPromocoes() {
    const el = $('[data-panel="promocoes"]');
    cat.promocao = cat.promocao || {};
    cat.popup = cat.popup || {};
    const pr = cat.promocao, pp = cat.popup;
    // campanha do site (skins); antes só existia a Black Friday (cat.blackfriday)
    if (!cat.campanha) cat.campanha = Object.assign({ tema: 'blackfriday' }, cat.blackfriday || {});
    const cp = cat.campanha, temaAt = RB.CAMPANHAS[cp.tema] ? cp.tema : 'blackfriday';
    const dataCurta = (f) => (f ? f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4) + (f.slice(11, 16) && f.slice(11, 16) !== '23:59' ? ' ' + f.slice(11, 16) : '') : '');
    const optProdutos = (sel) => cat.produtos.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' +
      esc(RB.nomeProduto(p) + ' · ' + p.cor + ' · ' + money(p.preco)) + (p.disponivel === false ? ' (oculto)' : '') + '</option>').join('');
    const opt = (pares, v) => pares.map(([k, t]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + t + '</option>').join('');
    el.innerHTML =
      '<div class="a-head"><div><h2>Promoções</h2><p class="muted">O destaque do início da página, o Papai Noel de Natal e o pop-up que abre quando o cliente entra no site.</p></div></div>' +

      '<div class="a-card"><div class="pop-head"><h3>🎨 Campanha do site</h3>' +
        '<label class="switch" title="Ligar a campanha"><input type="checkbox" data-bind="campanha.ativo"' + (cp.ativo ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint">Muda o visual do site inteiro para a data: faixa com contagem regressiva, cores e emoji nos preços, selo no topo e avisos de venda no canto. Uma campanha por vez; depois da data final, o site volta ao normal sozinho.</p>' +
        '<p class="hint" id="camp-status"></p>' +
        '<div class="camp-skins">' + Object.keys(RB.CAMPANHAS).map((id) => {
          const d = RB.CAMPANHAS[id];
          return '<div class="camp-skin' + (id === temaAt ? ' on' : '') + '">' +
            '<button type="button" class="camp-escolher" data-tema="' + id + '" title="Usar esta campanha"><span class="camp-amostra tema-' + id + '">' + esc(d.tag) + '</span>' +
            '<b>' + d.emoji + ' ' + esc(d.nome) + '</b><small>' + (id === temaAt ? '✓ escolhida' : 'termina ' + dataCurta(RB.fimSugerido(id))) + '</small></button>' +
            '<a class="camp-ver" href="index.html?preview=1&tema=' + id + '" target="_blank" rel="noopener">👁 ver no site</a></div>';
        }).join('') + '</div>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Termina em</span><input type="datetime-local" data-bind="campanha.fim" value="' + esc(cp.fim || '') + '"></label>' +
          '<label class="field"><span>Texto da faixa</span>' + inp('campanha.texto', cp.texto || '', 'placeholder="' + esc(RB.CAMPANHAS[temaAt].texto) + '"') + '</label>' +
          '<label class="field"><span>Avisos de venda a cada (segundos)</span>' + num('campanha.intervalo', cp.intervalo ?? 18, 'min="8" max="120"') + '</label>' +
          '<label class="check" style="align-self:end;margin-bottom:12px"><input type="checkbox" data-bind="campanha.vendas"' + (cp.vendas !== false ? ' checked' : '') + '> Mostrar avisos "Vendeu iPhone…"</label>' +
        '</div>' +
        '<p class="hint">Ao trocar de campanha, o texto da faixa e a data final vão para o padrão da nova (dá para mudar depois). Coloque *entre asteriscos* o trecho que fica destacado.</p>' +
      '</div>' +

      cartaoPapaiNoel() +

      '<div class="a-card"><h3>⭐ Promoção do topo da página inicial</h3>' +
        '<p class="hint">Aparecem aqui os aparelhos marcados com <b>⭐ Topo</b> na aba iPhones. Com mais de um, vira um carrossel que passa sozinho.</p>' +
        '<div class="topo-lista">' + (cat.produtos.filter(RB.noTopo).map((p) =>
          '<span class="topo-item">' + esc(RB.nomeProduto(p) + ' · ' + p.cor + ' · ' + money(p.preco)) +
          ' <button type="button" data-tira="' + esc(p.id) + '" title="Tirar do topo">×</button></span>').join('') ||
          '<span class="hint">Nenhum aparelho marcado. Use o botão ⭐ Topo na lista de aparelhos.</span>') + '</div>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Texto da faixa</span>' + inp('promocao.faixa', pr.faixa || '', 'placeholder="Oferta da semana"') + '</label>' +
        '</div>' +
        '<label class="field"><span>Frase da promoção</span>' + inp('promocao.texto', pr.texto || '', 'placeholder="Ex.: Últimas unidades com 10% off"') + '</label>' +
        '<p class="hint">Para mostrar preço "de/por" e a % de desconto, preencha o "Preço de riscado" no cadastro do iPhone.</p>' +
      '</div>' +

      '<div class="a-card"><div class="pop-head"><h3>📣 Pop-up de campanha</h3>' +
        '<label class="switch" title="Ligar pop-up"><input type="checkbox" data-bind="popup.ativo"' + (pp.ativo ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint" id="pop-status"></p>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Selo (opcional)</span>' + inp('popup.selo', pp.selo || '', 'placeholder="Ex.: Só esta semana"') + '</label>' +
          '<label class="field"><span>Cupom (opcional)</span>' + inp('popup.cupom', pp.cupom || '', 'placeholder="Ex.: RBTECH100"') + '</label>' +
        '</div>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Desconto do cupom</span>' + inp('popup.desconto', pp.desconto || '', 'type="number" min="0" step="1" inputmode="decimal" data-num placeholder="Ex.: 100 (0 = sem desconto, ex.: brinde)"') + '</label>' +
          '<label class="field"><span>Tipo de desconto</span><select data-bind="popup.descontoTipo">' + opt([['reais', 'R$ (valor fixo)'], ['pct', '% do valor do aparelho']], pp.descontoTipo || 'reais') + '</select></label>' +
          '<label class="field"><span>Vale para</span><select data-bind="popup.descontoEm">' + opt([['iphone', 'Só iPhones'], ['todos', 'Todos os aparelhos']], pp.descontoEm || 'iphone') + '</select></label>' +
        '</div>' +
        '<p class="hint">Com desconto, o cupom salvo pelo cliente já desconta o valor na simulação do aparelho e vai na mensagem da proposta no WhatsApp.</p>' +
        '<label class="field"><span>Título</span>' + inp('popup.titulo', pp.titulo || '', 'placeholder="Ex.: Ganhe *R$ 100 OFF* no seu iPhone"') +
          '<small class="hint">Coloque *entre asteriscos* o trecho que fica em amarelo.</small></label>' +
        '<label class="field"><span>Texto</span><textarea data-bind="popup.texto" rows="3" placeholder="Escreva aqui a promoção, as regras do cupom etc.">' + esc(pp.texto || '') + '</textarea></label>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Texto do botão</span>' + inp('popup.botaoTexto', pp.botaoTexto || '', 'placeholder="Ex.: Quero aproveitar"') + '</label>' +
          '<label class="field"><span>Ao clicar no botão</span><select data-bind="popup.acao" id="pop-acao">' +
            opt([['whatsapp', 'Abrir WhatsApp com a promoção'], ['produto', 'Abrir um iPhone'], ['vitrine', 'Ir para a vitrine'], ['link', 'Abrir um link'], ['fechar', 'Só fechar']], pp.acao || 'whatsapp') +
          '</select></label>' +
          '<label class="field" id="pop-prod"><span>iPhone</span><select data-bind="popup.produtoId"><option value="">Selecione…</option>' + optProdutos(pp.produtoId) + '</select></label>' +
          '<label class="field" id="pop-link"><span>Link</span>' + inp('popup.link', pp.link || '', 'placeholder="https://…"') + '</label>' +
        '</div>' +
        '<label class="field" id="pop-msg"><span>Mensagem que chega no seu WhatsApp</span>' +
          inp('popup.mensagem', pp.mensagem || '', 'placeholder="Olá! Quero ativar meu cupom *{cupom}* da promoção &quot;{titulo}&quot;. 🎟️"') +
          '<small class="hint">{cupom} vira o código do cupom e {titulo} o título da promoção. Em branco usa a mensagem padrão. ' +
          'Com cupom, o botão também copia o código e deixa o cupom ativo nas propostas do cliente.</small></label>' +
        '<div class="field"><span>Imagem (opcional)</span><div class="photo-add">' +
          '<span id="pop-img"></span>' +
          '<label class="btn btn-outline btn-sm">📷 Escolher imagem<input type="file" accept="image/*" id="pop-up" hidden></label>' +
          '<button type="button" class="btn btn-sm btn-outline" id="pop-img-x">Remover</button>' +
        '</div><div class="pop-enq" id="pop-enq"></div></div>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Mostrar para o cliente</span><select data-bind="popup.frequencia">' +
            opt([['sessao', 'Uma vez a cada visita'], ['dia', 'Uma vez por dia'], ['uma', 'Só uma vez'], ['sempre', 'Sempre que abrir a página']], pp.frequencia || 'sessao') +
          '</select></label>' +
          '<label class="field"><span>Abrir depois de (segundos)</span>' + num('popup.atraso', pp.atraso ?? 2, 'min="0" max="60"') + '</label>' +
          '<label class="field"><span>Começa em (opcional)</span><input type="date" data-bind="popup.inicio" value="' + esc(pp.inicio || '') + '"></label>' +
          '<label class="field"><span>Termina em (opcional)</span><input type="date" data-bind="popup.fim" value="' + esc(pp.fim || '') + '"></label>' +
        '</div>' +
        '<div class="pub-act"><button type="button" class="btn btn-ink" id="pop-ver">👁 Ver como fica</button>' +
        '<a class="btn btn-outline" href="index.html?preview=1&popup=1" target="_blank">Ver no site (pré-visualização)</a></div>' +
      '</div>';

    // Enquadramento da foto: arrastar escolhe a parte que aparece; zoom e formato da moldura (igual no site)
    const FORMATOS = [['auto', 'Automático (foto inteira)'], ['1', 'Quadrado 1:1'], ['0.8', 'Retrato 4:5'], ['0.75', 'Retrato 3:4'], ['1.6', 'Paisagem 16:10'], ['2', 'Faixa 2:1']];
    function desenharEnquadramento() {
      const box = $('#pop-enq');
      if (!box) return;
      if (!cat.popup.imagem) { box.innerHTML = ''; box.dataset.img = ''; return; }
      if (box.dataset.img === cat.popup.imagem) return; // já está na tela (não redesenha a cada tecla)
      box.dataset.img = cat.popup.imagem;
      const aj = Object.assign({ formato: 'auto', x: 50, y: 50, zoom: 1 }, cat.popup.imagemAjuste || {});
      box.innerHTML = '<div class="rbp-foto pop-enq-moldura" id="pop-moldura" title="Arraste para escolher a parte da foto"><img src="' + esc(cat.popup.imagem) + '" alt="" draggable="false"></div>' +
        '<div class="pop-enq-ctrl">' +
          '<label class="field"><span>Formato da foto</span><select id="enq-formato">' + opt(FORMATOS, String(aj.formato)) + '</select></label>' +
          '<label class="field"><span>Zoom <b id="enq-zoom-v">' + Number(aj.zoom).toFixed(1) + 'x</b></span><input type="range" id="enq-zoom" min="1" max="3" step="0.05" value="' + aj.zoom + '"></label>' +
          '<button type="button" class="btn btn-sm btn-outline" id="enq-centro">Centralizar</button>' +
        '</div>' +
        '<small class="hint">Arraste a foto para escolher a parte que aparece no pop-up. "Automático" mostra a foto inteira, do tamanho que ela for (só fotos muito altas ou muito largas são cortadas no centro).</small>';
      const mold = $('#pop-moldura'), img = mold.querySelector('img');
      const aplicar = () => RB.ajustarFoto(mold, img, aj);
      const guardar = () => { cat.popup.imagemAjuste = { formato: aj.formato, x: Math.round(aj.x * 10) / 10, y: Math.round(aj.y * 10) / 10, zoom: Math.round(aj.zoom * 100) / 100 }; salvar(); };
      img.addEventListener('load', aplicar);
      aplicar();
      $('#enq-formato').addEventListener('change', (e) => { aj.formato = e.target.value; aj.x = 50; aj.y = 50; aplicar(); guardar(); });
      $('#enq-zoom').addEventListener('input', (e) => { aj.zoom = Number(e.target.value); $('#enq-zoom-v').textContent = aj.zoom.toFixed(1) + 'x'; aplicar(); });
      $('#enq-zoom').addEventListener('change', guardar);
      $('#enq-centro').addEventListener('click', () => { Object.assign(aj, { x: 50, y: 50, zoom: 1 }); $('#enq-zoom').value = 1; $('#enq-zoom-v').textContent = '1.0x'; aplicar(); guardar(); });
      // arrastar: quanto a foto pode andar em cada direção (sobra da foto + zoom)
      let arr = null;
      const limita = (v) => Math.min(100, Math.max(0, v));
      mold.addEventListener('pointerdown', (e) => {
        const r = mold.getBoundingClientRect(), nw = img.naturalWidth || r.width, nh = img.naturalHeight || r.height;
        const s = Math.max(r.width / nw, r.height / nh), z = aj.zoom;
        arr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, ax: aj.x, ay: aj.y,
          tx: r.width * (z - 1) + (nw * s - r.width) * z, ty: r.height * (z - 1) + (nh * s - r.height) * z };
        try { mold.setPointerCapture(e.pointerId); } catch (er) { /* ignora */ }
        mold.classList.add('arrastando');
        e.preventDefault();
      });
      mold.addEventListener('pointermove', (e) => {
        if (!arr || e.pointerId !== arr.id) return;
        if (arr.tx > 0.5) aj.x = limita(arr.ax - (e.clientX - arr.x0) / arr.tx * 100);
        if (arr.ty > 0.5) aj.y = limita(arr.ay - (e.clientY - arr.y0) / arr.ty * 100);
        aplicar();
      });
      const soltar = () => { if (!arr) return; arr = null; mold.classList.remove('arrastando'); guardar(); };
      mold.addEventListener('pointerup', soltar);
      mold.addEventListener('pointercancel', soltar);
    }

    const ajustar = () => {
      $('#pop-prod').hidden = (cat.popup.acao || 'whatsapp') !== 'produto';
      $('#pop-link').hidden = cat.popup.acao !== 'link';
      $('#pop-msg').hidden = (cat.popup.acao || 'whatsapp') !== 'whatsapp';
      $('#pop-img').innerHTML = cat.popup.imagem ? '' : '<small class="hint">Sem imagem</small>';
      $('#pop-img-x').hidden = !cat.popup.imagem;
      desenharEnquadramento();
      const c = cat.campanha, dc = RB.CAMPANHAS[c.tema] || RB.CAMPANHAS.blackfriday;
      const venceu = c.fim && Date.now() > new Date(c.fim).getTime();
      $('#camp-status').innerHTML = !c.ativo ? '⚪ Desligada: o site fica no visual normal.'
        : venceu ? '🟡 ' + esc(dc.nome) + ' ligada, mas a data final já passou: o site está no visual normal. Mude o "Termina em".'
          : '🟢 ' + esc(dc.nome) + ' ligada' + (c.fim ? ' até ' + dataCurta(c.fim) : '') + ': aparece para os clientes depois de publicar.';
      const vig = RB.campanhaVigente(cat.popup);
      $('#pop-status').innerHTML = !cat.popup.ativo ? '⚪ Pop-up desligado.'
        : vig ? '🟢 Ligado: aparece para os clientes depois de publicar.' : '🟡 Ligado, mas fora das datas escolhidas.';
    };
    bind(el, ajustar);
    ajustar();
    ligarPapaiNoel(el);
    $$('[data-tema]', el).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.tema;
      if (id === cat.campanha.tema) return;
      Object.assign(cat.campanha, { tema: id, texto: RB.CAMPANHAS[id].texto, fim: RB.fimSugerido(id) });
      salvar(); renderPromocoes();
      toast(RB.CAMPANHAS[id].emoji + ' ' + RB.CAMPANHAS[id].nome + ' escolhida' + (cat.campanha.ativo ? '' : ' (ligue a chave para aparecer no site)') + '. Publique para valer.');
    }));
    $$('[data-tira]', el).forEach((b) => b.addEventListener('click', () => {
      const p = cat.produtos.find((x) => x.id === b.dataset.tira);
      if (p) { p.topo = false; salvar(); renderPromocoes(); }
    }));
    $('#pop-up').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      // foto nova: enquadra sozinha (aparece inteira, no formato dela); dá para arrastar e dar zoom depois
      try { cat.popup.imagem = await comprimir(f); cat.popup.imagemAjuste = { formato: 'auto', x: 50, y: 50, zoom: 1 }; salvar(); ajustar(); } catch (err) { toast('Não foi possível ler a imagem.', true); }
      e.target.value = '';
    });
    $('#pop-img-x').addEventListener('click', () => { cat.popup.imagem = ''; delete cat.popup.imagemAjuste; salvar(); ajustar(); });
    $('#pop-ver').addEventListener('click', () => {
      if (!cat.popup.titulo) return toast('Escreva um título para o pop-up.', true);
      RB.abrirPopup(cat, (p, fechar) => { fechar(); toast('No site, o botão vai: ' + $('#pop-acao').selectedOptions[0].textContent.toLowerCase() + '.'); });
    });
  }

  /* ---------- Papai Noel de Natal (aba Promoções) ---------- */
  // Os campos usam data-noel (e data-pres nos presentes) em vez de data-bind: a lista de presentes é um array
  // e, ao mexer em qualquer campo, a configuração inteira é gravada (sem depender do padrão do código).
  function cartaoPapaiNoel() {
    const pn = RB.configNoel(cat);
    const lista = (pn.presentes || []).slice(0, 5);
    while (lista.length < 5) lista.push({ nome: '', chance: '' });
    const v = (k) => esc(pn[k] == null ? '' : pn[k]);
    const exemplos = ['🎧 Fone Bluetooth', '🔋 Carregador portátil', '🔊 Caixinha de som', '🧲 Capinha MagSafe', '💸 R$ 100 de desconto'];
    return '<div class="a-card noel-admin"><div class="pop-head"><h3>🎅 Papai Noel de Natal · presente surpresa</h3>' +
        '<label class="switch" title="Ligar o Papai Noel"><input type="checkbox" data-noel="ativo"' + (pn.ativo ? ' checked' : '') + '><span></span></label></div>' +
        '<p class="hint">Ligado, o site abre com um desenho animado do Papai Noel voando de trenó sobre a Ponte Hercílio Luz, com neve, trilha de Natal e "Ho ho ho!", e ele tira do saco um presente surpresa para o cliente. ' +
          'Cada cliente tira <b>um presente</b>, sorteado entre os 5 abaixo pela chance de cada um. O presente fica salvo no aparelho dele, aparece na simulação do iPhone e vai junto na proposta do WhatsApp com um código <b>NOEL-XXXX</b>.</p>' +
        '<p class="hint" id="noel-status"></p>' +
        '<div class="noel-presentes">' +
          '<div class="noel-pres noel-pres-h"><span></span><small>Presente (pode começar com um emoji)</small><small>Chance</small></div>' +
          lista.map((p, i) => '<div class="noel-pres"><span class="noel-n">' + (i + 1) + '</span>' +
            '<input data-pres="' + i + '" data-campo="nome" value="' + esc(p.nome || '') + '" placeholder="Ex.: ' + esc(exemplos[i]) + '" maxlength="60">' +
            '<label class="noel-chance"><input data-pres="' + i + '" data-campo="chance" type="number" min="0" step="1" inputmode="numeric" value="' + esc(p.chance == null ? '' : p.chance) + '" placeholder="1"><b data-pct="' + i + '"></b></label></div>').join('') +
        '</div>' +
        '<p class="hint">Chance: quanto maior o número, mais vezes o presente sai (ex.: 40, 30, 15, 10, 5). A porcentagem ao lado é a chance real de cada um. Deixe o nome em branco para tirar um presente do sorteio.</p>' +
        '<label class="field"><span>Título (aparece quando o trenó pousa)</span><input data-noel="titulo" value="' + v('titulo') + '" placeholder="' + esc(RB.PAPAI_NOEL_PADRAO.titulo) + '"></label>' +
        '<label class="field"><span>Texto</span><input data-noel="texto" value="' + v('texto') + '" placeholder="' + esc(RB.PAPAI_NOEL_PADRAO.texto) + '"></label>' +
        '<label class="field"><span>Regra (aparece embaixo do presente que o cliente ganhou)</span><textarea data-noel="regra" rows="2" placeholder="' + esc(RB.PAPAI_NOEL_PADRAO.regra) + '">' + v('regra') + '</textarea></label>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Termina em</span><input type="datetime-local" data-noel="fim" value="' + v('fim') + '"><small class="hint">Em branco: até ' + esc(RB.fimSugerido('natal').slice(8, 10) + '/' + RB.fimSugerido('natal').slice(5, 7)) + ' às 23:59. Depois some sozinho.</small></label>' +
          '<div class="field"><span>Como aparece</span>' +
            '<label class="check"><input type="checkbox" data-noel="auto"' + (pn.auto !== false ? ' checked' : '') + '> Abrir sozinho quando o cliente entra no site</label>' +
            '<label class="field"><span>Quantas vezes a animação aparece</span><select data-noel="frequencia">' +
              [['uma', 'Só uma vez (até o cliente tirar o presente)'], ['visita', 'Uma vez por visita (saiu do site e voltou depois, vê de novo)'], ['sempre', 'Toda vez que abrir a página']]
                .map((o) => '<option value="' + o[0] + '"' + ((pn.frequencia || 'uma') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
            '</select></label>' +
            '<label class="check"><input type="checkbox" data-noel="som"' + (pn.som !== false ? ' checked' : '') + '> Trilha de Natal e "Ho ho ho"</label>' +
            '<label class="check"><input type="checkbox" data-noel="neve"' + (pn.neve !== false ? ' checked' : '') + '> Site inteiro nevando, pisca-pisca no topo e Papai Noel espiando atrás dos cards</label>' +
          '</div>' +
        '</div>' +
        '<label class="field"><span>Mensagem do botão "Garantir meu presente pelo WhatsApp"</span><input data-noel="mensagem" value="' + v('mensagem') + '" placeholder="Olá! Tirei *{presente}* no saco do Papai Noel do site 🎅🎁 (código {codigo}). Quero escolher meu iPhone!">' +
          '<small class="hint">{presente} vira o presente e {codigo} o código do cliente. Em branco usa a mensagem padrão.</small></label>' +
        '<div class="pub-act"><a class="btn btn-ink" href="index.html?preview=1&noel=1" target="_blank" rel="noopener">▶ Testar a animação no site</a></div>' +
        '<p class="hint">O teste usa o rascunho deste painel e não guarda presente. Para valer para os clientes, ligue a chave e publique. Antes de entregar o presente, confira o código NOEL que chegou na mensagem do cliente.</p>' +
      '</div>';
  }

  function ligarPapaiNoel(el) {
    const box = $('.noel-admin', el);
    if (!box) return;
    // grava a configuração completa na primeira mudança (o padrão do código não muda o que está no ar)
    const config = () => (cat.papaiNoel = Object.assign(clone(RB.PAPAI_NOEL_PADRAO), cat.papaiNoel || {}));
    const ajustar = () => {
      const pn = RB.configNoel(cat);
      const vivos = (pn.presentes || []).map((p, i) => ({ p, i })).filter((x) => String(x.p.nome || '').trim());
      const pesos = RB.pesosNoel(vivos.map((x) => x.p));
      const total = pesos.reduce((a, b) => a + b, 0) || 1;
      $$('[data-pct]', box).forEach((b) => { b.textContent = ''; });
      vivos.forEach((x, k) => { const b = $('[data-pct="' + x.i + '"]', box); if (b) b.textContent = Math.round((pesos[k] / total) * 100) + '%'; });
      const fim = pn.fim || RB.fimSugerido('natal');
      const dataFim = fim ? fim.slice(8, 10) + '/' + fim.slice(5, 7) + ' às ' + (fim.slice(11, 16) || '23:59') : '';
      $('#noel-status', box).innerHTML = !pn.ativo ? '⚪ Desligado: o Papai Noel não aparece no site.'
        : !vivos.length ? '🟡 Ligado, mas sem nenhum presente: escreva pelo menos um.'
          : fim && Date.now() > new Date(fim).getTime() ? '🟡 Ligado, mas a data final já passou. Mude o "Termina em".'
            : '🟢 Ligado até ' + dataFim + ' com ' + vivos.length + ' presente' + (vivos.length > 1 ? 's' : '') + ': aparece para os clientes depois de publicar.';
    };
    $$('[data-noel]', box).forEach((inp) => {
      const ev = inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        config()[inp.dataset.noel] = inp.type === 'checkbox' ? inp.checked : inp.value;
        salvar(); ajustar();
      });
    });
    $$('[data-pres]', box).forEach((inp) => inp.addEventListener('input', () => {
      const lista = [0, 1, 2, 3, 4].map((i) => {
        const nome = $('[data-pres="' + i + '"][data-campo="nome"]', box).value;
        const ch = $('[data-pres="' + i + '"][data-campo="chance"]', box).value.trim();
        return { nome, chance: ch === '' ? '' : Math.max(0, Number(ch.replace(',', '.')) || 0) };
      });
      config().presentes = lista;
      salvar(); ajustar();
    }));
    ajustar();
  }

  /* ---------- Textos do site ---------- */
  function renderTextos() {
    const el = $('[data-panel="textos"]');
    cat.textos = cat.textos || {};
    el.innerHTML =
      '<div class="a-head"><div><h2>Textos do site</h2><p class="muted">Use *asteriscos* para destacar em amarelo e {parcelas} para o número máximo de parcelas. Campo vazio volta ao texto padrão.</p></div></div>' +
      RB.TEXTOS.map((g) =>
        '<div class="a-card"><h3>' + esc(g.grupo) + '</h3>' +
        g.itens.map(([k, rotulo, padrao]) => {
          const v = cat.textos[k] != null ? cat.textos[k] : padrao;
          const longo = padrao.length > 60;
          return '<label class="field"><span>' + esc(rotulo) + '</span>' +
            (longo ? '<textarea data-bind="textos.' + k + '" rows="2">' + esc(v) + '</textarea>' : inp('textos.' + k, v)) + '</label>';
        }).join('') + '</div>'
      ).join('');
    bind(el);
  }

  /* ---------- Cliques: painel de desempenho ---------- */
  const PAINEL_KEY = 'rbtech_painel_chave';
  let periodo = '30';

  /* ---------- Clientes do RBChat (CRM) ---------- */
  const STATUS_CLI = [['novo', '🆕 Novo'], ['contatado', '📞 Contatado'], ['negociando', '🤝 Negociando'], ['comprou', '✅ Comprou'], ['perdido', '❌ Perdido']];
  let clientes = null, filtroCli = { busca: '', status: '' };
  let vistaCli = 'funil'; // 'funil' (WhatsApp, pela RB Central) ou 'rbchat' (contatos deixados no chat do site)
  const abasCli = () => '<div class="periodo cli-vistas">' +
    [['funil', '📲 Funil do WhatsApp'], ['perdas', '📉 Por que não fecharam'], ['rbchat', '💬 Contatos do RBChat']].map((v) => '<button type="button" data-vista="' + v[0] + '"' + (vistaCli === v[0] ? ' class="on"' : '') + '>' + v[1] + '</button>').join('') + '</div>';
  const ligarAbasCli = (el) => $$('[data-vista]', el).forEach((b) => b.addEventListener('click', () => { vistaCli = b.dataset.vista; renderClientes(); }));
  const MSG_CLIENTE_PADRAO = 'Olá {nome}! Aqui é da RB Tech Celulares 😊 Ficou alguma dúvida referente ao {modelo}? Estou à disposição para te ajudar!';
  const modeloMsgCliente = () => ((cat.chat || {}).msgFollowup || '').trim() || MSG_CLIENTE_PADRAO;
  // Mensagem do botão "Chamar": troca {nome} e {modelo} pelos dados do cliente
  function mensagemCliente(c, primeiro) {
    const modelo = c.interesse ? String(c.interesse).split(' / ')[0] : 'aparelho que você pesquisou no nosso site';
    return modeloMsgCliente().replace(/\{nome\}/gi, primeiro || '').replace(/\{modelo\}/gi, modelo).replace(/Olá\s+!/, 'Olá!');
  }

  function renderClientes() {
    const el = $('[data-panel="clientes"]');
    const rs = cat.rastreamento || {};
    let chave = '';
    try { chave = localStorage.getItem(PAINEL_KEY) || ''; } catch (e) { /* ignora */ }
    const pronto = rs.supabaseUrl && rs.supabaseChave && chave;
    if (pronto && vistaCli === 'funil') return renderFunil(el, rs, chave);
    if (pronto && vistaCli === 'perdas') return renderPerdas(el, rs, chave);
    el.innerHTML =
      '<div class="a-head"><div><h2>👥 Clientes</h2><p class="muted">Quem passou nome e WhatsApp no RBChat, com o último aparelho que a IA mandou. Use para o follow-up e para mandar as promoções.</p></div>' +
        (pronto ? '<div class="a-actions"><button class="btn btn-sm btn-outline" id="cli-csv">⬇️ Baixar planilha</button><button class="btn btn-sm btn-ink" id="cli-rec">↻ Atualizar</button></div>' : '') + '</div>' +
      (pronto ? abasCli() : '') +
      (pronto ? '' : rs.supabaseUrl && rs.supabaseChave
        // Supabase já configurado: falta só a chave do painel neste navegador (ex.: janela anônima ou outro aparelho)
        ? '<form class="a-card cli-chave" id="cli-chave-form"><h3>🔒 Digite a chave do painel</h3>' +
            '<p class="hint">Por segurança, a lista de clientes só abre com a chave do painel. Ela fica salva só neste navegador: numa janela anônima ou num aparelho novo é preciso digitar de novo. É a mesma chave do painel de Cliques.</p>' +
            '<div class="cli-chave-row"><input type="password" id="cli-chave" autocomplete="current-password" placeholder="Chave do painel" required><button class="btn btn-sm btn-ink" type="submit">Entrar</button></div></form>'
        : '<div class="a-card"><h3>Falta configurar</h3><p class="hint">A lista usa o mesmo Supabase do painel de <b>Cliques</b>. Configure lá (endereço, chave pública e chave do painel) e rode no Supabase o arquivo <code>supabase/clientes.sql</code> (SQL Editor › New query › cole › Run).</p></div>') +
      '<details class="a-card cli-msg"' + (pronto ? '' : ' hidden') + '><summary><h3>✏️ Mensagem do botão "Chamar"</h3></summary>' +
        '<p class="hint">Use <code>{nome}</code> para o primeiro nome do cliente e <code>{modelo}</code> para o aparelho que ele pesquisou no chat. Dá para ajustar o texto no WhatsApp antes de enviar.</p>' +
        '<textarea id="cli-msg-txt" rows="3">' + esc(modeloMsgCliente()) + '</textarea>' +
        '<div class="a-actions"><button class="btn btn-sm btn-outline" id="cli-msg-pad">Voltar ao padrão</button></div>' +
        '<p class="hint" id="cli-msg-ex"></p>' +
      '</details>' +
      '<div class="a-card cli-filtros"' + (pronto ? '' : ' hidden') + '>' +
        '<input id="cli-busca" placeholder="Buscar por nome, WhatsApp ou aparelho" value="' + esc(filtroCli.busca) + '">' +
        '<select id="cli-status"><option value="">Todos os status</option>' + STATUS_CLI.map((s) => '<option value="' + s[0] + '"' + (filtroCli.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select>' +
      '</div>' +
      '<div id="cli-lista">' + (pronto ? '<p class="hint">Carregando…</p>' : '') + '</div>';
    if (!pronto) {
      const f = $('#cli-chave-form');
      if (f) f.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = $('#cli-chave').value.trim();
        if (!v) return;
        try { localStorage.setItem(PAINEL_KEY, v); } catch (er) { /* ignora */ }
        clientes = null;
        renderClientes(); // carrega a lista; se a chave estiver errada, o aviso aparece abaixo
      });
      return;
    }
    ligarAbasCli(el);
    $('#cli-rec').addEventListener('click', () => { clientes = null; carregarClientes(rs, chave); });
    $('#cli-csv').addEventListener('click', () => baixarClientes());
    const exemplo = () => { $('#cli-msg-ex').innerHTML = '<b>Exemplo:</b> ' + esc(mensagemCliente({ interesse: 'iPhone 13 Pro 128GB' }, 'João')); };
    const mudarMsg = (v) => {
      cat.chat = cat.chat || {};
      cat.chat.msgFollowup = v.trim() === MSG_CLIENTE_PADRAO ? '' : v;
      salvar(); exemplo(); desenharClientes(rs, chave);
    };
    $('#cli-msg-txt').addEventListener('input', (e) => mudarMsg(e.target.value));
    $('#cli-msg-pad').addEventListener('click', () => { $('#cli-msg-txt').value = MSG_CLIENTE_PADRAO; mudarMsg(MSG_CLIENTE_PADRAO); });
    exemplo();
    $('#cli-busca').addEventListener('input', (e) => { filtroCli.busca = e.target.value; desenharClientes(rs, chave); });
    $('#cli-status').addEventListener('change', (e) => { filtroCli.status = e.target.value; desenharClientes(rs, chave); });
    if (clientes) desenharClientes(rs, chave); else carregarClientes(rs, chave);
  }

  async function rpcPainel(rs, nomeFn, corpo) {
    const res = await fetch(rs.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/' + nomeFn, {
      method: 'POST', headers: RB.cabecalhosSupabase(rs.supabaseChave), body: JSON.stringify(corpo)
    });
    if (!res.ok) {
      const t = await res.json().catch(() => ({}));
      if (/chave/i.test(t.message || '')) throw new Error('Chave do painel incorreta (é a mesma do painel de Cliques).');
      if (/function|schema cache|could not find/i.test(t.message || '')) throw new Error('Falta rodar o arquivo supabase/clientes.sql no Supabase (SQL Editor › New query › Run).');
      throw new Error(t.message || 'Erro ' + res.status);
    }
    return res.status === 204 ? null : res.json().catch(() => null);
  }

  async function carregarClientes(rs, chave) {
    const lista = $('#cli-lista');
    try {
      clientes = (await rpcPainel(rs, 'painel_clientes', { chave })) || [];
      desenharClientes(rs, chave);
    } catch (e) {
      if (/chave do painel incorreta/i.test(e.message)) { // chave errada: esquece e pede de novo
        try { localStorage.removeItem(PAINEL_KEY); } catch (er) { /* ignora */ }
        renderClientes();
        const f = $('#cli-chave-form');
        if (f) f.insertAdjacentHTML('beforeend', '<p class="err">Chave do painel incorreta. Tente de novo.</p>');
        return;
      }
      if (lista) lista.innerHTML = '<div class="a-card err-card">Não foi possível carregar: ' + esc(e.message) + '</div>';
    }
  }

  const foneBonito = (z) => { const m = String(z || '').match(/^55(\d{2})(\d{4,5})(\d{4})$/); return m ? '(' + m[1] + ') ' + m[2] + '-' + m[3] : z; };
  const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

  function desenharClientes(rs, chave) {
    const lista = $('#cli-lista');
    if (!lista || !clientes) return;
    const b = filtroCli.busca.trim().toLowerCase();
    const itens = clientes.filter((c) => (!filtroCli.status || c.status === filtroCli.status) &&
      (!b || [c.nome, c.whatsapp, c.interesse, c.entrada, c.notas].join(' ').toLowerCase().includes(b)));
    const cont = {};
    clientes.forEach((c) => (cont[c.status] = (cont[c.status] || 0) + 1));
    lista.innerHTML =
      '<div class="kpis2 cli-kpis">' + [['', 'clientes salvos', clientes.length]].concat(STATUS_CLI.slice(0, 4).map((s) => [s[0], s[1], cont[s[0]] || 0]))
        .map((k, i) => '<div class="kpi2' + (i === 0 ? ' kpi2-gold' : '') + '"><strong>' + k[2] + '</strong><span>' + k[1] + '</span></div>').join('') + '</div>' +
      (itens.length ? itens.map((c) => {
        const primeiro = String(c.nome || '').split(' ')[0];
        const msg = mensagemCliente(c, primeiro);
        return '<div class="a-card cli" data-id="' + c.id + '">' +
          '<div class="cli-top"><div><b class="cli-nome">' + esc(c.nome) + '</b><span class="cli-zap">' + esc(foneBonito(c.whatsapp)) + '</span></div>' +
            '<a class="btn btn-sm cli-wa" target="_blank" rel="noopener" href="https://wa.me/' + esc(c.whatsapp) + '?text=' + encodeURIComponent(msg) + '">💬 Chamar</a></div>' +
          '<dl class="cli-dl">' +
            '<dt>Interesse</dt><dd>' + (c.interesse ? '📱 ' + esc(c.interesse) : '<span class="muted">—</span>') + '</dd>' +
            (c.entrada ? '<dt>Entrada</dt><dd>🔁 ' + esc(c.entrada) + '</dd>' : '') +
            '<dt>Último contato</dt><dd>' + quando(c.atualizado_em) + (c.criado_em !== c.atualizado_em ? ' <span class="muted">· desde ' + quando(c.criado_em).split(',')[0] + '</span>' : '') + '</dd>' +
          '</dl>' +
          '<div class="cli-acoes"><select class="cli-st">' + STATUS_CLI.map((s) => '<option value="' + s[0] + '"' + (c.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select>' +
            '<input class="cli-notas" placeholder="Anotações do follow-up…" value="' + esc(c.notas || '') + '">' +
            '<button class="btn btn-sm btn-outline cli-del" title="Apagar">🗑</button></div>' +
        '</div>';
      }).join('') : '<div class="a-card"><p class="hint">' + (clientes.length ? 'Nenhum cliente com esse filtro.' : 'Ainda não tem clientes. Eles aparecem aqui quando passam nome e WhatsApp no RBChat.') + '</p></div>');
    $$('.cli', lista).forEach((card) => {
      const id = Number(card.dataset.id);
      const c = clientes.find((x) => x.id === id);
      const salvarCli = async (corpo, okMsg) => {
        try { await rpcPainel(rs, 'painel_cliente_salvar', Object.assign({ chave, p_id: id }, corpo)); if (okMsg) toast(okMsg); }
        catch (e) { toast(e.message, true); }
      };
      $('.cli-st', card).addEventListener('change', (e) => { c.status = e.target.value; salvarCli({ p_status: c.status }, 'Status salvo.'); desenharClientes(rs, chave); });
      $('.cli-notas', card).addEventListener('change', (e) => { c.notas = e.target.value; salvarCli({ p_notas: c.notas }, 'Anotação salva.'); });
      $('.cli-del', card).addEventListener('click', () => {
        if (!confirm('Apagar ' + c.nome + ' da lista de clientes?')) return;
        clientes = clientes.filter((x) => x.id !== id);
        salvarCli({ p_apagar: true }, 'Cliente apagado.'); desenharClientes(rs, chave);
      });
    });
  }

  /* ---------- Funil do WhatsApp: site → WhatsApp → venda (dados da RB Central, no mesmo Supabase) ---------- */
  const CENTRAL_URL = 'https://rbcentral.vercel.app';
  const SIT = {
    loja_sem_responder: ['🔴', 'Loja sem responder', 'Cliente esperando há mais de 30 min'],
    cliente_sumiu: ['🟠', 'Cliente sumiu', 'A loja respondeu e o cliente está há mais de 24 h sem responder'],
    nao_buscou: ['🟡', 'Fechou e não buscou', 'Passaram 2 dias do dia combinado e nenhuma venda foi registrada'],
    fechado: ['🤝', 'Fechou', 'Combinou a compra; falta pagar ou buscar'],
    aguardando_loja: ['💬', 'Mensagem nova', 'Chegou há menos de 30 min'],
    em_conversa: ['🗨️', 'Em conversa', 'Conversa em andamento'],
    comprou: ['✅', 'Comprou', 'Venda registrada no sistema ou marcada por você'],
    perdido: ['❌', 'Perdido', 'Desistiu ou ficou 7 dias sem responder'],
    clicou: ['👻', 'Clicou e não mandou', 'Tocou no WhatsApp do site e a mensagem não chegou em 2 h (sem número para chamar)']
  };
  const ORDEM_SIT = ['loja_sem_responder', 'cliente_sumiu', 'nao_buscou', 'fechado', 'aguardando_loja', 'em_conversa', 'comprou', 'perdido'];
  const ETAPAS_WA = [['novo', 'Novo'], ['em_atendimento', 'Em atendimento'], ['orcamento', 'Orçamento'], ['negociando', 'Negociando'], ['fechado', 'Fechado'], ['comprou', 'Comprou'], ['perdido', 'Perdido'], ['pos_venda', 'Pós-venda']];
  let funil = null, filtroFunil = '';
  const MOTIVO_NOME = {
    preco: 'Preço / achou caro', pagamento: 'Forma de pagamento', troca: 'Valor da troca', estoque: 'Não tinha o modelo, cor ou capacidade',
    aparelho: 'Estado do aparelho', confianca: 'Garantia ou confiança', concorrente: 'Comprou em outro lugar', demora_loja: 'Demora da loja para responder',
    entrega: 'Prazo, entrega ou distância', desistiu: 'Desistiu / não precisa mais', sumiu: 'Sumiu sem dar pista', outro: 'Outro'
  };

  const haQuanto = (d) => {
    const min = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (min < 60) return min <= 1 ? 'agora' : min + ' min';
    if (min < 48 * 60) return Math.round(min / 60) + ' h';
    return Math.round(min / 1440) + ' dias';
  };
  const dataCurta = (d) => (d ? String(d).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
  const deOnde = (h) => {
    const x = String(h || '').toLowerCase();
    if (!x || x === 'direto') return 'acesso direto';
    if (/instagram/.test(x)) return 'Instagram';
    if (/facebook|fb\./.test(x)) return 'Facebook';
    if (/google/.test(x)) return 'Google';
    if (/whatsapp|wa\.me/.test(x)) return 'WhatsApp';
    if (/tiktok/.test(x)) return 'TikTok';
    return x;
  };
  const reaisF = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function renderFunil(el, rs, chave) {
    el.innerHTML =
      '<div class="a-head"><div><h2>👥 Clientes</h2><p class="muted">Quem quer comprar iPhone e conversou no WhatsApp da loja: o que viu no site, o que falou no WhatsApp e em que pé está. A RB Central lê as conversas e atualiza sozinha.</p></div>' +
        '<div class="a-actions"><button class="btn btn-sm btn-ink" id="fu-rec">↻ Atualizar</button></div></div>' +
      abasCli() +
      '<div id="fu-lista"><p class="hint">Carregando…</p></div>';
    ligarAbasCli(el);
    $('#fu-rec').addEventListener('click', () => { funil = null; carregarFunil(rs, chave); });
    if (funil) desenharFunil(rs, chave); else carregarFunil(rs, chave);
  }

  async function carregarFunil(rs, chave) {
    const lista = $('#fu-lista');
    try {
      funil = (await rpcPainel(rs, 'painel_funil_whatsapp', { chave, p_dias: 30 })) || { contatos: [], cliques_sem_mensagem: [] };
      desenharFunil(rs, chave);
    } catch (e) {
      const msg = /supabase\/clientes\.sql/.test(e.message)
        ? 'Falta rodar o SQL da RB Central no Supabase (arquivo supabase/central_conversas.sql do repositório Rbcentral). Ele cria o funil do WhatsApp.'
        : e.message;
      if (lista) lista.innerHTML = '<div class="a-card err-card">Não foi possível carregar o funil: ' + esc(msg) + '</div>';
    }
  }

  // o pedido que vai pronto para a RB Central (o dono confere e toca em enviar; a mensagem só sai no Confirmar)
  function pedidoFollowup(c) {
    const quem = (c.nome || 'o cliente') + ' (' + c.numero + ')';
    const base = 'Leia a conversa de WhatsApp com ' + quem + ' e prepare ';
    const fim = ', para eu confirmar.';
    switch (c.situacao) {
      case 'loja_sem_responder': case 'aguardando_loja': return base + 'a resposta para o que ele perguntou' + fim;
      case 'cliente_sumiu': return base + 'uma mensagem de follow-up (ele parou de responder), retomando o aparelho e o valor que conversamos, curta e sem pressão' + fim;
      case 'nao_buscou': return base + 'um lembrete educado de que o aparelho está separado esperando por ele' + (c.retirada_em ? ' (combinado para ' + dataCurta(c.retirada_em) + ')' : '') + ' e pergunte quando ele pode vir' + fim;
      case 'fechado': return base + 'uma mensagem confirmando o dia e o horário de buscar ou pagar' + fim;
      case 'perdido': return base + 'uma última mensagem para tentar recuperar a venda, sem insistir' + fim;
      case 'comprou': return base + 'uma mensagem de pós-venda perguntando se está tudo certo com o aparelho' + fim;
      default: return base + 'a próxima mensagem' + fim;
    }
  }

  function cartaoFunil(c) {
    const s = SIT[c.situacao] || SIT.em_conversa;
    const tempo = {
      loja_sem_responder: 'Cliente esperando há ' + haQuanto(c.ultimo_contato),
      aguardando_loja: 'Cliente mandou há ' + haQuanto(c.ultimo_contato),
      cliente_sumiu: 'Sem resposta do cliente há ' + haQuanto(c.ultimo_contato),
      nao_buscou: 'Fechou' + (c.retirada_em ? ' · combinado para ' + dataCurta(c.retirada_em) : '') + ' · ainda sem venda registrada',
      fechado: 'Fechou' + (c.retirada_em ? ' · combinado para ' + dataCurta(c.retirada_em) : ''),
      comprou: c.venda_em ? 'Venda registrada em ' + quando(c.venda_em) : 'A conversa mostra a compra concluída',
      perdido: 'Último contato há ' + haQuanto(c.ultimo_contato)
    }[c.situacao] || 'Último contato há ' + haQuanto(c.ultimo_contato);
    const site = c.site;
    const linhaSite = site ? '🌐 veio do ' + esc(deOnde(site.origem)) +
      ((site.produtos || []).length ? ' · viu ' + site.produtos.map((p) => esc(p.nome) + (p.vezes > 1 ? ' (' + p.vezes + 'x)' : '')).join(', ') : '') +
      (site.cliques ? ' · ' + site.cliques + (site.cliques === 1 ? ' clique' : ' cliques') : '') +
      (site.whatsapp ? ' · tocou no WhatsApp ' + quando(site.whatsapp.quando) + (site.whatsapp.detalhe ? ' <span class="muted">(' + esc(site.whatsapp.origem || '') + ': ' + esc(site.whatsapp.detalhe) + ')</span>' : '') : '')
      : '';
    const etapaSel = '<select class="fu-etapa" title="Etiqueta"><option value="auto"' + (c.etapa_fixa ? '' : ' selected') + '>🤖 IA decide' + (c.etapa_fixa ? '' : ' (agora: ' + esc((ETAPAS_WA.find((e) => e[0] === c.etapa) || [0, c.etapa])[1]) + ')') + '</option>' +
      ETAPAS_WA.map((e) => '<option value="' + e[0] + '"' + (c.etapa_fixa && c.etapa === e[0] ? ' selected' : '') + '>🏷️ ' + e[1] + '</option>').join('') + '</select>';
    return '<div class="a-card cli fu" data-numero="' + esc(c.numero) + '">' +
      '<div class="cli-top"><div><b class="cli-nome">' + esc(c.nome || foneBonito(c.numero)) + '</b><span class="cli-zap">' + esc(foneBonito(c.numero)) + '</span></div>' +
        '<span class="fu-sit sit-' + esc(c.situacao) + '" title="' + esc(s[2]) + '">' + s[0] + ' ' + s[1] + '</span></div>' +
      '<p class="fu-tempo">' + esc(tempo) + '</p>' +
      '<dl class="cli-dl">' +
        (linhaSite ? '<dt>Site</dt><dd>' + linhaSite + '</dd>' : '') +
        (c.rbchat ? '<dt>RBChat</dt><dd>💬 deixou o contato' + (c.rbchat.interesse ? ': ' + esc(c.rbchat.interesse) : '') + (c.rbchat.entrada ? ' · entrada ' + esc(c.rbchat.entrada) : '') + '</dd>' : '') +
        '<dt>WhatsApp</dt><dd>' + (c.interesse ? '📱 ' + esc(c.interesse) + (Number(c.valor) > 0 ? ' · ' + reaisF(c.valor) : '') : '') + (c.resumo ? (c.interesse ? ' — ' : '') + esc(c.resumo) : (c.msgs_novas > 0 ? '<span class="muted">a IA ainda vai ler esta conversa</span>' : '')) + '</dd>' +
        (c.proxima_acao && !/comprou|perdido/.test(c.situacao) ? '<dt>Próximo passo</dt><dd>➡️ ' + esc(c.proxima_acao) + '</dd>' : '') +
        (c.situacao === 'perdido' ? '<dt>Por que perdeu</dt><dd>' + (c.motivo_perda ? '📉 ' + esc(MOTIVO_NOME[c.motivo_perda] || c.motivo_perda) + (c.motivo_detalhe ? ' — ' + esc(c.motivo_detalhe) : '') + ' <span class="muted">(' + (c.motivo_certeza === 'certo' ? 'o cliente disse' : 'dedução da IA') + ')</span>' : '<span class="muted">a IA ainda vai analisar</span>') + '</dd>' : '') +
        (c.ultima_msg ? '<dt>Última</dt><dd>' + (c.ultima_de === 'cliente' ? 'Cliente' : 'Loja') + ': “' + esc(c.ultima_msg) + '”</dd>' : '') +
      '</dl>' +
      '<div class="cli-acoes">' + etapaSel +
        '<button type="button" class="btn btn-sm btn-outline fu-ver">Ver conversa</button>' +
        '<a class="btn btn-sm btn-ink" target="_blank" rel="noopener" href="' + CENTRAL_URL + '/?pedir=' + encodeURIComponent(pedidoFollowup(c)) + '">↗ Follow-up pela Central</a></div>' +
      '<div class="fu-conversa" hidden></div>' +
    '</div>';
  }

  function cartaoClique(k) {
    return '<div class="a-card cli fu fu-anon"><div class="cli-top"><div><b class="cli-nome">Visitante do site</b><span class="cli-zap">sem número</span></div>' +
      '<span class="fu-sit sit-clicou">' + SIT.clicou[0] + ' ' + SIT.clicou[1] + '</span></div>' +
      '<p class="fu-tempo">Tocou no WhatsApp ' + esc(quando(k.quando)) + ' · veio do ' + esc(deOnde(k.veio_de)) + '</p>' +
      '<dl class="cli-dl">' + (k.produto ? '<dt>Aparelho</dt><dd>📱 ' + esc(k.produto) + '</dd>' : '') +
        (k.detalhe ? '<dt>Proposta</dt><dd>' + esc(k.detalhe) + '</dd>' : '') + '<dt>Botão</dt><dd>' + esc(k.botao || '—') + '</dd></dl></div>';
  }

  function desenharFunil(rs, chave) {
    const lista = $('#fu-lista');
    if (!lista || !funil) return;
    const contatos = funil.contatos || [], cliques = funil.cliques_sem_mensagem || [];
    const cont = { clicou: cliques.length };
    contatos.forEach((c) => (cont[c.situacao] = (cont[c.situacao] || 0) + 1));
    const chips = ORDEM_SIT.concat(['clicou']).filter((k) => cont[k] || ['loja_sem_responder', 'cliente_sumiu', 'nao_buscou'].includes(k));
    const itens = filtroFunil === 'clicou' ? [] : contatos
      .filter((c) => !filtroFunil || c.situacao === filtroFunil)
      .sort((a, b) => ORDEM_SIT.indexOf(a.situacao) - ORDEM_SIT.indexOf(b.situacao) || new Date(b.ultimo_contato) - new Date(a.ultimo_contato));
    lista.innerHTML =
      '<div class="fu-chips">' +
        '<button type="button" class="fu-chip' + (filtroFunil ? '' : ' on') + '" data-sit=""><strong>' + contatos.length + '</strong> Todos</button>' +
        chips.map((k) => '<button type="button" class="fu-chip sit-' + k + (filtroFunil === k ? ' on' : '') + '" data-sit="' + k + '" title="' + esc(SIT[k][2]) + '"><strong>' + (cont[k] || 0) + '</strong> ' + SIT[k][0] + ' ' + SIT[k][1] + '</button>').join('') +
      '</div>' +
      (filtroFunil && SIT[filtroFunil] ? '<p class="hint">' + esc(SIT[filtroFunil][2]) + '.</p>' : '') +
      (filtroFunil === 'clicou'
        ? (cliques.length ? cliques.map(cartaoClique).join('') : '<div class="a-card"><p class="hint">Ninguém desistiu no meio do caminho nos últimos 30 dias. 👍</p></div>')
        : itens.length ? itens.map(cartaoFunil).join('')
          : '<div class="a-card"><p class="hint">' + (contatos.length ? 'Ninguém nessa situação agora. 👍' : 'Ainda não tem conversas de quem quer comprar iPhone. Elas aparecem aqui quando os clientes mandam mensagem no WhatsApp da loja (a leitura do WhatsApp é ligada na RB Central).') + '</p></div>') +
      '<p class="hint">Prazos: loja sem responder depois de 30 min · cliente sumido depois de 24 h · perdido depois de 7 dias · fechou e não buscou 2 dias depois do dia combinado. "Comprou" fica certo quando a venda é registrada no sistema de OS com o mesmo WhatsApp.</p>';
    $$('.fu-chip', lista).forEach((b) => b.addEventListener('click', () => { filtroFunil = b.dataset.sit; desenharFunil(rs, chave); }));
    $$('.fu[data-numero]', lista).forEach((card) => {
      const numero = card.dataset.numero;
      const c = contatos.find((x) => x.numero === numero);
      $('.fu-etapa', card).addEventListener('change', async (e) => {
        try {
          await rpcPainel(rs, 'central_wa_etiquetar', { chave, p_numero: numero, p_etapa: e.target.value });
          toast(e.target.value === 'auto' ? 'A IA volta a escolher a etiqueta.' : 'Etiqueta salva.');
          funil = null; carregarFunil(rs, chave);
        } catch (er) { toast(er.message, true); }
      });
      $('.fu-ver', card).addEventListener('click', async () => {
        const box = $('.fu-conversa', card);
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false; box.innerHTML = '<p class="hint">Carregando…</p>';
        try {
          const d = await rpcPainel(rs, 'central_wa_conversa', { chave, p_numero: numero, p_limite: 40 });
          const msgs = (d && d.mensagens) || [];
          box.innerHTML = msgs.length ? msgs.map((m) => '<div class="fu-msg ' + (m.de_mim ? 'loja' : 'cliente') + '"><span>' + esc(m.texto) + '</span><small>' + esc(quando(m.criado)) + '</small></div>').join('') : '<p class="hint">Sem mensagens guardadas.</p>';
        } catch (er) { box.innerHTML = '<p class="err">' + esc(er.message) + '</p>'; }
      });
      if (!c) card.remove();
    });
  }

  /* ---------- Por que os clientes não fecharam (relatório de perdas, feito pela IA da RB Central) ---------- */
  let perdas = null, diasPerdas = 30;
  const tempoMin = (m) => (m === null || m === undefined ? '—' : m < 60 ? Math.round(m) + ' min' : m < 48 * 60 ? (m / 60).toFixed(m < 600 ? 1 : 0).replace('.', ',') + ' h' : Math.round(m / 1440) + ' dias');

  function renderPerdas(el, rs, chave) {
    el.innerHTML =
      '<div class="a-head"><div><h2>👥 Clientes</h2><p class="muted">Por que os clientes que queriam comprar iPhone não fecharam. A IA da RB Central lê a conversa de cada venda perdida e anota o motivo.</p></div>' +
        '<div class="a-actions"><button class="btn btn-sm btn-ink" id="pe-rec">↻ Atualizar</button></div></div>' +
      abasCli() +
      '<div class="periodo pe-dias">' + [[7, '7 dias'], [30, '30 dias'], [90, '90 dias']].map((d) => '<button type="button" data-dias="' + d[0] + '"' + (diasPerdas === d[0] ? ' class="on"' : '') + '>' + d[1] + '</button>').join('') + '</div>' +
      '<div id="pe-lista"><p class="hint">Carregando…</p></div>';
    ligarAbasCli(el);
    $$('[data-dias]', el).forEach((b) => b.addEventListener('click', () => { diasPerdas = Number(b.dataset.dias); perdas = null; renderPerdas(el, rs, chave); }));
    $('#pe-rec').addEventListener('click', () => { perdas = null; carregarPerdas(rs, chave); });
    if (perdas && perdas.dias === diasPerdas) desenharPerdas(); else carregarPerdas(rs, chave);
  }

  async function carregarPerdas(rs, chave) {
    const lista = $('#pe-lista');
    try {
      perdas = await rpcPainel(rs, 'central_wa_relatorio_perdas', { chave, p_dias: diasPerdas });
      desenharPerdas();
    } catch (e) {
      const msg = /supabase\/clientes\.sql/.test(e.message) ? 'Falta rodar de novo o SQL da RB Central no Supabase (supabase/central_conversas.sql do repositório Rbcentral).' : e.message;
      if (lista) lista.innerHTML = '<div class="a-card err-card">Não foi possível carregar o relatório: ' + esc(msg) + '</div>';
    }
  }

  function desenharPerdas() {
    const lista = $('#pe-lista');
    if (!lista || !perdas) return;
    const p = perdas, motivos = p.motivos || [], com = motivos.reduce((s, m) => s + Number(m.qtd || 0), 0);
    const pedir = 'Faça o relatório de por que os clientes não fecharam nos últimos ' + p.dias + ' dias, com o que fazer para vender mais.';
    const pr = p.primeira_resposta_min || {};
    lista.innerHTML =
      '<div class="kpis2 cli-kpis">' + [
        [p.conversas, 'conversas de iPhone'], [p.compraram, '✅ compraram'], [p.perdidos, '❌ não fecharam'],
        [p.conversao_pct === null || p.conversao_pct === undefined ? '—' : p.conversao_pct + '%', 'conversão (das decididas)'],
        [p.valor_perdido > 0 ? reaisF(p.valor_perdido) : '—', 'em propostas perdidas']
      ].map((k, i) => '<div class="kpi2' + (i === 0 ? ' kpi2-gold' : '') + '"><strong>' + esc(String(k[0])) + '</strong><span>' + k[1] + '</span></div>').join('') + '</div>' +
      '<div class="a-card"><h3>📉 Motivos</h3>' +
        (com ? motivos.map((m) => {
          const pct = Math.round(100 * m.qtd / com);
          return '<div class="pe-mot"><div class="pe-mot-top"><b>' + esc(MOTIVO_NOME[m.motivo] || m.motivo) + '</b><span>' + m.qtd + ' · ' + pct + '%' + (m.valor > 0 ? ' · ' + reaisF(m.valor) : '') + '</span></div>' +
            '<div class="pe-barra"><i style="width:' + pct + '%"></i></div>' +
            (m.exemplos || []).map((e) => '<p class="pe-ex">“' + esc(e.detalhe || '') + '” <span class="muted">— ' + esc(e.nome || foneBonito(e.numero)) + (e.interesse ? ' · ' + esc(e.interesse) : '') + '</span></p>').join('') + '</div>';
        }).join('') : '<p class="hint">' + (p.perdidos ? 'A IA ainda não analisou os clientes perdidos.' : 'Nenhuma venda perdida nesse período. 👍') + '</p>') +
        (p.sem_motivo ? '<p class="hint">' + p.sem_motivo + (p.sem_motivo === 1 ? ' cliente perdido ainda está' : ' clientes perdidos ainda estão') + ' sem motivo: a IA da RB Central analisa quando você abre o CRM lá ou pede o relatório.</p>' : '') +
      '</div>' +
      '<div class="a-card"><h3>⏱️ Tempo até a 1ª resposta da loja</h3><dl class="cli-dl">' +
        '<dt>Quem comprou</dt><dd>' + tempoMin(pr.compraram) + '</dd><dt>Quem não fechou</dt><dd>' + tempoMin(pr.perdidos) + '</dd></dl>' +
        '<p class="hint">Mediana do tempo entre a primeira mensagem do cliente e a primeira resposta da loja.</p></div>' +
      ((p.aparelhos || []).length ? '<div class="a-card"><h3>📱 Aparelhos</h3><dl class="cli-dl">' + p.aparelhos.map((a) => '<dt>' + esc(a.aparelho) + '</dt><dd>' + a.perdidos + ' não fecharam · ' + a.compraram + ' compraram</dd>').join('') + '</dl></div>' : '') +
      ((p.origem_site || []).length ? '<div class="a-card"><h3>🌐 De onde vieram (pelo site)</h3><dl class="cli-dl">' + p.origem_site.map((o) => '<dt>' + esc(deOnde(o.origem)) + '</dt><dd>' + o.total + (o.total === 1 ? ' conversa' : ' conversas') + ' · ' + o.compraram + ' compraram · ' + o.perdidos + ' não fecharam</dd>').join('') + '</dl></div>' : '') +
      '<div class="a-card"><h3>🧠 Análise com sugestões</h3><p class="hint">A IA da RB Central cruza esses números e diz o que mudar para vender mais.</p>' +
        '<a class="btn btn-sm btn-ink" target="_blank" rel="noopener" href="' + CENTRAL_URL + '/?pedir=' + encodeURIComponent(pedir) + '">↗ Pedir a análise na Central</a></div>';
  }

  function baixarClientes() {
    if (!clientes) return;
    const col = ['nome', 'whatsapp', 'interesse', 'entrada', 'status', 'notas', 'criado_em', 'atualizado_em'];
    const csv = [col.join(';')].concat(clientes.map((c) => col.map((k) => '"' + String(c[k] == null ? '' : c[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'clientes-rbtech-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function renderCliques() {
    const el = $('[data-panel="cliques"]');
    cat.rastreamento = cat.rastreamento || { supabaseUrl: '', supabaseChave: '' };
    const rs = cat.rastreamento;
    let chave = '';
    try { chave = localStorage.getItem(PAINEL_KEY) || ''; } catch (e) { /* ignora */ }
    const lim0 = RB.limparSupabase(rs.supabaseUrl, rs.supabaseChave);
    if (lim0.url !== (rs.supabaseUrl || '') || lim0.chave !== (rs.supabaseChave || '')) {
      rs.supabaseUrl = lim0.url; rs.supabaseChave = lim0.chave; salvar();
    }
    const pronto = rs.supabaseUrl && rs.supabaseChave;
    el.innerHTML =
      '<div class="a-head"><div><h2>Cliques e propostas</h2><p class="muted">Quantas vezes cada iPhone foi aberto e quantas propostas foram enviadas para o WhatsApp.</p></div>' +
      '<div class="periodo" role="tablist">' + [['1', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['0', 'Tudo']].map(([v, t]) =>
        '<button data-per="' + v + '" class="' + (v === periodo ? 'on' : '') + '">' + t + '</button>').join('') + '</div>' +
      '<button class="btn btn-sm btn-outline" id="atualizar">↻ Atualizar</button></div>' +
      '<div id="dash">' + (pronto && chave ? '<p class="hint">Carregando…</p>' : '') + '</div>' +
      '<details class="a-card" ' + (pronto && chave ? '' : 'open') + '><summary><h3>⚙️ Configuração do registro de cliques</h3></summary>' +
        '<ol class="steps-cfg">' +
          '<li>Crie uma conta grátis em <a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a> e um projeto novo.</li>' +
          '<li>No projeto, abra <b>SQL Editor</b>, cole o conteúdo do arquivo <code>supabase/rastreamento.sql</code> do repositório, troque <code>TROQUE-ESTA-CHAVE</code> por uma senha sua e clique em <b>Run</b>.</li>' +
          '<li>Em <b>Project Settings › API Keys</b>, copie a chave pública (<b>anon</b> ou <b>publishable</b>); a <b>Project URL</b> fica em <b>Project Settings › Data API</b>. Cole as duas abaixo e publique o site.</li>' +
          '<li>Digite a senha que você escolheu no passo 2 em "Chave do painel".</li>' +
        '</ol>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Project URL</span>' + inp('rastreamento.supabaseUrl', rs.supabaseUrl || '', 'placeholder="https://xxxx.supabase.co"') + '</label>' +
          '<label class="field"><span>Chave pública (anon ou publishable)</span>' + inp('rastreamento.supabaseChave', rs.supabaseChave || '', 'placeholder="eyJhbGciOi… ou sb_publishable_…"') + '</label>' +
        '</div>' +
        '<label class="field"><span>Chave do painel (fica só neste navegador)</span><input type="password" id="painel-chave" value="' + esc(chave) + '" autocomplete="off"></label>' +
        '<button class="btn btn-sm btn-ink" id="painel-ok">Salvar e carregar</button>' +
      '</details>';
    bind(el, (campo) => {
      if (!/^rastreamento\./.test(campo.dataset.bind || '')) return;
      const lim = RB.limparSupabase(cat.rastreamento.supabaseUrl, cat.rastreamento.supabaseChave);
      if (lim.url !== cat.rastreamento.supabaseUrl || lim.chave !== cat.rastreamento.supabaseChave) {
        cat.rastreamento.supabaseUrl = lim.url;
        cat.rastreamento.supabaseChave = lim.chave;
        campo.value = campo.dataset.bind.endsWith('Url') ? lim.url : lim.chave;
        salvar();
        toast('Ajustei o que foi colado: deixei só o endereço/chave.');
      }
    });
    $$('[data-per]', el).forEach((b) => b.addEventListener('click', () => { periodo = b.dataset.per; renderCliques(); }));
    $('#atualizar', el).addEventListener('click', () => renderCliques());
    $('#painel-ok').addEventListener('click', () => {
      try { localStorage.setItem(PAINEL_KEY, $('#painel-chave').value.trim()); } catch (e) { /* ignora */ }
      renderCliques();
    });
    if (pronto && chave) carregarPainel(rs, chave);
  }

  async function carregarPainel(rs, chave) {
    const dash = $('#dash');
    let desde = null;
    if (periodo !== '0') {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (Number(periodo) - 1));
      desde = d.toISOString();
    }
    let dados;
    try {
      const res = await fetch(rs.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/painel_resumo', {
        method: 'POST',
        headers: RB.cabecalhosSupabase(rs.supabaseChave),
        body: JSON.stringify({ chave, desde })
      });
      if (!res.ok) {
        const t = await res.json().catch(() => ({}));
        throw new Error(/chave/i.test(t.message || '') ? 'Chave do painel incorreta.' : (t.message || 'Erro ' + res.status));
      }
      dados = await res.json();
    } catch (e) {
      dash.innerHTML = '<div class="a-card err-card">Não foi possível carregar: ' + esc(e.message) +
        (/chave/i.test(e.message) ? '<p class="hint">A chave do painel é a senha que você colocou no fim do script <code>supabase/rastreamento.sql</code> (linha <code>convert_to(\'…\'</code>). ' +
          'Se você não trocou, ela ainda é <b>TROQUE-ESTA-CHAVE</b>. Para definir uma nova, rode o script de novo no SQL Editor do Supabase com a senha que quiser.</p>' : '') + '</div>';
      $('[data-panel="cliques"] details').open = true;
      return;
    }
    const t = dados.totais || {};
    const porId = {};
    cat.produtos.forEach((p) => (porId[p.id] = p));
    const prods = (dados.produtos || []).map((x) => {
      const p = porId[x.produto_id];
      return Object.assign({}, x, { p, nome: p ? RB.nomeProduto(p) : (x.produto_nome || x.produto_id), sub: p ? p.cor + ' · ' + p.condicao + ' · ' + money(p.preco) : 'aparelho removido' });
    });
    const maxV = Math.max(1, ...prods.map((x) => x.cliques));
    const maxI = Math.max(1, ...prods.map((x) => x.whatsapp));
    const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
    const tile = (valor, rotulo, destaque) => '<div class="kpi2' + (destaque ? ' kpi2-gold' : '') + '"><strong>' + valor + '</strong><span>' + rotulo + '</span></div>';
    const barra = (v, max, cls) => '<div class="trk"><div class="' + cls + '" style="width:' + (v ? Math.max(6, (v / max) * 100) : 0) + '%"></div></div>';
    const ultimo = dados.ultimo ? new Date(dados.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const vis = t.visitas || 0, cli = t.cliques || 0, prop = t.propostas || 0;
    dash.innerHTML =
      '<div class="kpis2">' +
        tile(cli, 'visualizações de aparelhos') +
        tile(prop, 'propostas enviadas no WhatsApp', true) +
        tile(pct(prop, cli), 'das visualizações viram proposta') +
        tile(prods.length, 'aparelhos com cliques') +
      '</div>' +
      '<div class="funil a-card"><h3>Do site até o WhatsApp</h3>' +
        [['Entraram no site', vis], ['Abriram um aparelho', cli], ['Enviaram proposta', prop]].map(([r, v], k, arr) =>
          '<div class="fn"><span>' + r + '</span>' + barra(v, Math.max(1, arr[0][1], arr[1][1]), k === 2 ? 'fill-w' : 'fill-g') + '<b>' + v + '</b></div>').join('') +
        '<p class="hint">Outros cliques no WhatsApp (botões gerais e consultoria): <b>' + (t.whatsapp_geral || 0) + '</b> · cliques no pop-up: <b>' + (t.popup || 0) + '</b></p>' +
      '</div>' +
      '<div class="nota-dev">👁 <b>Este aparelho não entra na contagem</b> porque está logado no admin, assim seus testes não inflam os números. ' +
        'Para testar, abra o site numa <b>aba anônima</b> (ou em outro celular) e depois toque em <b>Atualizar</b>.' + (ultimo ? '<br>Último clique registrado: <b>' + ultimo + '</b>.' : '') + '</div>' +
      '<p class="hint expl"><b>Visualizações</b> = vezes que a página do aparelho foi aberta. <b>Propostas</b> = clientes que montaram a proposta e foram até o WhatsApp (confirmaram o aviso final). <b>Taxa</b> = propostas ÷ visualizações.</p>' +
      (prods.length
        ? '<div class="pcards">' + prods.map((x) =>
            '<div class="pc">' +
              '<div class="pc-top"><span class="pc-img">' + (x.p ? RB.imagemProduto(x.p, true) : '') + '</span>' +
                '<div><strong>' + esc(x.nome) + '</strong><small>' + esc(x.sub) + '</small></div></div>' +
              '<div class="pc-nums">' +
                '<div><span>Visualizações</span><b>' + x.cliques + '</b>' + barra(x.cliques, maxV, 'fill-g') + '</div>' +
                '<div><span>Propostas</span><b class="gold">' + x.whatsapp + '</b>' + barra(x.whatsapp, maxI, 'fill-w') + '</div>' +
                '<div><span>Taxa</span><b>' + pct(x.whatsapp, x.cliques) + '</b></div>' +
              '</div>' +
            '</div>').join('') + '</div>'
        : '<div class="a-card"><p class="hint">Ainda não há cliques neste período.</p></div>') +
      (dados.ultimas && dados.ultimas.length
        ? '<div class="a-card"><h3>Últimas propostas enviadas</h3><div class="ult">' + dados.ultimas.map((u) =>
            '<div><b>' + esc(porId[u.produto_id] ? RB.nomeProduto(porId[u.produto_id]) + ' · ' + porId[u.produto_id].cor : (u.produto_nome || '')) + '</b><span>' + esc(u.detalhe || '') + '</span><small>' +
            new Date(u.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '</small></div>').join('') + '</div></div>'
        : '') +
      '<button class="btn btn-sm btn-danger" id="zerar">🗑 Zerar contagem</button>';
    $('#zerar').addEventListener('click', async () => {
      if (!confirm('Apagar todos os cliques registrados? Isso não pode ser desfeito.')) return;
      try {
        const r = await fetch(rs.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/painel_zerar', {
          method: 'POST', headers: RB.cabecalhosSupabase(rs.supabaseChave), body: JSON.stringify({ chave })
        });
        if (r.status === 404) throw new Error('Rode de novo o script supabase/rastreamento.sql no Supabase para ativar esta opção.');
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).message) || 'Erro ' + r.status);
        toast('Contagem zerada.'); renderCliques();
      } catch (e) { toast(e.message, true); }
    });
  }

  /* ---------- Publicar ---------- */
  function lerGH() {
    try { return JSON.parse(localStorage.getItem(GH_KEY)) || {}; } catch (e) { return {}; }
  }

  // Normaliza e confere a conexão antes de usar; devolve { cfg, erro }
  function validarGH(c) {
    const cfg = {
      repo: String(c.repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, ''),
      branch: String(c.branch || '').trim(),
      token: String(c.token || '').replace(/\s+/g, '')
    };
    // token colado no campo Branch: move para o lugar certo
    if (/^(github_pat_|ghp_)/.test(cfg.branch.replace(/\s+/g, '')) && !/^(github_pat_|ghp_)/.test(cfg.token)) {
      cfg.token = cfg.branch.replace(/\s+/g, '');
      cfg.branch = '';
    }
    if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) return { cfg, erro: 'Repositório deve ficar como dono/nome, ex.: rbtechcelulares-lang/RB-TECH-CELULARES.' };
    if (/[:\s]|supabase|^https?/i.test(cfg.branch)) return { cfg, erro: 'O campo Branch deve ficar vazio (parece que foi colado outro texto nele).' };
    if (!cfg.token) return { cfg, erro: 'Cole o token do GitHub.' };
    if (/^(sb_|eyJ)/.test(cfg.token)) return { cfg, erro: 'Esse token é uma chave do Supabase. Aqui vai o token do GitHub (começa com github_pat_).' };
    if (!/^(github_pat_|ghp_)/.test(cfg.token)) return { cfg, erro: 'O token do GitHub começa com github_pat_. Apague o campo Token (o navegador pode ter colocado sua senha nele) e cole o token.' };
    return { cfg, erro: '' };
  }

  function renderPublicar() {
    const el = $('[data-panel="publicar"]');
    const gh = Object.assign({ repo: 'rbtechcelulares-lang/RB-TECH-CELULARES', branch: '', token: '' }, lerGH());
    if (/^(github_pat_|ghp_)/.test(gh.branch || '') && !/^(github_pat_|ghp_)/.test(gh.token || '')) { gh.token = gh.branch; gh.branch = ''; }
    if (/[:\s]|supabase|^(github_pat_|ghp_)/i.test(gh.branch || '')) gh.branch = ''; // corrige texto colado no lugar errado
    if (gh.token && !/^(github_pat_|ghp_)/.test(gh.token)) gh.token = ''; // senha preenchida pelo navegador
    el.innerHTML =
      '<div class="a-head"><div><h2>Publicar alterações</h2>' +
      '<p class="muted">Publicar grava o catálogo e as fotos no GitHub. A Vercel atualiza o site em cerca de 1 minuto.</p></div></div>' +
      '<div class="a-card pub">' +
        '<p class="pub-status">' + (temAlteracoes() ? '🟡 Há alterações não publicadas.' : '🟢 Tudo publicado.') + '</p>' +
        '<div class="pub-act"><a class="btn btn-outline" href="index.html?preview=1" target="_blank">Pré-visualizar</a>' +
        '<button class="btn btn-gold" id="pub">Publicar no site</button></div>' +
        '<div class="field" id="pub-senha-box" hidden><span>Senha do admin (para publicar)</span>' +
          '<input type="password" id="pub-senha" autocomplete="current-password"></div>' +
        '<p class="hint" id="pub-modo">Verificando forma de publicação…</p>' +
        '<div id="pub-log" class="pub-log" hidden></div>' +
      '</div>' +
      '<div class="a-card" id="srv-info" hidden><h3>🔒 Publicar sem token (recomendado)</h3>' +
        '<p class="hint">Guarde o token do GitHub <b>uma única vez na Vercel</b>. Depois disso o admin publica só com a sua senha, em qualquer computador ou celular.</p>' +
        '<ol class="steps-cfg">' +
          '<li>Na Vercel, abra o projeto <b>rb-tech-celulares</b> › <b>Settings</b> › <b>Environment Variables</b>.</li>' +
          '<li><b>Key</b>: <code>GITHUB_TOKEN</code> · <b>Value</b>: o seu token <code>github_pat_…</code> · marque <b>Production</b> (e Preview) e clique em <b>Save</b>.</li>' +
          '<li>Vá em <b>Deployments</b>, no último deploy clique em <b>⋯ › Redeploy</b>.</li>' +
          '<li>Volte aqui e recarregue a página: deve aparecer "Publicação pelo servidor ativada".</li>' +
        '</ol>' +
      '</div>' +
      '<details class="a-card" id="gh-card"><summary><h3>Conexão pelo token neste navegador</h3></summary>' +
      '<div>' +
        '<p class="hint">Feito uma vez em cada computador ou celular. O token fica salvo só neste navegador.</p>' +
        '<ol class="steps-cfg">' +
          '<li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com › criar token (fine-grained)</a>, logado na conta dona do repositório.</li>' +
          '<li><b>Token name</b>: "Admin site"; <b>Expiration</b>: o maior prazo disponível (ou "No expiration").</li>' +
          '<li><b>Repository access</b>: <i>Only select repositories</i> › <b>RB-TECH-CELULARES</b>.</li>' +
          '<li><b>Permissions › Repository permissions › Contents</b>: <b>Read and write</b>.</li>' +
          '<li>Clique em <b>Generate token</b>, copie o código que começa com <code>github_pat_</code> e cole abaixo.</li>' +
        '</ol>' +
        '<div class="ed-grid">' +
          '<label class="field"><span>Repositório</span><input id="gh-repo" value="' + esc(gh.repo) + '"></label>' +
          '<label class="field"><span>Branch (opcional)</span><input id="gh-branch" value="' + esc(gh.branch) + '" placeholder="em branco = branch principal do repositório"></label>' +
        '</div>' +
        '<label class="field"><span>Token do GitHub</span><input id="gh-token" class="mascarado" type="text" name="gh-token-rb" value="' + esc(gh.token) + '" placeholder="cole aqui o github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore></label>' +
        '<div class="pub-act"><button class="btn btn-sm btn-ink" id="gh-test">Testar conexão</button>' +
        '<button class="btn btn-sm btn-outline" id="gh-save">Salvar conexão</button></div>' +
        '<p class="hint" id="gh-res"></p>' +
      '</div></details>' +
      '<div class="a-card"><h3>Backup</h3><p class="hint">Baixe uma cópia do catálogo ou restaure um backup.</p>' +
        '<div class="pub-act"><button class="btn btn-sm btn-outline" id="exp">Baixar backup (.json)</button>' +
        '<label class="btn btn-sm btn-outline">Restaurar backup<input type="file" accept=".json,application/json" id="imp" hidden></label>' +
        '<button class="btn btn-sm btn-danger" id="desc">Descartar rascunho</button></div>' +
      '</div>';

    modoServidor().then((ok) => {
      if (!$('#pub-modo')) return;
      $('#pub-modo').innerHTML = ok
        ? '🔒 Publicação pelo servidor ativada: não precisa de token, só da senha do admin.'
        : motivoServidor === 'variavel'
          ? '⚠️ O servidor está no ar, mas a Vercel não tem o GITHUB_TOKEN deste projeto. Confira o passo a passo abaixo (projeto certo, nome exato e Redeploy).'
          : '⚠️ A função de publicação não respondeu neste endereço (' + location.host + '). Use o endereço do projeto principal e faça um Redeploy na Vercel.';
      $('#srv-info').hidden = ok;
      $('#gh-card').open = !ok;
      if (ok && !senhaSessao) $('#pub-senha-box').hidden = false;
    });
    const pegarGH = () => ({ repo: $('#gh-repo').value.trim(), branch: $('#gh-branch').value.trim(), token: $('#gh-token').value.trim() });
    $('#gh-save').addEventListener('click', () => {
      const { cfg, erro } = validarGH(pegarGH());
      if (erro) return toast(erro, true);
      localStorage.setItem(GH_KEY, JSON.stringify(cfg));
      $('#gh-branch').value = cfg.branch; $('#gh-token').value = cfg.token;
      toast('Conexão salva neste navegador.');
    });
    $('#gh-test').addEventListener('click', async () => {
      const res = $('#gh-res');
      const { cfg, erro } = validarGH(pegarGH());
      $('#gh-branch').value = cfg.branch; $('#gh-token').value = cfg.token;
      if (erro) { res.innerHTML = '❌ ' + esc(erro); return; }
      res.textContent = 'Testando…';
      try {
        const r = await fetch('https://api.github.com/repos/' + cfg.repo, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' } });
        if (r.status === 401) throw new Error('Token inválido ou expirado. Gere um novo token e cole de novo.');
        if (r.status === 404) throw new Error('O token não tem acesso a ' + cfg.repo + '. Em "Repository access", selecione esse repositório.');
        const d = await r.json();
        if (!d.permissions || !d.permissions.push) throw new Error('O token só lê o repositório. Em Permissions › Contents, escolha "Read and write".');
        localStorage.setItem(GH_KEY, JSON.stringify(cfg));
        $('#gh-repo').value = cfg.repo; $('#gh-branch').value = cfg.branch; $('#gh-token').value = cfg.token;
        res.innerHTML = '✅ Conexão funcionando. Publicando na branch <b>' + esc(cfg.branch || d.default_branch) + '</b>. Já pode publicar.';
      } catch (e) {
        res.innerHTML = '❌ ' + esc(e.message);
      }
    });
    $('#pub').addEventListener('click', () => publicar(pegarGH()));
    $('#exp').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(cat, null, 2)], { type: 'application/json' }));
      a.download = 'catalogo-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    });
    $('#imp').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const d = JSON.parse(await file.text());
        if (!d.produtos || !d.avaliacao || !d.pagamento || !d.loja) throw new Error('formato');
        cat = d; salvar(); toast('Backup restaurado no rascunho.'); renderPublicar();
      } catch (err) { toast('Arquivo inválido.', true); }
    });
    $('#desc').addEventListener('click', () => {
      if (!confirm('Descartar todas as alterações não publicadas e voltar ao que está no ar?')) return;
      localStorage.removeItem(RB.DRAFT_KEY);
      localStorage.removeItem(PUB_KEY);
      cat = clone(publicado);
      atualizarBarra(); renderPublicar(); toast('Rascunho descartado.');
    });
  }

  function b64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  async function gh(cfg, path, metodo, corpo) {
    const res = await fetch('https://api.github.com/repos/' + cfg.repo + '/contents/' + path + (metodo === 'GET' && cfg.branch ? '?ref=' + encodeURIComponent(cfg.branch) : ''), {
      method: metodo,
      headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: corpo ? JSON.stringify(corpo) : undefined
    });
    if (metodo === 'GET' && res.status === 404) return null;
    if (!res.ok) {
      const t = await res.json().catch(() => ({}));
      throw new Error((res.status === 401 ? 'Token inválido ou expirado. ' : res.status === 403 || res.status === 404 ? 'Sem permissão no repositório. ' : '') + (t.message || res.status));
    }
    return res.json();
  }

  async function publicar(cfg0) {
    const servidor = await modoServidor();
    let gravar;
    if (servidor) {
      if (!senhaSessao) senhaSessao = ($('#pub-senha') && $('#pub-senha').value) || '';
      if (!senhaSessao) { toast('Digite a senha do admin para publicar.', true); if ($('#pub-senha-box')) { $('#pub-senha-box').hidden = false; $('#pub-senha').focus(); } return; }
      gravar = async (caminho, conteudo, mensagem) => {
        const r = await fetch('api/publicar', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ senha: senhaSessao, caminho, conteudo, mensagem })
        });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) { senhaSessao = ''; if ($('#pub-senha-box')) $('#pub-senha-box').hidden = false; }
        if (!r.ok) throw new Error(d.erro || 'Erro ' + r.status);
      };
    } else {
      const { cfg, erro } = validarGH(cfg0);
      if (erro) { toast(erro, true); const r = $('#gh-res'); if (r) r.innerHTML = '❌ ' + esc(erro); return; }
      localStorage.setItem(GH_KEY, JSON.stringify(cfg));
      gravar = async (caminho, conteudo, mensagem) => {
        const atual = caminho === 'data/catalogo.json' ? await gh(cfg, caminho, 'GET') : null;
        await gh(cfg, caminho, 'PUT', { message: mensagem, content: conteudo, branch: cfg.branch || undefined, sha: atual ? atual.sha : undefined });
      };
    }
    const log = $('#pub-log');
    const btn = $('#pub');
    log.hidden = false; log.innerHTML = '';
    const linha = (t) => { log.innerHTML += '<div>' + esc(t) + '</div>'; };
    btn.classList.add('disabled');
    try {
      // 1) envia fotos novas (ainda em data URL)
      const pendentes = [];
      cat.produtos.forEach((p) => (p.fotos || []).forEach((f, i) => { if (String(f).startsWith('data:')) pendentes.push({ p, i }); }));
      for (let k = 0; k < pendentes.length; k++) {
        const { p, i } = pendentes[k];
        const data = p.fotos[i];
        const ext = data.startsWith('data:image/webp') ? 'webp' : 'jpg';
        const caminho = 'img/produtos/' + p.id + '-' + Date.now().toString(36) + k + '.' + ext;
        linha('Enviando foto ' + (k + 1) + ' de ' + pendentes.length + '…');
        await gravar(caminho, data.split(',')[1], 'Foto: ' + RB.nomeProduto(p));
        p.fotos[i] = caminho;
        salvar();
      }
      if (cat.popup && String(cat.popup.imagem || '').startsWith('data:')) {
        const data = cat.popup.imagem;
        const caminho = 'img/promo/popup-' + Date.now().toString(36) + '.' + (data.startsWith('data:image/webp') ? 'webp' : 'jpg');
        linha('Enviando imagem do pop-up…');
        await gravar(caminho, data.split(',')[1], 'Imagem do pop-up');
        cat.popup.imagem = caminho;
        salvar();
      }
      // 2) grava o catálogo
      linha('Gravando catálogo…');
      await gravar('data/catalogo.json', b64(JSON.stringify(cat, null, 2) + '\n'), 'Atualiza catálogo pelo painel admin');
      localStorage.setItem(PUB_KEY, JSON.stringify(cat));
      publicado = clone(cat);
      linha('✅ Publicado! O site atualiza em cerca de 1 minuto.');
      toast('Publicado com sucesso!');
      atualizarBarra();
      $('.pub-status').textContent = '🟢 Tudo publicado.';
    } catch (e) {
      linha('❌ ' + e.message);
      toast('Falha ao publicar: ' + e.message, true);
    } finally {
      btn.classList.remove('disabled');
    }
  }

})();
