import { bindings, defineConfig, defineContainer, exports } from "cf/config";

// FFmpeg container used for audio extraction and subtitle muxing.
// The name matches the Container application Wrangler created
// (`<worker>-<class name, lowercased>`), so deploys update it in place.
// The image is the one pushed with `npm run push:container`.
const ffmpegContainer = defineContainer({
	name: "cf-containers-subs-ffmpegcontainer",
	image: {
		reference: "registry.cloudflare.com/240e340132a0949a7f970e9c2d0e1758/cf-srt-ffmpeg:v3",
	},
	instanceType: "standard-1",
	maxInstances: 10,
	observability: {
		logs: {
			enabled: true,
		},
	},
});

export default defineConfig({
	worker: {
		name: "cf-containers-subs",
		compatibilityDate: "2024-12-01",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
			headSamplingRate: 1,
		},
		env: {
			TEMP_MEDIA: bindings.r2({
				name: "cf-srt-temp-media",
			}),
			SRT_OUTPUT: bindings.r2({
				name: "cf-srt-output",
			}),
			FFMPEG_CONTAINER: bindings.durableObject({
				worker: "cf-containers-subs",
				exportName: "FFmpegContainer",
			}),
			AI: bindings.ai({}),
		},
		exports: {
			FFmpegContainer: exports.durableObject({
				storage: "sqlite",
				container: ffmpegContainer,
			}),
		},
	},
	containers: [ffmpegContainer],
});
