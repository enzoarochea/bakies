const root = document.documentElement;
root.classList.add('js');

document.querySelector('.theme').addEventListener('click', () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) {}
});

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion = !reduce && window.gsap && window.ScrollTrigger;

// Galletas desde data/sabores.json (editable en el panel); si falla, quedan las del HTML
async function loadFlavors() {
  try {
    const r = await fetch('data/sabores.json', { cache: 'no-cache' });
    const items = ((await r.json()).galletas || []).filter(g => g.nombre && g.disponible !== false);
    if (!items.length) return;
    document.querySelector('.flavors').replaceChildren(...items.map(g => {
      const li = document.createElement('li'); li.className = 'card reveal';
      if (g.foto) { const img = new Image(); img.src = g.foto; img.alt = 'Galleta ' + g.nombre; img.loading = 'lazy'; li.append(img); }
      const h = document.createElement('h3'); h.textContent = g.nombre;
      const p = document.createElement('p'); p.textContent = g.descripcion || '';
      const a = document.createElement('a'); a.className = 'btn small'; a.textContent = 'Pedir esta';
      a.href = 'https://wa.me/50254138810?text=' + encodeURIComponent('Hola Bakies! Quiero pedir galletas de ' + g.nombre);
      a.target = '_blank'; a.rel = 'noopener';
      li.append(h, p, a); return li;
    }));
  } catch (e) {}
}

