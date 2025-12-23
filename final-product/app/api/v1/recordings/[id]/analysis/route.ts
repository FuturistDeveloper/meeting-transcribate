import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { recallService } from "@/lib/recall";

interface TranscriptWord {
    text: string;
    start_ms: number;
    end_ms: number;
    speaker?: string;
}

/**
 * Get analysis (transcript) for a recording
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

        // Extract Recall bot ID
        const recallBotId = recording.title?.startsWith("recall:")
            ? recording.title.replace("recall:", "")
            : null;

        if (!recallBotId) {
            return NextResponse.json(
                { error: "No transcript available" },
                { status: 404 }
            );
        }

        // Try to fetch transcript from Recall.ai
        try {
            const transcript = await recallService.getTranscript(recallBotId);

            if (transcript) {
                // Store transcript for future use
                await prisma.recording.update({
                    where: { id: params.id },
                    data: { transcript },
                });

                try {
                    const parsed = JSON.parse(transcript);
                    return NextResponse.json({
                        transcript: parsed,
                        text: Array.isArray(parsed)
                            ? parsed.map((w: TranscriptWord) => w.text).join(" ")
                            : transcript,
                    });
                } catch {
                    return NextResponse.json({
                        transcript: null,
                        text: transcript,
                    });
                }
            }

            return NextResponse.json(
                { error: "Transcript not ready yet" },
                { status: 404 }
            );
        } catch (error: any) {
            console.error("Error fetching transcript from Recall:", error);
            return NextResponse.json(
                { error: "Failed to fetch transcript" },
                { status: 500 }
            );
        }
    } catch (error) {
        console.error("Get analysis error:", error);
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}
