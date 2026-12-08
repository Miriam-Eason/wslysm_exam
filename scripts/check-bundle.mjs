#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const NEXT_DIR = path.join(ROOT, ".next");
const SRC_DIR = path.join(ROOT, "src");
const strict = process.argv.includes("--strict");

const ROUTES = [
  "teacher/page",
  "teacher/papers/page",
  "teacher/banks/page",
  "teacher/exams/page",
  "teacher/monitor/page",
  "teacher/classes/page",
  "(auth)/teacher/login/page",
  "student/page",
];

function statKb(relPath) {
  const full = path.join(NEXT_DIR, relPath);
  return fs.existsSync(full) ? fs.statSync(full).size : 0;
}

function fmtKb(bytes) {
  return `${Math.round(bytes / 1024)} KB`;
}

function walkTsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTsFiles(full, out);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripLineComment(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
    return "";
  }
  return line;
}

function runBundleReport() {
  const buildManifestPath = path.join(NEXT_DIR, "build-manifest.json");
  if (!fs.existsSync(buildManifestPath)) {
    console.log("No .next build found; skipping bundle size report (run npm run build first).");
    return;
  }

  const buildManifest = JSON.parse(fs.readFileSync(buildManifestPath, "utf8"));
  const coreFiles = [
    ...(buildManifest.polyfillFiles ?? []),
    ...(buildManifest.rootMainFiles ?? []),
  ];
  const coreSize = coreFiles.reduce((sum, f) => sum + statKb(f), 0);

  console.log(`\nCore Runtime Chunks: ${coreFiles.length} JS (${fmtKb(coreSize)})`);
  for (const f of coreFiles) {
    console.log(`  - ${f} (${fmtKb(statKb(f))})`);
  }

  console.log("\nRoute Client Chunks (excluding Core Runtime):");
  console.log(
    `${"Route".padEnd(28)} ${"Route JS".padStart(16)} ${"Total JS".padStart(16)} ${"CSS".padStart(14)}`,
  );
  console.log("-".repeat(78));

  for (const route of ROUTES) {
    const manifestPath = path.join(
      NEXT_DIR,
      "server",
      "app",
      `${route}_client-reference-manifest.js`,
    );
    if (!fs.existsSync(manifestPath)) {
      console.log(`${route.padEnd(28)} (missing)`);
      continue;
    }
    const content = fs.readFileSync(manifestPath, "utf8");
    const js = [...new Set([...content.matchAll(/static\/chunks\/[^"\\]+\.js/g)].map((m) => m[0]))];
    const css = [...new Set([...content.matchAll(/static\/css\/[^"\\]+\.css/g)].map((m) => m[0]))];
    const jsSize = js.reduce((sum, f) => sum + statKb(f), 0);
    const cssSize = css.reduce((sum, f) => sum + statKb(f), 0);
    const totalJsCount = js.length + coreFiles.length;
    const totalJsSize = jsSize + coreSize;

    const rJsCol = `${String(js.length).padStart(2)} (${fmtKb(jsSize).padStart(6)})`;
    const tJsCol = `${String(totalJsCount).padStart(2)} (${fmtKb(totalJsSize).padStart(6)})`;
    const cssCol = `${String(css.length).padStart(2)} (${fmtKb(cssSize).padStart(5)})`;
    console.log(`${route.padEnd(28)} ${rJsCol.padStart(16)} ${tJsCol.padStart(16)} ${cssCol.padStart(14)}`);
  }
}

function runStaticChecks() {
  const files = walkTsFiles(SRC_DIR);
  const motionViolations = [];
  const linkViolations = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n");

    // 1) Check full `motion.<tag>` usage outside src/components/motion/
    if (!rel.startsWith("src/components/motion/")) {
      lines.forEach((line, idx) => {
        const clean = stripLineComment(line);
        if (/<\/?motion\.[a-z]+/.test(clean) || /\bmotion\.create\b/.test(clean)) {
          motionViolations.push(`${rel}:${idx + 1}: ${clean.trim()}`);
        }
        if (/import\b[\s\S]*\bReorder\b[\s\S]*from\s+["']motion\/react["']/.test(clean)) {
          motionViolations.push(`${rel}:${idx + 1}: ${clean.trim()}`);
        }
      });
    }

    // 2) Check <Link ...> missing prefetch={false}
    if (rel.endsWith(".tsx") || rel.endsWith(".jsx")) {
      const linkRegex = /<Link\b([\s\S]*?)>/g;
      let match;
      while ((match = linkRegex.exec(content)) !== null) {
        const attrs = match[1];
        if (!/\bprefetch=\{false\}/.test(attrs)) {
          const lineNo = content.slice(0, match.index).split("\n").length;
          linkViolations.push(`${rel}:${lineNo}`);
        }
      }
    }
  }

  console.log("\nStatic Architecture Checks:");
  console.log(`  - Full motion.* violations: ${motionViolations.length}`);
  for (const v of motionViolations.slice(0, 15)) {
    console.log(`      ${v}`);
  }
  if (motionViolations.length > 15) {
    console.log(`      ... and ${motionViolations.length - 15} more`);
  }

  console.log(`  - <Link> missing prefetch={false}: ${linkViolations.length}`);
  for (const v of linkViolations.slice(0, 15)) {
    console.log(`      ${v}`);
  }

  if (strict && (motionViolations.length > 0 || linkViolations.length > 0)) {
    process.exitCode = 1;
  }
}

runBundleReport();
runStaticChecks();
