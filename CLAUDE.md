# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Media transcription service using Cloudflare Containers, Workers AI (Whisper), and R2 storage. Upload a video or audio file, get an SRT subtitle file back.

## Common Commands

```bash
# Development
npm run dev              # Start local development server

# Deploy
npm run deploy           # Deploy worker to Cloudflare

# Container management
npm run build:container  # Build FFmpeg container image
npm run push:container   # Push container to Cloudflare registry

# Setup
npm run setup:r2         # Create required R2 buckets with lifecycle rules
npm run types            # Generate TypeScript types from cloudflare.config.ts
```

## Architecture

**Worker (`src/index.ts`)**: Main entry point handling HTTP requests, orchestrating the processing pipeline, and managing job state.

**FFmpegContainer (`src/ffmpeg-container.ts`)**: Cloudflare Container Durable Object class that wraps an Alpine-based FFmpeg container. Handles audio extraction and subtitle embedding. Auto-shuts down after 5 minutes of inactivity.

**Container Server (`container/server.js`)**: Node.js HTTP server running inside the container. Endpoints:
- `POST /extract` - Extract audio from media, convert to 16kHz mono WAV
- `POST /embed-subs` - Mux SRT subtitles into MKV container
- `GET /health` - Health check

**SRT Generator (`src/srt-generator.ts`)**: Converts Whisper responses to SRT format. Handles segment splitting (max 8 seconds, 15 words), natural break detection at sentence/punctuation boundaries, and VTT-to-SRT conversion.

**Processing Pipeline**:
1. User uploads media via `/api/upload`
2. File stored in `TEMP_MEDIA` R2 bucket
3. FFmpegContainer extracts audio to 16kHz mono WAV
4. Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`) transcribes audio
5. SRT generated from Whisper segments/words/VTT
6. SRT stored in `SRT_OUTPUT` R2 bucket (7-day retention)
7. Container destroyed, temp files cleaned up

## Key Bindings (cloudflare.config.ts)

- `TEMP_MEDIA` - R2 bucket for temporary uploads
- `SRT_OUTPUT` - R2 bucket for output SRT files (7-day lifecycle)
- `AI` - Workers AI binding for Whisper model
- `FFMPEG_CONTAINER` - Durable Object binding for container class

## API Endpoints

- `GET /` - Web UI
- `POST /api/upload` - Upload media (multipart/form-data). Add `?debug=true` to save extracted audio.
- `GET /api/status/:jobId` - Poll job status
- `GET /api/download/:jobId` - Download SRT file
- `GET /api/video/:jobId` - Stream original video for preview
- `GET /api/video-with-subs/:jobId` - Download MKV with embedded subtitles
- `GET /api/subtitles/:jobId` - Get SRT as VTT for HTML5 video track
- `GET /api/recent` - List recent files (requires `X-User-Id` header)

## Container Communication

Use `container.containerFetch()` with full URL format: `http://container:8080/endpoint`

The container uses base64 encoding for audio data transfer between worker and container.
