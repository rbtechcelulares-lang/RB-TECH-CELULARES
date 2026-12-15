/* RB Tech Celulares — Papai Noel 3D da campanha de Natal.
 *
 * A cena é desenhada em tempo real com Three.js (não é vídeo): fica nítida na resolução da tela,
 * inclusive em telas 4K, e baixa só ~170 KB. O trenó chega voando, pousa na neve, o Papai Noel
 * acena e, quando o cliente toca em "Tirar meu presente", ele tira do saco uma caixa que voa até
 * a tela e abre com confete. O presente sorteado e os textos ficam no site (app.js).
 *
 * iniciar(host, opcoes) devolve { tirar(), destruir(), ligarSom(bool) }.
 * opcoes: cor (0-4, cor da caixa), som (bool), audio (AudioContext já liberado por um toque),
 *         balao (elemento HTML que segue a cabeça do Noel), aoPousar(), aoAbrir()
 */
import * as THREE from '../vendor/three.module.min.js';

const V3 = THREE.Vector3;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const faixa = (t, a, b) => clamp01((t - a) / (b - a));
const suave = (x) => x * x * (3 - 2 * x);
const entraSai = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const mix = (a, b, x) => a + (b - a) * x;
const aleat = (a, b) => a + Math.random() * (b - a);

export function suportado() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

export const CORES_PRESENTE = [
  { caixa: 0xd4202f, fita: 0xf4c542 },
  { caixa: 0x1c8a4a, fita: 0xe8323f },
  { caixa: 0x2456c9, fita: 0xf4c542 },
  { caixa: 0xe9b949, fita: 0xc8102e, metal: true },
  { caixa: 0xf5f1ea, fita: 0xd4202f }
];

// Linha do tempo da chegada (segundos)
const T = { vooIni: 0.35, vooFim: 6.4, aceno: 6.9, botao: 8.0 };
// Linha do tempo do presente (segundos depois do toque)
const P = { pega: 0.65, mexe: 1.0, ergue: 1.6, segura: 1.95, voa: 3.0, treme: 3.8 };

/* ---------- Geometrias e materiais ---------- */
function geoCaixaArred(w, h, d, r) {
  r = Math.max(0.002, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const rc = Math.min(r * 1.6, w / 2 - 0.001, h / 2 - 0.001);
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + rc, y); s.lineTo(x + w - rc, y); s.quadraticCurveTo(x + w, y, x + w, y + rc);
  s.lineTo(x + w, y + h - rc); s.quadraticCurveTo(x + w, y + h, x + w - rc, y + h);
  s.lineTo(x + rc, y + h); s.quadraticCurveTo(x, y + h, x, y + h - rc);
  s.lineTo(x, y + rc); s.quadraticCurveTo(x, y, x + rc, y);
  const prof = Math.max(0.001, d - 2 * r);
  const geo = new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 3, curveSegments: 6 });
  geo.translate(0, 0, -prof / 2);
  return geo;
}
const malha = (geo, m) => new THREE.Mesh(geo, m);
const esfera = (r, m, seg = 28) => malha(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m);
const capsula = (r, len, m) => malha(new THREE.CapsuleGeometry(r, len, 8, 18), m);
const cilindro = (rt, rb, h, m, seg = 28) => malha(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const cone = (r, h, m, seg = 28) => malha(new THREE.ConeGeometry(r, h, seg), m);
const caixa = (w, h, d, m) => malha(new THREE.BoxGeometry(w, h, d), m);
const caixaArred = (w, h, d, r, m) => malha(geoCaixaArred(w, h, d, r), m);
function toro(R, r, m, deitado) {
  const g = new THREE.TorusGeometry(R, r, 14, 40);
  if (deitado) g.rotateX(Math.PI / 2);
  return malha(g, m);
}
function por(pai, filho, x = 0, y = 0, z = 0) { filho.position.set(x, y, z); pai.add(filho); return filho; }
function tubo(pts, r, m, seg = 64) {
  const curva = new THREE.CatmullRomCurve3(pts);
  return malha(new THREE.TubeGeometry(curva, seg, r, 10, false), m);
}

function criarMateriais() {
  const S = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0 }, o || {}));
  return {
    terno: S(0xc8182a, { roughness: 0.55 }),
    pelo: S(0xfbf8f2, { roughness: 1 }),
    pele: S(0xf4c4a2, { roughness: 0.62 }),
    nariz: S(0xeb9a86, { roughness: 0.5 }),
    bochecha: S(0xf2949a, { roughness: 0.7 }),
    olho: S(0x111111, { roughness: 0.15 }),
    brilho: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    cinto: S(0x161311, { roughness: 0.35 }),
    bota: S(0x1a1614, { roughness: 0.3 }),
    luva: S(0x1d1a18, { roughness: 0.55 }),
    ouro: S(0xf3c24e, { metalness: 1, roughness: 0.22 }),
    treno: new THREE.MeshPhysicalMaterial({ color: 0xb10f1f, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 }),
    trenoDentro: S(0x6e0a14, { roughness: 0.6 }),
    veludo: S(0x7a0f1c, { roughness: 0.9 }),
    saco: S(0x9a6a3e, { roughness: 1, side: THREE.DoubleSide }),
    sacoDentro: S(0x3b2414, { roughness: 1 }),
    corda: S(0xd9b77a, { roughness: 0.9 }),
    rena: S(0x8a5530, { roughness: 0.85 }),
    renaClaro: S(0xe8cfae, { roughness: 0.95 }),
    chifre: S(0xcfae7f, { roughness: 0.75 }),
    casco: S(0x2a1d14, { roughness: 0.5 }),
    arreio: S(0xa8121f, { roughness: 0.45 }),
    couro: S(0x4a2414, { roughness: 0.7 }),
    narizRudolph: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1010, emissiveIntensity: 2.2, roughness: 0.25 }),
    neve: S(0xc9d6f0, { roughness: 0.95 }),
    neveLonge: S(0xa9bbe0, { roughness: 1 }),
    pinheiro: S(0x1b5a3a, { roughness: 0.85 }),
    pinheiroLonge: S(0x173c35, { roughness: 1 }),
    tronco: S(0x5a3a22, { roughness: 0.9 }),
    carvao: S(0x1b1b1f, { roughness: 0.6 }),
    cenoura: S(0xf07a1f, { roughness: 0.55 }),
    cachecol: S(0x2f8a4a, { roughness: 0.8 })
  };
}

