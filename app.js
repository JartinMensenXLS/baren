// Visning og navigation.
(() => {
  const main = document.getElementById('indhold');
  const STYRKE = { alkoholfri: 'Alkoholfri', let: 'Let', mellem: 'Mellem', staerk: 'Stærk' };
  const KATEGORI = {
    spiritus: 'Spiritus', likoer: 'Likør', vin_bobler: 'Vin og bobler', oel: 'Øl', sodavand: 'Sodavand',
    juice: 'Juice', sirup: 'Sirup og saft', frugt_urter: 'Frugt og urter', andet: 'Andet'
  };

  let opskrifter = [], ingredienser = {}, indgange = {};
  let startIngredienser = [], startOpskrifter = [];
  let quizSvar = [];
  let foerAlle = null; // lageret før "alt på lager"/"tøm alt", til Fortryd
  const lukkede = new Set(); // sammenfoldede kategorier på lagersiden

  // Lille hjælper til at bygge HTML uden at indsætte tekst som kode.
  function el(tag, attr = {}, ...boern) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attr)) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== false) e.setAttribute(k, v);
    }
    e.append(...boern.flat(Infinity).filter((b) => b !== null && b !== undefined && b !== false));
    return e;
  }
  const knap = (tekst, onclick, klasse) => el('button', { type: 'button', class: klasse, onclick }, tekst);
  const gaaTil = (sti) => { location.hash = sti; };
  const smagNavn = (id) => (indgange.smag.find((s) => s.id === id) || { navn: id }).navn;
  const mulige = () => Logic.mulige(opskrifter, Store.lager());

  function glas(farve) {
    const span = el('span', { class: 'glas' });
    const sikker = /^#[0-9a-f]{6}$/i.test(farve) ? farve : '#d9b25f';
    span.innerHTML = `<svg viewBox="0 0 48 64" aria-hidden="true">
      <path d="M11 20h26l-3 36H14z" fill="${sikker}"/>
      <path d="M8 6h32l-4 52H12z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    return span;
  }

  // Startdata + egne poster. Køres igen, når en flaske tilføjes eller fjernes.
  function byg() {
    ingredienser = Object.fromEntries(Store.flet(startIngredienser, Store.egneIngredienser()).map((i) => [i.id, i]));
    opskrifter = Logic.medVarianter(Store.flet(startOpskrifter, Store.egneOpskrifter()), ingredienser);
  }

  // ---------- Udseende ----------
  // Mørk er standard. Valget gemmes sammen med lageret.
  function brugTema() {
    const lys = Store.indstilling('tema') === 'lys';
    document.documentElement.dataset.tema = lys ? 'lys' : 'moerk';
    document.querySelector('meta[name="theme-color"]').content = lys ? '#f7f1e3' : '#0e0d12';
  }
  brugTema();

  function temaValg() {
    const knapper = [['moerk', 'Mørk baggrund'], ['lys', 'Lys baggrund']].map(([tema, titel]) => {
      const k = knap(titel, () => {
        Store.saetIndstilling('tema', tema);
        brugTema();
        knapper.forEach((b) => b.setAttribute('aria-pressed', String(b === k)));
      });
      k.setAttribute('aria-pressed', String((Store.indstilling('tema') === 'lys') === (tema === 'lys')));
      return k;
    });
    return el('div', { class: 'flasker', role: 'group', 'aria-label': 'Udseende' }, knapper);
  }

  // ---------- Indgange ----------
  // En ny måde at finde drinks på = en ny linje i FILTRE og en knap på forsiden.
  const FILTRE = {
    alle: () => ({ titel: 'Alle drinks', passer: () => true }),
    alkoholfri: () => ({ titel: 'Alkoholfri', passer: (o) => o.styrke === 'alkoholfri' }),
    nem: () => ({ titel: 'Nemmest at lave', passer: (o) => o.svaerhed === 1 }),
    smag: (v) => ({ titel: smagNavn(v), passer: (o) => o.smag.includes(v) }),
    spiritus: (v) => ({
      titel: 'Med ' + ((indgange.spiritus.find((s) => s.id === v) || {}).navn || v).toLocaleLowerCase('da'),
      passer: (o) => Logic.spiritusGrupper(o, ingredienser).includes(v),
      gruppe: v
    }),
    flaske: (v) => ({
      titel: 'Med ' + (ingredienser[v] || { navn: v }).navn,
      passer: (o) => Logic.bruger(o, v),
      gruppe: (ingredienser[v] || {}).gruppe
    })
  };

  // Viser søgeresultater blandt udvalg. Findes noget kun uden for lageret, siges det.
  function visFundne(resultat, udvalg, tekst) {
    const fundet = Logic.soeg(udvalg, tekst, ingredienser, Store.lager());
    const ellers = tekst.trim() && Logic.soeg(opskrifter, tekst, ingredienser).length;
    resultat.replaceChildren(...(fundet.length ? fundet.map((o) => kort(o))
      : [el('p', {}, ellers ? 'Det mangler vi på bordet lige nu. Prøv noget andet.' : 'Ingen drinks passer.')]));
  }
  const soegefelt = (oninput) => el('input', {
    type: 'search', placeholder: 'Søg på drink, spiritus eller mærke', 'aria-label': 'Søg',
    oninput: (e) => oninput(e.target.value)
  });

  function forside() {
    const kan = mulige();
    const flise = (tekst, sti, klasse) => knap(tekst, () => gaaTil(sti), 'flise ' + (klasse || ''));
    const findes = (type, id) => kan.some(FILTRE[type](id).passer);
    if (!kan.length) {
      return [el('h1', {}, 'Velkommen til baren'),
        el('p', {}, 'Før I kan finde drinks, skal baren åbnes: man trykker på det, der står på bordet. Det tager et par minutter.'),
        knap('Guide til at åbne baren', () => { guideTrin = 0; gaaTil('#/guide'); }, 'flise guld bred')];
    }
    const indgangene = el('div', {});
    const resultat = el('div', { class: 'kortliste', hidden: '' });
    indgangene.append(...[
      el('div', { class: 'fliser store' },
        flise('Hjælp mig med at vælge', '#/quiz', 'guld'),
        flise('Alkoholfri', '#/liste/alkoholfri'),
        knap('Overrask mig', () => gaaTil('#/opskrift/' + kan[Math.floor(Math.random() * kan.length)].id), 'flise'),
        flise('Nemmest at lave', '#/liste/nem'),
        flise('Se alle', '#/liste/alle')),
      el('h2', {}, 'Vælg efter smag'),
      el('div', { class: 'fliser' },
        indgange.smag.filter((s) => findes('smag', s.id)).map((s) => flise(s.navn, '#/liste/smag/' + s.id))),
      el('h2', {}, 'Vælg efter spiritus'),
      el('div', { class: 'fliser' },
        indgange.spiritus.filter((s) => findes('spiritus', s.id)).map((s) => flise(s.navn, '#/liste/spiritus/' + s.id)))
    ].flat(Infinity));
    const soeg = (tekst) => {
      indgangene.hidden = !!tekst.trim();
      resultat.hidden = !tekst.trim();
      if (tekst.trim()) visFundne(resultat, kan, tekst);
    };
    return [el('h1', {}, 'Hvad har du lyst til?'), soegefelt(soeg), resultat, indgangene];
  }

  // ---------- Guide til at åbne baren ----------
  // Trin 0 er en velkomst, derefter ét trin pr. kategori, og til sidst en opsummering.
  let guideTrin = 0;
  function guide() {
    const trin = Object.entries(KATEGORI)
      .map(([kat, titel]) => ({ titel, varer: Object.values(ingredienser)
        .filter((i) => i.kategori === kat && !ingredienser[i.variantAf])
        .sort((a, b) => a.navn.localeCompare(b.navn, 'da')) }))
      .filter((t) => t.varer.length);
    const sidste = trin.length + 1;
    const gaa = (n) => { guideTrin = n; vis(); };
    const fejl = el('p', { class: 'advarsel', role: 'alert' });
    const visFejl = () => { fejl.textContent = Store.fejl() || ''; fejl.hidden = !Store.fejl(); };
    visFejl();
    const nav = (naeste) => el('div', { class: 'guide-nav' },
      guideTrin ? knap('‹ Forrige', () => gaa(guideTrin - 1), 'flise') : null, naeste);

    if (guideTrin === 0) {
      return [el('h1', {}, 'Sådan åbner du baren'),
        el('p', {}, 'Du får vist varerne én gruppe ad gangen. Tryk på alt det, der står på bordet. Et flueben betyder, at vi har det. Husk også isterningerne, de ligger under "Andet".'),
        nav(knap('Start', () => gaa(1), 'flise guld')),
        el('p', { class: 'svag' }, 'Står det hele allerede fremme?'),
        knap('Alt er på lager', () => {
          Store.saetLager(Object.fromEntries(Object.keys(ingredienser).map((id) => [id, 'har'])));
          gaa(sidste);
        }, 'flise bred'),
        fejl];
    }
    if (guideTrin >= sidste) {
      const antal = mulige().length;
      return [el('h1', {}, antal ? 'Baren er åben!' : 'Der er ingen drinks endnu'),
        el('p', {}, antal ? `Der kan laves ${antal} ${antal === 1 ? 'drink' : 'drinks'}.`
          : 'Der mangler noget. Gå tilbage og tryk på det, der står på bordet.'),
        fejl,
        nav(antal ? knap('Til forsiden', () => { guideTrin = 0; gaaTil('#/'); }, 'flise guld') : null),
        el('p', { class: 'svag' }, 'Senere kan lageret ændres ved at holde fingeren på "✦ Baren" øverst.')];
    }
    const t = trin[guideTrin - 1];
    const valg = t.varer.map((ing) => {
      const paa = () => Store.status(ing.id) !== 'tom';
      const k = knap('', () => { Store.saetStatus(ing.id, paa() ? 'tom' : 'har'); marker(); visFejl(); }, 'flise');
      const marker = () => {
        k.textContent = (paa() ? '✓ ' : '') + ing.navn;
        k.setAttribute('aria-pressed', String(paa()));
      };
      marker();
      return k;
    });
    return [el('p', { class: 'svag' }, `Trin ${guideTrin} af ${trin.length}`),
      el('h1', {}, t.titel),
      el('p', {}, 'Tryk på det, der står på bordet.'),
      fejl,
      el('div', { class: 'fliser guide-valg' }, valg),
      nav(knap('Næste ›', () => gaa(guideTrin + 1), 'flise guld'))];
  }

  // ---------- Liste ----------
  function kort(o, note) {
    return el('button', { type: 'button', class: 'kort', onclick: () => gaaTil('#/opskrift/' + o.id) },
      glas(o.farve),
      el('span', {},
        el('strong', {}, o.navn),
        el('span', {}, o.beskrivelse),
        el('small', {}, [STYRKE[o.styrke], ...o.smag.map(smagNavn)].join(' · ')),
        note ? el('em', {}, note) : null));
  }

  function liste(type, vaerdi) {
    const filter = (FILTRE[type] || FILTRE.alle)(vaerdi);
    const udvalg = mulige().filter(filter.passer).sort((a, b) => a.navn.localeCompare(b.navn, 'da'));
    const resultat = el('div', { class: 'kortliste' });
    const vis = (tekst) => visFundne(resultat, udvalg, tekst);
    vis('');
    // Flaskerne på bordet inden for den valgte spiritus.
    const flasker = Object.values(ingredienser).filter((i) => filter.gruppe && i.gruppe === filter.gruppe
      && Logic.paaLager(i.id, Store.lager()) && mulige().some((o) => Logic.bruger(o, i.id)));
    const valg = (tekst, sti, aktiv) => el('button', { type: 'button', 'aria-pressed': String(aktiv), onclick: () => location.replace(sti) }, tekst);
    return [
      el('h1', {}, filter.titel),
      flasker.length > 1 ? el('div', { class: 'flasker' },
        valg('Alle', '#/liste/spiritus/' + filter.gruppe, type === 'spiritus'),
        flasker.map((i) => valg(i.navn, '#/liste/flaske/' + i.id, type === 'flaske' && vaerdi === i.id))) : null,
      soegefelt(vis),
      resultat
    ];
  }

  // ---------- Opskrift ----------
  // Etiketten vises kun, hvis den alkoholfri udgave kan laves med det på bordet.
  function alternativEtiket(o) {
    const alt = opskrifter.find((x) => x.id === o.alternativ);
    return alt && Logic.kanLaves(alt, Store.lager())
      ? knap('Alkoholfrit alternativ!', () => gaaTil('#/opskrift/' + alt.id), 'etiket') : null;
  }

  function opskrift(id) {
    const o = opskrifter.find((x) => x.id === id);
    if (!o) return [el('h1', {}, 'Drinken findes ikke')];
    const lager = Store.lager();
    const navn = (i) => (ingredienser[i] || { navn: i }).navn;
    const linjer = o.ingredienser.map((l) => {
      const brugt = Logic.vaelg(l, lager);
      if (l.valgfri && !brugt) return null; // valgfri, som ikke er på bordet
      const maal = l.maengde ? `${String(l.maengde).replace('.', ',')} ${l.enhed}` : '';
      const grundtype = brugt && ((ingredienser[brugt] || {}).variantAf || brugt);
      const erstattet = brugt && grundtype !== l.id;
      // Mærker på bordet, som passer til linjen.
      const maerker = Logic.kandidater(l).filter((i) => Logic.paaLager(i, lager) && (ingredienser[i] || {}).variantAf === l.id);
      return el('li', {},
        el('span', { class: 'maal' }, maal),
        el('span', {}, navn(erstattet ? brugt : l.id),
          l.valgfri ? el('small', {}, ' (valgfri)') : null,
          maerker.length ? el('em', {}, 'På bordet: ' + maerker.map(navn).join(', ')) : null,
          erstattet ? el('em', {}, `${navn(brugt)} i stedet for ${navn(l.id).toLocaleLowerCase('da')}`) : null));
    });
    const allergi = Logic.allergener(o, ingredienser, lager);
    return [
      el('div', { class: 'top' }, glas(o.farve), el('div', {},
        el('h1', {}, o.navn),
        el('p', {}, o.beskrivelse),
        el('p', { class: 'svag' }, `${STYRKE[o.styrke]} · ${o.glas}`),
        alternativEtiket(o))),
      !Logic.kanLaves(o, lager) ? el('p', { class: 'advarsel' }, 'Denne drink kan ikke laves lige nu.') : null,
      allergi.length ? el('p', { class: 'advarsel' }, 'Indeholder: ' + allergi.join(', ')) : null,
      el('h2', {}, 'Til 1 glas'),
      el('ul', { class: 'ingredienser' }, linjer),
      el('h2', {}, 'Sådan gør du'),
      el('ol', { class: 'trin' }, o.trin.map((t) => el('li', {}, t)))
    ];
  }

  // ---------- Quiz ----------
  function quiz() {
    const uden = quizSvar.some((s) => s.krav && s.krav.alkohol === false);
    const spoergsmaal = indgange.quiz.filter((s) => !(uden && s.kun_med_alkohol));
    if (quizSvar.length >= spoergsmaal.length) {
      const forslag = Logic.anbefal(opskrifter, quizSvar, ingredienser, Store.lager());
      return [
        el('h1', {}, 'Vores forslag til dig'),
        el('div', { class: 'kortliste' }, forslag.length
          ? forslag.map((f) => kort(f.opskrift, f.praecis ? 'Passer til dine svar' : 'Minder om det, du valgte'))
          : [el('p', {}, 'Vi har desværre ingen drinks, der passer lige nu.')]),
        knap('Prøv igen', () => { quizSvar = []; vis(); }, 'flise')
      ];
    }
    const s = spoergsmaal[quizSvar.length];
    return [
      el('p', { class: 'svag' }, `Spørgsmål ${quizSvar.length + 1} af ${spoergsmaal.length}`),
      el('h1', {}, s.spoergsmaal),
      el('div', { class: 'fliser store' }, s.svar.map((v) => knap(v.navn, () => { quizSvar.push(v); vis(); }, 'flise')))
    ];
  }

  // ---------- Admin ----------
  // Viser appversion, og om alle filer er gemt til brug uden net.
  function offlineStatus() {
    const p = el('p', { class: 'svag', role: 'status' }, 'Tjekker offline …');
    if (!('serviceWorker' in navigator)) {
      p.textContent = 'Offline virker ikke på denne adresse (kræver https).';
      return p;
    }
    const spoerg = async () => {
      const reg = await navigator.serviceWorker.ready;
      const kanal = new MessageChannel();
      kanal.port1.onmessage = (e) => {
        p.textContent = `Version ${e.data.version} · ` + (e.data.klar ? '✓ Klar til offline' : 'Ikke gemt endnu. Åbn admin igen med net.');
      };
      reg.active.postMessage('status', [kanal.port2]);
    };
    spoerg();
    return p;
  }

  function admin() {
    const status = el('p', { class: 'svag' });
    const fejl = el('p', { class: 'advarsel', role: 'alert' });
    const tael = () => {
      status.textContent = `${mulige().length} af ${opskrifter.length} drinks kan laves nu.`;
      fejl.textContent = Store.fejl() || '';
      fejl.hidden = !Store.fejl();
    };
    const raekke = (ing) => {
      const knapper = ['har', 'lav', 'tom'].map((s) => knap(s[0].toUpperCase() + s.slice(1), () => {
        Store.saetStatus(ing.id, s);
        marker();
        tael();
      }, 'status ' + s));
      const marker = () => knapper.forEach((k, i) =>
        k.setAttribute('aria-pressed', String(['har', 'lav', 'tom'][i] === Store.status(ing.id))));
      marker();
      const type = ing.variantAf && ingredienser[ing.variantAf];
      const egen = Store.egneIngredienser().some((i) => i.id === ing.id);
      return el('div', { class: 'vare', 'data-navn': ing.navn.toLocaleLowerCase('da') },
        el('span', {}, ing.navn, type ? el('small', {}, ' · ' + type.navn) : null,
          egen ? knap('Fjern', () => {
            if (!confirm(`Fjern ${ing.navn}?`)) return;
            Store.fjernIngrediens(ing.id); byg(); vis();
          }, 'fjern') : null),
        knapper);
    };
    // Mærker ligger under deres grundtype. De vises, når de er på lager,
    // når man folder typen ud, eller når man søger.
    const udfoldet = new Set();
    let soegning = '';
    const alfabetisk = (a, b) => a.navn.localeCompare(b.navn, 'da');
    const rk = [];
    const grupper = Object.entries(KATEGORI).map(([kat, titel]) => {
      const typer = Object.values(ingredienser).filter((i) => i.kategori === kat && !ingredienser[i.variantAf]).sort(alfabetisk);
      if (!typer.length) return null;
      const krop = el('div', { class: 'krop' });
      const hoved = knap('', () => saetAaben(lukkede.has(kat)), 'fold');
      const saetAaben = (aaben) => {
        lukkede[aaben ? 'delete' : 'add'](kat);
        krop.hidden = !aaben;
        hoved.textContent = (aaben ? '▾ ' : '▸ ') + titel;
        hoved.setAttribute('aria-expanded', String(aaben));
      };
      saetAaben(!lukkede.has(kat));
      krop.append(...typer.map((type) => {
        const maerker = Object.values(ingredienser).filter((i) => i.variantAf === type.id).sort(alfabetisk);
        const vis = maerker.length ? knap('', () => {
          if (!udfoldet.delete(type.id)) udfoldet.add(type.id);
          opdater();
        }, 'vis-maerker') : null;
        const linjer = [type, ...maerker].map((ing) => {
          const node = raekke(ing);
          rk.push({ node, ing, type, vis });
          return node;
        });
        return [linjer[0], vis, linjer.slice(1)];
      }).flat(Infinity).filter(Boolean));
      const sektion = el('section', {}, el('h2', {}, hoved), krop);
      sektion.titel = titel;
      sektion.aabn = saetAaben;
      return sektion;
    }).filter(Boolean);
    // Genvejsmenu: hopper til kategorien. (Links med # ville skifte skærm.)
    const genveje = el('nav', { class: 'genveje', 'aria-label': 'Kategorier' },
      grupper.map((g) => knap(g.titel, () => { g.aabn(true); g.scrollIntoView({ behavior: 'smooth' }); })));
    // Under søgning vises træfferne, også i sammenfoldede kategorier.
    const alle = (aaben) => grupper.forEach((g) => g.aabn(aaben));
    const foldAlle = el('div', { class: 'fold-alle' }, knap('Fold alle ud', () => alle(true)), knap('Fold alle sammen', () => alle(false)));
    function opdater() {
      for (const { node, ing, type, vis } of rk) {
        const erMaerke = ing !== type;
        node.hidden = soegning
          ? !(ing.navn + ' ' + type.navn).toLocaleLowerCase('da').includes(soegning)
          : erMaerke && !udfoldet.has(type.id) && Store.status(ing.id) === 'tom';
        node.classList.toggle('maerke', erMaerke);
        if (vis) {
          vis.hidden = !!soegning;
          vis.textContent = (udfoldet.has(type.id) ? 'Skjul' : 'Vis') + ' mærker: ' + type.navn;
        }
      }
      foldAlle.hidden = !!soegning;
      grupper.forEach((g, i) => {
        g.classList.toggle('soeger', !!soegning);
        g.hidden = !g.querySelector('.vare:not([hidden])');
        genveje.children[i].hidden = g.hidden;
      });
    }
    const filtrer = (tekst) => { soegning = tekst.trim().toLocaleLowerCase('da'); opdater(); };
    opdater();
    tael();
    const saetAlle = (lager, fortryd) => {
      foerAlle = fortryd;
      Store.saetLager(lager);
      vis();
    };
    const alt = (s) => saetAlle(Object.fromEntries(Object.keys(ingredienser).map((id) => [id, s])), { ...Store.lager() });
    const hurtig = el('div', { class: 'fold-alle' },
      knap('Alt er på lager', () => alt('har')),
      knap('Tøm alt', () => alt('tom')),
      foerAlle ? knap('Fortryd', () => saetAlle(foerAlle, null)) : null);
    return [el('h1', {}, 'Lager'), status, offlineStatus(), fejl, temaValg(),
      knap('Guide til at åbne baren', () => { guideTrin = 0; gaaTil('#/guide'); }), hurtig, nyFlaske(),
      el('input', { type: 'search', placeholder: 'Søg vare eller mærke', 'aria-label': 'Søg vare', oninput: (e) => filtrer(e.target.value) }),
      genveje, foldAlle, grupper];
  }

  // Eget mærke: arver alt fra grundtypen og kan bruges i de samme drinks.
  function nyFlaske() {
    const felt = el('input', { type: 'text', placeholder: 'Mærke, fx Havana Club', 'aria-label': 'Mærke', required: '', maxlength: '40' });
    const typer = Object.values(ingredienser)
      .filter((i) => !i.variantAf && (['spiritus', 'likoer', 'vin_bobler', 'sodavand'].includes(i.kategori) || i.id.startsWith('alkoholfri-')))
      .sort((a, b) => a.navn.localeCompare(b.navn, 'da'));
    const valg = el('select', { 'aria-label': 'Type', required: '' },
      el('option', { value: '' }, 'Vælg type …'),
      typer.map((i) => el('option', { value: i.id }, i.navn)));
    const gem = (e) => {
      e.preventDefault();
      const navn = felt.value.trim();
      if (!navn) return;
      const id = 'egen-' + Date.now().toString(36);
      Store.gemIngrediens({ ...ingredienser[valg.value], id, navn, variantAf: valg.value });
      Store.saetStatus(id, 'har');
      byg(); vis();
    };
    return el('details', {}, el('summary', {}, '+ Tilføj et mærke'),
      el('form', { onsubmit: gem }, felt, valg, el('button', { type: 'submit' }, 'Tilføj som "Har"')));
  }

  // ---------- Navigation ----------
  function vis() {
    const [side = '', a, b] = location.hash.replace('#/', '').split('/');
    if (side !== 'quiz' && side !== 'opskrift') quizSvar = [];
    if (side !== 'admin') foerAlle = null;
    const sider = { quiz, guide, admin, liste: () => liste(a, b), opskrift: () => opskrift(a) };
    main.replaceChildren(...(sider[side] || forside)().flat().filter(Boolean));
    document.getElementById('tilbage').hidden = !side;
    document.getElementById('hjem').hidden = !side;
    window.scrollTo(0, 0);
  }

  // Langt tryk på logoet åbner admin.
  const logo = document.getElementById('logo');
  let tryk;
  logo.addEventListener('pointerdown', () => { tryk = setTimeout(() => gaaTil('#/admin'), 1200); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((h) => logo.addEventListener(h, () => clearTimeout(tryk)));
  logo.addEventListener('contextmenu', (e) => e.preventDefault());
  document.getElementById('tilbage').addEventListener('click', () => {
    // I quizzen og guiden går Tilbage ét skridt tilbage.
    if (location.hash === '#/quiz' && quizSvar.length) { quizSvar.pop(); vis(); }
    else if (location.hash === '#/guide' && guideTrin) { guideTrin -= 1; vis(); }
    else history.back();
  });
  document.getElementById('hjem').addEventListener('click', () => gaaTil('#/'));
  window.addEventListener('hashchange', vis);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.error('Offline kunne ikke slås til', e));
    // Beder browseren om ikke at rydde lagerstatus.
    navigator.storage?.persist?.();
  }

  async function start() {
    const hent = async (fil) => {
      const svar = await fetch('./data/' + fil);
      if (!svar.ok) throw new Error(fil + ': ' + svar.status);
      return svar.json();
    };
    try {
      const [ing, opsk, ind] = await Promise.all(['ingredients.json', 'recipes.json', 'indgange.json'].map(hent));
      startIngredienser = ing;
      startOpskrifter = opsk;
      indgange = ind;
      byg();
      vis();
    } catch (e) {
      main.replaceChildren(el('p', { class: 'advarsel' }, 'Appen kunne ikke starte: ' + e.message));
    }
  }
  start();
})();
