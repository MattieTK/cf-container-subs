import { Container, getContainer } from '@cloudflare/containers';
import { Buffer } from 'node:buffer';
import type { Env, JobStatus, WhisperResponse, AudioExtractionResult } from './types';
import { FFmpegContainer } from './ffmpeg-container';
import { generateSrt, convertVttToSrt } from './srt-generator';
import { getUploadPageHtml } from './ui';
import { logger, Logger } from './logger';

// Re-export the Container class for Durable Objects
export { FFmpegContainer };

// In-memory job status store (in production, use KV or D1)
const jobStatuses = new Map<string, JobStatus>();

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const requestId = crypto.randomUUID().slice(0, 8);
    const log = logger.child({ requestId, path: url.pathname, method: request.method });

    log.debug('Incoming request');

    try {
      // Serve the upload UI
      if (url.pathname === '/' && request.method === 'GET') {
        log.debug('Serving upload UI');
        return new Response(getUploadPageHtml(), {
          headers: { 'Content-Type': 'text/html' },
        });
      }

      // Handle file upload
      if (url.pathname === '/api/upload' && request.method === 'POST') {
        return handleUpload(request, env, ctx, log);
      }

      // Get job status
      if (url.pathname.startsWith('/api/status/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          log.warn('Status request missing job ID');
          return new Response('Job ID required', { status: 400 });
        }
        return handleStatus(jobId, log);
      }

      // Download SRT file
      if (url.pathname.startsWith('/api/download/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          log.warn('Download request missing job ID');
          return new Response('Job ID required', { status: 400 });
        }
        return handleDownload(jobId, env, log);
      }

      // Download debug audio file
      if (url.pathname.startsWith('/api/debug-audio/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          log.warn('Debug audio request missing job ID');
          return new Response('Job ID required', { status: 400 });
        }
        return handleDebugAudioDownload(jobId, env, log);
      }

      // List recent SRT files
      if (url.pathname === '/api/recent' && request.method === 'GET') {
        return handleListRecent(request, env, log);
      }

      // Serve video for preview
      if (url.pathname.startsWith('/api/video/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          return new Response('Job ID required', { status: 400 });
        }
        return handleVideoPreview(jobId, env, log);
      }

      // Serve video with embedded subtitles
      if (url.pathname.startsWith('/api/video-with-subs/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          return new Response('Job ID required', { status: 400 });
        }
        return handleVideoWithSubs(jobId, env, log);
      }

      // Serve SRT as VTT for video track
      if (url.pathname.startsWith('/api/subtitles/') && request.method === 'GET') {
        const jobId = url.pathname.split('/').pop();
        if (!jobId) {
          return new Response('Job ID required', { status: 400 });
        }
        return handleSubtitlesVtt(jobId, env, log);
      }

      log.warn('Route not found');
      return new Response('Not Found', { status: 404 });

    } catch (error) {
      log.error('Unhandled request error', error);
      return new Response('Internal Server Error', { status: 500 });
    }
  },
};

/**
 * Handle file upload and start processing
 */
