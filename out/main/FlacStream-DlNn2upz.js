const require_index = require("./index.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_FlacParser = require("./FlacParser-BHOUSXP0.js");
const require_VorbisTag = require("./VorbisTag-CtkDdvqS.js");
// node_modules/music-metadata/lib/ogg/flac/FlacStream.js
var FlacContentError = class extends require_index.makeUnexpectedFileContentError("FLAC") {};
/**
* Ref:
* - https://xiph.org/flac/ogg_mapping.html
*/
var FlacStream = class {
	metadata;
	options;
	flacParser;
	lastPageHeader;
	lastGranulePosition;
	durationOnLastPage = true;
	isMetadataComplete = false;
	identified = false;
	packetParts = [];
	packetLength = 0;
	constructor(metadata, options, tokenizer) {
		this.metadata = metadata;
		this.options = options;
		this.flacParser = new require_FlacParser.FlacParser(this.metadata, tokenizer, options);
	}
	/** Assemble metadata packets using the page lacing table. */
	async parsePage(header, pageData, lacingValues = /* @__PURE__ */ new Uint8Array()) {
		this.lastPageHeader = header;
		if (header.absoluteGranulePosition >= 0) this.lastGranulePosition = header.absoluteGranulePosition;
		if (this.isMetadataComplete) return;
		if (header.headerType.continued !== this.packetLength > 0) throw new FlacContentError("Invalid Ogg/FLAC packet continuation");
		if (lacingValues.reduce((sum, length) => sum + length, 0) !== pageData.length) throw new FlacContentError("Ogg/FLAC lacing does not match page data");
		let offset = 0;
		for (const length of lacingValues) {
			require_index.validateAllocation(this.packetLength + length, this.options);
			if (length > 0) {
				if (this.packetParts.length >= require_index.getMaxMetadataEntries(this.options)) throw new FlacContentError("Buffered Ogg/FLAC segment count exceeds entry limit");
				this.packetParts.push(pageData.subarray(offset, offset + length));
				this.packetLength += length;
			}
			offset += length;
			if (length < 255) {
				const packet = new Uint8Array(this.packetLength);
				let position = 0;
				for (const part of this.packetParts) {
					packet.set(part, position);
					position += part.length;
				}
				this.packetParts = [];
				this.packetLength = 0;
				await this.parsePacket(packet);
				if (this.isMetadataComplete) break;
			}
		}
		if (header.headerType.lastPage) await this.flush();
	}
	async parsePacket(packet) {
		if (!this.identified) {
			await this.parseFirstPage(packet);
			this.identified = true;
			return;
		}
		if (packet.length < require_VorbisTag.BlockHeader.len) throw new FlacContentError("Truncated Ogg/FLAC metadata header");
		const header = require_VorbisTag.BlockHeader.get(packet, 0);
		if (header.type === require_VorbisTag.BlockType.STREAMINFO) throw new FlacContentError("Unexpected repeated Ogg/FLAC STREAMINFO");
		if (header.length !== packet.length - require_VorbisTag.BlockHeader.len) throw new FlacContentError("Ogg/FLAC metadata block length does not match packet");
		await this.parseDataBlock(header, packet.subarray(require_VorbisTag.BlockHeader.len));
		this.isMetadataComplete = header.lastBlock;
	}
	calculateDuration(enfOfStream) {
		if (this.lastPageHeader && (enfOfStream || this.lastPageHeader.headerType.lastPage) && this.metadata.format.sampleRate && this.lastGranulePosition !== void 0) {
			this.metadata.setFormat("numberOfSamples", this.lastGranulePosition);
			this.metadata.setFormat("duration", this.lastGranulePosition / this.metadata.format.sampleRate);
		}
	}
	async parseFirstPage(packet) {
		if (packet.length !== 13 + require_VorbisTag.BlockHeader.len + require_FlacParser.BlockStreamInfo.len) throw new FlacContentError("Invalid Ogg/FLAC identification packet length");
		if (packet[0] !== 127 || require_APEv2Parser.FourCcToken.get(packet, 1) !== "FLAC" || packet[5] !== 1 || require_APEv2Parser.FourCcToken.get(packet, 9) !== "fLaC") throw new FlacContentError("Invalid Ogg/FLAC preamble or mapping version");
		const header = require_VorbisTag.BlockHeader.get(packet, 13);
		if (header.type !== require_VorbisTag.BlockType.STREAMINFO || header.length !== require_FlacParser.BlockStreamInfo.len) throw new FlacContentError("Invalid Ogg/FLAC STREAMINFO header");
		await this.parseDataBlock(header, packet.subarray(17));
		this.isMetadataComplete = header.lastBlock;
	}
	async parseDataBlock(blockHeader, pageData) {
		switch (blockHeader.type) {
			case require_VorbisTag.BlockType.STREAMINFO: {
				const streamInfo = require_FlacParser.BlockStreamInfo.get(pageData, 0);
				return this.flacParser.processsStreamInfo(streamInfo);
			}
			case require_VorbisTag.BlockType.PADDING: break;
			case require_VorbisTag.BlockType.APPLICATION: break;
			case require_VorbisTag.BlockType.SEEKTABLE:
			case require_VorbisTag.BlockType.CUESHEET: break;
			case require_VorbisTag.BlockType.VORBIS_COMMENT: return this.flacParser.parseComment(pageData);
			case require_VorbisTag.BlockType.PICTURE:
				if (!this.options.skipCovers) {
					const token = new require_VorbisTag.VorbisPictureToken(pageData.length, {
						createError: require_FlacParser.malformedPicture,
						requireExactData: true
					});
					return this.flacParser.addPicture(() => token.get(pageData, 0));
				}
				break;
			default: this.metadata.addWarning(`Unknown block type: ${blockHeader.type}`);
		}
	}
	async flush() {
		if (this.packetLength > 0 || this.identified && !this.isMetadataComplete) throw new FlacContentError("Truncated Ogg/FLAC metadata packet");
	}
};
exports.FlacStream = FlacStream;
