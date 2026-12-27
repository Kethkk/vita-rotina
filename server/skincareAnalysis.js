export const ACTIVES_CATALOG = [
  // AHA
  { name: 'Ácido Glicólico', group: 'AHA', role: 'Esfoliação química e renovação celular' },
  { name: 'Ácido Lático', group: 'AHA', role: 'Esfoliação suave e hidratação' },
  { name: 'Ácido Mandélico', group: 'AHA', role: 'Esfoliação gentil para manchas e acne' },
  // BHA
  { name: 'Ácido Salicílico', group: 'BHA', role: 'Desobstrução de poros e controle de acne/oleosidade' },
  // PHA
  { name: 'Gluconolactona', group: 'PHA', role: 'Esfoliação ultrassuave para peles sensíveis' },
  // Retinoides
  { name: 'Retinol', group: 'Retinoide', role: 'Renovação celular, firmeza e linhas finas' },
  { name: 'Retinaldeído', group: 'Retinoide', role: 'Retinoide de ação rápida anti-idade e textura' },
  { name: 'Adapaleno', group: 'Retinoide', role: 'Tratamento de acne e textura' },
  { name: 'Tretinoína', group: 'Retinoide', role: 'Retinoide potente (uso dermatológico)' },
  { name: 'Bakuchiol', group: 'Alternativa Retinoide', role: 'Renovação suave alternativa ao retinol' },
  // Vitamina C & Antioxidantes
  { name: 'Vitamina C', group: 'Vitamina C', role: 'Antioxidante, viço e uniformização de tom' },
  { name: 'Ácido Ferúlico', group: 'Antioxidante', role: 'Potencializa e estabiliza antioxidantes' },
  { name: 'Vitamina E', group: 'Antioxidante', role: 'Proteção antioxidante e nutrição' },
  { name: 'Resveratrol', group: 'Antioxidante', role: 'Proteção contra radicais livres' },
  // Clareadores / Uniformizadores
  { name: 'Niacinamida', group: 'Niacinamida', role: 'Controle de oleosidade, poros, manchas e barreira' },
  { name: 'Ácido Tranexâmico', group: 'Clareador', role: 'Clareamento de manchas e melasma' },
  { name: 'Ácido Azelaico', group: 'Ácido Azelaico', role: 'Manchas, rosácea, vermelhidão e acne' },
  { name: 'Alfa-Arbutin', group: 'Clareador', role: 'Uniformização de manchas escuras' },
  { name: 'Ácido Kójico', group: 'Clareador', role: 'Clareador de hiperpigmentação' },
  // Hidratação & Barreira
  { name: 'Ácido Hialurônico', group: 'Hidratação', role: 'Hidratação profunda e preenchimento' },
  { name: 'Ceramidas', group: 'Barreira', role: 'Reparação da barreira cutânea' },
  { name: 'Pantenol (B5)', group: 'Barreira', role: 'Acalma e repara a pele' },
  { name: 'Centella Asiática (Cica)', group: 'Barreira', role: 'Calmante e reparadora' },
  { name: 'Esqualano', group: 'Hidratação', role: 'Emoliência leve sem pesar' },
  { name: 'Peptídeos', group: 'Firmeza', role: 'Sustentação e elasticidade' },
  // Antiacne específico
  { name: 'Peróxido de Benzoíla', group: 'Peróxido de Benzoíla', role: 'Ação antibacteriana contra acne' },
  { name: 'Zinco PCA', group: 'Controle Oleosidade', role: 'Regulação de sebo' },
  { name: 'Enxofre', group: 'Antiacne', role: 'Secativo e controle de oleosidade' },
];

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function inferActiveGroup(name, explicitGroup) {
  if (explicitGroup && explicitGroup !== 'Outro') return explicitGroup;
  const n = normalizeText(name);
  if (/glicolic|latic|mandelic|aha/.test(n)) return 'AHA';
  if (/salicilic|bha/.test(n)) return 'BHA';
  if (/gluconolacton|lactobionic|pha/.test(n)) return 'PHA';
  if (/retinol|retinal|adapalen|tretinoin|retinoic|vitamina a/.test(n)) return 'Retinoide';
  if (/bakuchiol/.test(n)) return 'Alternativa Retinoide';
  if (/vitamina c|ascorbic/.test(n)) return 'Vitamina C';
  if (/niacinamid|vitamina b3/.test(n)) return 'Niacinamida';
  if (/tranexamic|arbutin|kojic|thiamidol/.test(n)) return 'Clareador';
  if (/azelaic/.test(n)) return 'Ácido Azelaico';
  if (/benzoil/.test(n)) return 'Peróxido de Benzoíla';
  if (/hialuronic|esqualan|glicerin|ureia/.test(n)) return 'Hidratação';
  if (/ceramid|pantenol|b5|centella|cica|madecassosid|bisabolol/.test(n)) return 'Barreira';
  if (/ferulic|vitamina e|tocoferol|resveratrol/.test(n)) return 'Antioxidante';
  if (/peptid|colageno/.test(n)) return 'Firmeza';
  if (/zinco|enxofre/.test(n)) return 'Antiacne';
  return 'Outro';
}

