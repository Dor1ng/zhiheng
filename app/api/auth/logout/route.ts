import { handle } from "../../../server";
export async function POST(req: Request) {
  return handle(req, "logout");
}
