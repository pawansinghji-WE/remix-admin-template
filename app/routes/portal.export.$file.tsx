import type { LoaderFunctionArgs } from "@remix-run/node";

import { requireUser } from "~/powerbid/auth.server";
import { getDb } from "~/powerbid/db.server";
import { orgName } from "~/powerbid/queries.server";
import { PROGRAM_LABEL } from "~/powerbid/types";

/** Full data export: Bloom owns the data and can take all of it out at any time. */

function csv(rows: (string | number | undefined | null)[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === undefined || v === null ? "" : String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(",")
    )
    .join("\n");
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireUser(request, ["admin"]);
  const db = getDb();
  let body: string;

  if (params.file === "bids.csv") {
    const rows: (string | number | undefined)[][] = [
      ["project_code", "project", "owner", "program", "ahj", "state", "capacity_kw", "bidder", "awarded", "revision", "submitted_at", "sov_code", "sov_item", "amount_usd", "usd_per_kw", "line_note", "bid_total_usd", "schedule_weeks"],
    ];
    for (const bid of db.bids) {
      const p = db.projects.find((x) => x.id === bid.projectId);
      if (!p) continue;
      for (const line of bid.lines) {
        const item = p.sovItems.find((s) => s.id === line.sovItemId);
        rows.push([
          p.code, p.name, orgName(db, p.ownerOrgId), PROGRAM_LABEL[p.program], p.ahj, p.state, p.capacityKw,
          orgName(db, bid.contractorOrgId), p.awardedBidId === bid.id ? "yes" : "no", bid.revision, bid.submittedAt,
          item?.code, item?.description, line.amount, (line.amount / p.capacityKw).toFixed(2), line.note, bid.total, bid.scheduleWeeks,
        ]);
      }
    }
    body = csv(rows);
  } else if (params.file === "projects.csv") {
    const rows: (string | number | undefined)[][] = [
      ["project_code", "project", "owner", "program", "status", "address", "city", "state", "ahj", "capacity_kw", "bid_due", "target_cod", "invited", "bids", "awarded_to", "awarded_total_usd", "awarded_at"],
    ];
    for (const p of db.projects) {
      const win = db.bids.find((b) => b.id === p.awardedBidId);
      rows.push([
        p.code, p.name, orgName(db, p.ownerOrgId), PROGRAM_LABEL[p.program], p.status, p.siteAddress, p.city, p.state, p.ahj, p.capacityKw,
        p.bidDueDate, p.targetCod, db.invites.filter((i) => i.projectId === p.id).length, db.bids.filter((b) => b.projectId === p.id).length,
        win ? orgName(db, win.contractorOrgId) : "", win?.total, p.awardedAt,
      ]);
    }
    body = csv(rows);
  } else if (params.file === "powerbid.json") {
    body = JSON.stringify(db, null, 2);
  } else {
    throw new Response("Not found", { status: 404 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": params.file.endsWith(".json") ? "application/json" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="powerbid-${params.file}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
