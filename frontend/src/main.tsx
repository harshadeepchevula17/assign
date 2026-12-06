import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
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
  const [allocation, setAllocation] = React.useState<any>(null);
  const [status, setStatus] = React.useState("Not started");

  const register = async () => {
    setStatus("Registering...");
    try {
      const response = await api.post("/application/register", {
        email: `candidate-${Date.now()}@example.com`, password: "Password123", name: "Demo Candidate"
      });
      setCandidateId(response.data.id);
      setStatus("Registered");
    } catch (error) { setStatus(errorText(error)); }
  };

  const submitApplication = async () => {
    if (!candidateId) return setStatus("Register a candidate first");
    try {
      const response = await api.post("/application/applications", {
        candidateId,
        preferences: ["North", "South", "Central"],
        accessibility: { groundFloor: true, scribe: false }
      });
      setApplicationId(response.data.id);
      setStatus("Application submitted");
    } catch (error) { setStatus(errorText(error)); }
  };

  const payAndAllocate = async () => {
    if (!applicationId) return setStatus("Submit an application first");
    try {
      const payment = await api.post("/payment/payments", {
        applicationId, idempotencyKey: `portal-${applicationId}`
      });
      setPaymentId(payment.data.id);
      const result = await api.post("/allocation/allocation/allocate", {
        applicationId, candidateId,
        preferences: ["North", "South", "Central"],
        accessibility: { groundFloor: true, scribe: false }
      });
      setAllocation(result.data);
      setStatus("Payment initiated and seat allocated");
    } catch (error) { setStatus(errorText(error)); }
  };

  return <Shell title="Candidate portal">
    <section className="grid">
      <div className="card"><span>Candidate</span><strong>{candidateId ? "Registered" : "Not registered"}</strong></div>
      <div className="card"><span>Application</span><strong>{applicationId ? "Submitted" : "Not submitted"}</strong></div>
      <div className="card"><span>Seat</span><strong>{allocation ? `${allocation.centreId} / ${allocation.shiftId}` : "Not allocated"}</strong></div>
    </section>
    <div className="panel">
      <h2>Live application lifecycle</h2>
      <button onClick={register}>1. Register candidate</button>
      <button onClick={submitApplication}>2. Submit application</button>
      <button onClick={payAndAllocate}>3. Initiate payment and allocate</button>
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
  const runHealth = async () => setResult("Refreshing...");
  const generateCards = async () => {
    try {
      const response = await api.post("/admit-card/admit-cards/bulk", { candidateIds: ["demo-candidate-1", "demo-candidate-2"] });
      setResult(JSON.stringify(response.data));
    } catch (error) { setResult(errorText(error)); }
  };
  return <Shell title="Admin portal"><ServiceStatus/><div className="panel">
    <h2>Operations</h2>
    <button onClick={generateCards}>Generate demo admit cards</button>
    <button onClick={runHealth}>Refresh health</button>
    {result && <pre>{result}</pre>}
  </div></Shell>;
}

function EvaluatorPortal() {
  const [sheetId, setSheetId] = React.useState("sheet-1");
  const [result, setResult] = React.useState("");
  const scoreSheet = async () => {
    try {
      const response = await api.post(`/scoring/sheets/${sheetId}/score`, {
        answers: Array(150).fill(1), shiftMean: 40, shiftStdDev: 10, overallMean: 50, overallStdDev: 12
      });
      setResult(JSON.stringify(response.data));
    } catch (error) { setResult(errorText(error)); }
  };
  return <Shell title="Evaluator portal"><div className="panel">
    <h2>Answer sheet evaluation</h2>
    <input value={sheetId} onChange={event => setSheetId(event.target.value)} aria-label="Sheet ID"/>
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
