// Los productos se cargan desde el panel (admin.html) y viven en productos.js.
const OFF = 0.10, OFF_TRANSFER = 0.05, GRATIS_DESDE = 3;
// Todos los mensajes de WhatsApp van dirigidos a este único número (351 258-2571).
const WHATSAPP = '5493512582571';
const TALLES = ['S', 'M', 'L', 'XL'];
const $ = s => document.querySelector(s);
const plata = n => '$' + Math.round(n).toLocaleString('es-AR');
const conOff = n => n * (1 - OFF), conTransfer = n => conOff(n) * (1 - OFF_TRANSFER);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const buscar = id => PRODUCTOS.find(p => p.id === id);
const suma = f => carrito.reduce((a, i) => a + f(i), 0);
const esKellySlater = p => !!p && (p.id === 'kelly-slater' || /kelly\s*slater/i.test(p.nombre || ''));
const sinStock = p => !p || p.agotado === true || !Array.isArray(p.talles) || p.talles.length === 0 || (preventaAbierta() && esKellySlater(p));
const tallesDe = p => (sinStock(p) ? [] : (Array.isArray(p?.talles) ? p.talles : []));
const etiquetaDe = p => sinStock(p) ? 'Sold out' : '';
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };

// Colores y fotos: soporta productos con "colores" y también productos viejos con "color"/"fotos".
// Apertura real de la preventa: hasta esta fecha no se pueden reservar productos por WhatsApp.
const OBJETIVO_PREVENTA = new Date('2027-01-01T18:00:00-03:00').getTime();
function preventaAbierta() { return Date.now() >= OBJETIVO_PREVENTA; }
const avisoPreventa = () => toast('La preventa abre el 1 de enero a las 18:00 hs. Todavía no se pueden reservar productos.');
let ultimoEstadoPreventa = null;
function sincronizarPreventa() {
  const abierta = preventaAbierta();
  const clave = abierta ? 'abierta' : 'cerrada';
  const cambioEstado = ultimoEstadoPreventa !== clave;
  ultimoEstadoPreventa = clave;
  document.body.classList.toggle('preventa-bloqueada', !abierta);

  document.querySelectorAll('.card').forEach(card => {
    const p = buscar(card.dataset.id); if (!p) return;
    const agot = sinStock(p);
    card.classList.toggle('agotada', agot);
    const off = card.querySelector('.off');
    if (off) { off.textContent = etiquetaDe(p) || `Preventa · ${OFF * 100}% OFF`; off.classList.toggle('sold', agot); }
    if (cambioEstado) {
      const sizes = card.querySelector('.sizes');
      if (sizes) sizes.innerHTML = botonesTalle(tallesDe(p));
    }
    const btn = card.querySelector('.add');
    if (!btn) return;
    if (agot) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = 'Sold out';
    } else {
      btn.disabled = !abierta;
      btn.setAttribute('aria-disabled', String(!abierta));
      btn.textContent = abierta ? 'Agregar al carrito' : 'Disponible 1/1 18:00';
    }
  });

  if (typeof pintarPack === 'function') pintarPack();

  if (enDetalle) {
    const agot = sinStock(enDetalle);
    $('#producto .zinfo')?.classList.toggle('agotada', agot);
    const off = $('#producto .off');
    if (off) { off.textContent = etiquetaDe(enDetalle) || `Preventa · ${OFF * 100}% OFF`; off.classList.toggle('sold', agot); }
    if (cambioEstado || agot) $('#zSizes').innerHTML = botonesTalle(tallesDe(enDetalle));
    if (agot) {
      $('#zMsg').textContent = 'Esta remera está agotada por ahora (Sold out). Escribinos por WhatsApp si querés consultar por ella.';
      $('#zAdd').disabled = true;
      $('#zAdd').textContent = 'Sold out';
      $('#zBuy').disabled = false;
      $('#zBuy').textContent = 'Consultar por WhatsApp';
    } else if (!abierta) {
      $('#zAdd').disabled = true;
      $('#zBuy').disabled = true;
      $('#zAdd').textContent = 'Disponible 1/1 18:00';
      $('#zBuy').textContent = 'Disponible 1/1 18:00';
      $('#zMsg').textContent = 'La preventa abre el 1 de enero a las 18:00 hs. Todavía no se pueden reservar productos.';
    } else {
      $('#zAdd').disabled = false;
      $('#zBuy').disabled = false;
      $('#zAdd').textContent = 'Agregar al carrito';
      $('#zBuy').textContent = 'Reservar ahora';
      if ($('#zMsg').textContent.includes('La preventa abre')) $('#zMsg').textContent = '';
    }
  }

  // Si algo del carrito quedó sin stock (p. ej. Kelly Slater al pasar a sold out), se quita solo.
  if (carrito.some(i => !buscar(i.id) || sinStock(buscar(i.id)))) {
    carrito = carrito.filter(i => buscar(i.id) && !sinStock(buscar(i.id)));
    dibujar();
  }
  if (typeof armarMensaje === 'function') armarMensaje();
}

