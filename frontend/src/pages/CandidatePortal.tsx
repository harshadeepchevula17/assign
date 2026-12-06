import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, apiMessage, isNotFound } from "../lib/api";
import { useCandidateWorkspace } from "../context/CandidateWorkspace";
import type { PortalNavItem } from "../components/PortalLayout";
import { PortalLayout } from "../components/PortalLayout";
import { Button, EmptyState, Field, LoadingState, MetricCard, Notice, PageHeading, Panel, StatusBadge } from "../components/ui";

type Message = { text: string; tone: "info" | "success" | "warning" | "error" };

type CandidateProfileData = {
  id: string;
  email: string;
  name: string;
  preferences: string[];
  accessibility: { groundFloor: boolean; scribe: boolean };
};

type PaymentData = {
  id: string;
  applicationId: string;
  amount: number;
  status: string;
  waived: boolean;
};

type AllocationData = {
  applicationId: string;
  centreId: string;
  shiftId: string;
  accessibilityAdjusted: boolean;
  allocatedAt: string;
};

const navigation: PortalNavItem[] = [
  { to: "/candidate", label: "My dashboard", mark: "01" },
  { to: "/candidate/profile", label: "Account & profile", mark: "02" },
  { to: "/candidate/application", label: "Application", mark: "03" },
  { to: "/candidate/payment", label: "Payment", mark: "04" },
  { to: "/candidate/centre", label: "Centre & admit card", mark: "05" },
  { to: "/candidate/examination", label: "Examination status", mark: "06" },
  { to: "/candidate/objections", label: "Answer key & objections", mark: "07" },
  { to: "/candidate/results", label: "Results", mark: "08" },
  { to: "/candidate/notifications", label: "Notifications", mark: "09" }
];

export function CandidateShell() {
  return <PortalLayout
    role="Candidate portal"
    title="Candidate services"
    description="Manage your examination account and follow each available application step."
    navigation={navigation}
  />;
}

function parseDistricts(value: string) {
  return value.split(",").map(item => item.trim()).filter(Boolean);
}

function CandidateRequired({ children }: React.PropsWithChildren) {
  const { workspace } = useCandidateWorkspace();
  if (!workspace.candidateId) {
    return <EmptyState title="Sign in to continue">
      <p>Your candidate account is needed to access this part of the application.</p>
      <Link className="button button-primary" to="/candidate/profile">Register or sign in</Link>
    </EmptyState>;
  }
  return <>{children}</>;
}

