// Trazado de rayos analítico en tiempo real (WebGL, un solo sombreador).
// Cada proyecto es una esfera metálica; el rayo se resuelve con la cuadrática
// t = -b - sqrt(b² - c). Sin texturas, sin modelos, sin bibliotecas.

const MAX = 40;
const ANILLOS = 6;

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
#define N ${MAX}
#define NR ${ANILLOS}
uniform vec2 uRes;
uniform float uT;
uniform vec3 uCam, uCR, uCU, uCF;
uniform float uTan;
uniform vec4 uS[N];      // xyz centro, w radio
uniform vec4 uM[N];      // rgb reflectancia del metal, w = realce (0..1)
uniform int uN;
uniform vec4 uRing[NR];  // x radio, y brillo
uniform int uBounces;
uniform float uLim;      // radio del sistema (para descartar rayos)
uniform float uShift;    // desplaza el centro óptico (en unidades de uv)

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }

// Estudio de luz procedural: lo que las esferas reflejan.
vec3 env(vec3 d, float nitido){
  float up = clamp(d.y, -1.0, 1.0);
  vec3 c = mix(vec3(0.012, 0.020, 0.070), vec3(0.0, 0.001, 0.006), smoothstep(-0.05, 0.75, up));
  c += vec3(0.030, 0.075, 0.520) * exp(-abs(up)*14.0) * 0.55;          // horizonte azul rey
  c += vec3(0.300, 0.080, 0.700) * exp(-abs(up-0.06)*40.0) * 0.20;     // filo violeta
  if(nitido < 0.5){
    // visto a través del piso: solo un lavado suave, sin formas duras
    c += vec3(0.020, 0.050, 0.300) * smoothstep(0.0, 1.0, up) * 0.55;
    c += vec3(0.090, 0.030, 0.260) * exp(-abs(up - 0.25)*5.0) * 0.30;
    return c;
  }
  if(d.y > 0.02){
    vec2 q = d.xz / d.y;
    // caja de luz cenital
    float a = smoothstep(1.30, 1.05, abs(q.x)) * smoothstep(0.42, 0.30, abs(q.y - 0.15));
    c += vec3(0.86, 0.93, 1.25) * 5.5 * a;
    // dos tubos largos
    float b1 = smoothstep(0.075, 0.035, abs(q.y + 1.55)) * smoothstep(3.4, 2.8, abs(q.x));
    float b2 = smoothstep(0.075, 0.035, abs(q.y - 1.95)) * smoothstep(3.4, 2.8, abs(q.x));
    c += vec3(0.16, 0.34, 1.60) * 4.0 * b1;
    c += vec3(0.62, 0.22, 1.50) * 3.6 * b2;
  }
  // paneles laterales
  if(abs(d.x) > 0.02){
    vec2 q = d.yz / abs(d.x);
    float s = smoothstep(0.50, 0.38, abs(q.x - 0.62)) * smoothstep(1.05, 0.85, abs(q.y));
    c += (d.x > 0.0 ? vec3(0.10, 0.26, 1.35) : vec3(0.50, 0.16, 1.30)) * 2.3 * s;
  }
  return c;
}

float iSph(vec3 ro, vec3 rd, vec4 s){
  vec3 oc = ro - s.xyz;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - s.w*s.w;
  float h = b*b - c;
  if(h < 0.0) return -1.0;
  return -b - sqrt(h);
}

// Piso: retícula polar, órbitas y sombra de contacto.
vec3 floorLocal(vec3 p, float t, out float occ){
  float r = length(p.xz);
  float px = t * uTan * 2.0 / uRes.y;                 // tamaño de un píxel en el mundo
  float w = px * 1.15 / max(0.12, abs(normalize(p - uCam).y));
  vec3 e = vec3(0.0);
  for(int i = 0; i < NR; i++){
    float R = uRing[i].x;
    if(R <= 0.0) continue;
    float d = abs(r - R);
    float l = smoothstep(w*1.6, 0.0, d);
    e += mix(vec3(0.10, 0.22, 1.00), vec3(0.75, 0.86, 1.00), uRing[i].y) * l * (0.30 + 1.9*uRing[i].y);
    e += vec3(0.08, 0.16, 0.90) * exp(-d*d*26.0) * 0.035 * (1.0 + 5.0*uRing[i].y);
  }
  // marcas angulares cada 10°, radios cada 30°
  float ang = atan(p.z, p.x);
  float seg = abs(fract(ang * 5.729578 + 0.5) - 0.5) / 5.729578 * r;
  float ticks = smoothstep(w*1.2, 0.0, seg) * smoothstep(0.10, 0.0, abs(r - uLim - 0.42) - 0.09);
  float seg2 = abs(fract(ang * 1.909859 + 0.5) - 0.5) / 1.909859 * r;
  float spokes = smoothstep(w*1.0, 0.0, seg2) * smoothstep(1.4, 1.9, r) * smoothstep(uLim + 0.5, uLim - 0.4, r);
  e += vec3(0.20, 0.34, 1.00) * (ticks*0.55 + spokes*0.07);
  float fade = exp(-r*r*0.0046);
  // oclusión analítica esfera → plano
  occ = 1.0;
  for(int i = 0; i < N; i++){
    if(i >= uN) break;
    vec3 dv = uS[i].xyz - p;
    float l2 = dot(dv, dv);
    float l = sqrt(l2);
    float o = (dv.y / l) * (uS[i].w*uS[i].w) / l2;
    occ -= clamp(o, 0.0, 1.0) * 0.85;
  }
  occ = clamp(occ, 0.0, 1.0);
  vec3 base = vec3(0.003, 0.005, 0.014) + vec3(0.006, 0.016, 0.085) * exp(-r*r*0.030);
  return (base + e) * fade;
}

