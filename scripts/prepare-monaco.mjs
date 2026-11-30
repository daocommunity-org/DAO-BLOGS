import { cp, mkdir, rm } from "node:fs/promises";

const source = new URL("../node_modules/monaco-editor/min/vs/", import.meta.url);
const destination = new URL("../public/vendor/monaco/vs/", import.meta.url);

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
