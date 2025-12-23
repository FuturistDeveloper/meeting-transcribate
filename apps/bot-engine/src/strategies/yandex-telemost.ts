import { chromium, Browser, Page } from 'playwright';
import { uploadToMinio } from '../uploader';
import { startRecording, stopRecording } from '../recorder';

interface MeetingJob {
    id: string;
    recordingId: string;
    meetingUrl: string;
    platform: string;
    botName: string;
    webhookUrl: string;
}

export async function joinMeeting(job: MeetingJob): Promise<void> {
    console.log(`[Yandex Telemost] Joining meeting: ${job.meetingUrl}`);

    let browser: Browser | null = null;

    try {
        // Send joining status
        await fetch(job.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                event: 'bot.joining',
                recording_id: job.recordingId,
            }),
        });

        browser = await chromium.launch({
            headless: true,
            args: [
                '--use-fake-ui-for-media-stream',
                '--use-fake-device-for-media-stream',
                '--disable-web-security',
                '--no-sandbox',
                '--disable-setuid-sandbox',
            ],
        });

        const context = await browser.newContext({
            permissions: ['microphone', 'camera'],
            viewport: { width: 1920, height: 1080 },
        });

        const page = await context.newPage();

        // Navigate to meeting
        await page.goto(job.meetingUrl, { waitUntil: 'networkidle' });

        // Wait for page to load and try to join
        await page.waitForTimeout(3000);

        // Try to set name and join (Yandex Telemost specific selectors)
        try {
            // Look for name input
            const nameInput = await page.$('input[placeholder*="имя"], input[name="name"]');
            if (nameInput) {
                await nameInput.fill(job.botName);
            }

            // Click join button
            const joinButton = await page.$('button:has-text("Присоединиться"), button:has-text("Войти")');
            if (joinButton) {
                await joinButton.click();
            }
        } catch (e) {
            console.log('[Yandex Telemost] Could not find join elements, continuing...');
        }

        await page.waitForTimeout(5000);

        // Send recording status
        await fetch(job.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                event: 'bot.recording',
                recording_id: job.recordingId,
            }),
        });

        // Start recording
        const outputPath = await startRecording(job.recordingId);

        // Wait for meeting to end (monitor for disconnect or timeout)
        // For now, record for 1 hour max
        const maxDuration = 60 * 60 * 1000; // 1 hour
        const checkInterval = 30000; // 30 seconds
        let elapsed = 0;

        while (elapsed < maxDuration) {
            await page.waitForTimeout(checkInterval);
            elapsed += checkInterval;

            // Check if meeting ended (look for "meeting ended" text)
            const ended = await page.$('text=/завершена|ended|закрыт/i');
            if (ended) {
                console.log('[Yandex Telemost] Meeting ended');
                break;
            }
        }

        // Stop recording and upload
        await stopRecording();
        const audioUrl = await uploadToMinio(outputPath, job.recordingId);

        // Send completion webhook
        await fetch(job.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                event: 'bot.done',
                recording_id: job.recordingId,
                audio_url: audioUrl,
            }),
        });

        console.log(`[Yandex Telemost] Recording completed: ${audioUrl}`);

    } finally {
        if (browser) {
            await browser.close();
        }
    }
}
