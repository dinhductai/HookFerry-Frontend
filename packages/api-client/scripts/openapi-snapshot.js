// Compares a service's committed OpenAPI snapshot with the document the running service serves, or replaces the
// snapshot with it. Run by hand against a backend you started; CI never needs a running backend.
//
//   node scripts/openapi-snapshot.js compare <service> [baseUrl]
//   node scripts/openapi-snapshot.js update <service> <backendCommit> [baseUrl]
//
// <service> is delivery or management. baseUrl defaults to HOOKFERRY_DELIVERY_URL (http://127.0.0.1:8093) or
// HOOKFERRY_MANAGEMENT_URL (http://127.0.0.1:8091). After "update", regenerate the types.
import { readFile, writeFile } from "node:fs/promises";
import { SERVICES } from "./services.js";

const [command, serviceName, ...rest] = process.argv.slice(2);
const service = SERVICES.find((candidate) => candidate.name === serviceName);
const snapshotUrl = new URL(`../openapi/${serviceName}.json`, import.meta.url);
const sourceUrl = new URL(`../openapi/${serviceName}.source.json`, import.meta.url);

/** Objects with sorted keys, so the comparison and the stored file do not depend on the server's key order. */
function sortKeys(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

function format(document) {
  return `${JSON.stringify(sortKeys(document), null, 2)}\n`;
}

async function fetchDocument(baseUrl) {
  const url = new URL("/v3/api-docs", baseUrl);
  const response = await fetch(url, { headers: { Accept: "application/json" }, redirect: "error" });
  if (!response.ok) {
    throw new Error(`GET ${url.href} answered ${response.status}`);
  }
  return { url, document: await response.json() };
}

/** The names of the paths and schemas that differ, to point at what changed. */
function describeDifferences(committed, served) {
  const lines = [];
  for (const section of ["paths", "components.schemas"]) {
    const pick = (doc) => section.split(".").reduce((node, key) => node?.[key] ?? {}, doc);
    const a = pick(committed);
    const b = pick(served);
    for (const name of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (!(name in a)) lines.push(`  + ${section} ${name} (only in the running backend)`);
      else if (!(name in b)) lines.push(`  - ${section} ${name} (only in the snapshot)`);
      else if (format(a[name]) !== format(b[name])) lines.push(`  ~ ${section} ${name} differs`);
    }
  }
  return lines.length > 0 ? lines : ["  (differences outside paths and schemas)"];
}

const baseUrlArgument = command === "update" ? rest[1] : rest[0];
const baseUrl =
  service && (baseUrlArgument ?? process.env[service.urlVariable] ?? service.defaultUrl);

if (!service) {
  console.error(
    `Unknown service "${serviceName ?? ""}": use ${SERVICES.map((s) => s.name).join(" or ")}`,
  );
  process.exitCode = 2;
} else if (command === "compare") {
  const committed = JSON.parse(await readFile(snapshotUrl, "utf8"));
  const { url, document } = await fetchDocument(baseUrl);
  if (format(committed) === format(document)) {
    console.log(`openapi/${serviceName}.json matches ${url.href}`);
  } else {
    console.error(`openapi/${serviceName}.json differs from ${url.href}:`);
    console.error(describeDifferences(committed, document).join("\n"));
    process.exitCode = 1;
  }
} else if (command === "update" && /^[0-9a-f]{40}$/.test(rest[0] ?? "")) {
  const { url, document } = await fetchDocument(baseUrl);
  await writeFile(snapshotUrl, format(document));
  const source = {
    service: service.service,
    document: "GET /v3/api-docs",
    backendRepository: "https://github.com/dinhductai/HookFerry-Backend",
    backendCommit: rest[0],
    retrievedOn: new Date().toISOString().slice(0, 10),
  };
  await writeFile(sourceUrl, `${JSON.stringify(source, null, 2)}\n`);
  console.log(
    `Wrote openapi/${serviceName}.json from ${url.href} (backend ${rest[0]}). Now run generate:types.`,
  );
} else {
  console.error(
    "Usage: node scripts/openapi-snapshot.js compare <service> [baseUrl]\n" +
      "       node scripts/openapi-snapshot.js update <service> <40-character backend commit> [baseUrl]",
  );
  process.exitCode = 2;
}