async function handleUpload(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  parentLog: Logger
): Promise<Response> {
  const log = parentLog.child({ stage: 'upload' });

  try {
    // Check for debug mode and user ID
    const url = new URL(request.url);
    const debugMode = url.searchParams.get('debug') === 'true';
    const userId = request.headers.get('X-User-Id') || 'anonymous';

    log.info('Processing upload request', { debugMode, userId });

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const vocabulary = formData.get('vocabulary') as string | null;

    if (!file) {
      log.warn('Upload request missing file');
      return new Response('No file provided', { status: 400 });
    }

    if (vocabulary) {
      log.info('Custom vocabulary provided', { vocabularyLength: vocabulary.length });
    }

    log.info('File received', {
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
    });

    // Validate file type
    const allowedTypes = ['video/', 'audio/'];
    const isAllowed = allowedTypes.some(type => file.type.startsWith(type));
    if (!isAllowed && !file.name.match(/\.(mp4|mov|avi|mkv|mp3|wav|m4a|webm|ogg)$/i)) {
      log.warn('Invalid file type rejected', { fileType: file.type, fileName: file.name });
      return new Response('Invalid file type', { status: 400 });
    }

    // Generate job ID
    const jobId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const jobLog = log.child({ jobId });

    jobLog.info('Job created', { fileName: file.name, fileSize: file.size });

    // Upload to R2
    const mediaKey = `uploads/${jobId}/${file.name}`;

    // Initialize job status with file info
    const status: JobStatus = {
      jobId,
      status: 'uploading',
      createdAt: Date.now(),
      fileName: file.name,
      fileSize: file.size,
      currentStep: 'Uploading file to storage...',
      debug: debugMode,
      mediaKey,
    };
    jobStatuses.set(jobId, status);

    await jobLog.time('R2 upload', async () => {
      await env.TEMP_MEDIA.put(mediaKey, file.stream(), {
        httpMetadata: {
          contentType: file.type,
        },
        customMetadata: {
          originalName: file.name,
          jobId,
        },
      });
    });

    jobLog.info('File uploaded to R2', { mediaKey, fileSize: file.size });

    // Start processing in background
    ctx.waitUntil(processMedia(jobId, mediaKey, file.name, file.size, env, debugMode, userId, vocabulary));

    return Response.json({ jobId, debug: debugMode });

  } catch (error) {
    log.error('Upload handler failed', error);
    return new Response('Upload failed', { status: 500 });
  }
}

/**
 * Process media file: extract audio, transcribe, generate SRT
 */