function texturaBrilho(paradas, tam = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
  paradas.forEach(([o, cor]) => gr.addColorStop(o, cor));
  g.fillStyle = gr;
  g.fillRect(0, 0, tam, tam);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaRaios() {
  const tam = 512, c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  g.translate(tam / 2, tam / 2);
  const n = 18;
  for (let i = 0; i < n; i++) {
    g.save();
    g.rotate((i / n) * Math.PI * 2);
    const gr = g.createLinearGradient(0, 0, tam / 2, 0);
    gr.addColorStop(0, 'rgba(255,240,190,0.9)');
    gr.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gr;
    g.beginPath();
    const abre = i % 2 ? 0.07 : 0.12;
    g.moveTo(0, 0); g.lineTo(tam / 2, -tam / 2 * abre); g.lineTo(tam / 2, tam / 2 * abre); g.closePath();
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaTexto(txt) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 150px "Inter Tight", "Arial Black", Arial, sans-serif';
  const gr = g.createLinearGradient(0, 40, 0, 220);
  gr.addColorStop(0, '#fff1b8'); gr.addColorStop(0.5, '#f5c542'); gr.addColorStop(1, '#b8860b');
  g.lineWidth = 14; g.strokeStyle = '#4a0710'; g.lineJoin = 'round';
  g.strokeText(txt, 512, 134);
  g.fillStyle = gr;
  g.fillText(txt, 512, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Ambiente para os reflexos (ouro, verniz do trenó): um céu em degradê com duas "janelas" de luz
function criarAmbiente(renderer) {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const pos = geo.attributes.position, cores = [];
  const c1 = new THREE.Color(0x0b1430), c2 = new THREE.Color(0x5d7bc0), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { c.copy(c1).lerp(c2, clamp01(pos.getY(i) / 50 * 0.5 + 0.5)); cores.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const luz = (cor, k, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  luz(0xfff0d8, 7, 22, 26, 22, 22, 12);
  luz(0xbcd0ff, 4, -30, 22, -8, 26, 14);
  luz(0xffd7a0, 2.5, 0, -6, 42, 34, 8);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture;
  pm.dispose();
  s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return tex;
}

/* ---------- Partículas (brilho do trenó, neve, poeira de neve) ---------- */
const VS_PART = `
attribute vec3 aCor; attribute float aTam; attribute float aAlfa;
varying vec3 vCor; varying float vAlfa;
uniform float uEscala;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aTam * uEscala / max(0.1, -mv.z);
  vCor = aCor; vAlfa = aAlfa;
}`;
const FS_PART = `
uniform sampler2D uTex;
varying vec3 vCor; varying float vAlfa;
void main() {
  float a = texture2D(uTex, gl_PointCoord).a * vAlfa;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCor, a);
}`;

function criarParticulas(max, tex, aditivo) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), cor = new Float32Array(max * 3), tam = new Float32Array(max), alfa = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCor', new THREE.BufferAttribute(cor, 3));
  geo.setAttribute('aTam', new THREE.BufferAttribute(tam, 1));
  geo.setAttribute('aAlfa', new THREE.BufferAttribute(alfa, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uEscala: { value: 600 } },
    vertexShader: VS_PART, fragmentShader: FS_PART,
    transparent: true, depthWrite: false,
    blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const pontos = new THREE.Points(geo, mat);
  pontos.frustumCulled = false;
  pontos.renderOrder = 5;
  const vel = new Float32Array(max * 3), vida = new Float32Array(max), vidaMax = new Float32Array(max), tam0 = new Float32Array(max);
  let prox = 0;
  return {
    pontos, mat, pos, alfa, tam, cor,
    emitir(x, y, z, vx, vy, vz, v, s, r, g, b) {
      const i = prox; prox = (prox + 1) % max;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      vida[i] = v; vidaMax[i] = v; tam0[i] = s;
      cor[i * 3] = r; cor[i * 3 + 1] = g; cor[i * 3 + 2] = b;
    },
    atualizar(dt, gravidade, arrasto) {
      const k = Math.exp(-arrasto * dt);
      for (let i = 0; i < max; i++) {
        if (vida[i] <= 0) { alfa[i] = 0; continue; }
        vida[i] -= dt;
        const j = i * 3;
        vel[j + 1] -= gravidade * dt;
        vel[j] *= k; vel[j + 1] *= k; vel[j + 2] *= k;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const f = clamp01(vida[i] / vidaMax[i]);
        alfa[i] = f < 1 ? Math.min(1, f * 2.2) * Math.min(1, (1 - f) * 8 + 0.3) : 0;
        tam[i] = tam0[i] * (0.35 + 0.65 * f);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAlfa.needsUpdate = true;
      geo.attributes.aTam.needsUpdate = true;
      geo.attributes.aCor.needsUpdate = true;
    }
  };
}

/* ---------- Personagens ---------- */
function criarPresente(cor, t) {
  const g = new THREE.Group();
  const mCaixa = new THREE.MeshPhysicalMaterial({ color: cor.caixa, roughness: cor.metal ? 0.25 : 0.38, metalness: cor.metal ? 0.85 : 0.04, clearcoat: 0.8, clearcoatRoughness: 0.18 });
  const mFita = new THREE.MeshStandardMaterial({ color: cor.fita, roughness: 0.28, metalness: 0.35 });
  const h = t * 0.78;
  por(g, caixaArred(t, h, t, t * 0.04, mCaixa), 0, h / 2, 0);
  por(g, caixa(t * 1.012, h * 1.004, t * 0.17, mFita), 0, h / 2, 0);
  por(g, caixa(t * 0.17, h * 1.004, t * 1.012, mFita), 0, h / 2, 0);
  const tampa = por(g, new THREE.Group(), 0, h, 0);
  const lt = t * 1.09, lh = t * 0.2;
  por(tampa, caixaArred(lt, lh, lt, t * 0.035, mCaixa), 0, lh / 2, 0);
  por(tampa, caixa(lt * 1.008, lh * 1.01, t * 0.17, mFita), 0, lh / 2, 0);
  por(tampa, caixa(t * 0.17, lh * 1.01, lt * 1.008, mFita), 0, lh / 2, 0);
  const laco = por(tampa, new THREE.Group(), 0, lh, 0);
  laco.rotation.y = Math.PI / 4;
  for (const s of [-1, 1]) {
    const alca = por(laco, toro(t * 0.16, t * 0.05, mFita), s * t * 0.14, t * 0.12, 0);
    alca.rotation.set(0, 0, s * 0.55);
    alca.scale.set(1, 0.85, 0.7);
    const rabo = por(laco, caixa(t * 0.08, t * 0.02, t * 0.26, mFita), s * t * 0.08, t * 0.01, s * t * 0.12);
    rabo.rotation.set(0.2, s * 0.6, 0);
  }
  por(laco, esfera(t * 0.075, mFita, 16), 0, t * 0.05, 0);
  return { grupo: g, tampa, altura: h + lh, materiais: [mCaixa, mFita] };
}

function criarNoel(m) {
  const n = new THREE.Group();
  for (const s of [-1, 1]) {
    por(n, capsula(0.135, 0.3, m.terno), s * 0.16, 0.13, 0.2).rotation.x = Math.PI / 2;
    por(n, capsula(0.115, 0.22, m.terno), s * 0.16, -0.08, 0.44);
    por(n, toro(0.115, 0.05, m.pelo, true), s * 0.16, -0.25, 0.44);
    por(n, capsula(0.105, 0.16, m.bota), s * 0.16, -0.33, 0.52).rotation.x = Math.PI / 2;
  }
  const tronco = por(n, new THREE.Group(), 0, 0.04, 0);
  const barriga = por(tronco, esfera(0.4, m.terno, 40), 0, 0.34, 0.04);
  barriga.scale.set(1.06, 1, 0.96);
  por(tronco, esfera(0.32, m.terno, 36), 0, 0.68, -0.02).scale.set(1.08, 1, 0.92);
  por(tronco, toro(0.405, 0.05, m.cinto, true), 0, 0.3, 0.04).scale.set(1.06, 1, 0.96);
  por(tronco, caixaArred(0.21, 0.16, 0.05, 0.02, m.ouro), 0, 0.3, 0.465);
  por(tronco, caixaArred(0.12, 0.075, 0.05, 0.01, m.cinto), 0, 0.3, 0.478);
  por(tronco, capsula(0.05, 0.42, m.pelo), 0, 0.62, 0.32).rotation.x = -0.395;
  por(tronco, capsula(0.05, 0.08, m.pelo), 0, 0.15, 0.385).rotation.x = 0.45;
  por(tronco, toro(0.17, 0.075, m.pelo, true), 0, 0.95, -0.01);

  const cabeca = por(tronco, new THREE.Group(), 0, 1.13, 0.02);
  por(cabeca, esfera(0.21, m.pele, 36));
  for (const s of [-1, 1]) {
    por(cabeca, esfera(0.03, m.olho, 16), s * 0.075, 0.05, 0.185);
    por(cabeca, esfera(0.009, m.brilho, 8), s * 0.075 + 0.011, 0.062, 0.213);
    por(cabeca, capsula(0.022, 0.06, m.pelo), s * 0.08, 0.118, 0.172).rotation.z = s * (Math.PI / 2 - 0.25);
    por(cabeca, esfera(0.055, m.bochecha, 16), s * 0.12, -0.02, 0.148).scale.set(1, 0.8, 0.6);
    const bigode = por(cabeca, capsula(0.046, 0.11, m.pelo), s * 0.078, -0.058, 0.198);
    bigode.rotation.set(0, s * -0.35, s * 1.12);
    por(cabeca, esfera(0.09, m.pelo, 16), s * 0.18, -0.01, -0.03);
  }
  por(cabeca, esfera(0.052, m.nariz, 18), 0, 0, 0.215);
  por(cabeca, esfera(0.21, m.pelo, 32), 0, -0.13, 0.085).scale.set(1.2, 1.2, 0.78);
  por(cabeca, esfera(0.17, m.pelo, 28), 0, -0.3, 0.12).scale.set(1.18, 1.25, 0.8);
  por(cabeca, esfera(0.11, m.pelo, 20), 0, -0.45, 0.14).scale.set(1.1, 1.2, 0.8);
  for (const s of [-1, 1]) por(cabeca, esfera(0.1, m.pelo, 18), s * 0.15, -0.2, 0.06).scale.set(1, 1.3, 0.8);
  por(cabeca, esfera(0.2, m.pelo, 24), 0, -0.04, -0.07).scale.set(1.02, 0.85, 0.95);
  const gorro = por(cabeca, new THREE.Group(), 0, 0.12, -0.01);
  gorro.rotation.x = -0.12;
  por(gorro, toro(0.205, 0.07, m.pelo, true));
  por(gorro, cilindro(0.12, 0.2, 0.26, m.terno), 0, 0.13, 0);
  const ponta = por(gorro, new THREE.Group(), 0, 0.25, 0);
  ponta.rotation.set(-1.05, 0, 0.35);
  por(ponta, cone(0.12, 0.34, m.terno), 0, 0.16, 0);
  por(ponta, esfera(0.08, m.pelo, 18), 0, 0.34, 0);

  const bracos = {};
  for (const s of [-1, 1]) {
    const ombro = por(tronco, new THREE.Group(), s * 0.37, 0.8, -0.01);
    por(ombro, esfera(0.125, m.terno, 20));
    por(ombro, capsula(0.105, 0.2, m.terno), 0, -0.17, 0);
    const cotovelo = por(ombro, new THREE.Group(), 0, -0.33, 0);
    por(cotovelo, esfera(0.1, m.terno, 18));
    por(cotovelo, capsula(0.092, 0.18, m.terno), 0, -0.14, 0);
    por(cotovelo, toro(0.088, 0.045, m.pelo, true), 0, -0.27, 0);
    const mao = por(cotovelo, new THREE.Group(), 0, -0.36, 0);
    por(mao, esfera(0.088, m.luva, 18)).scale.set(1, 1.1, 0.8);
    por(mao, esfera(0.04, m.luva, 12), -s * 0.065, 0.03, 0.04);
    bracos[s] = { ombro, cotovelo, mao };
  }
  return { grupo: n, tronco, cabeca, barriga, bracos };
}

function criarSaco(m) {
  const g = new THREE.Group();
  const perfil = [[0.001, 0], [0.3, 0.02], [0.5, 0.12], [0.6, 0.32], [0.62, 0.55], [0.57, 0.8], [0.48, 0.97], [0.43, 1.06], [0.46, 1.12], [0.51, 1.16], [0.49, 1.2], [0.43, 1.17]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  por(g, malha(new THREE.LatheGeometry(perfil, 48), m.saco));
  por(g, malha(new THREE.CircleGeometry(0.43, 32).rotateX(-Math.PI / 2), m.sacoDentro), 0, 1.02, 0);
  por(g, toro(0.44, 0.032, m.corda, true), 0, 1.06, 0);
  const deco = [
    [0, 0.26, -0.14, 1.04, 0.06, 0.25, 0.5, -0.18],
    [1, 0.22, 0.17, 1.08, -0.1, -0.2, 0.3, 0.25],
    [2, 0.2, 0.02, 1.1, 0.2, 0.15, -0.4, 0.1],
    [3, 0.16, 0.22, 1.04, 0.18, 0.3, 0.9, -0.2]
  ];
  deco.forEach(([c, t, x, y, z, rx, ry, rz]) => {
    const p = criarPresente(CORES_PRESENTE[c], t);
    p.grupo.position.set(x, y - 0.06, z);
    p.grupo.rotation.set(rx, ry, rz);
    g.add(p.grupo);
  });
  return g;
}

function criarTreno(m) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-1.55, 0.38);
  s.lineTo(0.95, 0.38);
  s.quadraticCurveTo(1.6, 0.4, 1.55, 1.05);
  s.quadraticCurveTo(1.52, 1.28, 1.3, 1.2);
  s.quadraticCurveTo(1.12, 1.12, 1.05, 0.92);
  s.quadraticCurveTo(0.95, 0.76, 0.62, 0.76);
  s.lineTo(-0.3, 0.76);
  s.quadraticCurveTo(-0.62, 0.76, -0.78, 1.04);
  s.quadraticCurveTo(-1.0, 1.38, -1.42, 1.32);
  s.quadraticCurveTo(-1.72, 1.26, -1.66, 0.95);
  s.quadraticCurveTo(-1.6, 0.62, -1.55, 0.38);
  const geoLado = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 28 });
  geoLado.translate(0, 0, -0.04);
  geoLado.rotateY(-Math.PI / 2);
  const contorno = s.getSpacedPoints(220).filter((p) => p.y > 0.42);
  const placa = texturaTexto('RB TECH');
  const mPlaca = new THREE.MeshStandardMaterial({ map: placa, transparent: true, metalness: 0.55, roughness: 0.3, depthWrite: false });
  for (const l of [-1, 1]) {
    por(g, malha(geoLado, m.treno), l * 0.62, 0, 0);
    por(g, tubo(contorno.map((p) => new V3(l * 0.67, p.y, p.x)), 0.032, m.ouro, 220));
    const nome = por(g, malha(new THREE.PlaneGeometry(1.25, 0.31), mPlaca), l * 0.695, 0.57, -0.25);
    nome.rotation.y = l * Math.PI / 2;
    por(g, toro(0.1, 0.022, m.ouro), l * 0.69, 0.56, 0.62).rotation.y = Math.PI / 2;
    por(g, esfera(0.04, m.ouro, 12), l * 0.7, 0.56, 0.62);
    // esqui com a ponta enrolada na frente
    const esqui = [[-1.55, 0.06], [-0.5, 0.04], [0.6, 0.04], [1.35, 0.06], [1.82, 0.14], [2.02, 0.42], [1.92, 0.68], [1.72, 0.66], [1.7, 0.5], [1.82, 0.46]];
    por(g, tubo(esqui.map(([z, y]) => new V3(l * 0.52, y, z)), 0.045, m.ouro, 120));
    for (const z of [-1.15, -0.05, 0.9]) por(g, cilindro(0.028, 0.028, 0.36, m.ouro, 12), l * 0.56, 0.22, z);
  }
  por(g, caixa(1.2, 0.1, 2.6, m.trenoDentro), 0, 0.43, -0.3);
  por(g, caixa(1.12, 0.42, 0.08, m.trenoDentro), 0, 0.62, 0.98).rotation.x = 0.35;
  por(g, caixa(1.2, 0.86, 0.1, m.treno), 0, 0.82, -1.58).rotation.x = -0.18;
  por(g, caixaArred(1.18, 0.18, 0.74, 0.06, m.veludo), 0, 0.82, 0.08);
  por(g, caixaArred(1.18, 0.6, 0.14, 0.06, m.veludo), 0, 1.06, -0.42).rotation.x = -0.22;
  return g;
}

function criarRena(m, rudolph) {
  const r = new THREE.Group();
  const corpo = por(r, new THREE.Group(), 0, 0.74, 0);
  const tronco = por(corpo, capsula(0.22, 0.52, m.rena));
  tronco.rotation.x = Math.PI / 2;
  por(corpo, esfera(0.19, m.renaClaro, 20), 0, -0.09, 0).scale.set(1, 0.65, 1.7);
  por(corpo, esfera(0.16, m.renaClaro, 20), 0, -0.01, 0.36).scale.set(1, 1, 0.8);
  por(corpo, toro(0.232, 0.03, m.arreio), 0, 0, -0.04);
  por(corpo, esfera(0.07, m.renaClaro, 12), 0, 0.08, -0.47);
  const pescoco = por(corpo, capsula(0.11, 0.26, m.rena), 0, 0.2, 0.42);
  pescoco.rotation.x = 0.62;
  const colar = por(corpo, toro(0.13, 0.04, m.arreio), 0, 0.13, 0.37);
  colar.rotation.x = 0.62 + Math.PI / 2;
  for (const s of [-1, 0, 1]) por(corpo, esfera(0.04, m.ouro, 12), s * 0.08, 0.06 - Math.abs(s) * 0.02, 0.48 - Math.abs(s) * 0.03);
  const cabeca = por(corpo, new THREE.Group(), 0, 0.42, 0.58);
  por(cabeca, esfera(0.15, m.rena, 24)).scale.set(0.9, 0.9, 1.1);
  por(cabeca, esfera(0.1, m.renaClaro, 20), 0, -0.05, 0.15).scale.set(0.85, 0.8, 1.1);
  let nariz;
  if (rudolph) nariz = por(cabeca, esfera(0.062, m.narizRudolph, 20), 0, -0.03, 0.265);
  else por(cabeca, esfera(0.045, m.casco, 14), 0, -0.03, 0.258);
  const orelhas = [];
  for (const s of [-1, 1]) {
    por(cabeca, esfera(0.03, m.olho, 12), s * 0.08, 0.04, 0.1);
    por(cabeca, esfera(0.008, m.brilho, 8), s * 0.08 + s * 0.006, 0.05, 0.126);
    const orelha = por(cabeca, esfera(0.06, m.rena, 12), s * 0.13, 0.07, -0.04);
    orelha.scale.set(0.45, 1, 0.3);
    orelha.rotation.z = s * 0.9;
    orelhas.push(orelha);
    const base = new V3(s * 0.06, 0.1, -0.03);
    por(cabeca, tubo([base, new V3(s * 0.13, 0.27, -0.07), new V3(s * 0.2, 0.42, -0.14), new V3(s * 0.17, 0.56, -0.25)], 0.024, m.chifre, 24));
    por(cabeca, tubo([new V3(s * 0.14, 0.29, -0.08), new V3(s * 0.22, 0.35, 0.02), new V3(s * 0.25, 0.4, 0.06)], 0.018, m.chifre, 12));
    por(cabeca, tubo([new V3(s * 0.19, 0.45, -0.16), new V3(s * 0.28, 0.52, -0.1), new V3(s * 0.31, 0.57, -0.07)], 0.016, m.chifre, 12));
  }
  const pernas = [];
  for (const [x, z, frente] of [[-0.12, 0.3, true], [0.12, 0.3, true], [-0.12, -0.3, false], [0.12, -0.3, false]]) {
    const quadril = por(corpo, new THREE.Group(), x, -0.1, z);
    por(quadril, capsula(frente ? 0.062 : 0.075, 0.2, m.rena), 0, -0.13, 0);
    const joelho = por(quadril, new THREE.Group(), 0, -0.28, 0);
    por(joelho, capsula(0.042, 0.2, m.rena), 0, -0.13, 0);
    por(joelho, cilindro(0.045, 0.052, 0.07, m.casco, 12), 0, -0.29, 0);
    pernas.push({ quadril, joelho, frente });
  }
  return { grupo: r, corpo, cabeca, pernas, orelhas, nariz, fase: Math.random() * 6 };
}

function criarPinheiro(m, altura, luzes) {
  const g = new THREE.Group();
  por(g, cilindro(0.12 * altura / 3, 0.16 * altura / 3, altura * 0.18, m.tronco, 12), 0, altura * 0.09, 0);
  const niveis = [[0.38, 0.4, 0.3], [0.3, 0.34, 0.5], [0.22, 0.28, 0.68], [0.13, 0.24, 0.84]];
  niveis.forEach(([r, h, y]) => por(g, cone(r * altura, h * altura, m.pinheiro, 24), 0, y * altura, 0));
  const lampadas = [];
  if (luzes) {
    const cores = [0xff3b3b, 0xffd24a, 0x3bd16f, 0x4aa8ff, 0xffffff];
    const mats = cores.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2, roughness: 0.3 }));
    for (let i = 0; i < 34; i++) {
      const f = i / 34;
      const y = (0.2 + f * 0.68) * altura;
      const raio = (0.36 - f * 0.3) * altura * 0.92;
      const ang = f * Math.PI * 9;
      const b = por(g, esfera(0.045, mats[i % mats.length], 10), Math.cos(ang) * raio, y, Math.sin(ang) * raio);
      lampadas.push(b);
    }
    const estrela = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.09 : 0.22;
      if (i) estrela.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else estrela.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const geoE = new THREE.ExtrudeGeometry(estrela, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
    geoE.translate(0, 0, -0.025);
    const mE = new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xffb300, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 });
    por(g, malha(geoE, mE), 0, altura * 1.0, 0);
    return { grupo: g, lampadas: mats, estrelaMat: mE };
  }
  return { grupo: g };
}

