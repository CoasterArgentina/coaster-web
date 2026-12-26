// Los productos se cargan desde el panel (admin.html) y viven en productos.js.
const OFF = 0.10, OFF_TRANSFER = 0.05, GRATIS_DESDE = 3;
const TELEFONOS = ['5493517714497', '5493512582571'];
const TALLES = ['S', 'M', 'L', 'XL'];
const $ = s => document.querySelector(s);
const plata = n => '$' + Math.round(n).toLocaleString('es-AR');
const conOff = n => n * (1 - OFF), conTransfer = n => conOff(n) * (1 - OFF_TRANSFER);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const buscar = id => PRODUCTOS.find(p => p.id === id);
const suma = f => carrito.reduce((a, i) => a + f(i), 0);
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };

let carrito = leer('coaster-carrito', []).filter(i => buscar(i.id)?.talles.includes(i.talle) && i.n > 0);
// Reparto de pedidos: cada visitante arranca en un número al azar y después va uno y uno.
let turno = leer('coaster-turno', Math.random() < 0.5 ? 0 : 1) === 1 ? 1 : 0;
guardar('coaster-turno', turno);

const botonesTalle = talles => TALLES.map(t => `<button type="button" data-talle="${t}" aria-pressed="false"${talles.includes(t) ? '' : ' disabled title="Sin stock"'}>${t}</button>`).join('');
const precios = p => `<s>${plata(p.precio)}</s><strong>${plata(conOff(p.precio))}</strong>`;

$('#grid').innerHTML = PRODUCTOS.map(p => `
  <article class="card" data-id="${esc(p.id)}">
    <a class="photo" href="#producto/${esc(p.id)}" aria-label="Ver ${esc(p.nombre)}"><img src="${esc(p.fotos[0] || 'img/logo.png')}" alt="${esc(p.nombre)}"><span class="off">${OFF * 100}% OFF</span></a>
    <h3><a href="#producto/${esc(p.id)}">${esc(p.nombre)}</a></h3>
    <p class="price">${precios(p)}</p>
    <p class="transfer">${plata(conTransfer(p.precio))} con transferencia</p>
    <p class="save">Ahorrás ${plata(p.precio - conTransfer(p.precio))}</p>
    <div class="sizes" role="group" aria-label="Talle">${botonesTalle(p.talles)}</div>
    <button type="button" class="btn add">Agregar al carrito</button>
  </article>`).join('') || '<p>Pronto cargamos productos nuevos.</p>';

// El pack del drop completo solo se ofrece si hay algún talle común a todos.
const tallesPack = TALLES.filter(t => PRODUCTOS.every(p => p.talles.includes(t)));
const lista = PRODUCTOS.reduce((a, p) => a + p.precio, 0);
$('.pack').hidden = PRODUCTOS.length < 2 || !tallesPack.length;
$('#packSizes').innerHTML = botonesTalle(tallesPack);
$('#packText').textContent = `Las ${PRODUCTOS.length} prendas${PRODUCTOS.length >= GRATIS_DESDE ? ' con envío gratis' : ''}. `;
$('#packPrice').innerHTML = `<s>${plata(lista)}</s> <strong>${plata(conOff(lista))}</strong>, o ${plata(conTransfer(lista))} por transferencia.`;
$('#packAdd').textContent = `Agregar las ${PRODUCTOS.length}`;

const frases = [`${OFF * 100}% OFF EN TODO`, `${OFF_TRANSFER * 100}% EXTRA CON TRANSFERENCIA`, `ENVÍO GRATIS DESDE ${GRATIS_DESDE} REMERAS`, 'TALLES S A XL'];
const tira = frases.map(f => `<span>${f}</span><span>//</span>`).join('');
$('#tick').innerHTML = tira.repeat(6);

let aviso;
function toast(texto) { $('#toast').textContent = texto; clearTimeout(aviso); aviso = setTimeout(() => $('#toast').textContent = '', 2400); }

function sumar(id, talle, n = 1) {
  const item = carrito.find(i => i.id === id && i.talle === talle);
  if (item) item.n += n; else carrito.push({ id, talle, n });
  carrito = carrito.filter(i => i.n > 0);
  dibujar();
}

document.addEventListener('click', e => {
  const talle = e.target.closest('[data-talle]');
  if (talle) talle.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === talle));
});
const elegido = el => el.querySelector('[aria-pressed=true]')?.dataset.talle;