async function processMedia(
  jobId: string,
  mediaKey: string,
  originalFileName: string,
  fileSize: number,
  env: Env,
  debugMode: boolean = false,
  userId: string = 'anonymous',
  vocabulary: string | null = null
): Promise<void> {
  const log = logger.child({ jobId, stage: 'processing', debugMode, userId, hasVocabulary: !!vocabulary });

  // Generate SRT filename from original filename (e.g., video.mp4 -> video-subs.srt)
  const baseName = originalFileName.replace(/\.[^/.]+$/, ''); // Remove extension
  const srtFileName = `${baseName}-subs.srt`;
  const status = jobStatuses.get(jobId);

  if (!status) {
    log.error('Job status not found at start of processing');
    return;
  }

  const processingStart = Date.now();
  log.info('Starting media processing pipeline', { mediaKey, fileSize });

  try {
    // ========================================
    // Step 1: Start container and extract audio
    // ========================================
    status.status = 'extracting';
    status.progress = 10;
    status.currentStep = 'Starting processing container...';
    jobStatuses.set(jobId, status);

    log.info('Stage 1: Audio extraction starting');

    // Get the container instance for this job
    const container = getContainer(env.FFMPEG_CONTAINER, jobId) as FFmpegContainer;

    await log.time('Container startup', async () => {
      await container.startAndWaitForPorts({ ports: [8080] });
    });

    status.progress = 20;
    status.currentStep = 'Container ready, fetching media...';
    jobStatuses.set(jobId, status);

    log.info('Container ready, fetching media from R2');

    // Read media from R2
    const mediaObject = await log.time('R2 media fetch', async () => {
      return env.TEMP_MEDIA.get(mediaKey);
    });

    if (!mediaObject) {
      throw new Error('Media file not found in R2');
    }

    status.progress = 30;
    status.currentStep = 'Extracting audio with FFmpeg...';
    jobStatuses.set(jobId, status);

    log.info('Sending media to container for extraction', { mediaSize: fileSize });

    // Send media to container for audio extraction
    // containerFetch requires a full URL, not a relative path
    const extractResponse = await log.time('FFmpeg audio extraction', async () => {
      return container.containerFetch('http://container:8080/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: mediaObject.body,
      });
    });

    if (!extractResponse.ok) {
      const errorText = await extractResponse.text();
      log.error('Container extraction failed', null, {
        httpStatus: extractResponse.status,
        errorBody: errorText,
      });
      throw new Error(`Audio extraction failed: ${errorText}`);
    }

    const audioResult = await extractResponse.json() as AudioExtractionResult;

    if (!audioResult.success || !audioResult.audioBase64) {
      log.error('Audio extraction returned failure', null, {
        success: audioResult.success,
        error: audioResult.error,
      });
      throw new Error(audioResult.error || 'Audio extraction returned no data');
    }

    const audioSizeBytes = Math.round((audioResult.audioBase64.length * 3) / 4);
    status.audioDuration = audioResult.duration;
    status.audioSizeBytes = audioSizeBytes;
    log.info('Audio extraction complete', {
      audioSizeBytes,
      audioDuration: audioResult.duration,
    });

    // Save debug audio if debug mode is enabled
    if (debugMode) {
      const debugAudioKey = `debug/${jobId}/audio.wav`;
      const audioBuffer = Buffer.from(audioResult.audioBase64, 'base64');

      await log.time('R2 debug audio upload', async () => {
        await env.TEMP_MEDIA.put(debugAudioKey, audioBuffer, {
          httpMetadata: {
            contentType: 'audio/wav',
            contentDisposition: `attachment; filename="${jobId}-audio.wav"`,
          },
          customMetadata: {
            jobId,
            duration: String(audioResult.duration || 0),
          },
        });
      });

      status.debugAudioUrl = `/api/debug-audio/${jobId}`;
      jobStatuses.set(jobId, status);
      log.info('Debug audio saved to R2', { debugAudioKey, audioSizeBytes });
    }

    // ========================================
    // Step 2: Transcribe with Whisper
    // ========================================
    status.status = 'transcribing';
    status.progress = 50;
    status.currentStep = `Transcribing ${audioResult.duration ? Math.round(audioResult.duration) + 's of audio' : 'audio'} with Whisper AI...`;
    jobStatuses.set(jobId, status);

    log.info('Stage 2: Whisper transcription starting', { audioSizeBytes });

    // Use base64 directly for whisper-large-v3-turbo model
    log.debug('Sending audio to Whisper', { base64Length: audioResult.audioBase64.length });

    const whisperResponse = await log.time('Whisper AI transcription', async () => {
      // Add vocabulary as initial prompt if provided
      if (vocabulary) {
        log.info('Using custom vocabulary for transcription', { vocabulary: vocabulary.slice(0, 200) });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return env.AI.run('@cf/openai/whisper-large-v3-turbo', {
        audio: audioResult.audioBase64,
        vad_filter: true, // Filter out non-speech segments
        initial_prompt: vocabulary || undefined,
      } as any) as Promise<WhisperResponse>;
    });

    if (!whisperResponse.text) {
      log.error('Whisper returned empty transcription', null, {
        response: JSON.stringify(whisperResponse).slice(0, 500),
      });
      throw new Error('Transcription returned no text');
    }

    log.info('Whisper transcription complete', {
      wordCount: whisperResponse.word_count,
      textLength: whisperResponse.text.length,
      hasWordTimings: !!(whisperResponse.words && whisperResponse.words.length > 0),
      hasVtt: !!whisperResponse.vtt,
      hasSegments: !!(whisperResponse.segments && whisperResponse.segments.length > 0),
      transcriptionInfo: whisperResponse.transcription_info,
    });

    // ========================================
    // Step 3: Generate SRT
    // ========================================
    status.status = 'generating';
    status.progress = 80;
    status.currentStep = 'Generating SRT subtitles...';
    status.wordCount = whisperResponse.word_count;
    jobStatuses.set(jobId, status);

    log.info('Stage 3: SRT generation starting');

    let srtContent: string;
    let srtMethod: string;

    // Priority: segments (from v3-turbo) > VTT > word timings > fallback
    if (whisperResponse.segments && whisperResponse.segments.length > 0) {
      srtMethod = 'segments';
      srtContent = generateSrt(whisperResponse);
    } else if (whisperResponse.vtt) {
      srtMethod = 'vtt_conversion';
      srtContent = convertVttToSrt(whisperResponse.vtt);
    } else {
      srtMethod = 'word_timings_or_fallback';
      srtContent = generateSrt(whisperResponse);
    }

    const srtLines = srtContent.split('\n').filter(line => line.trim()).length;
    log.info('SRT generated', {
      method: srtMethod,
      srtSizeBytes: srtContent.length,
      srtLines,
    });

    // ========================================
    // Step 4: Save SRT to R2
    // ========================================
    status.progress = 90;
    status.currentStep = 'Saving subtitle file...';
    jobStatuses.set(jobId, status);

    const srtKey = `srt/${jobId}/${srtFileName}`;

    await log.time('R2 SRT upload', async () => {
      await env.SRT_OUTPUT.put(srtKey, srtContent, {
        httpMetadata: {
          contentType: 'application/x-subrip',
          contentDisposition: `attachment; filename="${srtFileName}"`,
        },
        customMetadata: {
          jobId,
          userId,
          originalFileName,
          srtFileName,
          wordCount: String(whisperResponse.word_count || 0),
          createdAt: new Date().toISOString(),
        },
      });
    });

    log.info('SRT saved to R2', { srtKey, srtFileName });

    // ========================================
    // Step 5: Cleanup (keep video for 2hr preview)
    // ========================================
    status.progress = 95;
    status.currentStep = 'Finalizing...';
    jobStatuses.set(jobId, status);

    log.info('Stage 5: Cleanup starting (keeping video for preview)');

    // Don't delete media - keep it for 2hr preview
    // Video will be cleaned up by R2 lifecycle rules or manual cleanup

    await log.time('Container destruction', async () => {
      await container.destroy();
    });

    // ========================================
    // Complete
    // ========================================
    const totalDuration = Date.now() - processingStart;
    status.status = 'complete';
    status.progress = 100;
    status.srtUrl = `/api/download/${jobId}`;
    status.srtFileName = srtFileName;
    status.videoUrl = `/api/video/${jobId}`;
    status.videoWithSubsUrl = `/api/video-with-subs/${jobId}`;
    status.currentStep = 'Complete!';
    status.srtLines = srtLines;
    status.processingTimeMs = totalDuration;
    jobStatuses.set(jobId, status);
    log.info('Processing pipeline complete', {
      totalDurationMs: totalDuration,
      inputSizeBytes: fileSize,
      outputSizeBytes: srtContent.length,
      wordCount: whisperResponse.word_count,
    });

  } catch (error) {
    const totalDuration = Date.now() - processingStart;
    log.error('Processing pipeline failed', error, {
      failedAtStage: status.status,
      totalDurationMs: totalDuration,
    });

    status.status = 'error';
    status.error = error instanceof Error ? error.message : 'Unknown error';
    jobStatuses.set(jobId, status);

    // Cleanup on error
    try {
      log.debug('Attempting cleanup after error');
      await env.TEMP_MEDIA.delete(mediaKey);
      log.debug('Temp media cleaned up after error');
    } catch (cleanupError) {
      log.warn('Cleanup after error failed', { cleanupError: String(cleanupError) });
    }
  }
}

