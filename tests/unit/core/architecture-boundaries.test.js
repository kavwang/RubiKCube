import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC_ROOT = path.join(REPO_ROOT, "src");

function walkJsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      results.push(full);
    }
  }
  return results;
}

function toPosixRel(absPath) {
  return path.relative(REPO_ROOT, absPath).split(path.sep).join("/");
}

function extractSpecifiers(source) {
  const specs = [];
  const staticImportRe = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const urlImportRe = /new\s+URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g;
  for (const match of source.matchAll(staticImportRe)) specs.push(match[1]);
  for (const match of source.matchAll(urlImportRe)) specs.push(match[1]);
  return specs;
}

function resolveImportTarget(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  return toPosixRel(path.resolve(path.dirname(fromFile), spec));
}

test("Clean Architecture & Feature-Sliced dependency boundaries", () => {
  const files = walkJsFiles(SRC_ROOT);
  const violations = [];

  for (const file of files) {
    const fromRel = toPosixRel(file);
    const source = fs.readFileSync(file, "utf8");
    const specs = extractSpecifiers(source);

    const isCore = fromRel.startsWith("src/core/");
    const isDomain = fromRel.includes("/domain/");
    const featureMatch = fromRel.match(/^src\/features\/([^/]+)\//);
    const featureName = featureMatch ? featureMatch[1] : null;
    const isFeatureApplication = Boolean(featureName && fromRel.startsWith(`src/features/${featureName}/application/`));

    for (const spec of specs) {
      const targetRel = resolveImportTarget(file, spec);

      // Rule 1: src/core/ must not import from src/features/ or src/app/
      if (isCore && targetRel && (targetRel.startsWith("src/features/") || targetRel.startsWith("src/app/"))) {
        violations.push(`[core->outer] ${fromRel} imports ${targetRel}`);
      }

      // Rule 2: domain/ must remain pure (no three, presentation, infrastructure, application, or i18n)
      if (isDomain) {
        if (spec === "three" || spec.startsWith("three/")) {
          violations.push(`[domain->three] ${fromRel} imports ${spec}`);
        } else if (
          targetRel &&
          (targetRel.includes("/presentation/") ||
            targetRel.includes("/infrastructure/") ||
            targetRel.includes("/application/") ||
            targetRel.includes("/i18n/"))
        ) {
          violations.push(`[domain->impure] ${fromRel} imports ${targetRel}`);
        }
      }

      // Rule 3: features/<A>/ must not import from features/<B>/
      if (featureName && targetRel) {
        const targetFeatureMatch = targetRel.match(/^src\/features\/([^/]+)\//);
        if (targetFeatureMatch && targetFeatureMatch[1] !== featureName) {
          violations.push(`[cross-feature] ${fromRel} imports ${targetRel}`);
        }
      }

      // Rule 4: features/*/application/ must not import from infrastructure/ or presentation/
      if (
        isFeatureApplication &&
        targetRel &&
        (targetRel.includes("/infrastructure/") || targetRel.includes("/presentation/"))
      ) {
        violations.push(`[app-layer->outer] ${fromRel} imports ${targetRel}`);
      }
    }
  }

  assert.deepEqual(violations, [], `Architecture boundary violations:\n${violations.join("\n")}`);
});

test("Repository root stays clean of loose application entry JS files", () => {
  for (const legacyFile of ["home-page.js", "two-by-two.js", "three-by-three.js"]) {
    assert.equal(
      fs.existsSync(path.join(REPO_ROOT, legacyFile)),
      false,
      `Legacy root entry file should be moved into src/app/: ${legacyFile}`
    );
  }
});
