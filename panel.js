// Panel: todo lo que se ve sale de evidencia.json (medido) o de su fuente pública (en vivo).
import { crearSistema, METALES } from './rt.js';

const $ = (s, r = document) => r.querySelector(s);
const es = new Intl.NumberFormat('es-MX');
const fmt = (v) => (typeof v === 'number' ? es.format(v) : String(v));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const compacto = (n) => (n >= 1e6 ? [(n / 1e6).toFixed(1), 'M'] : n >= 1e4 ? [(n / 1e3).toFixed(1), 'k'] : [es.format(n), '']);
const corto = (n) => compacto(n).join(n >= 1e6 ? ' ' : '');
const ZONA = 'America/Mexico_City';
const fecha = (iso, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('es-MX', { timeZone: iso.length === 10 ? undefined : ZONA, ...o }).replace(/\./g, '');
const hora = (d = new Date()) => d.toLocaleTimeString('es-MX', { timeZone: ZONA, hour12: false });
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLECHA = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Lee una ruta dentro de un JSON: a.b.0.c · lista.length · lista[k=v].length · alternativa|otra
function leer(obj, ruta) {
  for (const alt of String(ruta).split('|')) {
    let v = obj, ok = true;
    for (const seg of alt.match(/[^.\[\]]+|\[[^\]]+\]/g) || []) {
      if (v == null) { ok = false; break; }
      if (seg[0] === '[') { const [k, val] = seg.slice(1, -1).split('='); v = Array.isArray(v) ? v.filter((x) => String(x?.[k]) === val) : undefined; }
      else if (seg === 'length') v = Array.isArray(v) ? v.length : undefined;
      else v = v[seg];
    }
    if (ok && v !== undefined && v !== null) return v;
  }
  return null;
}

// Atributos de origen: lo que se ve con el cursor (y la fuente, con clic).
const origen = ({ t, f, c, u, vivo }) => ` tabindex="0" data-t="${esc(t)}"${f ? ` data-f="${esc(f)}"` : ''}${c ? ` data-c="${esc(c)}"` : ''}${u ? ` data-u="${esc(u)}"` : ''}${vivo ? ' data-vivo="1"' : ''}`;

const E = await fetch('evidencia.json', { cache: 'no-cache' }).then((r) => r.json());
const MEDIDO = `medido ${fecha(E.medido, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
const famNombre = Object.fromEntries(E.familias.map((f) => [f.id, f.nombre]));
const famIndice = Object.fromEntries(E.familias.map((f, i) => [f.id, i]));
const todos = [E.nucleo, ...E.proyectos];
const porId = Object.fromEntries(todos.map((p) => [p.id, p]));
const sitio = (p) => p.dominio || (p.url ? new URL(p.url).host + new URL(p.url).pathname.replace(/\/$/, '') : '');

const valorCifra = (c) => (c.de != null ? `${fmt(c.v)}/${fmt(c.de)}` : fmt(c.v));
const origenCifra = (p, c) => origen({
  t: `${valorCifra(c)} ${c.e}`, f: c.f, u: c.u, vivo: c.clase === 'vivo',
  c: c.clase === 'oficial' ? 'fuente oficial · ' + MEDIDO : c.clase === 'documentado' ? 'documentado, no medido ahora' : MEDIDO,
});

// ── Cifras principales ───────────────────────────────────────────────────
const T = E.totales, G = E.github, TR = E.trafico;
const ORIGEN_VIS = TR ? `Cloudflare · ${TR.zonas} dominios · direcciones IP distintas por día y por dominio, sumadas. Incluye robots` : '';
const ORIGEN_REQ = TR ? `Cloudflare · ${TR.zonas} dominios · todas las peticiones HTTP, incluidos robots` : '';
const filas = porId.api?.cifras.find((c) => c.vivo?.ruta === 'microdatos.filas');
function pintarKpis() {
  const [fv, fu] = filas ? compacto(filas.v) : ['—', ''];
  const k = [
    { id: 'linea', v: `${T.enLinea}<small>/${T.dominios}</small>`, e: 'dominios en línea', pulso: true,
      o: { t: `${T.enLinea} de ${T.dominios} dominios responden`, f: 'Cada dominio se consulta al medir y otra vez desde este navegador al abrir la página', c: MEDIDO } },
    G && { id: 'racha', v: `${fmt(G.racha)}<small>días</small>`, e: 'seguidos en GitHub',
      o: { t: `${G.racha} días seguidos con contribuciones`, f: `GitHub · calendario de contribuciones de ${G.usuario}, desde ${fecha(G.rachaDesde)}`, c: MEDIDO, u: G.u } },
    TR ? { id: 'visitantes', v: `${compacto(TR.total30.visitantes)[0]}<small>${compacto(TR.total30.visitantes)[1]}</small>`, e: 'visitantes · 30 días',
      o: { t: `${fmt(TR.total30.visitantes)} visitantes únicos en 30 días`, f: ORIGEN_VIS, c: MEDIDO } }
    : { id: 'commits', v: fmt(T.commits), e: `commits · ${T.repos} repos`,
      o: { t: `${fmt(T.commits)} commits propios en ${T.repos} repositorios`, f: `git log por autor, desde ${fecha(T.desde)}. No cuenta robots de publicación`, c: MEDIDO } },
    filas && { id: 'filas', v: `${fv}<small>${fu}</small>`, e: 'filas de datos abiertos', pulso: true,
      o: { t: `${fmt(filas.v)} filas de microdatos del INEGI servidas por API`, f: filas.f, c: MEDIDO, u: filas.u, vivo: true } },
  ].filter(Boolean);
  const html = k.map((x) => `<div class="kpi" data-k="${x.id}"${origen(x.o)}><dd>${x.v}</dd><dt>${x.pulso ? '<i class="pulso" hidden></i>' : ''}${esc(x.e)}</dt></div>`).join('');
  $('#kpis').innerHTML = html; $('#kpis-abajo').innerHTML = html;
}
pintarKpis();
const ponerKpi = (id, htmlValor, o) => document.querySelectorAll(`[data-k="${id}"]`).forEach((n) => {
  $('dd', n).innerHTML = htmlValor; const p = $('.pulso', n); if (p) p.hidden = false;
  if (o) { n.dataset.t = o.t; if (o.c) n.dataset.c = o.c; n.dataset.vivo = '1'; }
});

const premio = E.hitos.find((h) => /premio/i.test(h.titulo));
if (premio) $('#premio').innerHTML = `<a class="premio" href="${esc(premio.u)}" target="_blank" rel="noopener"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.5l1.9 3.9 4.3.6-3.100 3 .7 4.300L8 11.300l-3.800 2 .7-4.300-3.100-3 4.300-.6z" fill="currentColor"/></svg><span>${esc(premio.titulo)} ${esc(premio.fecha)} <em>· ${esc(premio.detalle.split(' · ')[0])}</em></span></a>`;