/**
 * Get job status
 */
function handleStatus(jobId: string, log: Logger): Response {
  const statusLog = log.child({ jobId });
  const status = jobStatuses.get(jobId);

  if (!status) {
    statusLog.debug('Job not found');
    return Response.json({ error: 'Job not found' }, { status: 404 });
  }

  statusLog.debug('Returning job status', { status: status.status, progress: status.progress });
  return Response.json(status);
}

/**
 * Download SRT file
 */
async function handleDownload(jobId: string, env: Env, log: Logger): Promise<Response> {
  const downloadLog = log.child({ jobId, stage: 'download' });

  downloadLog.info('Download request received');

  // List files in the job's SRT directory to find the actual filename
  const prefix = `srt/${jobId}/`;
  const listed = await env.SRT_OUTPUT.list({ prefix });

  if (!listed.objects.length) {
    downloadLog.warn('No SRT files found for job', { prefix });
    return new Response('SRT file not found', { status: 404 });
  }

  // Get the first (and should be only) SRT file
  const srtKey = listed.objects[0].key;
  const srtObject = await env.SRT_OUTPUT.get(srtKey);

  if (!srtObject) {
    downloadLog.warn('SRT file not found in R2', { srtKey });
    return new Response('SRT file not found', { status: 404 });
  }

  // Extract filename from key (e.g., "srt/jobid/video-subs.srt" -> "video-subs.srt")
  const srtFileName = srtKey.split('/').pop() || 'subtitles.srt';

  downloadLog.info('SRT file found, serving download', { srtKey, srtFileName });

  return new Response(srtObject.body, {
    headers: {
      'Content-Type': 'application/x-subrip',
      'Content-Disposition': `attachment; filename="${srtFileName}"`,
    },
  });
}