$('#grid').addEventListener('click', e => {
  const card = e.target.closest('.card'); if (!card) return;
  if (e.target.closest('.add')) {
    const t = elegido(card); if (!t) return toast('Elegí tu talle primero');
    sumar(card.dataset.id, t); $('#cart').showModal();
  }
});
$('#packAdd').onclick = () => {
  const t = elegido($('#packSizes')); if (!t) return toast('Elegí tu talle primero');
  PRODUCTOS.forEach(p => sumar(p.id, t)); $('#cart').showModal();
};

// Página de cada producto: index.html#producto/id
let enDetalle;
function ruta() {
  const id = location.hash.startsWith('#producto/') && decodeURIComponent(location.hash.slice(10));
  const p = id && buscar(id);
  const estaba = document.body.classList.contains('viendo');
  document.body.classList.toggle('viendo', !!p);
  $('#producto').hidden = !p;
  document.title = p ? `${p.nombre} | Coaster` : 'Coaster';
  if (!p) {
    // Al volver desde un producto, ir a la sección pedida (antes estaba oculta).
    if (estaba) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return;
  }
  enDetalle = p;
  const fotos = p.fotos.length ? p.fotos : ['img/logo.png'];
  $('#zImg').src = fotos[0]; $('#zImg').alt = p.nombre;
  $('#zFotos').innerHTML = fotos.length > 1 ? fotos.map((f, i) => `<button type="button" aria-label="Foto ${i + 1}"><img src="${esc(f)}" alt=""></button>`).join('') : '';
  $('#zName').textContent = p.nombre;
  $('#zColor').textContent = p.color ? `Color: ${p.color}` : '';
  $('#zPrice').innerHTML = precios(p);
  $('#zTransfer').textContent = `${plata(conTransfer(p.precio))} con transferencia`;
  $('#zDesc').textContent = p.descripcion;
  $('#zSizes').innerHTML = botonesTalle(p.talles);
  $('#zMsg').textContent = p.talles.length ? '' : 'Sin stock por ahora.';
  $('#zAdd').disabled = $('#zBuy').disabled = !p.talles.length;
  const link = location.href;
  $('#zShare').href = `https://wa.me/?text=${encodeURIComponent(`Mirá esto de Coaster: ${p.nombre} ${link}`)}`;
  window.scrollTo({ top: 0, behavior: 'instant' });
}
$('#zFotos').onclick = e => { const b = e.target.closest('button'); if (b) $('#zImg').src = b.firstElementChild.src; };
function comprar() {
  const t = elegido($('#zSizes'));
  if (!t) return $('#zMsg').textContent = 'Elegí tu talle primero';
  $('#zMsg').textContent = '';
  sumar(enDetalle.id, t); $('#cart').showModal();
}
$('#zAdd').onclick = comprar;
$('#zBuy').onclick = () => { comprar(); if ($('#cart').open) $('#name').focus(); };
addEventListener('hashchange', ruta);
$('#open').onclick = () => $('#cart').showModal();
$('#close').onclick = () => $('#cart').close();
$('#cart').addEventListener('click', e => {
  if (e.target === $('#cart')) return $('#cart').close();
  const b = e.target.closest('[data-n]');
  if (b) sumar(b.dataset.id, b.dataset.t, Number(b.dataset.n));
});
$('#checkout').addEventListener('input', armarMensaje);

