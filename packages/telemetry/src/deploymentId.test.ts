import { describe, expect, it } from "vitest";

import {
  createDeploymentId,
  parseConvexDeploymentProdName,
  parseDeployKeyDeploymentName,
  resolveConvexDeploymentName,
} from "./deploymentId";

describe("resolveConvexDeploymentName", () => {
  it("strips a .convex.cloud suffix", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.convex.cloud" })).toBe(
      "happy-animal-123",
    );
  });

  it("strips a .convex.site suffix", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.convex.site" })).toBe(
      "happy-animal-123",
    );
  });

  it("returns the whole host for a non-Convex origin", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://custom.example.com" })).toBe("custom.example.com");
  });

  it("returns undefined for an unparseable URL", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "not a url" })).toBeUndefined();
  });

  it("takes the first label of a regional Convex host, so it matches the deploy key's name", () => {
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.eu-west-1.convex.cloud" })).toBe(
      "happy-animal-123",
    );
    expect(resolveConvexDeploymentName({ convexUrl: "https://happy-animal-123.eu-west-1.convex.site" })).toBe(
      "happy-animal-123",
    );
  });
});

describe("parseDeployKeyDeploymentName", () => {
  it("extracts the name from a prod deploy key", () => {
    expect(
      parseDeployKeyDeploymentName({ deployKey: "prod:happy-animal-123|eyJ2MiI6MX0=" }),
    ).toBe("happy-animal-123");
  });

  it("extracts the name from a dev deploy key", () => {
    expect(parseDeployKeyDeploymentName({ deployKey: "dev:my-deployment|eyJ2MiI6MX0=" })).toBe(
      "my-deployment",
    );
  });

  it("returns undefined for a preview deploy key", () => {
    expect(
      parseDeployKeyDeploymentName({ deployKey: "preview:happy-animal-123|eyJ2MiI6MX0=" }),
    ).toBeUndefined();
  });

  it("returns undefined for a malformed key with no pipe separator", () => {
    expect(parseDeployKeyDeploymentName({ deployKey: "prod:happy-animal-123" })).toBeUndefined();
  });
});

describe("parseConvexDeploymentProdName", () => {
  it("reads a prod deployment name, ignoring the trailing team comment", () => {
    expect(parseConvexDeploymentProdName({ convexDeployment: "prod:happy-animal-123 # team: acme, project: site" })).toBe(
      "happy-animal-123",
    );
  });

  it("ignores dev deployments, which `convex deploy` does not target", () => {
    expect(parseConvexDeploymentProdName({ convexDeployment: "dev:happy-animal-123" })).toBeUndefined();
  });
});

describe("createDeploymentId", () => {
  it("returns a 64-character lowercase hex string", () => {
    expect(createDeploymentId({ deploymentName: "happy-animal-123" })).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic for the same deployment name", () => {
    const first = createDeploymentId({ deploymentName: "my-deployment" });
    const second = createDeploymentId({ deploymentName: "my-deployment" });

    expect(first).toBe(second);
  });

  it("differs when the deployment name differs", () => {
    expect(createDeploymentId({ deploymentName: "deployment-a" })).not.toBe(
      createDeploymentId({ deploymentName: "deployment-b" }),
    );
  });
});
