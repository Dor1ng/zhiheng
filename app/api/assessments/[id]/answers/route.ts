import { handle } from "../../../../server";
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return handle(req, "save", (await ctx.params).id);
}