// ── Sistema: cada proyecto es una esfera; el radio sale de sus commits ───
const METAL = { sistemas: METALES[2], datos: METALES[3] };
const radio = (commits) => 0.15 + 0.05 * Math.log(1 + commits);
const cuerpos = [{ radio: 1.0, metal: METALES[0], p: E.nucleo }, ...E.proyectos.map((p) => ({ anillo: famIndice[p.familia], radio: radio(p.commits), metal: METAL[p.familia], p }))];
const heroe = $('#sistema'), lienzo = $('#lienzo'), marcador = $('#marcador'), foco = $('#foco'), motor = $('#motor');

const sis = crearSistema(lienzo, cuerpos, {
  quieto,
  alMedir: (e) => { motor.textContent = `trazado de rayos en vivo · ${(e.px / 1e6).toFixed(1)} Mpx · ${Math.round(e.fps)} fps · ${Math.round(e.px * e.fps / 1e6)} M rayos/s`; },
  alCuadro: () => seguir(),
});
if (!sis) heroe.classList.add('sin-gl');

let enFoco = -1, pausaHasta = 0;
function estadoTexto(p) {
  if (p.privado) return ['priv', 'privado'];
  if (!p.http) return ['', ''];
  const h = p.vivo || p.http;
  if (h.ok === false || (!p.vivo && !(h.codigo >= 200 && h.codigo < 400))) return ['mal', 'sin respuesta'];
  return ['ok', p.vivo ? `en línea · ${h.ms} ms` : `${h.codigo} · ${h.ms} ms`];
}
function enfocar(i) {
  if (i === enFoco || i < 0) return;
  enFoco = i; sis?.enfocar(i);
  const p = cuerpos[i].p, [, et] = estadoTexto(p);
  const cif = p.cifras.slice(0, 3).map((c) => `<li${origenCifra(p, c)}><b>${valorCifra(c)}</b>${esc(c.e)}</li>`).join('')
    + (p.commits && p.cifras.length < 3 ? `<li${origen({ t: `${fmt(p.commits)} commits en ${p.repos} repositorio${p.repos > 1 ? 's' : ''}`, f: `git log por autor · ${fecha(p.desde)} → ${fecha(p.ultimo)}`, c: MEDIDO })}><b>${fmt(p.commits)}</b>commits</li>` : '');
  foco.innerHTML = `<p class="fam"><span>${esc(p.familia ? famNombre[p.familia] : 'Núcleo')}</span><span>${esc(et)}</span></p>
    <h3>${esc(p.nombre)}</h3><p class="que">${esc(p.que)}</p>${cif ? `<ul>${cif}</ul>` : ''}
    ${p.url && !p.privado ? `<a class="ir" href="${esc(p.url)}" target="_blank" rel="noopener"><span>${esc(sitio(p))}</span>${FLECHA}</a>` : ''}`;
  foco.hidden = false;
  $('span', marcador).textContent = p.nombre;
  document.querySelectorAll('.fila.activa').forEach((n) => n.classList.remove('activa'));
  document.querySelector(`.fila[data-id="${p.id}"]`)?.classList.add('activa');
}
function seguir() {
  if (!sis || enFoco < 0) return;
  const b = sis.lista[enFoco], s = b.pos && sis.aPantalla(b.pos);
  if (!s) { marcador.hidden = true; return; }
  marcador.hidden = false;
  const d = Math.max(16, b.radio * s.escala * 2 + 14);
  marcador.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
  const aro = $('i', marcador), rot = $('span', marcador);
  aro.style.width = aro.style.height = d.toFixed(1) + 'px';
  rot.style.transform = `translate(${(d / 2 + 8).toFixed(1)}px, -50%)`;
}
// Recorrido automático: pasa por los proyectos que están a la vista.
function visible(i) {
  const s = sis?.lista[i].pos && sis.aPantalla(sis.lista[i].pos); if (!s) return !sis;
  const w = lienzo.clientWidth, h = lienzo.clientHeight, movil = w < 700;
  return s.x > w * (movil ? 0.08 : 0.34) && s.x < w * 0.94 && s.y > h * (movil ? 0.30 : 0.14) && s.y < h * (movil ? 0.62 : 0.80);
}
function siguiente() {
  if (performance.now() < pausaHasta || document.hidden) return;
  for (let k = 1; k <= cuerpos.length; k++) { const i = (Math.max(0, enFoco) + k) % cuerpos.length; if (visible(i)) return enfocar(i); }
}
enfocar(cuerpos.findIndex((c) => c.p.id === 'api') > 0 ? cuerpos.findIndex((c) => c.p.id === 'api') : 0);
if (!quieto) setInterval(siguiente, 4600);

