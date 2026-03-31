import { ENVELOPE_DEFAULTS_BY_PERIOD } from '../data/envelope-defaults.js';

export function applyConstructionDefaults(site) {
  const period = site.identity.constructionPeriod;
  const defaults = ENVELOPE_DEFAULTS_BY_PERIOD[period];
  if (!defaults) return site;

  if (site.currentState.envelopeSource === 'manual' || site.currentState.envelopeSource === 'audited') {
    return site;
  }

  return {
    ...site,
    currentState: {
      ...site.currentState,
      envelopeSource: 'period_default',
      envelope: { ...defaults }
    }
  };
}

export function computeEnvelopeWeaknessFactor(site) {
  const env = site.currentState.envelope;
  if (!env) return 1;

  let factor = 1;
  if (env.wallR < 1) factor += 0.12;
  else if (env.wallR < 2) factor += 0.06;
  if (env.roofR < 2) factor += 0.14;
  else if (env.roofR < 4) factor += 0.08;
  if (env.floorR < 1) factor += 0.05;
  if (env.windowUw > 3.5) factor += 0.10;
  else if (env.windowUw > 2.2) factor += 0.05;
  if (env.infiltrationLevel === 'very_high') factor += 0.08;
  if (env.infiltrationLevel === 'high') factor += 0.05;
  return factor;
}
