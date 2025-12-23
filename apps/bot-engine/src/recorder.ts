import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

let ffmpegProcess: ChildProcess | null = null;
let currentOutputPath: string | null = null;

export async function startRecording(recordingId: string): Promise<string> {
    const outputDir = '/tmp/recordings';

    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    currentOutputPath = path.join(outputDir, `${recordingId}.mp3`);

    console.log(`[Recorder] Starting recording: ${currentOutputPath}`);

    // Record audio using PulseAudio
    ffmpegProcess = spawn('ffmpeg', [
        '-f', 'pulse',
        '-i', 'default',
        '-acodec', 'libmp3lame',
        '-ab', '128k',
        '-y',
        currentOutputPath,
    ]);

    ffmpegProcess.stdout?.on('data', (data) => {
        console.log(`[FFmpeg] ${data}`);
    });

    ffmpegProcess.stderr?.on('data', (data) => {
        console.log(`[FFmpeg] ${data}`);
    });

    return currentOutputPath;
}

export async function stopRecording(): Promise<void> {
    if (ffmpegProcess) {
        console.log('[Recorder] Stopping recording...');

        // Send 'q' to FFmpeg to stop gracefully
        ffmpegProcess.stdin?.write('q');

        await new Promise<void>((resolve) => {
            ffmpegProcess?.on('close', () => {
                console.log('[Recorder] Recording stopped');
                ffmpegProcess = null;
                resolve();
            });

            // Force kill after 5 seconds
            setTimeout(() => {
                if (ffmpegProcess) {
                    ffmpegProcess.kill('SIGKILL');
                    ffmpegProcess = null;
                    resolve();
                }
            }, 5000);
        });
    }
}

export function getCurrentOutputPath(): string | null {
    return currentOutputPath;
}
