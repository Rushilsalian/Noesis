import { describe, expect, it } from 'vitest';
import { ENEMIES, initDefender, MODULES, placeModule, slotsFor, startWave, stepDefender, wavesFor } from './embed/defender';
import { EMBED_DATASETS } from './embed/datasets';
import { formatInr, groupIndian } from './embed/format';
import { starsFor } from './game/scoring';
import { downstream, indexGraph, layoutGraph, pathBetween, upstream } from './lineage/graph';
import { LINEAGE_DATASETS } from './lineage/datasets';
import { flowEdges, initSpill, makeSpillConfig, minVertexCut, outputsFrom, simulate, stepSpill, toggleShield } from './lineage/spill';

describe('lineage datasets', () => {
  for (const d of LINEAGE_DATASETS) {
    describe(d.slug, () => {
      const index = indexGraph(d.nodes, d.edges);

      it('has unique node ids and edges between known nodes', () => {
        expect(new Set(d.nodes.map((n) => n.id)).size).toBe(d.nodes.length);
        for (const e of d.edges) {
          expect(index.nodes.has(e.from), e.from).toBe(true);
          expect(index.nodes.has(e.to), e.to).toBe(true);
        }
      });

      it('is acyclic and lays out without overlap', () => {
        for (const n of d.nodes) expect(downstream(index, n.id).has(n.id), n.id).toBe(false);
        const { nodes } = layoutGraph(index);
        expect(new Set(nodes.map((n) => `${n.x},${n.y}`)).size).toBe(nodes.length);
      });

      it('has a winnable spill: the minimum cut contains it with the given budget', () => {
        const cfg = makeSpillConfig(index, d.edges, d.spill.source, d.spill.slack);
        expect(cfg.outputs.size).toBeGreaterThan(1);
        expect(cfg.budget).toBeGreaterThan(0);
        // No shields: every report is corrupted.
        expect(simulate(cfg, []).safe).toBe(0);
        // Shielding every output directly always works when the budget allows it.
        const roomy = makeSpillConfig(index, d.edges, d.spill.source, 50);
        expect(simulate(roomy, [...roomy.outputs]).safe).toBe(roomy.outputs.size);
      });

      it('has a hunt whose culprit is upstream of the broken report, with a fixable rule', () => {
        expect(upstream(index, d.hunt.start).has(d.hunt.culprit)).toBe(true);
        expect(pathBetween(index, d.hunt.culprit, d.hunt.start).length).toBeGreaterThan(1);
        expect(index.nodes.get(d.hunt.culprit)?.rules?.length).toBeGreaterThan(0);
        expect(d.hunt.rule.options).toContain(d.hunt.rule.correct);
        expect(d.hunt.rule.template).toContain('___');
        const wrong = d.hunt.rule.options.filter((o) => o !== d.hunt.rule.correct);
        expect(Object.keys(d.hunt.rule.reasons).sort()).toEqual(wrong.sort());
      });
    });
  }

  it('computes impact, paths, outputs and the minimum cut on Kirana Mart', () => {
    const d = LINEAGE_DATASETS[0]!;
    const index = indexGraph(d.nodes, d.edges);
    expect([...downstream(index, 'dbo.Sales')].sort()).toEqual(
      ['dbo.vw_ProductMargin', 'rpt.DailyRevenue', 'rpt.usp_BuildDailyRevenue', 'rpt.usp_EmailDailyDigest', 'rpt.vw_RegionRevenue'].sort(),
    );
    expect(upstream(index, 'dbo.Sales').has('dbo.Stores')).toBe(false); // foreign keys carry no data
    expect(pathBetween(index, 'dbo.Sales', 'rpt.vw_RegionRevenue')).toEqual([
      'dbo.Sales',
      'rpt.usp_BuildDailyRevenue',
      'rpt.DailyRevenue',
      'rpt.vw_RegionRevenue',
    ]);
    const outputs = outputsFrom(index, 'dbo.Sales');
    expect([...outputs].sort()).toEqual(['dbo.vw_ProductMargin', 'rpt.usp_EmailDailyDigest', 'rpt.vw_RegionRevenue']);
    expect(minVertexCut(flowEdges(d.edges), 'dbo.Sales', outputs)).toBe(2);
    const cfg = makeSpillConfig(index, d.edges, 'dbo.Sales', 0);
    expect(simulate(cfg, ['rpt.usp_BuildDailyRevenue', 'dbo.vw_ProductMargin'])).toMatchObject({ safe: 3, total: 3 });
    expect(simulate(cfg, ['rpt.vw_RegionRevenue']).safe).toBe(1);
  });

  it('enforces shield rules', () => {
    const d = LINEAGE_DATASETS[0]!;
    const index = indexGraph(d.nodes, d.edges);
    const cfg = makeSpillConfig(index, d.edges, 'dbo.Sales', 0);
    let s = initSpill(1);
    s = toggleShield(s, cfg, 'dbo.Sales');
    expect(Object.keys(s.shielded)).toHaveLength(0); // never the source
    s = toggleShield(s, cfg, 'rpt.DailyRevenue');
    s = toggleShield(s, cfg, 'dbo.vw_ProductMargin');
    s = toggleShield(s, cfg, 'rpt.vw_RegionRevenue');
    expect(Object.keys(s.shielded)).toHaveLength(2); // budget
    s = toggleShield(s, cfg, 'rpt.DailyRevenue');
    expect(Object.keys(s.shielded)).toHaveLength(1); // removable during prep
    for (let i = 0; i < 40; i++) s = stepSpill(s, cfg, 0.05, () => 1);
    expect(s.phase).toBe('live');
    s = toggleShield(s, cfg, 'dbo.vw_ProductMargin');
    expect(s.shielded['dbo.vw_ProductMargin']).toBe(true); // locked once live
  });
});

