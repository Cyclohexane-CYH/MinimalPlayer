const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_EmbeddedID3v2 = require("./EmbeddedID3v2-Bj1mUZco.js");
const require_FrameParser = require("./FrameParser-DOgtYBV-.js");
// node_modules/music-metadata/lib/wav/WaveChunk.js
var WaveContentError = class extends require_index.makeUnexpectedFileContentError("Wave") {};
/**
* Ref: https://msdn.microsoft.com/en-us/library/windows/desktop/dd317599(v=vs.85).aspx
*/
var WaveFormat = {
	PCM: 1,
	ADPCM: 2,
	IEEE_FLOAT: 3,
	ALAW: 6,
	MULAW: 7,
	DVI_ADPCM: 17,
	GSM610: 49,
	MPEG_ADTS_AAC: 5632,
	MPEG_LOAS: 5634,
	RAW_AAC1: 255,
	DOLBY_AC3_SPDIF: 146,
	DVM: 8192,
	RAW_SPORT: 576,
	ESST_AC3: 577,
	DRM: 9,
	DTS2: 8193,
	MPEG: 80,
	MPEGLAYER3: 85,
	FLAC: 61868,
	EXTENSIBLE: 65534
};
var WaveFormatNameMap = {
	[WaveFormat.PCM]: "PCM",
	[WaveFormat.ADPCM]: "ADPCM",
	[WaveFormat.IEEE_FLOAT]: "IEEE_FLOAT",
	[WaveFormat.ALAW]: "ALAW",
	[WaveFormat.MULAW]: "MULAW",
	[WaveFormat.DVI_ADPCM]: "DVI_ADPCM",
	[WaveFormat.GSM610]: "GSM610",
	[WaveFormat.MPEG_ADTS_AAC]: "MPEG_ADTS_AAC",
	[WaveFormat.MPEG_LOAS]: "MPEG_LOAS",
	[WaveFormat.RAW_AAC1]: "RAW_AAC1",
	[WaveFormat.DOLBY_AC3_SPDIF]: "DOLBY_AC3_SPDIF",
	[WaveFormat.DVM]: "DVM",
	[WaveFormat.RAW_SPORT]: "RAW_SPORT",
	[WaveFormat.ESST_AC3]: "ESST_AC3",
	[WaveFormat.DRM]: "DRM",
	[WaveFormat.DTS2]: "DTS2",
	[WaveFormat.MPEG]: "MPEG",
	[WaveFormat.MPEGLAYER3]: "MPEGLAYER3",
	[WaveFormat.FLAC]: "FLAC"
};
/**
* Common suffix of the KSDATAFORMAT_SUBTYPE_* GUIDs used by WAVE_FORMAT_EXTENSIBLE.
* The first four bytes contain the WAVE format tag.
*/
var WaveFormatExtensibleSubFormatSuffix = new Uint8Array([
	0,
	0,
	0,
	0,
	16,
	0,
	128,
	0,
	0,
	170,
	0,
	56,
	155,
	113
]);
function hasStandardSubFormatGuid(buf, off) {
	for (let i = 0; i < WaveFormatExtensibleSubFormatSuffix.length; i++) if (buf[off + i] !== WaveFormatExtensibleSubFormatSuffix[i]) return false;
	return true;
}
/**
* Uncompressed or lossless WAVE formats.
*/
function isLosslessWaveFormat(wFormatTag) {
	return wFormatTag === WaveFormat.PCM || wFormatTag === WaveFormat.IEEE_FLOAT || wFormatTag === WaveFormat.FLAC;
}
/**
* PCM in a WAVEFORMATEXTENSIBLE container may use fewer valid bits than the
* container size, for example 20-bit samples stored in 24-bit words.
*/
function getBitsPerSample(format) {
	if (format.wFormatTag === WaveFormat.PCM && format.wValidBitsPerSample !== void 0 && format.wValidBitsPerSample > 0 && format.wValidBitsPerSample <= format.wBitsPerSample) return format.wValidBitsPerSample;
	return format.wBitsPerSample;
}
/**
* format chunk; chunk-id is "fmt "
* http://soundfile.sapp.org/doc/WaveFormat/
*/
var Format = class {
	len;
	constructor(header) {
		if (header.chunkSize < 16) throw new WaveContentError("Invalid chunk size");
		this.len = header.chunkSize;
	}
	get(buf, off) {
		let wFormatTag = require_index.UINT16_LE.get(buf, off);
		let wValidBitsPerSample;
		if (wFormatTag === WaveFormat.EXTENSIBLE && this.len >= 40 && off + 40 <= buf.length) {
			if (require_index.UINT16_LE.get(buf, off + 16) >= 22) {
				wValidBitsPerSample = require_index.UINT16_LE.get(buf, off + 18);
				if (hasStandardSubFormatGuid(buf, off + 26)) wFormatTag = require_index.UINT16_LE.get(buf, off + 24);
			}
		}
		return {
			wFormatTag,
			nChannels: require_index.UINT16_LE.get(buf, off + 2),
			nSamplesPerSec: require_index.UINT32_LE.get(buf, off + 4),
			nAvgBytesPerSec: require_index.UINT32_LE.get(buf, off + 8),
			nBlockAlign: require_index.UINT16_LE.get(buf, off + 12),
			wBitsPerSample: require_index.UINT16_LE.get(buf, off + 14),
			wValidBitsPerSample
		};
	}
};
/**
* Fact chunk; chunk-id is "fact"
* http://www-mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html
* http://www.recordingblogs.com/wiki/fact-chunk-of-a-wave-file
*/
var FactChunk = class {
	len;
	constructor(header) {
		if (header.chunkSize < 4) throw new WaveContentError("Invalid fact chunk size.");
		this.len = header.chunkSize;
	}
	get(buf, off) {
		return { dwSampleLength: require_index.UINT32_LE.get(buf, off) };
	}
};
/**
* The 64-bit sizes of RF64 and BW64; chunk-id is "ds64"
* https://tech.ebu.ch/docs/tech/tech3306.pdf
*/
var DataSize64Chunk = class {
	len;
	constructor(header) {
		if (header.chunkSize < 24) throw new WaveContentError("Invalid ds64 chunk size.");
		this.len = header.chunkSize;
	}
	get(buf, off) {
		const readSize = (offset) => Number(require_index.UINT64_LE.get(buf, off + offset));
		const chunkSizes = /* @__PURE__ */ new Map();
		const entries = this.len < 28 ? 0 : Math.min(require_index.UINT32_LE.get(buf, off + 24), Math.floor((this.len - 28) / 12));
		for (let offset = 28; offset < 28 + entries * 12; offset += 12) chunkSizes.set(new require_index.StringType(4, "latin1").get(buf, off + offset), readSize(offset + 4));
		chunkSizes.set("data", readSize(8));
		return {
			riffSize: readSize(0),
			sampleCount: readSize(16),
			chunkSizes
		};
	}
};
// node_modules/music-metadata/lib/avi/AviHeader.js
var chunkHeaderLength = 8;
var streamHeaderLength = 36;
var bitmapInfoHeaderLength = 20;
var waveFormatLength = 16;
var fourCc = new require_index.StringType(4, "latin1");
/** Chunks which fit completely in the given range */
function* readChunks(data, offset, end) {
	while (offset + chunkHeaderLength <= end) {
		const size = require_index.UINT32_LE.get(data, offset + 4);
		const chunk = {
			id: fourCc.get(data, offset),
			offset: offset + chunkHeaderLength,
			size
		};
		offset = chunk.offset + size + (size & 1);
		if (chunk.offset + size > end) return;
		yield chunk;
	}
}
var isList = (data, chunk, type) => chunk.id === "LIST" && chunk.size >= 4 && fourCc.get(data, chunk.offset) === type;
function positive(value) {
	return Number.isFinite(value) && value > 0 ? value : void 0;
}
/**
* Stream list, `LIST/strl`: the stream header `strh`, followed by its format `strf`
*/
function parseStream(data, list) {
	let track;
	let end;
	for (const chunk of readChunks(data, list.offset + 4, list.offset + list.size)) {
		const { offset, size } = chunk;
		switch (chunk.id) {
			case "strh": {
				if (size < streamHeaderLength) return;
				const streamType = fourCc.get(data, offset);
				const type = streamType === "vids" ? require_index.TrackType.video : streamType === "auds" ? require_index.TrackType.audio : void 0;
				if (type === void 0) return;
				track = { type };
				const scale = require_index.UINT32_LE.get(data, offset + 20);
				const rate = require_index.UINT32_LE.get(data, offset + 24);
				const length = require_index.UINT32_LE.get(data, offset + 32);
				const duration = positive(length * scale / rate);
				if (duration !== void 0) {
					track.duration = duration;
					end = (require_index.UINT32_LE.get(data, offset + 28) + length) * scale / rate;
				}
				if (type === require_index.TrackType.video) {
					track.video = {};
					const frameRate = positive(rate / scale);
					if (frameRate !== void 0) track.video.frameRate = frameRate;
				}
				break;
			}
			case "strf":
				if (track?.video && size >= bitmapInfoHeaderLength) {
					track.video.pixelWidth = Math.abs(require_index.INT32_LE.get(data, offset + 4));
					track.video.pixelHeight = Math.abs(require_index.INT32_LE.get(data, offset + 8));
					const compression = fourCc.get(data, offset + 16);
					if (/^[\x20-\x7e]{4}$/.test(compression)) {
						track.codecId = compression;
						track.codecName = compression.trim();
					}
				} else if (track?.type === require_index.TrackType.audio && size >= waveFormatLength) {
					const format = new Format({
						chunkID: chunk.id,
						chunkSize: size
					}).get(data, offset);
					track.codecId = `0x${format.wFormatTag.toString(16).padStart(4, "0")}`;
					track.codecName = WaveFormatNameMap[format.wFormatTag] ?? `non-PCM (${format.wFormatTag})`;
					track.lossless = isLosslessWaveFormat(format.wFormatTag);
					track.bitrate = format.nAvgBytesPerSec * 8;
					track.audio = {
						samplingFrequency: format.nSamplesPerSec,
						channels: format.nChannels
					};
					const bitDepth = getBitsPerSample(format);
					if (bitDepth > 0) track.audio.bitDepth = bitDepth;
				}
				break;
			case "strn": if (track) {
				const name = new require_index.StringType(size, "latin1").get(data, offset).split("\0", 1)[0];
				if (name) track.name = name;
			}
		}
	}
	return track && {
		track,
		end
	};
}
/**
* @param data Content of `LIST/hdrl`, following the list type
*/
function parseAviHeader(data) {
	const tracks = [];
	let microSecPerFrame = 0;
	let totalFrames = 0;
	let streamNumber = 0;
	let streamEnd = 0;
	for (const chunk of readChunks(data, 0, data.length)) if (chunk.id === "avih" && chunk.size >= 20) {
		microSecPerFrame = require_index.UINT32_LE.get(data, chunk.offset);
		totalFrames = Math.max(totalFrames, require_index.UINT32_LE.get(data, chunk.offset + 16));
	} else if (isList(data, chunk, "strl")) {
		const stream = parseStream(data, chunk);
		if (stream) {
			stream.track.id = streamNumber;
			tracks.push(stream.track);
			streamEnd = Math.max(streamEnd, stream.end ?? 0);
		}
		++streamNumber;
	} else if (isList(data, chunk, "odml")) {
		for (const extended of readChunks(data, chunk.offset + 4, chunk.offset + chunk.size)) if (extended.id === "dmlh" && extended.size >= 4) totalFrames = Math.max(totalFrames, require_index.UINT32_LE.get(data, extended.offset));
	}
	const header = { tracks };
	const duration = positive(Math.max(totalFrames * microSecPerFrame / 1e6, streamEnd));
	if (duration !== void 0) header.duration = duration;
	return header;
}
// node_modules/music-metadata/lib/riff/RiffChunk.js
/**
* Common RIFF chunk header
*/
var Header = {
	len: 8,
	get: (buf, off) => {
		return {
			chunkID: new require_index.StringType(4, "latin1").get(buf, off),
			chunkSize: require_index.UINT32_LE.get(buf, off + 4)
		};
	}
};
/**
* Token to parse RIFF-INFO tag value
*/
var ListInfoTagValue = class {
	encoding;
	len;
	tagHeader;
	constructor(tagHeader, encoding = "latin1") {
		this.encoding = encoding;
		this.tagHeader = tagHeader;
		this.len = tagHeader.chunkSize;
		this.len += this.len & 1;
	}
	get(buf, off) {
		return new require_index.StringType(this.tagHeader.chunkSize, this.encoding).get(buf, off).split("\0", 1)[0];
	}
};
// node_modules/music-metadata/lib/wav/BwfChunk.js
/**
* Broadcast Audio Extension Chunk
* Ref: https://tech.ebu.ch/docs/tech/tech3285.pdf
*/
var BroadcastAudioExtensionChunk = class {
	len;
	constructor(length) {
		if (length < 348) throw new WaveContentError("BWF extension is shorter than its 348-byte base header");
		this.len = Math.min(length, 422);
	}
	get(uint8array, off) {
		const version = require_index.UINT16_LE.get(uint8array, off + 346);
		if (version >= 2 && this.len < 422) throw new WaveContentError("BWF v2 extension is missing loudness fields");
		const result = {
			description: require_index.stripNulls(new require_index.StringType(256, "ascii").get(uint8array, off)).trim(),
			originator: require_index.stripNulls(new require_index.StringType(32, "ascii").get(uint8array, off + 256)).trim(),
			originatorReference: require_index.stripNulls(new require_index.StringType(32, "ascii").get(uint8array, off + 288)).trim(),
			originationDate: require_index.stripNulls(new require_index.StringType(10, "ascii").get(uint8array, off + 320)).trim(),
			originationTime: require_index.stripNulls(new require_index.StringType(8, "ascii").get(uint8array, off + 330)).trim(),
			timeReferenceLow: require_index.UINT32_LE.get(uint8array, off + 338),
			timeReferenceHigh: require_index.UINT32_LE.get(uint8array, off + 342),
			version
		};
		if (version >= 1 && this.len >= 412) result.umid = new require_index.Uint8ArrayType(64).get(uint8array, off + 348);
		if (version >= 2) for (const [index, field] of [
			"loudnessValue",
			"loudnessRange",
			"maxTruePeakLevel",
			"maxMomentaryLoudness",
			"maxShortTermLoudness"
		].entries()) {
			const value = require_index.INT16_LE.get(uint8array, off + 412 + index * 2);
			if (value >= (field === "loudnessRange" ? 0 : -9999) && value <= 9999) result[field] = value;
		}
		return result;
	}
};
// node_modules/music-metadata/lib/wav/WaveParser.js
/**
* Resource Interchange File Format (RIFF) Parser
*
* WAVE PCM soundfile format and the header of AVI (Audio Video Interleave)
*
* Ref:
* - http://www.johnloomis.org/cpe102/asgn/asgn1/riff.html
* - http://soundfile.sapp.org/doc/WaveFormat
* - RF64: https://tech.ebu.ch/docs/tech/tech3306.pdf
* - BW64: https://www.itu.int/rec/R-REC-BS.2088
*
* ToDo: Split WAVE part from RIFF parser
*/
var WaveParser = class extends require_BasicParser.BasicParser {
	codePage;
	pendingInfoTags = [];
	/** RF64 or BW64: WAVE with 64-bit sizes */
	is64Bit = false;
	ds64;
	fact;
	blockAlign = 0;
	avgBytesPerSec = 0;
	async parse() {
		const riffHeader = await this.readToken(Header).catch((err) => {
			if (!(err instanceof require_index.EndOfStreamError)) throw err;
		});
		this.is64Bit = riffHeader?.chunkID === "RF64" || riffHeader?.chunkID === "BW64";
		if (!riffHeader || riffHeader.chunkID !== "RIFF" && !this.is64Bit) {
			this.metadata.addWarning("Not a RIFF file");
			return;
		}
		await this.parseRiffChunk(riffHeader.chunkSize).catch((err) => {
			if (!(err instanceof require_index.EndOfStreamError)) throw err;
		});
		await this.flushInfoTags();
	}
	async parseRiffChunk(chunkSize) {
		const type = await this.readToken(require_APEv2Parser.FourCcToken);
		this.metadata.setFormat("container", type);
		switch (type) {
			case "WAVE":
				this.metadata.setAudioOnly();
				return this.readWaveChunk(chunkSize - require_APEv2Parser.FourCcToken.len);
			case "AVI ":
				this.metadata.setFormat("container", "AVI");
				return this.readAviChunk(chunkSize - require_APEv2Parser.FourCcToken.len);
			default: throw new WaveContentError(`Unsupported RIFF format: RIFF/${type}`);
		}
	}
	async readWaveChunk(remaining) {
		const size = remaining + require_APEv2Parser.FourCcToken.len;
		while (remaining >= Header.len) {
			const header = await this.readToken(Header);
			remaining -= Header.len;
			if (header.chunkSize === 0xffffffff && this.ds64) {
				const chunkSize = this.ds64.chunkSizes.get(header.chunkID);
				if (chunkSize || chunkSize === 0 && this.ds64.riffSize) header.chunkSize = chunkSize;
			}
			if (header.chunkSize > remaining) {
				this.metadata.addWarning("Data chunk size exceeds file size");
				if (["fact", "fmt "].includes(header.chunkID) || header.chunkID === "ds64" && this.is64Bit) throw new WaveContentError(`Chunk ${header.chunkID} size ${header.chunkSize} exceeds remaining RIFF data ${remaining}`);
			}
			if ([
				"LIST",
				"id3 ",
				"ID3 "
			].includes(header.chunkID)) this.limitChunkSize(header, remaining);
			if (["CSET", "bext"].includes(header.chunkID) && header.chunkSize > remaining) {
				await this.tokenizer.ignore(remaining);
				return;
			}
			remaining -= header.chunkSize + (header.chunkSize & 1);
			switch (header.chunkID) {
				case "CSET":
					await this.readCharacterSet(header);
					break;
				case "LIST":
					await this.parseListTag(header);
					break;
				case "ds64":
					if (!this.is64Bit) {
						await this.tokenizer.ignore(header.chunkSize);
						break;
					}
					this.ds64 = await this.readToken(new DataSize64Chunk(header));
					if (size === 0xffffffff && this.ds64.riffSize) remaining += this.ds64.riffSize - size;
					break;
				case "fact":
					this.fact = await this.readToken(new FactChunk(header));
					break;
				case "fmt ": {
					const fmt = await this.readToken(new Format(header));
					let subFormat = WaveFormatNameMap[fmt.wFormatTag];
					if (!subFormat) subFormat = `non-PCM (${fmt.wFormatTag})`;
					this.metadata.setFormat("codec", subFormat);
					this.metadata.setFormat("lossless", isLosslessWaveFormat(fmt.wFormatTag));
					this.metadata.setFormat("bitsPerSample", getBitsPerSample(fmt));
					this.metadata.setFormat("sampleRate", fmt.nSamplesPerSec);
					this.metadata.setFormat("numberOfChannels", fmt.nChannels);
					this.blockAlign = fmt.nBlockAlign;
					this.avgBytesPerSec = fmt.nAvgBytesPerSec;
					break;
				}
				case "id3 ":
				case "ID3 ":
					await this.readId3Chunk(header);
					break;
				case "data": {
					let chunkSize = header.chunkSize;
					if (this.tokenizer.fileInfo.size) {
						const calcRemaining = this.tokenizer.fileInfo.size - this.tokenizer.position;
						if (calcRemaining < chunkSize) {
							this.metadata.addWarning("data chunk length exceeding file length");
							chunkSize = calcRemaining;
						}
					}
					const factSamples = this.is64Bit && this.fact?.dwSampleLength === 0xffffffff ? this.ds64?.sampleCount : this.fact?.dwSampleLength;
					const numberOfSamples = this.fact ? factSamples : chunkSize === 0xffffffff ? void 0 : chunkSize / this.blockAlign;
					if (numberOfSamples) {
						this.metadata.setFormat("numberOfSamples", numberOfSamples);
						if (this.metadata.format.sampleRate) this.metadata.setFormat("duration", numberOfSamples / this.metadata.format.sampleRate);
					}
					if (this.avgBytesPerSec > 0) this.metadata.setFormat("bitrate", this.avgBytesPerSec * 8);
					else if (this.metadata.format.duration) this.metadata.setFormat("bitrate", chunkSize * 8 / this.metadata.format.duration);
					await this.tokenizer.ignore(header.chunkSize);
					break;
				}
				case "bext": {
					const token = new BroadcastAudioExtensionChunk(header.chunkSize);
					const bext = await this.readToken(token);
					for (const key of Object.keys(bext)) await this.metadata.addTag("exif", `bext.${key}`, bext[key]);
					const bextRemaining = header.chunkSize - token.len;
					await this.tokenizer.ignore(bextRemaining);
					break;
				}
				case "\0\0\0\0":
					this.metadata.addWarning(`Ignore chunk: RIFF/${header.chunkID}`);
					await this.tokenizer.ignore(header.chunkSize);
					if (header.chunkSize === 0) {
						const skipped = await this.skipZeroChunkHeaders(remaining);
						if (skipped > 0) {
							remaining -= skipped;
							this.metadata.addWarning(`Ignore ${skipped / Header.len} more empty chunks: RIFF/${header.chunkID}`);
						}
					}
					break;
				default:
					this.metadata.addWarning(`Ignore chunk: RIFF/${header.chunkID}`);
					await this.tokenizer.ignore(header.chunkSize);
			}
			if (header.chunkSize % 2 === 1 && remaining >= 0) await this.tokenizer.ignore(1);
		}
	}
	/**
	* Limit a metadata chunk to the bytes which are there, so that the part which is present can be read
	* @param remaining Bytes left in the RIFF chunk
	*/
	limitChunkSize(header, remaining) {
		const { size } = this.tokenizer.fileInfo;
		const available = size === void 0 ? remaining : Math.min(remaining, size - this.tokenizer.position);
		if (header.chunkSize > available) {
			this.metadata.addWarning(`Chunk ${header.chunkID} size ${header.chunkSize} exceeds the ${available} bytes available`);
			header.chunkSize = Math.max(0, available);
		}
	}
	/** Read an ID3v2 tag; a malformed tag is skipped, as it does not affect the audio or the other tags */
	async readId3Chunk(header) {
		if (header.chunkSize < require_index.ID3v2Header.len) {
			this.metadata.addWarning(`Ignore malformed chunk: RIFF/${header.chunkID}: too short to hold an ID3v2 header`);
			await this.tokenizer.ignore(header.chunkSize);
			return;
		}
		const end = this.tokenizer.position + header.chunkSize;
		try {
			await require_EmbeddedID3v2.parseEmbeddedID3v2(this.metadata, this.tokenizer, this.options, header.chunkSize);
		} catch (error) {
			if (!(error instanceof require_FrameParser.Id3v2ContentError || error instanceof require_index.FieldDecodingError) || error instanceof require_FrameParser.Id3v2LimitError) throw error;
			this.metadata.addWarning(`Ignore malformed chunk: RIFF/${header.chunkID}: ${error.message}`);
			await this.tokenizer.ignore(end - this.tokenizer.position);
		}
	}
	/**
	* Skip the empty chunk headers of zero padding at once, instead of reading them one by one.
	* @param remaining Bytes left in the RIFF chunk
	* @returns Number of bytes skipped: whole 8-byte headers of zeros only
	*/
	async skipZeroChunkHeaders(remaining) {
		let skipped = 0;
		let probe = new Uint8Array(Math.min(4096, require_index.getMaxMemoryAllocation(this.options)));
		while (remaining - skipped >= Header.len) {
			let length;
			try {
				length = await this.tokenizer.peekBuffer(probe, {
					length: Math.min(probe.length, remaining - skipped),
					mayBeLess: true
				});
			} catch (error) {
				if (!(error instanceof require_index.BufferSizeError) || error.maxBufferSize >= probe.length) throw error;
				probe = probe.subarray(0, error.maxBufferSize);
				continue;
			}
			const zeros = probe.subarray(0, length).findIndex((byte) => byte !== 0);
			const headers = Math.floor((zeros < 0 ? length : zeros) / Header.len) * Header.len;
			await this.tokenizer.ignore(headers);
			skipped += headers;
			if (zeros >= 0 || headers === 0) break;
		}
		return skipped;
	}
	/**
	* Reads the stream headers and the INFO tags of the first RIFF chunk; the media data is skipped
	*/
	async readAviChunk(remaining) {
		while (remaining >= Header.len) {
			const header = await this.readToken(Header);
			remaining -= Header.len + header.chunkSize + (header.chunkSize & 1);
			let unread = header.chunkSize + (header.chunkSize & 1);
			if (header.chunkID === "CSET" && remaining >= 0) {
				await this.readCharacterSet(header);
				unread -= header.chunkSize;
			} else if (header.chunkID === "LIST" && header.chunkSize >= require_APEv2Parser.FourCcToken.len && remaining >= 0) {
				const listType = await this.readToken(require_APEv2Parser.FourCcToken);
				const listSize = header.chunkSize - require_APEv2Parser.FourCcToken.len;
				unread -= require_APEv2Parser.FourCcToken.len;
				if (listType === "hdrl") {
					this.addAviHeader(await require_index.readBuffer(this.tokenizer, listSize, this.options));
					unread -= listSize;
				} else if (listType === "INFO") {
					await this.parseRiffInfoTags(listSize);
					unread -= listSize;
				}
			}
			await this.tokenizer.ignore(unread);
		}
	}
	/** CSET declares the code page of the INFO tags of the file */
	async readCharacterSet(header) {
		if (header.chunkSize < 8) throw new WaveContentError("CSET chunk must contain at least 8 bytes");
		const cset = await this.readToken(new require_index.Uint8ArrayType(header.chunkSize));
		this.codePage = require_index.UINT16_LE.get(cset, 0);
		if (!this.getInfoEncoding()) this.metadata.addWarning(`Unsupported RIFF CSET code page: ${this.codePage}; LIST/INFO tags will be omitted`);
		await this.flushInfoTags();
	}
	addAviHeader(data) {
		const { duration, tracks } = parseAviHeader(data);
		for (const track of tracks) this.metadata.addStreamInfo(track);
		if (duration !== void 0) this.metadata.setFormat("containerDuration", duration);
		const audioTrack = tracks.find((track) => track.audio);
		if (audioTrack?.audio) {
			this.metadata.setFormat("codec", audioTrack.codecName);
			this.metadata.setFormat("lossless", audioTrack.lossless);
			this.metadata.setFormat("sampleRate", audioTrack.audio.samplingFrequency);
			this.metadata.setFormat("numberOfChannels", audioTrack.audio.channels);
			if (audioTrack.audio.bitDepth !== void 0) this.metadata.setFormat("bitsPerSample", audioTrack.audio.bitDepth);
			if (audioTrack.bitrate) this.metadata.setFormat("bitrate", audioTrack.bitrate);
			if (audioTrack.duration !== void 0) this.metadata.setFormat("duration", audioTrack.duration);
		}
	}
	async parseListTag(listHeader) {
		if (listHeader.chunkSize < require_APEv2Parser.FourCcToken.len) {
			this.metadata.addWarning("LIST chunk is too short to hold a list type");
			await this.tokenizer.ignore(listHeader.chunkSize);
			return;
		}
		const listType = await this.readToken(new require_index.StringType(4, "latin1"));
		switch (listType) {
			case "INFO": return this.parseRiffInfoTags(listHeader.chunkSize - 4);
			default:
				this.metadata.addWarning(`Ignore chunk: RIFF/WAVE/LIST/${listType}`);
				return this.tokenizer.ignore(listHeader.chunkSize - 4).then();
		}
	}
	async parseRiffInfoTags(chunkSize) {
		while (chunkSize >= 8) {
			const header = await this.readToken(Header);
			const valueToken = new ListInfoTagValue(header);
			if (this.codePage === void 0 && this.pendingInfoTags.length >= require_index.getMaxMetadataEntries(this.options)) throw new WaveContentError("Pending RIFF INFO tag count exceeds entry limit");
			if (header.chunkSize > chunkSize - 8) {
				this.metadata.addWarning(`RIFF INFO tag ${header.chunkID} size exceeds remaining LIST data`);
				await this.tokenizer.ignore(chunkSize - 8);
				return;
			}
			const length = Math.min(valueToken.len, chunkSize - 8);
			const bytes = await this.readToken(new require_index.Uint8ArrayType(length));
			if (this.codePage === void 0) {
				this.metadata.registerTagType("exif");
				this.pendingInfoTags.push({
					header,
					bytes
				});
			} else await this.addInfoTag(header, bytes);
			chunkSize -= 8 + length;
		}
		if (chunkSize > 0) {
			this.metadata.addWarning(`Ignore ${chunkSize} bytes after the last RIFF INFO tag`);
			await this.tokenizer.ignore(chunkSize);
		}
	}
	async addInfoTag(header, bytes) {
		const encoding = this.getInfoEncoding();
		if (encoding) {
			const value = new ListInfoTagValue(header, encoding).get(bytes, 0);
			await this.metadata.addTag("exif", header.chunkID, value);
		}
	}
	async flushInfoTags() {
		for (const { header, bytes } of this.pendingInfoTags.splice(0)) await this.addInfoTag(header, bytes);
	}
	getInfoEncoding() {
		switch (this.codePage) {
			case void 0:
			case 0:
			case 28591: return "latin1";
			case 1252: return "windows-1252";
			case 65001: return "utf-8";
			default: return;
		}
	}
};
exports.WaveParser = WaveParser;
