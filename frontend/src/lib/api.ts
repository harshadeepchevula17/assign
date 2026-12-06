import axios from "axios";

export const api = axios.create({ baseURL: "/api", timeout: 10000 });

api.interceptors.request.use(config => {
  const token = localStorage.getItem("pariksha-token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const knownErrors: Record<string, string> = {
  CANDIDATE_EXISTS: "An account with this email already exists. Sign in instead.",
  CANDIDATE_NOT_FOUND: "We couldn't find that candidate. Check the reference and try again.",
  IDEMPOTENCY_KEY_CONFLICT: "This payment reference is already linked to another application.",
  INCOMPLETE_BATCH: "Some scan chunks are missing. Upload the missing chunks before completing the batch.",
  INVALID_CREDENTIALS: "The email or password is incorrect.",
  INVALID_INPUT: "Please review the form fields and try again.",
  NO_CAPACITY_FOR_PREFERENCES: "No available centre matches those district preferences.",
  NOT_FOUND: "We couldn't find that record.",
  NOT_PUBLISHED: "Results have not been published yet.",
  NOT_YET_DUE: "The scheduled publication time has not arrived."
};

export function apiMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) return "We couldn't complete that request. Please try again.";
  if (!error.response) return "The examination service could not be reached. Check the Operations page.";

  const response = error.response;
  const code = typeof response.data?.error === "string" ? response.data.error : "";
  if (knownErrors[code]) return knownErrors[code];
  if (response.status === 401) return "Your session has expired. Sign in again to continue.";
  if (response.status === 403) return "You don't have permission to perform this action.";
  if (response.status === 404) return "That information is not available yet.";
  if (response.status === 409) return "This action conflicts with the current examination status.";
  if (response.status >= 500) return "The service couldn't complete this request. Please try again later.";
  if (response.status === 400) return "Please check the information entered and try again.";
  return "We couldn't complete that request. Please try again.";
}

export function isNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}
