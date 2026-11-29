import { defineCollection, json, number, select, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS } from "~/db/constants";

export const telemetryDeploymentDays = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_DEPLOYMENT_DAYS,
  interfaceName: "TelemetryDeploymentDay",
  timestamps: false,
  labels: {
    singular: "Telemetry Deployment Day",
    plural: "Telemetry Deployment Days",
  },
  admin: {
    useAsTitle: "day",
    icon: "ChartColumn",
    view: {
      sort: { field: "day", order: "desc" },
      columns: [
        { field: "deploymentId", pinned: "left", width: 220 },
        { field: "day", width: 110 },
        { field: "nodeEnv", width: 110 },
        { field: "serverInitCount", width: 110 },
        { field: "adminInitCount", width: 110 },
        { field: "editorCount", width: 100 },
        { field: "hostKinds", width: 160 },
      ],
      bulkActions: { delete: false },
    },
  },
  indexes: [
    {
      name: "by_deploymentId_day_nodeEnv",
      fields: ["deploymentId", "day", "nodeEnv"],
    },
  ],
  fields: {
    deploymentId: text({
      label: "Deployment ID",
      required: true,
      index: "by_deploymentId",
    }),
    day: text({
      label: "Day",
      required: true,
      index: "by_day",
    }),
    nodeEnv: text({
      label: "Node Env",
      required: true,
    }),
    serverInitCount: number({
      label: "Server Init Count",
      required: true,
    }),
    adminInitCount: number({
      label: "Admin Init Count",
      required: true,
    }),
    editorIds: json({
      label: "Editor IDs",
      required: true,
    }),
    editorCount: number({
      label: "Editor Count",
      required: true,
    }),
    hostKinds: select({
      label: "Host Kinds",
      required: true,
      hasMany: true,
      options: [
        { label: "Localhost", value: "localhost" },
        { label: "Vercel Preview", value: "vercelPreview" },
        { label: "Custom", value: "custom" },
        { label: "Unknown", value: "unknown" },
      ],
    }),
    vexVersions: json({
      label: "vex Versions",
    }),
    latestConfig: json({
      label: "Latest Config",
    }),
  },
});
