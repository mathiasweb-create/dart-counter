import { describe, expect, it } from 'vitest';
import { addDart, addVisit, mergeStats, rematch, replay, undo } from '../src/core/engine';
import { MODES, getMode } from '../src/core/modes';
import { checkoutTask } from '../src/core/modes/training';
import { minCheckoutDarts } from '../src/core/checkout';
import { ALL } from '../src/core/darts';
import { suggestion } from '../src/core/modes/x01';
import { D, play, st, start } from './helpers';

const MISS3 = '0 0 0';
const pts = (g: any) => st(g).data.map((d) => d.pts);

describe('Cricket', () => {
  it('schließen, punkten, tote Felder', () => {
    let g = play(start('cricket'), 'T20 T20 20'); // zu + 60 + 20
    expect(pts(g)).toEqual([80, 0]);
    g = play(g, 'T20 20 T19'); // schließt 20, weitere 20 ist tot
    expect(pts(g)).toEqual([80, 0]);
    expect(st(g).log[1].note).toBe('6 Treffer');
    g = play(g, '20 14 D19');
    expect(pts(g)).toEqual([80, 0]);
    expect(st(g).data[0].marks[19]).toBe(2);
  });
  it('Bull zählt 25 je Treffer', () => {
    expect(pts(play(start('cricket'), 'Bull Bull 25'))).toEqual([50, 0]);
  });
  const ALLCLOSE = ['T20 T19 T18', 'T17 T16 T15', 'Bull 25'];
  it('gewinnt nur mit mindestens gleich vielen Punkten', () => {
    let g = play(start('cricket'), ALLCLOSE[0], 'T20 0 0', ALLCLOSE[1], MISS3);
    g = play(g, ALLCLOSE[2]);
    expect(g.status).toBe('finished');
    // Gegner führt mit Punkten: alles zu, aber kein Sieg
    let h = play(start('cricket'), 'T19 T18 T17', 'T20 T20 0', 'T16 T15 Bull', MISS3, '25 T20 0');
    expect(h.status).toBe('active');
    expect(pts(h)).toEqual([0, 60]);
    h = play(h, MISS3, '0 25 25');
    expect(h.status).toBe('active'); // 50 < 60
    h = play(h, MISS3, '25');
    expect(h.result!.winners).toEqual([0]);
  });
  it('ohne Punkte zählt nur das Schließen', () => {
    const g = play(start('cricket', { points: false }), 'T20 T20 0');
    expect(pts(g)).toEqual([0, 0]);
  });
  it('Cut-Throat schreibt bei Gegnern an, wenigste Punkte gewinnt', () => {
    let g = play(start('cutthroat', {}, 3), 'T20 T20 0');
    expect(pts(g)).toEqual([0, 60, 60]);
    g = play(g, 'T20 20 0', MISS3); // P1 schließt, 20 geht nur an P2
    expect(pts(g)).toEqual([0, 60, 80]);
    g = play(g, 'T19 T18 T17', MISS3, MISS3, 'T16 T15 Bull', MISS3, MISS3, '25');
    expect(g.result!.winners).toEqual([0]);
    expect(g.result!.ranking).toEqual([0, 1, 2]);
  });
  it('MPR: neun Treffer in einer Aufnahme', () => {
    expect(st(play(start('cricket'), 'T20 T19 T18')).stats[0]).toMatchObject({ marks: 9, nine: 1 });
  });
});

describe('Around the Clock', () => {
  it('verlangt die Reihenfolge und wechselt nach drei Darts', () => {
    const g = play(start('clock'), '1 3 2');
    expect(st(g).data[0].pos).toBe(2);
    expect(st(g).active).toBe(1);
  });
  const run = (cfg: any, list: string[]) => {
    let g = start('clock', cfg, 1);
    for (const c of list) g = addDart(g, D(c));
    return g;
  };
  const seq = Array.from({ length: 20 }, (_, i) => String(i + 1));
  it('Abschlussvarianten', () => {
    expect(run({ finish: 'none' }, seq).status).toBe('finished');
    expect(run({ finish: 'any25' }, [...seq, '25']).result!.stats[0].min_darts).toBe(21);
    expect(run({ finish: 'bull' }, [...seq, '25']).status).toBe('active');
    expect(run({ finish: 'bull' }, [...seq, '25', 'Bull']).status).toBe('finished');
  });
  it('Springen überspringt nie das letzte Feld', () => {
    const g = run({ jump: true, finish: 'none' }, ['T1', 'D4', 'T6', 'T9', 'T12', 'T15', 'T18']);
    expect(st(g).data[0].pos).toBe(19);
    expect(play(g, 'D20').status).toBe('finished');
  });
  it('nur Doppel', () => {
    expect(st(run({ hit: 'double' }, ['1', 'D1', 'D2'])).data[0].pos).toBe(2);
  });
});

