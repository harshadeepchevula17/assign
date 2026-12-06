# Event Catalogue

All events use the versioned envelope:

```json
{
  "eventId": "uuid",
  "eventType": "PaymentCompleted",
  "eventVersion": "1",
  "timestamp": "ISO-8601",
  "correlationId": "uuid",
  "aggregateId": "uuid",
  "payload": {}
}
```

| Event | Producer | Consumers | Reliability |
| --- | --- | --- | --- |
| CandidateRegistered | Application | Allocation, Notification | Outbox + processed-event idempotency |
| ApplicationSubmitted | Application | Payment, Allocation | Outbox + processed-event idempotency |
| PaymentCompleted/Failed | Payment | Application, Allocation | Unique callback ID, outbox |
| AllocationStarted/Completed | Allocation | Admit Card | Durable queue |
| AdmitCardGenerated/Invalidated | Admit Card | Candidate read model | Priority queue |
| ScanBatchUploaded | Scanning | Scoring | Chunk deduplication |
| AnswerKeyPublished | Scoring | Rescoring worker | Versioned payload |
| ScoringCompleted | Scoring | Result | Outbox |

Consumers acknowledge only after database effects and processed-event recording succeed. Retries use exponential backoff and dead-letter queues after the configured retry budget.