describe('tenant defender', () => {
  for (const d of EMBED_DATASETS) {
    it(`${d.slug} waves are winnable with the gateway slots`, () => {
      const waves = wavesFor(d.difficulty);
      const slots = slotsFor(d.difficulty);
      expect(waves[0]?.enemies).toEqual([]);
      for (const w of waves) {
        // Every enemy in a wave has a counter, and filter + counters fit the slots.
        for (const e of w.enemies) expect(Object.values(MODULES).some((m) => m.blocks === e), e).toBe(true);
        expect(w.enemies.length + 1).toBeLessThanOrEqual(slots);
      }
      expect(d.tenants.length).toBeGreaterThanOrEqual(3);
    });
  }

  it('leaks without a tenant filter and blocks attacks with the right module', () => {
    const waves = wavesFor('Easy');
    let s = initDefender(3, 3);
    s = startWave(s, waves[0]!, [1000], 3);
    let flip = 0;
    for (let i = 0; i < 2000 && s.phase === 'live'; i++) s = stepDefender(s, 0.05, waves.length, () => ((flip = (flip + 1) % 3), flip / 3));
    expect(s.phase).toBe('between');
    expect(s.leaks).toBeGreaterThan(0);

    s = placeModule(s, 0, 'tenant-filter');
    s = placeModule(s, 1, 'signed-token');
    const leaksBefore = s.leaks;
    s = startWave(s, waves[1]!, [1000], 3);
    for (let i = 0; i < 2000 && s.phase === 'live'; i++) s = stepDefender(s, 0.05, waves.length);
    expect(s.leaks).toBe(leaksBefore);
    expect(s.hits).toBe(0);
    expect(s.blocked).toBe(waves[1]!.perEnemy);
  });

  it('moves a module instead of duplicating it', () => {
    let s = initDefender(3, 3);
    s = placeModule(s, 0, 'origins');
    s = placeModule(s, 2, 'origins');
    expect(s.slots).toEqual([null, null, 'origins']);
    expect(ENEMIES.tamper.damage).toBeGreaterThan(0);
  });
});

describe('formatInr', () => {
  it('groups in the Indian system', () => {
    expect(groupIndian(18_450_000)).toBe('1,84,50,000');
    expect(groupIndian(999)).toBe('999');
  });
  it('uses lakh and crore', () => {
    expect(formatInr(18_450_000)).toBe('₹1.85 Cr');
    expect(formatInr(4_725_000)).toBe('₹47.25 L');
    expect(formatInr(74_000)).toBe('₹74,000');
    expect(formatInr(10_000_000)).toBe('₹1 Cr');
  });
});

describe('stars', () => {
  it('awards stars by share of the maximum', () => {
    expect(starsFor(90, 100)).toBe(3);
    expect(starsFor(60, 100)).toBe(2);
    expect(starsFor(10, 100)).toBe(0);
  });
});
