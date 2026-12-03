import * as z from "zod";

import type { PaddleEvent } from "./types";

const eventEnvelopeSchema = z.object({
  data: z.unknown(),
  event_id: z.string().min(1),
  event_type: z.string().min(1),
  occurred_at: z.iso.datetime({ offset: true }),
});

const transactionDataSchema = z.object({
  currency_code: z.string().nullish(),
  custom_data: z.record(z.string(), z.unknown()).nullish(),
  customer_id: z.string().nullish(),
  details: z
    .object({ totals: z.object({ grand_total: z.string().nullish(), total: z.string().nullish() }).nullish() })
    .nullish(),
  id: z.string().min(1),
  items: z.array(z.object({ price: z.object({ product_id: z.string() }).nullish() })).default([]),
});

const adjustmentDataSchema = z.object({
  action: z.string().min(1),
  currency_code: z.string().nullish(),
  id: z.string().min(1),
  status: z.string().min(1),
  totals: z.object({ currency_code: z.string().nullish(), total: z.string().nullish() }).nullish(),
  transaction_id: z.string().min(1),
  type: z.string().nullish(),
});

/**
 * Parses a verified webhook body into a {@link PaddleEvent}. Only the fields
 * founding fulfillment reads are kept; every other event type becomes `other`.
 *
 * @param rawBody - The verified request body.
 * @returns The parsed event, with `occurredAt` in epoch milliseconds.
 * @throws When the body isn't JSON or a field the event type needs is missing.
 */
export function parsePaddleEvent(rawBody: string): PaddleEvent {
  const envelope = eventEnvelopeSchema.parse(JSON.parse(rawBody));
  const base = {
    eventId: envelope.event_id,
    occurredAt: Date.parse(envelope.occurred_at),
  };

  if (envelope.event_type === "transaction.completed") {
    const data = transactionDataSchema.parse(envelope.data);
    return {
      ...base,
      currency: data.currency_code ?? null,
      customData: Object.fromEntries(
        Object.entries(data.custom_data ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
      ),
      customerId: data.customer_id ?? null,
      eventType: envelope.event_type,
      kind: "transactionCompleted",
      productIds: data.items.flatMap((item) => (item.price ? [item.price.product_id] : [])),
      total: data.details?.totals?.grand_total ?? data.details?.totals?.total ?? null,
      transactionId: data.id,
    };
  }

  if (envelope.event_type === "adjustment.created" || envelope.event_type === "adjustment.updated") {
    const data = adjustmentDataSchema.parse(envelope.data);
    return {
      ...base,
      action: data.action,
      adjustmentId: data.id,
      currency: data.currency_code ?? data.totals?.currency_code ?? null,
      eventType: envelope.event_type,
      kind: "adjustment",
      status: data.status,
      total: data.totals?.total ?? null,
      transactionId: data.transaction_id,
      type: data.type ?? null,
    };
  }

  return { ...base, eventType: envelope.event_type, kind: "other" };
}
