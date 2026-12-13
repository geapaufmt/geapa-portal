/**
 * Formatação canônica e centralizada de nomes de exibição e códigos institucionais GEAPA.
 * Presentation only: nunca altera dados formais nem cria autoridade de identificação por nome.
 */
const CODE_RE = /^GEAPA-(?!000000$)([0-9]{6})$/i;
const PARTICLES = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'd', 'del', 'della', 'di', 'du', 'van', 'von', 'la', 'las', 'los']);
const COMPOUND_PREFIXES = new Set([
  'sao', 'santa', 'santo', 'espirito', 'monte', 'castelo', 'vila',
  'boa', 'belo', 'rio', 'mato', 'porto', 'campo', 'ponta', 'nova', 'novo'
]);
const SUFFIXES = new Set([
  'filho',
  'filha',
  'junior',
  'júnior',
  'neto',
  'neta',
  'sobrinho',
  'sobrinha',
  'segundo',
  'terceiro'
]);

function collapse(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ');
}

export function composeFullName(givenNames: unknown, familyNames?: unknown): string {
  const given = collapse(givenNames);
  const family = collapse(familyNames);
  if (!given) return family;
  return family ? `${given} ${family}` : given;
}

function fold(raw: string): string {
  return collapse(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

export function formatInstitutionalCode(raw: unknown): string | null {
  const s = collapse(raw).toUpperCase();
  const m = CODE_RE.exec(s);
  return m ? 'GEAPA-' + m[1] : null;
}

export function parseNameTokens(fullName: unknown): string[] {
  const s = collapse(fullName);
  return s ? s.split(' ').filter(Boolean) : [];
}

function principalSurnameTokens(familyTokens: string[]): string[] {
  if (!familyTokens.length) return [];
  if (familyTokens.length === 1) return [familyTokens[0]!];
  const lastIdx = familyTokens.length - 1;
  const lastFold = fold(familyTokens[lastIdx]!);
  if (SUFFIXES.has(lastFold)) {
    let base = lastIdx - 1;
    while (base > 0 && PARTICLES.has(fold(familyTokens[base]!))) base--;
    if (base > 0 && COMPOUND_PREFIXES.has(fold(familyTokens[base - 1]!)) && fold(familyTokens[base - 1]!) !== fold(familyTokens[base]!)) {
      return [...familyTokens.slice(base - 1, base + 1), familyTokens[lastIdx]!];
    }
    return [familyTokens[base]!, familyTokens[lastIdx]!];
  }
  const prevFold = fold(familyTokens[lastIdx - 1]!);
  if (COMPOUND_PREFIXES.has(prevFold) && prevFold !== lastFold) {
    return [familyTokens[lastIdx - 1]!, familyTokens[lastIdx]!];
  }
  return [familyTokens[lastIdx]!];
}

function tailIndices(tokens: string[]): number[] {
  if (!tokens.length) return [];
  const lastIdx = tokens.length - 1;
  const lastFold = fold(tokens[lastIdx]!);
  if (tokens.length >= 2 && SUFFIXES.has(lastFold)) {
    let base = lastIdx - 1;
    while (base > 1 && PARTICLES.has(fold(tokens[base]!))) base--;
    if (base > 0) {
      if (base > 1 && COMPOUND_PREFIXES.has(fold(tokens[base - 1]!)) && fold(tokens[base - 1]!) !== fold(tokens[base]!)) {
        return [base - 1, base, lastIdx];
      }
      return [base, lastIdx];
    }
  }
  if (tokens.length >= 2) {
    const prevFold = fold(tokens[lastIdx - 1]!);
    if (COMPOUND_PREFIXES.has(prevFold) && prevFold !== lastFold) {
      return [lastIdx - 1, lastIdx];
    }
  }
  return [lastIdx];
}

export function greetingName(fullName: unknown, preferredName?: unknown): string {
  if (fullName && typeof fullName === 'object') {
    const o = fullName as Record<string, unknown>;
    if (collapse(o.greetingName)) return collapse(o.greetingName);
    const socialFirst = parseNameTokens(o.socialName)[0];
    if (socialFirst) return socialFirst;
    const nick = collapse(o.nickname);
    if (nick) return nick;
    const pref = collapse(o.preferredName);
    if (pref) return pref;
    const givenFirst = parseNameTokens(o.givenNames)[0];
    if (givenFirst) return givenFirst;
    return parseNameTokens(o.fullName ?? o.displayName)[0] || '';
  }
  const pref = collapse(preferredName);
  if (pref) return pref;
  const tokens = parseNameTokens(fullName);
  return tokens[0] || '';
}

export function everydayName(person: NameItem | string | null | undefined, preferredName?: unknown): string {
  if (!person || typeof person !== 'object') return shortName(person, preferredName);
  const direct = collapse(person.everydayName);
  if (direct) return direct;
  const socialTokens = parseNameTokens(person.socialName);
  if (socialTokens.length) {
    if (socialTokens.length === 1) return socialTokens[0]!;
    return [socialTokens[0]!, ...tailIndices(socialTokens).map((i) => socialTokens[i]!)].join(' ');
  }
  const nick = collapse(person.nickname);
  if (nick) return nick;
  const pref = collapse(person.preferredName ?? preferredName);
  const full = composeFullName(person.givenNames, person.familyNames) || collapse(person.fullName ?? person.name);
  if (pref) return shortName(full, pref);
  const givenToks = parseNameTokens(person.givenNames);
  const famToks = parseNameTokens(person.familyNames);
  if (givenToks.length) {
    if (!famToks.length) return collapse(person.givenNames);
    const tail = principalSurnameTokens(famToks);
    return [givenToks[0]!, ...tail].join(' ');
  }
  return shortName(full);
}

export function shortName(fullName: unknown, preferredName?: unknown): string {
  if (fullName && typeof fullName === 'object') return everydayName(fullName as NameItem, preferredName);
  const full = collapse(fullName);
  const pref = collapse(preferredName);
  const tokens = parseNameTokens(full);

  if (pref) {
    const prefTokens = parseNameTokens(pref);
    if (prefTokens.length >= 2) return pref;
    if (!tokens.length) return pref;
    const tail = tailIndices(tokens);
    const tailWords = tail.map((i) => tokens[i]!).filter((w) => fold(w) !== fold(pref));
    return tailWords.length ? `${pref} ${tailWords.join(' ')}` : pref;
  }

  if (!tokens.length) return '';
  if (tokens.length === 1) return tokens[0]!;

  const tail = tailIndices(tokens);
  if (tail[0] === 0) return tokens.join(' ');
  const out = [tokens[0]!];
  for (const idx of tail) {
    if (idx > 0) out.push(tokens[idx]!);
  }
  return out.join(' ');
}

export type NameItem = {
  id?: string | null;
  name?: string | null;
  fullName?: string | null;
  givenNames?: string | null;
  familyNames?: string | null;
  nickname?: string | null;
  socialName?: string | null;
  preferredName?: string | null;
  everydayName?: string | null;
  greetingName?: string | null;
  institutionalCode?: string | null;
};

function expandWithMiddleCount(tokens: string[], tail: number[], middleCount: number, firstOverride?: string): string {
  if (!tokens.length) return firstOverride || '';
  const tailStart = tail[0] ?? tokens.length - 1;
  const nonParticleMiddles: number[] = [];
  for (let i = 1; i < tailStart; i++) {
    if (!PARTICLES.has(fold(tokens[i]!))) nonParticleMiddles.push(i);
  }
  const chosenSet = new Set<number>([0, ...tail]);
  const take = Math.min(middleCount, nonParticleMiddles.length);
  for (let i = nonParticleMiddles.length - take; i < nonParticleMiddles.length; i++) {
    if (i >= 0) {
      const idx = nonParticleMiddles[i]!;
      chosenSet.add(idx);
      if (idx - 1 > 0 && PARTICLES.has(fold(tokens[idx - 1]!))) chosenSet.add(idx - 1);
    }
  }
  if (tailStart - 1 > 0 && middleCount > 0 && PARTICLES.has(fold(tokens[tailStart - 1]!))) {
    chosenSet.add(tailStart - 1);
  }
  if (firstOverride) {
    const rest = [...chosenSet].filter((i) => i > 0).sort((a, b) => a - b).map((i) => tokens[i]!);
    return rest.length ? `${firstOverride} ${rest.join(' ')}` : firstOverride;
  }
  return [...chosenSet].sort((a, b) => a - b).map((i) => tokens[i]!).join(' ');
}

export function disambiguateShortNames<T extends NameItem>(
  items: readonly T[],
  options: { admin?: boolean; allowTechnicalIdFallback?: boolean } = {}
): string[] {
  const admin = options.admin === true;
  const allowTech = options.allowTechnicalIdFallback === true;

  const states = items.map((item, idx) => {
    const full = composeFullName(item.givenNames, item.familyNames) || collapse(item.fullName ?? item.name);
    const tokens = parseNameTokens(full);
    const tail = tailIndices(tokens);
    const nick = collapse(item.nickname);
    const pref = collapse(item.preferredName);
    const prefTokens = parseNameTokens(nick || pref);
    const singlePref = prefTokens.length === 1 ? (nick || pref) : undefined;
    return {
      key: collapse(item.id) || '__row_' + idx,
      tokens,
      tail,
      full,
      singlePref,
      code: formatInstitutionalCode(item.institutionalCode),
      id: collapse(item.id),
      middleCount: 0,
      label: everydayName(item),
      exhausted: false
    };
  });

  const nonParticleCapacity = (s: (typeof states)[number]) => {
    const tailStart = s.tail[0] ?? s.tokens.length - 1;
    let count = 0;
    for (let i = 1; i < tailStart; i++) {
      if (!PARTICLES.has(fold(s.tokens[i]!))) count++;
    }
    return count;
  };

  for (let round = 0; round < 10; round++) {
    const groups = new Map<string, Set<string>>();
    for (const s of states) {
      const fk = fold(s.label);
      if (!fk) continue;
      if (!groups.has(fk)) groups.set(fk, new Set());
      groups.get(fk)!.add(s.key);
    }

    let changed = false;
    for (const s of states) {
      const fk = fold(s.label);
      if (!fk || (groups.get(fk)?.size || 0) <= 1) continue;
      const cap = nonParticleCapacity(s);
      if (s.middleCount < cap) {
        s.middleCount++;
        s.label = expandWithMiddleCount(s.tokens, s.tail, s.middleCount, s.singlePref);
        changed = true;
      } else if (!s.exhausted) {
        s.exhausted = true;
        if (s.full && fold(s.label) !== fold(s.full)) {
          s.label = s.full;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // Final pass: if distinct people STILL collide after full expansion, append institutionalCode (or ID in admin when transitioning)
  const finalGroups = new Map<string, Set<string>>();
  for (const s of states) {
    const fk = fold(s.label);
    if (!fk) continue;
    if (!finalGroups.has(fk)) finalGroups.set(fk, new Set());
    finalGroups.get(fk)!.add(s.key);
  }

  return states.map((s) => {
    const fk = fold(s.label);
    if (fk && (finalGroups.get(fk)?.size || 0) > 1) {
      if (s.code) return `${s.label} · ${s.code}`;
      if ((admin || allowTech) && s.id) return `${s.label} · ${s.id}`;
    }
    return s.label;
  });
}

export function adminOptionLabel(fullName: unknown, institutionalCode?: unknown): string {
  const name = collapse(fullName) || 'Pessoa não identificada';
  const code = formatInstitutionalCode(institutionalCode);
  return code ? `${name} · ${code}` : name;
}

export function disambiguateAdminOptions(items: readonly NameItem[]): string[] {
  const base = items.map((item, idx) => ({
    key: collapse(item.id) || '__row_' + idx,
    id: collapse(item.id),
    label: adminOptionLabel(item.name, item.institutionalCode)
  }));
  const groups = new Map<string, Set<string>>();
  for (const row of base) {
    const fk = fold(row.label);
    if (!groups.has(fk)) groups.set(fk, new Set());
    groups.get(fk)!.add(row.key);
  }
  return base.map((row) => {
    const fk = fold(row.label);
    if ((groups.get(fk)?.size || 0) > 1 && row.id) {
      return `${row.label} · ${row.id}`;
    }
    return row.label;
  });
}
