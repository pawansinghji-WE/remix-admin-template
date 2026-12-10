import type { ActionFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";

import { signOut } from "~/powerbid/auth.server";

export const action = ({ request }: ActionFunctionArgs) => signOut(request);
export const loader = () => redirect("/");