function periodsOverlap(p1, p2) {
  if (p1 === 'ambos' || p2 === 'ambos') return true;
  return p1 === p2;
}

function sharedPeriodLabel(p1, p2) {
  if (p1 === 'ambos' && p2 === 'ambos') return 'Manhã e Noite';
  if (p1 === 'manha' || p2 === 'manha') return 'Manhã';
  return 'Noite';
}

const CONFLICT_RULES = [
  {
    a: 'Retinoide',
    b: 'AHA',
    severity: 'alta',
    title: 'Retinoide + Ácido Esfoliante (AHA)',
    advice: 'Usar juntos na mesma noite aumenta muito o risco de irritação, vermelhidão e descamação. Alterne os dias (ex: Retinoide 3x na semana e AHA 2x).',
  },
  {
    a: 'Retinoide',
    b: 'BHA',
    severity: 'alta',
    title: 'Retinoide + Ácido Salicílico (BHA)',
    advice: 'Combinação forte que pode sensibilizar a barreira da pele. Prefira alternar as noites ou usar o BHA pela manhã (com protetor solar) e o retinoide à noite.',
  },
  {
    a: 'Retinoide',
    b: 'Peróxido de Benzoíla',
    severity: 'alta',
    title: 'Retinoide + Peróxido de Benzoíla',
    advice: 'Além de irritar bastante, o peróxido de benzoíla pode oxidar e reduzir a eficácia do retinol. Separe em horários diferentes (manhã x noite) ou noites alternadas.',
  },
  {
    a: 'Retinoide',
    b: 'Vitamina C',
    severity: 'media',
    title: 'Retinoide + Vitamina C no mesmo horário',
    advice: 'Funcionam em pHs diferentes e juntos podem sensibilizar. A combinação clássica ideal é: Vitamina C pela manhã + Retinoide à noite.',
  },
  {
    a: 'Vitamina C',
    b: 'AHA',
    severity: 'media',
    title: 'Vitamina C + AHA no mesmo horário',
    advice: 'Dois ácidos juntos podem causar ardência ou vermelhidão. Use a Vitamina C pela manhã e deixe o AHA para a rotina da noite.',
  },
  {
    a: 'Vitamina C',
    b: 'BHA',
    severity: 'media',
    title: 'Vitamina C + Ácido Salicílico (BHA)',
    advice: 'Pode sensibilizar peles reativas se aplicado em camadas no mesmo turno. Se sentir ardência, use Vitamina C de manhã e BHA à noite.',
  },
  {
    a: 'Vitamina C',
    b: 'Peróxido de Benzoíla',
    severity: 'alta',
    title: 'Vitamina C + Peróxido de Benzoíla',
    advice: 'O peróxido de benzoíla oxida a Vitamina C rapidamente, anulando o efeito antioxidante. Nunca aplique no mesmo horário.',
  },
  {
    a: 'AHA',
    b: 'BHA',
    severity: 'media',
    title: 'Dois ácidos esfoliantes separados (AHA + BHA)',
    advice: 'Aplicar dois produtos esfoliantes diferentes na mesma etapa pode causar esfoliação excessiva. Alterne os dias para manter a barreira saudável.',
  },
];

