import { describe, expect, it } from "vitest";
import { assertCanUnpublishBracket } from "./bracketService";

describe("guarded bracket unpublish safety check", () => {
  it("allows unpublishing when matches are only PENDING, SCHEDULED, or BYE with zero score events", () => {
    expect(() =>
      assertCanUnpublishBracket(
        [{ status: "PENDING" }, { status: "SCHEDULED" }, { status: "BYE" }],
        0
      )
    ).not.toThrow();
  });

  it("blocks unpublishing once any match is LIVE", () => {
    expect(() =>
      assertCanUnpublishBracket([{ status: "SCHEDULED" }, { status: "LIVE" }], 0)
    ).toThrow(/Cannot unpublish/i);
  });

  it("blocks unpublishing once any match is COMPLETED", () => {
    expect(() =>
      assertCanUnpublishBracket([{ status: "COMPLETED" }, { status: "PENDING" }], 0)
    ).toThrow(/Cannot unpublish/i);
  });

  it("blocks unpublishing if any MatchScoreEvent exists even when match status is not COMPLETED", () => {
    expect(() =>
      assertCanUnpublishBracket([{ status: "SCHEDULED" }], 1)
    ).toThrow(/Cannot unpublish/i);
  });
});
