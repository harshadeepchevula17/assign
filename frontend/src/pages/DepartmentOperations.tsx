import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiMessage } from "../lib/api";
import type { PortalNavItem } from "../components/PortalLayout";
import { PortalLayout } from "../components/PortalLayout";
import { Button, DataTable, EmptyState, Field, LoadingState, MetricCard, Notice, PageHeading, Panel, StatusBadge } from "../components/ui";

type Message = { text: string; tone: "info" | "success" | "warning" | "error" };

const departmentNavigation: PortalNavItem[] = [
  { to: "/department", label: "Department overview", mark: "01" }
];

export function DepartmentShell() {
  return <PortalLayout role="Department portal" title="Department coordination"
    description="Review selection deliveries and reconcile records using the Department API."
    navigation={departmentNavigation} />;
}

type DepartmentDelivery = {
  id: string;
  departmentId: string;
  candidateId: string;
  revision: number;
  status: "DELIVERED" | "PENDING";
};

export function DepartmentOverview() {
  const queryClient = useQueryClient();
  const [departmentId, setDepartmentId] = React.useState("");
  const [candidateId, setCandidateId] = React.useState("");
  const [revision, setRevision] = React.useState("1");
  const [offline, setOffline] = React.useState(false);
  const [message, setMessage] = React.useState<Message | null>(null);
  const [requestedId, setRequestedId] = React.useState("");
  const deliveries = useQuery({
    queryKey: ["department-deliveries", requestedId],
    queryFn: async () => (await api.get<DepartmentDelivery[]>(`/department/departments/${encodeURIComponent(requestedId)}/deliveries`)).data,
    enabled: Boolean(requestedId),
    retry: false
  });
  const load = async (event: React.FormEvent) => {
    event.preventDefault();
    const id = departmentId.trim();
    if (!id) {
      setMessage({ tone: "error", text: "Enter the department reference." });
      return;
    }
    setMessage(null);
    setRequestedId(id);
    await queryClient.invalidateQueries({ queryKey: ["department-deliveries", id] });
  };
  const createSelection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!departmentId.trim()) {
      setMessage({ tone: "warning", text: "Enter a department reference before creating a delivery." });
      return;
    }
    try {
      await api.post(`/department/departments/${encodeURIComponent(departmentId.trim())}/selections`, {
        candidateId, revision: Number(revision), offline
      });
      setMessage({ tone: "success", text: offline ? "Selection delivery was queued for reconciliation." : "Selection delivery was recorded." });
      setRequestedId(departmentId.trim());
      await queryClient.invalidateQueries({ queryKey: ["department-deliveries", departmentId.trim()] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };
  const reconcile = async () => {
    if (!departmentId.trim()) return;
    try {
      const response = await api.post<{ changed: number }>(`/department/departments/${encodeURIComponent(departmentId.trim())}/reconcile`, {});
      setMessage({ tone: "success", text: `Reconciliation completed. Deliveries updated: ${response.data.changed}.` });
      setRequestedId(departmentId.trim());
      await queryClient.invalidateQueries({ queryKey: ["department-deliveries", departmentId.trim()] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };
  const pendingCount = deliveries.data?.filter(item => item.status === "PENDING").length ?? 0;
  const deliveredCount = deliveries.data?.filter(item => item.status === "DELIVERED").length ?? 0;

  return <div className="page-frame">
    <PageHeading eyebrow="Department portal" title="Selection delivery overview" description="Load delivery records for a department, submit a selection, and reconcile queued deliveries." />
    <Notice tone="warning">Department deliveries are held in process memory. Examination progress, application statistics, centre allocations and published result reports have no Department API yet.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <Panel title="Department reference" description="Enter the identifier supplied by your organisation.">
      <form className="form-grid form-grid-two" onSubmit={load}>
        <Field label="Department reference"><input className="input" required value={departmentId} onChange={event => setDepartmentId(event.target.value)} /></Field>
        <div className="form-actions"><Button type="submit">Load deliveries</Button></div>
      </form>
    </Panel>
    {requestedId && <>
      <div className="metric-grid metric-grid-three">
        <MetricCard label="Delivery records" value={deliveries.data ? String(deliveries.data.length) : deliveries.isLoading ? "Checking" : "—"} detail="Rows returned by the Department API" tone="navy" />
        <MetricCard label="Delivered" value={deliveries.data ? String(deliveredCount) : "—"} detail="Service-reported delivery state" tone="teal" />
        <MetricCard label="Pending" value={deliveries.data ? String(pendingCount) : "—"} detail="Can be reconciled below" tone={pendingCount ? "gold" : "slate"} />
      </div>
      <Panel title="Selection delivery records">
        {deliveries.isLoading ? <LoadingState label="Loading department deliveries…" />
          : deliveries.isError ? <Notice tone="error">{apiMessage(deliveries.error)}</Notice>
            : <DataTable headings={["Candidate", "Revision", "Delivery status"]} emptyMessage="No selection deliveries have been recorded for this department.">
              {deliveries.data?.map(item => <tr key={item.id}>
                <td>{item.candidateId.slice(0, 8)}…</td>
                <td>{item.revision}</td>
                <td><StatusBadge value={item.status} /></td>
              </tr>)}
            </DataTable>}
        <div className="form-actions"><Button variant="secondary" disabled={!pendingCount} onClick={reconcile}>Reconcile pending deliveries</Button></div>
      </Panel>
    </>}
    <Panel title="Create selection delivery" description="Submit a candidate selection revision to the configured department endpoint.">
      <form className="form-grid form-grid-two" onSubmit={createSelection}>
        <Field label="Candidate reference"><input className="input" required value={candidateId} onChange={event => setCandidateId(event.target.value)} /></Field>
        <Field label="Selection revision"><input className="input" type="number" min={1} required value={revision} onChange={event => setRevision(event.target.value)} /></Field>
        <label className="check-row"><input type="checkbox" checked={offline} onChange={event => setOffline(event.target.checked)} /> Simulate offline recipient; queue for retry</label>
        <div className="form-actions"><Button type="submit">Create selection delivery</Button></div>
      </form>
    </Panel>
  </div>;
}

const operationsNavigation: PortalNavItem[] = [
  { to: "/operations", label: "Service health", mark: "01" },
  { to: "/operations/recovery", label: "Recovery actions", mark: "02" },
  { to: "/operations/events", label: "Events & queues", mark: "03" }
];

export function OperationsShell() {
  return <PortalLayout role="Operations portal" title="Service operations"
    description="Inspect live API health and access explicitly supported local recovery actions."
    navigation={operationsNavigation} />;
}

type HealthRecord = { service: string; status: string; database?: string; crashed?: boolean };

function useServiceHealth() {
  return useQuery({
    queryKey: ["operations-health"],
    queryFn: async () => Promise.all([
      "application", "payment", "allocation", "admit-card", "scanning",
      "scoring", "objection", "result", "notification", "department"
    ].map(async service => {
      try {
        const response = await api.get<HealthRecord>(`/${service}/health`);
        return { ...response.data, service, available: true };
      } catch {
        return { service, status: "unavailable", available: false };
      }
    })),
    refetchInterval: 10000,
    retry: false
  });
}

export function OperationsHealthPage() {
  const health = useServiceHealth();
  const availableCount = health.data?.filter(service => service.available).length ?? 0;
  return <div className="page-frame">
    <PageHeading eyebrow="Operations" title="Service health" description="Live health checks are routed through the local API Gateway." actions={<Button variant="secondary" onClick={() => void health.refetch()}>Refresh</Button>} />
    <div className="metric-grid metric-grid-three">
      <MetricCard label="Available service APIs" value={health.isLoading ? "Checking" : `${availableCount} / 10`} detail="Live health endpoint responses" tone={availableCount === 10 ? "teal" : "navy"} />
      <MetricCard label="PostgreSQL connections" value={health.data ? `${health.data.filter(item => item.database === "connected").length} / 3` : "—"} detail="Application, Payment and Allocation" tone="gold" />
      <MetricCard label="Queue and broker" value="Not observable" detail="No event/queue monitoring endpoint is implemented" tone="slate" />
    </div>
    <Panel title="Service detail" description="A failed health request is shown as unavailable rather than hidden.">
      {health.isLoading ? <LoadingState label="Checking service health…" /> : health.isError
        ? <Notice tone="error">{apiMessage(health.error)}</Notice>
        : <div className="health-grid">{health.data?.map(item => <div className="health-item" key={item.service}>
          <div><strong>{item.service.replace("-", " ")}</strong><span>{item.database ? `Database: ${item.database}` : "Health endpoint"}</span></div>
          <div className="health-item-status"><StatusBadge value={item.available ? item.status : "UNAVAILABLE"} />{typeof item.crashed === "boolean" && <StatusBadge value={item.crashed ? "WORKER_INTERRUPTED" : "WORKER_READY"} />}</div>
        </div>)}</div>}
    </Panel>
    <Notice tone="warning">Health endpoints do not prove RabbitMQ publishing, consumer progress, or database persistence. Those require the separate integration tests and live infrastructure.</Notice>
  </div>;
}

export function OperationsRecoveryPage() {
  const queryClient = useQueryClient();
  const [deliveryId, setDeliveryId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState("");
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["operations-health"] });
  };
  const workerAction = async (action: "crash" | "resume") => {
    setLoading(true);
    try {
      const url = action === "crash"
        ? "/admit-card/admit-cards/worker/crash"
        : "/admit-card/admit-cards/bulk/resume";
      const response = await api.post(url, {});
      setMessage({ tone: "success", text: action === "crash"
        ? `Admit Card worker interruption simulated at checkpoint ${response.data.checkpoint}.`
        : `Admit Card worker recovery completed; ${response.data.resumed} pending card(s) processed.` });
      await refresh();
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  const reconcileNotification = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      await api.post(`/notification/notifications/${encodeURIComponent(deliveryId)}/reconcile`, {});
      setMessage({ tone: "success", text: "Notification delivery retry completed." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  const reconcileDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await api.post<{ changed: number }>(`/department/departments/${encodeURIComponent(departmentId)}/reconcile`, {});
      setMessage({ tone: "success", text: `Department reconciliation completed. Records updated: ${response.data.changed}.` });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };
  return <div className="page-frame">
    <PageHeading eyebrow="Operations recovery" title="Recovery actions" description="Only supported recovery operations are offered. Each action calls the local service API." />
    <Notice tone="warning">Admit Card interruption is a deliberate local test control. Use it only to demonstrate recovery. These services are process-local; recovery does not survive a service restart.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid">
      <Panel title="Admit Card worker" description="Exercise the existing batch checkpoint and resume controls.">
        <div className="form-actions">
          <Button type="button" variant="danger" disabled={loading} onClick={() => workerAction("crash")}>Simulate worker interruption</Button>
          <Button type="button" variant="secondary" disabled={loading} onClick={() => workerAction("resume")}>Resume processing</Button>
        </div>
      </Panel>
      <Panel title="Retry notification delivery" description="Reconcile a failed notification by its delivery reference.">
        <form className="form-grid" onSubmit={reconcileNotification}>
          <Field label="Delivery reference"><input className="input" required value={deliveryId} onChange={event => setDeliveryId(event.target.value)} /></Field>
          <Button type="submit" disabled={loading}>Retry notification</Button>
        </form>
      </Panel>
      <Panel title="Reconcile department selections" description="Complete pending selection deliveries for a department.">
        <form className="form-grid" onSubmit={reconcileDepartment}>
          <Field label="Department reference"><input className="input" required value={departmentId} onChange={event => setDepartmentId(event.target.value)} /></Field>
          <Button type="submit" variant="secondary" disabled={loading}>Reconcile selections</Button>
        </form>
      </Panel>
    </div>
  </div>;
}

export function OperationsEventsPage() {
  return <div className="page-frame">
    <PageHeading eyebrow="Events & queues" title="Event processing status" description="Inspect broker connectivity, consumer progress, retries, and dead-letter queues." />
    <EmptyState title="Queue monitoring is not implemented">
      <p>The services do not expose queue depth, consumer lag, retry counts, dead-letter records, or processed-event status APIs. The health page reports service availability only.</p>
    </EmptyState>
  </div>;
}