loadFlavors().then(() => motion ? initMotion() : revealFallback());
function revealFallback() {
  // Sin GSAP (CDN caído) o con reduced-motion: revelado simple
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .15 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// Envuelve cada palabra en una máscara para revelarla desde abajo
function splitWords(el) {
  [...el.childNodes].forEach(n => {
    if (n.nodeType === 1) return splitWords(n);
    if (n.nodeType !== 3 || !n.textContent.trim()) return;
    const frag = document.createDocumentFragment();
    n.textContent.split(/(\s+)/).forEach(w => {
      if (!w) return;
      if (/^\s+$/.test(w)) return frag.append(w);
      const o = document.createElement('span'), i = document.createElement('span');
      o.className = 'w'; i.textContent = w; o.append(i); frag.append(o);
    });
    n.replaceWith(frag);
  });
}

function initMotion() {
  gsap.registerPlugin(ScrollTrigger);
  gsap.defaults({ force3D: true });
  ScrollTrigger.config({ ignoreMobileResize: true });
  root.classList.add('gs');

  // Scroll suave
  if (window.Lenis) {
    const lenis = new Lenis({ lerp: .075, wheelMultiplier: .9, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
      const t = a.getAttribute('href').length > 1 && document.querySelector(a.getAttribute('href'));
      e.preventDefault(); lenis.scrollTo(t || 0, { offset: -72 });
    }));
  }

  // Hero: entrada al cargar + parallax ligero al bajar (sin fijar la página)
  const mm = gsap.matchMedia();
  const art = document.querySelector('.hero-art'), cookie = art.querySelector('img');
  const h1 = document.querySelector('.hero h1');
  splitWords(h1);
  gsap.timeline({ defaults: { ease: 'power4.out' } })
    .from(art, { scale: .7, opacity: 0, duration: 1.4 }, 0)
    .from(cookie, { y: -60, rotate: -30, scale: .8, opacity: 0, duration: 1.6 }, .15)
    .from(h1.querySelectorAll('.w > span'), { yPercent: 105, duration: 1.2, stagger: .05 }, .1)
    .from('.hero-copy > :not(h1)', { y: 24, opacity: 0, duration: 1, stagger: .08 }, .4)
    .from('.doodle, .sticker', { scale: 0, opacity: 0, duration: .9, ease: 'back.out(2)', stagger: .06 }, .7);
  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: .6 } })
    .to(art, { yPercent: 18, scale: .92, ease: 'none' }, 0)
    .to(cookie, { rotate: 25, ease: 'none' }, 0)
    .to('.hero-copy', { yPercent: -10, ease: 'none' }, 0)
    .to('.sticker', { rotate: 40, ease: 'none' }, 0);
  // Escritorio: la galleta sigue suavemente al cursor
  mm.add('(hover: hover) and (min-width: 961px)', () => {
    const x = gsap.quickTo(cookie, 'x', { duration: .8, ease: 'power3' }), y = gsap.quickTo(cookie, 'y', { duration: .8, ease: 'power3' });
    const move = e => { x((e.clientX / innerWidth - .5) * 30); y((e.clientY / innerHeight - .5) * 30); };
    addEventListener('pointermove', move);
    return () => removeEventListener('pointermove', move);
  });

  // Títulos palabra por palabra
  document.querySelectorAll('.head h2, .story h2, .final h2').forEach(h => {
    splitWords(h);
    gsap.from(h.querySelectorAll('.w > span'), { yPercent: 105, duration: 1.2, ease: 'power4.out', stagger: .045, scrollTrigger: { trigger: h, start: 'top 85%' } });
  });

  // Sabores: galería horizontal fijada en escritorio, entrada escalonada en móvil
  mm.add('(min-width: 961px)', () => {
    const list = document.querySelector('.flavors');
    gsap.to(list, { x: () => -(list.scrollWidth - innerWidth + 64), ease: 'none',
      scrollTrigger: { trigger: '#sabores', start: 'top top', end: () => '+=' + list.scrollWidth, pin: true, scrub: 1.2, anticipatePin: 1, invalidateOnRefresh: true } });
    gsap.from('.flavors .card img', { rotate: -10, scale: .85, ease: 'power2.out', stagger: .08, scrollTrigger: { trigger: '#sabores', start: 'top 60%', end: 'top top', scrub: 1 } });
  });

  // Resto de bloques: suben con un leve giro, en tandas
  ScrollTrigger.batch('.reveal:not(.head):not(.final)', {
    start: 'top 88%',
    onEnter: b => gsap.fromTo(b, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 1.4, ease: 'power3.out', stagger: .08, overwrite: true })
  });

  // Números de presentaciones que cuentan
  document.querySelectorAll('.pack b').forEach(b => {
    const n = { v: 0 }, end = +b.textContent;
    gsap.to(n, { v: end, duration: 1.6, ease: 'power2.out', scrollTrigger: { trigger: b, start: 'top 85%' }, onUpdate: () => b.textContent = Math.round(n.v) });
  });

  // Parallax de la foto de la historia
  gsap.fromTo('.story-art', { y: 60, rotate: -3 }, { y: -60, rotate: 1, ease: 'none', scrollTrigger: { trigger: '.story', start: 'top bottom', end: 'bottom top', scrub: 1 } });

  // Bloque final: se abre como una tarjeta
  gsap.fromTo('.final', { scale: .88 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.final', start: 'top bottom', end: 'center center', scrub: 1 } });
}

// Quiz de pedidos especiales: un paso a la vez, envía por WhatsApp
const form = document.querySelector('.quiz');
const steps = [...form.querySelectorAll('.q')];
const bar = form.querySelector('.progress i');
const count = form.querySelector('.step-count');
const err = form.querySelector('.error');
let step = 1;

function show(n, focus = true) {
  step = n;
  form.dataset.step = n;
  steps.forEach(s => s.classList.toggle('active', +s.dataset.step === n));
  bar.style.transform = `scaleX(${n / 3})`;
  count.textContent = `Paso ${n} de 3`;
  err.textContent = '';
  if (focus) steps[n - 1].querySelector('input').focus({ preventScroll: true });
}
show(1, false);

form.addEventListener('change', e => {
  if (e.target.type === 'radio' && step < 3) setTimeout(() => show(step + 1), 250);
});
form.querySelector('.back').addEventListener('click', () => step > 1 && show(step - 1));

form.addEventListener('submit', e => {
  e.preventDefault();
  for (const s of steps) {
    const bad = [...s.querySelectorAll('input')].find(i => !i.checkValidity());
    if (bad) {
      show(+s.dataset.step);
      err.textContent = bad.type === 'checkbox' ? 'Acepta el aviso de privacidad para continuar.' : 'Completa este paso para continuar.';
      return;
    }
  }
  const d = new FormData(form);
  const msg = `Hola Bakies! Quiero un pedido especial.\n• Tipo: ${d.get('tipo')}\n• Cantidad: ${d.get('cantidad')}\n• Fecha: ${d.get('fecha') || 'por definir'}\n• Nombre: ${d.get('nombre')}\n• Contacto: ${d.get('contacto')}`;
  window.open('https://wa.me/50254138810?text=' + encodeURIComponent(msg), '_blank', 'noopener');
});