const SYNERGY_RULES = [
  {
    a: 'Vitamina C',
    b: 'Antioxidante',
    title: 'Vitamina C + Antioxidantes (ex: Ferúlico / Vitamina E)',
    note: 'Excelente dupla! Potencializa a proteção contra radicais livres e estabilidade da Vitamina C.',
  },
  {
    a: 'Retinoide',
    b: 'Barreira',
    title: 'Retinoide + Reparadores de Barreira (Ceramidas / Pantenol / Cica)',
    note: 'Combinação perfeita! Os ativos de barreira reduzem ressecamento e irritação causados pelo retinoide.',
  },
  {
    a: 'Niacinamida',
    b: 'BHA',
    title: 'Niacinamida + Ácido Salicílico (BHA)',
    note: 'Ótima sinergia para controle de oleosidade, poros dilatados e prevenção de acne sem agredir.',
  },
  {
    a: 'Niacinamida',
    b: 'Clareador',
    title: 'Niacinamida + Clareadores (Tranexâmico / Arbutin)',
    note: 'Atuam em etapas diferentes da pigmentação, potencializando o clareamento de manchas de forma suave.',
  },
  {
    a: 'Hidratação',
    b: 'Barreira',
    title: 'Hidratação (Hialurônico) + Barreira (Ceramidas / Pantenol)',
    note: 'Atrai água para a pele e sela a hidratação — base ideal para qualquer rotina.',
  },
];

