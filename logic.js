// Ren matchlogik uden DOM. Bruges af app.js og tests.html.
const Logic = (() => {
  // Smage, der minder om hinanden (bruges af quizzen, når intet passer helt).
  const BESLAEGTEDE = {
    frisk: ['syrlig', 'frugtig'],
    syrlig: ['frisk', 'frugtig'],
    soed: ['frugtig', 'cremet'],
    frugtig: ['soed', 'frisk'],
    cremet: ['soed'],
    bitter: ['krydret'],
    krydret: ['bitter', 'frisk']
  };
  const STYRKER = ['alkoholfri', 'let', 'mellem', 'staerk'];

  const paaLager = (id, lager) => lager[id] === 'har' || lager[id] === 'lav';

  const kandidater = (linje) => linje.kandidater || [linje.id, ...(linje.erstatning || [])];

  // Hvilken ingrediens bruges for en opskriftslinje? null = intet på lager.
  const vaelg = (linje, lager) => kandidater(linje).find((id) => paaLager(id, lager)) || null;

  // Et mærke (variantAf) kan bruges alle steder, hvor grundtypen indgår.
  function medVarianter(opskrifter, ingredienser) {
    const med = (id) => [id, ...Object.values(ingredienser).filter((i) => i.variantAf === id).map((i) => i.id)];
    return opskrifter.map((o) => ({
      ...o,
      ingredienser: o.ingredienser.map((l) => ({ ...l, kandidater: [l.id, ...(l.erstatning || [])].flatMap(med) }))
    }));
  }

  const bruger = (opskrift, id) => opskrift.ingredienser.some((l) => !l.valgfri && kandidater(l).includes(id));

  const mangler = (opskrift, lager) =>
    opskrift.ingredienser.filter((l) => !l.valgfri && !vaelg(l, lager)).map((l) => l.id);

  const kanLaves = (opskrift, lager) => mangler(opskrift, lager).length === 0;
  const mulige = (opskrifter, lager) => opskrifter.filter((o) => kanLaves(o, lager));
  const manglerEn = (opskrifter, lager) =>
    opskrifter.map((o) => ({ opskrift: o, mangler: mangler(o, lager) })).filter((x) => x.mangler.length === 1);

  // Grundspiritus (gin, rom, bobler …) udledt af de nødvendige ingredienser.
  function spiritusGrupper(opskrift, ingredienser) {
    const grupper = opskrift.ingredienser
      .filter((l) => !l.valgfri)
      .map((l) => ingredienser[l.id] && ingredienser[l.id].gruppe)
      .filter(Boolean);
    return [...new Set(grupper)];
  }

  // Allergener for det, der faktisk bruges (inkl. erstatninger og valgfrie).
  function allergener(opskrift, ingredienser, lager) {
    const alle = opskrift.ingredienser.flatMap((l) => {
      const id = vaelg(l, lager) || (l.valgfri ? null : l.id);
      return (id && ingredienser[id] && ingredienser[id].allergener) || [];
    });
    return [...new Set(alle)];
  }

  // Søger i navn, ingredienser og mærker. Med lager tæller kun mærker, der er på bordet.
  function soeg(opskrifter, tekst, ingredienser, lager) {
    const q = tekst.trim().toLocaleLowerCase('da');
    if (!q) return opskrifter;
    return opskrifter.filter((o) =>
      [o.navn, ...o.ingredienser.flatMap((l) => [l.id,
        ...kandidater(l).filter((id) => !lager || paaLager(id, lager))])
        .map((id) => (ingredienser[id] || {}).navn || id)]
        .some((s) => s.toLocaleLowerCase('da').includes(q)));
  }

  // Point for ét ønske: 1 = passer helt, 0..1 = minder om, 0 = passer ikke.
  // Et nyt slags spørgsmål i quizzen kræver kun en ny linje her.
  const VURDERING = {
    smag: (oenske, o) => {
      if (o.smag.includes(oenske)) return 1;
      return o.smag.some((s) => (BESLAEGTEDE[oenske] || []).includes(s)) ? 0.4 : 0;
    },
    spiritus: (oenske, o, ingredienser) =>
      spiritusGrupper(o, ingredienser).some((g) => oenske.includes(g)) ? 1 : 0,
    styrke: (oenske, o) => {
      const afstand = Math.abs(STYRKER.indexOf(oenske) - STYRKER.indexOf(o.styrke));
      return afstand === 0 ? 1 : afstand === 1 ? 0.4 : 0;
    }
  };
  const VAEGT = { smag: 3, spiritus: 3, styrke: 2 };

  // Quiz: kun drinks, der kan laves. Alkohol/alkoholfri er et ufravigeligt krav,
  // resten giver point, så man også får drinks, der "minder om".
  function anbefal(opskrifter, svar, ingredienser, lager, antal = 6) {
    const krav = Object.assign({}, ...svar.map((s) => s.krav || {}));
    const oensker = svar.flatMap((s) => Object.entries(s.oensker || {}));
    return mulige(opskrifter, lager)
      .filter((o) => krav.alkohol === undefined || (o.styrke !== 'alkoholfri') === krav.alkohol)
      .map((o) => {
        let point = 0, max = 0, praecis = true;
        for (const [type, vaerdi] of oensker) {
          const v = VURDERING[type](vaerdi, o, ingredienser);
          point += v * VAEGT[type];
          max += VAEGT[type];
          if (v < 1) praecis = false;
        }
        return { opskrift: o, point: max ? point / max : 1, praecis };
      })
      .sort((a, b) => b.point - a.point || a.opskrift.svaerhed - b.opskrift.svaerhed
        || a.opskrift.navn.localeCompare(b.opskrift.navn, 'da'))
      .slice(0, antal);
  }

  return { paaLager, kandidater, vaelg, medVarianter, bruger, mangler, kanLaves, mulige, manglerEn, spiritusGrupper, allergener, soeg, anbefal, STYRKER };
})();