const coloresDe = p => (p && Array.isArray(p.colores) && p.colores.length
  ? p.colores.filter(c => c && c.nombre)
  : [{ nombre: p?.color || '', fotos: p?.fotos || [] }]).map(c => ({ nombre: String(c.nombre), fotos: Array.isArray(c.fotos) ? c.fotos.filter(Boolean) : [] }));
const colorObj = (p, nombre) => coloresDe(p).find(c => c.nombre === nombre) || coloresDe(p)[0];
const fotosDe = (p, colorNombre) => {
  const c = colorObj(p, colorNombre);
  const fs = c && c.fotos.length ? c.fotos : (p?.fotos || []);
  return fs.length ? fs : ['img/logo.png'];
};
const swatch = nombre => /blanc|white/i.test(nombre) ? '#f5f5f5' : /negr|black/i.test(nombre) ? '#161616' : '#8fa3bf';

let carrito = (Array.isArray(leer('coaster-carrito', [])) ? leer('coaster-carrito', []) : [])
  .filter(i => i && !sinStock(buscar(i.id)) && buscar(i.id).talles.includes(i.talle) && Number(i.n) > 0)
  .map(i => {
    const cs = coloresDe(buscar(i.id));
    return { id: i.id, talle: i.talle, color: cs.some(c => c.nombre === i.color) ? i.color : cs[0].nombre, n: Number(i.n) };
  });

const botonesTalle = talles => TALLES.map(t => `<button type="button" data-talle="${t}" aria-pressed="false"${talles.includes(t) ? '' : ' disabled title="Sin stock"'}>${t}</button>`).join('');
const precios = p => `<s>${plata(p.precio)}</s><strong>${plata(conOff(p.precio))}</strong>`;
const botonesColorHTML = (p, sel) => coloresDe(p).map(c =>
  `<button type="button" class="color-pill" data-color="${esc(c.nombre)}" aria-pressed="${c.nombre === sel}"><i style="background:${swatch(c.nombre)}"></i><span>${esc(c.nombre)}</span></button>`
).join('');

// Fotos deslizables: touch en celular y arrastre con mouse en compu. Al arrastrar no abre el producto.
function hacerDeslizable(caja, alCambiar) {
  let arrastrando = false, x0 = 0, sl0 = 0, movio = false;
  const posicion = () => {
    const total = caja.children.length;
    if (!total || !caja.clientWidth) return [0, total];
    return [Math.min(total - 1, Math.max(0, Math.round(caja.scrollLeft / caja.clientWidth))), total];
  };
  caja.addEventListener('scroll', () => {
    const [i, total] = posicion();
    if (total) alCambiar(i, total);
  }, { passive: true });
  caja.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    arrastrando = true; movio = false; x0 = e.clientX; sl0 = caja.scrollLeft;
  });
  addEventListener('pointermove', e => {
    if (!arrastrando) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > 5) { movio = true; caja.classList.add('arrastrando'); }
    if (movio) caja.scrollLeft = sl0 - dx;
  });
  const soltar = () => {
    if (!arrastrando) return;
    arrastrando = false;
    caja.classList.remove('arrastrando');
    if (movio && caja.clientWidth) caja.scrollTo({ left: posicion()[0] * caja.clientWidth, behavior: 'smooth' });
  };
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);
  caja.addEventListener('click', e => {
    if (movio) { e.preventDefault(); e.stopPropagation(); movio = false; }
  }, true);
}
function moverCaja(caja, dir) {
  if (!caja || !caja.clientWidth || !caja.children.length) return;
  const destino = Math.max(0, Math.min(caja.children.length - 1, Math.round(caja.scrollLeft / caja.clientWidth) + dir));
  caja.scrollTo({ left: destino * caja.clientWidth, behavior: 'smooth' });
}

function fotosHTML(p, color, fotos) {
  return fotos.map((f, i) => `<img src="${esc(f)}" alt="${esc(p.nombre)} · Color ${esc(color)} · Foto ${i + 1}" width="786" height="1028" draggable="false">`).join('');
}