describe('Shanghai', () => {
  it('nur die Rundenzahl zählt', () => {
    expect(pts(play(start('shanghai'), '1 T1 T20', MISS3, '2 1 0'))).toEqual([6, 0]);
  });
  it('Shanghai gewinnt sofort, auch bei Rückstand', () => {
    const g = play(start('shanghai'), 'T1 T1 T1', 'D1 1 T1');
    expect(g.result!.winners).toEqual([1]);
    expect(play(start('shanghai', { instant: false }), 'D1 1 T1').status).toBe('active');
  });
  it('endet nach der letzten Runde, Gleichstand möglich', () => {
    let g = start('shanghai');
    for (let r = 1; r <= 7; r++) { expect(g.status).toBe('active'); g = play(g, `${r} 0 0`, `${r} 0 0`); }
    expect(g.result!.winners).toEqual([0, 1]);
  });
});

describe('Killer', () => {
  const k = (cfg = {}, n = 3) => start('killer', { numbers: [5, 9, 12], ...cfg }, n);
  it('wird Killer, nimmt Leben, Eigentreffer', () => {
    let g = play(k(), 'D9 D5 D9');
    expect(st(g).data.map((p) => p.lives)).toEqual([3, 2, 3]);
    g = play(g, MISS3, MISS3, 'D5 5 T9');
    expect(st(g).data.map((p) => p.lives)).toEqual([2, 2, 3]);
  });
  it('überspringt Ausgeschiedene und kürt den Letzten', () => {
    let g = play(k(), 'D5 D9 D9', MISS3, MISS3, 'D9 0 0');
    expect(st(g).active).toBe(2);
    g = play(g, MISS3, 'D12 D12 D12');
    expect(g.result!.winners).toEqual([0]);
    expect(g.result!.ranking).toEqual([0, 2, 1]);
  });
  it('Selbstausschluss beendet die Aufnahme', () => {
    const g = play(k({ lives: 3 }), 'D5 D5 D5', MISS3, MISS3, 'D5');
    expect(st(g).data[0].lives).toBe(0);
    expect(st(g).active).toBe(1);
    const two = play(start('killer', { numbers: [5, 9] }, 2), 'D5 D5 D5', MISS3, 'D5');
    expect(two.result!.winners).toEqual([1]);
  });
  it('alle Felder: Triple kostet drei Leben', () => {
    const g = play(k({ hit: 'any' }), '5 T9 12');
    expect(st(g).data.map((p) => p.lives)).toEqual([3, 0, 2]);
  });
  it('Revanche dreht Zahlen mit den Spielern', () => {
    expect(rematch(k()).config.numbers).toEqual([9, 12, 5]);
  });
});

describe('Halve-It', () => {
  it('zählt, halbiert und rundet auf', () => {
    let g = play(start('halveit', {}, 1), 'T15 0 0'); // 85
    expect(pts(g)).toEqual([85]);
    g = play(g, '20 20 20'); // Ziel 16 verfehlt → 43
    expect(pts(g)).toEqual([43]);
    g = play(g, 'D20 T20 Bull'); // Doppelrunde 40 + 50
    expect(pts(g)).toEqual([133]);
    g = play(g, MISS3, MISS3, 'T7 D7 0'); // 67, 34, +21
    expect(pts(g)).toEqual([55]);
    g = play(g, '19 0 0', '20 0 0', '25 0 0');
    expect(g.status).toBe('finished');
    expect(g.result!.finals).toEqual(['119']);
  });
});

describe('High Score und Count-Up', () => {
  it('High Score: Stechen nur unter den Führenden', () => {
    let g = play(start('highscore', { rounds: 3 }, 3), 60, 60, 10, 60, 60, 10, 60, 60, 10);
    expect(g.status).toBe('active');
    expect(st(g).active).toBe(0);
    g = play(g, 100, 100);
    expect(g.status).toBe('active');
    expect(st(g).active).toBe(0);
    g = play(g, 40, 41);
    expect(g.result!.winners).toEqual([1]);
    expect(g.result!.ranking).toEqual([1, 0, 2]);
    expect(g.result!.finals[2]).toBe('30');
  });
  it('Count-Up: acht Runden, Bull 50', () => {
    let g = start('countup', { bull: 50 }, 1);
    g = play(g, '25 Bull 25');
    expect(pts(g)).toEqual([150]);
    for (let i = 0; i < 7; i++) g = play(g, 10);
    expect(g.result!.finals).toEqual(['220']);
  });
  it('Gleichstand beim Count-Up ist unentschieden', () => {
    let g = start('countup', { rounds: 5 });
    for (let i = 0; i < 10; i++) g = play(g, 45);
    expect(g.result!.winners).toEqual([0, 1]);
  });
});

