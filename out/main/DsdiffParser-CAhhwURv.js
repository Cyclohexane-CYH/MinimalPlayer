const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_TokenizerView = require("./TokenizerView-B6dJgYvS.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_EmbeddedID3v2 = require("./EmbeddedID3v2-Bj1mUZco.js");
// node_modules/music-metadata/lib/dsdiff/DsdiffToken.js
/**
* DSDIFF chunk header
* The data-size encoding is deviating from EA-IFF 85
* Ref: http://www.sonicstudio.com/pdf/dsd/DSDIFF_1.5_Spec.pdf
*/
var ChunkHeader64 = {
	len: 12,
	get: (buf, off) => {
		return {
			chunkID: require_APEv2Parser.FourCcToken.get(buf, off),
			chunkSize: require_index.INT64_BE.get(buf, off + 4)
		};
	}
};
// node_modules/music-metadata/lib/dsdiff/DsdiffParser.js
var DsdiffContentParseError = class extends require_index.makeUnexpectedFileContentError("DSDIFF") {};
/**
* DSDIFF - Direct Stream Digital Interchange File Format (Phillips)
*
* Ref:
* - http://www.sonicstudio.com/pdf/dsd/DSDIFF_1.5_Spec.pdf
*/
var DsdiffParser = class extends require_BasicParser.BasicParser {
	input = this.tokenizer;
	readToken(token) {
		return require_index.readToken(this.input, token, this.options);
	}
	async parse() {
		const header = await this.readToken(ChunkHeader64);
		if (header.chunkID !== "FRM8") throw new DsdiffContentParseError("Unexpected chunk-ID");
		this.validateChunkSize(header);
		this.requireChunkSize(header, require_APEv2Parser.FourCcToken.len);
		this.metadata.setAudioOnly();
		const type = (await this.readToken(require_APEv2Parser.FourCcToken)).trim();
		switch (type) {
			case "DSD":
				this.metadata.setFormat("container", `DSDIFF/${type}`);
				this.metadata.setFormat("lossless", true);
				await this.readChunks(header.chunkSize - BigInt(require_APEv2Parser.FourCcToken.len), (child) => this.readData(child));
				return;
			default: throw new DsdiffContentParseError(`Unsupported DSDIFF type: ${type}`);
		}
	}
	validateChunkSize(header, remainingSize) {
		const size = header.chunkSize;
		if (size < 0n || size > BigInt(Number.MAX_SAFE_INTEGER)) throw new DsdiffContentParseError(`Invalid chunk size: ${size}`);
		const paddedSize = size + (size & 1n);
		if (remainingSize !== void 0 && paddedSize > remainingSize) throw new DsdiffContentParseError(`Chunk ${header.chunkID} size ${size} exceeds its enclosing chunk`);
		const fileSize = this.input.fileInfo.size;
		if (fileSize !== void 0 && paddedSize > BigInt(fileSize - this.input.position)) throw new DsdiffContentParseError(`Chunk ${header.chunkID} size ${size} exceeds remaining file size`);
	}
	requireChunkSize(header, minimum) {
		if (header.chunkSize < BigInt(minimum)) throw new DsdiffContentParseError(`Chunk ${header.chunkID} is too small: ${header.chunkSize}`);
	}
	async ignoreBytes(length) {
		if (await this.input.ignore(Number(length)) !== Number(length)) throw new DsdiffContentParseError("Unexpected end of chunk");
	}
	async readChunks(remainingSize, handle) {
		while (remainingSize >= ChunkHeader64.len) {
			const header = await this.readToken(ChunkHeader64);
			this.validateChunkSize(header, remainingSize - BigInt(ChunkHeader64.len));
			const source = this.input;
			const payload = require_TokenizerView.createTokenizerView(source, Number(header.chunkSize));
			this.input = payload;
			try {
				await handle(header);
				await this.ignoreBytes(BigInt(payload.remaining));
			} finally {
				this.input = source;
				await payload.close();
			}
			const padding = header.chunkSize & 1n;
			await this.ignoreBytes(padding);
			remainingSize -= BigInt(ChunkHeader64.len) + header.chunkSize + padding;
		}
		return remainingSize;
	}
	async readData(header) {
		switch (header.chunkID.trim()) {
			case "FVER":
				this.requireChunkSize(header, require_index.UINT32_LE.len);
				await this.readToken(require_index.UINT32_LE);
				break;
			case "PROP":
				this.requireChunkSize(header, require_APEv2Parser.FourCcToken.len);
				if (await this.readToken(require_APEv2Parser.FourCcToken) !== "SND ") throw new DsdiffContentParseError("Unexpected PROP-chunk ID");
				await this.handleSoundPropertyChunks(header.chunkSize - BigInt(require_APEv2Parser.FourCcToken.len));
				break;
			case "ID3":
				await require_EmbeddedID3v2.parseEmbeddedID3v2(this.metadata, this.input, this.options, Number(header.chunkSize));
				break;
			case "DSD":
				if (this.metadata.format.numberOfChannels) this.metadata.setFormat("numberOfSamples", Number(header.chunkSize * BigInt(8) / BigInt(this.metadata.format.numberOfChannels)));
				if (this.metadata.format.numberOfSamples && this.metadata.format.sampleRate) this.metadata.setFormat("duration", this.metadata.format.numberOfSamples / this.metadata.format.sampleRate);
		}
	}
	async handleSoundPropertyChunks(remainingSize) {
		remainingSize = await this.readChunks(remainingSize, async (sndPropHeader) => {
			switch (sndPropHeader.chunkID.trim()) {
				case "FS": {
					this.requireChunkSize(sndPropHeader, require_index.UINT32_BE.len);
					const sampleRate = await this.readToken(require_index.UINT32_BE);
					this.metadata.setFormat("sampleRate", sampleRate);
					break;
				}
				case "CHNL": {
					this.requireChunkSize(sndPropHeader, require_index.UINT16_BE.len);
					const numChannels = await this.readToken(require_index.UINT16_BE);
					this.metadata.setFormat("numberOfChannels", numChannels);
					await this.handleChannelChunks(sndPropHeader.chunkSize - BigInt(require_index.UINT16_BE.len));
					break;
				}
				case "CMPR": {
					this.requireChunkSize(sndPropHeader, require_APEv2Parser.FourCcToken.len + require_index.UINT8.len);
					const compressionIdCode = (await this.readToken(require_APEv2Parser.FourCcToken)).trim();
					const count = await this.readToken(require_index.UINT8);
					this.requireChunkSize(sndPropHeader, require_APEv2Parser.FourCcToken.len + require_index.UINT8.len + count);
					const compressionName = await this.readToken(new require_index.StringType(count, "ascii"));
					if (compressionIdCode === "DSD") {
						this.metadata.setFormat("lossless", true);
						this.metadata.setFormat("bitsPerSample", 1);
					}
					this.metadata.setFormat("codec", `${compressionIdCode} (${compressionName})`);
					break;
				}
				case "ABSS":
					this.requireChunkSize(sndPropHeader, 8);
					await this.readToken(require_index.UINT16_BE);
					await this.readToken(require_index.UINT8);
					await this.readToken(require_index.UINT8);
					await this.readToken(require_index.UINT32_BE);
					break;
				case "LSCO":
					this.requireChunkSize(sndPropHeader, require_index.UINT16_BE.len);
					await this.readToken(require_index.UINT16_BE);
			}
		});
		if (remainingSize !== 0n) throw new DsdiffContentParseError("Incomplete sound-property chunk header");
		if (this.metadata.format.lossless && this.metadata.format.sampleRate && this.metadata.format.numberOfChannels && this.metadata.format.bitsPerSample) {
			const bitrate = this.metadata.format.sampleRate * this.metadata.format.numberOfChannels * this.metadata.format.bitsPerSample;
			this.metadata.setFormat("bitrate", bitrate);
		}
	}
	async handleChannelChunks(remainingSize) {
		while (remainingSize >= require_APEv2Parser.FourCcToken.len) {
			await this.readToken(require_APEv2Parser.FourCcToken);
			remainingSize -= BigInt(require_APEv2Parser.FourCcToken.len);
		}
	}
};
exports.DsdiffParser = DsdiffParser;
