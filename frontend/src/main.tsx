import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { CandidateWorkspaceProvider } from "./context/CandidateWorkspace";
import {
  CandidateApplicationPage,
  CandidateCentrePage,
  CandidateDashboard,
  CandidateExaminationPage,
  CandidateNotificationsPage,
  CandidateObjectionsPage,
  CandidatePaymentPage,
  CandidateProfilePage,
  CandidateResultsPage,
  CandidateShell
} from "./pages/CandidatePortal";
import {
  AdminAdmitCardsPage,
  AdminAuditPage,
  AdminCentresPage,
  AdminObjectionsPage,
  AdminOverview,
  AdminPaymentsPage,
  AdminRecordsPage,
  AdminShell,
  AdminNotificationsPage,
  AdminScanningPage
} from "./pages/AdminPortal";
import { AdminEvaluationPage, AdminResultsPage } from "./pages/AdminEvaluationResults";
import {
  DepartmentOverview,
  DepartmentShell,
  OperationsEventsPage,
  OperationsHealthPage,
  OperationsRecoveryPage,
  OperationsShell
} from "./pages/DepartmentOperations";
import { EmptyState, PageHeading } from "./components/ui";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      refetchOnWindowFocus: false
    }
  }
});

function NotFound() {
  return <main className="not-found-page">
    <PageHeading eyebrow="Page not found" title="This page is unavailable" description="The address may have changed or may not be part of this local application." />
    <EmptyState title="Choose a portal to continue">
      <a className="button button-primary" href="/candidate">Open the Candidate portal</a>
    </EmptyState>
  </main>;
}

function App() {
  return <CandidateWorkspaceProvider>
    <Routes>
      <Route path="/" element={<Navigate to="/candidate" replace />} />
      <Route path="/candidate" element={<CandidateShell />}>
        <Route index element={<CandidateDashboard />} />
        <Route path="profile" element={<CandidateProfilePage />} />
        <Route path="application" element={<CandidateApplicationPage />} />
        <Route path="payment" element={<CandidatePaymentPage />} />
        <Route path="centre" element={<CandidateCentrePage />} />
        <Route path="examination" element={<CandidateExaminationPage />} />
        <Route path="objections" element={<CandidateObjectionsPage />} />
        <Route path="results" element={<CandidateResultsPage />} />
        <Route path="notifications" element={<CandidateNotificationsPage />} />
      </Route>
      <Route path="/admin" element={<AdminShell />}>
        <Route index element={<AdminOverview />} />
        <Route path="records" element={<AdminRecordsPage />} />
        <Route path="payments" element={<AdminPaymentsPage />} />
        <Route path="centres" element={<AdminCentresPage />} />
        <Route path="admit-cards" element={<AdminAdmitCardsPage />} />
        <Route path="scanning" element={<AdminScanningPage />} />
        <Route path="evaluation" element={<AdminEvaluationPage />} />
        <Route path="objections" element={<AdminObjectionsPage />} />
        <Route path="results" element={<AdminResultsPage />} />
        <Route path="notifications" element={<AdminNotificationsPage />} />
        <Route path="audit" element={<AdminAuditPage />} />
      </Route>
      <Route path="/evaluator" element={<Navigate to="/admin/evaluation" replace />} />
      <Route path="/department" element={<DepartmentShell />}>
        <Route index element={<DepartmentOverview />} />
      </Route>
      <Route path="/operations" element={<OperationsShell />}>
        <Route index element={<OperationsHealthPage />} />
        <Route path="recovery" element={<OperationsRecoveryPage />} />
        <Route path="events" element={<OperationsEventsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  </CandidateWorkspaceProvider>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><App /></BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
