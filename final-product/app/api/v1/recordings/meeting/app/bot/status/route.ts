import { NextResponse } from "next/server";

// Endpoint to handle meeting-bot status updates (ScreenApp.ai internal API)
// This is a stub to prevent 404 errors from meeting-bot
export async function PATCH(_req: Request) {
    return NextResponse.json({ success: true });
}

export async function POST(_req: Request) {
    return NextResponse.json({ success: true });
}
