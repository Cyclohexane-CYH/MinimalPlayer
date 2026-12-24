const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
// node_modules/music-metadata/lib/amr/AmrToken.js
/**
* Frame header of the AMR storage format: P (1 bit), FT, the frame type (4 bits), Q (1 bit), P (2 bits)
* Ref: RFC 4867, section 5.3: https://www.rfc-editor.org/rfc/rfc4867#section-5.3
*/
var FrameHeader = {
	len: 1,
	get: (buf, off) => {
		return { frameType: require_index.getBitAllignedNumber(buf, off, 1, 4) };
	}
};
/**
* Stored size in bytes of an AMR frame by frame type, including the one-byte frame header.
* Speech bits from 3GPP TS 26.101, Table 1a, octet-aligned as in RFC 4867, section 5.3.
* Types 9 to 11 shall not be used in the file format and 12 to 14 are reserved: their size is unknown.
*/
var amrFrameSizes = [
	13,
	14,
	16,
	18,
	20,
	21,
	27,
	32,
	6,
	void 0,
	void 0,
	void 0,
	void 0,
	void 0,
	void 0,
	1
];
/**
* Stored size in bytes of an AMR-WB frame by frame type, including the one-byte frame header.
* Speech bits from 3GPP TS 26.201, Table 1a; types 10 to 13 are reserved,
* 14 (SPEECH_LOST) and 15 (NO_DATA) consist of the frame header only.
*/
var amrWbFrameSizes = [
	18,
	24,
	33,
	37,
	41,
	47,
	51,
	59,
	61,
	6,
	void 0,
	void 0,
	void 0,
	void 0,
	1,
	1
];
// node_modules/music-metadata/lib/amr/AmrParser.js
var AmrContentError = class extends require_index.makeUnexpectedFileContentError("AMR") {};
/** Every AMR and AMR-WB frame holds 20 ms of audio. */
var framesPerSecond = 50;
/** Magic numbers of RFC 4867, sections 5.1 and 5.2, longest first. */
var variants = [
	{
		magic: "#!AMR-WB_MC1.0\n",
		codec: "AMR-WB",
		multiChannel: true,
		sampleRate: 16e3,
		frameSizes: amrWbFrameSizes
	},
	{
		magic: "#!AMR_MC1.0\n",
		codec: "AMR",
		multiChannel: true,
		sampleRate: 8e3,
		frameSizes: amrFrameSizes
	},
	{
		magic: "#!AMR-WB\n",
		codec: "AMR-WB",
		multiChannel: false,
		sampleRate: 16e3,
		frameSizes: amrWbFrameSizes
	},
	{
		magic: "#!AMR\n",
		codec: "AMR",
		multiChannel: false,
		sampleRate: 8e3,
		frameSizes: amrFrameSizes
	}
];
var magicProbeLength = Math.max(...variants.map((variant) => variant.magic.length));
/** Bytes walked to decide whether the duration can be estimated from the file size. */
var estimateProbeLength = 4096;
/**
* AMR and AMR-WB storage format
* Ref: RFC 4867, section 5: https://www.rfc-editor.org/rfc/rfc4867#section-5
* The format defines no metadata, and no tagging tool writes tags to it: the audio runs to the end of the input.
*/
var AmrParser = class extends require_BasicParser.BasicParser {
	async parse() {
		const probe = new Uint8Array(magicProbeLength);
		const probed = await this.tokenizer.peekBuffer(probe, { mayBeLess: true });
		const header = require_index.textDecode(probe.subarray(0, probed), "latin1");
		const variant = variants.find((candidate) => header.startsWith(candidate.magic));
		if (!variant) throw new AmrContentError("Invalid AMR magic number");
		await this.tokenizer.ignore(variant.magic.length);
		let channels = 1;
		if (variant.multiChannel) {
			channels = await this.tokenizer.readToken(require_index.UINT32_BE) & 15;
			if (channels === 0) throw new AmrContentError("Invalid number of channels: 0");
		}
		this.metadata.setFormat("container", variant.codec);
		this.metadata.setFormat("codec", variant.codec);
		this.metadata.setFormat("lossless", false);
		this.metadata.setFormat("sampleRate", variant.sampleRate);
		this.metadata.setFormat("numberOfChannels", channels);
		this.metadata.setAudioOnly();
		const audioStart = this.tokenizer.position;
		const size = this.tokenizer.fileInfo.size;
		if (this.options.duration) {
			const walk = await this.walkFrames(variant, size === void 0 ? void 0 : size - audioStart);
			this.setDuration(variant, Math.floor(walk.frames / channels), walk.bytes);
			return;
		}
		if (size === void 0) return;
		const audioBytes = size - audioStart;
		const window = audioBytes > estimateProbeLength;
		const walk = await this.walkFrames(variant, Math.min(audioBytes, estimateProbeLength), window);
		if (!window) {
			this.setDuration(variant, Math.floor(walk.frames / channels), walk.bytes);
			return;
		}
		if (walk.frames === 0 || !walk.constantType || !walk.valid) return;
		const frameSize = walk.bytes / walk.frames;
		this.setDuration(variant, Math.floor(audioBytes / frameSize / channels), audioBytes);
	}
	setDuration(variant, frameBlocks, audioBytes) {
		if (frameBlocks === 0) return;
		const duration = frameBlocks / framesPerSecond;
		this.metadata.setFormat("numberOfSamples", frameBlocks * variant.sampleRate / framesPerSecond);
		this.metadata.setFormat("duration", duration);
		this.metadata.setFormat("bitrate", 8 * audioBytes / duration);
	}
	/**
	* Walk the frame headers, reading the input in blocks rather than frame by frame.
	* @param length Number of bytes to walk, undefined to walk to the end of the input
	* @param window The bytes walked are only the start of the audio: a frame which continues past them is not truncated
	*/
	async walkFrames(variant, length, window = false) {
		const buffer = new Uint8Array(Math.min(65536, require_index.getMaxMemoryAllocation(this.options)));
		let remaining = length ?? Number.POSITIVE_INFINITY;
		let frames = 0;
		let bytes = 0;
		let firstType;
		let constantType = true;
		let carry = 0;
		let lastSize = 0;
		while (remaining > 0) {
			const read = await this.tokenizer.readBuffer(buffer, {
				length: Math.min(buffer.length, remaining),
				mayBeLess: true
			});
			if (read === 0) break;
			remaining -= read;
			let offset = carry;
			while (offset < read) {
				const { frameType } = FrameHeader.get(buffer, offset);
				const size = variant.frameSizes[frameType];
				if (size === void 0) {
					this.metadata.addWarning(`Invalid ${variant.codec} frame type ${frameType} at offset ${this.tokenizer.position - read + offset}`);
					return {
						frames,
						bytes,
						constantType,
						valid: false
					};
				}
				firstType ??= frameType;
				constantType &&= frameType === firstType;
				++frames;
				bytes += size;
				lastSize = size;
				offset += size;
			}
			carry = offset - read;
		}
		if (carry > 0) {
			if (!window) this.metadata.addWarning(`Truncated ${variant.codec} frame at the end of the audio`);
			--frames;
			bytes -= lastSize;
		}
		return {
			frames,
			bytes,
			constantType,
			valid: true
		};
	}
};
exports.AmrParser = AmrParser;