function criarBonecoDeNeve(m) {
  const g = new THREE.Group();
  por(g, esfera(0.46, m.neve, 28), 0, 0.4, 0);
  por(g, esfera(0.33, m.neve, 26), 0, 1.0, 0);
  por(g, esfera(0.23, m.neve, 24), 0, 1.46, 0);
  for (const s of [-1, 1]) por(g, esfera(0.028, m.carvao, 10), s * 0.075, 1.5, 0.2);
  for (const y of [0.92, 1.06, 1.18]) por(g, esfera(0.03, m.carvao, 10), 0, y, 0.31 - Math.abs(y - 1.05) * 0.2);
  por(g, cone(0.035, 0.22, m.cenoura, 12), 0, 1.44, 0.3).rotation.x = Math.PI / 2;
  por(g, toro(0.21, 0.06, m.cachecol, true), 0, 1.26, 0);
  por(g, cilindro(0.2, 0.2, 0.03, m.carvao), 0, 1.64, 0);
  por(g, cilindro(0.13, 0.13, 0.24, m.carvao), 0, 1.77, 0);
  for (const s of [-1, 1]) {
    const galho = por(g, cilindro(0.015, 0.02, 0.5, m.tronco, 6), s * 0.45, 1.12, 0);
    galho.rotation.z = s * -1.0;
  }
  return g;
}