function pintarCard(card) {
  const p = buscar(card.dataset.id); if (!p) return;
  const fotos = fotosDe(p, card.dataset.colorSel), track = card.querySelector('.ctrack');
  track.innerHTML = fotosHTML(p, card.dataset.colorSel, fotos);
  track.scrollLeft = 0;
  const ind = card.querySelector('.cind');
  ind.hidden = fotos.length < 2;
  ind.textContent = `1/${fotos.length}`;
  card.querySelectorAll('.colores [data-color]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === card.dataset.colorSel)));
}

$('#grid').innerHTML = PRODUCTOS.map(p => {
  const cs = coloresDe(p), c0 = cs[0].nombre, fotos = fotosDe(p, c0), agot = sinStock(p), etq = etiquetaDe(p);
  return `
  <article class="card${agot ? ' agotada' : ''}" data-id="${esc(p.id)}" data-color-sel="${esc(c0)}">
    <div class="media">
      <a class="photo" href="#producto/${esc(p.id)}" aria-label="Ver ${esc(p.nombre)}${agot ? ' (sold out)' : ''}"><div class="ctrack">${fotosHTML(p, c0, fotos)}</div></a>
      ${etq ? `<span class="off${agot ? ' sold' : ''}">${esc(etq)}</span>` : `<span class="off">Preventa · ${OFF * 100}% OFF</span>`}
      <span class="zind cind" aria-hidden="true"${fotos.length < 2 ? ' hidden' : ''}>1/${fotos.length}</span>
    </div>
    <h3><a href="#producto/${esc(p.id)}">${esc(p.nombre)}</a></h3>
    <div class="colores" role="group" aria-label="Color de ${esc(p.nombre)}">${botonesColorHTML(p, c0)}</div>
    <p class="price">${precios(p)}</p>
    <p class="transfer">${plata(conTransfer(p.precio))} con transferencia</p>
    <div class="sizes" role="group" aria-label="Talle">${botonesTalle(tallesDe(p))}</div>
    <button type="button" class="btn add" ${agot ? 'disabled aria-disabled="true"' : ''}>${agot ? 'Sold out' : 'Agregar al carrito'}</button>
  </article>`;
}).join('') || '<p>Pronto cargamos los modelos del Drop 01.</p>';

document.querySelectorAll('.card .ctrack').forEach(caja => {
  hacerDeslizable(caja, (i, total) => {
    const ind = caja.closest('.card')?.querySelector('.cind');
    if (ind) ind.textContent = `${i + 1}/${total}`;
  });
});
$('#grid').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const card = e.target.closest('.card'); if (!card) return;
  e.preventDefault();
  moverCaja(card.querySelector('.ctrack'), e.key === 'ArrowRight' ? 1 : -1);
});

let disponibles = [];
function pintarPack() {
  // El pack del drop completo solo se ofrece si hay algún talle común a todos los productos disponibles.
  disponibles = PRODUCTOS.filter(p => !sinStock(p));
  const tallesPack = TALLES.filter(t => disponibles.length > 1 && disponibles.every(p => p.talles.includes(t)));
  const lista = disponibles.reduce((a, p) => a + p.precio, 0);
  $('.pack').hidden = disponibles.length < 2 || !tallesPack.length;
  $('#packSizes').innerHTML = botonesTalle(tallesPack);
  $('#packColores').innerHTML = disponibles.map(p => {
    const cs = coloresDe(p);
    const corto = p.nombre.replace(/^Remera\s+/i, '');
    return `<label><span>${esc(corto)}</span><select data-packcolor="${esc(p.id)}" aria-label="Color para ${esc(p.nombre)}">${cs.map(c => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('')}</select></label>`;
  }).join('');
  $('#packText').textContent = `Las ${disponibles.length} prendas disponibles${disponibles.length >= GRATIS_DESDE ? ' con envío gratis' : ''}. `;
  $('#packPrice').innerHTML = `<s>${plata(lista)}</s> <strong>${plata(conOff(lista))}</strong> o ${plata(conTransfer(lista))} por transferencia.`;
  $('#packAdd').textContent = `Agregar las ${disponibles.length}`;
  const packBtn = $('#packAdd');
  if (packBtn) {
    packBtn.disabled = !preventaAbierta() || !disponibles.length;
    if (!preventaAbierta()) packBtn.textContent = 'Disponible 1/1 18:00';
  }
}