describe('Bob’s 27', () => {
  it('addiert je Treffer, zieht einmal ab, scheidet aus', () => {
    let g = play(start('bobs27', {}, 1), 'D1 D1 0', MISS3); // 27+4−4
    expect(pts(g)).toEqual([27]);
    g = play(g, MISS3, MISS3, MISS3); // −6 −8 −10
    expect(pts(g)).toEqual([3]);
    g = play(g, MISS3);
    expect(g.status).toBe('finished');
    expect(g.result!.finals).toEqual(['-9']);
  });
  it('perfektes Spiel ergibt 1437', () => {
    let g = start('bobs27', {}, 1);
    for (let i = 1; i <= 20; i++) g = play(g, `D${i} D${i} D${i}`);
    g = play(g, 'Bull Bull Bull');
    expect(g.result!.finals).toEqual(['1437']);
  });
  it('wer länger durchhält, gewinnt', () => {
    let g = start('bobs27');
    g = play(g, MISS3, 'D1 0 0');
    while (g.status === 'active') g = play(g, MISS3);
    expect(g.result!.winners).toEqual([1]);
  });
});

describe('Training', () => {
  it('Doppel und Feld zählen Treffer', () => {
    expect(st(play(start('training', {}, 1), 'D1 1 0')).data[0].score).toBe(1);
    expect(st(play(start('training', { drill: 'field', number: 20, ring: 0 }, 1), 'T20 20 5')).data[0].score).toBe(2);
    expect(st(play(start('training', { drill: 'field', number: 25, ring: 3 }, 1), 'Bull 25 0')).data[0].score).toBe(1);
  });
  it('Checkout-Aufgaben sind lösbar und für alle Spieler gleich', () => {
    for (const range of ['low', 'mid', 'high', 'all'])
      for (let r = 1; r < 200; r++) expect(minCheckoutDarts(checkoutTask({ range, seed: 7 }, r), 'double')).toBeGreaterThan(0);
    const g = start('training', { drill: 'checkout', seed: 3, rounds: 5 });
    const a = st(g).data[0].left;
    expect(st(play(g, MISS3)).data[1].left).toBe(a);
  });
});

describe('Alle Modi: Zufallsspiele', () => {
  it.each(MODES.map((m) => m.id))('%s endet, bleibt konsistent und ist voll rücknehmbar', (id) => {
    const mode = getMode(id);
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let run = 0; run < 3; run++) {
      const n = Math.max(mode.minPlayers, run + 1);
      let g = start(id, { ...(id === 'killer' ? { numbers: [3, 7, 11, 19] } : {}), seed: run }, n);
      let steps = 0;
      while (g.status === 'active' && steps++ < 4000) {
        const spec = mode.input(replay(g));
        const w = rnd() < 0.3;
        if (spec.kind === 'choices') {
          const c = spec.choices[Math.floor(rnd() * spec.choices.length)];
          g = c.visit ? addVisit(g, { darts: c.visit, whole: true }) : addDart(g, w ? D('0') : c.dart!);
        } else if (spec.kind === 'board') g = addDart(g, { s: spec.numbers[Math.floor(rnd() * spec.numbers.length)], m: (spec.mults?.[0] ?? 1) });
        else {
          const c = replay(g);
          const hint = id === 'x01' && rnd() < 0.6 ? suggestion(c.data[c.active].left, 3 - c.darts.length, 'double', true) : null;
          g = addDart(g, hint?.[0] ?? ALL[Math.floor(rnd() * ALL.length)]);
        }
        if (steps % 7 === 0) expect(JSON.parse(JSON.stringify(g))).toEqual(g);
      }
      expect(g.status, `${id} ${n}`).toBe('finished');
      expect(g.result!.winners.length).toBeGreaterThan(0);
      expect(g.result!.winners).toContain(g.result!.ranking[0]);
      expect(mode.statRows(mergeStats(g.result!.stats)).every((r) => !/NaN|undefined|Infinity/.test(r.value))).toBe(true);
      let u = 0;
      while (g.visits.length || g.current.length) { g = undo(g); if (u++ > 9000) throw new Error('undo'); }
      expect(g.status).toBe('active');
    }
  }, 60000);
});
