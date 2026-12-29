// Panel de dueños. Publica directo en GitHub (coaster.qd.je) sin subir archivos, y también puede bajar un .zip.
// Las contraseñas no están escritas acá: solo su huella (PBKDF2).
const CLAVES = {
  'juanse.alanis': 'def7303293efff48c67c6552fe56d712aa070506073822f0ae96fd461ef266b8',
  'lorenzo.pasiula': 'b11b32d721e18b5fd45412cda6f54f6fda8592aeee15764045ceabbdcfada3fd',
};
// Repositorio de donde sale https://coaster.qd.je (GitHub Pages, rama master, CNAME coaster.qd.je).
const GH_REPO = 'CoasterArgentina/coaster-web';
const GH_RAMA = 'master';
const URL_PUBLICA = 'https://coaster.qd.je';
const TALLES = ['S', 'M', 'L', 'XL'];
const ARCHIVOS = ['index.html', 'estilos.css', 'panel.css', 'tienda.js', 'admin.html', 'panel.js', 'video.mp4', 'portada-d.mp4', 'portada-m.mp4',
  'img/logo.png', 'img/ola.jpg', 'img/poster.jpg', 'img/portada-d.jpg', 'img/portada-m.jpg'];
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const coloresDeProd = p => {
  const cs = Array.isArray(p?.colores) && p.colores.length
    ? p.colores
    : [{ nombre: p?.color || 'Único', fotos: p?.fotos || [] }];
  return cs.map(c => ({ nombre: String(c?.nombre || ''), fotos: (Array.isArray(c?.fotos) ? c.fotos : []).filter(Boolean) }));
};
const fotoPrincipal = p => coloresDeProd(p)[0].fotos[0] || 'img/logo.png';
// Fotos recién publicadas: en disco local todavía no existen, así que las previsualizamos desde memoria.
const cacheFotos = {};
const srcVisible = f => cacheFotos[f] || f;
// Orden fijo de claves para comparar si hay cambios sin publicar, y para que los productos viejos tengan colores.
const normalizarProd = p => {
  const colores = coloresDeProd(p).map(c => ({ nombre: c.nombre, fotos: [...c.fotos] }));
  const primero = colores[0] || { nombre: '', fotos: [] };
  return {
    id: p.id,
    nombre: p.nombre || '',
    precio: Number(p.precio) || 0,
    talles: Array.isArray(p.talles) ? p.talles : [...TALLES],
    color: primero.nombre,
    fotos: [...primero.fotos],
    colores,
    etiqueta: p.etiqueta || '',
    descripcion: p.descripcion || '',
  };
};
const normalizarLista = lista => lista.map(normalizarProd);
let productos = [], editandoIndice = null, coloresEdicion = [], versionBase = CATALOGO_VERSION;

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
const guardarBorrador = (ver = versionBase, lista = productos) =>
  db('readwrite', s => s.put({ version: ver, productos: normalizarLista(lista) }, 'borrador'));
const borrarBorrador = () => db('readwrite', s => s.delete('borrador')).catch(() => {});

// --- Acceso ---
async function huella(usuario, clave) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('coaster:' + usuario), iterations: 200000 }, k, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
$('#login').onsubmit = async e => {
  e.preventDefault();
  $('#mal').textContent = '';
  if (!crypto.subtle) return $('#mal').textContent = `El navegador no habilita el ingreso acá. Abrí el panel desde ${URL_PUBLICA}/admin.html`;
  try {
    const u = $('#usuario').value.trim().toLowerCase();
    if (!Object.hasOwn(CLAVES, u) || await huella(u, $('#clave').value) !== CLAVES[u]) return $('#mal').textContent = 'Usuario o contraseña incorrectos.';
    $('#clave').value = '';
    try { sessionStorage.setItem('coaster-panel', u) } catch (e) {}
    await entrar();
  } catch (err) {
    $('#mal').textContent = 'No se pudo iniciar sesión en este navegador. Probá de nuevo.';
  }
};
$('#salir').onclick = () => { try { sessionStorage.removeItem('coaster-panel') } catch (e) {} location.reload(); };