const frases = ['PREVENTA DROP 01 SHAPE ABIERTA', `${OFF * 100}% OFF DE LANZAMIENTO`, `${OFF_TRANSFER * 100}% EXTRA CON TRANSFERENCIA`, `ENVÍO GRATIS DESDE ${GRATIS_DESDE} REMERAS`, 'NEGRA O BLANCA · TALLES S A XL'];
const tira = frases.map(f => `<span>${f}</span><span aria-hidden="true">//</span>`).join('');
const tick = $('#tick');
tick.innerHTML = `<div class="tick-track">${tira.repeat(3)}</div><div class="tick-track" aria-hidden="true">${tira.repeat(3)}</div>`;
// Banda superior continua con requestAnimationFrame: no se congela con ahorro de batería ni al volver de otra app.
(() => {
  const tracks = [...tick.querySelectorAll('.tick-track')];
  if (!tracks.length) return;
  let pos = 0, prev = performance.now(), ancho = tracks[0].offsetWidth;
  const refrescarAncho = () => { ancho = tracks[0].offsetWidth || ancho; };
  addEventListener('resize', refrescarAncho, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(refrescarAncho).observe(tracks[0]);
  const paso = ahora => {
    const dt = Math.min(50, ahora - prev); prev = ahora;
    if (ancho > 0 && !document.body.classList.contains('viendo')) {
      pos -= ancho * (dt / 1000) / 24; // una vuelta completa de la tira cada ~24 segundos
      if (pos <= -ancho) pos += ancho;
      const t = `translate3d(${pos.toFixed(2)}px,0,0)`;
      tracks[0].style.transform = t; tracks[1].style.transform = t;
    } else {
      pos = 0; tracks[0].style.transform = ''; tracks[1].style.transform = '';
    }
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
})();

let aviso;
function toast(texto) { $('#toast').textContent = texto; clearTimeout(aviso); aviso = setTimeout(() => $('#toast').textContent = '', 2400); }

function sumar(id, talle, color, n = 1) {
  const p = buscar(id); if (!p) return;
  if (n > 0 && sinStock(p)) { toast('Esta remera está agotada (Sold out).'); return false; }
  if (!preventaAbierta() && n > 0) { avisoPreventa(); return false; }
  const cs = coloresDe(p);
  color = cs.some(c => c.nombre === color) ? color : cs[0].nombre;
  const item = carrito.find(i => i.id === id && i.talle === talle && i.color === color);
  if (item) item.n += n; else carrito.push({ id, talle, color, n });
  carrito = carrito.filter(i => i.n > 0);
  dibujar();
  return true;
}

document.addEventListener('click', e => {
  const talle = e.target.closest('[data-talle]');
  if (talle && !talle.disabled) talle.parentElement.querySelectorAll('[data-talle]').forEach(b => b.setAttribute('aria-pressed', String(b === talle)));
});
const elegido = el => el?.querySelector('[data-talle][aria-pressed=true]')?.dataset.talle;

$('#grid').addEventListener('click', e => {
  const card = e.target.closest('.card'); if (!card) return;
  const cb = e.target.closest('button[data-color]');
  if (cb) { card.dataset.colorSel = cb.dataset.color; pintarCard(card); return; }
  if (e.target.closest('.add')) {
    const p = buscar(card.dataset.id);
    if (sinStock(p)) return toast('Esta remera está agotada por ahora');
    const t = elegido(card.querySelector('.sizes')); if (!t) return toast('Elegí tu talle primero');
    if (sumar(card.dataset.id, t, card.dataset.colorSel)) $('#cart').showModal();
  }
});
$('#packAdd').onclick = () => {
  if (!preventaAbierta()) return avisoPreventa();
  const t = elegido($('#packSizes')); if (!t) return toast('Elegí tu talle primero');
  if (!disponibles.length) return toast('No hay modelos disponibles para armar el pack');
  let ok = false;
  disponibles.forEach(p => {
    const s = document.querySelector(`[data-packcolor="${CSS.escape(p.id)}"]`);
    if (sumar(p.id, t, s ? s.value : coloresDe(p)[0].nombre) !== false) ok = true;
  });
  if (ok) $('#cart').showModal();
};

// Página de cada producto: index.html#producto/id
// Las fotos se ven deslizando de lado (touch o arrastrando con el mouse), sin botones de frente/espalda.
let enDetalle = null, colorDetalle = '';
function actualizarFlechasZ(i, total) {
  const soloUna = total < 2;
  $('#zPrev').hidden = soloUna || i <= 0;
  $('#zNext').hidden = soloUna || i >= total - 1;
}
function pintarDetalleFotos() {
  if (!enDetalle) return;
  const fotos = fotosDe(enDetalle, colorDetalle), caja = $('#zFotos');
  caja.innerHTML = fotos.map((f, i) => `<img src="${esc(f)}" alt="${esc(enDetalle.nombre)} · Color ${esc(colorDetalle)} · Foto ${i + 1}" width="786" height="1028" draggable="false">`).join('');
  caja.scrollLeft = 0;
  $('#zIndice').hidden = fotos.length < 2;
  $('#zIndice').textContent = `1/${fotos.length}`;
  actualizarFlechasZ(0, fotos.length);
}
hacerDeslizable($('#zFotos'), (i, total) => { $('#zIndice').textContent = `${i + 1}/${total}`; actualizarFlechasZ(i, total); });
$('#zPrev').addEventListener('click', () => moverCaja($('#zFotos'), -1));
$('#zNext').addEventListener('click', () => moverCaja($('#zFotos'), 1));
$('#zFotos').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  moverCaja($('#zFotos'), e.key === 'ArrowRight' ? 1 : -1);
});
addEventListener('keydown', e => {
  if (!document.body.classList.contains('viendo') || $('#cart').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (e.target instanceof Element && e.target.closest('#zFotos,input,textarea,select')) return;
  e.preventDefault();
  moverCaja($('#zFotos'), e.key === 'ArrowRight' ? 1 : -1);
});
// Link para compartir: dominio oficial + sección del producto (sin /index.html ni direcciones locales).
const URL_TIENDA = 'https://coaster.qd.je/';
function actualizarShare() {
  if (!enDetalle) return;
  const link = `${URL_TIENDA}#producto/${encodeURIComponent(enDetalle.id)}`;
  $('#zShare').href = `https://wa.me/?text=${encodeURIComponent(`¡Mirá la preventa de Coaster! ${enDetalle.nombre} en versión ${colorDetalle}: ${link}`)}`;
}
function pintarDetalleColor() {
  $('#zColor').textContent = `Color: ${colorDetalle}`;
  $('#zColores').querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === colorDetalle)));
  pintarDetalleFotos();
  actualizarShare();
}

