import type { Container } from '@cloudflare/containers';

export interface Env {
  TEMP_MEDIA: R2Bucket;
  SRT_OUTPUT: R2Bucket;
  AI: Ai;
  FFMPEG_CONTAINER: DurableObjectNamespace<Container>;
}

export interface JobStatus {
  jobId: string;
  status: 'uploading' | 'extracting' | 'transcribing' | 'generating' | 'complete' | 'error';
  progress?: number;
  error?: string;
  srtUrl?: string;
  createdAt: number;
  // Enhanced status info
  fileName?: string;
  fileSize?: number;
  audioDuration?: number;
  wordCount?: number;
  srtLines?: number;
  processingTimeMs?: number;
  currentStep?: string;
  // Debug mode
  debug?: boolean;
  debugAudioUrl?: string;
  audioSizeBytes?: number;
  // Output naming
  srtFileName?: string;
  // Video preview
  videoUrl?: string;
  videoWithSubsUrl?: string;
  mediaKey?: string; // R2 key for original video
}

export interface WhisperResponse {
  text: string;
  word_count?: number;
  words?: Array<{
    word: string;
    start: number;
    end: number;
  }>;
  vtt?: string;
  // New fields from whisper-large-v3-turbo
  transcription_info?: {
    language: string;
    language_probability: number;
    duration: number;
    duration_after_vad?: number;
  };
  segments?: Array<{
    start: number;
    end: number;
    text: string;
    temperature?: number;
    avg_logprob?: number;
    compression_ratio?: number;
    no_speech_prob?: number;
    words?: Array<{
      word: string;
      start: number;
      end: number;
    }>;
  }>;
}

export interface AudioExtractionResult {
  success: boolean;
  audioBase64?: string;
  error?: string;
  duration?: number;
}
