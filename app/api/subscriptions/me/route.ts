import { handle } from "../../../server";
export async function GET(req: Request) {
  return handle(req, "subscription");
}
