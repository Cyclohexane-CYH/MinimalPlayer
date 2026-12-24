const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_EmbeddedID3v2 = require("./EmbeddedID3v2-Bj1mUZco.js");
// node_modules/music-metadata/lib/iff/index.js
/**
* Common AIFF chunk header
*/
var Header = {
	len: 8,
	get: (buf, off) => {
		return {
			chunkID: require_APEv2Parser.FourCcToken.get(buf, off),
			chunkSize: Number(BigInt(require_index.UINT32_BE.get(buf, off + 4)))
		};
	}
};
// node_modules/music-metadata/lib/aiff/AiffToken.js
var compressionTypes = {
	ima4: "IMA4 ADPCM",
	NONE: "not compressed	PCM	Apple Computer",
	sowt: "PCM (byte swapped)",
	fl32: "32-bit floating point IEEE 32-bit float",
	fl64: "64-bit floating point IEEE 64-bit float	Apple Computer",
	alaw: "ALaw 2:1	8-bit ITU-T G.711 A-law",
	ulaw: "µLaw 2:1	8-bit ITU-T G.711 µ-law	Apple Computer",
	ULAW: "CCITT G.711 u-law 8-bit ITU-T G.711 µ-law",
	ALAW: "CCITT G.711 A-law 8-bit ITU-T G.711 A-law",
	FL32: "Float 32	IEEE 32-bit float "
};
var AiffContentError = class extends require_index.makeUnexpectedFileContentError("AIFF") {};
/** The fixed fields preceding sound samples and optional alignment bytes in SSND. */
var SoundDataHeader = {
	len: 8,
	get: (buf, off) => ({
		offset: require_index.UINT32_BE.get(buf, off),
		blockSize: require_index.UINT32_BE.get(buf, off + 4)
	})
};
var Common = class {
	len;
	isAifc;
	constructor(header, isAifc) {
		this.isAifc = isAifc;
		const minimumChunkSize = isAifc ? 22 : 18;
		if (header.chunkSize < minimumChunkSize) throw new AiffContentError(`COMMON CHUNK size should always be at least ${minimumChunkSize}`);
		this.len = header.chunkSize;
	}
	get(buf, off) {
		const res = {
			numChannels: require_index.UINT16_BE.get(buf, off),
			numSampleFrames: require_index.UINT32_BE.get(buf, off + 2),
			sampleSize: require_index.UINT16_BE.get(buf, off + 6),
			sampleRate: require_index.Float80_BE.get(buf, off + 8)
		};
		if (this.isAifc) {
			res.compressionType = require_APEv2Parser.FourCcToken.get(buf, off + 18);
			if (this.len > 22) {
				const strLen = require_index.UINT8.get(buf, off + 22);
				if (strLen > 0) {
					const padding = (strLen + 1) % 2;
					if (23 + strLen + padding === this.len) res.compressionName = new require_index.StringType(strLen, "latin1").get(buf, off + 23);
					else throw new AiffContentError("Illegal pstring length");
				} else res.compressionName = void 0;
			}
		} else res.compressionName = "PCM";
		return res;
	}
};
// node_modules/music-metadata/lib/aiff/AiffParser.js
/**
* AIFF - Audio Interchange File Format
*
* Ref:
* - http://www-mmsp.ece.mcgill.ca/Documents/AudioFormats/AIFF/AIFF.html
* - http://www-mmsp.ece.mcgill.ca/Documents/AudioFormats/AIFF/Docs/AIFF-1.3.pdf
*/
var AIFFParser = class extends require_BasicParser.BasicParser {
	isCompressed = null;
	soundDataBytes;
	soundDataComplete = false;
	common;
	async parse() {
		const header = await this.readToken(Header);
		if (header.chunkID !== "FORM") throw new AiffContentError("Invalid Chunk-ID, expected 'FORM'");
		const type = await this.readToken(require_APEv2Parser.FourCcToken);
		switch (type) {
			case "AIFF":
				this.metadata.setFormat("container", type);
				this.isCompressed = false;
				break;
			case "AIFC":
				this.metadata.setFormat("container", "AIFF-C");
				this.isCompressed = true;
				break;
			default: throw new AiffContentError(`Unsupported AIFF type: ${type}`);
		}
		this.metadata.setFormat("lossless", !this.isCompressed);
		this.metadata.setAudioOnly();
		let remaining = header.chunkSize - require_APEv2Parser.FourCcToken.len;
		if (remaining < 0) throw new AiffContentError(`Invalid FORM chunk size: ${header.chunkSize}`);
		try {
			while (remaining >= Header.len) {
				const chunkHeader = await this.readToken(Header);
				remaining -= Header.len;
				const available = this.tokenizer.fileInfo.size;
				if (chunkHeader.chunkSize > remaining || available !== void 0 && chunkHeader.chunkSize > available - this.tokenizer.position) throw new AiffContentError(`Chunk ${chunkHeader.chunkID} size ${chunkHeader.chunkSize} exceeds remaining FORM data`);
				const nextChunk = 2 * Math.round(chunkHeader.chunkSize / 2);
				const bytesRead = await this.readData(chunkHeader);
				const ignored = await this.tokenizer.ignore(nextChunk - bytesRead);
				if (chunkHeader.chunkID === "SSND") this.soundDataComplete = ignored === nextChunk - bytesRead;
				remaining -= nextChunk;
			}
		} catch (err) {
			if (!(err instanceof require_index.EndOfStreamError)) throw err;
		}
		const common = this.common;
		if (common?.compressionType === "ima4" && common.numChannels > 0 && common.numSampleFrames > 0 && common.sampleRate > 0 && this.soundDataComplete && this.soundDataBytes === common.numSampleFrames * common.numChannels * 34) this.setFrameCount(common.numSampleFrames * 64);
		const duration = this.metadata.format.duration;
		if (this.soundDataBytes !== void 0 && duration !== void 0 && duration > 0) {
			const bitrate = 8 * this.soundDataBytes / duration;
			if (Number.isFinite(bitrate)) this.metadata.setFormat("bitrate", bitrate);
		}
	}
	setFrameCount(samples) {
		this.metadata.setFormat("numberOfSamples", samples);
		const rate = this.metadata.format.sampleRate;
		const duration = rate === void 0 ? void 0 : samples / rate;
		this.metadata.setFormat("duration", Number.isFinite(duration) ? duration : void 0);
	}
	async readData(header) {
		switch (header.chunkID) {
			case "COMM": {
				if (this.isCompressed === null) throw new AiffContentError("Failed to parse AIFF.COMM chunk when compression type is unknown");
				const common = await this.readToken(new Common(header, this.isCompressed));
				this.common = common;
				this.metadata.setFormat("bitsPerSample", common.sampleSize);
				const rate = common.sampleRate;
				this.metadata.setFormat("sampleRate", Number.isFinite(rate) && rate > 0 ? rate : void 0);
				this.metadata.setFormat("numberOfChannels", common.numChannels);
				this.setFrameCount(common.numSampleFrames);
				if (common.compressionName || common.compressionType) this.metadata.setFormat("codec", common.compressionName ?? compressionTypes[common.compressionType]);
				return header.chunkSize;
			}
			case "ID3 ":
				await require_EmbeddedID3v2.parseEmbeddedID3v2(this.metadata, this.tokenizer, this.options, header.chunkSize);
				return header.chunkSize;
			case "SSND": {
				this.soundDataComplete = false;
				if (header.chunkSize < SoundDataHeader.len) throw new AiffContentError("SSND chunk is too small to contain its header");
				const sound = await this.readToken(SoundDataHeader);
				const payloadSize = header.chunkSize - SoundDataHeader.len;
				if (sound.offset > payloadSize) throw new AiffContentError("SSND alignment offset exceeds its payload size");
				this.soundDataBytes = payloadSize - sound.offset;
				return SoundDataHeader.len;
			}
			case "NAME":
			case "AUTH":
			case "(c) ":
			case "ANNO": return this.readTextChunk(header);
			default: return 0;
		}
	}
	async readTextChunk(header) {
		const value = await this.readToken(new require_index.StringType(header.chunkSize, "ascii"));
		let valueCount = 1;
		for (let offset = value.indexOf("\0"); offset >= 0; offset = value.indexOf("\0", offset + 1)) ++valueCount;
		if (valueCount > require_index.getMaxMetadataEntries(this.options)) throw new AiffContentError(`Text value count ${valueCount} exceeds entry limit ${require_index.getMaxMetadataEntries(this.options)}`);
		const values = value.split("\0").map((v) => v.trim()).filter((v) => v?.length);
		await Promise.all(values.map((v) => this.metadata.addTag("AIFF", header.chunkID, v)));
		return header.chunkSize;
	}
};
exports.AIFFParser = AIFFParser;
