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
  const created = 0;
  const permission: unknown[] = [];
  return NextResponse.json({
    object: "list",
    data: [
      {
        id: "aura",
        object: "model",
        created,
        owned_by: "kcs",
        permission,
        root: "aura",
        parent: null,
        description: "Aura general-purpose assistant"
      },
      {
        id: "aura-vision",
        object: "model",
        created,
        owned_by: "kcs",
        permission,
        root: "aura-vision",
        parent: null,
        description: "Aura vision model for screenshots, OCR, UI controls and image understanding",
        input_modalities: ["text", "image"],
        output_modalities: ["text"]
      }
    ]
  }, { headers });
}

