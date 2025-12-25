import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { meetingBotService, detectPlatform } from "@/lib/meeting-bot";

export async function POST(req: Request) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const { meeting_url, bot_name } = await req.json();

        if (!meeting_url) {
            return NextResponse.json(
                { error: "meeting_url is required" },
                { status: 400 }
            );
        }

        // Detect platform from URL
        const platform = detectPlatform(meeting_url);

        // Check if meeting-bot is busy
        const isBusy = await meetingBotService.isBusy();
        if (isBusy) {
            return NextResponse.json(
                { error: "Bot is currently busy with another meeting. Please try again later." },
                { status: 409 }
            );
        }

        // Create recording record first to get the ID
        const recording = await prisma.recording.create({
            data: {
                userId: session.user.id,
                meetingUrl: meeting_url,
                platform,
                botName: bot_name || "Futurist AI Notetaker",
                status: "JOINING",
            },
        });

        // Join meeting via meeting-bot
        try {
            const result = await meetingBotService.joinMeeting({
                url: meeting_url,
                name: bot_name || "Futurist AI Notetaker",
                userId: session.user.id,
                botId: recording.id,
            });

            if (!result.success) {
                // Update status to failed
                await prisma.recording.update({
                    where: { id: recording.id },
                    data: { status: "FAILED" },
                });

                return NextResponse.json(
                    { error: result.message || "Failed to join meeting" },
                    { status: 500 }
                );
            }

            return NextResponse.json({
                id: recording.id,
                status: "JOINING",
                message: "Bot is joining the meeting",
            });
        } catch (botError: any) {
            // Update status to failed
            await prisma.recording.update({
                where: { id: recording.id },
                data: { status: "FAILED" },
            });
            throw botError;
        }
    } catch (error: any) {
        console.error("Join meeting error:", error);
        return NextResponse.json(
            { error: error.message || "Something went wrong" },
            { status: 500 }
        );
    }
}
