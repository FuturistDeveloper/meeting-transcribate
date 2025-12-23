import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { recallService } from "@/lib/recall";

/**
 * Webhook endpoint for Recall.ai callbacks
 */
export async function POST(req: Request) {
    try {
        const data = await req.json();

        // console.log("Recall webhook received:", JSON.stringify(data, null, 2));

        const event = data.event as string;
        const botId = data.data?.bot?.id;

        if (!botId) {
            console.log("Webhook received without bot_id");
            return NextResponse.json({ ok: true });
        }

        // Find recording by Recall bot ID (stored in title as "recall:BOT_ID")
        const recording = await prisma.recording.findFirst({
            where: {
                title: `recall:${botId}`,
            },
        });

        if (!recording) {
            console.log(`Recording not found for bot: ${botId}`);
            return NextResponse.json({ ok: true });
        }

        // console.log(`Processing event ${event} for recording ${recording.id}`);

        // Handle different events
        if (event === "bot.joining_call") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: { status: "JOINING" },
            });
        }
        else if (event === "bot.in_waiting_room") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: { status: "JOINING" },
            });
        }
        else if (event === "bot.in_call_not_recording" || event === "bot.in_call_recording") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "RECORDING",
                    startedAt: new Date(),
                },
            });
        }
        else if (event === "bot.call_ended") {
            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "PROCESSING",
                    endedAt: new Date(),
                },
            });
        }
        else if (event === "bot.done") {
            // Bot finished, get transcript
            try {
                const transcript = await recallService.getTranscript(botId);

                // Calculate duration
                const updatedRecording = await prisma.recording.findUnique({
                    where: { id: recording.id },
                });

                let duration: number | undefined;
                if (updatedRecording?.startedAt && updatedRecording?.endedAt) {
                    duration = Math.floor(
                        (updatedRecording.endedAt.getTime() - updatedRecording.startedAt.getTime()) / 1000
                    );
                }

                await prisma.recording.update({
                    where: { id: recording.id },
                    data: {
                        status: "COMPLETED",
                        transcript: transcript || undefined,
                        duration,
                    },
                });
            } catch (err) {
                console.error("Error getting transcript:", err);
                await prisma.recording.update({
                    where: { id: recording.id },
                    data: {
                        status: "COMPLETED",
                    },
                });
            }
        }
        else if (event === "bot.fatal") {
            const subCode = data.data?.data?.sub_code;
            await prisma.recording.update({
                where: { id: recording.id },
                data: {
                    status: "FAILED",
                    title: `Failed: ${subCode || "Unknown error"}`,
                },
            });
        }
        else if (event === "transcript.done") {
            // Transcript is ready, fetch and save
            try {
                const transcript = await recallService.getTranscript(botId);
                await prisma.recording.update({
                    where: { id: recording.id },
                    data: { transcript },
                });
            } catch (err) {
                console.error("Error getting transcript:", err);
            }
        }
        else if (event === "video_mixed.done") {
            // Video is ready! Get video_mixed ID and fetch download URL
            const videoMixedId = data.data?.video_mixed?.id;
            // console.log(`Video mixed done event, video_mixed_id: ${videoMixedId}`);

            if (videoMixedId) {
                try {
                    const videoMixed = await recallService.getVideoMixed(videoMixedId);
                    const videoUrl = videoMixed.download?.url;
                    // console.log(`Got video URL: ${videoUrl}`);

                    if (videoUrl) {
                        await prisma.recording.update({
                            where: { id: recording.id },
                            data: { audioUrl: videoUrl },
                        });
                    }
                } catch (err) {
                    console.error("Error getting video URL:", err);
                }
            }
        }
        else if (event === "recording.done") {
            // Recording file is ready - get recording ID and fetch it
            const recallRecordingId = data.data?.recording?.id;
            // console.log(`Recording done event, recording_id: ${recallRecordingId}`);

            if (recallRecordingId) {
                try {
                    const recallRecording = await recallService.getRecording(recallRecordingId);
                    const videoUrl = recallRecording.media?.download_url;
                    // console.log(`Got video URL from recording: ${videoUrl}`);

                    if (videoUrl) {
                        await prisma.recording.update({
                            where: { id: recording.id },
                            data: { audioUrl: videoUrl },
                        });
                    }
                } catch (err) {
                    console.error("Error getting recording:", err);
                }
            }
        }

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error("Recall webhook error:", error);
        return NextResponse.json(
            { error: error.message || "Webhook processing failed" },
            { status: 500 }
        );
    }
}
