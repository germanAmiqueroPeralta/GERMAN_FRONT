/** Spec 005 FR-012: el selector de revisión solo ofrece transiciones válidas (espejo del backend). */
import { describe, expect, test } from "bun:test";

import { claimStatusLabels, type ClaimStatus } from "@/lib/api/types";
import { CLAIM_TRANSITIONS, isClosedClaim, reviewStatusOptions } from "@/lib/dashboard/claims";

const ALL = Object.keys(claimStatusLabels) as ClaimStatus[];

describe("máquina de estados del reclamo", () => {
  test("cubre todos los estados", () => {
    expect(Object.keys(CLAIM_TRANSITIONS).sort()).toEqual([...ALL].sort());
  });

  test("pendiente puede pasar a revisión, resuelto o rechazado", () => {
    expect(reviewStatusOptions("pending")).toEqual(["pending", "in_review", "resolved", "rejected"]);
  });

  test("en revisión no vuelve a pendiente", () => {
    expect(reviewStatusOptions("in_review")).toEqual(["in_review", "resolved", "rejected"]);
    expect(reviewStatusOptions("in_review")).not.toContain("pending");
  });

  test("resuelto y rechazado son finales", () => {
    for (const s of ["resolved", "rejected"] as ClaimStatus[]) {
      expect(isClosedClaim(s)).toBe(true);
      expect(reviewStatusOptions(s)).toEqual([s]);
    }
    expect(isClosedClaim("pending")).toBe(false);
    expect(isClosedClaim("in_review")).toBe(false);
  });

  test("ningún estado ofrece reabrir un reclamo cerrado", () => {
    for (const s of ALL) {
      const options = reviewStatusOptions(s).filter((o) => o !== s);
      if (isClosedClaim(s)) expect(options).toEqual([]);
      else expect(options.every((o) => o !== "pending")).toBe(true);
    }
  });
});