async function entrar() {
  let b = null, sinDb = false;
  try { b = await db('readonly', s => s.get('borrador')); } catch (e) { sinDb = true; }
  let usarBorrador = false;
  if (b) {
    if (b.version === versionBase) usarBorrador = true;
    else usarBorrador = confirm('Encontramos un borrador guardado en este navegador de otra versión de la web.\n\nAceptar = conservar MI BORRADOR guardado.\nCancelar = usar los productos PUBLICADOS en la web (se borra el borrador).');
  }
  if (usarBorrador) {
    productos = normalizarLista(b.productos || []);
    try { await guardarBorrador(); } catch (e) {}
  } else {
    productos = normalizarLista(PRODUCTOS);
    if (!sinDb) await borrarBorrador();
  }
  $('#login').hidden = true;
  await listar();
  refrescarGhUI();
  if (sinDb) $('#estado').textContent = 'Atención: este navegador bloqueó el guardado temporal (IndexedDB). Los cambios solo duran mientras no cierres esta pestaña.';
}

// --- Lista ---
async function listar() {
  $('#editor').hidden = true; $('#lista').hidden = false;
  $('#productos').innerHTML = productos.map((p, i) => `<li><img src="${esc(srcVisible(fotoPrincipal(p)))}" alt="">
    <div><b>${esc(p.nombre)}</b><small>$${Number(p.precio).toLocaleString('es-AR')} · ${esc(p.etiqueta ? p.etiqueta + ' · ' : '')}${esc(p.talles.join(' ') || 'sin stock')}</small>
    <small>Colores: ${coloresDeProd(p).map(c => `${esc(c.nombre || '(sin nombre)')} (${c.fotos.length} foto${c.fotos.length === 1 ? '' : 's'})`).join(' · ')}</small></div>
    <div class="fila"><button type="button" class="btn" data-editar="${i}">Modificar</button><button type="button" class="btn" data-quitar="${i}">Quitar</button></div></li>`).join('');
  const hayCambios = JSON.stringify(normalizarLista(productos)) !== JSON.stringify(normalizarLista(PRODUCTOS));
  if (hayCambios) { try { await guardarBorrador(); } catch (e) {} } else await borrarBorrador();
  $('#estado').textContent = hayCambios
    ? `Tenés cambios sin publicar. Tocá "Publicar cambios en la web" para que se vean en ${URL_PUBLICA}.`
    : 'No hay cambios pendientes: el panel coincide con lo publicado.';
}
$('#productos').onclick = e => {
  const { editar, quitar } = e.target.dataset;
  if (editar !== undefined) abrir(Number(editar));
  if (quitar !== undefined && confirm(`¿Quitar "${productos[quitar].nombre}" de la tienda?`)) {
    productos.splice(quitar, 1); listar();
  }
};
$('#descartar').onclick = async () => {
  if (!confirm('¿Descartar los cambios sin publicar y volver a lo que está publicado?')) return;
  await borrarBorrador(); productos = normalizarLista(PRODUCTOS); $('#pubEstado').textContent = ''; listar();
};

