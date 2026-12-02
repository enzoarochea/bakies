// Panel de Bakies: edita data/sabores.json y sube fotos al repo con la API de GitHub.
const REPO = 'enzoarochea/bakies', FILE = 'data/sabores.json', API = `https://api.github.com/repos/${REPO}/contents/`;
const $ = s => document.querySelector(s);
let token = localStorage.getItem('bakies-token') || '';
let items = [], sha = '', dirty = false;
const pending = new Map(); // item -> { blob, url } de fotos nuevas aún sin subir

try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}

const b64ToText = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\n/g, '')), c => c.charCodeAt(0)));
const textToB64 = t => { let s = ''; new TextEncoder().encode(t).forEach(c => s += String.fromCharCode(c)); return btoa(s); };
const blobToB64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });

async function gh(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (!r.ok) { const e = new Error(r.status); e.status = r.status; throw e; }
  return r.json();
}

function errorText(e) {
  if (e.status === 401) return 'La llave no funciona o venció. Pulsa «Salir» y pega una nueva.';
  if (e.status === 403 || e.status === 404) return 'La llave no tiene permiso para editar la página.';
  if (e.status === 409 || e.status === 422) return 'Alguien guardó cambios hace un momento. Recarga la página e inténtalo de nuevo.';
  return 'No hay conexión o GitHub no respondió. Revisa tu internet e inténtalo de nuevo.';
}

function setStatus(t, kind = '') { const s = $('#status'); s.textContent = t; s.className = 'msg ' + kind; }
function markDirty() { dirty = true; $('#save').disabled = false; setStatus('Tienes cambios sin guardar'); }
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

// Recorta al centro en cuadrado y comprime a WebP (máx 900 px)
async function shrink(file) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height), size = Math.min(900, side);
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise(r => c.toBlob(r, 'image/webp', .85));
}

function render() {
  const list = $('#list'); list.replaceChildren();
  items.forEach((g, i) => {
    const box = document.createElement('div'); box.className = 'box';
    const off = g.disponible === false;
    const src = pending.get(g)?.url || (g.foto ? '../' + g.foto : '');
    box.innerHTML = `
      <div class="g ${off ? 'off' : ''}">
        <div class="pic">${src ? '<img alt="">' : '<span>Sin foto</span>'}</div>
        <div>
          <label for="n${i}">Nombre de la galleta</label>
          <input id="n${i}" type="text" maxlength="40" placeholder="Ejemplo: Red velvet">
          <label for="d${i}">Descripción corta</label>
          <textarea id="d${i}" maxlength="120" placeholder="Una frase sobre su sabor"></textarea>
        </div>
      </div>
      <div class="row">
        <button class="chip ${off ? 'out' : 'on'}" data-a="toggle">${off ? '✕ Agotada (oculta)' : '✓ Disponible'}</button>
        <label class="chip" style="margin:0">📷 Cambiar foto<input type="file" accept="image/*" hidden data-a="photo"></label>
        <button class="chip" data-a="up" ${i === 0 ? 'disabled' : ''} aria-label="Subir de posición">↑</button>
        <button class="chip" data-a="down" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Bajar de posición">↓</button>
        <button class="chip danger" data-a="del">Borrar</button>
      </div>`;
    if (src) box.querySelector('img').src = src;
    const n = box.querySelector('input[type=text]'), d = box.querySelector('textarea');
    n.value = g.nombre || ''; d.value = g.descripcion || '';
    n.oninput = () => { g.nombre = n.value; markDirty(); };
    d.oninput = () => { g.descripcion = d.value; markDirty(); };
    box.querySelector('[data-a=toggle]').onclick = () => { g.disponible = off; markDirty(); render(); };
    box.querySelector('[data-a=up]').onclick = () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; markDirty(); render(); };
    box.querySelector('[data-a=down]').onclick = () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; markDirty(); render(); };
    box.querySelector('[data-a=del]').onclick = () => {
      if (!confirm(`¿Borrar «${g.nombre || 'esta galleta'}» de la página?\n\nSi solo se acabó, mejor márcala como Agotada.`)) return;
      items.splice(i, 1); markDirty(); render();
    };
    box.querySelector('[data-a=photo]').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const blob = await shrink(f); pending.set(g, { blob, url: URL.createObjectURL(blob) }); markDirty(); render(); }
      catch { alert('No se pudo leer esa foto. Prueba con otra (JPG o PNG).'); }
    };
    list.append(box);
  });
}

async function load() {
  const f = await gh(FILE + '?ref=main');
  sha = f.sha; items = JSON.parse(b64ToText(f.content)).galletas || [];
  $('#login').hidden = true; $('#editor').hidden = $('#bar').hidden = $('#logout').hidden = false;
  render(); setStatus('Todo guardado', 'ok');
}

async function save() {
  for (const g of items) if (!g.nombre?.trim()) return setStatus('Falta el nombre de una galleta', 'bad');
  for (const g of items) if (!g.foto && !pending.get(g)) return setStatus(`Falta la foto de «${g.nombre}»`, 'bad');
  $('#save').disabled = true; setStatus('Guardando…');
  try {
    for (const g of items) {
      const p = pending.get(g); if (!p) continue;
      const slug = g.nombre.normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/\s+/g, '-') || 'galleta';
      const path = `img/${slug}-${Date.now()}.webp`;
      await gh(path, { method: 'PUT', body: JSON.stringify({ message: `Foto de ${g.nombre}`, content: await blobToB64(p.blob) }) });
      g.foto = path; pending.delete(g);
    }
    const clean = items.map(g => ({ nombre: g.nombre.trim(), descripcion: (g.descripcion || '').trim(), foto: g.foto, disponible: g.disponible !== false }));
    const r = await gh(FILE, { method: 'PUT', body: JSON.stringify({ message: 'Galletas actualizadas desde el panel', content: textToB64(JSON.stringify({ galletas: clean }, null, 2) + '\n'), sha }) });
    sha = r.content.sha; dirty = false;
    setStatus('¡Listo! Se verá en la página en 1–2 minutos.', 'ok');
  } catch (e) { $('#save').disabled = false; setStatus(errorText(e), 'bad'); }
}

$('#add').onclick = () => { items.push({ nombre: '', descripcion: '', foto: '', disponible: true }); markDirty(); render(); $('#list').lastElementChild.querySelector('input').focus(); };
$('#save').onclick = save;
$('#logout').onclick = () => { if (dirty && !confirm('Tienes cambios sin guardar. ¿Salir igual?')) return; dirty = false; localStorage.removeItem('bakies-token'); location.reload(); };
$('#enter').onclick = async () => {
  token = $('#token').value.trim(); $('#loginMsg').textContent = '';
  if (!token) return $('#loginMsg').textContent = 'Pega la llave primero.';
  try { await load(); localStorage.setItem('bakies-token', token); }
  catch (e) { $('#loginMsg').textContent = errorText(e); }
};
$('#token').onkeydown = e => { if (e.key === 'Enter') $('#enter').click(); };

if (token) load().catch(e => { $('#login').hidden = false; $('#loginMsg').textContent = errorText(e); });
else $('#login').hidden = false;