export function CandidateDashboard() {
  const { workspace } = useCandidateWorkspace();
  const profile = useQuery({
    queryKey: ["candidate-profile", workspace.candidateId],
    queryFn: async () => (await api.get<CandidateProfileData>(`/application/candidates/${workspace.candidateId}`)).data,
    enabled: Boolean(workspace.candidateId),
    retry: false
  });
  const application = useQuery({
    queryKey: ["candidate-application", workspace.applicationId],
    queryFn: async () => (await api.get(`/application/applications/${workspace.applicationId}`)).data,
    enabled: Boolean(workspace.applicationId),
    retry: false
  });
  const payment = useQuery({
    queryKey: ["candidate-payment", workspace.paymentId],
    queryFn: async () => (await api.get<PaymentData>(`/payment/payments/${workspace.paymentId}`)).data,
    enabled: Boolean(workspace.paymentId),
    retry: false
  });
  const allocation = useQuery({
    queryKey: ["candidate-allocation", workspace.applicationId],
    queryFn: async () => (await api.get<AllocationData>(`/allocation/allocations/${workspace.applicationId}`)).data,
    enabled: Boolean(workspace.applicationId),
    retry: false
  });
  const tasks = [
    { title: "Account", text: workspace.candidateId ? profile.data?.name || "Account registered" : "Create your candidate account", status: workspace.candidateId ? profile.isError ? "UNAVAILABLE" : "READY" : "NOT STARTED", link: "/candidate/profile" },
    { title: "Application", text: workspace.applicationId ? "Application record" : "Enter district preferences", status: workspace.applicationId ? application.isError ? "UNAVAILABLE" : application.data?.status || "LOADING" : "NOT STARTED", link: "/candidate/application" },
    { title: "Payment", text: workspace.paymentId ? "Fee payment" : "Payment begins after submission", status: payment.isError ? "UNAVAILABLE" : payment.data?.status || "NOT STARTED", link: "/candidate/payment" },
    { title: "Centre", text: workspace.applicationId ? allocation.data?.centreId || "Centre allocation" : "Available after application", status: allocation.data ? "READY" : allocation.isError && !isNotFound(allocation.error) ? "UNAVAILABLE" : "PENDING", link: "/candidate/centre" }
  ];

  return <div className="page-frame">
    <PageHeading eyebrow="Candidate workspace" title={`Welcome${workspace.candidateName ? `, ${workspace.candidateName}` : ""}`}
      description="Your examination journey, current application status, and next available actions." />
    {!workspace.candidateId && <Notice>
      <strong>Start with your account.</strong> Register or sign in to link this browser to your candidate record.
    </Notice>}
    {profile.isError && workspace.candidateId && <Notice tone="error">{apiMessage(profile.error)}</Notice>}
    {application.isError && <Notice tone="error">{apiMessage(application.error)}</Notice>}
    {payment.isError && <Notice tone="error">{apiMessage(payment.error)}</Notice>}
    {allocation.isError && !isNotFound(allocation.error) && <Notice tone="error">{apiMessage(allocation.error)}</Notice>}
    <div className="metric-grid">
      <MetricCard label="Candidate account" value={workspace.candidateId ? "Linked" : "Not linked"} detail={workspace.candidateId ? "Profile record available" : "Register or sign in to continue"} tone="navy" />
      <MetricCard label="Application" value={workspace.applicationId ? application.data?.status || "Checking" : "Not submitted"} detail={workspace.applicationId ? "Status from the Application service" : "Your district preferences are not yet submitted"} tone="teal" />
      <MetricCard label="Payment" value={payment.data?.status || workspace.paymentStatus || "Not started"} detail="Status from the Payment service" tone="gold" />
      <MetricCard label="Centre allocation" value={allocation.data ? "Allocated" : allocation.isLoading && workspace.applicationId ? "Checking" : "Not allocated"} detail={allocation.data ? "Allocation record is available" : "Requires a submitted application and completed payment"} tone="slate" />
    </div>
    <Panel title="Application progress" description="Only statuses returned by connected services are shown.">
      <ol className="journey-list">
        {tasks.map((task, index) => <li className="journey-step" key={task.title}>
          <span className={`journey-number${task.status === "READY" || task.status === "SUBMITTED" || task.status === "APPROVED" || task.status === "COMPLETED" ? " journey-number-done" : ""}`}>{String(index + 1).padStart(2, "0")}</span>
          <div className="journey-content"><strong>{task.title}</strong><span>{task.text}</span></div>
          <StatusBadge value={task.status} />
          <Link className="text-link" to={task.link}>Open</Link>
        </li>)}
      </ol>
    </Panel>
    <Panel title="Available examinations" description="Examination listings must come from the examination service.">
      <EmptyState title="Examination catalogue is not connected">
        <p>No examination-listing endpoint exists yet. The application form currently records district preferences, not an examination choice.</p>
      </EmptyState>
    </Panel>
    <div className="action-row">
      <Link className="button button-primary" to="/candidate/profile">Account & profile</Link>
      <Link className="button button-secondary" to="/candidate/application">Continue application</Link>
    </div>
  </div>;
}

