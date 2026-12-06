import { z } from "zod";
import crypto from "node:crypto";
import amqp, { ChannelModel, ConfirmChannel, ConsumeMessage } from "amqplib";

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
  correlationId: string = crypto.randomUUID()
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

export async function publishPersistent(channel: ConfirmChannel, event: EventEnvelope): Promise<void> {
  await publishConfirmed(channel, event);
}

export async function connectConfirmedChannel(url: string): Promise<ConfirmChannel> {
  const connection = await amqp.connect(url);
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange("parikshahub.events", "topic", { durable: true });
  await channel.assertExchange("parikshahub.retry", "direct", { durable: true });
  await channel.assertExchange("parikshahub.dead", "direct", { durable: true });
  return channel;
}

export async function publishConfirmed(channel: ConfirmChannel, event: EventEnvelope): Promise<void> {
  const parsed = eventEnvelopeSchema.parse(event);
  channel.publish(
    "parikshahub.events",
    parsed.eventType,
    Buffer.from(JSON.stringify(parsed)),
    { persistent: true, messageId: parsed.eventId, type: parsed.eventType, correlationId: parsed.correlationId }
  );
  await channel.waitForConfirms();
}

export function createRabbitPublisher(url: string): (event: EventEnvelope) => Promise<void> {
  let connection: ChannelModel | undefined;
  let channel: ConfirmChannel | undefined;
  return async event => {
    try {
      if (!connection || !channel) {
        connection = await amqp.connect(url);
        channel = await connection.createConfirmChannel();
        await channel.assertExchange("parikshahub.events", "topic", { durable: true });
      }
      await publishConfirmed(channel, event);
    } catch (error) {
      await connection?.close().catch(closeError => {
        console.error("failed to close disconnected RabbitMQ publisher", closeError);
      });
      connection = undefined;
      channel = undefined;
      throw error;
    }
  };
}

export type OutboxRow = {
  id: string;
  eventType: string;
  payload: unknown;
  correlationId: string;
};

export async function drainOutbox(options: {
  fetch: () => Promise<OutboxRow[]>;
  markPublished: (id: string) => Promise<unknown>;
  publish: (event: EventEnvelope) => Promise<void>;
  intervalMs?: number;
  signal?: AbortSignal;
}): Promise<void> {
  const intervalMs = options.intervalMs ?? 1000;
  while (!options.signal?.aborted) {
    try {
      const rows = await options.fetch();
      for (const row of rows) {
        const event = eventEnvelopeSchema.parse({
          ...(row.payload as Record<string, unknown>),
          eventId: row.id,
          eventType: row.eventType,
          correlationId: row.correlationId
        });
        await options.publish(event);
        await options.markPublished(row.id);
      }
    } catch (error) {
      console.error("outbox drain failed; events remain eligible for retry", error);
    }
    await delay(intervalMs, options.signal);
  }
}

export async function consumeWithRetry(options: {
  url: string;
  queue: string;
  routingKeys: string[];
  handle: (event: EventEnvelope) => Promise<void>;
  retryDelaysMs?: number[];
  maxRetries?: number;
  signal?: AbortSignal;
}): Promise<void> {
  const retryDelays = options.retryDelaysMs ?? [1000, 5000, 30000];
  const maxRetries = options.maxRetries ?? retryDelays.length;
  const retryQueueNames = retryDelays.map(delayMs => `${options.queue}.retry.${delayMs}`);
  const deadQueue = `${options.queue}.dead`;

  while (!options.signal?.aborted) {
    let connection: Awaited<ReturnType<typeof amqp.connect>> | undefined;
    try {
      connection = await amqp.connect(options.url);
      const channel = await connection.createConfirmChannel();
      channel.prefetch(10);
      await channel.assertExchange("parikshahub.events", "topic", { durable: true });
      await channel.assertExchange("parikshahub.retry", "direct", { durable: true });
      await channel.assertExchange("parikshahub.dead", "direct", { durable: true });
      await channel.assertQueue(options.queue, { durable: true });
      for (const key of options.routingKeys) await channel.bindQueue(options.queue, "parikshahub.events", key);
      await channel.assertQueue(deadQueue, { durable: true });
      await channel.bindQueue(deadQueue, "parikshahub.dead", options.queue);
      for (let index = 0; index < retryDelays.length; index++) {
        const delayMs = retryDelays[index];
        const retryQueue = retryQueueNames[index];
        await channel.assertQueue(retryQueue, {
          durable: true,
          messageTtl: delayMs,
          deadLetterExchange: "parikshahub.events",
          deadLetterRoutingKey: options.routingKeys[0]
        });
        await channel.bindQueue(retryQueue, "parikshahub.retry", `${options.queue}.${delayMs}`);
      }

      await channel.consume(options.queue, message => {
        if (!message) return;
        void handleMessage(channel, message, options, retryDelays, maxRetries);
      }, { noAck: false });

      await waitForAbort(options.signal);
      await channel.close();
    } catch (error) {
      if (!options.signal?.aborted) {
        console.error(`consumer ${options.queue} disconnected; reconnecting`, error);
        await delay(1000, options.signal);
      }
    } finally {
      if (connection) await connection.close().catch(error => {
        console.error(`failed to close ${options.queue} connection`, error);
      });
    }
  }
}

async function handleMessage(
  channel: ConfirmChannel,
  message: ConsumeMessage,
  options: { queue: string; handle: (event: EventEnvelope) => Promise<void> },
  retryDelays: number[],
  maxRetries: number
) {
  try {
    const body = JSON.parse(message.content.toString());
    const event = eventEnvelopeSchema.parse(body);
    await options.handle(event);
    channel.ack(message);
  } catch (error) {
    const attempt = Number(message.properties.headers?.["x-retry-count"] ?? 0);
    console.error(`consumer ${options.queue} failed processing event`, error);
    if (attempt >= maxRetries) {
      channel.publish("parikshahub.dead", options.queue, message.content, {
        persistent: true,
        messageId: message.properties.messageId,
        headers: { ...message.properties.headers, "x-retry-count": attempt }
      });
    } else {
      const delayMs = retryDelays[Math.min(attempt, retryDelays.length - 1)];
      channel.publish("parikshahub.retry", `${options.queue}.${delayMs}`, message.content, {
        persistent: true,
        messageId: message.properties.messageId,
        headers: { ...message.properties.headers, "x-retry-count": attempt + 1 }
      });
    }
    await channel.waitForConfirms();
    channel.ack(message);
  }
}

function delay(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(resolve, milliseconds);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

function waitForAbort(signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise(() => undefined);
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
}