vec3 render(vec3 ro, vec3 rd){
  vec3 col = vec3(0.0);
  vec3 thr = vec3(1.0);
  bool open = true;
  float nit = 1.0;
  for(int k = 0; k < 3; k++){
    if(k >= uBounces) break;
    float tm = 1e9;
    vec4 hs = vec4(0.0);
    vec4 hm = vec4(0.0);
    // descartar si el rayo no cruza la cápsula del sistema
    float bq = dot(ro, rd);
    float cq = dot(ro, ro) - (uLim + 2.0)*(uLim + 2.0);
    if(bq*bq - cq > 0.0){
      for(int i = 0; i < N; i++){
        if(i >= uN) break;
        float t = iSph(ro, rd, uS[i]);
        if(t > 0.002 && t < tm){ tm = t; hs = uS[i]; hm = uM[i]; }
      }
    }
    float tf = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
    if(tm > 1e8 && tf > 1e8){ col += thr * env(rd, nit); open = false; break; }
    if(tf < tm){
      vec3 p = ro + rd*tf;
      float occ;
      vec3 loc = floorLocal(p, tf, occ);
      col += thr * loc * (0.25 + 0.75*occ);
      float F = 0.035 + 0.965 * pow(1.0 - clamp(-rd.y, 0.0, 1.0), 5.0);
      float far = exp(-dot(p.xz, p.xz) * 0.0030);
      thr *= F * 0.60 * far * (0.30 + 0.70*occ);
      // rugosidad mínima: evita el espejo perfecto
      vec2 j = vec2(hash(p.xz*37.0 + uT), hash(p.zx*53.0 - uT)) - 0.5;
      rd = normalize(reflect(rd, vec3(0.0, 1.0, 0.0)) + vec3(j.x, 0.0, j.y) * 0.012);
      ro = p + vec3(0.0, 0.002, 0.0);
      nit = 0.0;
    } else {
      vec3 p = ro + rd*tm;
      vec3 n = (p - hs.xyz) / hs.w;
      float c = 1.0 - clamp(dot(-rd, n), 0.0, 1.0);
      vec3 F = hm.rgb + (1.0 - hm.rgb) * pow(c, 5.0);
      col += thr * hm.w * (vec3(0.18, 0.42, 1.70) * pow(c, 2.2) * 2.4 + vec3(0.02, 0.05, 0.22));
      thr *= F;
      rd = reflect(rd, n);
      ro = p + n * 0.003;
      nit = 1.0;
    }
    if(max(thr.r, max(thr.g, thr.b)) < 0.004){ open = false; break; }
  }
  if(open) col += thr * env(rd, nit);
  return col;
}

