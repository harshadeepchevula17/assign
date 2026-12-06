import React from "react";
import { api, apiMessage, isNotFound } from "../lib/api";
import { Button, EmptyState, Field, LoadingState, Notice, PageHeading, Panel, StatusBadge } from "../components/ui";

type Message = { text: string; tone: "info" | "success" | "warning" | "error" };

function parseAnswers(value: string) {
  return value.split(",").map(answer => answer.trim() === "" ? Number.NaN : Number(answer.trim()));
}

export function AdminEvaluationPage() {
  const [sheetId, setSheetId] = React.useState("");
  const [answers, setAnswers] = React.useState("");
  const [shiftMean, setShiftMean] = React.useState("");
  const [shiftStdDev, setShiftStdDev] = React.useState("");
  const [overallMean, setOverallMean] = React.useState("");
  const [overallStdDev, setOverallStdDev] = React.useState("");
  const [question, setQuestion] = React.useState("");
  const [correctOptions, setCorrectOptions] = React.useState("");
  const [dropped, setDropped] = React.useState(false);
  const [message, setMessage] = React.useState<Message | null>(null);
  const [score, setScore] = React.useState<{ raw: number; normalised: number; wrong: number; keyVersion: number; reason: string[] } | null>(null);
  const [loading, setLoading] = React.useState(false);

  const publishKeyChange = async (event: React.FormEvent) => {
    event.preventDefault();
    const optionList = correctOptions.split(",").map(item => Number(item.trim()));
    if (!dropped && (!optionList.length || optionList.some(option => !Number.isInteger(option) || option < 1 || option > 4))) {
      setMessage({ tone: "error", text: "Enter one or more correct options from 1 to 4, separated by commas." });
      return;
    }
    try {
      const response = await api.post<{ keyVersion: number }>("/scoring/answer-keys", {
        changes: [{ question: Number(question), correct: dropped ? [1] : optionList, dropped }]
      });
      setMessage({ tone: "success", text: `Answer-key change published as version ${response.data.keyVersion}.` });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    }
  };

  const scoreSheet = async (event: React.FormEvent) => {
    event.preventDefault();
    const answerList = parseAnswers(answers);
    if (answerList.length !== 150 || answerList.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 4)) {
      setMessage({ tone: "error", text: "Enter exactly 150 comma-separated answers. Use 0 for blank or 1–4 for an option." });
      return;
    }
    const normalisationValues = [shiftMean, shiftStdDev, overallMean, overallStdDev].map(Number);
    if (normalisationValues.some(value => !Number.isFinite(value)) || Number(shiftStdDev) <= 0 || Number(overallStdDev) <= 0) {
      setMessage({ tone: "error", text: "Provide valid normalisation means and positive standard deviations from the approved scoring plan." });
      return;
    }
    setLoading(true);
    try {
      const response = await api.post(`/scoring/sheets/${encodeURIComponent(sheetId)}/score`, {
        answers: answerList,
        shiftMean: Number(shiftMean),
        shiftStdDev: Number(shiftStdDev),
        overallMean: Number(overallMean),
        overallStdDev: Number(overallStdDev)
      });
      setScore(response.data);
      setMessage({ tone: "success", text: "Sheet scoring completed by the Scoring service." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  const loadScore = async () => {
    if (!sheetId) {
      setMessage({ tone: "warning", text: "Enter a sheet reference to retrieve its score." });
      return;
    }
    setLoading(true);
    try {
      const response = await api.get(`/scoring/sheets/${encodeURIComponent(sheetId)}/score`);
      setScore(response.data);
      setMessage({ tone: "success", text: "Saved score loaded from the Scoring service." });
    } catch (error) {
      setMessage({ tone: isNotFound(error) ? "info" : "error", text: isNotFound(error) ? "No score exists for this sheet reference." : apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Scanning & evaluation" title="Answer-key and sheet evaluation" description="Publish a key correction or score a 150-question answer sheet with explicit normalisation parameters." />
    <Notice tone="warning">Scoring records and answer keys are process-local. The service has no answer-sheet ingestion integration and no candidate-facing answer-key read endpoint.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid">
      <Panel title="Publish an answer-key correction" description="The change becomes the active key for subsequent scoring requests.">
        <form className="form-grid" onSubmit={publishKeyChange}>
          <Field label="Question number"><input className="input input-short" type="number" min={1} max={150} required value={question} onChange={event => setQuestion(event.target.value)} /></Field>
          <Field label="Correct option number(s)" hint="One or more options from 1 to 4, separated by commas.">
            <input className="input" value={correctOptions} onChange={event => setCorrectOptions(event.target.value)} disabled={dropped} required={!dropped} placeholder="1 or 1, 3" />
          </Field>
          <label className="check-row"><input type="checkbox" checked={dropped} onChange={event => setDropped(event.target.checked)} /> Mark this question as dropped</label>
          <div className="form-actions"><Button type="submit">Publish key change</Button></div>
        </form>
      </Panel>
      <Panel title="Answer sheet score" description="Use a stable sheet reference to score or retrieve an evaluation.">
        <form className="form-grid" onSubmit={scoreSheet}>
          <Field label="Answer-sheet reference"><input className="input" required value={sheetId} onChange={event => setSheetId(event.target.value)} /></Field>
          <Field label="Answers (150)" hint="Comma-separated. 0 = blank, 1–4 = selected option.">
            <textarea className="textarea" rows={5} required value={answers} onChange={event => setAnswers(event.target.value)} />
          </Field>
          <div className="form-grid form-grid-two">
            <Field label="Shift mean"><input className="input" type="number" step="any" required value={shiftMean} onChange={event => setShiftMean(event.target.value)} /></Field>
            <Field label="Shift standard deviation"><input className="input" type="number" min="0.000001" step="any" required value={shiftStdDev} onChange={event => setShiftStdDev(event.target.value)} /></Field>
            <Field label="Overall mean"><input className="input" type="number" step="any" required value={overallMean} onChange={event => setOverallMean(event.target.value)} /></Field>
            <Field label="Overall standard deviation"><input className="input" type="number" min="0.000001" step="any" required value={overallStdDev} onChange={event => setOverallStdDev(event.target.value)} /></Field>
          </div>
          <div className="form-actions">
            <Button type="submit" disabled={loading}>{loading ? "Scoring…" : "Score answer sheet"}</Button>
            <Button type="button" variant="secondary" disabled={loading} onClick={loadScore}>Load saved score</Button>
          </div>
        </form>
        {loading && <LoadingState label="Processing score…" />}
        {score && <div className="result-card">
          <div className="result-card-heading"><div><span className="receipt-kicker">Evaluation record</span><strong>Scoring complete</strong></div><StatusBadge value="COMPLETED" /></div>
          <div className="detail-grid">
            <div><span>Raw score</span><strong>{score.raw}</strong></div>
            <div><span>Normalised score</span><strong>{score.normalised}</strong></div>
            <div><span>Incorrect answers</span><strong>{score.wrong}</strong></div>
            <div><span>Answer-key version</span><strong>{score.keyVersion}</strong></div>
          </div>
          {score.reason.length > 0 && <p className="field-hint">Scoring notes: {score.reason.join(", ")}</p>}
        </div>}
      </Panel>
    </div>
    <EmptyState title="Automated scoring pipeline is not connected">
      <p>Scoring currently requires manual answer data and parameters; it is not connected to scanned batches, Results, or candidate answer-key access.</p>
    </EmptyState>
  </div>;
}

export function AdminResultsPage() {
  const [candidateId, setCandidateId] = React.useState("");
  const [normalised, setNormalised] = React.useState("");
  const [wrong, setWrong] = React.useState("");
  const [dob, setDob] = React.useState("");
  const [reason, setReason] = React.useState("Initial result");
  const [publishedAt, setPublishedAt] = React.useState(() => new Date().toISOString().slice(0, 16));
  const [message, setMessage] = React.useState<Message | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<{ normalised: number; wrong: number; revision: number; published: boolean } | null>(null);

  const createResult = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      const response = await api.post(`/result/results/${encodeURIComponent(candidateId)}`, {
        normalised: Number(normalised), wrong: Number(wrong), dob, reason
      });
      setResult(response.data);
      setMessage({ tone: "success", text: "Result record created. It is not visible to candidates until publication." });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  const publishResults = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await api.post<{ count: number }>("/result/results/publish", { publishedAt: new Date(publishedAt).toISOString() });
      setMessage({ tone: "success", text: `Result publication completed. Published records: ${response.data.count}.` });
    } catch (error) {
      setMessage({ tone: "error", text: apiMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  return <div className="page-frame">
    <PageHeading eyebrow="Result publication" title="Create and publish results" description="Record an evaluated score, then publish the current result set at or after its scheduled time." />
    <Notice tone="warning">The Result service stores records and publication state in process memory. Rank generation uses only the result rows present in the current process.</Notice>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="content-grid">
      <Panel title="Create or revise candidate result" description="Result scores should be taken from an approved evaluation record.">
        <form className="form-grid" onSubmit={createResult}>
          <Field label="Candidate reference"><input className="input" required value={candidateId} onChange={event => setCandidateId(event.target.value)} /></Field>
          <Field label="Normalised score"><input className="input" type="number" step="any" required value={normalised} onChange={event => setNormalised(event.target.value)} /></Field>
          <Field label="Incorrect answers"><input className="input" type="number" min={0} required value={wrong} onChange={event => setWrong(event.target.value)} /></Field>
          <Field label="Date of birth (tie-break)"><input className="input" type="date" required value={dob} onChange={event => setDob(event.target.value)} /></Field>
          <Field label="Result note"><input className="input" minLength={3} value={reason} onChange={event => setReason(event.target.value)} /></Field>
          <Button type="submit" disabled={loading}>{loading ? "Saving…" : "Save result"}</Button>
        </form>
        {result && <div className="record-result">
          <h3>Current candidate result</h3>
          <div className="detail-grid">
            <div><span>Normalised score</span><strong>{result.normalised}</strong></div>
            <div><span>Incorrect answers</span><strong>{result.wrong}</strong></div>
            <div><span>Revision</span><strong>{result.revision}</strong></div>
            <div><span>Status</span><strong><StatusBadge value={result.published ? "PUBLISHED" : "PENDING"} /></strong></div>
          </div>
        </div>}
      </Panel>
      <Panel title="Publish result set" description="Publication applies to all result records currently held by the service.">
        <form className="form-grid" onSubmit={publishResults}>
          <Field label="Publication date and time">
            <input className="input" type="datetime-local" required value={publishedAt} onChange={event => setPublishedAt(event.target.value)} />
          </Field>
          <Button type="submit" variant="secondary" disabled={loading}>{loading ? "Publishing…" : "Publish results"}</Button>
        </form>
      </Panel>
    </div>
  </div>;
}

export function AdminPaymentsUnavailableHint() {
  return <EmptyState title="No payment reconciliation queue">
    <p>Payment APIs support individual lookups, callbacks, and refunds; bulk reconciliation and transaction search are not implemented.</p>
  </EmptyState>;
}
