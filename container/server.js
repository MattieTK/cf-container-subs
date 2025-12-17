const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8080;
const TEMP_DIR = '/tmp/ffmpeg-work';

// Ensure temp directory exists
if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

/**
 * Structured logging for container
 */
function log(level, message, data = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'ffmpeg-container',
    message,
    ...data,
  };
  const output = JSON.stringify(entry);
  if (level === 'error') {
    console.error(output);
  } else {
    console.log(output);
  }
}

/**
 * Extract audio from media file using ffmpeg
 * Converts to 16kHz mono WAV (optimal for Whisper)
 */
async function extractAudio(inputBuffer) {
  const jobId = crypto.randomBytes(8).toString('hex');
  const inputPath = path.join(TEMP_DIR, `input-${jobId}`);
  const outputPath = path.join(TEMP_DIR, `output-${jobId}.wav`);

  log('info', 'Starting audio extraction', {
    jobId,
    inputSizeBytes: inputBuffer.length,
  });

  const startTime = Date.now();

  try {
    // Write input file
    log('debug', 'Writing input file', { jobId, inputPath });
    fs.writeFileSync(inputPath, inputBuffer);
    log('debug', 'Input file written', { jobId, inputSizeBytes: inputBuffer.length });

    // First, check if the file has an audio stream using ffprobe
    log('info', 'Checking for audio streams', { jobId });

    const hasAudio = await new Promise((resolve) => {
      const ffprobe = spawn('ffprobe', [
        '-v', 'error',
        '-select_streams', 'a',
        '-show_entries', 'stream=codec_type',
        '-of', 'csv=p=0',
        inputPath
      ]);

      let output = '';
      ffprobe.stdout.on('data', (data) => {
        output += data.toString();
      });

      ffprobe.on('close', (code) => {
        const hasAudioStream = output.trim().includes('audio');
        log('debug', 'Audio stream check result', { jobId, hasAudio: hasAudioStream, output: output.trim() });
        resolve(hasAudioStream);
      });

      ffprobe.on('error', () => {
        resolve(false);
      });
    });

    if (!hasAudio) {
      log('error', 'No audio stream found in media file', { jobId });
      throw new Error('No audio stream found in media file. The video may not contain audio.');
    }

    // Run ffmpeg to extract audio
    // -vn: no video
    // -acodec pcm_s16le: 16-bit PCM
    // -ar 16000: 16kHz sample rate (optimal for Whisper)
    // -ac 1: mono
    log('info', 'Running ffmpeg', {
      jobId,
      command: 'ffmpeg -i [input] -vn -acodec pcm_s16le -ar 16000 -ac 1 -y [output]',
    });

    await new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-i', inputPath,
        '-vn',                    // No video
        '-acodec', 'pcm_s16le',   // 16-bit PCM
        '-ar', '16000',           // 16kHz sample rate
        '-ac', '1',               // Mono
        '-y',                     // Overwrite output
        outputPath
      ]);

      let stderr = '';
      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          log('info', 'FFmpeg completed successfully', { jobId, exitCode: code });
          resolve();
        } else {
          log('error', 'FFmpeg failed', {
            jobId,
            exitCode: code,
            stderr: stderr.slice(-1000), // Last 1000 chars of stderr
          });
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
        }
      });

      ffmpeg.on('error', (err) => {
        log('error', 'FFmpeg spawn error', { jobId, error: err.message });
        reject(new Error(`FFmpeg spawn error: ${err.message}`));
      });
    });

    // Check output file exists
    if (!fs.existsSync(outputPath)) {
      log('error', 'Output file not created', { jobId, outputPath });
      throw new Error('FFmpeg did not create output file');
    }

    const outputStats = fs.statSync(outputPath);
    log('debug', 'Output file created', {
      jobId,
      outputSizeBytes: outputStats.size,
    });

    // Read output file
    const audioBuffer = fs.readFileSync(outputPath);
    const audioBase64 = audioBuffer.toString('base64');

    // Get duration using ffprobe
    let duration = 0;
    try {
      duration = await new Promise((resolve) => {
        const ffprobe = spawn('ffprobe', [
          '-v', 'error',
          '-show_entries', 'format=duration',
          '-of', 'default=noprint_wrappers=1:nokey=1',
          outputPath
        ]);

        let output = '';
        ffprobe.stdout.on('data', (data) => {
          output += data.toString();
        });

        ffprobe.on('close', () => {
          const parsed = parseFloat(output);
          log('debug', 'Duration extracted', { jobId, duration: parsed });
          resolve(parsed || 0);
        });

        ffprobe.on('error', () => {
          resolve(0);
        });
      });
    } catch {
      log('warn', 'Failed to extract duration', { jobId });
    }

    const processingTime = Date.now() - startTime;

    log('info', 'Audio extraction complete', {
      jobId,
      inputSizeBytes: inputBuffer.length,
      outputSizeBytes: audioBuffer.length,
      outputBase64Length: audioBase64.length,
      durationSeconds: duration,
      processingTimeMs: processingTime,
    });

    return {
      success: true,
      audioBase64,
      duration,
    };

  } catch (error) {
    const processingTime = Date.now() - startTime;
    log('error', 'Audio extraction failed', {
      jobId,
      error: error.message,
      processingTimeMs: processingTime,
    });

    return {
      success: false,
      error: error.message,
    };

  } finally {
    // Cleanup temp files
    try {
      if (fs.existsSync(inputPath)) {
        fs.unlinkSync(inputPath);
        log('debug', 'Cleaned up input file', { jobId });
      }
      if (fs.existsSync(outputPath)) {
        fs.unlinkSync(outputPath);
        log('debug', 'Cleaned up output file', { jobId });
      }
    } catch (cleanupErr) {
      log('warn', 'Cleanup failed', { jobId, error: cleanupErr.message });
    }
  }
}

