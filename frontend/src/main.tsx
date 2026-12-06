import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import axios from "axios";
import "./styles.css";

const queryClient = new QueryClient();
const api = axios.create({ baseURL: "/api" });
const errorText = (error: unknown) => axios.isAxiosError(error)
  ? error.response?.data?.error || error.message
  : "Unexpected error";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="shell"><aside><h1>ParikshaHub</h1><nav>
    <NavLink to="/candidate">Candidate</NavLink>
    <NavLink to="/admin">Admin</NavLink>
    <NavLink to="/evaluator">Evaluator</NavLink>
    <NavLink to="/department">Department</NavLink>
  </nav></aside><main><header><span>Examination management</span><strong>{title}</strong></header>{children}</main></div>;
}

function CandidatePortal() {
  const [candidateId, setCandidateId] = React.useState("");
  const [applicationId, setApplicationId] = React.useState("");
  const [paymentId, setPaymentId] = React.useState("");
  const [paymentStatus, setPaymentStatus] = React.useState("");
  const [allocation, setAllocation] = React.useState<any>(null);
  const [status, setStatus] = React.useState("Not started");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [name, setName] = React.useState("");
  const [preferences, setPreferences] = React.useState("");
  const [groundFloor, setGroundFloor] = React.useState(false);
  const [scribe, setScribe] = React.useState(false);
  const [authMode, setAuthMode] = React.useState<"register" | "login">("register");

  const authenticate = async () => {
    setStatus(authMode === "register" ? "Registering..." : "Signing in...");
    try {
      if (authMode === "register") {
        const response = await api.post("/application/register", { email, password, name });
        setCandidateId(response.data.id);
        setStatus("Registered. Sign in to receive a session token.");
      } else {
        const response = await api.post("/application/login", { email, password });
        localStorage.setItem("pariksha-token", response.data.token);
        api.defaults.headers.common.Authorization = `Bearer ${response.data.token}`;
        setCandidateId(response.data.candidateId);
        setStatus("Signed in");
      }
    } catch (error) { setStatus(errorText(error)); }
  };

  const submitApplication = async () => {
    if (!candidateId) return setStatus("Register a candidate first");
    const districts = preferences.split(",").map(value => value.trim()).filter(Boolean);
    if (districts.length !== 3) return setStatus("Enter exactly three comma-separated district preferences");
    try {
      const response = await api.post("/application/applications", {
        candidateId,
        preferences: districts,
        accessibility: { groundFloor, scribe }
      });
      setApplicationId(response.data.id);
      setStatus("Application submitted");
    } catch (error) { setStatus(errorText(error)); }
  };

  const startPayment = async () => {
    if (!applicationId) return setStatus("Submit an application first");
    try {
      const payment = await api.post("/payment/payments", {
        applicationId, idempotencyKey: `portal-${applicationId}`
      });
      setPaymentId(payment.data.id);
      setPaymentStatus(payment.data.status);
      setStatus("Payment initiated");
    } catch (error) { setStatus(errorText(error)); }
  };

  const confirmPayment = async () => {
    if (!paymentId) return setStatus("Initiate payment first");
    try {
      const callback = await api.post(`/payment/payments/${paymentId}/callback`, {
        callbackId: crypto.randomUUID(), status: "COMPLETED"
      });
      setPaymentStatus(callback.data.status);
      setStatus("Gateway success callback received");
    } catch (error) { setStatus(errorText(error)); }
  };

  const allocate = async () => {
    if (!applicationId || !candidateId) return setStatus("Submit an application first");
    if (paymentStatus !== "COMPLETED") return setStatus("Complete payment before allocating");
    try {
      const result = await api.post("/allocation/allocation/allocate", {
        applicationId, candidateId,
        preferences: preferences.split(",").map(value => value.trim()),
        accessibility: { groundFloor, scribe }
      });
      setAllocation(result.data);
      setStatus("Seat allocated");
    } catch (error) { setStatus(errorText(error)); }
  };

  return <Shell title="Candidate portal">
    <section className="grid">
      <div className="card"><span>Candidate</span><strong>{candidateId ? "Registered" : "Not registered"}</strong></div>
      <div className="card"><span>Application</span><strong>{applicationId ? "Submitted" : "Not submitted"}</strong></div>
      <div className="card"><span>Payment</span><strong>{paymentStatus || "Not started"}</strong></div>
      <div className="card"><span>Seat</span><strong>{allocation ? `${allocation.centreId} / ${allocation.shiftId}` : "Not allocated"}</strong></div>
    </section>
    <div className="panel">
      <h2>Live application lifecycle</h2>
      <input value={name} onChange={event => setName(event.target.value)} placeholder="Full name" aria-label="Full name"/>
      <input value={email} onChange={event => setEmail(event.target.value)} placeholder="Email" aria-label="Email"/>
      <input value={password} onChange={event => setPassword(event.target.value)} placeholder="Password (8+ characters)" type="password" aria-label="Password"/>
      <button onClick={authenticate}>{authMode === "register" ? "1. Register candidate" : "1. Sign in"}</button>
      <button className="secondary" onClick={() => setAuthMode(mode => mode === "register" ? "login" : "register")}>
        Switch to {authMode === "register" ? "sign in" : "registration"}
      </button>
      <input value={preferences} onChange={event => setPreferences(event.target.value)} placeholder="Three districts, comma-separated"/>
      <label><input type="checkbox" checked={groundFloor} onChange={event => setGroundFloor(event.target.checked)}/> Ground-floor seat</label>
      <label><input type="checkbox" checked={scribe} onChange={event => setScribe(event.target.checked)}/> Scribe required</label>
      <button onClick={submitApplication}>2. Submit application</button>
      <button onClick={startPayment}>3. Initiate ₹500 payment</button>
      <button onClick={confirmPayment}>4. Simulate success callback</button>
      <button onClick={allocate}>5. Allocate seat</button>
      <p className="status">Status: {status}</p>
      {candidateId && <code>Candidate: {candidateId}</code>}
      {applicationId && <code>Application: {applicationId}</code>}
      {paymentId && <code>Payment: {paymentId}</code>}
    </div>
  </Shell>;
}

