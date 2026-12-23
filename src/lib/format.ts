export type SkillTone = 'steel' | 'ember' | 'sage' | 'brass' | 'neutral';

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

const TONE_BY_SKILL: Record<string, SkillTone> = {
  'sem teste': 'neutral',
  'acao livre': 'neutral',
  livre: 'neutral',
  percepcao: 'steel',
  investigacao: 'steel',
  intuicao: 'steel',
  sobrevivencia: 'steel',
  persuasao: 'ember',
  intimidacao: 'ember',
  enganacao: 'ember',
  atuacao: 'ember',
  atletismo: 'sage',
  acrobacia: 'sage',
  furtividade: 'sage',
  prestidigitacao: 'sage',
  pontaria: 'sage',
  arcanismo: 'brass',
  religiao: 'brass',
  natureza: 'brass',
  medicina: 'brass',
  historia: 'brass',
  oficio: 'brass',
};

/** Categorias visuais das perícias: cor é reforço, nunca o único sinal (sempre há o rótulo). */
export function skillTone(label: string): SkillTone {
  return TONE_BY_SKILL[normalize(label)] ?? 'brass';
}

export function formatLatency(milliseconds: number): string {
  const safe = Math.max(0, Math.round(milliseconds));
  if (safe < 1000) {
    return `${safe} ms`;
  }
  return `${(safe / 1000).toFixed(1).replace('.', ',')} s`;
}

export function modelsEqual(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