/**
 * Parse multipart form data (simple implementation for video + srt)
 */
async function parseMultipartForm(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on('data', (chunk) => {
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const buffer = Buffer.concat(chunks);
        const contentType = req.headers['content-type'] || '';
        const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);

        if (!boundaryMatch) {
          return resolve({ videoBuffer: null, srtContent: null });
        }

        const boundary = boundaryMatch[1] || boundaryMatch[2];
        const boundaryBuffer = Buffer.from(`--${boundary}`);

        let videoBuffer = null;
        let srtContent = null;

        // Split by boundary
        let start = 0;
        let pos = buffer.indexOf(boundaryBuffer, start);

        while (pos !== -1) {
          const nextPos = buffer.indexOf(boundaryBuffer, pos + boundaryBuffer.length);
          if (nextPos === -1) break;

          const part = buffer.slice(pos + boundaryBuffer.length, nextPos);

          // Find header/body separator (double CRLF)
          const headerEnd = part.indexOf('\r\n\r\n');
          if (headerEnd === -1) {
            pos = nextPos;
            continue;
          }

          const headers = part.slice(0, headerEnd).toString();
          const body = part.slice(headerEnd + 4, -2); // Remove trailing CRLF

          // Check if this is video or srt
          if (headers.includes('name="video"') || headers.includes('name=video')) {
            videoBuffer = body;
            log('debug', 'Parsed video from form', { size: body.length });
          } else if (headers.includes('name="srt"') || headers.includes('name=srt')) {
            srtContent = body.toString('utf8');
            log('debug', 'Parsed SRT from form', { length: srtContent.length });
          }

          pos = nextPos;
        }

        resolve({ videoBuffer, srtContent });
      } catch (err) {
        log('error', 'Failed to parse multipart form', { error: err.message });
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

/**
 * Embed subtitles into video using FFmpeg
 */
async function embedSubtitles(videoBuffer, srtContent) {
  const jobId = crypto.randomBytes(8).toString('hex');
  const inputPath = path.join(TEMP_DIR, `input-${jobId}`);
  const srtPath = path.join(TEMP_DIR, `subs-${jobId}.srt`);
  const outputPath = path.join(TEMP_DIR, `output-${jobId}.mkv`);

  log('info', 'Starting subtitle embedding', {
    jobId,
    videoSizeBytes: videoBuffer.length,
    srtLength: srtContent.length,
  });

  const startTime = Date.now();

  try {
    // Write input files
    fs.writeFileSync(inputPath, videoBuffer);
    fs.writeFileSync(srtPath, srtContent);
    log('debug', 'Input files written', { jobId });

    // Run ffmpeg to mux subtitles as a track
    // -c copy: copy video/audio streams without re-encoding
    // -c:s srt: subtitle codec
    await new Promise((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-i', inputPath,
        '-i', srtPath,
        '-c', 'copy',
        '-c:s', 'srt',
        '-map', '0:v?',
        '-map', '0:a?',
        '-map', '1:0',
        '-metadata:s:s:0', 'language=eng',
        '-y',
        outputPath
      ]);

      let stderr = '';
      ffmpeg.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          log('info', 'FFmpeg mux completed', { jobId, exitCode: code });
          resolve();
        } else {
          log('error', 'FFmpeg mux failed', {
            jobId,
            exitCode: code,
            stderr: stderr.slice(-1000),
          });
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
        }
      });

      ffmpeg.on('error', (err) => {
        log('error', 'FFmpeg spawn error', { jobId, error: err.message });
        reject(new Error(`FFmpeg spawn error: ${err.message}`));
      });
    });

    // Check output file exists
    if (!fs.existsSync(outputPath)) {
      throw new Error('FFmpeg did not create output file');
    }

    const outputBuffer = fs.readFileSync(outputPath);
    const processingTime = Date.now() - startTime;

    log('info', 'Subtitle embedding complete', {
      jobId,
      inputSizeBytes: videoBuffer.length,
      outputSizeBytes: outputBuffer.length,
      processingTimeMs: processingTime,
    });

    return {
      success: true,
      videoBuffer: outputBuffer,
    };

  } catch (error) {
    const processingTime = Date.now() - startTime;
    log('error', 'Subtitle embedding failed', {
      jobId,
      error: error.message,
      processingTimeMs: processingTime,
    });

    return {
      success: false,
      error: error.message,
    };

  } finally {
    // Cleanup temp files
    try {
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(srtPath)) fs.unlinkSync(srtPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      log('debug', 'Cleaned up temp files', { jobId });
    } catch (cleanupErr) {
      log('warn', 'Cleanup failed', { jobId, error: cleanupErr.message });
    }
  }
}