heroe.addEventListener('pointermove', (e) => {
  if (!sis) return;
  const r = lienzo.getBoundingClientRect();
  sis.puntero((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1);
  if (e.target.closest('.foco, .kpis, .premio')) return;
  const i = sis.elegir(e.clientX - r.left, e.clientY - r.top);
  lienzo.style.cursor = i >= 0 ? 'pointer' : '';
  if (i >= 0) { enfocar(i); pausaHasta = performance.now() + 9000; }
});
lienzo.addEventListener('click', (e) => {
  if (!sis) return;
  const r = lienzo.getBoundingClientRect(), i = sis.elegir(e.clientX - r.left, e.clientY - r.top);
  if (i >= 0) { enfocar(i); pausaHasta = performance.now() + 14000; }
});

// ── Cinta ────────────────────────────────────────────────────────────────
const tira = $('#tira');
tira.innerHTML = E.cinta.map((c) => {
  const cuerpo = `<img src="${esc(c.src)}" width="${c.w}" height="${c.h}" alt="${esc(c.rotulo)}" loading="lazy" decoding="async"><span>${esc(c.rotulo)}</span>`;
  const st = `style="aspect-ratio:${c.w}/${c.h}"`;
  return c.u ? `<a class="cuadro" ${st} href="${esc(c.u)}" target="_blank" rel="noopener">${cuerpo}</a>` : `<div class="cuadro" ${st}>${cuerpo}</div>`;
}).join('');
const cuadros = [...tira.children];
let tocoCinta = 0, cintaVisible = false, actual = 0;
const ioCuadros = new IntersectionObserver((vistos) => vistos.forEach((x) => {
  x.target.classList.toggle('enfoque', x.isIntersecting);
  if (x.isIntersecting) actual = cuadros.indexOf(x.target);
}), { root: tira, rootMargin: '0px -49.5% 0px -49.5%' });
cuadros.forEach((c) => ioCuadros.observe(c));
const irA = (i, suave = true) => { const c = cuadros[i]; if (c) tira.scrollTo({ left: c.offsetLeft - (tira.clientWidth - c.clientWidth) / 2, behavior: suave && !quieto ? 'smooth' : 'auto' }); };
new IntersectionObserver((x) => { cintaVisible = x[0].isIntersecting; }, { threshold: 0.35 }).observe(tira);
['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach((ev) => tira.addEventListener(ev, () => { tocoCinta = performance.now(); }, { passive: true }));
requestAnimationFrame(() => irA(0, false));
if (!quieto) setInterval(() => { if (cintaVisible && performance.now() - tocoCinta > 9000 && !document.hidden) irA((actual + 1) % cuadros.length); }, 5200);

// ── En medios: quién enlaza el trabajo (cada enlace se comprobó al medir) ──
if (E.medios?.lista?.length) {
  const M = E.medios;
  const cab = $('#medios-cab'); cab.href = M.prensa.u;
  cab.innerHTML = `<small>En medios</small><b>${M.lista.length}<i>enlaces</i></b><span>${esc(M.prensa.rotulo)} →</span>`;
  const lista = $('#medios-lista');
  lista.innerHTML = M.lista.map((m, i) => `<a class="cita" href="${esc(m.u)}" target="_blank" rel="noopener" style="--d:${i * 80}ms"${origen({ t: `${m.medio} · ${m.tipo}`, f: m.enlaza ? `La página enlaza a ${m.hacia}. Se abrió y se comprobó al medir` : `Sobre ${m.hacia}. Se comprobó que el video sigue publicado`, c: MEDIDO }).replace(' tabindex="0"', '')}>
      <header><b>${esc(m.medio)}</b><time datetime="${m.fecha}">${fecha(m.fecha)}</time></header>
      <p>${esc(m.titulo)}</p><small>${esc(m.tipo)} ↗</small></a>`).join('');
  $('#medios').hidden = false; document.body.classList.add('con-medios');
  const io = new IntersectionObserver((vistos) => vistos.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vista'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -2% 0px' });
  lista.querySelectorAll('.cita').forEach((n) => io.observe(n));
}

// ── Principios ───────────────────────────────────────────────────────────
$('#principios').innerHTML = E.principios.map((p) => `<li><p>${esc(p.texto)}</p>${p.u ? `<a href="${esc(p.u)}" target="_blank" rel="noopener"><small>${esc(p.origen)} ↗</small></a>` : `<small>${esc(p.origen)}</small>`}</li>`).join('');

// ── Actividad ────────────────────────────────────────────────────────────
$('#actividad-nota').textContent = MEDIDO;
$('#act-kpis').innerHTML = [
  G && { v: `${fmt(G.racha)}<small>días</small>`, e: `seguidos · <b>GitHub</b>`, o: { t: `${G.racha} días seguidos con al menos una contribución`, f: `GitHub · calendario de ${G.usuario}. Racha vigente desde ${fecha(G.rachaDesde)}`, c: MEDIDO, u: G.u } },
  G && { v: fmt(G.total), e: `contribuciones · 12 meses · <b>GitHub</b>`, o: { t: `${fmt(G.total)} contribuciones, ${G.activos} días activos de ${G.dias.length}`, f: `GitHub · ${fecha(G.desde)} → ${fecha(G.hasta)} · ${G.reposPublicos} repositorios públicos`, c: MEDIDO, u: G.u } },
  { v: fmt(T.commits), e: `commits · ${T.repos} repos · <b>git</b>`, o: { t: `${fmt(T.commits)} commits propios`, f: `git log por autor en ${T.repos} repositorios del catálogo, desde ${fecha(T.desde)}`, c: MEDIDO } },
  T.pruebas != null && { v: fmt(T.pruebas), e: `pruebas declaradas · <b>git</b>`, o: { t: `${fmt(T.pruebas)} pruebas declaradas en el código`, f: 'Conteo estático de test( / it( / def test_ en los repositorios. No es una corrida', c: MEDIDO } },
  T.pruebas == null && G && { v: fmt(G.reposPublicos), e: `repositorios públicos · <b>GitHub</b>`, o: { t: `${fmt(G.reposPublicos)} repositorios públicos en la cuenta`, f: `GitHub · ${G.usuario}`, c: MEDIDO, u: G.u } },
].filter(Boolean).map((x) => `<div${origen(x.o)}><dd>${x.v}</dd><dt>${x.e}</dt></div>`).join('');

// Calendario de GitHub: una celda por día, un solo tono de menos a más.
if (G) {
  const nivel = (n) => (n === 0 ? 'rgba(126,152,255,.10)' : n < 2 ? '#1d2f8f' : n < 4 ? '#2f5bff' : n < 8 ? '#7fa0ff' : '#e6ecff');
  const ini = new Date(G.desde + 'T12:00:00Z'), d0 = ini.getUTCDay(), C = 11, S = 14, AL = 16;
  const semanas = Math.ceil((d0 + G.dias.length) / 7);
  let celdas = '', meses = '', mesPrevio = -1;
  G.dias.forEach((n, i) => {
    const d = new Date(ini.getTime() + i * 864e5), k = d0 + i, x = Math.floor(k / 7) * S, y = AL + (k % 7) * S, iso = d.toISOString().slice(0, 10);
    if (d.getUTCMonth() !== mesPrevio && d.getUTCDate() <= 7) { mesPrevio = d.getUTCMonth(); meses += `<text x="${x}" y="9">${fecha(iso, { month: 'short' }).toUpperCase()}</text>`; }
    celdas += `<rect class="celda" x="${x}" y="${y}" width="${C}" height="${C}" fill="${nivel(n)}" data-t="${fecha(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${n} contribuci${n === 1 ? 'ón' : 'ones'}" data-f="GitHub · ${G.usuario}"/>`;
  });
  const cal = $('#calendario');
  cal.innerHTML = `<svg width="${semanas * S + 20}" height="${AL + 7 * S}" viewBox="0 0 ${semanas * S + 20} ${AL + 7 * S}">${meses}${celdas}</svg>`;
  cal.scrollLeft = cal.scrollWidth;
}

// Commits por semana (git local): columnas delgadas, un solo tono.
{
  const n = E.semanas.n, max = Math.max(1, ...n), W = 14, B = 10, H = 108, AL = 14;
  const ini = new Date(E.semanas.inicio + 'T12:00:00Z');
  let cols = '', ejes = '', tabla = '', mesPrevio = -1;
  n.forEach((v, i) => {
    const d = new Date(ini.getTime() + i * 7 * 864e5), iso = d.toISOString().slice(0, 10), h = v ? Math.max(2, Math.round(v / max * H)) : 0, x = i * W;
    if (d.getUTCMonth() !== mesPrevio) { mesPrevio = d.getUTCMonth(); ejes += `<text x="${x}" y="${AL + H + 14}">${fecha(iso, { month: 'short' }).toUpperCase()}</text>`; }
    cols += `<g class="col" data-t="Semana del ${fecha(iso)} · ${fmt(v)} commits" data-f="git log por autor · ${T.repos} repositorios"><rect x="${x}" y="${AL}" width="${W}" height="${H}" fill="transparent"/>${h ? `<path d="M${x},${AL + H}v${-(h - 2)}q0,-2 2,-2h${B - 4}q2,0 2,2v${h - 2}z" fill="#2f5bff"/>` : `<rect x="${x}" y="${AL + H - 1}" width="${B}" height="1" fill="rgba(126,152,255,.25)"/>`}</g>`;
    tabla += `<span>${fecha(iso)} — ${fmt(v)}</span>`;
  });
  const g = $('#grafica');
  g.innerHTML = `<svg width="${n.length * W}" height="${AL + H + 18}" viewBox="0 0 ${n.length * W} ${AL + H + 18}"><line x1="0" x2="${n.length * W}" y1="${AL + H + .5}" y2="${AL + H + .5}" stroke="rgba(126,152,255,.18)"/>${cols}${ejes}</svg>`;
  g.scrollLeft = g.scrollWidth;
  $('#semanas-titulo').textContent = `Commits por semana · git · ${T.repos} repositorios`;
  $('#semanas-max').textContent = `máximo ${fmt(max)} por semana`;
  $('#grafica-tabla').innerHTML = tabla;
}

// ── Tráfico (Cloudflare): requests y visitantes, por día y por mes ──────
function barras(sel, valores, { ancho = 18, barra = 12, alto = 96, rotulo, pista, cadaRotulo = 1 }) {
  const max = Math.max(1, ...valores), AL = 6;
  let cols = '', ejes = '';
  valores.forEach((v, i) => {
    const h = v ? Math.max(2, Math.round(v / max * alto)) : 0, x = i * ancho;
    const r = rotulo(i); if (r && i % cadaRotulo === 0) ejes += `<text x="${x}" y="${AL + alto + 14}">${r}</text>`;
    const [t, f] = pista(i, v);
    cols += `<g class="col" data-t="${esc(t)}" data-f="${esc(f)}"><rect x="${x}" y="${AL}" width="${ancho}" height="${alto}" fill="transparent"/>${h ? `<path d="M${x},${AL + alto}v${-(h - 2)}q0,-2 2,-2h${barra - 4}q2,0 2,2v${h - 2}z" fill="#2f5bff"/>` : `<rect x="${x}" y="${AL + alto - 1}" width="${barra}" height="1" fill="rgba(126,152,255,.25)"/>`}</g>`;
  });
  const W = valores.length * ancho + 26, g = $(sel);
  g.innerHTML = `<svg width="${W}" height="${AL + alto + 18}" viewBox="0 0 ${W} ${AL + alto + 18}"><line x1="0" x2="${W}" y1="${AL + alto + .5}" y2="${AL + alto + .5}" stroke="rgba(126,152,255,.18)"/>${cols}${ejes}</svg>`;
  g.scrollLeft = g.scrollWidth;
  return max;
}
// Gráfica pequeña de área, con curva monótona (no inventa picos entre dos puntos).
function chispaArea(v, W = 200, H = 38) {
  const n = v.length, max = Math.max(1, ...v), px = 3, py = 4;
  const X = (i) => px + i * (W - 2 * px) / (n - 1), Y = (y) => H - py - (y / max) * (H - 2 * py);
  const x = v.map((_, i) => X(i)), y = v.map(Y), d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = Math.hypot(a, b);
    if (h > 3) { m[i] = 3 * a / h * d[i]; m[i + 1] = 3 * b / h * d[i]; }
  }
  let linea = `M${x[0].toFixed(1)},${y[0].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) { const h = (x[i + 1] - x[i]) / 3; linea += `C${(x[i] + h).toFixed(1)},${(y[i] + m[i] * h).toFixed(1)} ${(x[i + 1] - h).toFixed(1)},${(y[i + 1] - m[i + 1] * h).toFixed(1)} ${x[i + 1].toFixed(1)},${y[i + 1].toFixed(1)}`; }
  const ux = x[n - 1].toFixed(1), uy = y[n - 1].toFixed(1);
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-pts="${x.map((a, i) => `${a.toFixed(1)},${y[i].toFixed(1)}`).join(' ')}">
    <path class="area" d="${linea}L${ux},${H}L${x[0].toFixed(1)},${H}Z"/><path class="linea" pathLength="1" d="${linea}"/>
    <circle class="halo" cx="${ux}" cy="${uy}" r="2.4"/><circle class="punta" cx="${ux}" cy="${uy}" r="2.4"/>
    <line class="guia" x1="0" x2="0" y1="2" y2="${H}"/><circle class="pt" r="3" cx="0" cy="0"/></svg>`;
}
// Cursor sobre una gráfica pequeña: el día y su valor (sirve a la tabla y a la franja).
function chispasVivas(caja, TR, diaIso) {
  caja.addEventListener('pointermove', (e) => {
    const svg = e.target.closest?.('.spark'); if (!svg) return;
    const i = +svg.closest('[data-i]').dataset.i, serie = i === 0 ? TR.dias.visitantes : TR.dominios[i - 1].v;
    const r = svg.getBoundingClientRect(), W = +svg.getAttribute('width'), pts = svg.dataset.pts.split(' ').map((p) => p.split(',').map(Number));
    const rx = (e.clientX - r.left) / r.width * W;
    let k = 0; pts.forEach((p, j) => { if (Math.abs(p[0] - rx) < Math.abs(pts[k][0] - rx)) k = j; });
    const g = $('.guia', svg), pt = $('.pt', svg);
    g.setAttribute('x1', pts[k][0]); g.setAttribute('x2', pts[k][0]); pt.setAttribute('cx', pts[k][0]); pt.setAttribute('cy', pts[k][1]);
    svg.classList.add('activa');
    svg.dataset.t = `${fecha(diaIso(k), { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmt(serie[k])} visitantes únicos`;
    svg.dataset.f = i === 0 ? `Cloudflare · ${TR.zonas} dominios` : `Cloudflare · ${TR.dominios[i - 1].d}`;
  });
  caja.addEventListener('pointerout', (e) => { const svg = e.target.closest?.('.spark'); if (svg && !svg.contains(e.relatedTarget)) svg.classList.remove('activa'); });
}
// Franja compacta bajo la portada: los primeros lugares, con su gráfica.
function pintarFranja(TR, diaIso) {
  const [tv, tu] = compacto(TR.total30.visitantes);
  $('#franja-cab').innerHTML = `<small>Visitantes · 30 días</small><b>${tv}<i>${tu}</i></b><span>${TR.zonas} dominios →</span>`;
  const lista = $('#franja-lista');
  lista.innerHTML = TR.dominios.slice(0, 6).map((x, i) => `<div class="mini" data-i="${i + 1}" style="--d:${i * 70}ms">
      <a href="https://${esc(x.d)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(x.d)}"></a>
      <span class="dom"><i>${String(i + 1).padStart(2, '0')}</i><span>${esc(x.d)}</span></span>
      <b${origen({ t: `${fmt(x.visitantes)} visitantes únicos en 30 días`, f: `Cloudflare · zona ${x.d} completa (con subdominios) · IP distintas por día, sumadas. Incluye robots`, c: MEDIDO })}>${fmt(x.visitantes)}</b>
      ${chispaArea(x.v, 78, 24)}</div>`).join('');
  $('#visitas').hidden = false; document.body.classList.add('con-franja');
  const io = new IntersectionObserver((vistos) => vistos.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vista'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -2% 0px' });
  lista.querySelectorAll('.mini').forEach((n) => io.observe(n));
  chispasVivas(lista, TR, diaIso);
}
function pintarRanking(TR, diaIso) {
  const caja = $('#rank'), tope = 12, max = Math.max(1, ...TR.dominios.map((x) => x.visitantes));
  const anchoG = innerWidth < 900 ? Math.max(200, Math.round(caja.clientWidth - 34)) : 200;   // en móvil la gráfica ocupa su propio renglón
  const renglon = (x, i, cls = '') => `<div class="rk ${cls}" role="row" style="--d:${Math.min(i, 14) * 55}ms" data-i="${i}">
      ${x.d ? `<a class="todo" href="https://${esc(x.d)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(x.d)}"></a>` : ''}
      <span class="n" role="cell">${x.d ? String(i).padStart(2, '0') : 'Σ'}</span>
      <span class="dom" role="cell">${esc(x.d || `Todos · ${TR.zonas} dominios`)}</span>
      ${chispaArea(x.v, anchoG)}
      <span class="vis" role="cell"${origen({ t: `${fmt(x.visitantes)} visitantes únicos en 30 días`, f: `${x.d ? `Cloudflare · zona ${x.d} completa (con subdominios)` : `Cloudflare · ${TR.zonas} dominios`} · IP distintas por día, sumadas. Incluye robots`, c: MEDIDO })}><b>${fmt(x.visitantes)}</b><i style="--w:${x.d ? Math.max(2, x.visitantes / max * 100).toFixed(1) : 100}%"></i></span>
      <span class="req" role="cell">${corto(x.requests)}</span>
      <span class="ir">${x.d ? FLECHA : ''}</span></div>`;
  const cab = `<div class="rk cab" role="row"><span role="columnheader">#</span><span role="columnheader">dominio</span><span class="spark-cab" role="columnheader">por día</span><span class="vis" role="columnheader">visitantes</span><span class="req" role="columnheader">requests</span><span></span></div>`;
  const total = { v: TR.dias.visitantes, visitantes: TR.total30.visitantes, requests: TR.total30.requests };
  const filas = TR.dominios.map((x, i) => renglon(x, i + 1, i >= tope ? 'extra' : ''));
  caja.innerHTML = cab + renglon(total, 0, 'total') + filas.join('');
  const extras = [...caja.querySelectorAll('.rk.extra')]; extras.forEach((n) => { n.hidden = true; });
  const mas = $('#rank-mas');
  if (extras.length) {
    mas.hidden = false; mas.textContent = `ver los ${TR.dominios.length} dominios`;
    mas.addEventListener('click', () => { const abrir = extras[0].hidden; extras.forEach((n, k) => { n.hidden = !abrir; n.style.setProperty('--d', `${k * 35}ms`); requestAnimationFrame(() => requestAnimationFrame(() => n.classList.toggle('vista', abrir))); }); mas.textContent = abrir ? `ver solo los primeros ${tope}` : `ver los ${TR.dominios.length} dominios`; });
  }
  // Se dibuja al entrar a la vista.
  const io = new IntersectionObserver((vistos) => vistos.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vista'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  caja.querySelectorAll('.rk:not(.cab):not(.extra)').forEach((n) => io.observe(n));
  chispasVivas(caja, TR, diaIso);
}

if (TR) {
  $('#trafico').hidden = false;
  $('#trafico-nota').textContent = `Cloudflare · ${TR.zonas} dominios · días en UTC`;
  const k = (v, e, o) => `<div${origen({ c: MEDIDO, ...o })}><dd>${compacto(v)[0]}<small>${compacto(v)[1]}</small></dd><dt>${e}</dt></div>`;
  const rango = `${fecha(TR.desde)} → ${fecha(TR.hasta)}`;
  $('#trafico-kpis').innerHTML = [
    k(TR.total30.requests, 'requests · 30 días', { t: `${fmt(TR.total30.requests)} requests en 30 días`, f: `${ORIGEN_REQ} · ${rango}` }),
    k(TR.total30.visitantes, 'visitantes únicos · 30 días', { t: `${fmt(TR.total30.visitantes)} visitantes únicos en 30 días`, f: `${ORIGEN_VIS} · ${rango}` }),
    k(TR.ayer.requests, `requests · ${fecha(TR.ayer.fecha, { day: 'numeric', month: 'short' })}`, { t: `${fmt(TR.ayer.requests)} requests el ${fecha(TR.ayer.fecha)}`, f: `${ORIGEN_REQ} · último día completo` }),
    k(TR.ayer.visitantes, `visitantes únicos · ${fecha(TR.ayer.fecha, { day: 'numeric', month: 'short' })}`, { t: `${fmt(TR.ayer.visitantes)} visitantes únicos el ${fecha(TR.ayer.fecha)}`, f: `${ORIGEN_VIS} · último día completo` }),
  ].join('');
  const ini = new Date(TR.dias.inicio + 'T12:00:00Z');
  const diaIso = (i) => new Date(ini.getTime() + i * 864e5).toISOString().slice(0, 10);
  const rotDia = (i) => { return i % 7 === 0 ? fecha(diaIso(i), { day: 'numeric', month: 'short' }).toUpperCase() : ''; };
  const mesIso = (m) => fecha(m + '-15', { month: 'short', year: '2-digit' }).toUpperCase();
  const maxRd = barras('#g-rd', TR.dias.requests, { rotulo: rotDia, pista: (i, v) => [`${fecha(diaIso(i), { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmt(v)} requests`, `${fmt(TR.dias.paginas[i])} páginas vistas · ${ORIGEN_REQ}`] });
  const maxRm = barras('#g-rm', TR.meses.map((x) => x.requests), { ancho: 44, barra: 30, rotulo: (i) => mesIso(TR.meses[i].m), pista: (i, v) => [`${fecha(TR.meses[i].m + '-15', { month: 'long', year: 'numeric' })} · ${fmt(v)} requests`, `${fmt(TR.meses[i].paginas)} páginas vistas · ${ORIGEN_REQ}`] });
  $('#t-rd').textContent = `máximo ${corto(maxRd)}`;
  $('#t-rm').textContent = `máximo ${corto(maxRm)}`;
  pintarRanking(TR, diaIso);
  pintarFranja(TR, diaIso);
  $('#trafico-tabla').innerHTML = TR.meses.map((x) => `<span>${mesIso(x.m)} — ${fmt(x.requests)} req · ${fmt(x.visitantes)} vis</span>`).join('')
    + TR.dias.requests.map((v, i) => `<span>${fecha(diaIso(i), { day: 'numeric', month: 'short' })} — ${fmt(v)} req · ${fmt(TR.dias.visitantes[i])} vis</span>`).join('');
}

// ── Tablero ──────────────────────────────────────────────────────────────
const chispa = (n) => { const m = Math.max(1, ...n), W = 104, H = 16, w = W / n.length; return `<svg width="${W}" height="${H + 1}" viewBox="0 0 ${W} ${H + 1}" aria-hidden="true"><rect x="0" y="${H}" width="${W}" height="1" fill="rgba(126,152,255,.22)"/>${n.map((v, i) => (v ? `<rect x="${(i * w).toFixed(1)}" y="${(H - Math.max(1.5, v / m * H)).toFixed(1)}" width="${Math.max(1, w - 0.6).toFixed(1)}" height="${Math.max(1.5, v / m * H).toFixed(1)}" fill="#5c7dff"/>` : '')).join('')}</svg>`; };
function fila(p) {
  const [cl, et] = estadoTexto(p);
  const cif = p.cifras.slice(0, 3).map((c, i) => `<span data-cifra="${p.id}:${i}"${origenCifra(p, c)}><b>${valorCifra(c)}</b>${esc(c.e)}</span>`).join('');
  const est = et ? `<div class="estado ${cl}" data-estado="${p.id}"${origen({ t: p.privado ? 'Privado: exige sesión' : `${p.dominio} respondió ${p.http.codigo} en ${p.http.ms} ms`, f: p.privado ? 'El grafo personal no es público' : 'Consulta HTTP al medir; se repite desde este navegador', c: MEDIDO })}><i></i><span>${esc(et)}</span></div>` : '<div class="estado"></div>';
  const obra = p.commits ? `<div class="obra"${origen({ t: `${fmt(p.commits)} commits en ${p.repos} repositorio${p.repos > 1 ? 's' : ''}`, f: `git log por autor · ${fecha(p.desde)} → ${fecha(p.ultimo)} · gráfica: 52 semanas`, c: MEDIDO })}><b>${fmt(p.commits)}</b>commits${chispa(p.semanas)}</div>` : '<div class="obra"></div>';
  const tr = p.trafico;
  const traf = tr ? `<div class="trafico"${origen({ t: `${fmt(tr.requests)} requests y ${fmt(tr.visitantes)} visitantes únicos en 30 días`, f: `Cloudflare · zona ${[p.dominio, ...(p.alias || [])].join(' + ')} completa (con subdominios) · ${fmt(tr.paginas)} páginas vistas. Incluye robots`, c: MEDIDO })}><span><b>${corto(tr.requests)}</b> req</span><br><span><b>${corto(tr.visitantes)}</b> visit.</span></div>` : '<div class="trafico"></div>';
  const abre = p.url && !p.privado;
  const liga = p.privado ? '' : abre ? `<a class="todo" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="Abrir ${esc(p.nombre)}"></a>` : '';
  return `<div class="fila" data-id="${p.id}">${liga}
    <div class="quien" title="${esc(p.que)}"><b>${esc(p.nombre)}</b><span>${esc(sitio(p) || p.que)}</span></div>
    <div class="cifras">${cif || `<span class="lema">${esc(p.que)}</span>`}</div>${est}${traf}${obra}<span class="abre">${abre ? FLECHA : ''}</span></div>`;
}
$('#familias').innerHTML = [{ id: null, nombre: 'Núcleo' }, ...E.familias].map((f) => {
  const ps = f.id ? E.proyectos.filter((p) => p.familia === f.id) : [E.nucleo];
  const c = ps.reduce((n, p) => n + p.commits, 0);
  return `<section class="familia"><header><h3>${esc(f.nombre)}</h3><i></i><span>${ps.length > 1 ? `${ps.length} proyectos · ` : ''}${fmt(c)} commits</span></header><div class="filas">${ps.map(fila).join('')}</div></section>`;
}).join('');
$('#tablero-nota').textContent = `${T.proyectos} proyectos · ${T.dominios} dominios`;
$('#familias').addEventListener('pointerover', (e) => { const f = e.target.closest('.fila'); if (!f) return; const i = cuerpos.findIndex((c) => c.p.id === f.dataset.id); if (i >= 0) { enfocar(i); pausaHasta = performance.now() + 9000; } });

// ── Trayectoria y método ─────────────────────────────────────────────────
$('#hitos').innerHTML = E.hitos.map((h) => `<li><time>${esc(h.fecha)}</time><div><b>${esc(h.titulo)}</b><p>${esc(h.detalle)}${h.nota ? ` · ${esc(h.nota)}` : ''}</p></div>${h.u ? `<a href="${esc(h.u)}" target="_blank" rel="noopener">${esc(h.f || 'fuente')} ↗</a>` : '<span></span>'}</li>`).join('');
$('#pasos').innerHTML = [
  `<b>git.</b> Commits por autor, contados en ${T.repos} repositorios.`,
  `<b>Red.</b> Cada dominio se consulta; tu navegador lo repite al abrir.`,
  `<b>APIs públicas.</b> Lo marcado con el punto verde se lee de su fuente en este momento.`,
  `<b>GitHub.</b> Calendario de contribuciones de la cuenta.`,
  TR && `<b>Cloudflare.</b> Requests y visitantes únicos de cada dominio; incluyen robots.`,
  `<b>Origen.</b> Cursor sobre un número: de dónde sale. Clic: la fuente. Sin dato, no hay número.`,
].filter(Boolean).map((t) => `<li><span>${t}</span></li>`).join('');
$('#formula').innerHTML = `<span><b>radio</b> = 0.15 + 0.05 · ln(1 + commits)</span><span><b>ω</b> ∝ R<sup>−3/2</sup></span><span><b>t</b> = −b − √(b² − c)</span><span><b>anillo</b> = familia</span>`;
$('#medido').textContent = MEDIDO;
$('#pie-enlaces').innerHTML = `${G ? `<a href="${esc(G.u)}" target="_blank" rel="noopener">GitHub ↗</a> · ` : ''}<a href="https://www.linkedin.com/in/david-avila-879075302/" target="_blank" rel="noopener">LinkedIn ↗</a> · <a href="cv-david-avila.pdf" target="_blank" rel="noopener">CV (PDF) ↗</a> · <a href="evidencia.json">evidencia.json</a>`;

// ── En vivo: se vuelve a leer cada fuente pública desde este navegador ───
const ahora = () => `leído en vivo ${hora()}`;
(async function leerVivas() {
  const urls = new Map();
  todos.forEach((p) => p.cifras.forEach((c, i) => { if (c.vivo) (urls.get(c.vivo.url) || urls.set(c.vivo.url, []).get(c.vivo.url)).push([p, c, i]); }));
  await Promise.all([...urls].map(async ([url, usos]) => {
    let d; try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) return; d = await r.json(); } catch { return; }
    for (const [p, c, i] of usos) {
      const v = leer(d, c.vivo.ruta); if (v == null) continue;
      c.v = v; if (c.vivo.de) c.de = leer(d, c.vivo.de) ?? c.de;
      const n = document.querySelector(`[data-cifra="${p.id}:${i}"]`);
      if (n) { n.innerHTML = `<i class="pulso"></i><b>${valorCifra(c)}</b>${esc(c.e)}`; n.dataset.t = `${valorCifra(c)} ${c.e}`; n.dataset.c = ahora(); }
      if (c === filas) { const [a, b] = compacto(v); ponerKpi('filas', `${a}<small>${b}</small>`, { t: `${fmt(v)} filas de microdatos del INEGI servidas por API`, c: ahora() }); }
    }
  }));
  if (enFoco >= 0) { const i = enFoco; enFoco = -1; enfocar(i); }
})();

