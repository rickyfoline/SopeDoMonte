(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = matchMedia('(min-width: 821px)');
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- roots: one seeded generator, used three times ---------- */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
  function grow(opts) {
    const r = rng(opts.seed), out = [];
    function branch(x, y, ang, len, depth, d0 = 0) {
      if (depth > opts.depth || len < 6) return;
      const bend = (r() - .5) * .7;
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const cx = x + Math.cos(ang + bend) * len * .55, cy = y + Math.sin(ang + bend) * len * .55;
      out.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, depth, y: Math.max(y, y2), d0, d1: d0 + Math.abs(len) });
      const kids = depth < 2 ? 3 : (r() < .55 ? 2 : 1);
      for (let i = 0; i < kids; i++) {
        const spread = (i - (kids - 1) / 2) * (opts.spread + r() * .25);
        let a = ang + spread + (r() - .5) * .3;
        a = Math.min(Math.PI - .25, Math.max(.25, a)); // roots go down, never up
        branch(x2, y2, a, len * (opts.decay + r() * .12), depth + 1, d0 + Math.abs(len));
      }
    }
    opts.origins.forEach(o => branch(o.x, o.y, Math.PI / 2 + (o.tilt || 0), o.len, 0));
    return out;
  }
  function paint(svg, segs, width) {
    const frag = document.createDocumentFragment(), made = [];
    segs.forEach(s => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', s.d);
      p.setAttribute('stroke-width', Math.max(.35, width - s.depth * (width / 7)).toFixed(2));
      p._depth = s.depth; p._y = s.y; p._d0 = s.d0; p._d1 = s.d1;
      frag.appendChild(p); made.push(p);
    });
    svg.appendChild(frag);
    // real lengths in user units: the dash is exactly one path long, so a path is either hidden, partly drawn from its start, or whole
    made.forEach(p => {
      const L = p.getTotalLength() + 1;
      p._len = L;
      p.style.strokeDasharray = `${L} ${L}`;
      p.style.strokeDashoffset = reduce ? '0' : String(L);
      if (!reduce) p.style.opacity = '0'; // a zero-length dash still paints its round cap as a dot
    });
    return made;
  }
  function drawIn(paths, base = 0, total = 1900) {
    if (reduce) return;
    // same rule as the scroll: time runs along the root, so each branch starts exactly where its parent ends
    const k = total / Math.max(...paths.map(p => p._d1));
    paths.forEach(p => p.animate(
      [{ strokeDashoffset: p._len, opacity: 0, offset: 0 }, { opacity: 1, offset: .01 }, { strokeDashoffset: 0, opacity: 1, offset: 1 }],
      { duration: (p._d1 - p._d0) * k, delay: base + p._d0 * k, easing: 'linear', fill: 'forwards' }
    ));
  }

  // hero: one main root at the centre, smaller vines along the horizon
  const heroSvg = document.querySelector('.roots-hero');
  const heroOrigins = [{ x: 500, y: 0, len: 70 }];
  [90, 230, 360, 640, 770, 910].forEach((x, i) => heroOrigins.push({ x, y: 0, len: 34 + (i % 3) * 8, tilt: (i % 2 ? .12 : -.12) }));
  const heroPaths = paint(heroSvg, grow({ seed: 7, origins: heroOrigins, depth: 6, spread: .55, decay: .72 }), 1.7);
  drawIn(heroPaths, 700);

  // chapters: a deep root that grows with the scroll
  const deepSvg = document.querySelector('.roots-deep');
  const deepPaths = paint(deepSvg, grow({ seed: 23, origins: [{ x: 300, y: 0, len: 110 }, { x: 120, y: 0, len: 60, tilt: .2 }, { x: 480, y: 0, len: 66, tilt: -.2 }], depth: 7, spread: .5, decay: .74 }), 1.8);
  const maxD = Math.max(...deepPaths.map(p => p._d1));

  // 17,5 band
  const bandSvg = document.querySelector('.roots-band');
  const bandOrigins = [];
  for (let x = 60; x < 1400; x += 150) bandOrigins.push({ x, y: 300, len: -40 - (x % 3) * 6 });
  // these grow upward from the bottom edge: flip by drawing downward then mirroring
  bandSvg.innerHTML = '<g transform="translate(0 300) scale(1 -1)"></g>';
  const bandPaths = paint(bandSvg.firstChild, grow({ seed: 41, origins: bandOrigins.map(o => ({ x: o.x, y: 0, len: -o.len })), depth: 5, spread: .6, decay: .7 }), 1.3);

  /* ---------- smooth scroll + scroll-driven chapters ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    if (window.gsap) { gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
    else { const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
    document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
      const id = a.getAttribute('href'); if (id.length < 2) return;
      const el = document.querySelector(id); if (!el) return;
      e.preventDefault(); closeMenu(); lenis.scrollTo(el, { offset: id === '#inicio' ? 0 : 0 });
    }));
  }

  const chapters = [...document.querySelectorAll('.chapter')];
  const photos = [...document.querySelectorAll('.raiz-photos .ph')];
  const gauge = document.querySelector('.gauge');
  let current = 0;
  function setChapter(i) {
    if (i === current) return; current = i;
    chapters.forEach((c, k) => c.classList.toggle('is-on', k === i));
    photos.forEach((p, k) => p.classList.toggle('is-on', k <= i));
  }
  function setRoots(p) {
    // one growth front runs down every root from the surface: a branch starts only where its parent ends
    const front = (p * 1.08 + .06) * maxD;
    deepPaths.forEach(path => {
      const t = Math.min(1, Math.max(0, (front - path._d0) / (path._d1 - path._d0)));
      path.style.strokeDashoffset = (path._len * (1 - t)).toFixed(2);
      path.style.opacity = t > 0 ? '1' : '0';
    });
    gauge.style.setProperty('--p', p.toFixed(3));
  }
  // mobile: each chapter carries its own photograph
  chapters.forEach((c, i) => { const img = photos[i].cloneNode(); img.className = 'ch-ph'; img.alt = photos[i].alt; c.prepend(img); });

  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    if (lenis) lenis.on('scroll', ScrollTrigger.update);
    ScrollTrigger.create({
      trigger: '.raiz', start: 'top top', end: 'bottom bottom',
      onUpdate: self => {
        if (!desktop.matches) return;
        const p = self.progress;
        setChapter(Math.min(3, Math.floor(p * 4)));
        setRoots(reduce ? 1 : p);
      }
    });
  }
  if (reduce) setRoots(1); else if (desktop.matches) setRoots(0);

  /* ---------- nav ---------- */
  const nav = document.querySelector('.nav');
  const sky = document.querySelector('.hero-sky');
  const onScroll = () => nav.classList.toggle('is-solid', window.scrollY > sky.offsetHeight - nav.offsetHeight);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const menuBtn = document.querySelector('.menu-btn');
  function closeMenu() { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.firstChild.textContent = 'Menu'; lenis && lenis.start(); }
  menuBtn.addEventListener('click', () => {
    const open = !nav.classList.contains('open');
    nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.firstChild.textContent = open ? 'Fechar' : 'Menu';
    if (lenis) open ? lenis.stop() : lenis.start();
  });
  document.querySelectorAll('#menu a').forEach(a => a.addEventListener('click', closeMenu));
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { closeMenu(); menuBtn.focus(); } });

  /* ---------- wines ---------- */
  const wines = [
    { id: 'arinto', name: 'Arinto no Castanho', kicker: 'DOC Arruda · Branco · 2024', glass: '#8f9a5e', glassOp: .92, foil: '#e3d6bd', type: 'Branco', year: '2024', photo: 'branco',
      note: 'Fruta branca e amarela, pêssego e ameixa, flores e folha de bosque, e uma cremosidade amendoada. Encorpado, com a acidez do Arinto a segurar tudo.',
      specs: [['Casta', 'Arinto'], ['Álcool', '13 %'], ['Servir', '10–12 °C']] },
    { id: 'castelao', name: 'Castelão', kicker: 'DOC Arruda · Tinto · 2021', glass: '#24301f', glassOp: .95, foil: '#6b1c23', type: 'Tinto', year: '2021', photo: 'tinto',
      note: 'A casta da vinha do Carvalho. Fruta vermelha madura, um fundo de terra e taninos macios: o tinto de todos os dias, feito com cuidado de dia especial.',
      specs: [['Casta', 'Castelão'], ['Vinha', 'do Carvalho'], ['Servir', '16 °C']] },
    { id: 'syrah', name: 'Syrah', kicker: 'Vinho de Lisboa · Tinto · 2021', glass: '#1b2318', glassOp: .97, foil: '#2b0d10', type: 'Tinto', year: '2021', photo: 'tinto',
      note: 'Fruta preta, pimenta e violeta, com a frescura que o barro e o calcário de Arruda lhe dão. Mais cheio que o Castelão, pede mesa e conversa.',
      specs: [['Casta', 'Syrah'], ['Estilo', 'Encorpado'], ['Servir', '16–17 °C']] }
  ];
  function bottleSVG(w) {
    const light = w.id === 'arinto';
    return `<svg class="bottle" viewBox="0 0 120 460" role="img" aria-label="Garrafa de ${w.name}">
      <defs>
        <linearGradient id="g-${w.id}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".22" stop-color="#fff" stop-opacity="${light ? .5 : .22}"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
      </defs>
      <path d="M49 8h22v6c0 40 2 76 6 98 6 28 31 50 31 84v246c0 6-4 10-10 10H22c-6 0-10-4-10-10V196c0-34 25-56 31-84 4-22 6-58 6-98z" fill="${w.glass}" fill-opacity="${w.glassOp}"/>
      ${light ? `<path d="M16 250h88v190c0 5-3 8-8 8H24c-5 0-8-3-8-8z" fill="#d9cf8a" fill-opacity=".35"/>` : ''}
      <path d="M49 8h22v6c0 40 2 76 6 98 6 28 31 50 31 84v246c0 6-4 10-10 10H22c-6 0-10-4-10-10V196c0-34 25-56 31-84 4-22 6-58 6-98z" fill="url(#g-${w.id})"/>
      <rect x="47" y="4" width="26" height="78" rx="3" fill="${w.foil}"/>
      <rect x="47" y="70" width="26" height="3" fill="#000" fill-opacity=".18"/>
      <rect x="16" y="246" width="88" height="138" fill="#f4eee4"/>
      <g fill="none" stroke="#6b1c23" stroke-width="1.3" stroke-linecap="round" transform="translate(42 258)">
        <path d="M0 18h36M18 18v-7m0 0-7-6m7 6 7-6M18 18v4m0 0-8 10m8-10 8 10m-8-10v12m-4-6-5 1m13-1 5 1"/>
      </g>
      <text x="60" y="312" text-anchor="middle" font-family="Fraunces, serif" font-size="7.6" letter-spacing="1" fill="#6b1c23">SOPÉ DO MONTE</text>
      <line x1="34" y1="322" x2="86" y2="322" stroke="#6b1c23" stroke-width=".6"/>
      <text x="60" y="${w.name.length > 10 ? 340 : 344}" text-anchor="middle" font-family="Fraunces, serif" font-style="italic" font-size="${w.name.length > 10 ? 9.5 : 13}" fill="#2a1a17">${w.name}</text>
      <text x="60" y="362" text-anchor="middle" font-family="Instrument Sans, sans-serif" font-size="6.5" letter-spacing="1.4" fill="#6c5b53">${w.type.toUpperCase()} · ${w.year}</text>
      <text x="60" y="374" text-anchor="middle" font-family="Instrument Sans, sans-serif" font-size="5.5" letter-spacing="1.2" fill="#6c5b53">DOC ARRUDA</text>
    </svg>`;
  }
  const slot = document.querySelector('.bottle-slot');
  const tabs = [...document.querySelectorAll('.picker [role=tab]')];
  const sheet = document.querySelector('.sheet');
  const glassImgs = [...document.querySelectorAll('.glass-ph img')];
  let wi = -1, swapTimer;
  function showWine(i, animate = true) {
    if (i === wi) return; wi = i; const w = wines[i];
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    sheet.setAttribute('aria-labelledby', tabs[i].id);
    glassImgs.forEach(g => g.classList.toggle('is-on', g.dataset.k === w.photo));
    // bottle: old one leaves quickly, new one rises in (interruptible: stale nodes are removed)
    slot.querySelectorAll('.bottle').forEach(b => { if (!animate || reduce) return b.remove(); b.classList.remove('enter'); b.classList.add('leave'); setTimeout(() => b.remove(), 280); });
    slot.insertAdjacentHTML('beforeend', bottleSVG(w));
    const nb = slot.lastElementChild; if (animate && !reduce) nb.classList.add('enter');
    const fill = () => {
      sheet.querySelector('.sheet-kicker').textContent = w.kicker;
      sheet.querySelector('.sheet-name').textContent = w.name;
      sheet.querySelector('.sheet-note').textContent = w.note;
      sheet.querySelector('.specs').innerHTML = w.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      sheet.querySelector('[data-order]').textContent = `Encomendar ${w.name.length > 12 ? 'este vinho' : 'o ' + w.name}`;
      sheet.querySelector('[data-order]').dataset.wine = w.name;
      sheet.classList.remove('swap');
    };
    clearTimeout(swapTimer);
    if (animate && !reduce) { sheet.classList.add('swap'); swapTimer = setTimeout(fill, 200); } else fill();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => showWine(i));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return; e.preventDefault(); const n = (i + d + tabs.length) % tabs.length; tabs[n].focus(); showWine(n);
    });
  });
  showWine(0, false);
  sheet.querySelector('[data-order]').addEventListener('click', e => {
    const name = e.currentTarget.dataset.wine;
    const enc = document.querySelector('input[name=tipo][value=Encomenda]'); enc.checked = true;
    const msg = document.querySelector('textarea[name=msg]'); if (!msg.value) msg.value = `6 garrafas de ${name}`;
  });

  /* ---------- 17,5 + band roots on view ---------- */
  const nota = document.querySelector('.nota');
  new IntersectionObserver((es, io) => es.forEach(en => {
    if (!en.isIntersecting) return; nota.classList.add('in'); drawIn(bandPaths, 300); io.disconnect();
  }), { threshold: .35 }).observe(nota);

  /* ---------- form: validate, then open the email with the request ---------- */
  const form = document.getElementById('form');
  form.addEventListener('submit', e => {
    e.preventDefault();
    let ok = true;
    form.querySelectorAll('[required]').forEach(inp => {
      const bad = !inp.value.trim() || (inp.type === 'email' && !/^\S+@\S+\.\S+$/.test(inp.value));
      inp.setAttribute('aria-invalid', String(bad));
      inp.parentElement.querySelector('.err').hidden = !bad;
      if (bad && ok) { inp.focus(); ok = false; }
    });
    if (!ok) return;
    const f = new FormData(form);
    const body = `Nome: ${f.get('nome')}\nEmail: ${f.get('email')}\nPedido: ${f.get('tipo')}\nData: ${f.get('data') || 'a combinar'}\nPessoas: ${f.get('pessoas')}\n\n${f.get('msg') || ''}`;
    location.href = `mailto:geral@sopedomonte.pt?subject=${encodeURIComponent(f.get('tipo') + ' · Sopé do Monte')}&body=${encodeURIComponent(body)}`;
    const ok2 = form.querySelector('.form-ok'); ok2.hidden = false;
    ok2.querySelector('textarea').value = body;
  });
  form.querySelector('[data-copy]').addEventListener('click', async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(form.querySelector('.form-ok textarea').value); b.textContent = 'Copiado'; }
    catch { form.querySelector('.form-ok textarea').select(); b.textContent = 'Selecionado: Ctrl+C'; }
  });
  form.querySelectorAll('[required]').forEach(inp => inp.addEventListener('input', () => {
    if (inp.getAttribute('aria-invalid') === 'true') { inp.setAttribute('aria-invalid', 'false'); inp.parentElement.querySelector('.err').hidden = true; }
  }));
})();