/**
 * Collect request body as buffer
 */
function collectBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalSize = 0;

    req.on('data', (chunk) => {
      chunks.push(chunk);
      totalSize += chunk.length;
    });

    req.on('end', () => {
      log('debug', 'Request body collected', { totalSizeBytes: totalSize });
      resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => {
      log('error', 'Error collecting request body', { error: err.message });
      reject(err);
    });
  });
}

/**
 * HTTP request handler
 */
async function handleRequest(req, res) {
  const requestId = crypto.randomBytes(4).toString('hex');
  const url = new URL(req.url, `http://localhost:${PORT}`);

  log('debug', 'Incoming request', {
    requestId,
    method: req.method,
    path: url.pathname,
  });

  // Health check endpoint
  if (url.pathname === '/health' && req.method === 'GET') {
    log('debug', 'Health check', { requestId });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy', timestamp: new Date().toISOString() }));
    return;
  }

  // Audio extraction endpoint
  if (url.pathname === '/extract' && req.method === 'POST') {
    const startTime = Date.now();

    try {
      log('info', 'Extraction request received', { requestId });

      // Get the media data
      const body = await collectBody(req);

      if (!body || body.length === 0) {
        log('warn', 'Empty request body', { requestId });
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'No media data provided' }));
        return;
      }

      log('info', 'Processing extraction request', {
        requestId,
        bodySizeBytes: body.length,
      });

      // Extract audio
      const result = await extractAudio(body);

      const responseTime = Date.now() - startTime;

      if (result.success) {
        log('info', 'Extraction request complete', {
          requestId,
          success: true,
          outputBase64Length: result.audioBase64?.length || 0,
          durationSeconds: result.duration,
          responseTimeMs: responseTime,
        });
      } else {
        log('warn', 'Extraction request failed', {
          requestId,
          success: false,
          error: result.error,
          responseTimeMs: responseTime,
        });
      }

      res.writeHead(result.success ? 200 : 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));

    } catch (error) {
      const responseTime = Date.now() - startTime;
      log('error', 'Extraction request error', {
        requestId,
        error: error.message,
        responseTimeMs: responseTime,
      });

      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: error.message || 'Audio extraction failed',
      }));
    }
    return;
  }

  // Embed subtitles into video endpoint
  if (url.pathname === '/embed-subs' && req.method === 'POST') {
    const startTime = Date.now();

    try {
      log('info', 'Embed subs request received', { requestId });

      // Parse multipart form data
      const { videoBuffer, srtContent } = await parseMultipartForm(req);

      if (!videoBuffer || !srtContent) {
        log('warn', 'Missing video or SRT data', { requestId });
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Missing video or subtitle data' }));
        return;
      }

      log('info', 'Processing embed request', {
        requestId,
        videoSizeBytes: videoBuffer.length,
        srtLength: srtContent.length,
      });

      // Embed subtitles
      const result = await embedSubtitles(videoBuffer, srtContent);

      const responseTime = Date.now() - startTime;

      if (result.success) {
        log('info', 'Embed subs complete', {
          requestId,
          outputSizeBytes: result.videoBuffer.length,
          responseTimeMs: responseTime,
        });

        res.writeHead(200, {
          'Content-Type': 'video/x-matroska',
          'Content-Length': result.videoBuffer.length,
        });
        res.end(result.videoBuffer);
      } else {
        log('warn', 'Embed subs failed', {
          requestId,
          error: result.error,
          responseTimeMs: responseTime,
        });

        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: result.error }));
      }

    } catch (error) {
      const responseTime = Date.now() - startTime;
      log('error', 'Embed subs error', {
        requestId,
        error: error.message,
        responseTimeMs: responseTime,
      });

      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: error.message || 'Subtitle embedding failed',
      }));
    }
    return;
  }

  // 404 for unknown routes
  log('warn', 'Route not found', { requestId, path: url.pathname });
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

// Create and start server
const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  log('info', 'Server started', { port: PORT, tempDir: TEMP_DIR });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  log('info', 'Received SIGTERM, shutting down gracefully');
  server.close(() => {
    log('info', 'Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  log('info', 'Received SIGINT, shutting down gracefully');
  server.close(() => {
    log('info', 'Server closed');
    process.exit(0);
  });
});

// Uncaught error handlers
process.on('uncaughtException', (error) => {
  log('error', 'Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  log('error', 'Unhandled rejection', { reason: String(reason) });
});
