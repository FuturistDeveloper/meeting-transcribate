/**
 * Meeting Bot Service Client
 * For interacting with screenappai/meeting-bot
 * https://github.com/screenappai/meeting-bot
 */

// In Docker: http://meeting-bot:3000 (internal container port)
// Local dev: http://localhost:3001 (exposed port)
const MEETING_BOT_URL = process.env.MEETING_BOT_URL || "http://meeting-bot:3000";
const MEETING_BOT_TOKEN = process.env.MEETING_BOT_BEARER_TOKEN || "";

interface JoinMeetingParams {
    url: string;
    name?: string;
    userId: string;
    teamId?: string;
    botId?: string;
    timezone?: string;
}

interface JoinMeetingResponse {
    success: boolean;
    message: string;
    data?: {
        userId: string;
        teamId: string;
        status: string;
    };
    error?: string;
}

interface BusyResponse {
    isBusy: boolean;
}

type Platform = "google" | "microsoft" | "zoom";

function detectPlatform(meetingUrl: string): Platform {
    if (meetingUrl.includes("meet.google.com")) {
        return "google";
    } else if (meetingUrl.includes("teams.microsoft.com") || meetingUrl.includes("teams.live.com")) {
        return "microsoft";
    } else if (meetingUrl.includes("zoom.us") || meetingUrl.includes("zoom.com")) {
        return "zoom";
    }
    // Default to google for unknown
    return "google";
}

class MeetingBotService {
    private baseUrl: string;
    private bearerToken: string;

    constructor(baseUrl: string, bearerToken: string) {
        this.baseUrl = baseUrl;
        this.bearerToken = bearerToken;
    }

    private async request<T>(
        endpoint: string,
        options: RequestInit = {}
    ): Promise<T> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(this.bearerToken && { Authorization: `Bearer ${this.bearerToken}` }),
                ...options.headers,
            },
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Meeting Bot API error: ${response.status} - ${error}`);
        }

        return response.json();
    }

    /**
     * Join a meeting and start recording
     */
    async joinMeeting(params: JoinMeetingParams): Promise<JoinMeetingResponse> {
        const platform = detectPlatform(params.url);
        const endpoint = `/${platform}/join`;

        return this.request<JoinMeetingResponse>(endpoint, {
            method: "POST",
            body: JSON.stringify({
                bearerToken: this.bearerToken || "futurist-bot-token",
                url: params.url,
                name: params.name || "Futurist AI Notetaker",
                userId: params.userId,
                teamId: params.teamId || process.env.MEETING_BOT_TEAM_ID || "futurist-team",
                botId: params.botId,
                timezone: params.timezone || "Europe/Moscow",
            }),
        });
    }

    /**
     * Check if the bot is currently busy
     */
    async isBusy(): Promise<boolean> {
        try {
            const response = await this.request<BusyResponse>("/isbusy");
            return response.isBusy;
        } catch {
            return false;
        }
    }

    /**
     * Get metrics (Prometheus format)
     */
    async getMetrics(): Promise<string> {
        const response = await fetch(`${this.baseUrl}/metrics`);
        return response.text();
    }
}

// Export singleton instance
export const meetingBotService = new MeetingBotService(
    MEETING_BOT_URL,
    MEETING_BOT_TOKEN
);

export type { JoinMeetingParams, JoinMeetingResponse, Platform };
export { detectPlatform };
