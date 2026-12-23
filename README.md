# CF Containers Subs

Media transcription service using Cloudflare Containers, Workers AI (Whisper), and R2 storage. Upload a video or audio file, get an SRT subtitle file back.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Browser                            │
│                    (Upload MP4, Download SRT)                   │
└─────────────────────────────────┬───────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Cloudflare Worker                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  • Serves web UI                                         │   │
│  │  • Handles file uploads                                  │   │
│  │  • Orchestrates processing pipeline                      │   │
│  │  • Calls Workers AI Whisper                              │   │
│  │  • Generates SRT from transcription                      │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────┬───────────────────┬───────────────────┬───────────────┘
          │                   │                   │
          ▼                   ▼                   ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│   R2 Bucket     │  │    Container    │  │   Workers AI    │
│  (temp-media)   │  │    (FFmpeg)     │  │    (Whisper)    │
│                 │  │                 │  │                 │
│  • Store        │  │  • Extract      │  │  • Transcribe   │
│    uploads      │  │    audio from   │  │    audio to     │
│  • Auto-delete  │  │    video        │  │    text         │
│    after use    │  │  • Convert to   │  │  • Word-level   │
│                 │  │    16kHz WAV    │  │    timestamps   │
└─────────────────┘  │  • Auto-        │  └─────────────────┘
                     │    shutdown     │
                     └─────────────────┘
                              │
                              ▼
                     ┌─────────────────┐
                     │   R2 Bucket     │
                     │  (srt-output)   │
                     │                 │
                     │  • Store SRT    │
                     │  • 7-day TTL    │
                     │  • Public       │
                     │    download     │
                     └─────────────────┘
```

## Processing Flow

1. **Upload**: User uploads media file via web UI
2. **Store**: Worker stores file in temp R2 bucket
3. **Extract**: Worker spins up FFmpeg container, sends media data
4. **Convert**: Container extracts audio, converts to 16kHz mono WAV
5. **Transcribe**: Worker sends audio to Workers AI Whisper
6. **Generate**: Worker converts Whisper response to SRT format
7. **Save**: Worker stores SRT in output R2 bucket (7-day retention)
8. **Cleanup**: Temp media deleted, container auto-shuts down
9. **Download**: User gets download link for SRT file

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Cloudflare CLI (`cf`)](https://developers.cloudflare.com/cf/get-started/) (installed as a dev dependency, so `npx cf` works after `npm install`)
- Cloudflare account with:
  - Workers paid plan (for Containers and AI)
  - R2 enabled
  - Workers AI enabled

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create R2 buckets

```bash
# Create temp bucket for uploads
npx cf r2 buckets create --name cf-srt-temp-media

# Create output bucket for SRT files with 7-day lifecycle
npx cf r2 buckets create --name cf-srt-output
npx cf r2 buckets lifecycle replace cf-srt-output --force \
  --rules '[{"id":"expire-7-days","enabled":true,"conditions":{"prefix":""},"deleteObjectsTransition":{"condition":{"type":"Age","maxAge":604800}}}]'
```

Or use the convenience script:
```bash
npm run setup:r2
```

### 3. Build and push the container image

```bash
# Build the FFmpeg container
npx cf containers build ./container --tag cf-srt-ffmpeg

# Push to Cloudflare registry
npx cf containers push --tag cf-srt-ffmpeg
```

### 4. Deploy the worker

```bash
npm run deploy   # runs `cf deploy`
```

## Development

### Local development

```bash
npm run dev
```

Note: Containers and Workers AI may have limited local support. Test thoroughly in a staging environment.

### Generate TypeScript types

```bash
npm run types
```

## Project Structure

```
cf-containers-subs/
├── src/
│   ├── index.ts           # Main worker entry point
│   ├── types.ts           # TypeScript type definitions
│   ├── ffmpeg-container.ts # Container class definition
│   ├── srt-generator.ts   # SRT generation utilities
│   ├── logger.ts          # Structured logging utility
│   └── ui.ts              # HTML UI template
├── container/
│   ├── Dockerfile         # FFmpeg container image
│   ├── package.json       # Container dependencies
│   └── server.js          # Audio extraction HTTP server
├── cloudflare.config.ts   # Cloudflare CLI (cf) configuration
├── package.json           # Project dependencies
└── tsconfig.json          # TypeScript configuration
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Web UI for uploading files |
| `/api/upload` | POST | Upload media file (multipart/form-data) |
| `/api/status/:jobId` | GET | Get processing status |
| `/api/download/:jobId` | GET | Download generated SRT file |

## Configuration

### cloudflare.config.ts

Key bindings:

- `TEMP_MEDIA` - R2 bucket `cf-srt-temp-media` for temporary media storage
- `SRT_OUTPUT` - R2 bucket `cf-srt-output` for SRT output (7-day retention)
- `AI` - Workers AI binding for Whisper
- `FFMPEG_CONTAINER` - Durable Object binding for FFmpeg container

## Logging

The project uses structured JSON logging throughout the pipeline for easy debugging and monitoring.

### Log Format

All logs are JSON-formatted with consistent fields:

```json
{
  "timestamp": "2024-12-17T10:30:00.000Z",
  "level": "info",
  "message": "Processing pipeline complete",
  "service": "cf-containers-subs",
  "jobId": "abc123def456",
  "stage": "processing",
  "totalDurationMs": 15234,
  "wordCount": 156
}
```

### Log Levels

- `debug` - Detailed internal operations (request bodies, file sizes, etc.)
- `info` - Key pipeline stages and completions
- `warn` - Non-fatal issues (cleanup failures, missing optional data)
- `error` - Failures with stack traces

### Key Logged Events

| Stage | Events Logged |
|-------|---------------|
| Upload | File received, R2 upload timing, job created |
| Extraction | Container startup timing, FFmpeg execution, audio size/duration |
| Transcription | Whisper API timing, word count, timing data availability |
| Generation | SRT method used, output size, line count |
| Cleanup | Temp file deletion, container destruction |

### Viewing Logs

```bash
# Stream live logs from the deployed Worker (newline-delimited JSON)
npx cf observability tail --worker cf-containers-subs

# Narrow the stream with filters (see `npx cf observability tail --help`)
npx cf observability tail --worker cf-containers-subs --filters '<filter JSON>'
```

### Container Settings

- **Port**: 8080
- **Sleep After**: 5 minutes (auto-shutdown after inactivity)
- **Image**: Alpine-based with FFmpeg

## Supported Formats

### Input (Media)
- Video: MP4, MOV, AVI, MKV, WebM
- Audio: MP3, WAV, M4A, OGG

### Output
- SRT (SubRip subtitle format)

## Limitations

- Maximum file size depends on your Cloudflare plan
- Whisper has audio length limitations (~30 minutes recommended)
- Container startup time: ~2-5 seconds
- Processing time varies with file duration

## Cost Considerations

- **Workers**: Based on requests and CPU time
- **R2**: Storage costs (temp files cleaned up, SRT files expire in 7 days)
- **Workers AI**: Per-request pricing for Whisper model
- **Containers**: Compute time while running

## Troubleshooting

### Container not starting
- Check container image is pushed: `npx cf containers images list`
- Verify Durable Object migration is applied

### Transcription empty or inaccurate
- Ensure audio is clear and in a supported language
- Check audio extraction produced valid output
- Try with a shorter file first

### SRT timing off
- Whisper word-level timestamps may vary in accuracy
- Consider post-processing for fine-tuning

## License

MIT