/**
 * Download debug audio file (only available in debug mode)
 */
async function handleDebugAudioDownload(jobId: string, env: Env, log: Logger): Promise<Response> {
  const downloadLog = log.child({ jobId, stage: 'debug-audio-download' });

  downloadLog.info('Debug audio download request received');

  const debugAudioKey = `debug/${jobId}/audio.wav`;
  const audioObject = await env.TEMP_MEDIA.get(debugAudioKey);

  if (!audioObject) {
    downloadLog.warn('Debug audio file not found in R2', { debugAudioKey });
    return new Response('Debug audio file not found. Make sure you uploaded with ?debug=true', { status: 404 });
  }

  downloadLog.info('Debug audio file found, serving download', { debugAudioKey });

  return new Response(audioObject.body, {
    headers: {
      'Content-Type': 'audio/wav',
      'Content-Disposition': `attachment; filename="${jobId}-audio.wav"`,
    },
  });
}

/**
 * List recent SRT files from R2 for a specific user
 */
async function handleListRecent(request: Request, env: Env, log: Logger): Promise<Response> {
  const userId = request.headers.get('X-User-Id');
  const listLog = log.child({ stage: 'list-recent', userId });

  if (!userId) {
    return Response.json({ files: [] });
  }

  listLog.info('Listing recent SRT files for user');

  try {
    // List all SRT files, sorted by newest first (R2 returns in lexicographical order)
    const listed = await env.SRT_OUTPUT.list({
      prefix: 'srt/',
      limit: 100, // Fetch more since we'll filter by user
    });

    // Group by job ID and extract metadata, filtering by userId
    const jobMap = new Map<string, {
      jobId: string;
      srtFileName: string;
      originalFileName?: string;
      downloadUrl: string;
      createdAt?: string;
      wordCount?: string;
    }>();

    for (const obj of listed.objects) {
      // Parse key: "srt/{jobId}/{filename}.srt"
      const parts = obj.key.split('/');
      if (parts.length < 3) continue;

      const jobId = parts[1];
      const srtFileName = parts[2];

      // Skip if we already have this job
      if (jobMap.has(jobId)) continue;

      // Get metadata for this file
      const headObj = await env.SRT_OUTPUT.head(obj.key);
      const customMeta = headObj?.customMetadata || {};

      // Skip if not this user's file
      if (customMeta.userId !== userId) continue;

      jobMap.set(jobId, {
        jobId,
        srtFileName,
        originalFileName: customMeta.originalFileName,
        downloadUrl: `/api/download/${jobId}`,
        createdAt: customMeta.createdAt || obj.uploaded?.toISOString(),
        wordCount: customMeta.wordCount,
      });
    }

    // Convert to array and sort by createdAt (newest first)
    const recentFiles = Array.from(jobMap.values())
      .sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      })
      .slice(0, 3); // Return max 3 recent files

    listLog.info('Recent files retrieved', { count: recentFiles.length });

    return Response.json({ files: recentFiles });
  } catch (error) {
    listLog.error('Failed to list recent files', error);
    return Response.json({ error: 'Failed to list recent files' }, { status: 500 });
  }
}