// --- Editor ---
$('#eTalles').insertAdjacentHTML('beforeend', TALLES.map(t => `<label><input type="checkbox" value="${t}"> ${t}</label>`).join(''));
$('#eEtiqueta').addEventListener('change', () => {
  const vend = $('#eEtiqueta').value === 'Sold out';
  document.querySelectorAll('#eTalles input').forEach(c => { c.checked = !vend; c.disabled = vend; });
});
$('#eTalles').addEventListener('change', () => {
  if (!document.querySelector('#eTalles input:checked')) $('#eEtiqueta').value = 'Sold out';
  else if ($('#eEtiqueta').value === 'Sold out') $('#eEtiqueta').value = '';
});
function abrir(indice) {
  editandoIndice = indice;
  const p = indice === null ? null : productos[indice];
  coloresEdicion = p ? structuredClone(coloresDeProd(p)) : [{ nombre: 'Negra', fotos: [] }, { nombre: 'Blanca', fotos: [] }];
  $('#editor').reset();
  $('#titulo').textContent = p ? 'Modificar producto' : 'Nuevo producto';
  $('#eNombre').value = p?.nombre || '';
  $('#ePrecio').value = p?.precio || 35000;
  $('#eDesc').value = p?.descripcion || '';
  document.querySelectorAll('#eTalles input').forEach(c => c.checked = p ? p.talles.includes(c.value) : true);
  $('#eEtiqueta').value = p?.etiqueta === 'Más vendido' ? 'Más vendido' : (p?.etiqueta === 'Sold out' ? 'Sold out' : '');
  document.querySelectorAll('#eTalles input').forEach(c => c.disabled = $('#eEtiqueta').value === 'Sold out');
  $('#eMal').textContent = '';
  dibujarColores();
  $('#lista').hidden = true; $('#editor').hidden = false; window.scrollTo(0, 0);
}
function dibujarColores() {
  $('#eColores').innerHTML = coloresEdicion.map((c, ci) => `<div class="bloque-color">
    <div class="fila cab-color">
      <label class="campo nombre-campo">Color (ej: Negra, Blanca)<input data-cnombre="${ci}" value="${esc(c.nombre)}" maxlength="30" placeholder="Ej: Negra"></label>
      <button type="button" class="btn" data-quitarc="${ci}">Quitar color</button>
    </div>
    <div class="fila fotos">
      ${c.fotos.map((f, fi) => `<figure>
        <img src="${esc(srcVisible(f))}" alt="Foto ${fi + 1} de ${esc(c.nombre)}">
        <span class="ftag">${fi === 0 ? '1 · Frente (principal)' : fi === 1 ? '2 · Espalda' : `${fi + 1} · Foto extra`}</span>
        <div class="fbotones">
          <button type="button" class="flecha" data-izq="${ci}" data-fi="${fi}"${fi === 0 ? ' disabled' : ''} title="Mover antes" aria-label="Mover foto antes">←</button>
          <button type="button" class="flecha" data-der="${ci}" data-fi="${fi}"${fi === c.fotos.length - 1 ? ' disabled' : ''} title="Mover después" aria-label="Mover foto después">→</button>
          <button type="button" data-quitarf="${ci}" data-fi="${fi}">Quitar</button>
        </div>
      </figure>`).join('') || '<p class="sinfotos">Todavía no hay fotos para este color. Subí al menos una abajo.</p>'}
    </div>
    <label class="campo subir">Agregar fotos para este color (JPG o PNG)<input type="file" accept="image/*" multiple data-fotosc="${ci}"></label>
  </div>`).join('');
}

$('#eColores').addEventListener('input', e => {
  const inp = e.target.closest('[data-cnombre]');
  if (inp) coloresEdicion[Number(inp.dataset.cnombre)].nombre = inp.value;
});

$('#eColores').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.quitarc !== undefined) {
    const ci = Number(t.dataset.quitarc);
    if (coloresEdicion.length <= 1) { $('#eMal').textContent = 'Tiene que quedar al menos un color en el producto.'; return; }
    if ((coloresEdicion[ci].fotos.length || coloresEdicion[ci].nombre) && !confirm(`¿Quitar el color "${coloresEdicion[ci].nombre || ci + 1}" y sus fotos?`)) return;
    coloresEdicion.splice(ci, 1); $('#eMal').textContent = ''; dibujarColores(); return;
  }
  if (t.dataset.izq !== undefined || t.dataset.der !== undefined) {
    const ci = Number(t.dataset.izq ?? t.dataset.der), fi = Number(t.dataset.fi), arr = coloresEdicion[ci].fotos;
    const a = t.dataset.izq !== undefined ? fi - 1 : fi, b = t.dataset.izq !== undefined ? fi : fi + 1;
    [arr[a], arr[b]] = [arr[b], arr[a]];
    dibujarColores(); return;
  }
  if (t.dataset.quitarf !== undefined) {
    const ci = Number(t.dataset.quitarf);
    coloresEdicion[ci].fotos.splice(Number(t.dataset.fi), 1);
    dibujarColores();
  }
});

// Achica cada foto para que la tienda cargue rápido.
async function achicar(archivo) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return c.toDataURL('image/jpeg', 0.82);
}

