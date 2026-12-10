import type { Bid, Database, Project } from "./types";

/**
 * Cross-project pricing. Every bid is normalized to $/kW per SOV line, so projects of any
 * size can be compared, grouped by AHJ. "Awarded" uses only winning bids; "all bids"
 * uses every bid captured, which is the data a third-party platform would not give back.
 */

export type LineStat = { sovItemId: string; description: string; perKw: number; n: number };

function bidsFor(db: Database, projects: Project[], awardedOnly: boolean) {
  const out: { bid: Bid; project: Project }[] = [];
  for (const project of projects) {
    for (const bid of db.bids.filter((b) => b.projectId === project.id)) {
      if (awardedOnly && bid.id !== project.awardedBidId) continue;
      out.push({ bid, project });
    }
  }
  return out;
}

export function lineStats(db: Database, projects: Project[], awardedOnly: boolean): LineStat[] {
  const sums = new Map<string, { description: string; total: number; n: number }>();
  for (const { bid, project } of bidsFor(db, projects, awardedOnly)) {
    for (const line of bid.lines) {
      const item = project.sovItems.find((s) => s.id === line.sovItemId);
      if (!item) continue;
      const s = sums.get(item.id) ?? { description: item.description, total: 0, n: 0 };
      s.total += line.amount / project.capacityKw;
      s.n += 1;
      sums.set(item.id, s);
    }
  }
  return [...sums.entries()].map(([sovItemId, s]) => ({ sovItemId, description: s.description, perKw: s.total / s.n, n: s.n }));
}

/** Benchmark per SOV line for a project: awarded history in the same AHJ, else the whole portfolio. */
export function benchmarkFor(db: Database, project: Project) {
  const history = db.projects.filter((p) => p.status === "awarded" && p.id !== project.id);
  const sameAhj = history.filter((p) => p.ahj === project.ahj);
  const basis = sameAhj.length ? sameAhj : history;
  const stats = lineStats(db, basis, true);
  return {
    scope: sameAhj.length ? `${project.ahj} (${sameAhj.length} awarded)` : `Portfolio (${history.length} awarded)`,
    byItem: Object.fromEntries(stats.map((s) => [s.sovItemId, s.perKw * project.capacityKw])) as Record<string, number>,
  };
}

export function ahjSummary(db: Database) {
  const ahjs = [...new Set(db.projects.map((p) => p.ahj))].sort();
  return ahjs.map((ahj) => {
    const projects = db.projects.filter((p) => p.ahj === ahj);
    const awarded = projects.filter((p) => p.awardedBidId);
    const all = bidsFor(db, projects, false);
    const wins = bidsFor(db, awarded, true);
    const perW = (rows: { bid: Bid; project: Project }[]) =>
      rows.length ? rows.reduce((s, r) => s + r.bid.total / (r.project.capacityKw * 1000), 0) / rows.length : null;
    const spread = all.length
      ? {
          min: Math.min(...all.map((r) => r.bid.total / (r.project.capacityKw * 1000))),
          max: Math.max(...all.map((r) => r.bid.total / (r.project.capacityKw * 1000))),
        }
      : null;
    return {
      ahj,
      projects: projects.length,
      awarded: awarded.length,
      bids: all.length,
      awardedPerW: perW(wins),
      allBidsPerW: perW(all),
      spread,
      lines: lineStats(db, projects, false),
    };
  });
}