/**
 * Serve video for preview
 */
async function handleVideoPreview(jobId: string, env: Env, log: Logger): Promise<Response> {
  const videoLog = log.child({ jobId, stage: 'video-preview' });

  videoLog.info('Video preview request received');

  // Get job status to find the media key
  const status = jobStatuses.get(jobId);
  if (!status?.mediaKey) {
    // Try to find the video by listing uploads for this job
    const listed = await env.TEMP_MEDIA.list({ prefix: `uploads/${jobId}/` });
    if (!listed.objects.length) {
      videoLog.warn('Video not found');
      return new Response('Video not found or expired', { status: 404 });
    }
    const mediaKey = listed.objects[0].key;
    const videoObject = await env.TEMP_MEDIA.get(mediaKey);
    if (!videoObject) {
      return new Response('Video not found', { status: 404 });
    }

    const contentType = videoObject.httpMetadata?.contentType || 'video/mp4';
    videoLog.info('Serving video from listing', { mediaKey });

    return new Response(videoObject.body, {
      headers: {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
      },
    });
  }

  const videoObject = await env.TEMP_MEDIA.get(status.mediaKey);
  if (!videoObject) {
    videoLog.warn('Video file not found in R2', { mediaKey: status.mediaKey });
    return new Response('Video not found or expired', { status: 404 });
  }

  const contentType = videoObject.httpMetadata?.contentType || 'video/mp4';
  videoLog.info('Serving video', { mediaKey: status.mediaKey });

  return new Response(videoObject.body, {
    headers: {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    },
  });
}

/**
 * Serve SRT as VTT format for video track element
 */
