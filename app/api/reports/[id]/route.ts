import { handle } from "../../../server";
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return handle(req, "report", (await ctx.params).id);
}
export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return handle(req, "deleteReport", (await ctx.params).id);
}
