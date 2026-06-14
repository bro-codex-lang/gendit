export const DEFAULT_CONTRACT_ADDRESS = "0x14A9Eaf0c19cC226B5a6a984d24158666c853eB6";
export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS?.trim() || DEFAULT_CONTRACT_ADDRESS;

export function parseJson(value, fallback = {}) {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value ?? fallback;
}

export function validateClaimForm({ taskSpec, transcriptUrl, outputUrl, notes }) {
  const errors = {};
  const normalizedTask = String(taskSpec ?? "").trim();
  const normalizedTranscript = String(transcriptUrl ?? "").trim();
  const normalizedOutput = String(outputUrl ?? "").trim();

  if (!normalizedTask) errors.taskSpec = "Task spec is required";
  if (!normalizedTranscript) {
    errors.transcriptUrl = "Transcript URL is required";
  } else if (!/^https?:\/\//i.test(normalizedTranscript)) {
    errors.transcriptUrl = "Transcript URL must start with http:// or https://";
  }
  if (!normalizedOutput) {
    errors.outputUrl = "Output URL is required";
  } else if (!/^https?:\/\//i.test(normalizedOutput)) {
    errors.outputUrl = "Output URL must start with http:// or https://";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function formatClaimCount(value) {
  const count = Number(value ?? 0);
  return `${count} ${count === 1 ? "claim" : "claims"}`;
}

export function stringifyValue(value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value === "bigint") return value.toString();
  return String(value);
}

export function buildClaimSummary(claim) {
  const data = parseJson(claim);
  return {
    claimId: stringifyValue(data?.claim_id),
    status: stringifyValue(data?.status || "UNKNOWN"),
    authentic: data?.authentic ? "yes" : "no",
    effortScore: stringifyValue(data?.effort_score ?? 0),
    verdict: stringifyValue(data?.verdict || data?.status || "UNKNOWN"),
    evidenceSummary: stringifyValue(data?.evidence_summary || "No summary yet"),
    redFlags: stringifyValue(data?.red_flags || "None"),
  };
}
