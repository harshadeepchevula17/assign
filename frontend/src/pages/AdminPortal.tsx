import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, apiMessage, isNotFound } from "../lib/api";
import type { PortalNavItem } from "../components/PortalLayout";
import { PortalLayout } from "../components/PortalLayout";
import { Button, DataTable, EmptyState, Field, LoadingState, MetricCard, Notice, PageHeading, Panel, StatusBadge } from "../components/ui";

type Message = { text: string; tone: "info" | "success" | "warning" | "error" };

const serviceNames = [
  "application", "payment", "allocation", "admit-card", "scanning",
  "scoring", "objection", "result", "notification", "department"
];

const navigation: PortalNavItem[] = [
  { to: "/admin", label: "Overview", mark: "01" },
  { to: "/admin/records", label: "Candidate records", mark: "02" },
  { to: "/admin/payments", label: "Payment monitoring", mark: "03" },
  { to: "/admin/centres", label: "Centres & capacity", mark: "04" },
  { to: "/admin/admit-cards", label: "Admit cards", mark: "05" },
  { to: "/admin/scanning", label: "Scanning", mark: "06" },
  { to: "/admin/evaluation", label: "Evaluation", mark: "07" },
  { to: "/admin/objections", label: "Objections", mark: "08" },
  { to: "/admin/results", label: "Results", mark: "09" },
  { to: "/admin/notifications", label: "Notifications", mark: "10" },
  { to: "/admin/audit", label: "Audit logs", mark: "11" }
];

export function AdminShell() {
  return <PortalLayout role="Administration" title="Examination administration"
    description="Manage examination services and review records returned by connected backend APIs."
    navigation={navigation} />;
}

export function AdminOverview() {
  const health = useQuery({
    queryKey: ["admin-service-health"],
    queryFn: async () => Promise.all(serviceNames.map(async service => {
      try {
        const response = await api.get<{ status: string; service?: string }>(`/${service}/health`);
        return { service, status: response.data.status, available: true };
      } catch {
        return { service, status: "unavailable", available: false };
      }
    })),
    refetchInterval: 10000,
    retry: false
  });
  const availableCount = health.data?.filter(service => service.available).length ?? 0;
  return <div className="page-frame">
    <PageHeading eyebrow="Administration" title="Service overview" description="Current health comes from live service endpoints. No candidate or examination totals are inferred." />
    <div className="metric-grid metric-grid-three">
      <MetricCard label="Service APIs available" value={health.isLoading ? "Checking" : `${availableCount} / ${serviceNames.length}`} detail="Health endpoints polled every 10 seconds" tone={availableCount === serviceNames.length ? "teal" : "navy"} />
      <MetricCard label="Database-backed services" value="3" detail="Application, Payment and Allocation require PostgreSQL" tone="gold" />
      <MetricCard label="Other workflow services" value="7" detail="In-memory persistence unless specifically documented otherwise" tone="slate" />
    </div>
    <Panel title="Service health" description="A service is marked unavailable when its gateway health request fails.">
      {health.isLoading ? <LoadingState label="Checking service health…" /> : health.isError
        ? <Notice tone="error">Unable to retrieve service health.</Notice>
        : <div className="health-grid">{health.data?.map(item => <div className="health-item" key={item.service}>
          <div><strong>{item.service.replace("-", " ")}</strong><span>API health endpoint</span></div>
          <StatusBadge value={item.available ? item.status : "UNAVAILABLE"} />
        </div>)}</div>}
    </Panel>
    <div className="content-grid">
      <Panel title="Workflow operations" description="Open the administrative task that matches the current examination stage.">
        <div className="shortcut-list">
          <Link to="/admin/records">Look up candidate and application records <span>→</span></Link>
          <Link to="/admin/centres">Create an examination centre <span>→</span></Link>
          <Link to="/admin/evaluation">Score an answer sheet <span>→</span></Link>
          <Link to="/admin/results">Create and publish results <span>→</span></Link>
        </div>
      </Panel>
      <Panel title="Known service limitations" description="These UI gaps reflect APIs or storage that do not exist yet.">
        <ul className="limitation-list">
          <li>Exam catalogue and exam creation APIs are not implemented.</li>
          <li>Admit Card, Scanning, Scoring, Objection, Result, Notification and Department currently use process-local state.</li>
          <li>Queue depth, dead-letter counts and audit-log APIs are unavailable.</li>
        </ul>
      </Panel>
    </div>
  </div>;
}