// Latido de cada dominio, medido desde aquí (la respuesta es opaca: solo dice si llegó y en cuánto).
(async function latidos() {
  const con = todos.filter((p) => p.dominio && !p.privado);
  let ok = todos.filter((p) => p.privado && p.http).length, hechos = 0;
  await Promise.all(con.map(async (p) => {
    const t0 = performance.now(); let vivo = true;
    try { await fetch(`https://${p.dominio}/`, { mode: 'no-cors', method: 'HEAD', cache: 'no-store' }); } catch { vivo = false; }
    const ms = Math.round(performance.now() - t0);
    p.vivo = { ok: vivo, ms }; if (vivo) ok++; hechos++;
    const n = document.querySelector(`[data-estado="${p.id}"]`);
    if (n) { const [cl, et] = estadoTexto(p); n.className = `estado ${cl}`; $('span', n).textContent = et; n.dataset.t = vivo ? `${p.dominio} respondió en ${ms} ms` : `${p.dominio} no respondió`; n.dataset.f = 'Medido desde tu navegador'; n.dataset.c = ahora(); n.dataset.vivo = '1'; }
    const i = cuerpos.findIndex((c) => c.p === p); if (i >= 0) sis?.apagar(i, !vivo);
    if (hechos === con.length) ponerKpi('linea', `${ok}<small>/${T.dominios}</small>`, { t: `${ok} de ${T.dominios} dominios responden`, c: ahora() });
  }));
})();

