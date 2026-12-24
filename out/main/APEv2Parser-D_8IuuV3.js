const require_rolldown_runtime = require("./rolldown-runtime-DJsOuYLy.js");
const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
// node_modules/strtok3/lib/BufferTokenizer.js
var BufferTokenizer = class extends require_index.AbortableRandomAccessTokenizer {
	/**
	* Construct BufferTokenizer
	* @param uint8Array - Uint8Array to tokenize
	* @param options Tokenizer options
	*/
	constructor(uint8Array, options) {
		super(options);
		this.uint8Array = uint8Array;
		this.fileInfo = {
			...options?.fileInfo,
			size: uint8Array.length
		};
	}
	async readAt(target, options) {
		const bytes2read = require_index.checkBytesRead(Math.max(0, Math.min(this.uint8Array.length - options.position, options.length)), options);
		target.set(this.uint8Array.subarray(options.position, options.position + bytes2read));
		return bytes2read;
	}
};
// node_modules/strtok3/lib/core.js
/**
* Construct ReadStreamTokenizer from given Buffer.
* @param uint8Array - Uint8Array to tokenize
* @param options - Tokenizer options
* @returns BufferTokenizer
*/
function fromBuffer(uint8Array, options) {
	return new BufferTokenizer(uint8Array, options);
}
// node_modules/music-metadata/lib/common/FourCC.js
var validFourCC = /^[\x21-\x7e©][\x20-\x7e\x00()]{3}/;
/**
* Token for read FourCC
* Ref: https://en.wikipedia.org/wiki/FourCC
*/
var FourCcToken = {
	len: 4,
	get: (buf, off) => {
		const id = require_index.textDecode(buf.subarray(off, off + FourCcToken.len), "latin1");
		if (!id.match(validFourCC)) throw new require_index.FieldDecodingError(`FourCC contains invalid characters: ${require_index.a2hex(id)} "${id}"`);
		return id;
	},
	put: (buffer, offset, id) => {
		const str = require_index.textEncode(id, "latin1");
		if (str.length !== 4) throw new require_index.InternalParserError("Invalid length");
		buffer.set(str, offset);
		return offset + 4;
	}
};
// node_modules/music-metadata/lib/apev2/APEv2Token.js
var DataType = {
	text_utf8: 0,
	binary: 1,
	external_info: 2,
	reserved: 3
};
/**
* APE_DESCRIPTOR: defines the sizes (and offsets) of all the pieces, as well as the MD5 checksum
*/
var DescriptorParser = {
	len: 52,
	get: (buf, off) => {
		return {
			ID: FourCcToken.get(buf, off),
			version: require_index.UINT32_LE.get(buf, off + 4) / 1e3,
			descriptorBytes: require_index.UINT32_LE.get(buf, off + 8),
			headerBytes: require_index.UINT32_LE.get(buf, off + 12),
			seekTableBytes: require_index.UINT32_LE.get(buf, off + 16),
			headerDataBytes: require_index.UINT32_LE.get(buf, off + 20),
			apeFrameDataBytes: require_index.UINT32_LE.get(buf, off + 24),
			apeFrameDataBytesHigh: require_index.UINT32_LE.get(buf, off + 28),
			terminatingDataBytes: require_index.UINT32_LE.get(buf, off + 32),
			fileMD5: new require_index.Uint8ArrayType(16).get(buf, off + 36)
		};
	}
};
/**
* APE_HEADER: describes all of the necessary information about the APE file
*/
var Header = {
	len: 24,
	get: (buf, off) => {
		return {
			compressionLevel: require_index.UINT16_LE.get(buf, off),
			formatFlags: require_index.UINT16_LE.get(buf, off + 2),
			blocksPerFrame: require_index.UINT32_LE.get(buf, off + 4),
			finalFrameBlocks: require_index.UINT32_LE.get(buf, off + 8),
			totalFrames: require_index.UINT32_LE.get(buf, off + 12),
			bitsPerSample: require_index.UINT16_LE.get(buf, off + 16),
			channel: require_index.UINT16_LE.get(buf, off + 18),
			sampleRate: require_index.UINT32_LE.get(buf, off + 20)
		};
	}
};
/**
* APE Tag Header/Footer Version 2.0
* TAG: describes all the properties of the file [optional]
*/
var TagFooter = {
	len: 32,
	get: (buf, off) => {
		return {
			ID: new require_index.StringType(8, "ascii").get(buf, off),
			version: require_index.UINT32_LE.get(buf, off + 8),
			size: require_index.UINT32_LE.get(buf, off + 12),
			fields: require_index.UINT32_LE.get(buf, off + 16),
			flags: parseTagFlags(require_index.UINT32_LE.get(buf, off + 20))
		};
	}
};
/**
* APE Tag v2.0 Item Header
*/
var TagItemHeader = {
	len: 8,
	get: (buf, off) => {
		return {
			size: require_index.UINT32_LE.get(buf, off),
			flags: parseTagFlags(require_index.UINT32_LE.get(buf, off + 4))
		};
	}
};
function parseTagFlags(flags) {
	return {
		containsHeader: isBitSet(flags, 31),
		containsFooter: isBitSet(flags, 30),
		isHeader: isBitSet(flags, 29),
		readOnly: isBitSet(flags, 0),
		dataType: (flags & 6) >> 1
	};
}
/**
* @param num {number}
* @param bit 0 is least significant bit (LSB)
* @return {boolean} true if bit is 1; otherwise false
*/
function isBitSet(num, bit) {
	return (num & 1 << bit) !== 0;
}
// node_modules/music-metadata/lib/apev2/APEv2Parser.js
var APEv2Parser_exports = /* @__PURE__ */ require_rolldown_runtime.__exportAll({
	APEv2Parser: () => APEv2Parser,
	APEv2TagParser: () => APEv2TagParser
});
var tagFormat = "APEv2";
var ApeContentError = class extends require_index.makeUnexpectedFileContentError("APEv2") {};
function tryParseApeHeader(metadata, tokenizer, options) {
	return new APEv2Parser(metadata, tokenizer, options).tryParseApeHeader();
}
var APEv2Parser = class APEv2Parser extends require_BasicParser.BasicParser {
	/**
	* Calculate the media file duration
	* @param ah ApeHeader
	* @return {number} duration in seconds
	*/
	static calculateDuration(ah) {
		let duration = ah.totalFrames > 1 ? ah.blocksPerFrame * (ah.totalFrames - 1) : 0;
		duration += ah.finalFrameBlocks;
		return duration / ah.sampleRate;
	}
	static parseTagFooter(metadata, buffer, options) {
		const footer = TagFooter.get(buffer, buffer.length - TagFooter.len);
		if (footer.ID !== "APETAGEX") throw new ApeContentError("Unexpected APEv2 Footer ID preamble value");
		return new APEv2Parser(metadata, fromBuffer(buffer, require_index.getTokenizerOptions(options)), options).parseTags(footer);
	}
	ape = {};
	/**
	* Parse APEv1 / APEv2 header if header signature found
	*/
	async tryParseApeHeader() {
		if (this.tokenizer.fileInfo.size && this.tokenizer.fileInfo.size - this.tokenizer.position < TagFooter.len) return;
		const footer = await this.tokenizer.peekToken(TagFooter);
		if (footer.ID === "APETAGEX") {
			await this.tokenizer.ignore(TagFooter.len);
			return this.parseTags(footer);
		}
		if (this.tokenizer.fileInfo.size) {
			const remaining = this.tokenizer.fileInfo.size - this.tokenizer.position;
			const buffer = await this.readTagValue(remaining);
			return APEv2Parser.parseTagFooter(this.metadata, buffer, this.options);
		}
	}
	async parse() {
		const descriptor = await this.tokenizer.readToken(DescriptorParser);
		if (descriptor.ID !== "MAC ") throw new ApeContentError("Unexpected descriptor ID");
		this.ape.descriptor = descriptor;
		const lenExp = descriptor.descriptorBytes - DescriptorParser.len;
		const header = await (lenExp > 0 ? this.parseDescriptorExpansion(lenExp) : this.parseHeader());
		this.metadata.setAudioOnly();
		await this.tokenizer.ignore(header.forwardBytes);
		return this.tryParseApeHeader();
	}
	async parseTags(footer) {
		if (footer.fields > require_index.getMaxMetadataEntries(this.options)) throw new ApeContentError(`Tag item count ${footer.fields} exceeds entry limit ${require_index.getMaxMetadataEntries(this.options)}`);
		const keyBuffer = /* @__PURE__ */ new Uint8Array(256);
		let bytesRemaining = footer.size - TagFooter.len;
		for (let i = 0; i < footer.fields; i++) {
			if (bytesRemaining < TagItemHeader.len) {
				this.metadata.addWarning(`APEv2 Tag-header: ${footer.fields - i} items remaining, but no more tag data to read.`);
				break;
			}
			const tagItemHeader = await this.tokenizer.readToken(TagItemHeader);
			bytesRemaining -= TagItemHeader.len;
			if (tagItemHeader.size >= bytesRemaining) throw new ApeContentError(`Invalid tag item size: ${tagItemHeader.size}`);
			const keyBytes = await this.tokenizer.peekBuffer(keyBuffer, {
				length: Math.min(keyBuffer.length, bytesRemaining - tagItemHeader.size),
				mayBeLess: true
			});
			let zero = keyBuffer.subarray(0, keyBytes).indexOf(0);
			if (zero === -1) throw new ApeContentError("Unterminated tag item key");
			const key = await this.tokenizer.readToken(new require_index.StringType(zero, "ascii"));
			await this.tokenizer.ignore(1);
			bytesRemaining -= key.length + 1;
			if (this.tokenizer.fileInfo.size !== void 0 && tagItemHeader.size > this.tokenizer.fileInfo.size - this.tokenizer.position) throw new ApeContentError(`Invalid tag item size: ${tagItemHeader.size}`);
			bytesRemaining -= tagItemHeader.size;
			switch (tagItemHeader.flags.dataType) {
				case DataType.text_utf8: {
					const value = require_index.textDecode(await this.readTagValue(tagItemHeader.size), "utf-8");
					let valueCount = 1;
					for (let offset = value.indexOf("\0"); offset >= 0; offset = value.indexOf("\0", offset + 1)) ++valueCount;
					if (valueCount > require_index.getMaxMetadataEntries(this.options)) throw new ApeContentError(`Text value count ${valueCount} exceeds entry limit ${require_index.getMaxMetadataEntries(this.options)}`);
					const values = value.split(/\x00/g);
					await Promise.all(values.map((val) => this.metadata.addTag(tagFormat, key, val)));
					break;
				}
				case DataType.binary:
					if (this.options.skipCovers) await this.tokenizer.ignore(tagItemHeader.size);
					else {
						const picData = await this.readTagValue(tagItemHeader.size);
						zero = require_index.findZero(picData);
						const description = require_index.textDecode(picData.subarray(0, zero), "utf-8");
						const data = picData.subarray(zero + 1);
						await this.metadata.addTag(tagFormat, key, {
							description,
							data
						});
					}
					break;
				case DataType.external_info:
					await this.tokenizer.ignore(tagItemHeader.size);
					break;
				case DataType.reserved:
					this.metadata.addWarning(`APEv2 header declares a reserved datatype for "${key}"`);
					await this.tokenizer.ignore(tagItemHeader.size);
			}
		}
	}
	async readTagValue(size) {
		return require_index.readBuffer(this.tokenizer, size, this.options, void 0, (message) => new ApeContentError(message));
	}
	async parseDescriptorExpansion(lenExp) {
		await this.tokenizer.ignore(lenExp);
		return this.parseHeader();
	}
	async parseHeader() {
		const header = await this.tokenizer.readToken(Header);
		this.metadata.setFormat("lossless", true);
		this.metadata.setFormat("container", "Monkey's Audio");
		this.metadata.setFormat("codec", "Monkey's Audio");
		this.metadata.setFormat("bitsPerSample", header.bitsPerSample);
		this.metadata.setFormat("sampleRate", header.sampleRate);
		this.metadata.setFormat("numberOfChannels", header.channel);
		this.metadata.setFormat("duration", APEv2Parser.calculateDuration(header));
		if (!this.ape.descriptor) throw new ApeContentError("Missing APE descriptor");
		return { forwardBytes: this.ape.descriptor.seekTableBytes + this.ape.descriptor.headerDataBytes + this.ape.descriptor.apeFrameDataBytes + this.ape.descriptor.terminatingDataBytes };
	}
};
var APEv2TagParser = class extends APEv2Parser {
	async parse() {
		const header = await this.tokenizer.readToken(TagFooter);
		if (header.ID !== "APETAGEX" || header.version !== 2e3 || !header.flags.isHeader || header.size < TagFooter.len) throw new ApeContentError("Invalid leading APEv2 tag header");
		const itemsEnd = this.tokenizer.position + header.size - TagFooter.len;
		const fileSize = this.tokenizer.fileInfo.size;
		if (fileSize !== void 0 && itemsEnd > fileSize) throw new ApeContentError("Leading APEv2 tag exceeds file size");
		await this.parseTags(header);
		const padding = itemsEnd - this.tokenizer.position;
		if (padding > 0 && await this.tokenizer.ignore(padding) !== padding) throw new ApeContentError("Truncated leading APEv2 tag");
		const footerBytes = new Uint8Array(TagFooter.len);
		if (await this.tokenizer.peekBuffer(footerBytes, { mayBeLess: true }) === TagFooter.len) {
			const footer = TagFooter.get(footerBytes, 0);
			if (footer.ID === header.ID && !footer.flags.isHeader && footer.version === header.version && footer.size === header.size && footer.fields === header.fields) await this.tokenizer.ignore(TagFooter.len);
		}
	}
};
Object.defineProperty(exports, "APEv2Parser", {
	enumerable: true,
	get: function() {
		return APEv2Parser;
	}
});
Object.defineProperty(exports, "APEv2Parser_exports", {
	enumerable: true,
	get: function() {
		return APEv2Parser_exports;
	}
});
Object.defineProperty(exports, "FourCcToken", {
	enumerable: true,
	get: function() {
		return FourCcToken;
	}
});
Object.defineProperty(exports, "TagFooter", {
	enumerable: true,
	get: function() {
		return TagFooter;
	}
});
Object.defineProperty(exports, "tryParseApeHeader", {
	enumerable: true,
	get: function() {
		return tryParseApeHeader;
	}
});
