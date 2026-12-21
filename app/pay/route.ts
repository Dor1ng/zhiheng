import { handle } from "../server";
export function POST(req: Request) {
  return handle(req, "pay");
}
