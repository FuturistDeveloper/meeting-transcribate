
import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

if (process.env.DATABASE_URL) {
    process.env.DATABASE_URL = process.env.DATABASE_URL.replace("postgres:5432", "localhost:5432");
}

async function main() {
    // Dynamic imports to ensure env vars are set
    const { PrismaClient } = await import("@prisma/client");
    const { recallService } = await import("../lib/recall");

    const prisma = new PrismaClient();

    try {
        const recording = await prisma.recording.findFirst({
            where: {
                title: {
                    startsWith: "recall:"
                }
            }
        });

        if (!recording) {
            console.log("No recording found with recall: ID");
            return;
        }

        const botId = (recording.title || "").replace("recall:", "");
        console.log(`Found bot ID: ${botId}`);

        const bot = await recallService.getBot(botId);
        console.log("Bot Recordings Data:", JSON.stringify(bot.recordings, null, 2));

    } catch (error) {
        console.error("Error:", error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
