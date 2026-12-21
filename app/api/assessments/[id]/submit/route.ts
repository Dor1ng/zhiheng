import { handle } from "../../../../server";
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return handle(req, "submit", (await ctx.params).id);
}
