import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";

interface TranscriptWord {
    text: string;
    start_ms: number;
    end_ms: number;
    speaker?: string;
}

/**
 * Get analysis (transcript) for a recording
 * Transcript is stored in the database (populated by webhook or direct storage)
 */
export async function GET(
    req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const recording = await prisma.recording.findFirst({
            where: {
                id: params.id,
                userId: session.user.id,
            },
        });

        if (!recording) {
            return NextResponse.json(
                { error: "Recording not found" },
                { status: 404 }
            );
        }

        // If we have stored transcript, return it
        if (recording.transcript) {
            try {
                const parsed = JSON.parse(recording.transcript);
                return NextResponse.json({
                    transcript: parsed,
                    text: Array.isArray(parsed)
                        ? parsed.map((w: TranscriptWord) => w.text).join(" ")
                        : recording.transcript,
                });
            } catch {
                return NextResponse.json({
                    transcript: null,
                    text: recording.transcript,
                });
            }
        }

        // No transcript available yet
        return NextResponse.json(
            { error: "Transcript not available yet" },
            { status: 404 }
        );
    } catch (error) {
        console.error("Get analysis error:", error);
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}
