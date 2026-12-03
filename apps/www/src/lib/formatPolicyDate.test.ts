import { describe, expect, it } from "vitest"

import { formatPolicyDate } from "./formatPolicyDate"

describe("formatPolicyDate", () => {
  it("formats a UTC timestamp regardless of the host timezone", () => {
    expect(formatPolicyDate(Date.UTC(2026, 10, 29))).toBe("November 29, 2026")
  })

  it("does not shift a near-midnight UTC timestamp into the adjacent day", () => {
    expect(formatPolicyDate(Date.UTC(2026, 0, 1, 0, 30))).toBe("January 1, 2026")
  })
})