async function handleSubtitlesVtt(jobId: string, env: Env, log: Logger): Promise<Response> {
  const vttLog = log.child({ jobId, stage: 'subtitles-vtt' });

  vttLog.info('VTT subtitles request received');

  // Find the SRT file
  const prefix = `srt/${jobId}/`;
  const listed = await env.SRT_OUTPUT.list({ prefix });

  if (!listed.objects.length) {
    vttLog.warn('SRT file not found');
    return new Response('Subtitles not found', { status: 404 });
  }

  const srtKey = listed.objects[0].key;
  const srtObject = await env.SRT_OUTPUT.get(srtKey);

  if (!srtObject) {
    return new Response('Subtitles not found', { status: 404 });
  }

  const srtContent = await srtObject.text();

  // Convert SRT to VTT
  const vttContent = convertSrtToVtt(srtContent);

  vttLog.info('Serving VTT subtitles');

  return new Response(vttContent, {
    headers: {
      'Content-Type': 'text/vtt',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

/**
 * Convert SRT format to VTT format for HTML5 video
 */
function convertSrtToVtt(srt: string): string {
  // Add VTT header
  let vtt = 'WEBVTT\n\n';

  // Convert SRT timestamps (00:00:00,000) to VTT format (00:00:00.000)
  const converted = srt.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');

  vtt += converted;
  return vtt;
}

/**
 * Serve video with embedded subtitle track (MKV with soft subs)
 */
async function handleVideoWithSubs(jobId: string, env: Env, log: Logger): Promise<Response> {
  const embedLog = log.child({ jobId, stage: 'video-with-subs' });

  embedLog.info('Video with embedded subs request received');

  // Check if we already have the embedded video cached
  const embeddedKey = `embedded/${jobId}/video-with-subs.mkv`;
  const cachedVideo = await env.SRT_OUTPUT.get(embeddedKey);

  if (cachedVideo) {
    embedLog.info('Serving cached embedded video');
    const cachedFileName = cachedVideo.customMetadata?.originalFileName || 'video';
    const baseName = cachedFileName.replace(/\.[^/.]+$/, '');
    return new Response(cachedVideo.body, {
      headers: {
        'Content-Type': 'video/x-matroska',
        'Content-Disposition': `attachment; filename="${baseName}-with-subs.mkv"`,
      },
    });
  }

  // Find the original video in R2
  const videoListed = await env.TEMP_MEDIA.list({ prefix: `uploads/${jobId}/` });
  if (!videoListed.objects.length) {
    embedLog.warn('Original video not found in R2');
    return new Response('Original video not found or expired. Videos are only kept for 2 hours after upload.', { status: 404 });
  }

  const mediaKey = videoListed.objects[0].key;
  const videoObject = await env.TEMP_MEDIA.get(mediaKey);
  if (!videoObject) {
    return new Response('Original video not found', { status: 404 });
  }

  // Get original filename from R2 metadata or key
  const originalFileName = videoObject.customMetadata?.originalName || mediaKey.split('/').pop() || 'video';
  const baseName = originalFileName.replace(/\.[^/.]+$/, '');

  // Get the SRT file
  const srtPrefix = `srt/${jobId}/`;
  const srtListed = await env.SRT_OUTPUT.list({ prefix: srtPrefix });
  if (!srtListed.objects.length) {
    embedLog.warn('Subtitles not found in R2');
    return new Response('Subtitles not found', { status: 404 });
  }

  const srtObject = await env.SRT_OUTPUT.get(srtListed.objects[0].key);
  if (!srtObject) {
    return new Response('Subtitles not found', { status: 404 });
  }

  const srtContent = await srtObject.text();

  // Need to create the embedded video using FFmpeg container
  embedLog.info('Creating embedded video with FFmpeg', { mediaKey, originalFileName });

  // Get the container instance
  const container = getContainer(env.FFMPEG_CONTAINER, `embed-${jobId}`) as FFmpegContainer;

  try {
    await container.startAndWaitForPorts({ ports: [8080] });

    // Send to container for muxing
    const videoBuffer = await videoObject.arrayBuffer();
    const formData = new FormData();
    formData.append('video', new Blob([videoBuffer]), 'video');
    formData.append('srt', srtContent);

    const embedResponse = await container.containerFetch('http://container:8080/embed-subs', {
      method: 'POST',
      body: formData,
    });

    if (!embedResponse.ok) {
      const errorText = await embedResponse.text();
      embedLog.error('FFmpeg embed failed', null, { error: errorText });
      return new Response(`Failed to embed subtitles: ${errorText}`, { status: 500 });
    }

    const resultBuffer = await embedResponse.arrayBuffer();

    // Cache the result
    await env.SRT_OUTPUT.put(embeddedKey, resultBuffer, {
      httpMetadata: {
        contentType: 'video/x-matroska',
        contentDisposition: `attachment; filename="${baseName}-with-subs.mkv"`,
      },
      customMetadata: {
        jobId,
        originalFileName,
        createdAt: new Date().toISOString(),
      },
    });

    embedLog.info('Embedded video created and cached');

    // Cleanup container
    await container.destroy();

    return new Response(resultBuffer, {
      headers: {
        'Content-Type': 'video/x-matroska',
        'Content-Disposition': `attachment; filename="${baseName}-with-subs.mkv"`,
      },
    });

  } catch (error) {
    embedLog.error('Failed to create embedded video', error);
    try {
      await container.destroy();
    } catch {}
    return new Response('Failed to create video with subtitles', { status: 500 });
  }
}
