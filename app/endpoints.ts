export const endpoints = {
  state: ["GET", "api/session"],
  start: ["POST", "api/assessments"],
  save: ["PATCH", "api/assessments/[id]/answers"],
  submit: ["POST", "api/assessments/[id]/submit"],
  code: ["POST", "api/auth/code"],
  login: ["POST", "api/auth/login"],
  logout: ["POST", "api/auth/logout"],
  demo: ["POST", "api/auth/demo"],
  order: ["POST", "api/orders"],
  orderStatus: ["GET", "api/orders/[id]"],
  pay: ["POST", "pay"],
  subscription: ["GET", "api/subscriptions/me"],
  report: ["GET", "api/reports/[id]"],
  deleteReport: ["DELETE", "api/reports/[id]"],
  reports: ["GET", "api/reports"],
} as const;
export type Operation = keyof typeof endpoints;
export function requestFor(op: Operation, args: Record<string, unknown> = {}) {
  const [method, path] = endpoints[op];
  const { id, reportId, ...data } = args;
  if (op === "start" && id) data.id = id;
  return {
    path:
      "/" + path.replace("[id]", encodeURIComponent(String(reportId ?? id))),
    options: {
      method,
      headers: { "Content-Type": "application/json" },
      body:
        method === "GET" || method === "DELETE"
          ? undefined
          : JSON.stringify(data),
    },
  };
}
