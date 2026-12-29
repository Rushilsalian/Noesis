/**
 * Strategies that need no understanding must not win (master plan, C1 and C3). `it.fails` marks the
 * ones that still do; when a phase fixes one, the test starts passing and the marker must go.
 */
import { describe, expect, it } from 'vitest';
import { initDefender, MODULES, placeModule, slotsFor, startWave, stepDefender, wavesFor, type ModuleId } from './embed/defender';
import { EMBED_DATASETS } from './embed/datasets';
import { LINEAGE_DATASETS } from './lineage/datasets';
import { indexGraph } from './lineage/graph';
import { makeSpillConfig, simulate } from './lineage/spill';

const STILL_WINNABLE = new Set(['kirana-mart', 'citycare-billing', 'clinicflow', 'schooldesk', 'shiplog']);
const known = (slug: string) => (STILL_WINNABLE.has(slug) ? it.fails : it);

describe('lineage: shield only the reports, ignore the map', () => {
  for (const d of LINEAGE_DATASETS) {
    known(d.slug)(`${d.slug} is not contained`, () => {
      const cfg = makeSpillConfig(indexGraph(d.nodes, d.edges), d.edges, d.spill.source, d.spill.slack);
      const result = simulate(cfg, [...cfg.outputs].slice(0, cfg.budget));
      expect(result.safe).toBeLessThan(result.total);
    });
  }
});

describe('embed: install whatever the card labels say', () => {
  for (const d of EMBED_DATASETS) {
    known(d.slug)(`${d.slug} is not won`, () => {
      const waves = wavesFor(d.difficulty);
      let s = initDefender(slotsFor(d.difficulty), 3);
      for (const wave of waves) {
        const counters = wave.enemies.map((e) => Object.keys(MODULES).find((id) => MODULES[id as ModuleId].blocks === e) as ModuleId);
        s = { ...s, slots: s.slots.map(() => null) };
        if (counters.length) ['tenant-filter' as const, ...counters].forEach((m, i) => (s = placeModule(s, i, m)));
        s = startWave(s, wave, [1000], 3);
        while (s.phase === 'live') s = stepDefender(s, 0.05, waves.length);
      }
      expect(s.phase).not.toBe('won');
    });
  }
});
