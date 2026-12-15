import { expect } from "chai";
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";
import { artifacts } from "hardhat";

// Every name-to-number table in the examples for these contract enums must
// give each name the number the compiled contract gives it.
const ENUMS = {
  Purpose: { source: "contracts/KantaraConsentReceipt.sol", contract: "KantaraConsentReceipt" },
  ConsentType: { source: "contracts/KantaraConsentReceipt.sol", contract: "KantaraConsentReceipt" },
  AuditAction: { source: "contracts/ConsentAuditLog.sol", contract: "ConsentAuditLog" },
} as const;
type EnumName = keyof typeof ENUMS;

// Table variable names (lower case, underscores removed) and the enum they hold.
const TABLES: Record<string, EnumName> = {
  purpose: "Purpose", kantarapurposes: "Purpose", purposenames: "Purpose",
  consenttype: "ConsentType", consenttypes: "ConsentType", consenttypenames: "ConsentType",
  auditaction: "AuditAction", auditactions: "AuditAction", actionnames: "AuditAction",
  auditactionnames: "AuditAction",
};

const norm = (s: string) => s.replace(/_/g, "").toLowerCase();

async function enumMembers(name: EnumName): Promise<string[]> {
  const { source, contract } = ENUMS[name];
  const info = await artifacts.getBuildInfo(`${source}:${contract}`);
  let members: string[] | undefined;
  const walk = (node: any): void => {
    if (!node || typeof node !== "object" || members) return;
    if (node.nodeType === "EnumDefinition" && node.name === name) {
      members = node.members.map((m: any) => m.name);
      return;
    }
    for (const v of Object.values(node)) walk(v);
  };
  walk(info!.output.sources[source].ast);
  if (!members) throw new Error(`enum ${name} not found in ${source}`);
  return members;
}

interface Entry { file: string; line: number; table: string; name: string; value: number }

function exampleFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? exampleFiles(p) : p.endsWith(".ts") ? [p] : [];
  });
}

function tableEntries(): Map<EnumName, Entry[]> {
  const found = new Map<EnumName, Entry[]>();
  const root = path.join(__dirname, "..");
  for (const file of exampleFiles(path.join(root, "examples"))) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const rel = path.relative(root, file);
    const visit = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const enumName = TABLES[norm(node.name.text)];
        let init: ts.Expression = node.initializer;
        while (ts.isAsExpression(init) || ts.isParenthesizedExpression(init) || ts.isSatisfiesExpression(init)) {
          init = init.expression;
        }
        if (enumName) {
          const add = (n: ts.Node, name: string, value: number) => {
            const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
            const list = found.get(enumName) ?? [];
            list.push({ file: rel, line, table: node.name.getText(), name, value });
            found.set(enumName, list);
          };
          if (ts.isObjectLiteralExpression(init)) {
            for (const p of init.properties) {
              if (!ts.isPropertyAssignment(p)) continue;
              const key = p.name;
              if (ts.isNumericLiteral(key) && ts.isStringLiteral(p.initializer)) {
                add(p, p.initializer.text, Number(key.text));
              } else if ((ts.isIdentifier(key) || ts.isStringLiteral(key)) && ts.isNumericLiteral(p.initializer)) {
                add(p, key.text, Number(p.initializer.text));
              }
            }
          } else if (ts.isArrayLiteralExpression(init)) {
            init.elements.forEach((e, i) => {
              if (ts.isStringLiteral(e)) add(e, e.text, i);
            });
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

describe("Example enum tables", function () {
  const entries = tableEntries();

  for (const enumName of Object.keys(ENUMS) as EnumName[]) {
    it(`give every ${enumName} name the number the contract gives it`, async function () {
      const members = await enumMembers(enumName);
      const list = entries.get(enumName) ?? [];
      expect(list.length, `no ${enumName} table found in the examples`).to.be.greaterThan(0);
      const wrong = list.flatMap((e) => {
        const index = members.findIndex((m) => norm(m) === norm(e.name));
        if (index === -1) return [`${e.file}:${e.line} ${e.table}: ${e.name} = ${e.value}, but ${enumName} has no member ${e.name}`];
        if (index !== e.value) return [`${e.file}:${e.line} ${e.table}: ${e.name} = ${e.value}, but the contract has ${e.name} = ${index} (${e.value} is ${members[e.value] ?? "out of range"})`];
        return [];
      });
      expect(wrong.length, "\n" + wrong.join("\n") + "\n").to.equal(0);
    });
  }
});
