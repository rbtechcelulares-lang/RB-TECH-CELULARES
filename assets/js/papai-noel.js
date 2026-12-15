/* RB Tech Celulares — Papai Noel de Natal voando sobre a Ponte Hercílio Luz.
 *
 * Desenho animado em 2D: a arte é pintada (assets/noel/*.webp) e a animação roda num canvas por
 * cima do fundo: neve caindo em três camadas, o trenó cruzando o céu com rastro de brilho, o
 * "Ho ho ho" e o presente que sai do saco, cai na tela, treme e abre com confete.
 * Trilha sonora e voz do Papai Noel geradas no ElevenLabs (assets/noel/*.mp3).
 *
 * iniciar(host, opcoes) é assíncrona (espera as imagens) e devolve
 *   { tirar(), destruir(), ligarSom(bool), retomarSom(), pular() }.
 * opcoes: cor (0-4, cor do confete), som (bool), audio (AudioContext já liberado por um toque), aoSom(tocando),
 *         balao (elemento HTML que segue a cabeça do Noel), aoPousar(), aoAbrir()
 */

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const faixa = (t, a, b) => clamp01((t - a) / (b - a));
const suave = (x) => x * x * (3 - 2 * x);
const saiCubica = (x) => 1 - Math.pow(1 - x, 3);
const entraCubica = (x) => x * x * x;
const mix = (a, b, x) => a + (b - a) * x;
const aleat = (a, b) => a + Math.random() * (b - a);
const bezier = (p0, p1, p2, p3, s) => {
  const r = 1 - s;
  return r * r * r * p0 + 3 * r * r * s * p1 + 3 * r * s * s * p2 + s * s * s * p3;
};
const bezierD = (p0, p1, p2, p3, s) => {
  const r = 1 - s;
  return 3 * r * r * (p1 - p0) + 6 * r * s * (p2 - p1) + 3 * s * s * (p3 - p2);
};

const PASTA = new URL('../noel/', import.meta.url);
const VERSAO = new URL(import.meta.url).search; // ?v=... do site, para o cache acompanhar
const arquivo = (nome) => new URL(nome + VERSAO, PASTA).href;

export function suportado() {
  try { return !!document.createElement('canvas').getContext('2d'); } catch (e) { return false; }
}

// Cores dos presentes (o confete puxa a cor do presente sorteado)
export const CORES_PRESENTE = [
  { caixa: 0xd4202f, fita: 0xf4c542 },
  { caixa: 0x1c8a4a, fita: 0xe8323f },
  { caixa: 0x2456c9, fita: 0xf4c542 },
  { caixa: 0xe9b949, fita: 0xc8102e },
  { caixa: 0xf5f1ea, fita: 0xd4202f }
];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// Pontos no desenho do trenó (frações da imagem, com o trenó virado para a direita)
const CABECA = { x: 0.18, y: 0.07 }; // cabeça do Papai Noel (onde nasce o balão)
const PATINS = { x: 0.17, y: 0.92 };  // de onde sai o rastro de brilho

// Logo da RB Tech na água, embaixo da ponte (frações do desenho de fundo: centro e largura)
const LOGO = { largo: { x: 0.5, y: 0.705, w: 0.13 }, alto: { x: 0.5, y: 0.69, w: 0.3 } };

// Linha do tempo da chegada (segundos)
const T = { ida: [0.4, 4.0], volta: [4.2, 7.0], hoho: 6.4, pula: 7.9, pousa: 8.9, botao: 9.4 };
// Linha do tempo do presente (segundos depois do toque)
const G = { pega: 0.3, solta: 0.8, cai: 1.8, treme: 2.05, abre: 2.9 };
// Papai Noel em pé: onde fica o presente na mão (pose "tirando") e o assento dele no trenó
const MAO = { x: 0.139, y: 0.084, w: 0.26 };
const ASSENTO = { x: 0.17, y: 0.55 };

