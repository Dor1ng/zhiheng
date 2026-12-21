export function GET() {
  return Response.json({
    session: "/api/session",
    reports: "/api/reports",
    assessments: "/api/assessments",
  });
}
