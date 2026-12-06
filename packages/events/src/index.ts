import { z } from "zod";
import crypto from "node:crypto";

export const eventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.string().min(1),
  eventVersion: z.string().regex(/^1(?:\.\d+){0,2}$/),
  timestamp: z.string().datetime(),
  correlationId: z.string().min(1),
  aggregateId: z.string().min(1),
  payload: z.record(z.unknown())
});

export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

export function createEvent(
  eventType: string,
  aggregateId: string,
  payload: Record<string, unknown>,
  correlationId = crypto.randomUUID()
): EventEnvelope {
  return {
    eventId: crypto.randomUUID(),
    eventType,
    eventVersion: "1",
    timestamp: new Date().toISOString(),
    correlationId,
    aggregateId,
    payload
  };
}

export async function publishPersistent(
  channel: { assertExchange: (...args: unknown[]) => unknown; publish: (...args: unknown[]) => boolean },
  event: EventEnvelope
) {
  await channel.assertExchange("parikshahub.events", "topic", { durable: true });
  channel.publish(
    "parikshahub.events",
    event.eventType,
    Buffer.from(JSON.stringify(eventEnvelopeSchema.parse(event))),
    { persistent: true, messageId: event.eventId, type: event.eventType }
  );
}
