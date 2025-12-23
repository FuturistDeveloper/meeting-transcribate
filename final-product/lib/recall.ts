const RECALL_API_URL = "https://us-west-2.recall.ai/api/v1";

interface RecallBot {
    id: string;
    meeting_url: {
        meeting_id: string;
        platform: string;
    };
    bot_name: string;
    status_changes: Array<{
        code: string;
        created_at: string;
    }>;
    video_url?: string;
    recordings?: Array<{
        id: string;
        media_shortcuts?: {
            video_mixed?: {
                data?: {
                    download_url?: string;
                };
            };
            audio_mixed?: {
                data?: {
                    download_url?: string;
                };
            };
        };
    }>;
    transcript?: Array<{
        speaker: string;
        words: Array<{ text: string; start_time: number; end_time: number }>;
    }>;
}

interface RecallRecording {
    id: string;
    bot_id: string;
    status: {
        code: string;
    };
    media?: {
        download_url?: string;
    };
}

interface RecallVideoMixed {
    id: string;
    recording_id: string;
    status: {
        code: string;
    };
    download?: {
        url?: string;
    };
}

interface RecallTranscript {
    id: string;
    recording_id: string;
    status: {
        code: string;
    };
    words?: Array<{
        text: string;
        start_timestamp: number;
        end_timestamp: number;
        speaker: string;
    }>;
}

interface CreateBotOptions {
    meeting_url: string;
    bot_name?: string;
    join_at?: Date;
}

class RecallService {
    private apiKey: string;

    constructor(apiKey: string) {
        this.apiKey = apiKey;
    }

    private async request<T>(
        endpoint: string,
        options: RequestInit = {}
    ): Promise<T> {
        const response = await fetch(`${RECALL_API_URL}${endpoint}`, {
            ...options,
            headers: {
                Authorization: `Token ${this.apiKey}`,
                "Content-Type": "application/json",
                ...options.headers,
            },
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Recall API error: ${response.status} - ${error}`);
        }

        return response.json();
    }

    /**
     * Create a bot to join a meeting
     */
    async createBot(options: CreateBotOptions): Promise<RecallBot> {
        return this.request<RecallBot>("/bot", {
            method: "POST",
            body: JSON.stringify({
                meeting_url: options.meeting_url,
                bot_name: options.bot_name || "Futurist AI Notetaker",
            }),
        });
    }

    /**
     * Get bot status and details
     */
    async getBot(botId: string): Promise<RecallBot> {
        return this.request<RecallBot>(`/bot/${botId}`);
    }

    /**
     * Get recording details
     */
    async getRecording(recordingId: string): Promise<RecallRecording> {
        return this.request<RecallRecording>(`/recording/${recordingId}`);
    }

    /**
     * Get video mixed (combined video) details
     */
    async getVideoMixed(videoMixedId: string): Promise<RecallVideoMixed> {
        return this.request<RecallVideoMixed>(`/video_mixed/${videoMixedId}`);
    }

    /**
     * Get transcript details
     */
    async getTranscriptData(transcriptId: string): Promise<RecallTranscript> {
        return this.request<RecallTranscript>(`/transcript/${transcriptId}`);
    }

    /**
     * Get transcript from a finished meeting (by bot ID)
     */
    async getTranscript(botId: string): Promise<string> {
        const bot = await this.getBot(botId);

        if (!bot.transcript || bot.transcript.length === 0) {
            return "";
        }

        // Convert transcript array to readable text
        return bot.transcript
            .map((segment) => {
                const text = segment.words.map((w) => w.text).join(" ");
                return `${segment.speaker}: ${text}`;
            })
            .join("\n");
    }

    /**
     * Leave the meeting (stop recording)
     */
    async leaveBot(botId: string): Promise<void> {
        await this.request(`/bot/${botId}/leave_call`, {
            method: "POST",
        });
    }

    /**
     * Delete bot
     */
    async deleteBot(botId: string): Promise<void> {
        await this.request(`/bot/${botId}`, {
            method: "DELETE",
        });
    }
}

// Export singleton instance
export const recallService = new RecallService(
    process.env.RECALL_API_KEY || ""
);

export type { RecallBot, RecallRecording, RecallVideoMixed, RecallTranscript, CreateBotOptions };