$('#eColores').addEventListener('change', async e => {
  const input = e.target.closest('[data-fotosc]'); if (!input) return;
  const ci = Number(input.dataset.fotosc), files = [...input.files];
  input.value = '';
  if (!coloresEdicion[ci] || !files.length) return;
  $('#eMal').textContent = '';
  let mal = '';
  for (const f of files) {
    try { coloresEdicion[ci].fotos.push(await achicar(f)); }
    catch (err) { mal = `No pude abrir "${f.name}". Usá una foto JPG o PNG.`; }
  }
  dibujarColores();
  if (mal) $('#eMal').textContent = mal;
});

$('#agregarColor').onclick = () => {
  coloresEdicion.push({ nombre: '', fotos: [] });
  dibujarColores();
  const ins = document.querySelectorAll('[data-cnombre]');
  ins[ins.length - 1]?.focus();
};

$('#nuevo').onclick = () => abrir(null);
$('#cancelar').onclick = listar;
$('#editor').onsubmit = async e => {
  e.preventDefault();
  const grupos = coloresEdicion.map(c => ({ nombre: c.nombre.trim(), fotos: [...c.fotos] })).filter(c => c.nombre || c.fotos.length);
  if (!grupos.length) return $('#eMal').textContent = 'Agregá al menos un color con sus fotos.';
  for (let i = 0; i < grupos.length; i++) {
    if (!grupos[i].nombre) return $('#eMal').textContent = `Al color #${i + 1} le falta el nombre. Escribilo o tocá "Quitar color".`;
    if (!grupos[i].fotos.length) return $('#eMal').textContent = `El color "${grupos[i].nombre}" no tiene fotos. Subile al menos una (frente) o tocá "Quitar color".`;
  }
  const nombres = grupos.map(g => g.nombre.toLowerCase());
  if (new Set(nombres).size !== nombres.length) return $('#eMal').textContent = 'Hay dos colores con el mismo nombre. Ponéles nombres distintos para que se diferencien.';

  const nombre = $('#eNombre').value.trim();
  const slug = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const etiqueta = $('#eEtiqueta').value;
  const tallesElegidos = [...document.querySelectorAll('#eTalles input:checked')].map(c => c.value);
  if (etiqueta !== 'Sold out' && !tallesElegidos.length) return $('#eMal').textContent = 'Elegí al menos un talle disponible, o poné la etiqueta "Sold out" si está agotada.';
  const p = {
    id: editandoIndice !== null ? productos[editandoIndice].id : `${slug || 'producto'}-${Date.now().toString(36)}`,
    nombre,
    precio: Number($('#ePrecio').value),
    talles: etiqueta === 'Sold out' ? [] : tallesElegidos,
    color: grupos[0].nombre,
    fotos: [...grupos[0].fotos],
    colores: grupos.map(g => ({ nombre: g.nombre, fotos: g.fotos })),
    etiqueta,
    descripcion: $('#eDesc').value.trim(),
  };
  if (editandoIndice !== null) productos[editandoIndice] = p; else productos.push(p);
  try { await guardarBorrador(); } catch (err) { return $('#eMal').textContent = 'No se pudo guardar. Puede que no haya espacio en este navegador.'; }
  listar();
};