export function AdminRecordsPage() {
  const [candidateId, setCandidateId] = React.useState("");
  const [applicationId, setApplicationId] = React.useState("");
  const [message, setMessage] = React.useState<Message | null>(null);
  const [candidate, setCandidate] = React.useState<{ name: string; email: string; preferences: string[]; accessibility: { groundFloor: boolean; scribe: boolean } } | null>(null);
  const [application, setApplication] = React.useState<{ status: string; preferences: string[]; accessibility: { groundFloor: boolean; scribe: boolean } } | null>(null);
  const [loading, setLoading] = React.useState(false);

  const lookup = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    setCandidate(null);
    setApplication(null);
    try {
      const [candidateResult, applicationResult] = await Promise.all([
        candidateId ? api.get(`/application/candidates/${encodeURIComponent(candidateId)}`) : Promise.resolve(null),
        applicationId ? api.get(`/application/applications/${encodeURIComponent(applicationId)}`) : Promise.resolve(null)
      ]);
      if (!candidateResult && !applicationResult) {
        setMessage({ tone: "warning", text: "Enter a candidate reference or an application reference." });
      } else {
        if (candidateResult) setCandidate(candidateResult.data);
        if (applicationResult) setApplication(applicationResult.data);
        setMessage({ tone: "success", text: "Record lookup completed." });
      }
    } catch (error) {
      setMessage({ tone: isNotFound(error) ? "info" : "error", text: isNotFound(error) ? "No matching record was found." : apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Candidate management" title="Look up records" description="Retrieve individual candidate profiles and submitted applications from the Application API." />
    <Notice tone="warning">The backend does not expose a searchable candidate list or application-management queue. Use a candidate or application reference already provided by the assessment workflow.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Record lookup">
      <form className="form-grid form-grid-two" onSubmit={lookup}>
        <Field label="Candidate reference"><input className="input" value={candidateId} onChange={event => setCandidateId(event.target.value)} /></Field>
        <Field label="Application reference"><input className="input" value={applicationId} onChange={event => setApplicationId(event.target.value)} /></Field>
        <div className="form-actions"><Button type="submit" disabled={loading}>{loading ? "Looking up…" : "Look up records"}</Button></div>
      </form>
      {candidate && <div className="record-result">
        <h3>Candidate profile</h3>
        <div className="detail-grid">
          <div><span>Name</span><strong>{candidate.name}</strong></div>
          <div><span>Email</span><strong>{candidate.email}</strong></div>
          <div><span>Preferences</span><strong>{candidate.preferences.join(" · ") || "Not set"}</strong></div>
          <div><span>Ground-floor seating</span><strong>{candidate.accessibility.groundFloor ? "Requested" : "Not requested"}</strong></div>
        </div>
      </div>}
      {application && <div className="record-result">
        <h3>Submitted application</h3>
        <div className="detail-grid">
          <div><span>Status</span><strong><StatusBadge value={application.status} /></strong></div>
          <div><span>Preferences</span><strong>{application.preferences.join(" · ")}</strong></div>
          <div><span>Ground-floor seating</span><strong>{application.accessibility.groundFloor ? "Requested" : "Not requested"}</strong></div>
          <div><span>Scribe</span><strong>{application.accessibility.scribe ? "Requested" : "Not requested"}</strong></div>
        </div>
      </div>}
    </Panel>
  </div>;
}

export function AdminPaymentsPage() {
  const [paymentId, setPaymentId] = React.useState("");
  const [record, setRecord] = React.useState<{ amount: number; status: string; waived: boolean } | null>(null);
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const lookup = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    setRecord(null);
    try {
      const response = await api.get(`/payment/payments/${encodeURIComponent(paymentId)}`);
      setRecord(response.data);
    } catch (error) {
      setMessage({ tone: isNotFound(error) ? "info" : "error", text: isNotFound(error) ? "No payment record was found." : apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Payment monitoring" title="Payment record lookup" description="Retrieve a payment by its reference and check the recorded amount and status." />
    <Notice>The Payment API has no list, reconciliation, or aggregate-monitoring endpoint. This page does not fabricate payment totals.</Notice>
    <Panel title="Find a payment">
      <form className="form-grid form-grid-two" onSubmit={lookup}>
        <Field label="Payment reference"><input className="input" required value={paymentId} onChange={event => setPaymentId(event.target.value)} /></Field>
        <div className="form-actions"><Button type="submit" disabled={loading}>{loading ? "Searching…" : "Find payment"}</Button></div>
      </form>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {record && <div className="detail-grid">
        <div><span>Amount</span><strong>{record.waived ? "Fee waived" : `₹${record.amount}`}</strong></div>
        <div><span>Status</span><strong><StatusBadge value={record.status} /></strong></div>
        <div><span>Fee waiver</span><strong>{record.waived ? "Yes" : "No"}</strong></div>
      </div>}
    </Panel>
  </div>;
}

export function AdminCentresPage() {
  const [district, setDistrict] = React.useState("");
  const [regularSeats, setRegularSeats] = React.useState("100");
  const [groundFloorSeats, setGroundFloorSeats] = React.useState("20");
  const [shiftName, setShiftName] = React.useState("Morning");
  const [capacity, setCapacity] = React.useState("100");
  const [groundCapacity, setGroundCapacity] = React.useState("20");
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      await api.post("/allocation/centres", {
        district: district.trim(),
        regularSeats: Number(regularSeats),
        groundFloorSeats: Number(groundFloorSeats),
        shifts: [{ name: shiftName.trim(), capacity: Number(capacity), groundFloorCapacity: Number(groundCapacity) }]
      });
      setMessage({ tone: "success", text: "Centre and shift capacity were saved to PostgreSQL by the Allocation service." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Centre allocation" title="Create an examination centre" description="Register district capacity for allocation. The Allocation service stores centre records in PostgreSQL." />
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Centre details" description="Enter available capacity and one initial shift.">
      <form className="form-grid form-grid-two" onSubmit={submit}>
        <Field label="District"><input className="input" required value={district} onChange={event => setDistrict(event.target.value)} /></Field>
        <Field label="Regular seats"><input className="input" type="number" min={0} required value={regularSeats} onChange={event => setRegularSeats(event.target.value)} /></Field>
        <Field label="Ground-floor seats"><input className="input" type="number" min={0} required value={groundFloorSeats} onChange={event => setGroundFloorSeats(event.target.value)} /></Field>
        <Field label="Shift name"><input className="input" required value={shiftName} onChange={event => setShiftName(event.target.value)} /></Field>
        <Field label="Shift capacity"><input className="input" type="number" min={1} required value={capacity} onChange={event => setCapacity(event.target.value)} /></Field>
        <Field label="Ground-floor shift capacity"><input className="input" type="number" min={0} required value={groundCapacity} onChange={event => setGroundCapacity(event.target.value)} /></Field>
        <div className="form-actions"><Button type="submit" disabled={loading}>{loading ? "Saving…" : "Create centre"}</Button></div>
      </form>
    </Panel>
    <Notice tone="warning">Centre listing, editing, and capacity reporting endpoints are not implemented. Seeded and created centres cannot currently be browsed from this portal.</Notice>
  </div>;
}

export function AdminAdmitCardsPage() {
  const [candidateIds, setCandidateIds] = React.useState("");
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const candidates = () => candidateIds.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    const ids = candidates();
    if (!ids.length) {
      setMessage({ tone: "error", text: "Enter at least one candidate reference." });
      return;
    }
    setLoading(true);
    try {
      const response = await api.post<{ status: string; generated: number; duplicates: number }>("/admit-card/admit-cards/bulk", { candidateIds: ids });
      setMessage({ tone: "success", text: `Worker accepted ${ids.length} candidate(s). Current batch status: ${response.data.status}; generated so far: ${response.data.generated}.` });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  const resume = async () => {
    setLoading(true);
    try {
      const response = await api.post<{ status: string; resumed: number }>("/admit-card/admit-cards/bulk/resume", {});
      setMessage({ tone: "success", text: `Worker recovery completed. Remaining cards processed: ${response.data.resumed}.` });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Admit cards" title="Generate candidate cards" description="Submit a batch of candidate references and resume an interrupted batch." />
    <Notice tone="warning">The Admit Card service currently stores cards in process memory; this batch will not survive a service restart. It creates records, not downloadable PDF files.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Bulk generation" description="Enter one candidate reference per line.">
      <form className="form-grid" onSubmit={generate}>
        <Field label="Candidate references">
          <textarea className="textarea" rows={6} required value={candidateIds} onChange={event => setCandidateIds(event.target.value)} placeholder="One candidate reference per line" />
        </Field>
        <div className="form-actions">
          <Button type="submit" disabled={loading}>{loading ? "Submitting…" : "Generate batch"}</Button>
          <Button type="button" variant="secondary" disabled={loading} onClick={resume}>Resume interrupted batch</Button>
        </div>
      </form>
    </Panel>
  </div>;
}

export function AdminScanningPage() {
  const [batchId, setBatchId] = React.useState("");
  const [chunk, setChunk] = React.useState("0");
  const [bytes, setBytes] = React.useState("1024");
  const [sha256, setSha256] = React.useState("");
  const [chunkCount, setChunkCount] = React.useState("1");
  const [corrupt, setCorrupt] = React.useState("0");
  const [batch, setBatch] = React.useState<{ chunks: number[]; receivedBytes: number; complete: boolean; corrupt: number } | null>(null);
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const requireBatch = () => {
    if (!batchId.trim()) throw new Error("Enter a batch reference first.");
    return encodeURIComponent(batchId.trim());
  };
  const refresh = async (id: string) => {
    const response = await api.get(`/scanning/batches/${id}`);
    setBatch(response.data);
  };
  const addChunk = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const id = requireBatch();
      const response = await api.post(`/scanning/batches/${id}/chunks`, {
        chunk: Number(chunk), bytes: Number(bytes), sha256
      });
      await refresh(id);
      setMessage({ tone: "success", text: response.data.duplicate ? "This chunk was already recorded; no duplicate bytes were counted." : "Chunk metadata was recorded." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error && !("response" in error) ? error.message : apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  const complete = async () => {
    setLoading(true);
    try {
      const id = requireBatch();
      await api.post(`/scanning/batches/${id}/complete`, { chunkCount: Number(chunkCount), corruptImages: Number(corrupt) });
      await refresh(id);
      setMessage({ tone: "success", text: "The service confirmed batch completion." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error && !("response" in error) ? error.message : apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Scanning" title="Record scan batch metadata" description="Track image chunk receipt and complete a batch after all chunk numbers are present." />
    <Notice tone="warning">This API records chunk metadata only. It does not upload, store, or inspect actual scanned image files. Batch data is process-local.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Batch reference"><Field label="Batch reference"><input className="input" value={batchId} onChange={event => setBatchId(event.target.value)} /></Field></Panel>
    <div className="content-grid">
      <Panel title="Add received chunk">
        <form className="form-grid" onSubmit={addChunk}>
          <Field label="Chunk number"><input className="input input-short" type="number" min={0} required value={chunk} onChange={event => setChunk(event.target.value)} /></Field>
          <Field label="Byte count"><input className="input input-short" type="number" min={1} required value={bytes} onChange={event => setBytes(event.target.value)} /></Field>
          <Field label="SHA-256 checksum" hint="64 hexadecimal characters."><input className="input" pattern="[a-fA-F0-9]{64}" minLength={64} maxLength={64} required value={sha256} onChange={event => setSha256(event.target.value)} /></Field>
          <Button type="submit" disabled={loading}>Record chunk</Button>
        </form>
      </Panel>
      <Panel title="Complete batch">
        <div className="form-grid">
          <Field label="Expected chunk count"><input className="input input-short" type="number" min={1} required value={chunkCount} onChange={event => setChunkCount(event.target.value)} /></Field>
          <Field label="Corrupt images isolated"><input className="input input-short" type="number" min={0} value={corrupt} onChange={event => setCorrupt(event.target.value)} /></Field>
          <Button type="button" variant="secondary" disabled={loading} onClick={complete}>Validate and complete</Button>
        </div>
      </Panel>
    </div>
    {batch && <Panel title="Batch status">
      <div className="detail-grid">
        <div><span>Status</span><strong><StatusBadge value={batch.complete ? "COMPLETE" : "IN_PROGRESS"} /></strong></div>
        <div><span>Chunks received</span><strong>{batch.chunks.length}</strong></div>
        <div><span>Bytes recorded</span><strong>{batch.receivedBytes.toLocaleString()}</strong></div>
        <div><span>Corrupt images isolated</span><strong>{batch.corrupt}</strong></div>
      </div>
    </Panel>}
  </div>;
}

type Objection = { id: string; candidateId: string; question: number; fee: number; status: string; refundStatus: string };

export function AdminObjectionsPage() {
  const queryClient = useQueryClient();
  const [reason, setReason] = React.useState("Reviewed against the published answer key.");
  const [message, setMessage] = React.useState<Message | null>(null);
  const objections = useQuery({
    queryKey: ["admin-objections"],
    queryFn: async () => (await api.get<Objection[]>("/objection/objections")).data,
    retry: false
  });
  const review = async (item: Objection, decision: "APPROVED" | "REJECTED") => {
    try {
      await api.post(`/objection/objections/${item.id}/review`, { decision, reason });
      setMessage({ tone: "success", text: `Question ${item.question} objection marked ${decision.toLowerCase()}.` });
      await queryClient.invalidateQueries({ queryKey: ["admin-objections"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Objection management" title="Review candidate objections" description="Inspect submitted question challenges and record an administrative decision." />
    <Notice tone="warning">Objection records are process-local. The service marks approved objections as refunded locally; it does not call the Payment refund API or collect the listed objection fee.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Review reason" description="This reason is included with each decision.">
      <Field label="Decision note"><input className="input" minLength={3} value={reason} onChange={event => setReason(event.target.value)} /></Field>
    </Panel>
    <Panel title="Submitted objections">
      {objections.isLoading ? <LoadingState label="Loading objections…" />
        : objections.isError ? <Notice tone="error">{apiMessage(objections.error)}</Notice>
          : <DataTable headings={["Question", "Candidate", "Fee", "Status", "Refund", "Decision"]} emptyMessage="No objections have been submitted.">
            {objections.data?.map(item => <tr key={item.id}>
              <td>Question {item.question}</td>
              <td>{item.candidateId.slice(0, 8)}…</td>
              <td>₹{item.fee}</td>
              <td><StatusBadge value={item.status} /></td>
              <td><StatusBadge value={item.refundStatus} /></td>
              <td><div className="table-actions">
                <Button variant="secondary" disabled={item.status !== "SUBMITTED"} onClick={() => review(item, "APPROVED")}>Approve</Button>
                <Button variant="quiet" disabled={item.status !== "SUBMITTED"} onClick={() => review(item, "REJECTED")}>Reject</Button>
              </div></td>
            </tr>)}
          </DataTable>}
    </Panel>
  </div>;
}

type Delivery = { id: string; candidateId: string; channel: string; status: string; duplicate?: boolean };

export function AdminNotificationsPage() {
  const queryClient = useQueryClient();
  const [candidateId, setCandidateId] = React.useState("");
  const [channel, setChannel] = React.useState<"SMS" | "WHATSAPP">("SMS");
  const [silentDrop, setSilentDrop] = React.useState(false);
  const [message, setMessage] = React.useState<Message | null>(null);
  const deliveries = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: async () => (await api.get<Delivery[]>("/notification/notifications")).data,
    retry: false
  });
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await api.post("/notification/notifications", { candidateId, channel, silentDrop });
      setMessage({ tone: "success", text: "Notification request was accepted by the local Notification service." });
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };
  const reconcile = async (delivery: Delivery) => {
    try {
      await api.post(`/notification/notifications/${delivery.id}/reconcile`, {});
      setMessage({ tone: "success", text: "Delivery reconciliation completed." });
      await queryClient.invalidateQueries({ queryKey: ["admin-notifications"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Notifications" title="Send and reconcile notices" description="Submit a notification request and monitor the recorded local delivery state." />
    <Notice tone="warning">No SMS or WhatsApp provider is configured. “Delivered” is the service’s local simulation, not an external carrier confirmation.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Send a notification">
      <form className="form-grid form-grid-two" onSubmit={send}>
        <Field label="Candidate reference"><input className="input" required value={candidateId} onChange={event => setCandidateId(event.target.value)} /></Field>
        <Field label="Channel"><select className="input" value={channel} onChange={event => setChannel(event.target.value as "SMS" | "WHATSAPP")}><option value="SMS">SMS</option><option value="WHATSAPP">WhatsApp</option></select></Field>
        <label className="check-row"><input type="checkbox" checked={silentDrop} onChange={event => setSilentDrop(event.target.checked)} /> Simulate delivery failure for recovery testing</label>
        <div className="form-actions"><Button type="submit">Submit notification</Button></div>
      </form>
    </Panel>
    <Panel title="Delivery records">
      {deliveries.isLoading ? <LoadingState label="Loading delivery records…" />
        : deliveries.isError ? <Notice tone="error">{apiMessage(deliveries.error)}</Notice>
          : <DataTable headings={["Candidate", "Channel", "Status", "Action"]} emptyMessage="No notification requests are recorded.">
            {deliveries.data?.map(item => <tr key={item.id}>
              <td>{item.candidateId.slice(0, 8)}…</td>
              <td>{item.channel}</td>
              <td><StatusBadge value={item.status} /></td>
              <td><Button variant="secondary" disabled={item.status !== "FAILED"} onClick={() => reconcile(item)}>Retry delivery</Button></td>
            </tr>)}
          </DataTable>}
    </Panel>
  </div>;
}

export function AdminAuditPage() {
  return <div className="page-frame">
    <PageHeading eyebrow="Audit & compliance" title="Audit logs" description="Review administrative actions, access events, and state changes." />
    <EmptyState title="Audit-log API is not implemented">
      <p>The current services do not expose a central audit log or immutable administrator-action history. No log records are fabricated here.</p>
    </EmptyState>
  </div>;
}
