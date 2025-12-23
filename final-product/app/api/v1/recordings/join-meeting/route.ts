import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { recallService } from "@/lib/recall";

export async function POST(req: Request) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const { meeting_url, platform, bot_name } = await req.json();

        if (!meeting_url) {
            return NextResponse.json(
                { error: "meeting_url is required" },
                { status: 400 }
            );
        }

        // Detect platform from URL if not provided
        let detectedPlatform = platform;
        if (!detectedPlatform) {
            if (meeting_url.includes("zoom.us")) {
                detectedPlatform = "zoom";
            } else if (meeting_url.includes("meet.google.com")) {
                detectedPlatform = "google_meet";
            } else if (meeting_url.includes("teams.microsoft.com")) {
                detectedPlatform = "teams";
            } else {
                return NextResponse.json(
                    { error: "Unsupported meeting platform. Supported: Zoom, Google Meet, Teams" },
                    { status: 400 }
                );
            }
        }

        // Create bot via Recall.ai
        const recallBot = await recallService.createBot({
            meeting_url,
            bot_name: bot_name || "Futurist AI Notetaker",
        });

        // Create recording record with Recall bot ID
        const recording = await prisma.recording.create({
            data: {
                userId: session.user.id,
                meetingUrl: meeting_url,
                platform: detectedPlatform,
                botName: bot_name || "Futurist AI Notetaker",
                status: "JOINING",
                // Store Recall bot ID in a metadata field or use it as the title temporarily
                title: `recall:${recallBot.id}`,
            },
        });

        return NextResponse.json({
            id: recording.id,
            bot_id: recallBot.id,
            status: "JOINING",
            message: "Bot is joining the meeting",
        });
    } catch (error: any) {
        console.error("Join meeting error:", error);
        return NextResponse.json(
            { error: error.message || "Something went wrong" },
            { status: 500 }
        );
    }
}