// ── Origen de cada dato: cursor = de dónde sale; clic = la fuente ────────
const caja = $('#origen'); let dueño = null;
function mostrar(n, x, y) {
  dueño = n;
  caja.innerHTML = `<b>${esc(n.dataset.t)}</b>${n.dataset.f ? esc(n.dataset.f) : ''}${n.dataset.c ? `<em class="${n.dataset.vivo ? 'vivo' : ''}">${esc(n.dataset.c)}${n.dataset.u ? ' · clic: abrir fuente' : ''}</em>` : ''}`;
  caja.hidden = false;
  const r = caja.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  caja.style.left = Math.max(8, Math.min(W - r.width - 8, x + 14)) + 'px';
  caja.style.top = (y + 18 + r.height > H ? Math.max(8, y - r.height - 12) : y + 18) + 'px';
}
const ocultar = () => { caja.hidden = true; dueño = null; };
document.addEventListener('pointermove', (e) => { const n = e.target.closest?.('[data-t]'); if (n) mostrar(n, e.clientX, e.clientY); else if (dueño) ocultar(); });
document.addEventListener('focusin', (e) => { const n = e.target.closest?.('[data-t]'); if (n) { const r = n.getBoundingClientRect(); mostrar(n, r.left, r.bottom - 10); } });
document.addEventListener('focusout', ocultar);
document.addEventListener('scroll', ocultar, { passive: true });
document.addEventListener('click', (e) => { const n = e.target.closest?.('[data-t][data-u]'); if (n && e.pointerType !== 'touch') window.open(n.dataset.u, '_blank', 'noopener'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && document.activeElement?.dataset?.u) window.open(document.activeElement.dataset.u, '_blank', 'noopener'); if (e.key === 'Escape') ocultar(); });

// ── Reloj y barra ────────────────────────────────────────────────────────
const reloj = $('#reloj'); const tic = () => { reloj.textContent = hora(); }; tic(); setInterval(tic, 1000);
const barra = $('#barra'); const alDesplazar = () => barra.classList.toggle('fija', scrollY > 40); alDesplazar(); addEventListener('scroll', alDesplazar, { passive: true });
