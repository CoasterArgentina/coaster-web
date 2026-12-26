// Panel de dueños. Los cambios quedan como borrador en este navegador hasta que se sube el zip a Netlify.
// Las contraseñas no están escritas acá: solo su huella (PBKDF2).
const CLAVES = {
  'coaster.surf@gmail.com': '10ace60c562e5ca06b3571a8708bc08cf02ac2d4c43a9e6fbb5d2b2cd2810290',
};
const TALLES = ['S', 'M', 'L', 'XL'];
const ARCHIVOS = ['index.html', 'estilos.css', 'panel.css', 'tienda.js', 'admin.html', 'panel.js', 'video.mp4', 'portada-d.mp4', 'portada-m.mp4',
  'img/logo.png', 'img/ola.jpg', 'img/poster.jpg', 'img/portada-d.jpg', 'img/portada-m.jpg'];
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let productos = [], editando, fotos = [];

// --- Borrador (IndexedDB, porque las fotos no entran en localStorage) ---
const base = new Promise((ok, mal) => {
  const r = indexedDB.open('coaster-panel', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('b');
  r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
});
async function db(modo, accion) {
  const t = (await base).transaction('b', modo), r = accion(t.objectStore('b'));
  return new Promise((ok, mal) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => mal(t.error); });
}
const guardarBorrador = () => db('readwrite', s => s.put({ version: CATALOGO_VERSION, productos }, 'borrador'));

// --- Acceso ---
async function huella(usuario, clave) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('coaster:' + usuario), iterations: 200000 }, k, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
$('#login').onsubmit = async e => {
  e.preventDefault();
  const u = $('#usuario').value.trim().toLowerCase();
  if (!Object.hasOwn(CLAVES, u) || await huella(u, $('#clave').value) !== CLAVES[u]) return $('#mal').textContent = 'Usuario o contraseña incorrectos.';
  $('#mal').textContent = ''; $('#clave').value = '';
  try { sessionStorage.setItem('coaster-panel', u) } catch (e) {}
  entrar();
};
$('#salir').onclick = () => { try { sessionStorage.removeItem('coaster-panel') } catch (e) {} location.reload(); };

async function entrar() {
  const b = await db('readonly', s => s.get('borrador'));
  // Un borrador viejo pisaría lo que ya publicó el otro dueño.
  const sirve = b && (b.version === CATALOGO_VERSION ||
    !confirm('La web publicada cambió desde tu último borrador. ¿Usar lo publicado? (Cancelar conserva tu borrador)'));
  if (b && !sirve) await db('readwrite', s => s.delete('borrador'));
  productos = structuredClone(sirve ? b.productos : PRODUCTOS);
  $('#login').hidden = true;
  listar();
}

// --- Lista ---
async function listar() {
  $('#editor').hidden = true; $('#lista').hidden = false;
  $('#productos').innerHTML = productos.map((p, i) => `<li><img src="${esc(p.fotos[0] || 'img/logo.png')}" alt="">
    <div><b>${esc(p.nombre)}</b><small>$${p.precio.toLocaleString('es-AR')} · ${p.talles.join(' ') || 'sin stock'}</small></div>
    <div class="fila"><button type="button" class="btn" data-editar="${i}">Modificar</button><button type="button" class="btn" data-quitar="${i}">Quitar</button></div></li>`).join('');
  const cambios = await db('readonly', s => s.get('borrador'));
  $('#estado').textContent = cambios ? 'Tenés cambios sin publicar. Los clientes todavía no los ven.' : 'No hay cambios pendientes en este navegador.';
}
$('#productos').onclick = async e => {
  const { editar, quitar } = e.target.dataset;
  if (editar !== undefined) abrir(productos[editar]);
  if (quitar !== undefined && confirm(`¿Quitar "${productos[quitar].nombre}"?`)) {
    productos.splice(quitar, 1); await guardarBorrador(); listar();
  }
};
$('#descartar').onclick = async () => {
  if (!confirm('¿Descartar los cambios sin publicar?')) return;
  await db('readwrite', s => s.delete('borrador')); productos = structuredClone(PRODUCTOS); listar();
};

