import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";

// Convert internal Docker MinIO URL to browser-accessible URL
function fixMinioUrl(url: string | null): string | null {
    if (!url) return null;

    // Replace internal Docker hostname with public endpoint
    const publicEndpoint = process.env.MINIO_PUBLIC_ENDPOINT || "http://localhost:9000";

    // Handle both minio:9000 and http://minio:9000 patterns
    return url
        .replace(/http:\/\/minio:9000/g, publicEndpoint)
        .replace(/minio:9000/g, publicEndpoint.replace('http://', ''));
}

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

        // audioUrl is populated by webhook from meeting-bot
        // Fix the URL for browser access (minio:9000 -> localhost:9000)
        const videoUrl = fixMinioUrl(recording.audioUrl);
        const audioUrl = fixMinioUrl(recording.audioUrl);

        return NextResponse.json({
            ...recording,
            videoUrl,
            audioUrl,
            title: recording.title || "Meeting Recording",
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
