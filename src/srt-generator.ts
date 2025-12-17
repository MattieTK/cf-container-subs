import type { WhisperResponse } from './types';

/**
 * Formats seconds to SRT timestamp format: HH:MM:SS,mmm
 */
function formatSrtTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.round((seconds % 1) * 1000);

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

const MAX_SEGMENT_DURATION = 8; // Maximum duration in seconds for any segment
const MAX_WORDS_PER_BLOCK = 15; // Maximum words per subtitle block
const MIN_WORDS_TO_KEEP = 3; // Minimum words to avoid orphans
const LOOKBACK_FOR_BREAK = 7; // How far back to look for a natural break point

/**
 * Check if a word ends a sentence (ends with . ? !)
 */
function isSentenceEnd(word: string): boolean {
  return /[.?!]$/.test(word.trim());
}

/**
 * Check if a word is a natural break point (ends with comma, semicolon, colon, dash)
 */
function isNaturalBreak(word: string): boolean {
  return /[,;:\-—]$/.test(word.trim()) || isSentenceEnd(word);
}

/**
 * Find the best break point in an array of words, preferring sentence ends
 * Returns the index to split AFTER (inclusive), or -1 if no good break found
 */
function findBestBreakPoint(words: string[], minIndex: number, maxIndex: number): number {
  // First pass: look for sentence ends (strongest break)
  for (let i = maxIndex; i >= minIndex; i--) {
    if (isSentenceEnd(words[i])) {
      return i;
    }
  }
  // Second pass: look for natural breaks (commas, etc.)
  for (let i = maxIndex; i >= minIndex; i--) {
    if (isNaturalBreak(words[i])) {
      return i;
    }
  }
  return -1;
}

/**
 * Splits a long segment into multiple shorter segments
 * Splits by duration (max 8 seconds) AND word count (max 15 words)
 * Prioritizes sentence boundaries and avoids orphan words
 */