// --- Editor ---
$('#eTalles').insertAdjacentHTML('beforeend', TALLES.map(t => `<label><input type="checkbox" value="${t}"> ${t}</label>`).join(''));
function abrir(p) {
  editando = p; fotos = [...(p?.fotos || [])];
  $('#editor').reset();
  $('#titulo').textContent = p ? 'Modificar producto' : 'Nuevo producto';
  $('#eNombre').value = p?.nombre || ''; $('#eColor').value = p?.color || '';
  $('#ePrecio').value = p?.precio || 35000; $('#eDesc').value = p?.descripcion || '';
  document.querySelectorAll('#eTalles input').forEach(c => c.checked = p ? p.talles.includes(c.value) : true);
  $('#eMal').textContent = '';
  dibujarFotos();
  $('#lista').hidden = true; $('#editor').hidden = false; window.scrollTo(0, 0);
}
function dibujarFotos() {
  $('#vistaFotos').innerHTML = fotos.map((f, i) => `<figure><img src="${esc(f)}" alt="Foto ${i + 1}">
    ${i ? `<button type="button" data-primera="${i}">Hacer principal</button>` : '<span>Principal</span>'}<button type="button" data-sacar="${i}">Quitar foto</button></figure>`).join('');
}
$('#vistaFotos').onclick = e => {
  const { primera, sacar } = e.target.dataset;
  if (primera !== undefined) fotos.unshift(...fotos.splice(primera, 1));
  if (sacar !== undefined) fotos.splice(sacar, 1);
  dibujarFotos();
};
// Achica cada foto para que la tienda cargue rápido.
async function achicar(archivo) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
$('#eFotos').onchange = async e => {
  $('#eMal').textContent = '';
  for (const f of e.target.files) {
    try { fotos.push(await achicar(f)) } catch (err) { $('#eMal').textContent = `No pude abrir "${f.name}". Usá una foto JPG o PNG.` }
  }
  e.target.value = ''; dibujarFotos();
};
$('#nuevo').onclick = () => abrir();
$('#cancelar').onclick = listar;
$('#editor').onsubmit = async e => {
  e.preventDefault();
  if (!fotos.length) return $('#eMal').textContent = 'Agregá al menos una foto.';
  const nombre = $('#eNombre').value.trim();
  const slug = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const p = {
    id: editando?.id || `${slug || 'producto'}-${Date.now().toString(36)}`,
    nombre, color: $('#eColor').value.trim(), precio: Number($('#ePrecio').value),
    talles: [...document.querySelectorAll('#eTalles input:checked')].map(c => c.value),
    fotos, descripcion: $('#eDesc').value.trim(),
  };
  if (editando) productos[productos.indexOf(editando)] = p; else productos.push(p);
  try { await guardarBorrador() } catch (err) { return $('#eMal').textContent = 'No se pudo guardar. Puede que no haya espacio en este navegador.' }
  listar();
};

// --- Armar el zip con la web completa ---
const tabla = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = d => { let c = ~0; for (const b of d) c = tabla[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(archivos) {
  const partes = [], indice = []; let pos = 0;
  const num = (...campos) => { const b = []; for (const [v, n] of campos) for (let i = 0; i < n; i++) b.push(v >>> (8 * i) & 255); return new Uint8Array(b); };
  for (const [ruta, datos] of archivos) {
    const nombre = new TextEncoder().encode(ruta);
    const comun = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(datos), 4], [datos.length, 4], [datos.length, 4], [nombre.length, 2], [0, 2]];
    partes.push(num([0x04034b50, 4], ...comun), nombre, datos);
    indice.push(num([0x02014b50, 4], [20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]), nombre);
    pos += 30 + nombre.length + datos.length;
  }
  const largo = indice.reduce((a, b) => a + b.length, 0);
  const fin = num([0x06054b50, 4], [0, 4], [archivos.length, 2], [archivos.length, 2], [largo, 4], [pos, 4], [0, 2]);
  return new Blob([...partes, ...indice, fin], { type: 'application/zip' });
}
async function traer(ruta) {
  const r = await fetch(ruta, { cache: 'no-store' });
  if (!r.ok) throw new Error(ruta);
  // Netlify le agrega un script propio a las páginas; no se vuelve a subir.
  if (ruta.endsWith('.html')) return new TextEncoder().encode((await r.text()).replace(/<script[^>]*\/\.netlify\/scripts\/[^>]*><\/script>/g, ''));
  return new Uint8Array(await r.arrayBuffer());
}
$('#bajar').onclick = async () => {
  const boton = $('#bajar'); boton.disabled = true; $('#estado').textContent = 'Armando el archivo…';
  try {
    const archivos = [];
    for (const ruta of ARCHIVOS) archivos.push([ruta, await traer(ruta)]);
    const lista = structuredClone(productos);
    for (const p of lista) for (let i = 0; i < p.fotos.length; i++) {
      const datos = await traer(p.fotos[i]);
      if (p.fotos[i].startsWith('data:')) p.fotos[i] = `img/p-${p.id}-${crc32(datos).toString(16)}.jpg`;
      if (!archivos.some(a => a[0] === p.fotos[i])) archivos.push([p.fotos[i], datos]);
    }
    const catalogo = `// Catálogo de la tienda. Se genera desde el panel (admin.html).\nconst CATALOGO_VERSION = ${Date.now()};\nconst PRODUCTOS = ${JSON.stringify(lista, null, 2)};\n`;
    archivos.push(['productos.js', new TextEncoder().encode(catalogo)]);
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(zip(archivos)), download: 'coaster-web-actualizada.zip' });
    document.body.append(a); a.click(); a.remove();
    $('#estado').textContent = 'Listo. Ahora arrastrá coaster-web-actualizada.zip a Netlify.';
  } catch (err) {
    $('#estado').textContent = 'No se pudo armar el archivo. Abrí el panel desde coastersurf.netlify.app/admin.html y probá de nuevo.';
  }
  boton.disabled = false;
};

let sesion; try { sesion = sessionStorage.getItem('coaster-panel') } catch (e) {}
if (Object.hasOwn(CLAVES, sesion || '')) entrar();
