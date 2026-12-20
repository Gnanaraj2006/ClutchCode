import { normalizeOutput } from "./utils";
import type { Language } from "./types";

export interface Judge0RunResult {
  status: { id: number; description: string };
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  message: string | null;
  time: string | null; // seconds as string
  memory: number | null; // KB
  token?: string;
}

export interface Judge0CaseResult {
  verdict: string;
  passed: boolean;
  stdout: string;
  expected: string;
  stderr: string | null;
  compile_output: string | null;
  timeMs: number | null;
  memoryKb: number | null;
  statusDescription: string;
}

function getBaseUrl() {
  const url = process.env.JUDGE0_BASE_URL;
  if (!url) throw new Error("JUDGE0_BASE_URL is not configured");
  return url.replace(/\/$/, "");
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const rapidKey = process.env.JUDGE0_RAPIDAPI_KEY;
  const rapidHost = process.env.JUDGE0_RAPIDAPI_HOST;
  if (rapidKey) headers["X-RapidAPI-Key"] = rapidKey;
  if (rapidHost) headers["X-RapidAPI-Host"] = rapidHost;
  const apiKey = process.env.JUDGE0_API_KEY;
  if (apiKey) headers["X-Auth-Token"] = apiKey;
  return headers;
}

export function languageToJudge0Id(language: Language): number {
  const map: Record<Language, string | undefined> = {
    java: process.env.JUDGE0_LANG_ID_JAVA || "62",
    cpp: process.env.JUDGE0_LANG_ID_CPP || "54",
    python: process.env.JUDGE0_LANG_ID_PYTHON || "71",
  };
  const id = Number(map[language]);
  if (!Number.isFinite(id)) throw new Error(`Invalid Judge0 language id for ${language}`);
  return id;
}

function decodeMaybeBase64(value: string | null): string | null {
  // We request base64_encoded=false, so just return as-is.
  return value;
}

async function pollSubmission(token: string, timeoutMs: number): Promise<Judge0RunResult> {
  const base = getBaseUrl();
  const headers = getHeaders();
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(
      `${base}/submissions/${encodeURIComponent(token)}?base64_encoded=false&fields=status,stdout,stderr,compile_output,message,time,memory,token`,
      { headers, cache: "no-store" },
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Judge0 poll error ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as Judge0RunResult;
    // status.id: 1=in queue, 2=processing, else finished
    if (data.status?.id && data.status.id > 2) return data;
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new Error("Judge0 execution timed out while polling");
}

export async function runJudge0(opts: {
  sourceCode: string;
  language: Language;
  stdin: string;
  expectedOutput?: string;
  cpuTimeLimitSeconds?: number;
  memoryLimitKb?: number;
}): Promise<Judge0RunResult> {
  const base = getBaseUrl();
  const headers = getHeaders();
  const timeoutMs = Number(process.env.JUDGE0_POLL_TIMEOUT_MS ?? 15000);

  const body: Record<string, unknown> = {
    source_code: opts.sourceCode,
    language_id: languageToJudge0Id(opts.language),
    stdin: opts.stdin ?? "",
    cpu_time_limit: opts.cpuTimeLimitSeconds ?? 2,
    memory_limit: opts.memoryLimitKb ?? 256 * 1024,
  };
  // We don't use Judge0's expected_output to keep comparison consistent ourselves.
  const res = await fetch(`${base}/submissions?base64_encoded=false&wait=false`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Judge0 submit error ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new Error("Judge0 did not return a submission token");
  return pollSubmission(data.token, timeoutMs);
}

export function verdictFromJudge0(result: Judge0RunResult, expected: string): Judge0CaseResult {
  const statusId = result.status?.id ?? 0;
  const statusDescription = result.status?.description ?? "Unknown";
  const stdout = decodeMaybeBase64(result.stdout) ?? "";
  const stderr = decodeMaybeBase64(result.stderr);
  const compile_output = decodeMaybeBase64(result.compile_output);
  const timeMs = result.time != null ? Math.round(parseFloat(result.time) * 1000) : null;
  const memoryKb = result.memory ?? null;

  const passed = statusId === 3 && normalizeOutput(stdout) === normalizeOutput(expected);

  let verdict: string;
  if (statusId === 3) verdict = passed ? "ACCEPTED" : "WRONG_ANSWER";
  else if (statusId === 4) verdict = "WRONG_ANSWER";
  else if (statusId === 5) verdict = "TIME_LIMIT_EXCEEDED";
  else if (statusId === 6) verdict = "COMPILATION_ERROR";
  else if (statusId >= 7 && statusId <= 12) verdict = "RUNTIME_ERROR";
  else if (statusId === 13) verdict = "INTERNAL_ERROR";
  else if (statusId === 14) verdict = "EXEC_FORMAT_ERROR";
  else verdict = statusDescription.toUpperCase().replace(/\s+/g, "_");

  return {
    verdict,
    passed,
    stdout,
    expected,
    stderr,
    compile_output,
    timeMs,
    memoryKb,
    statusDescription,
  };
}

export async function runAgainstCases(opts: {
  sourceCode: string;
  language: Language;
  cases: { input: string; expected_output: string }[];
  cpuTimeLimitSeconds?: number;
  memoryLimitKb?: number;
  stopOnFirstFailure?: boolean;
}): Promise<{
  verdict: string;
  passedCount: number;
  totalCount: number;
  results: Judge0CaseResult[];
  maxRuntimeMs: number | null;
  maxMemoryKb: number | null;
}> {
  const results: Judge0CaseResult[] = [];
  let passedCount = 0;
  let maxRuntimeMs: number | null = null;
  let maxMemoryKb: number | null = null;

  for (const c of opts.cases) {
    const raw = await runJudge0({
      sourceCode: opts.sourceCode,
      language: opts.language,
      stdin: c.input,
      expectedOutput: c.expected_output,
      cpuTimeLimitSeconds: opts.cpuTimeLimitSeconds,
      memoryLimitKb: opts.memoryLimitKb,
    });
    const r = verdictFromJudge0(raw, c.expected_output);
    results.push(r);
    if (r.timeMs != null) maxRuntimeMs = Math.max(maxRuntimeMs ?? 0, r.timeMs);
    if (r.memoryKb != null) maxMemoryKb = Math.max(maxMemoryKb ?? 0, r.memoryKb);
    if (r.passed) {
      passedCount++;
    } else {
      if (opts.stopOnFirstFailure) {
        // Still record the failure as the overall verdict.
        return {
          verdict: r.verdict,
          passedCount,
          totalCount: opts.cases.length,
          results,
          maxRuntimeMs,
          maxMemoryKb,
        };
      }
    }
  }

  const allPassed = passedCount === opts.cases.length;
  const firstFail = results.find((r) => !r.passed);
  return {
    verdict: allPassed ? "ACCEPTED" : (firstFail?.verdict ?? "WRONG_ANSWER"),
    passedCount,
    totalCount: opts.cases.length,
    results,
    maxRuntimeMs,
    maxMemoryKb,
  };
}