export function CandidateProfilePage() {
  const { workspace, updateWorkspace, clearWorkspace } = useCandidateWorkspace();
  const queryClient = useQueryClient();
  const [mode, setMode] = React.useState<"register" | "login">("register");
  const [name, setName] = React.useState(workspace.candidateName);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [districts, setDistricts] = React.useState(workspace.preferences.join(", "));
  const [groundFloor, setGroundFloor] = React.useState(workspace.groundFloor);
  const [scribe, setScribe] = React.useState(workspace.scribe);
  const [message, setMessage] = React.useState<Message | null>(null);

  const profile = useQuery({
    queryKey: ["candidate-profile", workspace.candidateId],
    queryFn: async () => (await api.get<CandidateProfileData>(`/application/candidates/${workspace.candidateId}`)).data,
    enabled: Boolean(workspace.candidateId),
    retry: false
  });

  React.useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.name);
    setEmail(profile.data.email);
    setDistricts(profile.data.preferences.join(", "));
    setGroundFloor(profile.data.accessibility.groundFloor);
    setScribe(profile.data.accessibility.scribe);
    updateWorkspace({
      candidateName: profile.data.name,
      preferences: profile.data.preferences,
      groundFloor: profile.data.accessibility.groundFloor,
      scribe: profile.data.accessibility.scribe
    });
  }, [profile.data, updateWorkspace]);

  const authenticate = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    try {
      if (mode === "register") {
        const response = await api.post<{ id: string; name: string; email: string }>("/application/register", { name, email, password });
        localStorage.setItem("pariksha-token", (response.data as { token?: string }).token || "");
        updateWorkspace({
          candidateId: response.data.id,
          candidateName: response.data.name,
          applicationId: "",
          paymentId: "",
          paymentStatus: ""
        });
        setMode("login");
        setMessage({ tone: "success", text: "Account created. Sign in with the same email and password to continue." });
      } else {
        const response = await api.post<{ token: string; candidateId: string }>("/application/login", { email, password });
        localStorage.setItem("pariksha-token", response.data.token);
        const changedAccount = workspace.candidateId && workspace.candidateId !== response.data.candidateId;
        updateWorkspace({
          candidateId: response.data.candidateId,
          ...(changedAccount ? { applicationId: "", paymentId: "", paymentStatus: "" } : {})
        });
        await queryClient.invalidateQueries({ queryKey: ["candidate-profile", response.data.candidateId] });
        setMessage({ tone: "success", text: "You are signed in. Your candidate profile is now linked." });
      }
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const preferenceList = parseDistricts(districts);
    if (preferenceList.length !== 3 || new Set(preferenceList).size !== 3) {
      setMessage({ tone: "error", text: "Enter three different district preferences, separated by commas." });
      return;
    }
    try {
      const response = await api.put<CandidateProfileData>(`/application/candidates/${workspace.candidateId}/profile`, {
        name,
        preferences: preferenceList,
        accessibility: { groundFloor, scribe }
      });
      updateWorkspace({
        candidateName: response.data.name,
        preferences: response.data.preferences,
        groundFloor,
        scribe
      });
      setMessage({ tone: "success", text: "Profile and preferences saved." });
      await queryClient.invalidateQueries({ queryKey: ["candidate-profile", workspace.candidateId] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Candidate account" title="Registration & profile" description="Create an account or sign in, then keep your contact details and accessibility preferences current."
      actions={workspace.candidateId ? <Button variant="quiet" onClick={() => { clearWorkspace(); setMessage({ tone: "info", text: "You have signed out on this browser." }); }}>Sign out</Button> : undefined} />
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid content-grid-wide">
      <Panel title={mode === "register" ? "Create candidate account" : "Sign in"}
        description="Use a valid email address. Passwords must contain at least eight characters.">
        <form className="form-grid" onSubmit={authenticate}>
          {mode === "register" && <Field label="Full name">
            <input className="input" autoComplete="name" minLength={2} required value={name} onChange={event => setName(event.target.value)} />
          </Field>}
          <Field label="Email address">
            <input className="input" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} />
          </Field>
          <Field label="Password" hint={mode === "register" ? "At least 8 characters." : undefined}>
            <input className="input" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 8 : undefined} required value={password} onChange={event => setPassword(event.target.value)} />
          </Field>
          <div className="form-actions">
            <Button type="submit">{mode === "register" ? "Create account" : "Sign in"}</Button>
            <Button type="button" variant="quiet" onClick={() => { setMode(mode === "register" ? "login" : "register"); setMessage(null); }}>
              {mode === "register" ? "I already have an account" : "Create a new account"}
            </Button>
          </div>
        </form>
      </Panel>
      <Panel title="Profile information" description="Your profile is loaded from the Application service.">
        {!workspace.candidateId
          ? <EmptyState title="Sign in to view your profile"><p>Your profile is not stored in this browser yet.</p></EmptyState>
          : profile.isLoading
            ? <LoadingState label="Loading your profile…" />
            : profile.isError
              ? <Notice tone="error">{apiMessage(profile.error)}</Notice>
              : <form className="form-grid" onSubmit={saveProfile}>
                <Field label="Full name"><input className="input" minLength={2} required value={name} onChange={event => setName(event.target.value)} /></Field>
                <Field label="Email address"><input className="input" type="email" readOnly value={profile.data?.email || email} /></Field>
                <Field label="District preferences" hint="Enter exactly three different districts, in order.">
                  <input className="input" value={districts} onChange={event => setDistricts(event.target.value)} placeholder="District one, District two, District three" />
                </Field>
                <fieldset className="choice-group">
                  <legend>Accessibility requirements</legend>
                  <label className="check-row"><input type="checkbox" checked={groundFloor} onChange={event => setGroundFloor(event.target.checked)} /> Ground-floor seating</label>
                  <label className="check-row"><input type="checkbox" checked={scribe} onChange={event => setScribe(event.target.checked)} /> Scribe required</label>
                </fieldset>
                <div className="form-actions"><Button type="submit">Save profile</Button></div>
              </form>}
      </Panel>
    </div>
  </div>;
}

export function CandidateApplicationPage() {
  const { workspace, updateWorkspace } = useCandidateWorkspace();
  const queryClient = useQueryClient();
  const [districts, setDistricts] = React.useState(workspace.preferences.join(", "));
  const [groundFloor, setGroundFloor] = React.useState(workspace.groundFloor);
  const [scribe, setScribe] = React.useState(workspace.scribe);
  const [message, setMessage] = React.useState<Message | null>(null);
  const application = useQuery({
    queryKey: ["candidate-application", workspace.applicationId],
    queryFn: async () => (await api.get(`/application/applications/${workspace.applicationId}`)).data,
    enabled: Boolean(workspace.applicationId),
    retry: false
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const preferenceList = parseDistricts(districts);
    if (preferenceList.length !== 3 || new Set(preferenceList).size !== 3) {
      setMessage({ tone: "error", text: "Enter three different district preferences, separated by commas." });
      return;
    }
    if (!workspace.candidateId) {
      setMessage({ tone: "warning", text: "Register or sign in before submitting an application." });
      return;
    }
    try {
      const response = await api.post<{ id: string; status: string }>("/application/applications", {
        candidateId: workspace.candidateId,
        preferences: preferenceList,
        accessibility: { groundFloor, scribe }
      });
      updateWorkspace({
        applicationId: response.data.id,
        preferences: preferenceList,
        groundFloor,
        scribe
      });
      setMessage({ tone: "success", text: "Your application was submitted to the Application service." });
      await queryClient.invalidateQueries({ queryKey: ["candidate-application"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Application" title="Submit your application" description="Enter your ordered district preferences and any accessibility requirements." />
    {!workspace.candidateId && <Notice tone="warning">You need a candidate account before submitting. <Link to="/candidate/profile">Register or sign in</Link>.</Notice>}
    <Notice>
      <strong>Examination selection is not available yet.</strong> The current Application API accepts district preferences only; it has no examination catalogue or exam-selection field.
    </Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    {workspace.applicationId ? application.isLoading
      ? <LoadingState label="Loading your submitted application…" />
      : application.isError
        ? <Notice tone="error">{apiMessage(application.error)}</Notice>
        : <Panel title="Submitted application" description="This record is retrieved from the Application service.">
          <div className="detail-grid">
            <div><span>Application status</span><strong><StatusBadge value={application.data?.status || "UNKNOWN"} /></strong></div>
            <div><span>District preferences</span><strong>{workspace.preferences.join(" · ") || "Saved with application"}</strong></div>
            <div><span>Ground-floor seating</span><strong>{workspace.groundFloor ? "Requested" : "Not requested"}</strong></div>
            <div><span>Scribe</span><strong>{workspace.scribe ? "Requested" : "Not requested"}</strong></div>
          </div>
        </Panel>
      : <Panel title="Application details" description="Preferences are saved in the application record. Review them before submitting.">
        <form className="form-grid" onSubmit={submit}>
          <Field label="District preferences" hint="Exactly three different districts, ordered by preference.">
            <input className="input" required value={districts} onChange={event => setDistricts(event.target.value)} placeholder="North, Central, South" />
          </Field>
          <fieldset className="choice-group">
            <legend>Accessibility requirements</legend>
            <label className="check-row"><input type="checkbox" checked={groundFloor} onChange={event => setGroundFloor(event.target.checked)} /> Ground-floor seating</label>
            <label className="check-row"><input type="checkbox" checked={scribe} onChange={event => setScribe(event.target.checked)} /> Scribe required</label>
          </fieldset>
          <div className="form-actions"><Button type="submit" disabled={!workspace.candidateId}>Submit application</Button></div>
        </form>
      </Panel>}
  </div>;
}

export function CandidatePaymentPage() {
  const { workspace, updateWorkspace } = useCandidateWorkspace();
  const queryClient = useQueryClient();
  const [message, setMessage] = React.useState<Message | null>(null);
  const payment = useQuery({
    queryKey: ["candidate-payment", workspace.paymentId],
    queryFn: async () => (await api.get<PaymentData>(`/payment/payments/${workspace.paymentId}`)).data,
    enabled: Boolean(workspace.paymentId),
    retry: false
  });

  const initiate = async () => {
    if (!workspace.applicationId) {
      setMessage({ tone: "warning", text: "Submit an application before starting payment." });
      return;
    }
    try {
      const response = await api.post<PaymentData & { duplicate?: boolean }>("/payment/payments", {
        applicationId: workspace.applicationId,
        idempotencyKey: `candidate-portal-${workspace.applicationId}`
      });
      updateWorkspace({ paymentId: response.data.id, paymentStatus: response.data.status });
      setMessage({ tone: "success", text: response.data.duplicate ? "Existing payment found for this application." : "Payment request created." });
      await queryClient.invalidateQueries({ queryKey: ["candidate-payment"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  const simulateCallback = async () => {
    if (!workspace.paymentId) return;
    try {
      const response = await api.post<{ status: string }>(`/payment/payments/${workspace.paymentId}/callback`, {
        callbackId: crypto.randomUUID(),
        status: "COMPLETED"
      });
      updateWorkspace({ paymentStatus: response.data.status });
      setMessage({ tone: "success", text: "The local payment callback was accepted." });
      await queryClient.invalidateQueries({ queryKey: ["candidate-payment"] });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Payment" title="Application fee" description="Review the payment status connected to your submitted application." />
    <Notice tone="warning">
      This environment exposes a local callback endpoint, not a payment provider. The success action below is explicitly a development simulation; no real charge is made.
    </Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    {!workspace.applicationId
      ? <EmptyState title="Application required"><p>Submit an application before requesting a payment.</p><Link className="button button-primary" to="/candidate/application">Open application</Link></EmptyState>
      : <Panel title="Payment record" description="The amount and status below come from the Payment API.">
        {payment.isLoading && <LoadingState label="Loading payment status…" />}
        {payment.isError && !isNotFound(payment.error) && <Notice tone="error">{apiMessage(payment.error)}</Notice>}
        {payment.data
          ? <div className="detail-grid">
            <div><span>Fee amount</span><strong>{payment.data.amount === 0 ? "Waived" : `₹${payment.data.amount}`}</strong></div>
            <div><span>Payment status</span><strong><StatusBadge value={payment.data.status} /></strong></div>
            <div><span>Fee waiver</span><strong>{payment.data.waived ? "Approved" : "Not applied"}</strong></div>
          </div>
          : !payment.isLoading && <EmptyState title="No payment has been created">
            <p>Request a payment to continue to centre allocation.</p>
          </EmptyState>}
        <div className="form-actions">
          {!payment.data && <Button onClick={initiate}>Request application payment</Button>}
          {payment.data?.status === "INITIATED" && <Button variant="secondary" onClick={simulateCallback}>Simulate gateway success callback</Button>}
        </div>
      </Panel>}
  </div>;
}

export function CandidateCentrePage() {
  const { workspace } = useCandidateWorkspace();
  const queryClient = useQueryClient();
  const [message, setMessage] = React.useState<Message | null>(null);
  const payment = useQuery({
    queryKey: ["candidate-payment", workspace.paymentId],
    queryFn: async () => (await api.get<PaymentData>(`/payment/payments/${workspace.paymentId}`)).data,
    enabled: Boolean(workspace.paymentId),
    retry: false
  });
  const allocation = useQuery({
    queryKey: ["candidate-allocation", workspace.applicationId],
    queryFn: async () => (await api.get<AllocationData>(`/allocation/allocations/${workspace.applicationId}`)).data,
    enabled: Boolean(workspace.applicationId),
    retry: false
  });
  const card = useQuery({
    queryKey: ["candidate-admit-card", workspace.candidateId],
    queryFn: async () => (await api.get<{ status: string; version: number }>(`/admit-card/admit-cards/${workspace.candidateId}`)).data,
    enabled: Boolean(workspace.candidateId),
    retry: false
  });

  const allocate = async () => {
    if (!workspace.applicationId || !workspace.candidateId) {
      setMessage({ tone: "warning", text: "A candidate account and submitted application are required." });
      return;
    }
    try {
      const currentPayment = await payment.refetch();
      if (currentPayment.data?.status !== "COMPLETED") {
        setMessage({ tone: "warning", text: "Complete payment before requesting centre allocation." });
        return;
      }
      const response = await api.post<AllocationData>("/allocation/allocation/allocate", {
        applicationId: workspace.applicationId,
        candidateId: workspace.candidateId,
        preferences: workspace.preferences,
        accessibility: { groundFloor: workspace.groundFloor, scribe: workspace.scribe }
      });
      setMessage({ tone: "success", text: "Centre allocation is confirmed." });
      await queryClient.invalidateQueries({ queryKey: ["candidate-allocation", workspace.applicationId] });
      return response.data;
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  const verifyCard = async () => {
    try {
      const response = await api.get<{ valid: boolean }>("/admit-card/admit-cards/" + workspace.candidateId + "/verify");
      setMessage({ tone: response.data.valid ? "success" : "warning", text: response.data.valid ? "The Admit Card service confirms a valid card record." : "No valid admit card is available yet." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Centre & admit card" title="Examination arrangements" description="Check your assigned centre and the current admit-card record." />
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid">
      <Panel title="Centre allocation" description="Allocation is read from the Allocation service.">
        {!workspace.applicationId
          ? <EmptyState title="Application required"><p>Your centre can be assigned after an application is submitted and payment is complete.</p></EmptyState>
          : allocation.isLoading
            ? <LoadingState label="Checking centre allocation…" />
            : allocation.data
              ? <div className="detail-grid">
                <div><span>Centre code</span><strong>{allocation.data.centreId}</strong></div>
                <div><span>Shift reference</span><strong>{allocation.data.shiftId}</strong></div>
                <div><span>Accessibility adjustment</span><strong>{allocation.data.accessibilityAdjusted ? "Included" : "Not requested"}</strong></div>
                <div><span>Allocation status</span><strong><StatusBadge value="ALLOCATED" /></strong></div>
              </div>
              : isNotFound(allocation.error)
                ? <EmptyState title="Centre not assigned yet"><p>Complete payment, then request allocation using your submitted district preferences.</p></EmptyState>
                : allocation.isError && <Notice tone="error">{apiMessage(allocation.error)}</Notice>}
        {!allocation.data && <Button onClick={allocate} disabled={!workspace.applicationId}>Request centre allocation</Button>}
      </Panel>
      <Panel title="Admit card record" description="The current API verifies a card record but does not produce a downloadable PDF.">
        {!workspace.candidateId
          ? <EmptyState title="Sign in to check your card"><p>Your card is linked to your candidate account.</p></EmptyState>
          : card.isLoading
            ? <LoadingState label="Checking admit-card service…" />
            : card.data
              ? <div className="detail-grid">
                <div><span>Card status</span><strong><StatusBadge value={card.data.status} /></strong></div>
                <div><span>Record version</span><strong>{card.data.version}</strong></div>
              </div>
              : isNotFound(card.error)
                ? <EmptyState title="No admit-card record found"><p>Admit-card generation is managed by the examination administrator.</p></EmptyState>
                : card.isError && <Notice tone="error">{apiMessage(card.error)}</Notice>}
        {workspace.candidateId && <Button variant="secondary" onClick={verifyCard}>Verify card record</Button>}
        <p className="field-hint">PDF generation and download are not implemented by the current Admit Card API.</p>
      </Panel>
    </div>
  </div>;
}

export function CandidateExaminationPage() {
  return <div className="page-frame">
    <PageHeading eyebrow="Examination" title="Examination status" description="Check examination dates, shift instructions, and attendance when those services are connected." />
    <EmptyState title="Examination schedule is not available">
      <p>No schedule, attendance, or examination-day status API is implemented. No dates or instructions are shown as placeholders.</p>
    </EmptyState>
  </div>;
}

export function CandidateObjectionsPage() {
  const { workspace } = useCandidateWorkspace();
  const [question, setQuestion] = React.useState("");
  const [message, setMessage] = React.useState<Message | null>(null);
  const [submitted, setSubmitted] = React.useState<{ question: number; status: string; fee: number } | null>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const questionNumber = Number(question);
    if (!workspace.candidateId) {
      setMessage({ tone: "warning", text: "Sign in to submit an objection." });
      return;
    }
    if (!Number.isInteger(questionNumber) || questionNumber < 1 || questionNumber > 150) {
      setMessage({ tone: "error", text: "Enter a question number from 1 to 150." });
      return;
    }
    try {
      const response = await api.post<{ question: number; status: string; fee: number }>("/objection/objections", {
        candidateId: workspace.candidateId,
        question: questionNumber
      });
      setSubmitted(response.data);
      setMessage({ tone: "success", text: "Your objection was recorded by the Objection service." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Answer key & objections" title="Review and raise a question" description="The answer-key view and objection submission endpoint are separate capabilities." />
    <Notice tone="warning">
      The current Scoring API can publish answer-key changes but has no candidate-facing answer-key read endpoint. Objections can be recorded, but the listed ₹100 fee is not connected to payment collection or refund settlement.
    </Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid">
      <Panel title="Published answer key" description="Answer-key publication is managed by the administrator.">
        <EmptyState title="Candidate answer-key view is not implemented">
          <p>The backend currently accepts answer-key updates; it does not expose a published key for candidates to review.</p>
        </EmptyState>
      </Panel>
      <Panel title="Submit an objection" description="Select the question number you want the examination team to review.">
        {!workspace.candidateId && <Notice tone="warning">Sign in to link the objection to your candidate record.</Notice>}
        <form className="form-grid" onSubmit={submit}>
          <Field label="Question number" hint="Enter a number from 1 to 150.">
            <input className="input input-short" type="number" min={1} max={150} required value={question} onChange={event => setQuestion(event.target.value)} />
          </Field>
          <div className="form-actions"><Button type="submit" disabled={!workspace.candidateId}>Submit objection</Button></div>
        </form>
        {submitted && <div className="receipt-card">
          <span className="receipt-kicker">Submission receipt</span>
          <strong>Question {submitted.question}</strong>
          <span>Status: <StatusBadge value={submitted.status} /></span>
          <span>Listed service fee: ₹{submitted.fee}</span>
        </div>}
      </Panel>
    </div>
  </div>;
}

export function CandidateResultsPage() {
  const { workspace } = useCandidateWorkspace();
  const [requested, setRequested] = React.useState(false);
  const result = useQuery({
    queryKey: ["candidate-result", workspace.candidateId],
    queryFn: async () => (await api.get<{
      normalised: number;
      wrong: number;
      rank: number | null;
      revision: number;
      published: boolean;
      reason: string;
    }>(`/result/results/${workspace.candidateId}`)).data,
    enabled: requested && Boolean(workspace.candidateId),
    retry: false
  });

  return <div className="page-frame">
    <PageHeading eyebrow="Results" title="View examination result" description="Results are retrieved from the Result service after publication." />
    {!workspace.candidateId
      ? <EmptyState title="Sign in to check a result"><p>Your result lookup requires a linked candidate account.</p><Link className="button button-primary" to="/candidate/profile">Register or sign in</Link></EmptyState>
      : <>
        <div className="action-row"><Button onClick={() => { setRequested(true); void result.refetch(); }}>Check published result</Button></div>
        {result.isFetching && <LoadingState label="Checking the Result service…" />}
        {result.isError && <Notice tone={isNotFound(result.error) ? "info" : "error"}>{isNotFound(result.error) ? "No published result is available for this account yet." : apiMessage(result.error)}</Notice>}
        {result.data && <Panel title="Published result" description="This result record was returned by the Result service.">
          <div className="result-highlight">
            <span>Normalised score</span><strong>{result.data.normalised.toFixed(2)}</strong>
          </div>
          <div className="detail-grid">
            <div><span>Merit rank</span><strong>{result.data.rank ?? "Not assigned"}</strong></div>
            <div><span>Incorrect answers</span><strong>{result.data.wrong}</strong></div>
            <div><span>Revision</span><strong>{result.data.revision}</strong></div>
            <div><span>Publication</span><strong><StatusBadge value={result.data.published ? "PUBLISHED" : "PENDING"} /></strong></div>
          </div>
          <p className="result-reason">{result.data.reason}</p>
        </Panel>}
      </>}
    <Notice tone="warning">Result storage and ranking are currently process-local in the Result service. Do not treat this as a persistent or production result record.</Notice>
  </div>;
}

export function CandidateNotificationsPage() {
  return <div className="page-frame">
    <PageHeading eyebrow="Notifications" title="Candidate notifications" description="Review examination messages and delivery status." />
    <EmptyState title="Candidate notification history is not available">
      <p>The Notification API has no candidate-scoped history endpoint. This page does not display other candidates’ notification records.</p>
    </EmptyState>
  </div>;
}