// Scroll sin animación (ignora html{scroll-behavior:smooth}), para que entrar al producto caiga siempre arriba de todo.
function irA(top) {
  const root = document.documentElement, prev = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, top);
  root.scrollTop = top;
  document.body.scrollTop = top;
  root.style.scrollBehavior = prev;
}
let posLista = null, vinoDeHome = false, scrollManual = false;
try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
addEventListener('wheel', () => { scrollManual = true; }, { passive: true });
addEventListener('touchstart', () => { scrollManual = true; }, { passive: true });

function ruta() {
  const id = location.hash.startsWith('#producto/') ? decodeURIComponent(location.hash.slice(10)) : '';
  const p = id ? buscar(id) : null;
  const estaba = document.body.classList.contains('viendo');
  document.body.classList.toggle('viendo', !!p);
  $('#producto').hidden = !p;
  document.title = p ? `${p.nombre} · Preventa | Coaster` : 'Coaster · Preventa Drop 01 SHAPE';
  if (!p) {
    enDetalle = null;
    if (estaba) {
      vinoDeHome = false;
      const h = location.hash;
      if (h === '' || h === '#shape' || h === '#top') {
        const destino = posLista !== null ? posLista : Math.max(0, ($('#shape')?.offsetTop || 0) - 80);
        irA(destino);
        requestAnimationFrame(() => { if (!document.body.classList.contains('viendo')) irA(destino); });
      } else if (h) {
        const dest = document.getElementById(decodeURIComponent(h.slice(1)));
        if (dest) {
          if (dest.tagName === 'DETAILS') dest.open = true;
          dest.scrollIntoView({ behavior: 'instant', block: 'start' });
        }
      }
    }
    if (typeof actualizarBarra === 'function') actualizarBarra();
    return;
  }
  const cambio = !estaba || !enDetalle || enDetalle.id !== p.id;
  enDetalle = p;
  if (!cambio && typeof actualizarBarra === 'function') { actualizarBarra(); return; }
  colorDetalle = coloresDe(p)[0].nombre;
  $('#zName').textContent = p.nombre;
  $('#zColores').innerHTML = botonesColorHTML(p, colorDetalle);
  $('#zPrice').innerHTML = precios(p);
  $('#zTransfer').textContent = `${plata(conTransfer(p.precio))} con transferencia`;
  $('#zSave').textContent = `Ahorrás ${plata(p.precio - conTransfer(p.precio))} respecto del precio de lista`;
  $('#zDesc').textContent = p.descripcion;
  const agot = sinStock(p);
  $('#zSizes').innerHTML = botonesTalle(tallesDe(p));
  $('#zMsg').textContent = agot ? 'Esta remera está agotada por ahora. Escribinos por WhatsApp si querés que te avisemos cuando vuelva.' : '';
  $('#zAdd').disabled = agot;
  $('#zBuy').disabled = false;
  $('#zAdd').textContent = agot ? 'Sold out' : 'Agregar al carrito';
  $('#zBuy').textContent = agot ? 'Consultar por WhatsApp' : 'Reservar ahora';
  const off = $('#producto .off');
  if (off) { off.textContent = etiquetaDe(p) || `Preventa · ${OFF * 100}% OFF`; off.classList.toggle('sold', agot); }
  $('#producto .zinfo')?.classList.toggle('agotada', agot);
  $('#zGuiaBox').open = false;
  $('#zGuiaBtn').setAttribute('aria-expanded', 'false');
  pintarDetalleColor();
  sincronizarPreventa();
  if (typeof actualizarBarra === 'function') actualizarBarra();
  // Algunos navegadores hacen scroll al hash después del evento hashchange: aseguramos quedar arriba de la foto.
  scrollManual = false;
  irA(0);
  requestAnimationFrame(() => { if (!scrollManual && document.body.classList.contains('viendo')) irA(0); });
  setTimeout(() => { if (!scrollManual && document.body.classList.contains('viendo')) irA(0); }, 120);
}
$('#zColores').addEventListener('click', e => {
  const b = e.target.closest('[data-color]'); if (!b || !enDetalle) return;
  colorDetalle = b.dataset.color;
  pintarDetalleColor();
});
// Guía de talles dentro del propio producto (sin salir a la página principal).
$('#zGuiaBtn').onclick = () => {
  const box = $('#zGuiaBox');
  box.open = !box.open;
  $('#zGuiaBtn').setAttribute('aria-expanded', String(box.open));
  if (box.open) setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
};
// Navegación propia para que entrar a un producto no dependa del scroll nativo al hash.
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href^="#producto/"], #zVolver');
  if (!a) return;
  e.preventDefault();
  if (a.id === 'zVolver') {
    if (vinoDeHome) { history.back(); return; }
    history.replaceState(null, '', '#shape');
    ruta();
    return;
  }
  const id = decodeURIComponent(a.getAttribute('href').slice('#producto/'.length));
  if (!buscar(id)) return;
  if (!document.body.classList.contains('viendo')) { posLista = window.scrollY; vinoDeHome = true; }
  history.pushState({ producto: id }, '', '#producto/' + encodeURIComponent(id));
  ruta();
});
function comprar(abrirCarrito) {
  if (!enDetalle) return;
  if (sinStock(enDetalle)) {
    const texto = `¡Hola Coaster! Quería consultar por la ${enDetalle.nombre} (${colorDetalle}), que aparece en sold out. ¿La van a volver a hacer?`;
    const a = Object.assign(document.createElement('a'), { href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' });
    document.body.appendChild(a); a.click(); a.remove();
    return;
  }
  if (!preventaAbierta()) { avisoPreventa(); return; }
  const t = elegido($('#zSizes'));
  if (!t) { $('#zMsg').textContent = 'Elegí tu talle primero.'; return; }
  $('#zMsg').textContent = '';
  if (sumar(enDetalle.id, t, colorDetalle) && abrirCarrito) $('#cart').showModal();
}
$('#zAdd').onclick = () => comprar(false);
$('#zBuy').onclick = () => { comprar(true); if ($('#cart').open) { $('#cart').scrollTop = 0; $('#name').focus({ preventScroll: true }); } };
addEventListener('hashchange', ruta);
addEventListener('popstate', ruta);
$('#open').onclick = () => $('#cart').showModal();
$('#close').onclick = () => $('#cart').close();
$('#cart').addEventListener('click', e => {
  if (e.target === $('#cart')) return $('#cart').close();
  const b = e.target.closest('[data-n]');
  if (b) sumar(b.dataset.id, b.dataset.t, b.dataset.c, Number(b.dataset.n));
});
$('#items').addEventListener('change', e => {
  const sel = e.target.closest('.cart-color'); if (!sel) return;
  const idx = carrito.findIndex(i => i.id === sel.dataset.id && i.talle === sel.dataset.t && i.color === sel.dataset.c);
  if (idx < 0) return dibujar();
  const nuevo = sel.value;
  const otro = carrito.findIndex((i, j) => j !== idx && i.id === carrito[idx].id && i.talle === carrito[idx].talle && i.color === nuevo);
  if (otro >= 0) { carrito[otro].n += carrito[idx].n; carrito.splice(idx, 1); }
  else carrito[idx].color = nuevo;
  dibujar();
});
$('#checkout').addEventListener('input', armarMensaje);
$('#checkout').addEventListener('change', armarMensaje);

function dibujar() {
  guardar('coaster-carrito', carrito);
  const n = suma(i => i.n);
  $('#count').textContent = n;
  $('#items').innerHTML = carrito.map(i => {
    const p = buscar(i.id); if (!p) return '';
    const cs = coloresDe(p);
    const selColor = cs.length > 1
      ? `<select class="cart-color" data-id="${esc(i.id)}" data-t="${esc(i.talle)}" data-c="${esc(i.color)}" aria-label="Cambiar color de ${esc(p.nombre)}">${cs.map(c => `<option value="${esc(c.nombre)}"${c.nombre === i.color ? ' selected' : ''}>Color: ${esc(c.nombre)}</option>`).join('')}</select>`
      : `<small>Color: ${esc(i.color)}</small>`;
    return `<li><img src="${esc(fotosDe(p, i.color)[0])}" alt=""><div><b>${esc(p.nombre)}</b><small>Talle ${esc(i.talle)}</small>${selColor}<span class="li-precio">${plata(conOff(p.precio) * i.n)}</span></div>
      <div class="qty"><button type="button" data-id="${esc(i.id)}" data-t="${esc(i.talle)}" data-c="${esc(i.color)}" data-n="-1" aria-label="Quitar una">−</button><span>${i.n}</span><button type="button" data-id="${esc(i.id)}" data-t="${esc(i.talle)}" data-c="${esc(i.color)}" data-n="1" aria-label="Sumar una">+</button></div></li>`;
  }).join('');
  const faltan = GRATIS_DESDE - n;
  $('#shipText').textContent = n === 0 ? `Tu carrito está vacío. Con ${GRATIS_DESDE} remeras el envío es gratis.`
    : faltan > 0 ? `Te ${faltan === 1 ? 'falta 1 remera' : `faltan ${faltan} remeras`} para el envío gratis` : 'Tenés envío gratis';
  $('#shipBar').style.width = Math.min(100, n / GRATIS_DESDE * 100) + '%';
  $('#checkout').hidden = n === 0;
  armarMensaje();
}

function armarMensaje() {
  const n = suma(i => i.n);
  const abierta = preventaAbierta();
  const send = $('#send');
  if (!n) { $('#totals').innerHTML = ''; send.href = '#'; send.classList.remove('bloqueado'); send.removeAttribute('aria-disabled'); return; }
  const transfer = $('[name=pay]:checked').value === 't';
  const lista = suma(i => buscar(i.id).precio * i.n), sub = conOff(lista), total = transfer ? conTransfer(lista) : sub;
  const gratis = n >= GRATIS_DESDE;
  $('#totals').innerHTML = `<dt>Precio de lista</dt><dd><s>${plata(lista)}</s></dd><dt>${OFF * 100}% OFF preventa</dt><dd>−${plata(lista - sub)}</dd>`
    + (transfer ? `<dt>${OFF_TRANSFER * 100}% transferencia</dt><dd>−${plata(sub - total)}</dd>` : '')
    + `<dt>Envío</dt><dd>${gratis ? 'Gratis' : 'A coordinar'}</dd><dt class="big">Total preventa</dt><dd class="big">${plata(total)}</dd>`;
  const lineas = carrito.map(i => {
    const p = buscar(i.id);
    return `• ${i.n} x ${p.nombre} — Color: ${i.color} — Talle: ${i.talle}`;
  });
  const msg = [
    '¡Hola Coaster! Quiero reservar en la PREVENTA del Drop 01 SHAPE:',
    '',
    ...lineas,
    '',
    `Pago: ${transfer ? 'transferencia (5% extra OFF)' : 'otro medio (a coordinar)'}`,
    `Envío: ${gratis ? 'gratis' : 'a coordinar'}`,
    `Total preventa${gratis ? '' : ' sin envío'}: ${plata(total)}`,
    $('#name').value.trim() ? `Nombre: ${$('#name').value.trim()}` : null,
    $('#city').value.trim() ? `Ciudad / CP: ${$('#city').value.trim()}` : null,
    '',
    'Quedo atento/a para confirmar la fecha estimada de entrega y coordinar el pago. ¡Gracias!',
  ].filter(l => l !== null).join('\n');
  if (!abierta) {
    send.href = '#';
    send.classList.add('bloqueado');
    send.setAttribute('aria-disabled', 'true');
    send.title = 'La preventa abre el 1 de enero a las 18:00 hs';
  } else {
    send.classList.remove('bloqueado');
    send.removeAttribute('aria-disabled');
    send.removeAttribute('title');
    send.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
  }
}

function enlacesGenerales() {
  const hola = encodeURIComponent('¡Hola Coaster! Tengo una consulta.');
  $('#float').href = `https://wa.me/${WHATSAPP}?text=${hola}`;
  document.querySelectorAll('[data-wa]').forEach(a => a.href = `https://wa.me/${WHATSAPP}?text=${hola}`);
}
// Reserva por WhatsApp: solo se habilita cuando termina la cuenta regresiva (1/1 18:00 hs).
$('#send').addEventListener('click', e => {
  if (!preventaAbierta()) { e.preventDefault(); avisoPreventa(); return; }
});

enlacesGenerales();
dibujar();

// Portada: video vertical en el celular, horizontal en la compu.
const portada = $('#portada'), vertical = matchMedia('(max-aspect-ratio: 1/1)');
function ponerPortada() {
  const v = vertical.matches ? 'm' : 'd';
  portada.muted = true;
  portada.poster = `img/portada-${v}.jpg`;
  portada.src = `portada-${v}.mp4`;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { portada.autoplay = false; portada.pause(); }
  else portada.play().catch(() => {});
}
vertical.addEventListener('change', ponerPortada);
ponerPortada();

// Reseñas: pegá acá solo las que manden clientes reales, ej. { nombre: 'Nombre', estrellas: 5, texto: 'Lo que escribió' }
const RESENAS = [];
const caja = $('#listaResenas');
if (!RESENAS.length) caja.textContent = 'Estamos en preventa del primer drop y las primeras Coaster están por llegar. Cuando salgan, publicamos acá las opiniones reales de quienes la tengan puesta.';
else RESENAS.forEach(r => {
  const q = document.createElement('blockquote');
  q.textContent = `${'★'.repeat(r.estrellas)}  ${r.texto} (${r.nombre})`;
  caja.append(q);
});
$('.stars').insertAdjacentHTML('beforeend', [5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="stars" value="${n}" required> ${n} ★</label>`).join(''));
$('#formResena').addEventListener('submit', e => {
  e.preventDefault();
  const msg = `Reseña para Coaster\nPuntaje: ${$('[name=stars]:checked').value}/5\nNombre: ${$('#rName').value.trim()}\n${$('#rText').value.trim()}`;
  const a = Object.assign(document.createElement('a'), { href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, target: '_blank', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
});

// Barra de compra: aparece en el celular cuando se pasa la portada.
if (PRODUCTOS.length) $('#desde').textContent = plata(conTransfer(Math.min(...PRODUCTOS.map(p => p.precio))));
const visibles = new Set();
const mqMobile = matchMedia('(max-width: 760px)');
function actualizarBarra() {
  const viendo = document.body.classList.contains('viendo');
  const ocultar = viendo || !mqMobile.matches || visibles.size > 0;
  $('#buybar').hidden = ocultar;
  document.body.classList.toggle('conbarra', !ocultar && !viendo);
}
const mirar = new IntersectionObserver(es => {
  es.forEach(e => e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target));
  actualizarBarra();
}, { rootMargin: '-80px 0px 0px 0px' });
document.querySelectorAll('.hero, #preventa, #grid, .pack, #resenas, footer').forEach(el => mirar.observe(el));
mqMobile.addEventListener('change', actualizarBarra);
$('#avisame').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('¡Hola Coaster! Quiero enterarme antes de la próxima preventa de Coaster.')}`;

// Cuenta regresiva a la preventa del primer drop (1/1 18:00 hs, hora Argentina UTC-3).
(() => {
  const objetivo = new Date('2027-01-01T18:00:00-03:00').getTime();
  const d = $('#cdD'), h = $('#cdH'), m = $('#cdM'), s = $('#cdS'), estado = $('#cdEstado');
  if (!d) return;
  const pad = n => String(Math.max(0, n)).padStart(2, '0');
  const pintar = () => {
    const falta = objetivo - Date.now();
    if (falta <= 0) {
      d.textContent = '00'; h.textContent = '00'; m.textContent = '00'; s.textContent = '00';
      if (estado) estado.textContent = '¡La preventa ya empezó!';
      sincronizarPreventa();
      return true;
    }
    const total = Math.floor(falta / 1000);
    d.textContent = String(Math.floor(total / 86400)).padStart(2, '0');
    h.textContent = pad(Math.floor((total % 86400) / 3600));
    m.textContent = pad(Math.floor((total % 3600) / 60));
    s.textContent = pad(total % 60);
    return false;
  };
  sincronizarPreventa();
  if (!pintar()) {
    const t = setInterval(() => { if (pintar()) clearInterval(t); }, 1000);
  }
})();

// Recomendador orientativo de talle.
function recomendarTalle() {
  const out = $('#recResultado'), a = Number($('#recAltura').value), p = Number($('#recPeso').value);
  if (!a || !p || a < 140 || a > 215 || p < 40 || p > 150) {
    out.textContent = 'Completá altura y peso para ver una sugerencia (altura 140–215 cm, peso 40–150 kg).';
    return;
  }
  let idx = p < 62 ? 0 : p < 76 ? 1 : p < 90 ? 2 : 3;
  if (a >= 184) idx = Math.min(3, idx + 1);
  if (a <= 165 && p < 68) idx = Math.max(0, idx - 1);
  const anchos = [55, 57, 58, 60], largos = [73, 76, 77, 79];
  out.innerHTML = `<strong>Talle sugerido: ${TALLES[idx]}</strong> (ancho ${anchos[idx]} cm · largo ${largos[idx]} cm).<br><small>Es orientativo: si estás entre dos talles o te gusta más suelta, elegí el más grande.</small>`;
}
$('#recAltura').addEventListener('input', recomendarTalle);
$('#recPeso').addEventListener('input', recomendarTalle);

// Legales y preguntas: los links abren su apartado (también volviendo desde un producto).
function abrirDetallePorHash() {
  if (!/^#[a-z-]+$/.test(location.hash)) return;
  const d = document.querySelector(location.hash);
  if (d && d.tagName === 'DETAILS') d.open = true;
}
addEventListener('hashchange', abrirDetallePorHash);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href="#privacidad"], a[href="#terminos"], a[href="#arrepentimiento"], a[href="#guia-talles"], a[href="#devoluciones"]');
  if (!a) return;
  e.preventDefault();
  if ($('#cart').open) $('#cart').close();
  const sel = a.getAttribute('href'), d = $(sel);
  if (d) d.open = true;
  if (document.body.classList.contains('viendo')) {
    if (location.hash === sel) { ruta(); d?.scrollIntoView(); }
    else location.hash = sel;
  } else {
    history.replaceState(null, '', sel);
    d?.scrollIntoView({ behavior: 'smooth' });
  }
});
abrirDetallePorHash();
const pedido = 'Quiero arrepentirme de mi compra.\nNombre:\nFecha del pedido:';
$('[data-arr=mail]').href = `mailto:coaster.surf@gmail.com?subject=${encodeURIComponent('Botón de arrepentimiento')}&body=${encodeURIComponent(pedido)}`;
$('[data-arr=wa]').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(pedido)}`;

// En celular, el botón de WhatsApp no tapa el texto de la portada.
new IntersectionObserver(([e]) => $('.float').classList.toggle('oculto', e.intersectionRatio > .5), { threshold: [0, .5, 1] }).observe($('.hero'));

addEventListener('load', () => {
  if (document.body.classList.contains('viendo') && !scrollManual) irA(0);
}, { once: true });

ruta();