/* ---------- Som: trilha e voz (arquivos) + sinos e brilho sintetizados ---------- */
function criarSom(ctxDado, ligado) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC && !ctxDado) return null;
  let ctx;
  try { ctx = ctxDado || new AC(); } catch (e) { return null; }
  const mestre = ctx.createGain();
  mestre.gain.value = ligado ? 1 : 0;
  mestre.connect(ctx.destination);
  const efeitos = ctx.createGain(); efeitos.gain.value = 0.5; efeitos.connect(mestre);
  const trilha = ctx.createGain(); trilha.gain.value = 0; trilha.connect(mestre);
  const voz = ctx.createGain(); voz.gain.value = 1; voz.connect(mestre);
  const fontes = new Set();
  let fonteTrilha = null;

  function tocar(buf, destino, loop) {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = !!loop;
    src.connect(destino);
    src.onended = () => fontes.delete(src);
    fontes.add(src);
    src.start();
    return src;
  }
  function sino(t0, f, vol) {
    [1, 2.76, 5.4].forEach((mult, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol / (i + 1.4), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4 / (i + 1));
      o.connect(g); g.connect(efeitos);
      o.start(t0); o.stop(t0 + 0.45);
    });
  }
  function nota(t0, f, dur, vol, tipo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(efeitos);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  return {
    ctx,
    rodando: () => ctx.state === 'running',
    aoMudar(fn) { ctx.onstatechange = () => fn(ctx.state === 'running'); fn(ctx.state === 'running'); },
    retomar() { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    ligar(v) { mestre.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, 0.05); },
    decodificar(ab) {
      return new Promise((ok, erro) => {
        try {
          const p = ctx.decodeAudioData(ab, ok, erro);
          if (p && p.then) p.then(ok, erro);
        } catch (e) { erro(e); }
      });
    },
    trilha(buf) {
      if (fonteTrilha) return;
      fonteTrilha = tocar(buf, trilha, true);
      const t0 = ctx.currentTime;
      trilha.gain.cancelScheduledValues(t0);
      trilha.gain.setValueAtTime(0.0001, t0);
      trilha.gain.linearRampToValueAtTime(0.42, t0 + 2.2);
    },
    // baixa a trilha um pouco enquanto o Papai Noel fala
    voz(buf, vol) {
      if (ctx.state !== 'running') return;
      voz.gain.value = vol;
      const t0 = ctx.currentTime;
      trilha.gain.cancelScheduledValues(t0);
      trilha.gain.setTargetAtTime(0.22, t0, 0.08);
      trilha.gain.setTargetAtTime(0.42, t0 + buf.duration, 0.5);
      tocar(buf, voz, false);
    },
    chacoalho() {
      const t0 = ctx.currentTime + 0.01;
      for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) sino(t0 + k * 0.16 + Math.random() * 0.08, 2000 + Math.random() * 1500, 0.2);
    },
    magia() {
      const t0 = ctx.currentTime + 0.02;
      nota(t0, 110, 0.4, 0.3, 'sine');
      [1046.5, 1318.5, 1568, 2093, 2637, 3136].forEach((f, i) => nota(t0 + 0.05 + i * 0.07, f, 1.1, 0.12));
      for (let i = 0; i < 14; i++) nota(t0 + 0.4 + Math.random() * 1.2, 2500 + Math.random() * 3000, 0.4, 0.04, 'sine');
    },
    parar() {
      const t0 = ctx.currentTime;
      mestre.gain.cancelScheduledValues(t0);
      mestre.gain.setTargetAtTime(0, t0, 0.08);
      setTimeout(() => fontes.forEach((s) => { try { s.stop(); } catch (e) { /* já parou */ } }), 400);
    },
    fechar() { try { ctx.close(); } catch (e) { /* ignora */ } }
  };
}

/* ---------- Carregamento ---------- */
function imagem(src) {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => ok(img));
    img.onerror = () => erro(new Error('Imagem não carregou: ' + src));
    img.src = src;
  });
}
const comPrazo = (p, ms) => Promise.race([p, new Promise((_, erro) => setTimeout(() => erro(new Error('Demorou demais para carregar')), ms))]);

// Bolinha de luz desfocada, desenhada uma vez e reaproveitada (neve, brilho e halo)
function bolinha(cor, tam) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
  gr.addColorStop(0, cor.replace('A', '1'));
  gr.addColorStop(0.35, cor.replace('A', '.55'));
  gr.addColorStop(1, cor.replace('A', '0'));
  g.fillStyle = gr;
  g.fillRect(0, 0, tam, tam);
  return c;
}

