import type { ActionFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";

import { requireUser } from "~/powerbid/auth.server";
import { resetDb } from "~/powerbid/db.server";

export async function action({ request }: ActionFunctionArgs) {
  await requireUser(request, ["admin"]);
  resetDb();
  return redirect("/portal");
}

export const loader = () => redirect("/portal");
