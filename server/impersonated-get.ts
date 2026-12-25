// Mediahuis' Cloudflare 403s Bun, Node and Chromium TLS from the VPS; only a Safari fingerprint passes.
const CURL_BIN = process.env.CURL_IMPERSONATE_BIN || "curl_safari270";
const DEFAULT_TIMEOUT_SECONDS = 15;
const MAX_REDIRECTS = "3";

export type ImpersonatedGetOptions = {
  cookie?: string;
  userAgent?: string;
  followRedirects?: boolean;
  timeoutSeconds?: number;
};

export async function impersonatedGet(
  url: string,
  options: ImpersonatedGetOptions = {}
): Promise<{ status: number; body: string }> {
  const args = [
    CURL_BIN,
    "-sS",
    "--max-time",
    String(options.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS),
    "--proto",
    "=https",
    "-w",
    "\n%{http_code}",
  ];
  if (options.cookie) args.push("-b", options.cookie);
  if (options.userAgent) args.push("-A", options.userAgent);
  if (options.followRedirects) {
    args.push("-L", "--max-redirs", MAX_REDIRECTS, "--proto-redir", "=https");
  }
  args.push(url);

  const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
  const [output, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(`${CURL_BIN} exited ${exitCode}: ${stderr.trim()}`);
  }
  const split = output.lastIndexOf("\n");
  return {
    status: Number(output.slice(split + 1)),
    body: output.slice(0, split),
  };
}
