import { read } from "../read"

export const dynamic = "force-dynamic"

export async function GET(request: Request, context: { params: Promise<{ segments: string[] }> }) {
  return read(request, (await context.params).segments)
}
