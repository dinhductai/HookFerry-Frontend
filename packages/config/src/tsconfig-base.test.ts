import { describe, expect, it } from "vitest";
import base from "../tsconfig.base.json" with { type: "json" };

// The base configuration is the strictness contract for every app and package,
// so weakening it must be a visible, reviewed change.
describe("tsconfig.base.json", () => {
  it("keeps the strict type-checking options on", () => {
    expect(base.compilerOptions).toMatchObject({
      strict: true,
      noUncheckedIndexedAccess: true,
      noImplicitOverride: true,
      noFallthroughCasesInSwitch: true,
      verbatimModuleSyntax: true,
    });
  });
});