/* ---------- Som (sinos do trenó, brilho mágico) sintetizado, sem baixar arquivos ---------- */
function criarSom(ctxDado, ligado) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC && !ctxDado) return null;
  let ctx;
  try { ctx = ctxDado || new AC(); } catch (e) { return null; }
  const mestre = ctx.createGain();
  mestre.gain.value = ligado ? 0.55 : 0;
  mestre.connect(ctx.destination);
  const sinos = ctx.createGain();
  sinos.gain.value = 0;
  sinos.connect(mestre);
  const ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  let prox = 0;
  function sino(t0, f, vol, destino) {
    [1, 2.76, 5.4].forEach((mult, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol / (i + 1.4), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4 / (i + 1));
      o.connect(g); g.connect(destino || sinos);
      o.start(t0); o.stop(t0 + 0.45);
    });
  }
  function nota(t0, f, dur, vol, tipo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(mestre);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function ruidoFiltrado(t0, dur, f0, f1, vol, tipo) {
    const src = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = ruido;
    filtro.type = tipo || 'bandpass'; filtro.Q.value = 1.2;
    filtro.frequency.setValueAtTime(f0, t0);
    filtro.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filtro); filtro.connect(g); g.connect(mestre);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  return {
    ctx,
    retomar() { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    ligar(v) { mestre.gain.setTargetAtTime(v ? 0.55 : 0, ctx.currentTime, 0.05); },
    sinos(vol) {
      sinos.gain.setTargetAtTime(vol, ctx.currentTime, 0.12);
      if (vol < 0.01 || ctx.state !== 'running') return;
      const agora = ctx.currentTime;
      if (prox < agora) prox = agora + 0.02;
      while (prox < agora + 0.15) {
        const n = 4 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) sino(prox + Math.random() * 0.08, 1900 + Math.random() * 1700, 0.22);
        prox += 0.24 + Math.random() * 0.06;
      }
    },
    chacoalho() {
      const t0 = ctx.currentTime + 0.01;
      for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) sino(t0 + k * 0.16 + Math.random() * 0.08, 2000 + Math.random() * 1500, 0.2, mestre);
    },
    vush() { ruidoFiltrado(ctx.currentTime + 0.01, 0.9, 300, 2600, 0.35); },
    magia() {
      const t0 = ctx.currentTime + 0.02;
      ruidoFiltrado(t0, 0.35, 4000, 600, 0.4, 'lowpass');
      nota(t0, 110, 0.4, 0.35, 'sine');
      [1046.5, 1318.5, 1568, 2093, 2637, 3136].forEach((f, i) => nota(t0 + 0.05 + i * 0.07, f, 1.1, 0.12));
      for (let i = 0; i < 14; i++) nota(t0 + 0.4 + Math.random() * 1.2, 2500 + Math.random() * 3000, 0.4, 0.04, 'sine');
    },
    fechar() { try { ctx.close(); } catch (e) { /* ignora */ } }
  };
}

