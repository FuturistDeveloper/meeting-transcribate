import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { recallService } from "@/lib/recall";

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

        // Extract Recall bot ID if exists
        const recallBotId = recording.title?.startsWith("recall:")
            ? recording.title.replace("recall:", "")
            : null;

        let videoUrl = recording.audioUrl;
        let audioUrl = recording.audioUrl;
        let recallData: any = null;

        // If we have a Recall bot ID, try to get more data
        if (recallBotId && recording.status === "COMPLETED") {
            try {
                const botData = await recallService.getBot(recallBotId);
                recallData = botData;

                // Get video URL from media_shortcuts first (preferred)
                if (botData.recordings && botData.recordings.length > 0) {
                    const firstRecording = botData.recordings[0];

                    // Check for video_mixed URL
                    const videoMixedUrl = firstRecording.media_shortcuts?.video_mixed?.data?.download_url;
                    if (videoMixedUrl) {
                        videoUrl = videoMixedUrl;
                    }

                    // Check for audio_mixed URL (preferred for audio player)
                    const audioMixedUrl = firstRecording.media_shortcuts?.audio_mixed?.data?.download_url;
                    if (audioMixedUrl) {
                        audioUrl = audioMixedUrl;
                    } else {
                        // Fallback to video URL for audio
                        audioUrl = videoUrl;
                    }
                }

                // Fallback to direct video_url on bot if no media_shortcuts
                if (!videoUrl && botData.video_url) {
                    videoUrl = botData.video_url;
                    audioUrl = botData.video_url;
                }
            } catch (e) {
                console.log("Could not fetch Recall bot data:", e);
            }
        }

        return NextResponse.json({
            ...recording,
            videoUrl,
            audioUrl,
            recallData,
            title: recording.title?.replace(/^recall:.*$/, "Meeting Recording") || "Meeting Recording",
        });
    } catch (error) {
        console.error("Get recording error:", error);
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}

export async function DELETE(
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

        await prisma.recording.delete({
            where: { id: params.id },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Delete recording error:", error);
        return NextResponse.json(
            { error: "Something went wrong" },
            { status: 500 }
        );
    }
}