/* ---------- Cena ---------- */
export async function iniciar(host, opcoes = {}) {
  const op = opcoes;
  const largo = () => window.innerWidth / window.innerHeight >= 0.9;
  const fundoCerto = () => {
    if (!largo()) return 'fundo-alto.webp';
    return window.innerWidth * Math.min(window.devicePixelRatio || 1, 2) > 2300 ? 'fundo-largo-4k.webp' : 'fundo-largo.webp';
  };

  let tg = null; // hora do toque em "Tirar meu presente"
  // som: começa a baixar junto com as imagens, mas a cena não espera por ele
  const som = criarSom(op.audio, op.som !== false);
  let somAtivo = op.som !== false;
  const buffers = {};
  let vozPendente = false; // o "Ho ho ho" passou com o som ainda bloqueado: toca quando liberar
  // Celular só libera som depois de um toque: o Papai Noel espera esse toque para chegar já com música
  // (se ninguém tocar em 12 s, a animação segue sem som)
  let esperando = op.esperar !== false; // o Papai Noel só chega quando o cliente toca em "Quero meu presente
  if (som) {
    som.retomar(); // em alguns navegadores já toca sem precisar de toque
    som.aoMudar((ok) => {
      if (ok && vozPendente && buffers.hohoho && somAtivo && tg === null) { vozPendente = false; som.voz(buffers.hohoho, 1); }
      if (op.aoSom) op.aoSom(ok);
    });
  }
  if (som) {
    ['trilha', 'hohoho'].forEach((n) => {
      fetch(arquivo(n + '.mp3')).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((ab) => som.decodificar(ab))
        .then((buf) => { buffers[n] = buf; if (n === 'trilha' && !destruido) som.trilha(buf); })
        .catch((e) => console.warn('Som do Papai Noel não carregou:', n, e));
    });
  }

  let destruido = false;
  let nomeFundo = fundoCerto();
  const logoImg = imagem(new URL('../../img/marca/logo-marca.webp', import.meta.url).href).catch(() => null);
  const [imgFundo, treno, presenteImg, trenoVazio, noelEmPe, noelTirando, noelMao] = await comPrazo(Promise.all([
    imagem(arquivo(nomeFundo)), imagem(arquivo('treno.webp')), imagem(arquivo('presente.webp')),
    imagem(arquivo('treno-vazio.webp')), imagem(arquivo('noel-empe.webp')), imagem(arquivo('noel-tirando.webp')), imagem(arquivo('noel-tirando-mao.webp'))
  ]), 20000).catch((e) => { if (som && !op.audio) som.fechar(); throw e; });

  const fundo = document.createElement('div');
  fundo.className = 'noel-fundo';
  const palco = document.createElement('div');
  palco.className = 'noel-palco';
  fundo.appendChild(palco);
  let imgAtual = imgFundo;
  palco.style.backgroundImage = 'url("' + imgFundo.src + '")';
  const logo = await logoImg;
  if (logo) {
    palco.insertAdjacentHTML('beforeend',
      '<div class="noel-holofotes"><i></i><i></i><i></i><i></i></div><b class="noel-logo-luz"></b>' +
      '<img class="noel-logo noel-logo-reflexo" alt=""><img class="noel-logo" alt="">');
    palco.querySelectorAll('img').forEach((im) => { im.src = logo.src; });
  }
  const canvas = document.createElement('canvas');
  host.appendChild(fundo);
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, U = 0, dpr = 1;
  const neve = [];
  function enquadrar() {
    W = window.innerWidth; H = window.innerHeight;
    U = Math.min(W, H * 1.25);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // neve proporcional à tela
    const alvo = Math.round(Math.min(420, Math.max(90, (W * H) / 4200)));
    while (neve.length < alvo) neve.push(floco(true));
    neve.length = alvo;
    const novo = fundoCerto();
    if (novo !== nomeFundo) { // girou o celular: troca o desenho de fundo
      nomeFundo = novo;
      imagem(arquivo(novo)).then((img) => { if (!destruido) { imgAtual = img; palco.style.backgroundImage = 'url("' + img.src + '")'; montarPalco(); } }).catch(() => {});
    }
    montarPalco();
  }
  // Encaixa o desenho na tela (como background "cover") e põe a logo embaixo da ponte, com holofotes.
  // Tudo em "em", com 1em = 1% da largura do desenho, para acompanhar o zoom e qualquer tamanho de tela.
  function montarPalco() {
    const bw = fundo.clientWidth || W, bh = fundo.clientHeight || H;
    const iw = imgAtual.naturalWidth, ih = imgAtual.naturalHeight;
    const k = Math.max(bw / iw, bh / ih), pw = iw * k, ph = ih * k;
    Object.assign(palco.style, { width: pw + 'px', height: ph + 'px', left: (bw - pw) * 0.5 + 'px', top: (bh - ph) * 0.62 + 'px', fontSize: pw / 100 + 'px' });
    if (!logo) return;
    const L = LOGO[nomeFundo.startsWith('fundo-alto') ? 'alto' : 'largo'];
    const ar = ih / iw, lw = L.w * 100, lh = lw * (logo.naturalHeight / logo.naturalWidth);
    const cx = L.x * 100, cy = L.y * 100 * ar;
    const pos = (el, x, y, w, h) => Object.assign(el.style, { left: x + 'em', top: y + 'em', width: w + 'em', height: h == null ? 'auto' : h + 'em' });
    const [refl, lg] = palco.querySelectorAll('img');
    pos(lg, cx - lw / 2, cy - lh / 2, lw);
    pos(refl, cx - lw / 2, cy + lh / 2 + lw * 0.02, lw);
    pos(palco.querySelector('.noel-logo-luz'), cx - lw * 1.1, cy - lh * 0.95, lw * 2.2, lh * 1.9);
    palco.querySelectorAll('.noel-holofotes i').forEach((el, i) => {
      const sx = cx + lw * [-1.25, -0.5, 0.5, 1.25][i], sy = cy + lh * 1.05 + lw * 0.1;
      const ax = cx + lw * [0.25, 0.1, -0.1, -0.25][i], ay = cy - lh * 0.15;
      const len = Math.hypot(ax - sx, ay - sy) * 1.35, larg = lw * 0.6;
      pos(el, sx, sy - larg / 2, len, larg);
      el.style.setProperty('--a', Math.atan2(ay - sy, ax - sx) + 'rad');
      el.style.animationDelay = (-i * 1.7) + 's';
    });
  }
  function floco(espalhar) {
    const camada = Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2;
    const r = camada === 0 ? aleat(0.7, 1.5) : camada === 1 ? aleat(1.5, 2.6) : aleat(2.8, 5);
    return {
      camada, r,
      x: Math.random() * (W || 400), y: espalhar ? Math.random() * (H || 800) : -10,
      vy: (camada === 0 ? aleat(16, 28) : camada === 1 ? aleat(32, 55) : aleat(65, 105)),
      ox: aleat(8, 26) * (camada + 1) * 0.5, f: aleat(0.3, 0.9), fase: Math.random() * 6.3,
      a: camada === 0 ? aleat(0.35, 0.6) : camada === 1 ? aleat(0.55, 0.8) : aleat(0.7, 0.95)
    };
  }
  enquadrar();
  window.addEventListener('resize', enquadrar);

  const flocoImg = bolinha('rgba(255,255,255,A)', 32);
  const ouroImg = bolinha('rgba(255,214,120,A)', 64);
  const brancoImg = bolinha('rgba(255,250,235,A)', 64);
  const halo = bolinha('rgba(255,200,120,A)', 128);

  const brilhos = [];
  const confetes = [];
  const poeira = [];
  const corP = CORES_PRESENTE[op.cor] || CORES_PRESENTE[0];
  const coresConfete = ['#f5c542', '#ffe9a8', '#e3263a', '#ffffff', '#2fbf71', hex(corP.caixa), hex(corP.fita)];

  let relogio = 0, ultimo = performance.now(), raf = 0;
  tg = null; // hora do toque em "Tirar meu presente"
  let avisouPouso = false, abriu = false, falou = false, chacoalhou = false, pulou = false, pousou = false;
  let aoAbrirResolve = null;
  let presente = null; // { x0, y0 } de onde saiu do saco

  const yParado = () => (W / H < 0.8 ? 0.33 : 0.36);
  const larguraTreno = (k) => Math.min(k * U * (W / H < 0.8 ? 1.15 : 1), W * 0.96); // no celular em pé, um pouco maior

  // Onde está o trenó no tempo t: posição do centro, largura, inclinação e para que lado olha
  function trenoEm(t) {
    if (t < T.ida[0]) return null;
    if (t < T.ida[1]) { // longe, cruzando o céu da direita para a esquerda
      const s = faixa(t, T.ida[0], T.ida[1]);
      const X = [1.25, 0.82, 0.35, -0.32], Y = [0.3, 0.1, 0.27, 0.14];
      return pose(X, Y, s, larguraTreno(0.36), 0.95);
    }
    if (t < T.volta[0]) return null;
    const sv = saiCubica(faixa(t, T.volta[0], T.volta[1]));
    const yp = yParado();
    let p;
    if (t < T.volta[1]) { // volta mais perto, subindo por cima da ponte até o meio da tela
      const X = [-0.55, 0.0, 0.3, 0.5], Y = [0.78, 0.86, yp + 0.02, yp];
      p = pose(X, Y, sv, mix(larguraTreno(0.55), larguraTreno(0.84), sv), 1);
    } else { // parado no ar, balançando
      p = { x: 0.5 * W + Math.sin(t * 1.1) * 0.012 * W, y: yp * H + Math.sin(t * 2.1) * 0.012 * H, w: larguraTreno(0.84), ang: Math.sin(t * 2.1 + 1) * 0.035, virado: false, a: 1 };
    }
    if (t >= T.pula) { // o Papai Noel pulou: as renas levam o trenó vazio embora, subindo para a direita
      p.vazio = true;
      const s = entraCubica(faixa(t, T.pula + 0.35, T.pula + 3.2));
      p.x = mix(p.x, W * 1.6, s); p.y = mix(p.y, -0.2 * H, s);
      p.w *= mix(1, 0.5, s); p.ang = mix(p.ang, -0.3, Math.min(1, s * 3));
      if (s >= 1) return null;
    } else if (t > T.pula - 0.3) { p.y += Math.sin(Math.PI * faixa(t, T.pula - 0.3, T.pula)) * 0.012 * H; } // se abaixa para pular
    return p;
  }
  function pose(X, Y, s, w, a) {
    const x = bezier(X[0], X[1], X[2], X[3], s) * W, y = bezier(Y[0], Y[1], Y[2], Y[3], s) * H;
    const dx = bezierD(X[0], X[1], X[2], X[3], s) * W, dy = bezierD(Y[0], Y[1], Y[2], Y[3], s) * H;
    const virado = dx < 0;
    let ang = virado ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
    ang = Math.max(-0.3, Math.min(0.3, ang * 0.6));
    return { x, y, w, ang, virado, a };
  }
  // Ponto do desenho do trenó (frações) na tela
  function pontoTreno(p, frac) {
    const h = p.w * (treno.naturalHeight / treno.naturalWidth);
    const lx = (frac.x - 0.5) * p.w * (p.virado ? -1 : 1), ly = (frac.y - 0.5) * h;
    const c = Math.cos(p.ang), s = Math.sin(p.ang);
    return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
  }

  // Papai Noel fora do trenó: onde ele pisa no chão (perto da tela), em pé com o saco da RB Tech
  const emPe = () => (W / H < 0.8 ? { x: 0.3 * W, pe: 0.745 * H, h: 0.35 * H } : { x: 0.22 * W, pe: 0.975 * H, h: 0.56 * H });
  function noelEm(t, g) {
    if (t < T.pula) return null;
    const c = emPe();
    if (t < T.pousa) { // pula do trenó e cai em pé na frente da tela, crescendo (vindo para perto)
      const p0 = trenoEm(T.pula - 0.001), a = pontoTreno(p0, ASSENTO);
      const h0 = p0.w * (treno.naturalHeight / treno.naturalWidth) * 0.62;
      const s = faixa(t, T.pula, T.pousa), e = suave(s);
      return { img: noelEmPe, x: mix(a.x, c.x, e), pe: mix(a.y + h0 * 0.5, c.pe, s * s) - Math.sin(Math.PI * s) * 0.2 * H, h: mix(h0, c.h, e), ang: Math.sin(Math.PI * s) * 0.22 * Math.sign(c.x - a.x || 1), sx: 1, sy: 1, a: 1 };
    }
    let sx = 1, sy = 1 + Math.sin(t * 2.4) * 0.01, ang = Math.sin(t * 1.3) * 0.018, pe = c.pe, img = noelEmPe, img2 = null, k2 = 0;
    const q = t - T.pousa;
    if (q < 0.28) { const k = Math.sin(Math.PI * q / 0.28); sy = 1 - 0.12 * k; sx = 1 + 0.08 * k; } // amassa ao cair
    if (g >= 0) {
      if (g < G.pega) { img2 = noelTirando; k2 = g / G.pega; } // pega o presente no saco
      else img = g < G.solta ? noelTirando : noelMao;
      if (g < 0.4) pe -= Math.sin(Math.PI * g / 0.4) * 0.02 * H;
    }
    return { img, img2, k2, x: c.x, pe, h: c.h, ang, sx, sy, a: 1 };
  }
  function desenharNoel(n) {
    const um = (img, a) => {
      const w = n.h * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(n.x, n.pe); ctx.rotate(n.ang); ctx.scale(n.sx, n.sy);
      ctx.drawImage(img, -w / 2, -n.h, w, n.h);
      ctx.restore();
    };
    ctx.save(); // sombra no chão
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(n.x, n.pe - n.h * 0.01, n.h * 0.24, n.h * 0.035, 0, 0, 6.283); ctx.fill();
    ctx.restore();
    um(n.img, n.img2 ? 1 - n.k2 : 1);
    if (n.img2) um(n.img2, n.k2);
  }
  // mão do Papai Noel segurando o presente (pose "tirando"), na tela
  function maoPresente(n) {
    const w = n.h * (noelTirando.naturalWidth / noelTirando.naturalHeight);
    return { x: n.x + (MAO.x - 0.5) * w, y: n.pe - n.h + MAO.y * n.h, tam: MAO.w * w };
  }

  function soltarBrilho(x, y, forca, ouro) {
    brilhos.push({ x, y, vx: aleat(-20, 20) * forca, vy: aleat(-10, 30) * forca, vida: 0, max: aleat(0.6, 1.4), r: aleat(3, 9) * Math.max(0.6, U / 700), ouro });
  }
  function explodir(x, y, tam) {
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * Math.PI * 2, v = aleat(160, 640) * Math.max(0.7, U / 800);
      confetes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - aleat(120, 320), ang: Math.random() * 6.3, va: aleat(-12, 12), w: aleat(6, 12), h: aleat(3, 6), cor: coresConfete[i % coresConfete.length], vida: 0, max: aleat(2.2, 3.6) });
    }
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, v = aleat(40, 380);
      brilhos.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 0, max: aleat(0.6, 1.6), r: aleat(4, 12) * Math.max(0.7, tam / 220), ouro: Math.random() < 0.6 });
    }
  }

  const alvoPresente = () => (W / H < 0.8 ? { x: 0.5 * W, y: 0.3 * H } : { x: 0.6 * W, y: 0.44 * H });
  function presenteEm(g) {
    if (!presente || g < G.solta) return null;
    const tam = Math.min(0.4 * U, 0.3 * H);
    const ex = alvoPresente().x, ey = alvoPresente().y;
    if (g < G.cai) { // o Papai Noel joga o presente para a tela: ele cresce (vindo na nossa direção)
      const s = faixa(g, G.solta, G.cai);
      const u = s * (2 - s) * 0.35 + s * 0.65;
      const cx = mix(presente.x0, ex, 0.5), cy = Math.min(presente.y0, ey) - 0.16 * H;
      const x = (1 - u) * (1 - u) * presente.x0 + 2 * (1 - u) * u * cx + u * u * ex;
      const y = (1 - u) * (1 - u) * presente.y0 + 2 * (1 - u) * u * cy + u * u * ey;
      return { x, y, tam: mix(presente.t0, tam, suave(s)), ang: (1 - saiCubica(s)) * Math.PI * 2, sx: 1, sy: 1, a: 1 };
    }
    let sx = 1, sy = 1, ang = 0, y = ey;
    const q = g - G.cai;
    if (q < 0.3) { const k = Math.sin(Math.PI * q / 0.3); sy = 1 - 0.16 * k; sx = 1 + 0.12 * k; } // amassa ao cair
    if (g > G.treme && g < G.abre) {
      const r = faixa(g, G.treme, G.abre);
      ang = Math.sin(g * 40) * 0.1 * (0.4 + r);
      y -= Math.abs(Math.sin(g * 20)) * 0.012 * H * r;
      sx = sy = 1 + r * 0.06;
    }
    let a = 1, extra = 1;
    if (g >= G.abre) { const s = faixa(g, G.abre, G.abre + 0.35); a = 1 - s; extra = 1 + s * 0.45; }
    if (a <= 0) return null;
    return { x: ex, y, tam: tam * extra, ang, sx, sy, a };
  }

  function quadro(agora) {
    raf = requestAnimationFrame(quadro);
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    if (!esperando) relogio += dt;
    const t = relogio;
    const g = tg === null ? -1 : relogio - tg;

    ctx.clearRect(0, 0, W, H);
    desenharNeve(0, dt, t);

    const p = trenoEm(t);
    // rastro de brilho
    if (p) {
      const rate = (p.virado ? 34 : 60) * dt;
      for (let i = 0; i < rate + Math.random(); i++) {
        const q = pontoTreno(p, { x: PATINS.x + aleat(-0.12, 0.1), y: PATINS.y + aleat(-0.06, 0.04) });
        soltarBrilho(q.x, q.y, 1, Math.random() < 0.7);
      }
    }
    if (presente && g > G.solta && g < G.cai) {
      const pr = presenteEm(g);
      if (pr) for (let i = 0; i < 2; i++) soltarBrilho(pr.x + aleat(-0.3, 0.3) * pr.tam, pr.y + aleat(-0.3, 0.3) * pr.tam, 0.6, true);
    }
    desenharBrilhos(dt);

    if (p) {
      const h = p.w * (treno.naturalHeight / treno.naturalWidth);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22 * p.a;
      ctx.drawImage(halo, p.x - p.w * 0.7, p.y - p.w * 0.45, p.w * 1.4, p.w * 0.9);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      if (p.virado) ctx.scale(-1, 1);
      ctx.drawImage(p.vazio ? trenoVazio : treno, -p.w / 2, -h / 2, p.w, h);
      ctx.restore();
    }
    // o pulo: brilho no assento, sinos, e depois a neve levantando quando ele pisa no chão
    if (!pulou && t >= T.pula) {
      pulou = true;
      const p0 = trenoEm(T.pula - 0.001), a = pontoTreno(p0, ASSENTO);
      for (let i = 0; i < 40; i++) { const an = Math.random() * 6.283, v = aleat(40, 260); brilhos.push({ x: a.x, y: a.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, vida: 0, max: aleat(0.5, 1.2), r: aleat(4, 10) * Math.max(0.7, U / 700), ouro: Math.random() < 0.7 }); }
      if (som && somAtivo) som.chacoalho();
    }
    if (!pousou && t >= T.pousa) {
      pousou = true;
      const c = emPe();
      for (let i = 0; i < 34; i++) poeira.push({ x: c.x + aleat(-0.3, 0.3) * c.h, y: c.pe - 4, vx: aleat(-220, 220), vy: aleat(-200, -40), r: aleat(4, 13), vida: 0, max: aleat(0.5, 1.1) });
    }
    const n = noelEm(t, g);
    if (n) desenharNoel(n);
    desenharPoeira(dt);
    desenharNeve(1, dt, t);

    // presente
    if (tg !== null) {
      if (!chacoalhou && g >= 0.05) {
        chacoalhou = true;
        if (som && somAtivo) som.chacoalho();
        const nn = noelEm(t, g); // brilho saindo do saco da RB Tech
        if (nn) { const w = nn.h * (noelTirando.naturalWidth / noelTirando.naturalHeight); for (let i = 0; i < 30; i++) soltarBrilho(nn.x + (0.72 - 0.5) * w + aleat(-0.15, 0.15) * w, nn.pe - nn.h * 0.5, 3, true); }
      }
      if (!presente && g >= G.solta) {
        const nn = noelEm(t, G.solta - 0.01), m = nn ? maoPresente(nn) : { x: W / 2, y: H / 2, tam: 60 };
        presente = { x0: m.x, y0: m.y, t0: m.tam };
      }
      if (presente && g >= G.cai && !presente.puf) {
        presente.puf = true;
        const al = alvoPresente(), tam = Math.min(0.4 * U, 0.3 * H);
        for (let i = 0; i < 26; i++) poeira.push({ x: al.x + aleat(-0.4, 0.4) * tam, y: al.y + tam * 0.42, vx: aleat(-160, 160), vy: aleat(-120, -20), r: aleat(4, 12), vida: 0, max: aleat(0.5, 1) });
      }
      if (!abriu && g >= G.abre) {
        abriu = true;
        const pr = presenteEm(G.abre - 0.01);
        explodir(pr ? pr.x : W / 2, pr ? pr.y : H / 2, pr ? pr.tam : 200);
        if (som && somAtivo) som.magia();
        if (op.aoAbrir) setTimeout(() => !destruido && op.aoAbrir(), 120);
        if (aoAbrirResolve) aoAbrirResolve();
      }
      desenharPresente(g);
    }
    desenharConfete(dt);
    desenharNeve(2, dt, t);

    if (!falou && t >= T.hoho && tg === null) {
      falou = true;
      if (buffers.hohoho && som && somAtivo && som.rodando()) som.voz(buffers.hohoho, 1);
      else vozPendente = true;
    }
    atualizarBalao(t, p, noelEm(t, g));
    if (!avisouPouso && t > T.botao) { avisouPouso = true; if (op.aoPousar) op.aoPousar(); }
  }

  function desenharNeve(camada, dt, t) {
    ctx.save();
    for (const f of neve) {
      if (f.camada !== camada) continue;
      f.y += f.vy * dt;
      const x = f.x + Math.sin(t * f.f + f.fase) * f.ox;
      if (f.y > H + 12) { Object.assign(f, floco(false)); f.x = Math.random() * W; }
      ctx.globalAlpha = f.a;
      const d = f.r * 2.6;
      ctx.drawImage(flocoImg, x - d / 2, f.y - d / 2, d, d);
    }
    ctx.restore();
  }
  function desenharBrilhos(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = brilhos.length - 1; i >= 0; i--) {
      const b = brilhos[i];
      b.vida += dt;
      if (b.vida > b.max) { brilhos.splice(i, 1); continue; }
      b.vx *= 0.96; b.vy = b.vy * 0.96 + 26 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const k = 1 - b.vida / b.max;
      const pisca = 0.65 + 0.35 * Math.sin(b.vida * 22 + i);
      ctx.globalAlpha = k * pisca;
      const d = b.r * (0.6 + k) * 2;
      ctx.drawImage(b.ouro ? ouroImg : brancoImg, b.x - d / 2, b.y - d / 2, d, d);
    }
    ctx.restore();
  }
  function desenharPoeira(dt) {
    ctx.save();
    for (let i = poeira.length - 1; i >= 0; i--) {
      const b = poeira[i];
      b.vida += dt;
      if (b.vida > b.max) { poeira.splice(i, 1); continue; }
      b.vy += 220 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      ctx.globalAlpha = 0.8 * (1 - b.vida / b.max);
      ctx.drawImage(flocoImg, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    ctx.restore();
  }
  function desenharPresente(g) {
    const pr = presenteEm(g);
    // luz e raios atrás do presente
    if (g > G.cai - 0.2) {
      const base = pr || Object.assign({ tam: Math.min(0.4 * U, 0.3 * H) }, alvoPresente());
      const brilho = g < G.abre ? faixa(g, G.cai - 0.2, G.abre) * 0.55 : Math.max(0.3, 1 - faixa(g, G.abre, G.abre + 1.2) * 0.7);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(base.x, base.y);
      ctx.globalAlpha = 0.5 * brilho;
      const R = base.tam * (g < G.abre ? 1.3 : 1.3 + faixa(g, G.abre, G.abre + 0.6) * 1.6);
      ctx.drawImage(halo, -R, -R, R * 2, R * 2);
      ctx.rotate(g * 0.35);
      const raios = 14;
      for (let i = 0; i < raios; i++) {
        ctx.rotate((Math.PI * 2) / raios);
        const gr = ctx.createLinearGradient(0, 0, R * 1.6, 0);
        gr.addColorStop(0, 'rgba(255,225,150,' + (0.32 * brilho) + ')');
        gr.addColorStop(1, 'rgba(255,225,150,0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * 1.6, -R * 0.09); ctx.lineTo(R * 1.6, R * 0.09); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if (g >= G.abre && g < G.abre + 0.5) { // clarão
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.85 * (1 - faixa(g, G.abre, G.abre + 0.5));
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (!pr) return;
    ctx.save();
    ctx.globalAlpha = pr.a;
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.ang);
    ctx.scale(pr.sx, pr.sy);
    ctx.drawImage(presenteImg, -pr.tam / 2, -pr.tam / 2, pr.tam, pr.tam);
    ctx.restore();
  }
  function desenharConfete(dt) {
    if (!confetes.length) return;
    ctx.save();
    for (let i = confetes.length - 1; i >= 0; i--) {
      const c = confetes[i];
      c.vida += dt;
      if (c.vida > c.max || c.y > H + 40) { confetes.splice(i, 1); continue; }
      c.vx *= 0.985; c.vy = c.vy * 0.985 + 520 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.ang += c.va * dt;
      ctx.globalAlpha = Math.min(1, (c.max - c.vida) * 2);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.ang);
      ctx.scale(1, Math.cos(c.vida * 9 + i)); // gira no ar
      ctx.fillStyle = c.cor;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.restore();
  }

  let textoBalao = '';
  function atualizarBalao(t, p, n) {
    const b = op.balao;
    if (!b) return;
    const noTreno = !!p && !p.vazio && tg === null && t > T.hoho - 0.15 && t < T.pula;
    const noChao = !!n && tg === null && t > T.pousa + 0.2 && t < T.pousa + 3.6;
    b.classList.toggle('on', noTreno || noChao);
    if (!noTreno && !noChao) return;
    const txt = noTreno ? 'Ho ho ho! 🎄' : 'Tenho um presente pra você! 🎁';
    const sp = b.querySelector('span');
    if (sp && txt !== textoBalao) { textoBalao = txt; sp.textContent = txt; }
    if (noChao) {
      const w = n.h * (n.img.naturalWidth / n.img.naturalHeight);
      const larg = sp ? sp.offsetWidth + 28 : 220; // não deixa o balão sair da tela
      b.style.transform = 'translate(' + Math.round(Math.max(8, Math.min(n.x + w * 0.02, W - larg))) + 'px,' + Math.round(n.pe - n.h * 0.96) + 'px)';
      return;
    }
    const q = pontoTreno(p, CABECA);
    b.style.transform = 'translate(' + Math.round(q.x) + 'px,' + Math.round(q.y) + 'px)';
  }

  raf = requestAnimationFrame(quadro);

  function tirar() {
    if (tg !== null) return Promise.resolve();
    esperando = false;
    if (som) som.retomar();
    if (relogio < T.pousa + 0.3) relogio = T.pousa + 0.3; // pulou a chegada: o Noel já está em pé com o saco
    tg = relogio;
    return new Promise((ok) => { aoAbrirResolve = ok; });
  }

  function destruir() {
    destruido = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', enquadrar);
    if (som) { som.parar(); if (!op.audio) setTimeout(() => som.fechar(), 500); }
    canvas.width = canvas.height = 0; // libera a memória do canvas na hora (iPhone)
    fundo.remove(); canvas.remove();
    if (op.balao) op.balao.classList.remove('on');
  }

  const controle = {
    tirar, destruir,
    ligarSom(sim) { somAtivo = !!sim; if (som) { som.retomar(); som.ligar(somAtivo); } },
    retomarSom() { if (som) som.retomar(); },
    comecar() { esperando = false; if (som) som.retomar(); },
    pular() { esperando = false; if (relogio < T.botao) relogio = T.botao - 0.3; },
    // para testes: ir para um ponto da animação
    irPara(s) { esperando = false; relogio = s; ultimo = performance.now(); },
    irParaPresente(s) { if (tg === null) tirar(); relogio = tg + s; }
  };
  if (op.debug) window.__noel = controle;
  return controle;
}
