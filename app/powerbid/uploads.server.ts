import fs from "node:fs";
import path from "node:path";

import {
  unstable_composeUploadHandlers as composeUploadHandlers,
  unstable_createMemoryUploadHandler as createMemoryUploadHandler,
  unstable_parseMultipartFormData as parseMultipartFormData,
} from "@remix-run/node";

import { newId, UPLOAD_DIR } from "./db.server";
import type { DocCategory, ProjectDocument } from "./types";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function parseUploadForm(request: Request) {
  return parseMultipartFormData(
    request,
    composeUploadHandlers(createMemoryUploadHandler({ maxPartSize: MAX_UPLOAD_BYTES }))
  );
}

/** Write uploaded files to the document store and return their metadata records. */
export async function storeFiles(
  files: FormDataEntryValue[],
  projectId: string,
  category: DocCategory,
  userId: string
): Promise<ProjectDocument[]> {
  const docs: ProjectDocument[] = [];
  for (const entry of files) {
    if (typeof entry === "string" || !entry.name || entry.size === 0) continue;
    const id = newId("doc");
    const storedName = `${id}${path.extname(entry.name).slice(0, 10)}`;
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_DIR, storedName), Buffer.from(await entry.arrayBuffer()));
    docs.push({
      id,
      projectId,
      name: entry.name,
      category,
      size: entry.size,
      mime: entry.type || "application/octet-stream",
      storedName,
      uploadedAt: new Date().toISOString(),
      uploadedBy: userId,
    });
  }
  return docs;
}
