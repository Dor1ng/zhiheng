import { handle } from "../../../server";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return handle(req, "orderStatus", (await ctx.params).id);
}