function dibujar() {
  guardar('coaster-carrito', carrito);
  const n = suma(i => i.n);
  $('#count').textContent = n;
  $('#items').innerHTML = carrito.map(i => {
    const p = buscar(i.id);
    const d = `data-id="${i.id}" data-t="${i.talle}"`;
    return `<li><img src="${esc(p.fotos[0] || 'img/logo.png')}" alt=""><div><b>${esc(p.nombre)}</b><small>Talle ${i.talle}</small>${plata(conOff(p.precio) * i.n)}</div>
      <div class="qty"><button type="button" ${d} data-n="-1" aria-label="Quitar una">−</button><span>${i.n}</span><button type="button" ${d} data-n="1" aria-label="Sumar una">+</button></div></li>`;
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
  const transfer = $('[name=pay]:checked').value === 't';
  const lista = suma(i => buscar(i.id).precio * i.n), sub = conOff(lista), total = transfer ? conTransfer(lista) : sub;
  const gratis = n >= GRATIS_DESDE;
  $('#totals').innerHTML = `<dt>Precio de lista</dt><dd><s>${plata(lista)}</s></dd><dt>${OFF * 100}% OFF</dt><dd>−${plata(lista - sub)}</dd>`
    + (transfer ? `<dt>${OFF_TRANSFER * 100}% transferencia</dt><dd>−${plata(sub - total)}</dd>` : '')
    + `<dt>Envío</dt><dd>${gratis ? 'Gratis' : 'A coordinar'}</dd><dt class="big">Total</dt><dd class="big">${plata(total)}</dd>`;
  const lineas = carrito.map(i => `• ${i.n} x ${buscar(i.id).nombre}, talle ${i.talle}`);
  const msg = ['¡Hola Coaster! Quiero hacer este pedido:', ...lineas, '',
    `Pago: ${transfer ? 'transferencia' : 'otro medio'}`,
    `Envío: ${gratis ? 'gratis' : 'a coordinar'}`,
    `Total${gratis ? '' : ' sin envío'}: ${plata(total)}`,
    $('#name').value.trim() && `Nombre: ${$('#name').value.trim()}`,
    $('#city').value.trim() && `Ciudad / CP: ${$('#city').value.trim()}`,
  ].filter(l => l !== '' ? Boolean(l) : true).join('\n');
  $('#send').href = `https://wa.me/${TELEFONOS[turno]}?text=${encodeURIComponent(msg)}`;
}

function enlacesGenerales() {
  const hola = encodeURIComponent('¡Hola Coaster! Tengo una consulta.');
  $('#float').href = `https://wa.me/${TELEFONOS[turno]}?text=${hola}`;
  document.querySelectorAll('[data-wa]').forEach(a => a.href = `https://wa.me/${TELEFONOS[a.dataset.wa]}?text=${hola}`);
}
// Después de enviar un pedido, el siguiente va al otro número.
$('#send').addEventListener('click', () => setTimeout(() => {
  turno = 1 - turno; guardar('coaster-turno', turno); armarMensaje(); enlacesGenerales();
}, 300));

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
if (!RESENAS.length) caja.textContent = 'Todavía no hay reseñas. Si ya tenés tu remera, la primera puede ser la tuya.';
else RESENAS.forEach(r => {
  const q = document.createElement('blockquote');
  q.textContent = `${'★'.repeat(r.estrellas)}  ${r.texto} (${r.nombre})`;
  caja.append(q);
});
$('.stars').insertAdjacentHTML('beforeend', [5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="stars" value="${n}" required> ${n} ★</label>`).join(''));
$('#formResena').addEventListener('submit', e => {
  e.preventDefault();
  const msg = `Reseña para Coaster\nPuntaje: ${$('[name=stars]:checked').value}/5\nNombre: ${$('#rName').value.trim()}\n${$('#rText').value.trim()}`;
  const a = Object.assign(document.createElement('a'), { href: `https://wa.me/${TELEFONOS[turno]}?text=${encodeURIComponent(msg)}`, target: '_blank', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
});

// Barra de compra: aparece en el celular cuando se pasa la portada.
if (PRODUCTOS.length) $('#desde').textContent = plata(conTransfer(Math.min(...PRODUCTOS.map(p => p.precio))));
const visibles = new Set();
const mirar = new IntersectionObserver(es => {
  es.forEach(e => e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target));
  const ocultar = visibles.size > 0;
  $('#buybar').hidden = ocultar;
  document.body.classList.toggle('conbarra', !ocultar);
}, { rootMargin: '-110px 0px 0px 0px' });
document.querySelectorAll('.hero, #grid, .pack, #resenas, footer').forEach(el => mirar.observe(el));
$('#avisame').href = `https://wa.me/${TELEFONOS[turno]}?text=${encodeURIComponent('¡Hola Coaster! Avisame cuando salga el próximo drop.')}`;

// Legales: los links abren su apartado.
function abrirLegal() {
  const d = /^#[a-z]+$/.test(location.hash) && document.querySelector('.legal ' + location.hash);
  if (d) { d.open = true; d.scrollIntoView(); }
}
addEventListener('hashchange', abrirLegal);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href="#privacidad"], a[href="#terminos"], a[href="#arrepentimiento"]');
  if (!a) return;
  e.preventDefault();
  if ($('#cart').open) $('#cart').close();
  const d = $(a.getAttribute('href')); d.open = true; d.scrollIntoView();
});
abrirLegal();
const pedido = 'Quiero arrepentirme de mi compra.\nNombre:\nFecha del pedido:';
$('[data-arr=mail]').href = `mailto:coaster.surf@gmail.com?subject=${encodeURIComponent('Botón de arrepentimiento')}&body=${encodeURIComponent(pedido)}`;
$('[data-arr=wa]').href = `https://wa.me/${TELEFONOS[turno]}?text=${encodeURIComponent(pedido)}`;

// En celular, el botón de WhatsApp no tapa el texto de la portada.
new IntersectionObserver(([e]) => $('.float').classList.toggle('oculto', e.intersectionRatio > .5), { threshold: [0, .5, 1] }).observe($('.hero'));

ruta();
