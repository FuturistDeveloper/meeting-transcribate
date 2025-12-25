import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";

/**
 * Webhook endpoint for meeting-bot notifications
 * https://github.com/screenappai/meeting-bot
 * 
 * Payload format:
 * {
 *   "recordingId": "abc123",
 *   "meetingLink": "https://...",
 *   "status": "completed",
 *   "timestamp": "2025-09-08T12:00:00Z",
 *   "blobUrl": "https://...",
 *   "metadata": {
 *     "userId": "...",
 *     "botId": "...",
 *     "storage": { ... }
 *   }
 * }
 */
export async function POST(req: Request) {
    try {
        const data = await req.json();

        console.log("Meeting-bot webhook received:", JSON.stringify(data, null, 2));

        const { recordingId, status, blobUrl, metadata } = data;

        // The botId from meeting-bot corresponds to our recording.id
        const botId = metadata?.botId || recordingId;

        if (!botId) {
            console.log("Webhook received without botId");
            return NextResponse.json({ ok: true });
        }

        // Find recording by ID (botId is our recording.id)
        const recording = await prisma.recording.findFirst({
            where: {
                id: botId,
            },
        });

        if (!recording) {
            console.log(`Recording not found: ${botId}`);
            return NextResponse.json({ ok: true });
        }

        console.log(`Processing webhook for recording ${recording.id}, status: ${status}`);

        if (status === "completed") {
            // Recording completed successfully
            const now = new Date();

            // Calculate duration if we have startedAt
            let duration: number | undefined;
            if (recording.startedAt) {
                duration = Math.floor((now.getTime() - recording.startedAt.getTime()) / 1000);
            }

            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "COMPLETED",
                    endedAt: now,
                    duration,
                    audioUrl: blobUrl || undefined,
                },
            });

            console.log(`Recording ${recording.id} completed, audioUrl: ${blobUrl}`);
        } else if (status === "failed" || status === "error") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "FAILED",
                    endedAt: new Date(),
                },
            });
        } else if (status === "recording" || status === "in_call") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "RECORDING",
                    startedAt: recording.startedAt || new Date(),
                },
            });
        }

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error("Meeting-bot webhook error:", error);
        return NextResponse.json(
            { error: error.message || "Webhook processing failed" },
            { status: 500 }
        );
    }
}
