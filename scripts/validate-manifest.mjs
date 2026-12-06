import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "boost.json");

if (!fs.existsSync(manifestPath)) {
  console.error("ERROR: boost.json was not found at repository root.");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const missing = [];
const errors = [];
const arraysToCheck = ["skills", "instructions", "specs", "prompts", "evals", "examples"];
const capabilities = manifest.capabilities || [];

for (const capability of capabilities) {
  const agentPath = path.join(root, capability.agent || "");
  if (!capability.agent || !fs.existsSync(agentPath)) {
    missing.push({ capability: capability.id, kind: "agent", file: capability.agent || "<missing value>" });
  }

  for (const key of arraysToCheck) {
    const entries = capability[key] || [];
    if (!Array.isArray(entries)) {
      errors.push(`${capability.id}: ${key} must be an array`);
    } else if (["specs", "prompts", "evals", "examples"].includes(key) && entries.length !== 1) {
      errors.push(`${capability.id}: ${key} must contain exactly one entry`);
    }
    for (const entry of entries) {
      if (!fs.existsSync(path.join(root, entry))) {
        missing.push({ capability: capability.id, kind: key, file: entry });
      }
    }
  }
}

const ids = capabilities.map((capability) => capability.id);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
if (duplicateIds.length) {
  errors.push(`Duplicate capability IDs: ${duplicateIds.join(", ")}`);
}

const counts = { cloud: 0, azure: 0, aws: 0 };
for (const id of ids) {
  const provider = id.split(".")[0];
  if (Object.hasOwn(counts, provider)) counts[provider]++;
}

const suffixes = {
  specs: ".md",
  prompts: ".prompt.md",
  evals: ".eval.json",
  examples: ".example.md",
};

for (const [dir, suffix] of Object.entries(suffixes)) {
  for (const name of fs.readdirSync(path.join(root, dir)).filter((name) => name.endsWith(suffix))) {
    const id = name.slice(0, -suffix.length);
    if (!ids.includes(id)) errors.push(`Orphan ${dir} artifact: ${dir}/${name}`);
  }
}

for (const name of fs.readdirSync(path.join(root, "evals")).filter((name) => name.endsWith(".json"))) {
  const evalPath = path.join(root, "evals", name);
  try {
    const evaluation = JSON.parse(fs.readFileSync(evalPath, "utf8"));
    const capabilityId = name.slice(0, -".eval.json".length);
    if (!evaluation.capability || evaluation.capability !== capabilityId) {
      errors.push(`Evaluation capability mismatch: evals/${name}`);
    }
    if (!Array.isArray(evaluation.checks) || evaluation.checks.length === 0) {
      errors.push(`Invalid evaluation schema: evals/${name}`);
    }
  } catch (error) {
    errors.push(`Invalid evaluation JSON: evals/${name} (${error.message})`);
  }
}

for (const name of fs.readdirSync(path.join(root, "agents")).filter((name) => name.endsWith(".agent.md"))) {
  const content = fs.readFileSync(path.join(root, "agents", name), "utf8");
  if (!/^---\r?\n/.test(content) || !/^name:\s*\S/m.test(content) || !/^description:/m.test(content)) {
    errors.push(`Invalid agent frontmatter: agents/${name}`);
  }
}

for (const name of fs.readdirSync(path.join(root, "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)) {
  const skillPath = path.join(root, "skills", name, "SKILL.md");
  if (!fs.existsSync(skillPath)) {
    errors.push(`Missing skill definition: skills/${name}/SKILL.md`);
    continue;
  }
  const content = fs.readFileSync(skillPath, "utf8");
  if (!/^---\r?\n/.test(content) || !/^name:\s*\S/m.test(content) || !/^description:/m.test(content)) {
    errors.push(`Invalid skill frontmatter: skills/${name}/SKILL.md`);
  }
}

if (missing.length > 0) {
  console.error("ERROR: boost.json contains references to missing files:\n");
  for (const item of missing) {
    console.error(`- ${item.capability} [${item.kind}] -> ${item.file}`);
  }
  process.exit(1);
}

if (errors.length > 0) {
  console.error("ERROR: boost catalog integrity failures:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`OK: manifest validation passed for ${capabilities.length} capabilities (${counts.cloud} cross-cloud, ${counts.azure} Azure, ${counts.aws} AWS).`);