function splitLongSegment(
  segment: { text: string; start: number; end: number; words?: Array<{ word: string; start: number; end: number }> }
): Array<{ text: string; start: number; end: number }> {
  const duration = segment.end - segment.start;
  const wordCount = segment.text.trim().split(/\s+/).length;

  // If segment is short enough in both duration and word count, return as-is
  if (duration <= MAX_SEGMENT_DURATION && wordCount <= MAX_WORDS_PER_BLOCK) {
    return [{ text: segment.text.trim(), start: segment.start, end: segment.end }];
  }

  const result: Array<{ text: string; start: number; end: number }> = [];

  // If we have word-level timings, use them for precise splitting
  if (segment.words && segment.words.length > 0) {
    let currentWords: string[] = [];
    let currentWordTimings: Array<{ word: string; start: number; end: number }> = [];
    let currentStart = segment.words[0].start;

    for (let i = 0; i < segment.words.length; i++) {
      const wordTiming = segment.words[i];
      currentWords.push(wordTiming.word);
      currentWordTimings.push(wordTiming);

      const currentDuration = wordTiming.end - currentStart;
      const wouldExceedDuration = currentDuration > MAX_SEGMENT_DURATION;
      const wouldExceedWords = currentWords.length >= MAX_WORDS_PER_BLOCK;
      const remainingInSegment = segment.words.length - i - 1;

      // Check if we need to split
      if ((wouldExceedDuration || wouldExceedWords) && currentWords.length > MIN_WORDS_TO_KEEP) {
        // Don't split if it would leave orphans at the very end
        if (remainingInSegment > 0 && remainingInSegment < MIN_WORDS_TO_KEEP) {
          // Pull remaining words into this segment if possible
          if (currentWords.length + remainingInSegment <= MAX_WORDS_PER_BLOCK + 3) {
            continue; // Keep adding words
          }
        }

        // Find best break point in the last LOOKBACK_FOR_BREAK words
        const searchStart = Math.max(0, currentWords.length - LOOKBACK_FOR_BREAK);
        const searchEnd = currentWords.length - 1;
        const breakIdx = findBestBreakPoint(currentWords, searchStart, searchEnd);

        if (breakIdx >= MIN_WORDS_TO_KEEP) {
          // Split at the break point
          const wordsToKeep = currentWords.slice(0, breakIdx + 1);
          const wordsToMove = currentWords.slice(breakIdx + 1);
          const timingsToMove = currentWordTimings.slice(breakIdx + 1);

          result.push({
            text: wordsToKeep.join(' '),
            start: currentStart,
            end: currentWordTimings[breakIdx].end,
          });

          // Start new segment with remaining words
          currentWords = wordsToMove;
          currentWordTimings = timingsToMove;
          currentStart = timingsToMove.length > 0 ? timingsToMove[0].start : wordTiming.end;
        } else {
          // No good break found, split at current position minus 1
          const splitAt = currentWords.length - 1;
          const wordsToKeep = currentWords.slice(0, splitAt);
          const lastWord = currentWords[splitAt];
          const lastTiming = currentWordTimings[splitAt];

          result.push({
            text: wordsToKeep.join(' '),
            start: currentStart,
            end: currentWordTimings[splitAt - 1].end,
          });

          currentWords = [lastWord];
          currentWordTimings = [lastTiming];
          currentStart = lastTiming.start;
        }
      }
    }

    // Push remaining words
    if (currentWords.length > 0) {
      // If only 1-2 words left, try to merge with previous segment
      if (currentWords.length < MIN_WORDS_TO_KEEP && result.length > 0) {
        const lastSegment = result[result.length - 1];
        const lastWordCount = lastSegment.text.split(' ').length;

        if (lastWordCount + currentWords.length <= MAX_WORDS_PER_BLOCK + 3) {
          result[result.length - 1] = {
            text: lastSegment.text + ' ' + currentWords.join(' '),
            start: lastSegment.start,
            end: currentWordTimings[currentWordTimings.length - 1].end,
          };
        } else {
          result.push({
            text: currentWords.join(' '),
            start: currentStart,
            end: currentWordTimings[currentWordTimings.length - 1].end,
          });
        }
      } else {
        result.push({
          text: currentWords.join(' '),
          start: currentStart,
          end: currentWordTimings[currentWordTimings.length - 1].end,
        });
      }
    }

    return result;
  }

  // No word timings - split text at sentence boundaries where possible
  const words = segment.text.trim().split(/\s+/);
  const numSplitsByDuration = Math.ceil(duration / MAX_SEGMENT_DURATION);
  const numSplitsByWords = Math.ceil(words.length / MAX_WORDS_PER_BLOCK);
  const targetSplits = Math.max(numSplitsByDuration, numSplitsByWords);
  const targetWordsPerSplit = Math.ceil(words.length / targetSplits);
  const durationPerWord = duration / words.length;

  let currentSplitWords: string[] = [];
  let splitStartIndex = 0;

  for (let i = 0; i < words.length; i++) {
    currentSplitWords.push(words[i]);
    const remainingWords = words.length - i - 1;

    const shouldConsiderSplit = currentSplitWords.length >= targetWordsPerSplit;
    const mustSplit = currentSplitWords.length >= MAX_WORDS_PER_BLOCK;

    if ((shouldConsiderSplit || mustSplit) && remainingWords > 0) {
      // Don't split if it would leave orphans
      if (remainingWords < MIN_WORDS_TO_KEEP && currentSplitWords.length + remainingWords <= MAX_WORDS_PER_BLOCK + 3) {
        continue;
      }

      // Look for best break point
      const searchStart = Math.max(0, currentSplitWords.length - LOOKBACK_FOR_BREAK);
      const breakIdx = findBestBreakPoint(currentSplitWords, searchStart, currentSplitWords.length - 1);

      if (breakIdx >= MIN_WORDS_TO_KEEP || mustSplit) {
        const actualBreakIdx = breakIdx >= MIN_WORDS_TO_KEEP ? breakIdx : currentSplitWords.length - 1;
        const wordsToKeep = currentSplitWords.slice(0, actualBreakIdx + 1);
        const wordsToMove = currentSplitWords.slice(actualBreakIdx + 1);

        result.push({
          text: wordsToKeep.join(' '),
          start: segment.start + splitStartIndex * durationPerWord,
          end: segment.start + (splitStartIndex + wordsToKeep.length) * durationPerWord,
        });

        currentSplitWords = wordsToMove;
        splitStartIndex = splitStartIndex + wordsToKeep.length;
      }
    }
  }

  // Push remaining words
  if (currentSplitWords.length > 0) {
    if (currentSplitWords.length < MIN_WORDS_TO_KEEP && result.length > 0) {
      const lastSegment = result[result.length - 1];
      const lastWordCount = lastSegment.text.split(' ').length;

      if (lastWordCount + currentSplitWords.length <= MAX_WORDS_PER_BLOCK + 3) {
        result[result.length - 1] = {
          text: lastSegment.text + ' ' + currentSplitWords.join(' '),
          start: lastSegment.start,
          end: segment.end,
        };
      } else {
        result.push({
          text: currentSplitWords.join(' '),
          start: segment.start + splitStartIndex * durationPerWord,
          end: segment.end,
        });
      }
    } else {
      result.push({
        text: currentSplitWords.join(' '),
        start: segment.start + splitStartIndex * durationPerWord,
        end: segment.end,
      });
    }
  }

  return result;
}

/**
 * Groups words into subtitle segments
 * Each segment is ~5-10 words or ~3-5 seconds, whichever comes first
 */
