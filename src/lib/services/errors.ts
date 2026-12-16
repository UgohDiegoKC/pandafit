/** A problem with what the user sent. Web actions show it on the form; the API returns it as JSON. */
export class InputError extends Error {
  constructor(message: string, public fieldErrors?: Record<string, string>, public status = 400, public code = "invalid") {
    super(message);
  }
}

export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "_")] ??= i.message;
  return out;
}