// --- Conexión con GitHub y publicación directa (sin bajar ni subir archivos) ---
let tokenMemoria = '';
function leerToken() {
  try { return localStorage.getItem('coaster-gh-token') || tokenMemoria; } catch (e) { return tokenMemoria; }
}
function guardarTokenLocal(t) {
  tokenMemoria = t;
  try { localStorage.setItem('coaster-gh-token', t); return true; } catch (e) { return false; }
}
function refrescarGhUI(abrirCaja) {
  const tiene = !!leerToken();
  const mostrar = abrirCaja !== undefined ? abrirCaja : !tiene;
  $('#ghTokenBox').hidden = !mostrar;
  $('#ghCancelarToken').hidden = !tiene || !mostrar;
  $('#ghCambiarToken').hidden = !tiene;
}
function pintarPub(texto, esError = false) {
  $('#pubEstado').style.color = esError ? '#ff8a80' : '';
  $('#pubEstado').textContent = texto;
}
async function ghFetch(ruta, { method = 'GET', body, token } = {}) {
  let r;
  try {
    r = await fetch('https://api.github.com' + ruta, {
      method,
      headers: {
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Authorization': 'Bearer ' + token,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    return { ok: false, status: 0, data: {}, headers: null };
  }
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data, headers: r.headers };
}
function mensajeErrorGh(r) {
  if (r.status === 401) return 'GitHub no acepta el token (puede haber vencido o haberse borrado). Tocá "Cambiar token de GitHub" y cargá uno nuevo.';
  if (r.status === 403) {
    if (/rate limit/i.test(r.data?.message || '')) return 'GitHub pidió una pausa por límite de consultas. Esperá unos minutos y volvé a publicar.';
    return 'El token no tiene permiso de escritura en CoasterArgentina/coaster-web. Revisá que tenga Contents: Read and write en ese repositorio. Tocá "Cambiar token de GitHub" para cargarlo de nuevo.';
  }
  if (r.status === 404) return 'GitHub no encontró el repositorio o el token no tiene acceso a él. Revisá el permiso del token sobre CoasterArgentina/coaster-web en "Cambiar token de GitHub".';
  if (r.status === 0) return 'No se pudo conectar con GitHub. Revisá la conexión a internet y volvé a tocar "Publicar cambios en la web".';
  return `GitHub respondió (${r.status}): ${r.data?.message || 'error inesperado'}.`;
}

$('#ghCambiarToken').onclick = () => {
  $('#ghTokenInput').value = ''; $('#ghMal').textContent = '';
  refrescarGhUI(true); $('#ghTokenInput').focus();
};
$('#ghCancelarToken').onclick = () => { $('#ghTokenInput').value = ''; $('#ghMal').textContent = ''; refrescarGhUI(false); };
$('#ghGuardarToken').onclick = async () => {
  const t = $('#ghTokenInput').value.replace(/\s+/g, '');
  if (!t) { $('#ghMal').textContent = 'Pegá el token que copiaste de GitHub.'; return; }
  const boton = $('#ghGuardarToken'); boton.disabled = true; $('#ghMal').textContent = '';
  const r = await ghFetch(`/repos/${GH_REPO}`, { token: t });
  if (!r.ok) {
    boton.disabled = false;
    $('#ghMal').textContent = r.status === 401 ? 'GitHub no reconoció ese token. Revisá que esté completo y no esté vencido.'
      : r.status === 404 ? `Ese token no tiene acceso a ${GH_REPO}. En "Repository access" elegí "${GH_REPO}".`
      : mensajeErrorGh(r);
    return;
  }
  const scopes = r.headers?.get('x-oauth-scopes');
  if (scopes) {
    const listaScopes = scopes.split(',').map(s => s.trim());
    if (!listaScopes.includes('repo') && !listaScopes.includes('public_repo')) {
      boton.disabled = false;
      $('#ghMal').textContent = 'Ese token no tiene marcado el permiso "repo". Generalo con el permiso repo (o public_repo).';
      return;
    }
  }
  const persistio = guardarTokenLocal(t);
  const u = await ghFetch('/user', { token: t });
  const quien = u.ok && u.data?.login ? ` (@${u.data.login})` : '';
  boton.disabled = false;
  $('#ghTokenInput').value = '';
  refrescarGhUI(false);
  pintarPub(`GitHub conectado${quien}. Ya podés publicar tocando "Publicar cambios en la web".`
    + (persistio ? '' : '\nOjo: este navegador no permite guardar el token al cerrar la pestaña; la próxima vez vas a tener que pegarlo de nuevo.'));
};

function hashCadena(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}
async function enParalelo(items, limite, fn) {
  const res = new Array(items.length); let siguiente = 0;
  async function trabajar() {
    while (siguiente < items.length) {
      const i = siguiente++;
      res[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, trabajar));
  return res;
}
const debeFallar = r => { if (!r.ok) { const err = new Error('gh'); err.r = r; throw err; } return r.data; };

$('#publicar').onclick = async () => {
  const token = leerToken();
  if (!token) {
    refrescarGhUI(true);
    $('#ghMal').textContent = '';
    pintarPub('Primero conectá GitHub una sola vez: seguí los 4 pasos de arriba, pegá el token y tocá "Conectar token".', true);
    $('#ghTokenInput').focus();
    return;
  }
  const boton = $('#publicar'); boton.disabled = true; $('#bajar').disabled = true;
  pintarPub('Guardando borrador de seguridad…');
  try { await guardarBorrador(); } catch (e) {}

  try {
    // 1. Preparar productos y convertir fotos subidas desde la PC (data:) en archivos reales del repo.
    let lista = normalizarLista(productos);
    const nuevosBlobs = new Map(); // ruta -> payload base64 (sin duplicar)
    for (const p of lista) {
      const idLimpio = String(p.id).replace(/[^a-z0-9-]/gi, '').slice(0, 50) || 'prod';
      for (const c of p.colores) {
        c.fotos = c.fotos.map((f, fi) => {
          const m = /^data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(f);
          if (!m) return f; // Las fotos que ya están en la web o en internet quedan igual.
          const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase().replace('x-', '').replace(/[^a-z0-9]/g, '') || 'jpg';
          const b64 = m[2].replace(/\s+/g, '');
          const ruta = `img/p-${idLimpio}-${hashCadena(b64).slice(0, 8)}.${ext}`;
          cacheFotos[ruta] = f;
          if (!nuevosBlobs.has(ruta)) nuevosBlobs.set(ruta, { path: ruta, content: b64, encoding: 'base64' });
          return ruta;
        });
      }
    }
    lista = normalizarLista(lista);

    // 2. Subir las fotos nuevas a GitHub (como blobs del repo).
    const blobsLista = [...nuevosBlobs.values()];
    const treeItems = [];
    let subidas = 0;
    if (blobsLista.length) pintarPub(`Subiendo ${blobsLista.length} foto${blobsLista.length === 1 ? '' : 's'} nueva${blobsLista.length === 1 ? '' : 's'}…`);
    await enParalelo(blobsLista, 4, async b => {
      const r = await ghFetch(`/repos/${GH_REPO}/git/blobs`, { method: 'POST', token, body: b });
      const d = debeFallar(r);
      treeItems.push({ path: b.path, mode: '100644', type: 'blob', sha: d.sha });
      subidas++;
      pintarPub(`Subiendo fotos nuevas… (${subidas}/${blobsLista.length})`);
    });

    // 3. Subir productos.js actualizado.
    const nuevaVersion = Date.now();
    const textoCatalogo = `// Catálogo de la tienda. Se genera desde el panel (admin.html).\nconst CATALOGO_VERSION = ${nuevaVersion};\nconst PRODUCTOS = ${JSON.stringify(lista, null, 2)};\n`;
    pintarPub('Publicando catálogo en la web…');
    const blobCat = debeFallar(await ghFetch(`/repos/${GH_REPO}/git/blobs`, {
      method: 'POST', token, body: { content: textoCatalogo, encoding: 'utf-8' },
    }));
    treeItems.push({ path: 'productos.js', mode: '100644', type: 'blob', sha: blobCat.sha });

    // 4. Crear commit sobre la última versión de master (conserva CNAME, videos, código y demás archivos).
    const ref = debeFallar(await ghFetch(`/repos/${GH_REPO}/git/ref/heads/${GH_RAMA}`, { token }));
    const commitBaseSha = ref.object.sha;
    const commitBase = debeFallar(await ghFetch(`/repos/${GH_REPO}/git/commits/${commitBaseSha}`, { token }));
    const arbol = debeFallar(await ghFetch(`/repos/${GH_REPO}/git/trees`, {
      method: 'POST', token, body: { base_tree: commitBase.tree.sha, tree: treeItems },
    }));
    const commit = debeFallar(await ghFetch(`/repos/${GH_REPO}/git/commits`, {
      method: 'POST', token,
      body: { message: 'Actualizar catálogo desde el panel', tree: arbol.sha, parents: [commitBaseSha] },
    }));
    debeFallar(await ghFetch(`/repos/${GH_REPO}/git/refs/heads/${GH_RAMA}`, {
      method: 'PATCH', token, body: { sha: commit.sha, force: false },
    }));

    // 5. Dejar el panel sincronizado con lo recién publicado (sin pedir recargar).
    PRODUCTOS.splice(0, PRODUCTOS.length, ...structuredClone(lista));
    versionBase = nuevaVersion;
    productos = normalizarLista(lista);
    await borrarBorrador();
    await listar();
    pintarPub(`¡Listo! Los cambios ya se publicaron en la web.\nEn 1 a 2 minutos se ven en ${URL_PUBLICA}. Si al entrar ves lo anterior, esperá un ratito y recargá la página (Ctrl+F5).`);
  } catch (err) {
    pintarPub((err && err.r ? mensajeErrorGh(err.r) : 'No se pudo publicar ahora.') + ' Tus cambios siguen guardados en este panel.', true);
    if (err && err.r && err.r.status === 401) refrescarGhUI(true);
  }
  boton.disabled = false; $('#bajar').disabled = false;
};

// --- Armar el zip con la web completa (opción secundaria) ---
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
  if (!r.ok) throw new Error(`${ruta} (${r.status})`);
  // Netlify le agrega un script propio a las páginas; no se vuelve a subir.
  if (ruta.endsWith('.html')) return new TextEncoder().encode((await r.text()).replace(/<script[^>]*\/\.netlify\/scripts\/[^>]*><\/script>/g, ''));
  return new Uint8Array(await r.arrayBuffer());
}

$('#bajar').onclick = async () => {
  const boton = $('#bajar'); boton.disabled = true; $('#estado').textContent = 'Armando el archivo… (puede tardar unos segundos por los videos)';
  const avisos = [];
  try {
    const archivos = [];
    for (const ruta of ARCHIVOS) archivos.push([ruta, await traer(ruta)]);
    const lista = normalizarLista(productos);
    const agregar = (ruta, datos) => { if (!archivos.some(a => a[0] === ruta)) archivos.push([ruta, datos]); };

    for (const p of lista) {
      for (const c of p.colores) {
        const nuevas = [];
        for (const f of c.fotos) {
          // Las fotos externas ya están en internet: se referencian sin bajarlas al zip.
          if (/^https?:\/\//i.test(f)) { nuevas.push(f); continue; }
          try {
            const origen = srcVisible(f);
            const datos = await traer(origen);
            const destino = origen.startsWith('data:') ? (f.startsWith('img/') ? f : `img/p-${p.id}-${crc32(datos).toString(16)}.jpg`) : f;
            nuevas.push(destino);
            agregar(destino, datos);
          } catch (err) {
            avisos.push(`No pude incluir "${String(f).slice(0, 50)}" (${p.nombre} · ${c.nombre}): la saqué para que no quede rota.`);
          }
        }
        c.fotos = nuevas.length ? nuevas : ['img/logo.png'];
        if (!nuevas.length) avisos.push(`En ${p.nombre} (${c.nombre}) no quedó ninguna foto original; se puso el logo como provisorio.`);
      }
      p.color = p.colores[0].nombre;
      p.fotos = [...p.colores[0].fotos];
    }

    const nuevaVersion = Date.now();
    const catalogo = `// Catálogo de la tienda. Se genera desde el panel (admin.html).\nconst CATALOGO_VERSION = ${nuevaVersion};\nconst PRODUCTOS = ${JSON.stringify(lista, null, 2)};\n`;
    archivos.push(['productos.js', new TextEncoder().encode(catalogo)]);
    const blob = zip(archivos);
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: 'coaster-web-actualizada.zip' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    try { await guardarBorrador(nuevaVersion, lista); versionBase = nuevaVersion; } catch (e) {}

    $('#estado').textContent = ('Listo: se descargó coaster-web-actualizada.zip. Arrastralo en Netlify, en la pestaña Deploys, y esperá a que figure Published.'
      + (avisos.length ? '\n\nAvisos:\n- ' + avisos.join('\n- ') : ''));
    $('#estado').style.whiteSpace = 'pre-line';
  } catch (err) {
    $('#estado').textContent = `No se pudo armar el archivo completo. Abrí el panel desde ${URL_PUBLICA}/admin.html (no desde el disco ni otra dirección), recargá la página y probá de nuevo.`;
  }
  boton.disabled = false;
};

let sesion; try { sesion = sessionStorage.getItem('coaster-panel') } catch (e) {}
if (Object.hasOwn(CLAVES, sesion || '')) entrar();
