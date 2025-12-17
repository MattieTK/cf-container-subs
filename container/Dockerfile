# FFmpeg Audio Extraction Container
# This container runs a simple Node.js server that accepts media files
# and extracts audio using ffmpeg

FROM node:20-alpine

# Install ffmpeg
RUN apk add --no-cache ffmpeg

# Create app directory
WORKDIR /app

# Copy application code (no npm dependencies needed)
COPY server.js .

# Expose the port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1

# Start the server
CMD ["node", "server.js"]