export function analyzeSkincareActives(products) {
  const enriched = products.map((p) => {
    const rawActives = Array.isArray(p.actives) ? p.actives : [];
    const actives = rawActives
      .filter((a) => a && String(a.name || '').trim())
      .map((a) => ({
        name: String(a.name).trim(),
        concentration: String(a.concentration || '').trim(),
        group: inferActiveGroup(a.name, a.group),
      }));
    return { ...p, actives };
  });

  // 1. Conflicts between products overlapping in time period
  const conflicts = [];
  const conflictKeys = new Set();

  for (let i = 0; i < enriched.length; i++) {
    for (let j = i + 1; j < enriched.length; j++) {
      const p1 = enriched[i];
      const p2 = enriched[j];
      if (!periodsOverlap(p1.routine_period, p2.routine_period)) continue;

      for (const a1 of p1.actives) {
        for (const a2 of p2.actives) {
          for (const rule of CONFLICT_RULES) {
            const match =
              (a1.group === rule.a && a2.group === rule.b) ||
              (a1.group === rule.b && a2.group === rule.a);
            if (!match) continue;
            const key = `${rule.title}:${Math.min(p1.id, p2.id)}:${Math.max(p1.id, p2.id)}`;
            if (conflictKeys.has(key)) continue;
            conflictKeys.add(key);
            conflicts.push({
              severity: rule.severity,
              title: rule.title,
              period: sharedPeriodLabel(p1.routine_period, p2.routine_period),
              products: [
                { id: p1.id, name: p1.name, active: a1.name },
                { id: p2.id, name: p2.name, active: a2.name },
              ],
              advice: rule.advice,
            });
          }
        }
      }
    }
  }

  // Morning photosensitivity warning (Retinoide or AHA used in morning)
  for (const p of enriched) {
    if (p.routine_period === 'manha' || p.routine_period === 'ambos') {
      const photoActive = p.actives.find((a) => a.group === 'Retinoide' || a.group === 'AHA');
      if (photoActive) {
        conflicts.push({
          severity: 'media',
          title: `${photoActive.name} na rotina da manhã`,
          period: 'Manhã',
          products: [{ id: p.id, name: p.name, active: photoActive.name }],
          advice: `${photoActive.name} aumenta a sensibilidade ao sol (e retinoides se degradam na luz). Prefira mudar "${p.name}" apenas para a rotina da noite e capriche no protetor solar de manhã.`,
        });
      }
    }
  }

  // 2. Redundancies / Very similar products (possible discard or pause)
  const redundancies = [];
  const byActiveName = new Map();
  const byPotentGroup = new Map();
  const POTENT_GROUPS = new Set(['AHA', 'BHA', 'Retinoide', 'Vitamina C', 'Clareador', 'Niacinamida', 'Hidratação']);

  for (const p of enriched) {
    const seenInProductName = new Set();
    const seenInProductGroup = new Set();

    for (const a of p.actives) {
      const norm = normalizeText(a.name);
      if (!seenInProductName.has(norm)) {
        seenInProductName.add(norm);
        if (!byActiveName.has(norm)) byActiveName.set(norm, { label: a.name, group: a.group, items: [] });
        byActiveName.get(norm).items.push({
          id: p.id,
          name: p.name,
          brand: p.brand,
          price: p.price,
          period: p.routine_period,
          concentration: a.concentration,
          expiration_date: p.expiration_date,
        });
      }
      if (POTENT_GROUPS.has(a.group) && !seenInProductGroup.has(a.group)) {
        seenInProductGroup.add(a.group);
        if (!byPotentGroup.has(a.group)) byPotentGroup.set(a.group, []);
        byPotentGroup.get(a.group).push({
          id: p.id,
          name: p.name,
          brand: p.brand,
          price: p.price,
          period: p.routine_period,
          active: a.name,
          concentration: a.concentration,
          expiration_date: p.expiration_date,
        });
      }
    }
  }

  const coveredPairs = new Set();
  for (const [, entry] of byActiveName.entries()) {
    if (entry.items.length >= 2) {
      const idsKey = entry.items.map((x) => x.id).sort().join(',');
      coveredPairs.add(`${entry.group}:${idsKey}`);
      redundancies.push({
        type: 'mesmo_ativo',
        title: `Mesmo ativo em ${entry.items.length} produtos: ${entry.label}`,
        group: entry.group,
        products: entry.items,
        recommendation:
          entry.group === 'Hidratação' || entry.group === 'Barreira'
            ? `Você tem ${entry.items.length} produtos com ${entry.label}. Como é hidratante/calmante não faz mal usar junto, mas se quiser enxugar gastos pode terminar um antes de recomprar o outro.`
            : `Produtos muito próximos usando ${entry.label}! Usar em excesso aumenta custo e risco de irritação sem dobrar o resultado. Considere manter o de melhor custo-benefício (ou o que vence primeiro) e pausar/descartar o outro na próxima compra.`,
      });
    }
  }

  for (const [group, items] of byPotentGroup.entries()) {
    if (items.length >= 2) {
      const idsKey = items.map((x) => x.id).sort().join(',');
      if (coveredPairs.has(`${group}:${idsKey}`)) continue;
      if (group === 'Hidratação' || group === 'Barreira') continue;
      redundancies.push({
        type: 'mesma_familia',
        title: `Produtos muito parecidos (${group})`,
        group,
        products: items,
        recommendation: `Esses produtos cumprem funções muito próximas na família ${group} (${items.map((x) => x.active).join(' e ')}). Você pode alternar os dias até acabar ou escolher apenas um para manter na rotina.`,
      });
    }
  }

  // 3. Great synergies present
  const synergies = [];
  const presentGroups = new Set();
  for (const p of enriched) {
    for (const a of p.actives) presentGroups.add(a.group);
  }
  const hasSunscreen = enriched.some((p) => normalizeText(p.category).includes('protetor'));
  if (presentGroups.has('Vitamina C') && hasSunscreen) {
    synergies.push({
      title: 'Vitamina C + Protetor Solar pela manhã',
      note: 'Dupla ouro! A Vitamina C potencializa a fotoproteção do protetor solar contra manchas e fotoenvelhecimento.',
    });
  }
  for (const rule of SYNERGY_RULES) {
    if (presentGroups.has(rule.a) && presentGroups.has(rule.b)) {
      synergies.push({ title: rule.title, note: rule.note });
    }
  }

  // 4. Summary of all actives currently used
  const activeSummaryMap = new Map();
  for (const p of enriched) {
    for (const a of p.actives) {
      const norm = normalizeText(a.name);
      if (!activeSummaryMap.has(norm)) {
        activeSummaryMap.set(norm, { name: a.name, group: a.group, products: [] });
      }
      activeSummaryMap.get(norm).products.push({
        id: p.id,
        name: p.name,
        period: p.routine_period,
        concentration: a.concentration,
      });
    }
  }

  return {
    total_products: enriched.length,
    products_with_actives: enriched.filter((p) => p.actives.length > 0).length,
    conflicts,
    redundancies,
    synergies,
    actives_in_use: [...activeSummaryMap.values()].sort((a, b) => b.products.length - a.products.length),
  };
}
