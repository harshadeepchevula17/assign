import React from "react";

export type CandidateWorkspace = {
  candidateId: string;
  candidateName: string;
  applicationId: string;
  paymentId: string;
  paymentStatus: string;
  preferences: string[];
  groundFloor: boolean;
  scribe: boolean;
};

const storageKey = "pariksha-candidate-workspace";
const emptyWorkspace: CandidateWorkspace = {
  candidateId: "",
  candidateName: "",
  applicationId: "",
  paymentId: "",
  paymentStatus: "",
  preferences: [],
  groundFloor: false,
  scribe: false
};

type WorkspaceContextValue = {
  workspace: CandidateWorkspace;
  updateWorkspace: (patch: Partial<CandidateWorkspace>) => void;
  clearWorkspace: () => void;
};

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

function readWorkspace(): CandidateWorkspace {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return emptyWorkspace;
    const parsed: Partial<CandidateWorkspace> = JSON.parse(saved);
    return {
      ...emptyWorkspace,
      ...parsed,
      preferences: Array.isArray(parsed.preferences) ? parsed.preferences : []
    };
  } catch {
    return emptyWorkspace;
  }
}

export function CandidateWorkspaceProvider({ children }: React.PropsWithChildren) {
  const [workspace, setWorkspace] = React.useState(readWorkspace);

  React.useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(workspace));
  }, [workspace]);

  const updateWorkspace = React.useCallback((patch: Partial<CandidateWorkspace>) => {
    setWorkspace(current => ({ ...current, ...patch }));
  }, []);
  const clearWorkspace = React.useCallback(() => {
    localStorage.removeItem("pariksha-token");
    setWorkspace(emptyWorkspace);
  }, []);
  const value = React.useMemo<WorkspaceContextValue>(() => ({
    workspace,
    updateWorkspace,
    clearWorkspace
  }), [workspace, updateWorkspace, clearWorkspace]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useCandidateWorkspace() {
  const value = React.useContext(WorkspaceContext);
  if (!value) throw new Error("CandidateWorkspaceProvider is missing");
  return value;
}
