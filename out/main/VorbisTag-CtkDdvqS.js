const require_index = require("./index.js");
// node_modules/music-metadata/lib/tokens/flac.js
/**
* FLAC supports up to 128 kinds of metadata blocks; currently the following are defined:
* Ref: https://xiph.org/flac/format.html#metadata_block
*/
var BlockType = {
	STREAMINFO: 0,
	PADDING: 1,
	APPLICATION: 2,
	SEEKTABLE: 3,
	VORBIS_COMMENT: 4,
	CUESHEET: 5,
	PICTURE: 6
};
function ensureAvailable(buffer, offset, length, createError) {
	if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > buffer.length) throw createError(`Cannot read ${length} byte(s) at offset ${offset} from a ${buffer.length}-byte buffer`);
}
var MAX_BLOCK_LENGTH = 0xffffff;
/**
* FLAC METADATA_BLOCK_HEADER.
* Ref: https://xiph.org/flac/format.html#metadata_block
*/
var BlockHeader = {
	len: 4,
	get(buffer, offset) {
		ensureAvailable(buffer, offset, BlockHeader.len, (message) => new RangeError(message));
		return {
			lastBlock: (buffer[offset] & 128) !== 0,
			type: buffer[offset] & 127,
			length: require_index.UINT24_BE.get(buffer, offset + 1)
		};
	},
	put(buffer, offset, value) {
		ensureAvailable(buffer, offset, BlockHeader.len, (message) => new RangeError(message));
		if (!Number.isSafeInteger(value.length) || value.length < 0 || value.length > MAX_BLOCK_LENGTH) throw new RangeError(`FLAC metadata block length must be between 0 and ${MAX_BLOCK_LENGTH}, got ${value.length}`);
		if (!Number.isSafeInteger(value.type) || value.type < 0 || value.type > 126) throw new RangeError(`FLAC metadata block type must be between 0 and 126, got ${value.type}`);
		buffer[offset] = (value.lastBlock ? 128 : 0) | value.type;
		return require_index.UINT24_BE.put(buffer, offset + 1, value.length);
	}
};
/**
* Decode a FLAC PICTURE block body.
*
* The decoder validates every length before reading, so a forged length cannot
* make it read outside the supplied buffer. It does not impose a policy limit
* on the picture data itself; callers should bound the block before calling it.
*/
function decodePicture(buffer, offset = 0, options = {}) {
	const createError = options.createError ?? ((message) => new RangeError(message));
	ensureAvailable(buffer, offset, 32, createError);
	let cursor = offset;
	const typeId = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	const formatLength = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	ensureAvailable(buffer, cursor, formatLength, createError);
	const format = require_index.textDecode(buffer.subarray(cursor, cursor + formatLength), "utf-8");
	cursor += formatLength;
	ensureAvailable(buffer, cursor, 4, createError);
	const descriptionLength = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	ensureAvailable(buffer, cursor, descriptionLength, createError);
	const description = require_index.textDecode(buffer.subarray(cursor, cursor + descriptionLength), "utf-8");
	cursor += descriptionLength;
	ensureAvailable(buffer, cursor, 20, createError);
	const width = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	const height = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	const colourDepth = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	const colours = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	const dataLength = require_index.UINT32_BE.get(buffer, cursor);
	cursor += 4;
	ensureAvailable(buffer, cursor, dataLength, createError);
	const data = options.shareData ? buffer.subarray(cursor, cursor + dataLength) : new Uint8Array(buffer.subarray(cursor, cursor + dataLength));
	cursor += dataLength;
	if (options.requireExactData && cursor !== buffer.length) throw createError(`FLAC PICTURE has ${buffer.length - cursor} trailing byte(s)`);
	return {
		typeId,
		type: require_index.attachedPictureType(typeId),
		format,
		description,
		width,
		height,
		colour_depth: colourDepth,
		indexed_color: colours,
		colourDepth,
		colours,
		data
	};
}
// node_modules/music-metadata/lib/common/Base64.js
/**
* Decode a base64 string into a Uint8Array.
*
* Uses native byte decoding in Node.js, with `atob` as the browser fallback.
* Malformed input follows the native decoder's behavior; no recovery is attempted.
*/
function decodeBase64(value) {
	if (typeof Buffer !== "undefined") {
		const decoded = Buffer.from(value, "base64");
		return new Uint8Array(decoded.buffer, decoded.byteOffset, decoded.byteLength);
	}
	const binary = atob(value.replace(/\s/g, ""));
	const result = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
	return result;
}
// node_modules/music-metadata/lib/ogg/vorbis/Vorbis.js
/**
* Parse the METADATA_BLOCK_PICTURE
* Ref: https://wiki.xiph.org/VorbisComment#METADATA_BLOCK_PICTURE
* Ref: https://xiph.org/flac/format.html#metadata_block_picture
*/
var VorbisPictureToken = class VorbisPictureToken {
	options;
	static fromBase64(base64str) {
		return VorbisPictureToken.fromBuffer(decodeBase64(base64str));
	}
	static fromBuffer(buffer) {
		return new VorbisPictureToken(buffer.length).get(buffer, 0);
	}
	len;
	constructor(len, options = {}) {
		this.options = options;
		this.len = len;
	}
	get(buffer, offset) {
		const picture = decodePicture(buffer.subarray(offset, offset + this.len), 0, {
			...this.options,
			shareData: true
		});
		return {
			...picture,
			type: picture.type ?? "Other"
		};
	}
};
/**
* Comment header decoder
* Ref: https://xiph.org/vorbis/doc/Vorbis_I_spec.html#x1-620004.2.1
*/
var CommonHeader = {
	len: 7,
	get: (buf, off) => {
		return {
			packetType: require_index.UINT8.get(buf, off),
			vorbis: new require_index.StringType(6, "ascii").get(buf, off + 1)
		};
	}
};
/**
* Identification header decoder
* Ref: https://xiph.org/vorbis/doc/Vorbis_I_spec.html#x1-630004.2.2
*/
var IdentificationHeader = {
	len: 23,
	get: (uint8Array, off) => {
		return {
			version: require_index.UINT32_LE.get(uint8Array, off + 0),
			channelMode: require_index.UINT8.get(uint8Array, off + 4),
			sampleRate: require_index.UINT32_LE.get(uint8Array, off + 5),
			bitrateMax: require_index.INT32_LE.get(uint8Array, off + 9),
			bitrateNominal: require_index.INT32_LE.get(uint8Array, off + 13),
			bitrateMin: require_index.INT32_LE.get(uint8Array, off + 17)
		};
	}
};
// node_modules/music-metadata/lib/ogg/vorbis/VorbisChapters.js
/** Matches the number and the property of a chapter comment, e.g. `CHAPTER001NAME` */
var chapterKey = /^CHAPTER(\d{2,})(NAME|URL)?$/i;
/** @return Time in seconds, or undefined if it is not formatted as `HH:MM:SS.mmm` */
function parseTime(value) {
	const match = /^(\d{1,6}):([0-5]?\d):([0-5]?\d)(?:\.(\d+))?$/.exec(value.trim());
	if (!match) return;
	const [, hours, minutes, seconds, fraction = "0"] = match;
	return Number(`${Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)}.${fraction}`);
}
/**
* Convert the chapter comments, which are in the native Vorbis tags, to common chapters.
* Call it when the duration is determined: the comments hold no ends, so a chapter ends
* where the next one starts, and the last one with the audio.
* Ref: https://wiki.xiph.org/Chapter_Extension
*/
function mapVorbisChapters(metadata, options) {
	const entries = /* @__PURE__ */ new Map();
	for (const { id, value } of metadata.native.vorbis ?? []) {
		const match = chapterKey.exec(id);
		if (!match || typeof value !== "string") continue;
		const number = Number(match[1]);
		const entry = entries.get(number) ?? {};
		entries.set(number, entry);
		entry[match[2]?.toLowerCase() ?? "time"] = value;
	}
	let chapters = [];
	for (const [number, { time, name, url }] of entries) {
		const start = time === void 0 ? void 0 : parseTime(time);
		if (start === void 0) {
			metadata.addWarning(`Vorbis chapter ${number} has no valid start time`);
			continue;
		}
		chapters.push({
			title: name ?? "",
			start,
			...url ? { url: {
				url,
				description: ""
			} } : {}
		});
	}
	if (chapters.length === 0) return;
	chapters.sort((left, right) => left.start - right.start);
	chapters.forEach((chapter, index) => {
		const end = index + 1 < chapters.length ? chapters[index + 1].start : metadata.format.duration;
		if (end !== void 0 && end > chapter.start) chapter.end = end;
	});
	const maxChapterCount = require_index.getMaxChapterCount(options);
	if (chapters.length > maxChapterCount) {
		metadata.addWarning(`Chapter count exceeds the ${maxChapterCount} chapter limit`);
		chapters = chapters.slice(0, maxChapterCount);
	}
	metadata.setFormat("chapters", chapters);
}
function validateMaxComments(maxComments) {
	if (maxComments !== Number.POSITIVE_INFINITY && (!Number.isSafeInteger(maxComments) || maxComments < 0)) throw new RangeError("maxComments must be a non-negative safe integer or Infinity");
}
var VorbisCommentError$1 = class extends Error {
	constructor(message) {
		super(message);
		this.name = "VorbisCommentError";
	}
};
/**
* Low-level Vorbis Comment reader.
*
* The decoder preserves the original key spelling, order and duplicates. It
* leaves packet framing, tag normalization and metadata policy to callers.
*/
var VorbisDecoder$1 = class {
	data;
	offset;
	createError;
	maxComments;
	constructor(data, offset = 0, options = {}) {
		if (!Number.isSafeInteger(offset) || offset < 0 || offset > data.length) throw new RangeError(`Invalid Vorbis Comment offset ${offset} for a ${data.length}-byte buffer`);
		this.data = data;
		this.offset = offset;
		this.createError = options.createError ?? ((message) => new VorbisCommentError$1(message));
		this.maxComments = options.maxComments ?? 1e5;
		validateMaxComments(this.maxComments);
	}
	get remaining() {
		return this.data.length - this.offset;
	}
	readInt32() {
		if (this.remaining < 4) throw this.createError("Truncated Vorbis comment length");
		const value = require_index.UINT32_LE.get(this.data, this.offset);
		this.offset += 4;
		return value;
	}
	readStringUtf8() {
		const length = this.readInt32();
		if (length > this.remaining) throw this.createError(`Vorbis comment length ${length} exceeds remaining data ${this.remaining}`);
		const value = require_index.textDecode(this.data.subarray(this.offset, this.offset + length), "utf-8");
		this.offset += length;
		return value;
	}
	/**
	* Decode the shared structure, leaving packet framing and metadata policy to
	* callers. Iterating the returned comments consumes the underlying buffer.
	*/
	parseCommentList(createCountError = this.createError, maxComments = this.maxComments) {
		validateMaxComments(maxComments);
		const vendor = this.readStringUtf8();
		const count = this.readInt32();
		if (count > Math.floor(this.remaining / 4)) throw createCountError(`Vorbis comment count ${count} exceeds remaining data`);
		if (count > maxComments) throw createCountError(`Vorbis comment count ${count} exceeds entry limit ${maxComments}`);
		return {
			vendor,
			comments: this.parseUserComments(count)
		};
	}
	parseUserComment() {
		const offset0 = this.offset;
		const value = this.readStringUtf8();
		const separator = value.indexOf("=");
		return {
			key: value.substring(0, separator),
			value: value.substring(separator + 1),
			len: this.offset - offset0
		};
	}
	*parseUserComments(count) {
		for (let index = 0; index < count; index++) yield this.parseUserComment();
	}
};
// node_modules/music-metadata/lib/ogg/vorbis/VorbisDecoder.js
var VorbisCommentError = class extends require_index.makeUnexpectedFileContentError("Vorbis") {};
/**
* Vorbis Comment decoder used by the reader.
*
* The shared decoder preserves the original key spelling; this boundary
* uppercases keys to keep `music-metadata`'s native-tag behavior unchanged.
*/
var VorbisDecoder = class extends VorbisDecoder$1 {
	constructor(data, offset = 0, options = {}) {
		super(data, offset, {
			createError: (message) => new VorbisCommentError(message),
			maxComments: options.maxComments ?? 1e5
		});
	}
	parseUserComment() {
		const tag = super.parseUserComment();
		return {
			...tag,
			key: tag.key.toUpperCase()
		};
	}
	parseCommentList(createCountError, maxComments) {
		return super.parseCommentList(createCountError, maxComments);
	}
};
// node_modules/music-metadata/lib/ogg/vorbis/VorbisTag.js
/**
* Add a Vorbis comment, read from Ogg or FLAC.
* A base64 picture is decoded, or skipped with a warning if it is malformed.
*/
async function addVorbisTag(metadata, options, id, value) {
	if (id === "METADATA_BLOCK_PICTURE" && typeof value === "string") {
		if (options.skipCovers) return;
		try {
			value = VorbisPictureToken.fromBase64(value);
		} catch (error) {
			if (typeof error === "object" && error !== null && "name" in error && error.name === "InvalidCharacterError") {
				metadata.addWarning("Invalid base64 in METADATA_BLOCK_PICTURE; picture skipped");
				return;
			}
			if (error instanceof RangeError) {
				metadata.addWarning(`Malformed METADATA_BLOCK_PICTURE; picture skipped: ${error.message}`);
				return;
			}
			throw error;
		}
	}
	await metadata.addTag("vorbis", id, value);
}
Object.defineProperty(exports, "BlockHeader", {
	enumerable: true,
	get: function() {
		return BlockHeader;
	}
});
Object.defineProperty(exports, "BlockType", {
	enumerable: true,
	get: function() {
		return BlockType;
	}
});
Object.defineProperty(exports, "CommonHeader", {
	enumerable: true,
	get: function() {
		return CommonHeader;
	}
});
Object.defineProperty(exports, "IdentificationHeader", {
	enumerable: true,
	get: function() {
		return IdentificationHeader;
	}
});
Object.defineProperty(exports, "VorbisDecoder", {
	enumerable: true,
	get: function() {
		return VorbisDecoder;
	}
});
Object.defineProperty(exports, "VorbisPictureToken", {
	enumerable: true,
	get: function() {
		return VorbisPictureToken;
	}
});
Object.defineProperty(exports, "addVorbisTag", {
	enumerable: true,
	get: function() {
		return addVorbisTag;
	}
});
Object.defineProperty(exports, "mapVorbisChapters", {
	enumerable: true,
	get: function() {
		return mapVorbisChapters;
	}
});
