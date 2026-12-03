import { describe, expect, it } from "vitest";

import { buildFoundingCheckoutData, readFoundingCheckoutData } from "./foundingCheckoutData";

describe("founding checkout data", () => {
  it("normalizes a pasted @handle or profile URL and drops the listing name without consent", () => {
    expect(buildFoundingCheckoutData({ githubUsername: " @octo-cat ", listingConsent: false, listingName: "Octo" })).toEqual({
      githubUsername: "octo-cat",
    });
    expect(
      buildFoundingCheckoutData({ githubUsername: "https://github.com/octocat/", listingConsent: true, listingName: "  Octo   Studio " }),
    ).toEqual({ githubUsername: "octocat", listingName: "Octo Studio" });
  });

  it("omits usernames GitHub would reject and empty fields", () => {
    for (const githubUsername of ["-octo", "octo-", "oc--to", "octo_cat", "a".repeat(40), ""]) {
      expect(buildFoundingCheckoutData({ githubUsername, listingConsent: true, listingName: " " })).toEqual({});
    }
  });

  it("re-validates values read back from a transaction, since the browser supplied them", () => {
    expect(readFoundingCheckoutData({ githubUsername: "bad name", listingName: "x".repeat(61) })).toEqual({
      githubUsername: null,
      listingName: null,
    });
    expect(readFoundingCheckoutData({ githubUsername: "octocat", listingName: "Octo" })).toEqual({
      githubUsername: "octocat",
      listingName: "Octo",
    });
    expect(readFoundingCheckoutData({})).toEqual({ githubUsername: null, listingName: null });
  });
});