/* ---------- Cena ---------- */
export function iniciar(host, opcoes = {}) {
  const op = Object.assign({ cor: 0, som: true }, opcoes);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const cena = new THREE.Scene();
  cena.environment = criarAmbiente(renderer);
  cena.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  const m = criarMateriais();
  const som = criarSom(op.audio, op.som !== false);

  // Onde o trenó pousa e para onde ele fica virado (para a esquerda, vindo na direção da tela)
  const POUSO = new V3(1.25, 0, -1.0);
  const RUMO = new V3(-0.92, 0, 0.4).normalize();
  const ARV = POUSO.clone().add(new V3(2.7, 0, -4.7)); // árvore de Natal atrás do trenó

  /* Luzes */
  cena.add(new THREE.HemisphereLight(0xbfd3ff, 0x1c2547, 0.95));
  const lua = new THREE.DirectionalLight(0xd9e6ff, 2.1);
  lua.position.copy(POUSO).add(new V3(-6, 12, 7));
  lua.target.position.copy(POUSO);
  lua.castShadow = true;
  lua.shadow.mapSize.set(window.innerWidth > 900 ? 2048 : 1024, window.innerWidth > 900 ? 2048 : 1024);
  Object.assign(lua.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  lua.shadow.bias = -0.0004;
  lua.shadow.normalBias = 0.02;
  lua.shadow.radius = 4;
  cena.add(lua, lua.target);
  const chave = new THREE.DirectionalLight(0xffe2c6, 1.15);
  chave.position.set(6, 5, 10);
  cena.add(chave);

  /* Cenário: chão de neve, morros, pinheiros, árvore de Natal, boneco de neve, lua e estrelas */
  const RCHAO = 220;
  const chao = por(cena, malha(new THREE.SphereGeometry(RCHAO, 160, 80), m.neve), POUSO.x, -RCHAO, POUSO.z);
  chao.receiveShadow = true;
  [[-46, -34, -78, 44], [50, -38, -84, 48], [-4, -40, -110, 46]].forEach(([x, y, z, r]) => por(cena, malha(new THREE.SphereGeometry(r, 48, 24), m.neveLonge), x, y, z));
  const arvoreLonge = criarPinheiro({ tronco: m.tronco, pinheiro: m.pinheiroLonge }, 2.6, false).grupo;
  [[-13, -16], [-9, -21], [-16, -24], [12, -18], [16, -23], [9, -27], [-5, -30], [5, -33], [-20, -30], [21, -30], [-2, -24]].forEach(([x, z], i) => {
    const a = arvoreLonge.clone();
    const dist = Math.hypot(x - POUSO.x, z - POUSO.z);
    a.position.set(x, Math.sqrt(Math.max(0, RCHAO * RCHAO - dist * dist)) - RCHAO - 0.1, z);
    a.scale.setScalar(1 + (i % 3) * 0.35);
    cena.add(a);
  });
  const arvore = criarPinheiro(m, 3.4, true);
  por(cena, arvore.grupo, ARV.x, -0.14, ARV.z);
  arvore.grupo.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const luzArvore = new THREE.PointLight(0xffb066, 9, 9, 2);
  luzArvore.position.set(ARV.x, 1.6, ARV.z + 1.1);
  cena.add(luzArvore);
  [[0, 0.3, 0.55, 1], [2, 0.24, -0.4, 0.75], [4, 0.2, 0.25, -0.6]].forEach(([c, t, dx, dz]) => {
    const p = criarPresente(CORES_PRESENTE[c], t);
    p.grupo.position.set(ARV.x + dx, -0.06, ARV.z + dz);
    p.grupo.rotation.y = dx * 2;
    p.grupo.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    cena.add(p.grupo);
  });
  const boneco = por(cena, criarBonecoDeNeve(m), POUSO.x - 4.6, -0.12, POUSO.z - 3.4);
  boneco.rotation.y = 0.5;
  boneco.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const texBrilho = texturaBrilho([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [1, 'rgba(255,255,255,0)']], 64);
  const texFloco = texturaBrilho([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.85)'], [1, 'rgba(255,255,255,0)']], 64);
  const sprite = (tex, cor, opac, escala) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: cor, transparent: true, opacity: opac, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(escala);
    return s;
  };
  const luaMesh = por(cena, esfera(5, new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false }), 32), -38, 34, -120);
  por(cena, sprite(texBrilho, 0xcfe0ff, 0.55, 46), luaMesh.position.x, luaMesh.position.y, luaMesh.position.z + 1);
  const brilhoEstrela = por(cena, sprite(texBrilho, 0xffd56a, 0.8, 1.6), ARV.x, 3.26, ARV.z);

  // Estrelas
  const estrelas = criarParticulas(520, texBrilho, true);
  for (let i = 0; i < 520; i++) {
    const a = Math.random() * Math.PI * 2, e = aleat(0.12, 1.3), r = 160;
    const z = -Math.abs(Math.cos(a)) * r * Math.cos(e) - 20;
    estrelas.pos.set([Math.sin(a) * r * Math.cos(e), Math.sin(e) * r * 0.9 + 8, Math.min(-30, z)], i * 3);
    estrelas.tam[i] = aleat(0.5, 1.6);
    estrelas.alfa[i] = aleat(0.4, 1);
    const q = Math.random();
    estrelas.cor.set(q > 0.85 ? [1, 0.9, 0.7] : [0.85, 0.9, 1], i * 3);
  }
  ['position', 'aTam', 'aAlfa', 'aCor'].forEach((k) => (estrelas.pontos.geometry.attributes[k].needsUpdate = true));
  const alfaEstrela = Float32Array.from(estrelas.alfa);
  cena.add(estrelas.pontos);

  // Neve caindo
  const NNEVE = window.innerWidth < 700 ? 650 : 1100;
  const neve = criarParticulas(NNEVE, texFloco, false);
  const velNeve = new Float32Array(NNEVE);
  for (let i = 0; i < NNEVE; i++) {
    neve.pos.set([aleat(-18, 18), aleat(-1, 16), aleat(-22, 12)], i * 3);
    neve.tam[i] = aleat(0.04, 0.13);
    neve.alfa[i] = aleat(0.55, 0.95);
    neve.cor.set([1, 1, 1], i * 3);
    velNeve[i] = aleat(0.5, 1.3);
  }
  ['aTam', 'aAlfa', 'aCor'].forEach((k) => (neve.pontos.geometry.attributes[k].needsUpdate = true));
  cena.add(neve.pontos);

  const faiscas = criarParticulas(900, texBrilho, true);
  cena.add(faiscas.pontos);
  const poeira = criarParticulas(500, texFloco, false);
  cena.add(poeira.pontos);

  /* O time: trenó + Noel + saco + renas. O grupo olha para +z. */
  const time = new THREE.Group();
  cena.add(time);
  const treno = criarTreno(m);
  time.add(treno);
  const noel = criarNoel(m);
  noel.grupo.position.set(0, 0.92, 0.1);
  time.add(noel.grupo);
  const saco = criarSaco(m);
  saco.position.set(0.02, 0.46, -1.02);
  saco.rotation.y = 0.4;
  time.add(saco);
  const renas = [
    Object.assign(criarRena(m, false), { x: -0.44, z: 3.0 }),
    Object.assign(criarRena(m, false), { x: 0.44, z: 3.0 }),
    Object.assign(criarRena(m, true), { x: 0, z: 4.55 })
  ];
  renas.forEach((r) => { r.grupo.position.set(r.x, 0, r.z); time.add(r.grupo); });
  const luzRudolph = new THREE.PointLight(0xff3030, 2.5, 3, 2);
  renas[2].nariz.add(luzRudolph);
  const brilhoRudolph = sprite(texBrilho, 0xff3a3a, 0.9, 0.55);
  renas[2].nariz.add(brilhoRudolph);
  // tirantes (couro) das renas até o trenó
  for (const r of renas.slice(0, 2)) {
    for (const l of [-1, 1]) {
      por(time, tubo([new V3(r.x + l * 0.2, 0.74, r.z - 0.1), new V3(r.x * 0.8 + l * 0.15, 0.68, 2.2), new V3(l * 0.45, 0.78, 1.35)], 0.014, m.couro, 24));
    }
  }
  for (const l of [-1, 1]) por(time, tubo([new V3(l * 0.18, 0.74, 4.45), new V3(l * 0.3, 0.7, 3.9), new V3(l * 0.42, 0.74, 3.25)], 0.014, m.couro, 16));
  // rédeas: das mãos do Noel até a primeira dupla
  time.traverse((o) => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingSphere(); o.castShadow = o.geometry.boundingSphere.radius > 0.09; } });

  /* Caminho do voo: entra lá no alto, faz a curva pela direita e desce até o pouso */
  const ATE = (k) => POUSO.clone().addScaledVector(RUMO, -k);
  const pontos = [
    new V3(-22, 12, -44), new V3(-7, 10.5, -34), new V3(8, 8.6, -26), new V3(14.5, 6.2, -14),
    (() => { const p = ATE(9.5); p.y = 2.9; return p; })(),
    (() => { const p = ATE(5.2); p.y = 0.75; return p; })(),
    (() => { const p = ATE(2.4); p.y = 0.03; return p; })(),
    POUSO.clone()
  ];
  const caminho = new THREE.CatmullRomCurve3(pontos, false, 'centripetal');
  const POT = 2.3;
  const uDe = (t) => 1 - Math.pow(1 - faixa(t, T.vooIni, T.vooFim), POT);
  // quando os esquis tocam a neve
  let uToque = 1;
  for (let u = 0.6; u <= 1; u += 0.002) { if (caminho.getPointAt(u).y < 0.06) { uToque = u; break; } }
  const tToque = T.vooIni + (1 - Math.pow(1 - uToque, 1 / POT)) * (T.vooFim - T.vooIni);

  /* Presente sorteado (a cor é escolhida pelo site) */
  const presente = criarPresente(CORES_PRESENTE[op.cor % CORES_PRESENTE.length] || CORES_PRESENTE[0], 0.34);
  const suporte = new THREE.Group();
  presente.grupo.position.y = -presente.altura / 2;
  suporte.add(presente.grupo);
  suporte.visible = false;
  cena.add(suporte);
  const raios = sprite(texturaRaios(), 0xffe7a0, 0, 1);
  const halo = sprite(texBrilho, 0xffd77a, 0, 1);
  raios.renderOrder = 2; halo.renderOrder = 3;
  cena.add(raios, halo);

  // Confete
  const NCONF = 260;
  const confete = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.085), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NCONF);
  confete.frustumCulled = false;
  confete.renderOrder = 6;
  const coresConf = [0xff3b4e, 0xffd24a, 0x3bd16f, 0x4aa8ff, 0xffffff, 0xff8ad8];
  const conf = [];
  const mtx = new THREE.Matrix4(), qtmp = new THREE.Quaternion(), etmp = new THREE.Euler(), esc0 = new V3(0, 0, 0), esc1 = new V3(1, 1, 1);
  for (let i = 0; i < NCONF; i++) {
    confete.setColorAt(i, new THREE.Color(coresConf[i % coresConf.length]));
    confete.setMatrixAt(i, mtx.compose(new V3(), qtmp, esc0));
    conf.push({ p: new V3(), v: new V3(), r: new THREE.Euler(), vr: new V3(), vida: 0 });
  }
  confete.instanceColor.needsUpdate = true;
  cena.add(confete);

  /* Câmera */
  const CAM0 = new V3(0, 2.4, 13.5);
  const alvoCam = new V3();
  const camPerto = new V3(), alvoPerto = new V3();
  let fov = 45;
  function enquadrar() {
    const w = window.innerWidth, h = window.innerHeight, asp = w / h;
    camera.aspect = asp;
    fov = asp < 0.8 ? 56 : asp < 1.2 ? 50 : 42;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    const esc = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    [estrelas, neve, faiscas, poeira].forEach((p) => (p.mat.uniforms.uEscala.value = esc));
    // close no Noel e no saco depois do pouso, do tamanho certo para a tela
    const pose = new THREE.Object3D();
    pose.position.copy(POUSO);
    pose.lookAt(POUSO.clone().add(RUMO));
    pose.updateMatrixWorld();
    const noelW = new V3(0, 1.5, 0.1).applyMatrix4(pose.matrixWorld);
    const sacoW = new V3(0, 1.1, -1.0).applyMatrix4(pose.matrixWorld);
    const foco = noelW.clone().lerp(sacoW, 0.3);
    const dir = new V3(0.22, 0.24, 1).normalize();
    const tg = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
    const altura = asp < 1 ? 3.6 : 4.4, largura = asp < 1 ? 3.3 : 7.4;
    const dist = Math.max(altura / (2 * tg), largura / (2 * tg * asp));
    camPerto.copy(foco).addScaledVector(dir, dist);
    // no celular o Noel fica um pouco acima do meio (o botão fica embaixo)
    alvoPerto.copy(foco).add(new V3(0, -(asp < 1 ? 0.42 : 0.3), 0));
    // no celular a câmera fica mais longe durante o voo para o trenó caber na tela
    CAM0.set(0, asp < 1 ? 3.2 : 2.4, asp < 1 ? 18 : 13.5);
  }
  enquadrar();
  window.addEventListener('resize', enquadrar);

  /* Poses do Noel */
  const POSES = {
    redeas: { ox: -1.0, oz: 0.25, cx: -0.95, cz: 0 },
    colo: { ox: -0.55, oz: 0.22, cx: -1.0, cz: 0 },
    aceno: { ox: -0.25, oz: 2.45, cx: -0.15, cz: 0.5 },
    pega: { ox: 0.05, oz: 1.0, cx: -0.25, cz: 0.2 },
    ergue: { ox: -0.35, oz: 2.75, cx: -0.1, cz: 0.15 }
  };
  const misturar = (a, b, k) => ({ ox: mix(a.ox, b.ox, k), oz: mix(a.oz, b.oz, k), cx: mix(a.cx, b.cx, k), cz: mix(a.cz, b.cz, k) });
  function aplicarBraco(s, p) {
    const b = noel.bracos[s];
    b.ombro.rotation.set(p.ox, 0, s * p.oz);
    b.cotovelo.rotation.set(p.cx, 0, s * p.cz);
  }

  /* Estado */
  let relogio = 0, ultimo = performance.now(), raf = 0, tg = null;
  let avisouPouso = false, abriu = false, aoAbrirResolve = null, destruido = false;
  let inclinacao = 0, somAtivo = op.som !== false, somVush = false, somMagia = false, somPouso = false;
  const v = new V3(), v2 = new V3(), tan = new V3(), tan2 = new V3(), q = new THREE.Quaternion();
  const maoW = new V3(), cabecaW = new V3(), inicioVoo = new V3(), destinoVoo = new V3(), ctrlVoo = new V3();
  const tampaVel = new V3(), tampaRot = new V3();
  let tampaSolta = false;
  alvoCam.copy(pontos[0]);
  let qualAmostras = 0, qualSoma = 0, qualNivel = 0;

  function atualizarTime(t, dt) {
    const u = uDe(t);
    caminho.getPointAt(u, v);
    caminho.getTangentAt(Math.min(u, 0.999), tan);
    time.position.copy(v);
    v2.copy(v).add(tan);
    time.lookAt(v2);
    // inclina nas curvas
    caminho.getTangentAt(Math.min(1, u + 0.012), tan2);
    q.copy(time.quaternion).invert();
    tan2.applyQuaternion(q);
    const alvoInc = THREE.MathUtils.clamp(-tan2.x * 5, -0.55, 0.55) * (1 - faixa(t, tToque - 1.2, tToque));
    inclinacao += (alvoInc - inclinacao) * Math.min(1, dt * 3);
    time.rotateZ(inclinacao);
    // nariz do trenó sobe um pouco antes de tocar e balança ao pousar
    const ap = faixa(t, tToque - 1.0, tToque);
    time.rotateX(-0.1 * Math.sin(ap * Math.PI));
    if (t > tToque) {
      const d = t - tToque;
      time.rotateX(0.05 * Math.exp(-d * 4) * Math.sin(d * 16));
    }
    return u;
  }

  function atualizarRenas(t, dt) {
    const voo = 1 - faixa(t, tToque - 0.2, T.vooFim + 0.3);
    const passo = voo > 0.02 ? mix(5.5, 9, voo) : 0;
    renas.forEach((r, i) => {
      r.fase += dt * passo;
      const f = r.fase;
      const amp = voo;
      r.pernas.forEach((p) => {
        const ph = f + (p.frente ? 0 : Math.PI) + (p.quadril.position.x > 0 ? 0.5 : 0);
        p.quadril.rotation.x = mix(0, (p.frente ? -0.65 : 0.65) + Math.sin(ph) * 0.45, amp);
        p.joelho.rotation.x = mix(0, (p.frente ? 0.9 : -0.5) * (0.5 + 0.5 * Math.sin(ph + 1)), amp);
      });
      r.corpo.position.y = 0.74 + Math.sin(f * 2) * 0.05 * amp;
      r.corpo.rotation.x = Math.sin(f * 2 + 0.6) * 0.06 * amp;
      // parado: olha em volta, mexe as orelhas
      const quieto = 1 - amp;
      r.cabeca.rotation.y = Math.sin(t * 0.7 + i * 2) * 0.35 * quieto;
      r.cabeca.rotation.x = (Math.sin(t * 1.1 + i) * 0.08 - 0.05) * quieto + Math.sin(f * 2) * 0.08 * amp;
      r.orelhas.forEach((o, k) => (o.rotation.x = Math.max(0, Math.sin(t * 3 + i * 1.7 + k)) * 0.5 * quieto));
    });
    m.narizRudolph.emissiveIntensity = 2 + Math.sin(t * 5) * 0.9;
    luzRudolph.intensity = 2 + Math.sin(t * 5) * 1;
  }

  function poseDoNoel(t) {
    let torcao = 0, cabY = 0, cabX = 0, riso = 0;
    let esq = POSES.redeas, dir = POSES.redeas;
    const ac = faixa(t, T.aceno - 0.2, T.aceno + 0.5);
    if (ac > 0) {
      const k = suave(ac);
      torcao = 0.95 * k; cabY = 0.35 * k;
      dir = misturar(POSES.redeas, POSES.colo, k);
      // aceno da chegada e, depois, de vez em quando
      const fimAceno = T.aceno + 2.8;
      let a = suave(ac) * (1 - suave(faixa(t, fimAceno - 0.4, fimAceno + 0.2)));
      if (t > fimAceno + 0.2) {
        const c = (t - fimAceno) % 7;
        a = suave(faixa(c, 4.5, 5.0)) * (1 - suave(faixa(c, 6.3, 6.8)));
      }
      const onda = Math.sin(t * 9) * 0.45;
      esq = misturar(misturar(POSES.redeas, POSES.colo, k), Object.assign({}, POSES.aceno, { cz: POSES.aceno.cz + onda }), a);
      riso = Math.max(0, Math.sin((t - T.aceno) * 11)) * faixa(t, T.aceno, T.aceno + 0.3) * (1 - faixa(t, T.aceno + 1.6, T.aceno + 2));
      cabX = -0.08 * a;
    }
    if (tg !== null) {
      const g = relogio - tg;
      const ida = suave(faixa(g, 0, P.pega));
      const volta = suave(faixa(g, P.mexe, P.ergue));
      const desce = suave(faixa(g, P.voa - 0.6, P.voa + 0.2));
      torcao = mix(mix(torcao, 1.55, ida), 0.95, volta);
      cabY = mix(mix(cabY, 0.5, ida), 0.35, volta);
      const mexe = faixa(g, P.pega, P.mexe) * (1 - faixa(g, P.mexe, P.mexe + 0.1));
      const pega = Object.assign({}, POSES.pega, { oz: POSES.pega.oz + Math.sin(g * 32) * 0.08 * mexe, ox: POSES.pega.ox + Math.sin(g * 27) * 0.06 * mexe });
      esq = misturar(misturar(misturar(esq, pega, ida), POSES.ergue, volta), POSES.colo, desce);
      riso = Math.max(riso, Math.max(0, Math.sin(g * 11)) * faixa(g, P.ergue, P.ergue + 0.2) * (1 - faixa(g, P.voa, P.voa + 0.3)));
      cabX = mix(cabX, 0.15, ida * (1 - volta)) - 0.1 * volta * (1 - desce);
    }
    noel.tronco.rotation.set(0, torcao, 0);
    noel.cabeca.rotation.set(cabX, cabY, 0);
    aplicarBraco(1, esq);
    aplicarBraco(-1, dir);
    const resp = 1 + Math.sin(t * 2.2) * 0.012 + riso * 0.035;
    noel.barriga.scale.set(1.06 * (1 + riso * 0.02), resp, 0.96);
    noel.tronco.position.y = 0.04 + riso * 0.025;
  }

  function atualizarCamera(t, dt) {
    const perto = suave(faixa(t, tToque - 0.3, T.vooFim + 1.4));
    // durante o voo a câmera acompanha o trenó (um pouco à frente)
    caminho.getTangentAt(Math.min(uDe(t), 0.999), tan);
    v.copy(time.position).addScaledVector(tan, 2);
    if (t < 0.05) alvoCam.copy(v); else alvoCam.lerp(v, Math.min(1, dt * 3.4));
    camera.position.copy(CAM0).lerp(camPerto, perto);
    v2.copy(alvoCam).lerp(alvoPerto, perto);
    camera.lookAt(v2);
  }

  function atualizarPresente(t, dt) {
    if (tg === null) return;
    const g = t - tg;
    noel.bracos[1].mao.getWorldPosition(maoW);
    camera.getWorldDirection(v);
    if (g < P.mexe) { suporte.visible = false; return; }
    suporte.visible = true;
    if (g < P.segura) {
      // sai do saco na mão do Noel
      const k = suave(faixa(g, P.mexe, P.mexe + 0.35));
      suporte.position.copy(maoW).add(v2.set(0, 0.2 * k, 0));
      suporte.scale.setScalar(0.25 + 0.75 * k);
      suporte.lookAt(camera.position);
      suporte.rotateY(0.6 + Math.sin(g * 3) * 0.2);
      inicioVoo.copy(suporte.position);
      return;
    }
    // voa até a frente da tela
    const tgf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dist = 2.3;
    const asp = camera.aspect;
    const visH = 2 * dist * tgf;
    const alvoTam = (asp < 1 ? 0.2 : 0.3) * visH / 0.36;
    const cima = v2.set(0, 1, 0).applyQuaternion(camera.quaternion);
    destinoVoo.copy(camera.position).addScaledVector(v, dist).addScaledVector(cima, visH * (asp < 1 ? 0.02 : -0.02));
    const k = entraSai(faixa(g, P.segura, P.voa));
    ctrlVoo.copy(inicioVoo).lerp(destinoVoo, 0.5).addScaledVector(cima, 1.4);
    // curva de Bézier quadrática
    const a = 1 - k;
    suporte.position.set(0, 0, 0)
      .addScaledVector(inicioVoo, a * a)
      .addScaledVector(ctrlVoo, 2 * a * k)
      .addScaledVector(destinoVoo, k * k);
    let escala = mix(1, alvoTam, k);
    suporte.lookAt(camera.position);
    suporte.rotateY((1 - k) * Math.PI * 3 + 0.62);
    suporte.rotateX(0.38 * k);
    // treme antes de abrir
    const tr = faixa(g, P.voa + 0.15, P.treme);
    if (tr > 0 && !abriu) {
      const f = tr * tr;
      suporte.rotateZ(Math.sin(g * 46) * 0.12 * f);
      suporte.position.addScaledVector(cima, Math.abs(Math.sin(g * 23)) * 0.03 * f);
      escala *= 1 + Math.sin(g * 30) * 0.03 * f;
    }
    halo.position.copy(destinoVoo).addScaledVector(v, 0.4);
    raios.position.copy(halo.position);
    halo.material.opacity = 0.4 * tr;
    halo.scale.setScalar(visH * (0.35 + tr * 0.3));
    if (!abriu && g >= P.treme) abrir(visH);
    if (abriu) {
      const d = g - P.treme;
      const brilho = Math.exp(-d * 2.2);
      halo.material.opacity = 0.28 + 0.4 * brilho;
      halo.scale.setScalar(visH * (0.55 + brilho * 0.45));
      raios.material.opacity = 0.5 + 0.25 * brilho;
      raios.scale.setScalar(visH * mix(0.4, 1.5, Math.min(1, d * 3)));
      raios.material.rotation += dt * 0.25;
      escala *= 1 - suave(faixa(d, 0.25, 0.9));
      if (tampaSolta) {
        tampaVel.y -= 9 * dt;
        presente.tampa.position.addScaledVector(tampaVel, dt);
        presente.tampa.rotation.x += tampaRot.x * dt;
        presente.tampa.rotation.z += tampaRot.z * dt;
      }
    }
    suporte.scale.setScalar(Math.max(0.0001, escala));
  }

  function abrir(visH) {
    abriu = true;
    if (som && somAtivo) som.magia();
    // a tampa sai voando
    tampaSolta = true;
    tampaVel.set(aleat(-1, 1), 6.5, aleat(0.5, 1.5));
    tampaRot.set(aleat(4, 7), 0, aleat(-5, 5));
    // confete
    camera.getWorldDirection(v);
    const cima = new V3(0, 1, 0).applyQuaternion(camera.quaternion);
    const lado = new V3(1, 0, 0).applyQuaternion(camera.quaternion);
    conf.forEach((c) => {
      c.p.copy(suporte.position).addScaledVector(cima, 0.1);
      const ang = aleat(-1.25, 1.25), forca = aleat(2.2, 5.5);
      c.v.copy(cima).multiplyScalar(Math.cos(ang) * forca).addScaledVector(lado, Math.sin(ang) * forca * 1.1).addScaledVector(v, aleat(-2.5, 0.5));
      c.r.set(aleat(0, 6), aleat(0, 6), aleat(0, 6));
      c.vr.set(aleat(-12, 12), aleat(-12, 12), aleat(-12, 12));
      c.vida = aleat(3.5, 5.5);
    });
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * Math.PI * 2, f = aleat(1, 4);
      v2.copy(cima).multiplyScalar(Math.sin(a) * f).addScaledVector(lado, Math.cos(a) * f);
      faiscas.emitir(suporte.position.x, suporte.position.y, suporte.position.z, v2.x, v2.y, v2.z, aleat(0.6, 1.4), aleat(0.04, 0.09), 1, aleat(0.75, 1), aleat(0.4, 0.8));
    }
    if (op.aoAbrir) setTimeout(() => !destruido && op.aoAbrir(), 120);
    if (aoAbrirResolve) aoAbrirResolve();
  }

  function atualizarConfete(dt) {
    let algum = false;
    conf.forEach((c, i) => {
      if (c.vida <= 0) return;
      algum = true;
      c.vida -= dt;
      c.v.y -= 3.2 * dt;
      c.v.multiplyScalar(Math.exp(-1.8 * dt));
      c.v.x += Math.sin(c.vida * 5 + i) * 0.6 * dt;
      c.p.addScaledVector(c.v, dt);
      c.r.x += c.vr.x * dt; c.r.y += c.vr.y * dt; c.r.z += c.vr.z * dt;
      qtmp.setFromEuler(etmp.set(c.r.x, c.r.y, c.r.z));
      confete.setMatrixAt(i, mtx.compose(c.p, qtmp, c.vida > 0 ? esc1 : esc0));
    });
    if (algum) confete.instanceMatrix.needsUpdate = true;
  }

  function atualizarParticulas(t, dt, u) {
    // rastro dourado do trenó e das renas durante o voo
    if (t > T.vooIni && t < tToque + 0.1) {
      const n = Math.round(dt * 260);
      for (let i = 0; i < n; i++) {
        v.set(aleat(-0.55, 0.55), aleat(0.05, 0.5), aleat(-1.7, -1.2));
        time.localToWorld(v);
        const ouro = Math.random() > 0.35;
        faiscas.emitir(v.x, v.y, v.z, aleat(-0.3, 0.3), aleat(-0.2, 0.3), aleat(-0.3, 0.3), aleat(0.9, 1.8), aleat(0.07, 0.16), 1, ouro ? 0.82 : 1, ouro ? 0.4 : 1);
      }
      for (let i = 0; i < Math.round(dt * 90); i++) {
        const r = renas[Math.floor(Math.random() * 3)];
        v.set(r.x + aleat(-0.2, 0.2), 0.12, r.z + aleat(-0.3, 0.3));
        time.localToWorld(v);
        faiscas.emitir(v.x, v.y, v.z, aleat(-0.2, 0.2), aleat(-0.3, 0.1), aleat(-0.2, 0.2), aleat(0.5, 1.1), aleat(0.05, 0.1), 1, 0.9, 0.6);
      }
    }
    // poeira de neve quando os esquis encostam
    if (t > tToque - 0.05 && t < T.vooFim + 0.2) {
      const forca = 1 - faixa(t, tToque, T.vooFim);
      const n = Math.round(dt * 420 * forca);
      for (let i = 0; i < n; i++) {
        const l = Math.random() > 0.5 ? 1 : -1;
        v.set(l * 0.55, 0.05, aleat(-1.5, 1.2));
        time.localToWorld(v);
        v2.set(l * aleat(0.6, 2.2), aleat(0.8, 2.4), aleat(-1.5, 0.2)).applyQuaternion(time.quaternion);
        poeira.emitir(v.x, v.y, v.z, v2.x, v2.y, v2.z, aleat(0.5, 1.1), aleat(0.08, 0.2), 0.95, 0.97, 1);
      }
      for (const r of renas) {
        if (Math.random() > forca * 0.6) continue;
        v.set(r.x + aleat(-0.15, 0.15), 0.03, r.z + aleat(-0.3, 0.3));
        time.localToWorld(v);
        poeira.emitir(v.x, v.y, v.z, aleat(-0.4, 0.4), aleat(0.5, 1.2), aleat(-0.4, 0.4), aleat(0.4, 0.8), aleat(0.06, 0.14), 0.95, 0.97, 1);
      }
    }
    faiscas.atualizar(dt, 0.25, 1.2);
    poeira.atualizar(dt, 4.5, 1.6);
    // neve caindo devagar
    const p = neve.pos;
    for (let i = 0; i < NNEVE; i++) {
      const j = i * 3;
      p[j + 1] -= velNeve[i] * dt;
      p[j] += Math.sin(t * 0.7 + i) * 0.15 * dt;
      if (p[j + 1] < -1) { p[j + 1] = 16; p[j] = aleat(-18, 18); p[j + 2] = aleat(-22, 12); }
    }
    neve.pontos.geometry.attributes.position.needsUpdate = true;
    // estrelas piscando
    for (let i = 0; i < 520; i += 7) estrelas.alfa[i] = alfaEstrela[i] * (0.55 + 0.45 * Math.sin(t * 2 + i));
    estrelas.pontos.geometry.attributes.aAlfa.needsUpdate = true;
    // luzes da árvore
    arvore.lampadas.forEach((mt, i) => (mt.emissiveIntensity = 1.3 + Math.max(0, Math.sin(t * 2.4 + i * 1.3)) * 2.2));
    brilhoEstrela.material.opacity = 0.6 + Math.sin(t * 3) * 0.2;
    luzArvore.intensity = 7 + Math.sin(t * 2.4) * 1.5;
  }

  function atualizarBalao(t) {
    const b = op.balao;
    if (!b) return;
    const g = tg === null ? -1 : relogio - tg;
    const mostra = t > T.aceno + 0.1 && t < T.aceno + 3.1 && tg === null;
    void g;
    b.classList.toggle('on', mostra);
    if (!mostra) return;
    noel.cabeca.getWorldPosition(cabecaW);
    cabecaW.y += 0.55;
    cabecaW.project(camera);
    const x = (cabecaW.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-cabecaW.y * 0.5 + 0.5) * window.innerHeight;
    b.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }

  function ajustarQualidade(t, dt) {
    if (t < 1 || qualNivel > 1) return;
    qualAmostras++; qualSoma += dt;
    if (qualAmostras < 50) return;
    const media = qualSoma / qualAmostras;
    qualAmostras = 0; qualSoma = 0;
    if (media > 1 / 26) {
      qualNivel++;
      if (dpr > 1) { dpr = Math.max(1, dpr * 0.66); renderer.setPixelRatio(dpr); enquadrar(); }
      else { lua.castShadow = false; qualNivel = 2; }
    }
  }

  function quadro(agora) {
    if (destruido) return;
    raf = requestAnimationFrame(quadro);
    const dt = Math.min(0.05, Math.max(0, (agora - ultimo) / 1000));
    ultimo = agora;
    relogio += dt;
    const t = relogio;
    const u = atualizarTime(t, dt);
    atualizarRenas(t, dt);
    poseDoNoel(t);
    atualizarCamera(t, dt);
    cena.updateMatrixWorld();
    atualizarPresente(t, dt);
    atualizarParticulas(t, dt, u);
    atualizarConfete(dt);
    if (som) {
      const perto = clamp01(1.25 - camera.position.distanceTo(time.position) / 45);
      som.sinos(somAtivo && t < tToque + 0.4 ? 0.35 + perto * 0.65 : 0);
      if (somAtivo && !somPouso && t > tToque) { somPouso = true; }
      if (somAtivo && tg !== null && !somVush && relogio - tg > P.segura) { somVush = true; som.vush(); }
    }
    if (!avisouPouso && t > T.botao) { avisouPouso = true; if (op.aoPousar) op.aoPousar(); }
    renderer.render(cena, camera);
    atualizarBalao(t);
    ajustarQualidade(t, dt);
  }
  raf = requestAnimationFrame(quadro);

  function tirar() {
    if (tg !== null) return Promise.resolve();
    if (som) som.retomar();
    if (relogio < T.botao) relogio = T.botao; // pulou a chegada: o Noel já está pousado
    tg = relogio;
    if (som && somAtivo) som.chacoalho();
    return new Promise((ok) => { aoAbrirResolve = ok; });
  }

  function destruir() {
    destruido = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', enquadrar);
    cena.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((mt) => { if (mt.map) mt.map.dispose(); if (mt.uniforms && mt.uniforms.uTex) mt.uniforms.uTex.value.dispose(); mt.dispose(); });
    });
    if (cena.environment) cena.environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // libera a placa de vídeo na hora (o iPhone limita os contextos WebGL)
    if (renderer.domElement.parentNode) renderer.domElement.remove();
    if (som && !op.audio) som.fechar();
  }

  const controle = {
    tirar, destruir,
    ligarSom(sim) { somAtivo = !!sim; if (som) { som.retomar(); som.ligar(somAtivo); } },
    retomarSom() { if (som) som.retomar(); },
    pular() { if (relogio < T.botao) relogio = T.botao - 0.4; },
    // para testes: ir para um ponto da animação
    irPara(s) { relogio = s; ultimo = performance.now(); },
    irParaPresente(s) { if (tg === null) tirar(); relogio = tg + s; }
  };
  if (op.debug) window.__noel = controle;
  return controle;
}
