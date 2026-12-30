// Al læsning/skrivning af gemte data. JSON-filerne ændres aldrig.
const Store = (() => {
  const NOEGLE = 'bartender.v1';
  const tom = () => ({ lager: {}, egneIngredienser: [], egneOpskrifter: [], indstillinger: {} });
  let data = tom();
  let fejl = null;

  function hent() {
    data = tom();
    fejl = null;
    let raa = null;
    try {
      raa = localStorage.getItem(NOEGLE);
      if (raa) {
        const gemt = JSON.parse(raa);
        data = { ...data, ...gemt, indstillinger: { ...data.indstillinger, ...gemt.indstillinger } };
      }
    } catch (e) {
      fejl = 'Gemte data kunne ikke læses: ' + e.message;
      // Bevar en kopi, så intet går tabt, når der gemmes igen.
      try { if (raa) localStorage.setItem(NOEGLE + '.defekt', raa); } catch (_) { /* fuldt lager */ }
    }
  }

  function gem() {
    try {
      localStorage.setItem(NOEGLE, JSON.stringify(data));
      fejl = null;
    } catch (e) {
      fejl = 'Ændringen blev IKKE gemt: ' + e.message;
    }
    return !fejl;
  }

  function saetStatus(id, status) {
    hent(); // tag højde for ændringer fra en anden fane
    data.lager[id] = status;
    return gem();
  }

  // Sætter hele lageret på én gang (bruges af "Alt er på lager", "Tøm alt" og Fortryd).
  function saetLager(lager) {
    hent();
    data.lager = { ...lager };
    return gem();
  }

  function gemIngrediens(ing) {
    hent();
    data.egneIngredienser = [...data.egneIngredienser.filter((i) => i.id !== ing.id), ing];
    return gem();
  }

  function fjernIngrediens(id) {
    hent();
    data.egneIngredienser = data.egneIngredienser.filter((i) => i.id !== id);
    delete data.lager[id];
    return gem();
  }

  function saetIndstilling(navn, vaerdi) {
    hent();
    data.indstillinger[navn] = vaerdi;
    return gem();
  }

  // Startdata med de gemte egne poster lagt ovenpå (samme id vinder).
  const flet = (start, egne) => Object.values(Object.fromEntries([...start, ...egne].map((x) => [x.id, x])));

  hent();
  return {
    hent,
    saetStatus,
    saetLager,
    saetIndstilling,
    indstilling: (navn) => data.indstillinger[navn],
    gemIngrediens,
    fjernIngrediens,
    flet,
    status: (id) => data.lager[id] || 'tom',
    lager: () => data.lager,
    egneIngredienser: () => data.egneIngredienser,
    egneOpskrifter: () => data.egneOpskrifter,
    fejl: () => fejl
  };
})();
