#!/usr/bin/env node
// Fails when a component uses a physical (left/right) Tailwind utility. Logical
// utilities (ms-, pe-, start-, text-start…) mirror automatically between LTR and RTL.
// A line may opt out with a trailing `// logical-css-ignore` comment.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PHYSICAL_PREFIXES = [
  "ml",
  "mr",
  "pl",
  "pr",
  "left",
  "right",
  "border-l",
  "border-r",
  "rounded-l",
  "rounded-r",
  "rounded-tl",
  "rounded-tr",
  "rounded-bl",
  "rounded-br",
  "scroll-ml",
  "scroll-mr",
  "scroll-pl",
  "scroll-pr",
];
const PHYSICAL_EXACT = [
  "text-left",
  "text-right",
  "float-left",
  "float-right",
  "clear-left",
  "clear-right",
  "border-l",
  "border-r",
  "rounded-l",
  "rounded-r",
];

const LOGICAL_ALTERNATIVE = {
  ml: "ms",
  mr: "me",
  pl: "ps",
  pr: "pe",
  left: "start",
  right: "end",
  "border-l": "border-s",
  "border-r": "border-e",
  "rounded-l": "rounded-s",
  "rounded-r": "rounded-e",
  "rounded-tl": "rounded-ss",
  "rounded-tr": "rounded-se",
  "rounded-bl": "rounded-es",
  "rounded-br": "rounded-ee",
  "text-left": "text-start",
  "text-right": "text-end",
  "float-left": "float-start",
  "float-right": "float-end",
};

// A utility starts after whitespace, a quote, a backtick or a variant colon,
// e.g. `ml-2`, `md:pr-4`, `-left-1`, `hover:text-right`, `ml-[3px]`.
const prefixPattern = PHYSICAL_PREFIXES.sort((a, b) => b.length - a.length)
  .map((p) => p.replace(/-/g, "\\-"))
  .join("|");
const exactPattern = PHYSICAL_EXACT.map((p) => p.replace(/-/g, "\\-")).join(
  "|",
);
const UTILITY_REGEX = new RegExp(
  `(?<=^|[\\s"'\`:])(-?(?:(?:${prefixPattern})-[\\w./[\\]%-]+|(?:${exactPattern})))(?=$|[\\s"'\`])`,
  "g",
);

/** Returns the physical utilities found in one source text, with line numbers. */
export function findPhysicalUtilities(source) {
  const findings = [];
  source.split("\n").forEach((line, index) => {
    if (line.includes("logical-css-ignore")) return;
    for (const match of line.matchAll(UTILITY_REGEX)) {
      const utility = match[1];
      const base = utility.replace(/^-/, "");
      const prefix =
        PHYSICAL_EXACT.find((p) => p === base) ??
        PHYSICAL_PREFIXES.find((p) => base.startsWith(`${p}-`));
      findings.push({
        line: index + 1,
        utility,
        suggestion: LOGICAL_ALTERNATIVE[prefix],
      });
    }
  });
  return findings;
}

function* sourceFiles(directory) {
  for (const entry of readdirSync(directory)) {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      yield* sourceFiles(fullPath);
    } else if (
      /\.(tsx?|jsx?|mdx)$/.test(entry) &&
      !/\.test\.tsx?$/.test(entry)
    ) {
      yield fullPath;
    }
  }
}

const isCli = process.argv[1] === fileURLToPath(import.meta.url);
if (isCli) {
  const root = path.resolve(process.argv[2] ?? "src");
  let total = 0;
  for (const file of sourceFiles(root)) {
    for (const finding of findPhysicalUtilities(readFileSync(file, "utf8"))) {
      total++;
      const hint = finding.suggestion
        ? ` (use "${finding.suggestion}-…" instead)`
        : "";
      console.error(
        `${path.relative(process.cwd(), file)}:${finding.line}  ${finding.utility}${hint}`,
      );
    }
  }
  if (total > 0) {
    console.error(
      `\nFound ${total} physical direction utilities. Use logical utilities so RTL works.`,
    );
    process.exit(1);
  }
  console.log("Logical CSS OK: no physical left/right utilities found.");
}
