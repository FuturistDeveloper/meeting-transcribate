import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { recallService } from "@/lib/recall";

/**
 * Get audio/video URL for a recording from Recall.ai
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

        // Return stored audioUrl if available (webhook populated it)
        if (recording.audioUrl) {
            return NextResponse.json({
                audioUrl: recording.audioUrl,
                videoUrl: recording.audioUrl,
                status: recording.status,
            });
        }

        // Extract Recall bot ID if not in DB
        const recallBotId = recording.title?.startsWith("recall:")
            ? recording.title.replace("recall:", "")
            : null;

        if (!recallBotId) {
            return NextResponse.json(
                { error: "No media available" },
                { status: 404 }
            );
        }

        // Fetch from Recall API as backup
        try {
            const botData = await recallService.getBot(recallBotId);
            // console.log(`[Audio Debug] Bot data for ${recallBotId}:`, JSON.stringify(botData, null, 2));

            let videoUrl = botData.video_url;

            // If not directly on bot, try to find in recordings list
            if (!videoUrl && botData.recordings && botData.recordings.length > 0) {
                // Check if we have media shortcuts (direct URL)
                const firstRecording = botData.recordings[0];
                videoUrl = firstRecording.media_shortcuts?.video_mixed?.data?.download_url;

                if (!videoUrl) {
                    try {
                        // Try to get the first recording details explicitly
                        const recordingData = await recallService.getRecording(firstRecording.id);
                        videoUrl = recordingData.media?.download_url;
                    } catch (e) {
                        console.error("Error fetching recording details:", e);
                    }
                }
            }

            // If we found it, update our DB for future
            if (videoUrl) {
                await prisma.recording.update({
                    where: { id: recording.id },
                    data: { audioUrl: videoUrl }
                });
            }

            return NextResponse.json({
                audioUrl: videoUrl || null,
                videoUrl: videoUrl || null,
                status: recording.status,
            });
        } catch (error: any) {
            console.error("Error fetching from Recall:", error);
            return NextResponse.json(
                { error: "Failed to fetch media from Recall.ai" },
                { status: 500 }
            );
        }
    } catch (error) {
        console.error("Get audio error:", error);
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}