function ServiceStatus() {
  const query = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const names = ["application", "payment", "allocation", "admit-card", "scanning", "scoring"];
      const results = await Promise.all(names.map(async name => {
        const base = name === "admit-card" ? "/admit-card/health" : name === "scanning" ? "/scanning/health" : name === "scoring" ? "/scoring/health" : `/${name}/health`;
        try { const response = await api.get(base); return { name, status: response.data.status }; }
        catch { return { name, status: "unavailable" }; }
      }));
      return results;
    },
    refetchInterval: 5000
  });
  if (query.isLoading) return <p>Loading live service status...</p>;
  if (query.isError) return <p>Service status unavailable</p>;
  return <div className="grid">{query.data?.map(item => <div className="card" key={item.name}><span>{item.name}</span><strong>{item.status}</strong></div>)}</div>;
}

function AdminPortal() {
  const [result, setResult] = React.useState("");
  const [candidateIds, setCandidateIds] = React.useState("");
  const queryClient = useQueryClient();
  const runHealth = async () => { await queryClient.invalidateQueries({ queryKey: ["health"] }); };
  const generateCards = async () => {
    try {
      const ids = candidateIds.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      if (!ids.length) return setResult("Enter candidate IDs, one per line");
      const response = await api.post("/admit-card/admit-cards/bulk", { candidateIds: ids });
      setResult(JSON.stringify(response.data));
    } catch (error) { setResult(errorText(error)); }
  };
  return <Shell title="Admin portal"><ServiceStatus/><div className="panel">
    <h2>Operations</h2>
    <textarea value={candidateIds} onChange={event => setCandidateIds(event.target.value)} placeholder="Candidate IDs, one per line"/>
    <button onClick={generateCards}>Generate admit cards</button>
    <button onClick={runHealth}>Refresh health</button>
    {result && <pre>{result}</pre>}
  </div></Shell>;
}

function EvaluatorPortal() {
  const [sheetId, setSheetId] = React.useState("");
  const [answersText, setAnswersText] = React.useState("");
  const [result, setResult] = React.useState("");
  const scoreSheet = async () => {
    try {
      const answers = answersText.split(",").map(value => Number(value.trim()));
      if (answers.length !== 150 || answers.some(value => !Number.isInteger(value) || value < 0 || value > 4)) {
        return setResult("Enter exactly 150 comma-separated answers. Use 0 for blank or 1-4 for an option.");
      }
      const response = await api.post(`/scoring/sheets/${sheetId}/score`, {
        answers, shiftMean: 40, shiftStdDev: 10, overallMean: 50, overallStdDev: 12
      });
      setResult(JSON.stringify(response.data));
    } catch (error) { setResult(errorText(error)); }
  };
  return <Shell title="Evaluator portal"><div className="panel">
    <h2>Answer sheet evaluation</h2>
    <input value={sheetId} onChange={event => setSheetId(event.target.value)} aria-label="Sheet ID"/>
    <textarea value={answersText} onChange={event => setAnswersText(event.target.value)} placeholder="150 answers separated by commas"/>
    <button onClick={scoreSheet}>Score sheet</button>
    {result && <pre>{result}</pre>}
  </div></Shell>;
}

function DepartmentPortal() {
  const [departmentId, setDepartmentId] = React.useState("");
  const [result, setResult] = React.useState("");
  const verify = async () => {
    if (!departmentId) return setResult("Enter a department ID");
    try { setResult(JSON.stringify((await api.get(`/department/departments/${departmentId}/deliveries`)).data)); }
    catch (error) { setResult(errorText(error)); }
  };
  return <Shell title="Department portal"><div className="panel">
    <h2>Department delivery status</h2>
    <input value={departmentId} onChange={event => setDepartmentId(event.target.value)} placeholder="Department ID"/>
    <button onClick={verify}>Load deliveries</button>
    {result && <pre>{result}</pre>}
  </div></Shell>;
}

function App() {
  return <Routes>
    <Route path="/" element={<CandidatePortal/>}/>
    <Route path="/candidate" element={<CandidatePortal/>}/>
    <Route path="/admin" element={<AdminPortal/>}/>
    <Route path="/evaluator" element={<EvaluatorPortal/>}/>
    <Route path="/department" element={<DepartmentPortal/>}/>
  </Routes>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><App/></BrowserRouter></QueryClientProvider></React.StrictMode>
);