function groupWordsIntoSegments(
  words: Array<{ word: string; start: number; end: number }>
): Array<{ text: string; start: number; end: number }> {
  const segments: Array<{ text: string; start: number; end: number }> = [];

  const MAX_WORDS_PER_SEGMENT = 8;
  const MAX_DURATION_SECONDS = 4;
  const MIN_WORDS_PER_SEGMENT = 3;

  let currentSegment: { words: string[]; start: number; end: number } | null = null;

  for (const word of words) {
    if (!currentSegment) {
      currentSegment = {
        words: [word.word],
        start: word.start,
        end: word.end,
      };
      continue;
    }

    const wouldExceedWords = currentSegment.words.length >= MAX_WORDS_PER_SEGMENT;
    const wouldExceedDuration = word.end - currentSegment.start > MAX_DURATION_SECONDS;
    const hasMinWords = currentSegment.words.length >= MIN_WORDS_PER_SEGMENT;

    // Check if we should start a new segment
    if ((wouldExceedWords || wouldExceedDuration) && hasMinWords) {
      segments.push({
        text: currentSegment.words.join(' '),
        start: currentSegment.start,
        end: currentSegment.end,
      });
      currentSegment = {
        words: [word.word],
        start: word.start,
        end: word.end,
      };
    } else {
      currentSegment.words.push(word.word);
      currentSegment.end = word.end;
    }
  }

  // Push the last segment
  if (currentSegment && currentSegment.words.length > 0) {
    segments.push({
      text: currentSegment.words.join(' '),
      start: currentSegment.start,
      end: currentSegment.end,
    });
  }

  return segments;
}

/**
 * Converts Whisper transcription response to SRT format
 *
 * SRT format:
 * 1
 * 00:00:00,000 --> 00:00:02,500
 * First subtitle line
 *
 * 2
 * 00:00:02,600 --> 00:00:05,000
 * Second subtitle line
 */
export function generateSrt(whisperResponse: WhisperResponse): string {
  // Priority 1: Use segments from whisper-large-v3-turbo (most reliable)
  if (whisperResponse.segments && whisperResponse.segments.length > 0) {
    // Split any long segments into shorter ones (<10 seconds)
    const splitSegments: Array<{ text: string; start: number; end: number }> = [];

    for (const segment of whisperResponse.segments) {
      const split = splitLongSegment({
        text: segment.text,
        start: segment.start,
        end: segment.end,
        words: segment.words,
      });
      splitSegments.push(...split);
    }

    return splitSegments
      .map((segment, index) => {
        const startTime = formatSrtTime(segment.start);
        const endTime = formatSrtTime(segment.end);
        return `${index + 1}\n${startTime} --> ${endTime}\n${segment.text.trim()}\n`;
      })
      .join('\n');
  }

  // Priority 2: Use word-level timings if available
  if (whisperResponse.words && whisperResponse.words.length > 0) {
    const segments = groupWordsIntoSegments(whisperResponse.words);

    return segments
      .map((segment, index) => {
        const startTime = formatSrtTime(segment.start);
        const endTime = formatSrtTime(segment.end);
        return `${index + 1}\n${startTime} --> ${endTime}\n${segment.text}\n`;
      })
      .join('\n');
  }

  // Fallback: If no word timings, create a single subtitle with estimated timing
  // This is less ideal but better than nothing
  const estimatedDuration = Math.max(whisperResponse.text.split(' ').length * 0.4, 5);

  return `1\n${formatSrtTime(0)} --> ${formatSrtTime(estimatedDuration)}\n${whisperResponse.text}\n`;
}

/**
 * Converts seconds to SRT timestamp format for VTT conversion
 */
function secondsToSrtTime(secondsStr: string): string {
  const seconds = parseFloat(secondsStr);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.round((seconds % 1) * 1000);

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

/**
 * Converts Whisper VTT to SRT format if VTT is available
 */
export function convertVttToSrt(vtt: string): string {
  // Remove WEBVTT header
  let srt = vtt.replace(/^WEBVTT\n\n?/, '');

  // Convert VTT timestamps - handle both formats:
  // Format 1: HH:MM:SS.mmm (standard VTT)
  // Format 2: SS.mmm (seconds only, used by some Whisper versions)

  // First, convert standard HH:MM:SS.mmm format (change . to , for SRT)
  srt = srt.replace(/(\d{2}:\d{2}:\d{2})\.(\d{3})/g, '$1,$2');

  // Then, convert seconds-only format (e.g., "00.280 --> 01.840")
  // This regex matches timestamps that are just seconds.milliseconds
  srt = srt.replace(/(\d+\.\d{2,3})\s*-->\s*(\d+\.\d{2,3})/g, (match, start, end) => {
    return `${secondsToSrtTime(start)} --> ${secondsToSrtTime(end)}`;
  });

  // Add sequence numbers if not present
  const blocks = srt.split('\n\n').filter(block => block.trim());

  return blocks
    .map((block, index) => {
      const lines = block.split('\n');
      // Check if first line is already a number
      if (!/^\d+$/.test(lines[0])) {
        return `${index + 1}\n${block}`;
      }
      return block;
    })
    .join('\n\n');
}
