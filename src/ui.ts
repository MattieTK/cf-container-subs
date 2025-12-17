/**
 * HTML template for the upload UI
 */
export function getUploadPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Media Transcription - Generate SRT Subtitles</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      min-height: 100vh;
      color: #fff;
      padding: 2rem;
    }

    .container {
      max-width: 600px;
      margin: 0 auto;
      transition: max-width 0.3s ease;
    }

    .container.editor-active {
      max-width: 1200px;
    }

    h1 {
      text-align: center;
      margin-bottom: 0.5rem;
      font-size: 2rem;
    }

    .subtitle {
      text-align: center;
      color: #888;
      margin-bottom: 2rem;
    }

    .upload-zone {
      border: 2px dashed #4a5568;
      border-radius: 12px;
      padding: 3rem;
      text-align: center;
      cursor: pointer;
      transition: all 0.3s ease;
      background: rgba(255, 255, 255, 0.02);
    }

    .upload-zone:hover, .upload-zone.dragover {
      border-color: #667eea;
      background: rgba(102, 126, 234, 0.1);
    }

    .upload-zone svg {
      width: 64px;
      height: 64px;
      margin-bottom: 1rem;
      color: #667eea;
    }

    .upload-zone p {
      color: #a0aec0;
      margin-bottom: 0.5rem;
    }

    .upload-zone .formats {
      font-size: 0.875rem;
      color: #718096;
    }

    #fileInput {
      display: none;
    }

    .vocabulary-section {
      margin-top: 1.5rem;
    }

    .vocabulary-label {
      display: block;
      font-size: 0.875rem;
      color: #a0aec0;
      margin-bottom: 0.5rem;
    }

    .vocabulary-input {
      width: 100%;
      padding: 0.75rem;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid #4a5568;
      border-radius: 8px;
      color: #e2e8f0;
      font-size: 0.875rem;
      font-family: inherit;
      resize: vertical;
      min-height: 60px;
      transition: border-color 0.2s ease;
    }

    .vocabulary-input:focus {
      outline: none;
      border-color: #667eea;
    }

    .vocabulary-input::placeholder {
      color: #718096;
    }

    .vocabulary-hint {
      font-size: 0.75rem;
      color: #718096;
      margin-top: 0.5rem;
    }

    .debug-section {
      margin-top: 1rem;
      text-align: center;
    }

    .debug-toggle-label {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      cursor: pointer;
      font-size: 0.875rem;
      color: #718096;
    }

    .debug-toggle-label:hover {
      color: #a0aec0;
    }

    .debug-toggle-label input[type="checkbox"] {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }

    .debug-toggle {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 1rem;
      cursor: pointer;
      font-size: 0.875rem;
      color: #718096;
    }

    .debug-toggle input[type="checkbox"] {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }

    .debug-toggle:hover {
      color: #a0aec0;
    }

    .progress-container {
      display: none;
      margin-top: 2rem;
    }

    .progress-container.active {
      display: block;
    }

    .file-info {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 1rem;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      margin-bottom: 1rem;
    }

    .file-icon {
      width: 48px;
      height: 48px;
      background: rgba(102, 126, 234, 0.2);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .file-details {
      flex: 1;
    }

    .file-name {
      font-weight: 500;
      margin-bottom: 0.25rem;
    }

    .file-size {
      font-size: 0.875rem;
      color: #718096;
    }

    .progress-bar {
      height: 8px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      overflow: hidden;
      margin-bottom: 0.5rem;
    }

    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #667eea, #764ba2);
      border-radius: 4px;
      transition: width 0.3s ease;
      width: 0%;
    }

    .status-text {
      font-size: 0.875rem;
      color: #a0aec0;
    }

    .result-container {
      display: none;
      margin-top: 2rem;
      padding: 2rem;
      background: rgba(72, 187, 120, 0.1);
      border: 1px solid rgba(72, 187, 120, 0.3);
      border-radius: 12px;
      text-align: center;
    }

    .result-container.active {
      display: block;
    }

    .result-container.error {
      background: rgba(245, 101, 101, 0.1);
      border-color: rgba(245, 101, 101, 0.3);
    }

    .result-icon {
      width: 64px;
      height: 64px;
      margin: 0 auto 1rem;
      background: rgba(72, 187, 120, 0.2);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .result-container.error .result-icon {
      background: rgba(245, 101, 101, 0.2);
    }

    .result-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
      margin: 1.5rem 0;
      padding: 1rem;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
    }

    .stat-item {
      text-align: center;
    }

    .stat-value {
      font-size: 1.25rem;
      font-weight: 600;
      color: #48bb78;
    }

    .stat-label {
      font-size: 0.75rem;
      color: #718096;
      margin-top: 0.25rem;
    }

    .current-step {
      font-size: 0.875rem;
      color: #667eea;
      margin-top: 0.5rem;
      font-style: italic;
    }

    .download-btn {
      display: inline-block;
      padding: 0.75rem 1.5rem;
      background: linear-gradient(90deg, #667eea, #764ba2);
      color: #fff;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 500;
      font-size: 0.875rem;
      border: none;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }

    .download-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
    }

    .reset-btn {
      display: inline-block;
      margin-top: 1rem;
      margin-left: 1rem;
      padding: 0.75rem 2rem;
      background: transparent;
      border: 1px solid #4a5568;
      color: #a0aec0;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 500;
      transition: all 0.2s ease;
    }

    .reset-btn:hover {
      border-color: #667eea;
      color: #fff;
    }

    .video-preview {
      margin: 1.5rem 0;
      border-radius: 8px;
      overflow: hidden;
      background: #000;
    }

    .video-preview video {
      width: 100%;
      max-height: 360px;
      display: block;
    }

    .video-preview-label {
      font-size: 0.875rem;
      color: #a0aec0;
      margin-bottom: 0.5rem;
      text-align: left;
    }

    .download-buttons {
      display: flex;
      gap: 0.75rem;
      justify-content: center;
      flex-wrap: wrap;
      margin-top: 1rem;
    }

    .download-btn-secondary {
      display: inline-block;
      padding: 0.75rem 1.5rem;
      background: transparent;
      border: 1px solid rgba(255, 255, 255, 0.3);
      color: #a0aec0;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 500;
      font-size: 0.875rem;
      transition: all 0.2s ease;
    }

    .download-btn-secondary:hover {
      border-color: #667eea;
      color: #fff;
    }

    /* Subtitle Editor Styles */
    .editor-container {
      display: none;
      margin-top: 2rem;
    }

    .editor-container.active {
      display: block;
    }

    .editor-layout {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.5rem;
    }

    @media (max-width: 900px) {
      .editor-layout {
        grid-template-columns: 1fr;
      }
    }

    .editor-video-panel {
      position: sticky;
      top: 1rem;
    }

    .editor-video-wrapper {
      background: #000;
      border-radius: 8px;
      overflow: hidden;
    }

    .editor-video-wrapper video {
      width: 100%;
      display: block;
    }

    .editor-controls {
      display: flex;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 1rem;
      padding: 0.75rem;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
    }

    .editor-btn {
      padding: 0.5rem 1rem;
      background: rgba(102, 126, 234, 0.2);
      border: 1px solid rgba(102, 126, 234, 0.4);
      color: #667eea;
      border-radius: 6px;
      cursor: pointer;
      font-size: 0.875rem;
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .editor-btn:hover {
      background: rgba(102, 126, 234, 0.3);
      border-color: #667eea;
    }

    .editor-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .editor-btn.primary {
      background: linear-gradient(90deg, #667eea, #764ba2);
      border: none;
      color: #fff;
    }

    .editor-btn.primary:hover {
      box-shadow: 0 2px 8px rgba(102, 126, 234, 0.4);
    }

    .subtitle-panel {
      background: rgba(255, 255, 255, 0.02);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      max-height: 600px;
    }

    .subtitle-panel-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem;
      background: rgba(255, 255, 255, 0.05);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }

    .subtitle-panel-title {
      font-size: 1rem;
      font-weight: 500;
      color: #e2e8f0;
    }

    .subtitle-count {
      font-size: 0.75rem;
      color: #718096;
    }

    .subtitle-list {
      flex: 1;
      overflow-y: auto;
      padding: 0.5rem;
    }

    .subtitle-item {
      display: flex;
      gap: 0.75rem;
      padding: 0.75rem;
      margin-bottom: 0.5rem;
      background: rgba(255, 255, 255, 0.03);
      border-radius: 8px;
      border: 1px solid transparent;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .subtitle-item:hover {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(102, 126, 234, 0.3);
    }

    .subtitle-item.active {
      background: rgba(102, 126, 234, 0.15);
      border-color: rgba(102, 126, 234, 0.5);
    }

    .subtitle-item.editing {
      border-color: #48bb78;
    }

    .subtitle-index {
      font-size: 0.75rem;
      color: #718096;
      min-width: 2rem;
      padding-top: 0.25rem;
    }

    .subtitle-content {
      flex: 1;
      min-width: 0;
    }

    .subtitle-time {
      font-size: 0.7rem;
      color: #667eea;
      font-family: monospace;
      margin-bottom: 0.25rem;
    }

    .subtitle-text {
      font-size: 0.875rem;
      color: #e2e8f0;
      line-height: 1.4;
      word-wrap: break-word;
    }

    .subtitle-text-input {
      width: 100%;
      background: rgba(0, 0, 0, 0.3);
      border: 1px solid rgba(102, 126, 234, 0.5);
      border-radius: 4px;
      color: #e2e8f0;
      font-size: 0.875rem;
      padding: 0.5rem;
      line-height: 1.4;
      resize: vertical;
      min-height: 60px;
      font-family: inherit;
    }

    .subtitle-text-input:focus {
      outline: none;
      border-color: #667eea;
      box-shadow: 0 0 0 2px rgba(102, 126, 234, 0.2);
    }

    .subtitle-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }

    .subtitle-action-btn {
      padding: 0.25rem 0.5rem;
      font-size: 0.7rem;
      background: rgba(102, 126, 234, 0.2);
      border: none;
      color: #667eea;
      border-radius: 4px;
      cursor: pointer;
      transition: background 0.2s ease;
    }

    .subtitle-action-btn:hover {
      background: rgba(102, 126, 234, 0.3);
    }

    .subtitle-action-btn.save {
      background: rgba(72, 187, 120, 0.2);
      color: #48bb78;
    }

    .subtitle-action-btn.save:hover {
      background: rgba(72, 187, 120, 0.3);
    }

    .subtitle-action-btn.cancel {
      background: rgba(245, 101, 101, 0.2);
      color: #f56565;
    }

    .subtitle-action-btn.cancel:hover {
      background: rgba(245, 101, 101, 0.3);
    }

    .editor-export {
      display: flex;
      gap: 0.75rem;
      padding: 1rem;
      background: rgba(255, 255, 255, 0.05);
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .current-time-display {
      text-align: center;
      font-family: monospace;
      font-size: 1.25rem;
      color: #667eea;
      margin-top: 0.75rem;
      padding: 0.5rem;
      background: rgba(102, 126, 234, 0.1);
      border-radius: 6px;
    }

    .editor-shortcuts {
      display: flex;
      justify-content: center;
      gap: 1.5rem;
      margin-top: 0.75rem;
      font-size: 0.7rem;
      color: #718096;
    }

    .editor-shortcuts span {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    @media (max-width: 600px) {
      .editor-shortcuts {
        flex-direction: column;
        gap: 0.25rem;
        align-items: center;
      }
    }

    .info-section {
      margin-top: 3rem;
      padding: 1.5rem;
      background: rgba(255, 255, 255, 0.02);
      border-radius: 12px;
    }

    .info-section h3 {
      font-size: 1rem;
      margin-bottom: 1rem;
      color: #a0aec0;
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1rem;
    }

    .info-item {
      text-align: center;
    }

    .info-item .icon {
      font-size: 1.5rem;
      margin-bottom: 0.5rem;
    }

    .info-item .label {
      font-size: 0.75rem;
      color: #718096;
    }

    .recent-section {
      margin-top: 2rem;
      padding: 1.5rem;
      background: rgba(255, 255, 255, 0.02);
      border-radius: 12px;
    }

    .recent-section h3 {
      font-size: 1rem;
      margin-bottom: 1rem;
      color: #a0aec0;
    }

    .recent-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .recent-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.75rem 1rem;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      transition: background 0.2s ease;
    }

    .recent-item:hover {
      background: rgba(255, 255, 255, 0.08);
    }

    .recent-item-info {
      flex: 1;
      min-width: 0;
    }

    .recent-item-name {
      font-size: 0.875rem;
      color: #e2e8f0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .recent-item-meta {
      font-size: 0.75rem;
      color: #718096;
      margin-top: 0.25rem;
    }

    .recent-item-download {
      padding: 0.5rem 1rem;
      background: rgba(102, 126, 234, 0.2);
      color: #667eea;
      border: none;
      border-radius: 6px;
      font-size: 0.75rem;
      cursor: pointer;
      text-decoration: none;
      transition: background 0.2s ease;
    }

    .recent-item-download:hover {
      background: rgba(102, 126, 234, 0.3);
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Media Transcription</h1>
    <p class="subtitle">Upload a video or audio file to generate SRT subtitles</p>

    <div class="upload-zone" id="uploadZone">
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
      </svg>
      <p>Drop your file here or click to browse</p>
      <p class="formats">Supports MP4, MOV, AVI, MKV, MP3, WAV, M4A</p>
      <input type="file" id="fileInput" accept="video/*,audio/*,.mp4,.mov,.avi,.mkv,.mp3,.wav,.m4a">
    </div>

    <div class="vocabulary-section">
      <label for="vocabularyInput" class="vocabulary-label">Custom vocabulary (optional)</label>
      <textarea id="vocabularyInput" class="vocabulary-input" placeholder="Add names, technical terms, or acronyms to improve accuracy&#10;Example: Claude, Anthropic, Kubernetes, OAuth"></textarea>
      <div class="vocabulary-hint">These words will help Whisper transcribe specialized terms correctly</div>
    </div>

    <div class="debug-section" id="debugToggle" style="display: none;">
      <label class="debug-toggle-label">
        <input type="checkbox" id="debugMode">
        <span>Debug mode (save extracted audio)</span>
      </label>
    </div>

    <div class="progress-container" id="progressContainer">
      <div class="file-info">
        <div class="file-icon">
          <svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <div class="file-details">
          <div class="file-name" id="fileName">-</div>
          <div class="file-size" id="fileSize">-</div>
        </div>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" id="progressFill"></div>
      </div>
      <div class="status-text" id="statusText">Preparing...</div>
      <div class="current-step" id="currentStep"></div>
    </div>

    <div class="result-container" id="resultContainer">
      <div class="result-icon">
        <svg width="32" height="32" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <h3 id="resultTitle">Transcription Complete!</h3>
      <p id="resultMessage">Your SRT file is ready for download.</p>
      <div class="result-stats" id="resultStats">
        <div class="stat-item">
          <div class="stat-value" id="statDuration">-</div>
          <div class="stat-label">Audio Duration</div>
        </div>
        <div class="stat-item">
          <div class="stat-value" id="statWords">-</div>
          <div class="stat-label">Words</div>
        </div>
        <div class="stat-item">
          <div class="stat-value" id="statTime">-</div>
          <div class="stat-label">Processing Time</div>
        </div>
      </div>

      <div class="video-preview" id="videoPreview" style="display: none;">
        <p class="video-preview-label">Preview with subtitles:</p>
        <video id="previewVideo" controls crossorigin="anonymous">
          <source id="videoSource" src="" type="video/mp4">
          <track id="subtitleTrack" kind="subtitles" src="" srclang="en" label="English" default>
          Your browser does not support the video tag.
        </video>
      </div>

      <div class="download-buttons">
        <a href="#" class="download-btn" id="downloadBtn">Download SRT</a>
        <a href="#" class="download-btn-secondary" id="downloadVideoBtn" style="display: none;">Download Video with Subs</a>
        <a href="#" class="download-btn debug-audio-btn" id="debugAudioBtn" style="display: none; background: #4a5568;">Download Audio (Debug)</a>
      </div>
      <button class="reset-btn" id="resetBtn">Transcribe Another</button>
    </div>

    <!-- Subtitle Editor -->
    <div class="editor-container" id="editorContainer">
      <div class="editor-layout">
        <!-- Video Panel -->
        <div class="editor-video-panel">
          <div class="editor-video-wrapper">
            <video id="editorVideo" controls crossorigin="anonymous">
              <source id="editorVideoSource" src="" type="video/mp4">
              <track id="editorSubtitleTrack" kind="subtitles" src="" srclang="en" label="English" default>
            </video>
          </div>
          <div class="current-time-display" id="currentTimeDisplay">00:00:00,000</div>
          <div class="editor-controls">
            <button class="editor-btn" id="prevSubBtn" title="Previous subtitle (Shift+Left)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M19 12H5M12 19l-7-7 7-7"/>
              </svg>
              Prev
            </button>
            <button class="editor-btn" id="playPauseBtn" title="Play/Pause (Space)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" id="playIcon">
                <path d="M8 5v14l11-7z"/>
              </svg>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" id="pauseIcon" style="display:none">
                <path d="M6 4h4v16H6zM14 4h4v16h-4z"/>
              </svg>
            </button>
            <button class="editor-btn" id="nextSubBtn" title="Next subtitle (Shift+Right)">
              Next
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </button>
          </div>
          <div class="editor-shortcuts">
            <span>Space: play/pause</span>
            <span>Shift+Arrow: prev/next subtitle</span>
            <span>Double-click: edit</span>
          </div>
        </div>

        <!-- Subtitle List Panel -->
        <div class="subtitle-panel">
          <div class="subtitle-panel-header">
            <span class="subtitle-panel-title">Subtitles</span>
            <span class="subtitle-count" id="subtitleCount">0 lines</span>
          </div>
          <div class="subtitle-list" id="subtitleList">
            <!-- Subtitle items will be populated by JavaScript -->
          </div>
          <div class="editor-export">
            <button class="editor-btn primary" id="exportSrtBtn" style="flex:1">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
              </svg>
              Export Edited SRT
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="info-section">
      <h3>How it works</h3>
      <div class="info-grid">
        <div class="info-item">
          <div class="icon">1</div>
          <div class="label">Upload media file</div>
        </div>
        <div class="info-item">
          <div class="icon">2</div>
          <div class="label">AI transcription</div>
        </div>
        <div class="info-item">
          <div class="icon">3</div>
          <div class="label">Download SRT</div>
        </div>
      </div>
    </div>

    <div class="recent-section" id="recentSection" style="display: none;">
      <h3>Recent Transcriptions</h3>
      <div class="recent-list" id="recentList"></div>
    </div>
  </div>

  <script>
    const uploadZone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('fileInput');
    const progressContainer = document.getElementById('progressContainer');
    const progressFill = document.getElementById('progressFill');
    const statusText = document.getElementById('statusText');
    const currentStep = document.getElementById('currentStep');
    const fileName = document.getElementById('fileName');
    const fileSize = document.getElementById('fileSize');
    const resultContainer = document.getElementById('resultContainer');
    const resultTitle = document.getElementById('resultTitle');
    const resultMessage = document.getElementById('resultMessage');
    const resultStats = document.getElementById('resultStats');
    const statDuration = document.getElementById('statDuration');
    const statWords = document.getElementById('statWords');
    const statTime = document.getElementById('statTime');
    const downloadBtn = document.getElementById('downloadBtn');
    const downloadVideoBtn = document.getElementById('downloadVideoBtn');
    const debugAudioBtn = document.getElementById('debugAudioBtn');
    const debugToggle = document.getElementById('debugToggle');
    const debugModeCheckbox = document.getElementById('debugMode');
    const resetBtn = document.getElementById('resetBtn');
    const vocabularyInput = document.getElementById('vocabularyInput');
    const vocabularySection = document.querySelector('.vocabulary-section');
    const videoPreview = document.getElementById('videoPreview');
    const previewVideo = document.getElementById('previewVideo');
    const videoSource = document.getElementById('videoSource');
    const subtitleTrack = document.getElementById('subtitleTrack');

    // Editor elements
    const editorContainer = document.getElementById('editorContainer');
    const editorVideo = document.getElementById('editorVideo');
    const editorVideoSource = document.getElementById('editorVideoSource');
    const editorSubtitleTrack = document.getElementById('editorSubtitleTrack');
    const currentTimeDisplay = document.getElementById('currentTimeDisplay');
    const subtitleList = document.getElementById('subtitleList');
    const subtitleCount = document.getElementById('subtitleCount');
    const prevSubBtn = document.getElementById('prevSubBtn');
    const nextSubBtn = document.getElementById('nextSubBtn');
    const playPauseBtn = document.getElementById('playPauseBtn');
    const playIcon = document.getElementById('playIcon');
    const pauseIcon = document.getElementById('pauseIcon');
    const exportSrtBtn = document.getElementById('exportSrtBtn');
    const containerEl = document.querySelector('.container');

    // Editor state
    let subtitles = [];
    let currentSubtitleIndex = -1;
    let editingIndex = -1;
    let currentJobId = null;
    let currentFileName = 'subtitles';

    // Show debug toggle only if ?debug is in URL
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('debug')) {
      debugToggle.style.display = 'block';
      debugModeCheckbox.checked = true; // Auto-check when in debug mode
    }

    // Load vocabulary from localStorage
    const savedVocabulary = localStorage.getItem('cf-srt-vocabulary');
    if (savedVocabulary) {
      vocabularyInput.value = savedVocabulary;
    }

    // Save vocabulary to localStorage on change
    vocabularyInput.addEventListener('input', () => {
      localStorage.setItem('cf-srt-vocabulary', vocabularyInput.value);
    });

    // Generate or retrieve user ID from localStorage
    function getUserId() {
      let userId = localStorage.getItem('cf-srt-user-id');
      if (!userId) {
        userId = crypto.randomUUID();
        localStorage.setItem('cf-srt-user-id', userId);
      }
      return userId;
    }
    const userId = getUserId();

    // Load and display recent files
    const recentSection = document.getElementById('recentSection');
    const recentList = document.getElementById('recentList');

    async function loadRecentFiles() {
      try {
        const response = await fetch('/api/recent', {
          headers: { 'X-User-Id': userId }
        });
        const data = await response.json();

        if (data.files && data.files.length > 0) {
          recentSection.style.display = 'block';
          recentList.innerHTML = data.files.map(file => {
            const displayName = file.originalFileName || file.srtFileName;
            const date = file.createdAt ? new Date(file.createdAt).toLocaleDateString() : '';
            const words = file.wordCount ? file.wordCount + ' words' : '';
            const meta = [date, words].filter(Boolean).join(' • ');

            return \`
              <div class="recent-item">
                <div class="recent-item-info">
                  <div class="recent-item-name">\${displayName}</div>
                  <div class="recent-item-meta">\${meta}</div>
                </div>
                <a href="\${file.downloadUrl}" class="recent-item-download">Download</a>
              </div>
            \`;
          }).join('');
        }
      } catch (error) {
        console.error('Failed to load recent files:', error);
      }
    }

    // Load recent files on page load
    loadRecentFiles();

    // Format file size
    function formatSize(bytes) {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    // Format duration in seconds to mm:ss
    function formatDuration(seconds) {
      if (!seconds) return '-';
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return mins + ':' + secs.toString().padStart(2, '0');
    }

    // Format processing time in milliseconds
    function formatProcessingTime(ms) {
      if (!ms) return '-';
      if (ms < 1000) return ms + 'ms';
      return (ms / 1000).toFixed(1) + 's';
    }

    // Map status to display text
    function getStatusLabel(status) {
      const labels = {
        'uploading': 'Uploading',
        'extracting': 'Extracting Audio',
        'transcribing': 'Transcribing',
        'generating': 'Generating SRT',
        'complete': 'Complete',
        'error': 'Error'
      };
      return labels[status] || status;
    }

    // ==========================================
    // Subtitle Editor Functions
    // ==========================================

    // Parse SRT timestamp to seconds
    function parseSrtTime(timeStr) {
      const match = timeStr.match(/(\\d{2}):(\\d{2}):(\\d{2})[,\\.](\\d{3})/);
      if (!match) return 0;
      const [, hours, minutes, seconds, ms] = match;
      return parseInt(hours) * 3600 + parseInt(minutes) * 60 + parseInt(seconds) + parseInt(ms) / 1000;
    }

    // Format seconds to SRT timestamp
    function formatSrtTimestamp(seconds) {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = Math.floor(seconds % 60);
      const ms = Math.round((seconds % 1) * 1000);
      return \`\${hours.toString().padStart(2, '0')}:\${minutes.toString().padStart(2, '0')}:\${secs.toString().padStart(2, '0')},\${ms.toString().padStart(3, '0')}\`;
    }

    // Parse SRT content into array of subtitle objects
    function parseSrt(srtContent) {
      const blocks = srtContent.trim().split(/\\n\\n+/);
      const parsed = [];

      for (const block of blocks) {
        const lines = block.split('\\n');
        if (lines.length < 3) continue;

        // Find the timestamp line (skip numeric index if present)
        let timeLineIndex = 0;
        if (/^\\d+$/.test(lines[0].trim())) {
          timeLineIndex = 1;
        }

        const timeLine = lines[timeLineIndex];
        const timeMatch = timeLine.match(/([\\d:,\\.]+)\\s*-->\\s*([\\d:,\\.]+)/);
        if (!timeMatch) continue;

        const text = lines.slice(timeLineIndex + 1).join('\\n');

        parsed.push({
          start: parseSrtTime(timeMatch[1]),
          end: parseSrtTime(timeMatch[2]),
          text: text.trim()
        });
      }

      return parsed;
    }

    // Generate SRT content from subtitles array
    function generateSrtFromSubtitles() {
      return subtitles.map((sub, index) => {
        return \`\${index + 1}\\n\${formatSrtTimestamp(sub.start)} --> \${formatSrtTimestamp(sub.end)}\\n\${sub.text}\`;
      }).join('\\n\\n');
    }

    // Render subtitle list
    function renderSubtitleList() {
      subtitleCount.textContent = \`\${subtitles.length} lines\`;

      subtitleList.innerHTML = subtitles.map((sub, index) => {
        const isActive = index === currentSubtitleIndex;
        const isEditing = index === editingIndex;

        return \`
          <div class="subtitle-item \${isActive ? 'active' : ''} \${isEditing ? 'editing' : ''}" data-index="\${index}">
            <div class="subtitle-index">\${index + 1}</div>
            <div class="subtitle-content">
              <div class="subtitle-time">\${formatSrtTimestamp(sub.start)} --> \${formatSrtTimestamp(sub.end)}</div>
              \${isEditing ? \`
                <textarea class="subtitle-text-input" data-index="\${index}">\${sub.text}</textarea>
                <div class="subtitle-actions">
                  <button class="subtitle-action-btn save" data-action="save" data-index="\${index}">Save</button>
                  <button class="subtitle-action-btn cancel" data-action="cancel" data-index="\${index}">Cancel</button>
                </div>
              \` : \`
                <div class="subtitle-text">\${sub.text}</div>
              \`}
            </div>
          </div>
        \`;
      }).join('');

      // Scroll active subtitle into view
      if (currentSubtitleIndex >= 0) {
        const activeItem = subtitleList.querySelector(\`.subtitle-item[data-index="\${currentSubtitleIndex}"]\`);
        if (activeItem) {
          activeItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }

    // Find subtitle index for current time
    function findSubtitleIndexForTime(time) {
      for (let i = 0; i < subtitles.length; i++) {
        if (time >= subtitles[i].start && time <= subtitles[i].end) {
          return i;
        }
      }
      // If not in any subtitle, find the next upcoming one
      for (let i = 0; i < subtitles.length; i++) {
        if (subtitles[i].start > time) {
          return i - 1; // Return previous (or -1 if first)
        }
      }
      return subtitles.length - 1;
    }

    // Update current time display and highlight
    function updateTimeDisplay() {
      const time = editorVideo.currentTime;
      currentTimeDisplay.textContent = formatSrtTimestamp(time);

      const newIndex = findSubtitleIndexForTime(time);
      if (newIndex !== currentSubtitleIndex && editingIndex === -1) {
        currentSubtitleIndex = newIndex;
        renderSubtitleList();
      }
    }

    // Seek to subtitle
    function seekToSubtitle(index) {
      if (index >= 0 && index < subtitles.length) {
        editorVideo.currentTime = subtitles[index].start;
        currentSubtitleIndex = index;
        renderSubtitleList();
      }
    }

    // Navigate to previous subtitle
    function goToPrevSubtitle() {
      const newIndex = Math.max(0, currentSubtitleIndex - 1);
      seekToSubtitle(newIndex);
    }

    // Navigate to next subtitle
    function goToNextSubtitle() {
      const newIndex = Math.min(subtitles.length - 1, currentSubtitleIndex + 1);
      seekToSubtitle(newIndex);
    }

    // Start editing a subtitle
    function startEditing(index) {
      editingIndex = index;
      renderSubtitleList();

      // Focus the textarea
      setTimeout(() => {
        const textarea = subtitleList.querySelector(\`.subtitle-text-input[data-index="\${index}"]\`);
        if (textarea) {
          textarea.focus();
          textarea.select();
        }
      }, 0);
    }

    // Save edited subtitle
    function saveEdit(index) {
      const textarea = subtitleList.querySelector(\`.subtitle-text-input[data-index="\${index}"]\`);
      if (textarea) {
        subtitles[index].text = textarea.value.trim();
      }
      editingIndex = -1;
      renderSubtitleList();
    }

    // Cancel edit
    function cancelEdit() {
      editingIndex = -1;
      renderSubtitleList();
    }

    // Export edited SRT
    function exportEditedSrt() {
      const srtContent = generateSrtFromSubtitles();
      const blob = new Blob([srtContent], { type: 'application/x-subrip' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = currentFileName.replace(/\\.[^/.]+$/, '') + '-edited.srt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    // Initialize editor with video and SRT
    async function initializeEditor(videoUrl, srtUrl, jobId, fileName) {
      currentJobId = jobId;
      currentFileName = fileName || 'subtitles';

      // Fetch SRT content
      try {
        const response = await fetch(\`/api/download/\${jobId}\`);
        const srtContent = await response.text();
        subtitles = parseSrt(srtContent);
      } catch (error) {
        console.error('Failed to load SRT:', error);
        return;
      }

      // Set up video
      editorVideoSource.src = videoUrl;

      // Set subtitle track for video overlay
      editorSubtitleTrack.src = \`/api/subtitles/\${jobId}\`;

      editorVideo.load();

      // Show editor
      containerEl.classList.add('editor-active');
      editorContainer.classList.add('active');

      // Render subtitles
      currentSubtitleIndex = 0;
      renderSubtitleList();
    }

    // Editor event listeners
    editorVideo.addEventListener('timeupdate', updateTimeDisplay);

    editorVideo.addEventListener('play', () => {
      playIcon.style.display = 'none';
      pauseIcon.style.display = 'block';
    });

    editorVideo.addEventListener('pause', () => {
      playIcon.style.display = 'block';
      pauseIcon.style.display = 'none';
    });

    playPauseBtn.addEventListener('click', () => {
      if (editorVideo.paused) {
        editorVideo.play();
      } else {
        editorVideo.pause();
      }
    });

    prevSubBtn.addEventListener('click', goToPrevSubtitle);
    nextSubBtn.addEventListener('click', goToNextSubtitle);
    exportSrtBtn.addEventListener('click', exportEditedSrt);

    // Subtitle list click handler
    subtitleList.addEventListener('click', (e) => {
      const target = e.target;

      // Handle action buttons
      if (target.classList.contains('subtitle-action-btn')) {
        const action = target.dataset.action;
        const index = parseInt(target.dataset.index);

        if (action === 'save') {
          saveEdit(index);
        } else if (action === 'cancel') {
          cancelEdit();
        }
        return;
      }

      // Handle subtitle item click (for seeking)
      const subtitleItem = target.closest('.subtitle-item');
      if (subtitleItem && !target.classList.contains('subtitle-text-input')) {
        const index = parseInt(subtitleItem.dataset.index);

        // Double-click to edit
        if (e.detail === 2) {
          startEditing(index);
        } else {
          seekToSubtitle(index);
        }
      }
    });

    // Handle textarea keydown for save/cancel
    subtitleList.addEventListener('keydown', (e) => {
      if (e.target.classList.contains('subtitle-text-input')) {
        if (e.key === 'Escape') {
          cancelEdit();
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          const index = parseInt(e.target.dataset.index);
          saveEdit(index);
        }
      }
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Only handle shortcuts when not editing
      if (editingIndex !== -1) return;
      if (!editorContainer.classList.contains('active')) return;

      // Don't handle if typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === ' ' && !e.shiftKey) {
        e.preventDefault();
        if (editorVideo.paused) {
          editorVideo.play();
        } else {
          editorVideo.pause();
        }
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        e.preventDefault();
        goToPrevSubtitle();
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        e.preventDefault();
        goToNextSubtitle();
      } else if (e.key === 'ArrowLeft' && !e.shiftKey) {
        e.preventDefault();
        editorVideo.currentTime = Math.max(0, editorVideo.currentTime - 5);
      } else if (e.key === 'ArrowRight' && !e.shiftKey) {
        e.preventDefault();
        editorVideo.currentTime += 5;
      }
    });

    // Handle drag and drop
    uploadZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
      uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadZone.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        handleFile(files[0]);
      }
    });

    uploadZone.addEventListener('click', () => {
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files.length > 0) {
        handleFile(fileInput.files[0]);
      }
    });

    resetBtn.addEventListener('click', () => {
      resultContainer.classList.remove('active', 'error');
      progressContainer.classList.remove('active');
      uploadZone.style.display = 'block';
      vocabularySection.style.display = 'block';
      // Show debug toggle if in debug mode
      if (urlParams.has('debug')) {
        debugToggle.style.display = 'block';
      }
      fileInput.value = '';
      // Reset video preview
      videoPreview.style.display = 'none';
      previewVideo.pause();
      videoSource.src = '';
      subtitleTrack.src = '';
      // Reset editor
      editorContainer.classList.remove('active');
      containerEl.classList.remove('editor-active');
      editorVideo.pause();
      editorVideoSource.src = '';
      subtitles = [];
      currentSubtitleIndex = -1;
      editingIndex = -1;
      currentJobId = null;
    });

    async function handleFile(file) {
      // Show progress UI
      uploadZone.style.display = 'none';
      vocabularySection.style.display = 'none';
      debugToggle.style.display = 'none';
      progressContainer.classList.add('active');
      resultContainer.classList.remove('active', 'error');

      fileName.textContent = file.name;
      fileSize.textContent = formatSize(file.size);
      progressFill.style.width = '0%';
      statusText.textContent = 'Uploading...';

      try {
        // Step 1: Upload file
        const formData = new FormData();
        formData.append('file', file);

        // Add vocabulary if provided
        const vocabulary = vocabularyInput.value.trim();
        if (vocabulary) {
          formData.append('vocabulary', vocabulary);
        }

        const isDebugMode = debugModeCheckbox.checked;
        const uploadUrl = isDebugMode ? '/api/upload?debug=true' : '/api/upload';

        const uploadResponse = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'X-User-Id': userId },
          body: formData,
        });

        if (!uploadResponse.ok) {
          throw new Error('Upload failed: ' + await uploadResponse.text());
        }

        const { jobId } = await uploadResponse.json();
        progressFill.style.width = '20%';
        statusText.textContent = 'Processing...';

        // Step 2: Poll for status
        let status = 'uploading';
        let lastStatusData = null;
        while (status !== 'complete' && status !== 'error') {
          await new Promise(r => setTimeout(r, 1500));

          const statusResponse = await fetch(\`/api/status/\${jobId}\`);
          const statusData = await statusResponse.json();
          status = statusData.status;
          lastStatusData = statusData;

          // Use server-provided progress if available, otherwise estimate
          const progress = statusData.progress || 0;
          progressFill.style.width = progress + '%';

          // Use server-provided step description, otherwise use status label
          statusText.textContent = getStatusLabel(status);
          currentStep.textContent = statusData.currentStep || '';

          if (status === 'complete') {
            showSuccess(statusData);
          } else if (status === 'error') {
            throw new Error(statusData.error || 'Processing failed');
          }
        }
      } catch (error) {
        showError(error.message);
      }
    }

    function showSuccess(statusData) {
      progressContainer.classList.remove('active');
      resultContainer.classList.add('active');
      resultContainer.classList.remove('error');
      resultTitle.textContent = 'Transcription Complete!';
      resultMessage.textContent = 'Your SRT file is ready for download.';
      downloadBtn.href = statusData.srtUrl;
      downloadBtn.style.display = 'inline-block';

      // Display stats if available
      if (statusData.audioDuration || statusData.wordCount || statusData.processingTimeMs) {
        resultStats.style.display = 'grid';
        statDuration.textContent = formatDuration(statusData.audioDuration);
        statWords.textContent = statusData.wordCount ? statusData.wordCount.toLocaleString() : '-';
        statTime.textContent = formatProcessingTime(statusData.processingTimeMs);
      } else {
        resultStats.style.display = 'none';
      }

      // Show video preview and initialize editor if video URL is available
      if (statusData.videoUrl) {
        // Hide the simple video preview (we'll use the editor instead)
        videoPreview.style.display = 'none';

        // Show download video with subs button
        if (statusData.videoWithSubsUrl) {
          downloadVideoBtn.href = statusData.videoWithSubsUrl;
          downloadVideoBtn.style.display = 'inline-block';
        } else {
          downloadVideoBtn.style.display = 'none';
        }

        // Initialize the subtitle editor
        initializeEditor(statusData.videoUrl, statusData.srtUrl, statusData.jobId, statusData.fileName);
      } else {
        videoPreview.style.display = 'none';
        downloadVideoBtn.style.display = 'none';
      }

      // Show debug audio button if available
      if (statusData.debugAudioUrl) {
        debugAudioBtn.href = statusData.debugAudioUrl;
        debugAudioBtn.style.display = 'inline-block';
      } else {
        debugAudioBtn.style.display = 'none';
      }
    }

    function showError(message) {
      progressContainer.classList.remove('active');
      resultContainer.classList.add('active', 'error');
      resultTitle.textContent = 'Error';
      resultMessage.textContent = message;
      downloadBtn.style.display = 'none';
    }
  </script>
</body>
</html>`;
}
