// Biblioteca, worker e decodificadores sempre da mesma versão, hospedados no app.
import { cp, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
const pkg = createRequire(import.meta.url).resolve("pdfjs-dist/package.json");
const origem = dirname(pkg);
const { version } = JSON.parse(await readFile(pkg, "utf8"));
const destino = join(process.cwd(), "public", "leitor-pdf", version);
await mkdir(destino, { recursive: true });
for (const arquivo of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  await cp(join(origem, "legacy/build", arquivo), join(destino, arquivo));
}
for (const pasta of ["cmaps", "standard_fonts", "wasm", "iccs", "LICENSE"]) {
  await cp(join(origem, pasta), join(destino, pasta), { recursive: true });
}