vec3 aces(vec3 x){ return clamp((x*(2.51*x + 0.03)) / (x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }

void main(){
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  uv.x -= uShift;
  vec3 rd = normalize(uCF + (uv.x*uCR + uv.y*uCU) * uTan);
  vec3 col = render(uCam, rd);
  col = aces(col * 1.05);
  col = pow(col, vec3(1.0/2.2));
  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - dot(v, v) * 0.55;
  col += (hash(gl_FragCoord.xy + fract(uT)*91.7) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };

// Reflectancia (F0) por familia: el anillo da la identidad, el metal la acompaña.
export const METALES = [
  [0.94, 0.95, 0.98],  // cromo
  [0.10, 0.26, 0.96],  // cobalto
  [0.46, 0.16, 0.96],  // violeta anodizado
  [0.14, 0.72, 0.95],  // acero cian
  [0.72, 0.74, 0.80],  // titanio
  [0.22, 0.23, 0.29],  // grafito
];

export function crearSistema(canvas, cuerpos, opciones = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
          || canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;

  const compilar = (tipo, src) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.error(e); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), t: U('uT'), cam: U('uCam'), cr: U('uCR'), cu: U('uCU'), cf: U('uCF'), tan: U('uTan'),
              s: U('uS'), m: U('uM'), n: U('uN'), ring: U('uRing'), b: U('uBounces'), lim: U('uLim'), shift: U('uShift') };

  // ── Geometría del sistema ────────────────────────────────────────────────
  // cuerpos[0] es el núcleo. El resto: { anillo, radio, metal }.
  const lista = cuerpos.slice(0, MAX);
  const porAnillo = new Map();
  lista.forEach((c, i) => { if (i === 0) return; (porAnillo.get(c.anillo) || porAnillo.set(c.anillo, []).get(c.anillo)).push(i); });
  const nAn = Math.min(ANILLOS, Math.max(0, ...lista.slice(1).map((c) => c.anillo + 1)));
  const R0 = 2.3, DR = 1.14;
  const radioAnillo = (k) => R0 + DR * k;
  const limite = radioAnillo(Math.max(0, nAn - 1)) + 0.7;
  lista.forEach((c, i) => {
    if (i === 0) { c.R = 0; c.fase = 0; c.w = 0; return; }
    const g = porAnillo.get(c.anillo);
    c.R = radioAnillo(c.anillo);
    c.fase = (g.indexOf(i) / g.length) * Math.PI * 2 + c.anillo * 0.9;
    c.w = 0.42 * Math.pow(c.R, -1.5) * (c.anillo % 2 ? -1 : 1);   // tercera ley de Kepler: ω ∝ R^(-3/2)
  });

  const S = new Float32Array(MAX * 4), M = new Float32Array(MAX * 4), RG = new Float32Array(ANILLOS * 4);
  const estado = { foco: -1, t: 0, escala: 1, fps: 60, px: 0, rebotes: 3, visible: true, mx: 0, my: 0, cam: null };
  const realce = new Float32Array(MAX);

  function posiciones(t) {
    lista.forEach((c, i) => {
      let x = 0, y, z = 0;
      if (i === 0) { y = c.radio + 0.34 + Math.sin(t * 0.5) * 0.04; }
      else { const a = c.fase + c.w * t; x = Math.cos(a) * c.R; z = Math.sin(a) * c.R; y = c.radio + 0.16 + Math.sin(t * 0.7 + i) * 0.025; }
      c.pos = [x, y, z];
      S.set([x, y, z, c.radio], i * 4);
      realce[i] += ((estado.foco === i ? 1 : 0) - realce[i]) * 0.12;
      const f = c.metal, ap = c.apagado ? 0.16 : 1;
      M.set([f[0] * ap, f[1] * ap, f[2] * ap, realce[i]], i * 4);
    });
    for (let k = 0; k < ANILLOS; k++) {
      const activo = estado.foco > 0 && lista[estado.foco].anillo === k ? 1 : 0;
      RG[k * 4 + 1] += (activo - RG[k * 4 + 1]) * 0.1;
      RG[k * 4] = k < nAn ? radioAnillo(k) : 0;
    }
  }

  function camara(t, aspecto) {
    const vert = aspecto < 0.85;
    const elev = (vert ? 0.98 : 0.33) + estado.my * 0.05;
    const tan = Math.tan(vert ? 0.42 : 0.30);
    // En horizontal el sistema se centra al 58 % del ancho y cabe completo;
    // en vertical se encuadra el anillo medio y el resto pasa girando.
    const shift = vert ? 0 : 0.16 * aspecto;
    const cabe = vert ? radioAnillo(Math.min(nAn - 1, 2)) + 0.9 : limite * 1.03;
    const D = cabe / (tan * (vert ? aspecto : aspecto * 0.84));
    const az = t * 0.035 + estado.mx * 0.22 + 0.6;
    const pos = [Math.sin(az) * Math.cos(elev) * D, Math.sin(elev) * D + 0.6, Math.cos(az) * Math.cos(elev) * D];
    const obj = [0, vert ? 0.3 : -0.9, 0];
    const f = norm(sub(obj, pos));
    const r = norm(cross(f, [0, 1, 0]));
    const up = cross(r, f);
    return { pos, f, r, up, tan, shift };
  }

  function ajustar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const W = Math.max(2, Math.round(w * estado.escala)), H = Math.max(2, Math.round(h * estado.escala));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    estado.px = W * H;
    return w / h;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tope = dpr < 1.5 ? 1.5 : dpr;       // en pantallas de 1x se sobremuestrea para suavizar bordes
  estado.escala = Math.min(tope, Math.sqrt(1.7e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
  estado.escala = Math.max(0.5, estado.escala);

  function dibujar(t) {
    const aspecto = ajustar();
    posiciones(t);
    const c = camara(t, aspecto);
    estado.cam = c; estado.aspecto = aspecto;
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.t, t % 1000);
    gl.uniform3fv(u.cam, c.pos); gl.uniform3fv(u.cr, c.r); gl.uniform3fv(u.cu, c.up); gl.uniform3fv(u.cf, c.f);
    gl.uniform1f(u.tan, c.tan); gl.uniform1f(u.shift, c.shift);
    gl.uniform4fv(u.s, S); gl.uniform4fv(u.m, M); gl.uniform4fv(u.ring, RG);
    gl.uniform1i(u.n, lista.length); gl.uniform1i(u.b, estado.rebotes); gl.uniform1f(u.lim, limite);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Proyección mundo → pantalla (para etiquetas) y rayo de puntero (para elegir).
  function aPantalla(p) {
    const c = estado.cam; if (!c) return null;
    const d = sub(p, c.pos), z = dot(d, c.f);
    if (z <= 0.01) return null;
    const x = dot(d, c.r) / (z * c.tan) + c.shift, y = dot(d, c.up) / (z * c.tan);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    return { x: w / 2 + x * h / 2, y: h / 2 - y * h / 2, escala: h / 2 / (z * c.tan) };
  }
  function elegir(cx, cy) {
    const c = estado.cam; if (!c) return -1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ux = (cx * 2 - w) / h - c.shift, uy = (h - cy * 2) / h;
    const rd = norm([c.f[0] + (ux * c.r[0] + uy * c.up[0]) * c.tan, c.f[1] + (ux * c.r[1] + uy * c.up[1]) * c.tan, c.f[2] + (ux * c.r[2] + uy * c.up[2]) * c.tan]);
    let mejor = -1, tm = 1e9;
    lista.forEach((b, i) => {
      const oc = sub(c.pos, b.pos), bb = dot(oc, rd);
      const rr = b.radio * 1.35 + 0.10;                 // margen para el dedo
      const hh = bb * bb - (dot(oc, oc) - rr * rr);
      if (hh < 0) return;
      const t = -bb - Math.sqrt(hh);
      if (t > 0 && t < tm) { tm = t; mejor = i; }
    });
    return mejor;
  }

  // ── Bucle con resolución adaptable ───────────────────────────────────────
  const quieto = opciones.quieto || false;
  let raf = 0, previo = 0, acum = 0, cuadros = 0, lentos = 0, t0 = performance.now(), fijo = false;
  function cuadro(ahora) {
    raf = requestAnimationFrame(cuadro);
    if (!estado.visible) { previo = ahora; return; }
    const dt = Math.min(0.1, (ahora - previo) / 1000 || 0.016); previo = ahora;
    if (!quieto) estado.t += dt;
    dibujar(estado.t + 40);
    acum += dt; cuadros++;
    if (acum >= 1) {
      estado.fps = cuadros / acum;
      if (!fijo) {
        if (estado.fps < 44 && estado.escala > 0.5) { estado.escala = Math.max(0.5, estado.escala * 0.84); lentos++; }
        else if (estado.fps < 30 && estado.rebotes > 2) { estado.rebotes = 2; }
        else if (estado.fps > 57 && lentos === 0 && estado.escala < tope) { estado.escala = Math.min(tope, estado.escala * 1.12); }
        if (ahora - t0 > 9000) fijo = true;
      }
      acum = 0; cuadros = 0;
      opciones.alMedir && opciones.alMedir(estado);
    }
    opciones.alCuadro && opciones.alCuadro(estado);
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((e) => { estado.visible = e[0].isIntersecting && !document.hidden; }) : null;
  io && io.observe(canvas);
  document.addEventListener('visibilitychange', () => { if (document.hidden) estado.visible = false; else if (!io) estado.visible = true; else { io.unobserve(canvas); io.observe(canvas); } });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); });
  raf = requestAnimationFrame(cuadro);

  return {
    estado, lista, aPantalla, elegir,
    enfocar(i) { estado.foco = i; },
    puntero(nx, ny) { estado.mx += (nx - estado.mx) * 0.08; estado.my += (ny - estado.my) * 0.08; },
    apagar(i, v) { if (lista[i]) lista[i].apagado = v; },
  };
}
