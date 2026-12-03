import { date, defineCollection, text } from "@vexcms/core";

import { TABLE_SLUG_TELEMETRY_DEPLOYMENTS } from "~/db/constants";

export const telemetryDeployments = defineCollection({
  slug: TABLE_SLUG_TELEMETRY_DEPLOYMENTS,
  interfaceName: "TelemetryDeployment",
  timestamps: false,
  labels: {
    singular: "Telemetry Deployment",
    plural: "Telemetry Deployments",
  },
  admin: {
    useAsTitle: "deploymentId",
    icon: "Server",
    view: {
      sort: { field: "lastSeenAt", order: "desc" },
      columns: [
        { field: "deploymentId", pinned: "left", width: 220 },
        { field: "projectId", width: 220 },
        { field: "firstSeenAt", width: 170 },
        { field: "lastSeenAt", width: 170 },
      ],
      bulkActions: { delete: false },
    },
  },
  fields: {
    deploymentId: text({
      label: "Deployment ID",
      required: true,
      index: "by_deploymentId",
    }),
    projectId: text({
      label: "Project ID",
      index: "by_projectId",
    }),
    firstSeenAt: date({
      label: "First Seen At",
      required: true,
    }),
    lastSeenAt: date({
      label: "Last Seen At",
      required: true,
      index: "by_lastSeenAt",
      admin: { enableSorting: true },
    }),
  },
});
