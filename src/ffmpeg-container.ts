import { Container } from '@cloudflare/containers';
import type { AudioExtractionResult } from './types';

/**
 * FFmpegContainer - Cloudflare Container for audio extraction
 *
 * This container runs an ffmpeg-based service that:
 * 1. Downloads media from a presigned R2 URL
 * 2. Extracts audio using ffmpeg
 * 3. Returns the audio as base64-encoded data
 */
export class FFmpegContainer extends Container {
  // Container listens on port 8080
  defaultPort = 8080;

  // Auto-shutdown after 5 minutes of inactivity
  // This ensures cleanup after processing is complete
  sleepAfter = '5m';

  // Environment variables passed to the container
  envVars = {
    NODE_ENV: 'production',
  };

  override onStart(): void {
    console.log('[FFmpegContainer] Container started successfully');
  }

  override onStop(params: { exitCode: number; reason: string }): void {
    console.log(`[FFmpegContainer] Container stopped - exit code: ${params.exitCode}, reason: ${params.reason}`);
  }

  override onError(error: unknown): void {
    console.error('[FFmpegContainer] Container error:', error);
    throw error;
  }

  override async onActivityExpired(): Promise<void> {
    console.log('[FFmpegContainer] Activity timeout - shutting down');
    await this.destroy();
  }

  /**
   * Extract audio from a media file
   * @param mediaUrl - Presigned URL to download the media file
   * @returns Audio data as base64 string
   */
  async extractAudio(mediaUrl: string): Promise<AudioExtractionResult> {
    try {
      // Send request to container's extraction endpoint
      const response = await this.containerFetch('/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mediaUrl }),
      });

      if (!response.ok) {
        const error = await response.text();
        return { success: false, error };
      }

      const result = await response.json() as AudioExtractionResult;
      return result;
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Health check endpoint
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.containerFetch('/health');
      return response.ok;
    } catch {
      return false;
    }
  }
}
