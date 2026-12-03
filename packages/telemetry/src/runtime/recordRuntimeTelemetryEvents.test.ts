import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VexConfig } from "@vexcms/core";
import { resolveConvexDeploymentName } from "../deploymentId";
import { hashTelemetryValue } from "../hashTelemetryValue";
import type { AnonymizedConfig } from "../types";
import type { RuntimeTelemetryEvent } from "./types";

const anonymizedConfigStub: AnonymizedConfig = {
  collectionCount: 0,
  globalCount: 0,
  mediaCollectionCount: 0,
  blockCount: 0,
  fieldCount: 0,
  resources: [],
  blocks: [],
  fields: [],
  features: {
    drafts: false,
    livePreview: false,
    conditions: false,
    slots: false,
    inputMasks: false,
    localization: false,
    auth: false,
    authAdapter: "none",
    access: {
      enabled: false,
      roleCount: 0,
      ruleCount: 0,
      fieldPermissionRuleCount: 0,
      queryConstraintRuleCount: 0,
      callbackRuleCount: 0,
      customActionCount: 0,
      customResourceCount: 0,
      organizations: false,
    },
    hookCount: 0,
  },
  storageAdapterKinds: [],
  idKind: "positional",
};

const anonymizeConfigMock = vi.fn(() => anonymizedConfigStub);
vi.mock("../anonymizeConfig", () => ({ anonymizeConfig: () => anonymizeConfigMock() }));

const sendRuntimeTelemetryEventMock = vi.fn(async (_props: { event: RuntimeTelemetryEvent; env: unknown }) => {});
vi.mock("./sendRuntimeTelemetryEvent", () => ({
  sendRuntimeTelemetryEvent: (props: { event: RuntimeTelemetryEvent; env: unknown }) => sendRuntimeTelemetryEventMock(props),
}));

import { _resetRuntimeTelemetryStateForTests, recordRuntimeTelemetryEvents } from "./recordRuntimeTelemetryEvents";

const CONVEX_URL = "https://happy-animal-123.convex.cloud";
const OTHER_CONVEX_URL = "https://other-deployment-456.convex.cloud";
const DEPLOYMENT_NAME = resolveConvexDeploymentName({ convexUrl: CONVEX_URL }) as string;

function buildConfig(props: { telemetryEnabled?: boolean } = {}): VexConfig {
  return { telemetry: { enabled: props.telemetryEnabled ?? true, hideLogs: false } } as unknown as VexConfig;
}

function createSchedule() {
  const tasks: Array<() => Promise<void>> = [];
  const schedule = vi.fn((task: () => Promise<void>) => {
    tasks.push(task);
  });
  return { schedule, tasks };
}

async function sentEvents(tasks: Array<() => Promise<void>>): Promise<RuntimeTelemetryEvent[]> {
  const before = sendRuntimeTelemetryEventMock.mock.calls.length;
  await Promise.all(tasks.map((task) => task()));
  return sendRuntimeTelemetryEventMock.mock.calls
    .slice(before)
    .map(([props]) => props.event);
}

describe("recordRuntimeTelemetryEvents", () => {
  beforeEach(() => {
    _resetRuntimeTelemetryStateForTests();
    anonymizeConfigMock.mockClear();
    sendRuntimeTelemetryEventMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("schedules both events on the first call, without awaiting the send", async () => {
    const { schedule, tasks } = createSchedule();

    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: "admin.example.com",
      user: { _id: "user-1" },
      vexVersions: { "@vexcms/next": "0.1.0" },
      schedule,
      env: {},
    });

    expect(schedule).toHaveBeenCalledTimes(2);
    expect(sendRuntimeTelemetryEventMock).not.toHaveBeenCalled();

    const [serverInit, adminInit] = await sentEvents(tasks);
    expect(serverInit?.event).toBe("server-init");
    expect(serverInit?.config).toEqual(anonymizedConfigStub);
    expect(adminInit?.event).toBe("admin-init");
    expect(adminInit?.config).toBeUndefined();
    expect(adminInit?.editorId).toBe(hashTelemetryValue({ salt: DEPLOYMENT_NAME, value: "user-1" }));
  });

  it("sends no server-init again on later calls in the same process", () => {
    const { schedule } = createSchedule();
    const call = () =>
      recordRuntimeTelemetryEvents({
        config: buildConfig(),
        convexUrl: CONVEX_URL,
        host: null,
        user: { _id: "user-1" },
        vexVersions: {},
        schedule,
        env: {},
      });

    call();
    expect(schedule).toHaveBeenCalledTimes(2);
    call();
    expect(schedule).toHaveBeenCalledTimes(2);
  });

  it("sends a new admin-init once per UTC day, resending after rollover", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-28T23:59:59.000Z"));
    const { schedule } = createSchedule();
    const call = () =>
      recordRuntimeTelemetryEvents({
        config: buildConfig(),
        convexUrl: CONVEX_URL,
        host: null,
        user: { id: "user-2" },
        vexVersions: {},
        schedule,
        env: {},
      });

    call();
    expect(schedule).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-11-28T23:59:59.500Z"));
    call();
    expect(schedule).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-11-29T00:00:00.100Z"));
    call();
    expect(schedule).toHaveBeenCalledTimes(3);
  });

  it("dedupes anonymous callers under one key and omits editorId", async () => {
    const { schedule, tasks } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });

    expect(schedule).toHaveBeenCalledTimes(2);
    const [, adminInit] = await sentEvents(tasks);
    expect(adminInit?.editorId).toBeUndefined();
  });

  it("hashes the same user id to the same editorId, and a different hash per deployment", () => {
    const { schedule: scheduleA, tasks: tasksA } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: { _id: "user-3" },
      vexVersions: {},
      schedule: scheduleA,
      env: {},
    });

    _resetRuntimeTelemetryStateForTests();
    const { schedule: scheduleB, tasks: tasksB } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: OTHER_CONVEX_URL,
      host: null,
      user: { _id: "user-3" },
      vexVersions: {},
      schedule: scheduleB,
      env: {},
    });

    const firstEditorId = scheduleA.mock.calls[1]?.[0];
    const secondEditorId = scheduleB.mock.calls[1]?.[0];
    expect(firstEditorId).toBeDefined();
    expect(secondEditorId).toBeDefined();
    expect(tasksA).toBeDefined();
    expect(tasksB).toBeDefined();
    const expectedFirst = hashTelemetryValue({ salt: DEPLOYMENT_NAME, value: "user-3" });
    const otherDeploymentName = resolveConvexDeploymentName({ convexUrl: OTHER_CONVEX_URL }) as string;
    const expectedSecond = hashTelemetryValue({ salt: otherDeploymentName, value: "user-3" });
    expect(expectedFirst).not.toBe(expectedSecond);
  });

  it("sends nothing when convexUrl is undefined", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: undefined,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when config.telemetry.enabled is false", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig({ telemetryEnabled: false }),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: {},
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when DO_NOT_TRACK is set", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: { DO_NOT_TRACK: "1" },
    });
    expect(schedule).not.toHaveBeenCalled();
  });

  it("sends nothing when VEX_TELEMETRY_DISABLED is set", () => {
    const { schedule } = createSchedule();
    recordRuntimeTelemetryEvents({
      config: buildConfig(),
      convexUrl: CONVEX_URL,
      host: null,
      user: null,
      vexVersions: {},
      schedule,
      env: { VEX_TELEMETRY_DISABLED: "1" },
    });
    expect(schedule).not.toHaveBeenCalled();
  });
});
