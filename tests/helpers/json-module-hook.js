import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

let registered = false;

/**
 * Registers an idempotent Node.js module hook so unit tests can import modules
 * that rely on bare JSON imports (handled natively by Vite in the browser).
 */
export function registerJsonModuleHook() {
  if (registered) return;
  registered = true;
  registerHooks({
    load(url, context, nextLoad) {
      if (url.endsWith(".json")) {
        return {
          format: "module",
          source: `export default ${readFileSync(fileURLToPath(url), "utf8")}`,
          shortCircuit: true
        };
      }
      return nextLoad(url, context);
    }
  });
}
