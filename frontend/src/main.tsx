import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import axios from "axios";
import "./styles.css";

const queryClient = new QueryClient();
const api = axios.create({ baseURL: "/api" });

function Shell({ title, children }: { title:string; children:React.ReactNode }) {
  return <div className="shell"><aside><h1>ParikshaHub</h1><nav>
    <NavLink to="/candidate">Candidate</NavLink><NavLink to="/admin">Admin</NavLink>
    <NavLink to="/evaluator">Evaluator</NavLink><NavLink to="/department">Department</NavLink>
  </nav></aside><main><header><span>Examination management</span><strong>{title}</strong></header>{children}</main></div>;
}

function StatusCard({label,value}:{label:string;value:string}) {
  return <div className="card"><span>{label}</span><strong>{value}</strong></div>;
}

function CandidatePortal() {
  const [status,setStatus]=React.useState("Ready");
  const [candidateId,setCandidateId]=React.useState("");
  const register=async()=>{
    setStatus("Registering...");
    try {
      const email=`candidate-${Date.now()}@example.com`;
      const result=await api.post("/application/register",{email,password:"Password123",name:"Demo Candidate"});
      setCandidateId(result.data.id);
      setStatus("Registered");
    } catch (error) { setStatus("Registration failed"); }
  };
  return <Shell title="Candidate portal"><section className="grid">
    <StatusCard label="Candidate" value={candidateId ? "Registered" : "Not registered"} />
    <StatusCard label="Application" value="Create via API"/>
    <StatusCard label="Admit card" value="Pending allocation"/>
  </section><div className="panel"><h2>Candidate lifecycle</h2><p>Register a demo candidate against the live Application service.</p>
  <button onClick={register}>Register demo candidate</button><p className="status">{status}</p>
  {candidateId && <code>{candidateId}</code>}</div></Shell>;
}

function AdminPortal(){return <Shell title="Admin portal"><div className="panel"><h2>Operations overview</h2><p>Application, payment and allocation services are connected through the API gateway.</p></div></Shell>}
function EvaluatorPortal(){return <Shell title="Evaluator portal"><div className="panel"><h2>Review queue</h2><p>No manual review items are pending.</p></div></Shell>}
function DepartmentPortal(){return <Shell title="Department portal"><div className="panel"><h2>Selected candidates</h2><p>Department integration is pending implementation.</p></div></Shell>}

function App(){return <Routes><Route path="/" element={<CandidatePortal/>}/><Route path="/candidate" element={<CandidatePortal/>}/><Route path="/admin" element={<AdminPortal/>}/><Route path="/evaluator" element={<EvaluatorPortal/>}/><Route path="/department" element={<DepartmentPortal/>}/></Routes>}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><App/></BrowserRouter></QueryClientProvider></React.StrictMode>);
