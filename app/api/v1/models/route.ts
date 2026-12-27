import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, OPTIONS"
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers });
}

export async function GET() {
  return NextResponse.json({
    object: "list",
    data: [{
      id: "aura",
      object: "model",
      created: 0,
      owned_by: "kcs",
      permission: [],
      root: "aura",
      parent: null
    }]
  }, { headers });
}
