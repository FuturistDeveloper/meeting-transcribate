import Redis from 'ioredis';
import { joinMeeting } from './strategies/yandex-telemost';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const redis = new Redis(REDIS_URL);

interface MeetingJob {
    id: string;
    recordingId: string;
    meetingUrl: string;
    platform: string;
    botName: string;
    webhookUrl: string;
}

async function processJob(job: MeetingJob) {
    console.log(`[Bot Engine] Processing job: ${job.id}`);

    try {
        if (job.platform === 'yandex_telemost') {
            await joinMeeting(job);
        } else {
            console.log(`[Bot Engine] Unsupported platform: ${job.platform}`);
        }
    } catch (error) {
        console.error(`[Bot Engine] Job failed:`, error);
        // Send failure webhook
        await fetch(job.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                event: 'bot.error',
                recording_id: job.recordingId,
                error: String(error),
            }),
        });
    }
}

async function main() {
    console.log('[Bot Engine] Starting...');
    console.log(`[Bot Engine] Connected to Redis: ${REDIS_URL}`);

    while (true) {
        try {
            // Block and wait for job from queue
            const result = await redis.brpop('meeting-jobs', 0);

            if (result) {
                const [, jobData] = result;
                const job = JSON.parse(jobData) as MeetingJob;
                await processJob(job);
            }
        } catch (error) {
            console.error('[Bot Engine] Queue error:', error);
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
}

main().catch(console.error);
