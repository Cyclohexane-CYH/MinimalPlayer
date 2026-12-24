const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_FrameParser = require("./FrameParser-DOgtYBV-.js");
// node_modules/music-metadata/lib/common/Inflate.js
/** The highest compression ratio of deflate */
var maxRatio = 1032;
var limitExceeded = "decompressed data exceeds allocation limit";
/**
* Decompress zlib data (RFC 1950).
* @param data Compressed data
* @param budget Number of bytes which may be decompressed, which is reduced by what is decompressed
* @throws Error when the data is invalid or exceeds the limit, or when the runtime has no `DecompressionStream`
*/
async function inflate(data, budget) {
	if (typeof DecompressionStream === "undefined") throw new Error("this runtime cannot decompress");
	if (budget.left <= 0) throw new Error(limitExceeded);
	const reader = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
	const chunks = [];
	let length = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.length;
			if (length > budget.left) {
				await reader.cancel();
				throw new Error(limitExceeded);
			}
			chunks.push(value);
		}
	} catch (error) {
		budget.left -= data.length * maxRatio;
		throw error;
	}
	budget.left -= length;
	const result = new Uint8Array(length);
	let offset = 0;
	for (const chunk of chunks) {
		result.set(chunk, offset);
		offset += chunk.length;
	}
	return result;
}
// node_modules/music-metadata/lib/id3v2/ChainedTags.js
/** The fields of a frame value which tell frames with the same ID apart */
var identifiers = {
	APIC: ["type", "description"],
	CHAP: ["label"],
	COMM: ["language", "descriptor"],
	CTOC: ["label"],
	GEOB: ["description"],
	POPM: ["email"],
	PRIV: ["owner_identifier"],
	SYLT: ["language", "descriptor"],
	TXXX: ["description"],
	UFID: ["owner_identifier"],
	USLT: ["language", "descriptor"],
	WXXX: ["description"],
	COM: ["language", "descriptor"],
	PIC: ["type", "description"],
	TXX: ["description"],
	ULT: ["language", "descriptor"],
	WXX: ["description"]
};
/** Frames which can repeat, of which the reader does not decode what tells them apart: all are kept */
var repeatable = /* @__PURE__ */ new Set([
	"AENC",
	"COMR",
	"ENCR",
	"EQU2",
	"GRID",
	"LINK",
	"RVA2",
	"SIGN",
	"USER"
]);
/** @returns What identifies the frame in its tag, undefined if that is not known */
function frameKey({ id, value, skipped }) {
	if (skipped || repeatable.has(id)) return;
	if (!Object.hasOwn(identifiers, id)) return id;
	if (typeof value !== "object" || value === null || Array.isArray(value)) return;
	const fields = value;
	const values = identifiers[id].map((name) => {
		const field = String(fields[name] ?? "");
		return name === "description" || name === "descriptor" ? field.toLowerCase() : field;
	});
	return JSON.stringify([id, ...values]);
}
/** Whether a frame holds only empty text, an empty URL, or no credits or synchronised lyrics */
function isEmpty({ id, value }) {
	let text = value;
	if (typeof value === "object" && value !== null) {
		if ([
			"IPL",
			"IPLS",
			"TIPL",
			"TMCL"
		].includes(id)) return Object.keys(value).length === 0;
		if ("syncText" in value) text = value.syncText;
		else if ("text" in value) text = value.text;
		else if ("url" in value) text = value.url;
	}
	return text === "" || Array.isArray(text) && text.every((item) => item === "");
}
/**
* Merge the frames of successive tags of the same version: a frame of a later tag replaces
* the same frame of the earlier tags, unless it is empty.
*/
function mergeChainedTags(tags) {
	if (tags.length === 1) return tags[0];
	const keys = tags.map((frames) => frames.map(frameKey));
	const selected = /* @__PURE__ */ new Map();
	tags.forEach((frames, tag) => {
		frames.forEach((frame, index) => {
			const key = keys[tag][index];
			if (key !== void 0) {
				const empty = isEmpty(frame);
				if (!empty || !selected.has(key)) selected.set(key, {
					tag,
					empty
				});
			}
		});
	});
	const year = selected.get("TYER");
	return tags.flatMap((frames, tag) => frames.filter((_frame, index) => {
		const key = keys[tag][index];
		if ((key === "TDAT" || key === "TIME") && year && !year.empty && tag < year.tag) return false;
		return key === void 0 || selected.get(key)?.tag === tag;
	}));
}
// node_modules/music-metadata/lib/id3v2/ID3v2Parser.js
var ID3v2Parser = class ID3v2Parser extends require_BasicParser.BasicParser {
	static removeUnsyncBytes = require_FrameParser.removeUnsyncBytes;
	static readFrameData(uint8Array, frameHeader, majorVer, includeCovers, warningCollector, maxEntries, id3v23Separator) {
		const frameParser = new require_FrameParser.FrameParser(majorVer, warningCollector, maxEntries, id3v23Separator);
		switch (majorVer) {
			case 2: return frameParser.readData(uint8Array, frameHeader.id, includeCovers);
			case 3:
			case 4: return frameParser.readData(uint8Array, frameHeader.id, includeCovers);
			default: throw makeUnexpectedMajorVersionError(majorVer);
		}
	}
	/**
	* Create a combined tag key, of tag & description
	* @param tag e.g.: COM
	* @param description e.g. iTunPGAP
	* @returns string e.g. COM:iTunPGAP
	*/
	static makeDescriptionTagName(tag, description) {
		return tag + (description ? `:${description}` : "");
	}
	id3Header;
	headerType;
	/** The frames of the tags which are read, by major version */
	tags = /* @__PURE__ */ new Map();
	/** Entries held by the tags which are read: successive tags are kept until they are merged */
	entryCount = 0;
	/** Major version of the last tag which has chapters */
	chapterMajor;
	async parse() {
		await this.readTag();
		await this.addTags();
	}
	/**
	* Read a tag, without adding it to the metadata.
	* Of successive tags of the same version, the frames of the last tag replace those of the earlier ones.
	*/
	async readTag() {
		const id3Header = await this.tokenizer.readToken(require_index.ID3v2Header);
		if (id3Header.fileIdentifier !== "ID3") throw new require_FrameParser.Id3v2ContentError("expected ID3-header file-identifier 'ID3' was not found");
		const fileSize = this.tokenizer.fileInfo.size;
		if (fileSize !== void 0) {
			const remainingBytes = fileSize - this.tokenizer.position;
			if (id3Header.size > remainingBytes) throw new require_FrameParser.Id3v2ContentError(`ID3v2 tag size ${id3Header.size} exceeds remaining file size ${remainingBytes}`);
		}
		this.id3Header = id3Header;
		const { major } = id3Header.version;
		const tags = await this.parseId3Data(id3Header.size);
		if (tags.some(({ id }) => id === "CHAP")) this.chapterMajor = major;
		const earlier = this.tags.get(major);
		if (earlier) earlier.push(tags);
		else this.tags.set(major, [tags]);
		if (id3Header.version.major === 4 && id3Header.flags.footer) await this.tokenizer.ignore(10);
	}
	/** Add the tags which are read to the metadata */
	async addTags() {
		for (const [major, chain] of this.tags) {
			const tags = mergeChainedTags(chain);
			this.headerType = `ID3v2.${major}`;
			await this.addFrames(tags);
			if (major === 3) await this.mapRecordingDate(tags);
			const releaseDate = tags.findLast((tag) => tag.id === "TDRL")?.value;
			if (Array.isArray(releaseDate) && releaseDate.at(-1)) await this.metadata.postMap(this.headerType, {
				id: "releaseDate",
				value: releaseDate.at(-1)
			});
			if (major === this.chapterMajor) this.metadata.setFormat("chapters", this.mapId3v2Chapters(this.metadata.native[this.headerType]));
		}
		this.tags.clear();
	}
	static getExtendedHeaderSize(data, major) {
		if (data.length < require_index.UINT32_BE.len) throw new require_FrameParser.Id3v2ContentError("ID3v2 extended header size field exceeds tag boundary");
		const extendedHeaderSize = major === 4 ? require_index.UINT32SYNCSAFE.get(data, 0) : require_index.UINT32_BE.get(data, 0) + 4;
		if (extendedHeaderSize < (major === 4 ? 6 : 10) || extendedHeaderSize > data.length) throw new require_FrameParser.Id3v2ContentError(`Invalid ID3v2 extended header size: ${extendedHeaderSize}`);
		return extendedHeaderSize;
	}
	async parseId3Data(dataLen) {
		const uint8Array = await require_index.readBuffer(this.tokenizer, dataLen, this.options, void 0, (message) => new require_FrameParser.Id3v2ContentError(message));
		return this.parseMetadata(uint8Array);
	}
	async addFrames(tags) {
		for (const tag of tags) switch (tag.id) {
			case "TXX":
			case "TXXX":
				if (tag.value) await this.handleTag(tag, tag.value.text, () => tag.value.description);
				break;
			default: await (Array.isArray(tag.value) ? Promise.all(tag.value.map((value) => this.addTag(tag.id, value))) : this.addTag(tag.id, tag.value));
		}
	}
	async mapRecordingDate(tags) {
		const text = (id) => tags.findLast((tag) => tag.id === id && tag.value.at(-1))?.value?.at(-1);
		const discogs = tags.findLast((tag) => tag.id === "TXXX" && tag.value.description.toUpperCase() === "DISCOGS_RELEASED" && tag.value.text.at(-1));
		const explicit = text("TDRC") ?? text("TDRV") ?? discogs?.value?.text.at(-1);
		if (explicit) {
			await this.metadata.postMap(this.headerType, {
				id: "date",
				value: explicit
			});
			return;
		}
		const year = text("TYER");
		if (!year || !/^\d{4}$/.test(year)) return;
		let date = year;
		const dayMonth = text("TDAT");
		if (dayMonth && /^\d{4}$/.test(dayMonth)) {
			const day = Number(dayMonth.slice(0, 2));
			const month = Number(dayMonth.slice(2));
			const y = Number(year);
			const daysInMonth = [
				31,
				y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28,
				31,
				30,
				31,
				30,
				31,
				31,
				30,
				31,
				30,
				31
			];
			if (day >= 1 && day <= daysInMonth[month - 1]) {
				date += `-${dayMonth.slice(2)}-${dayMonth.slice(0, 2)}`;
				const time = text("TIME");
				if (time && /^([01]\d|2[0-3])[0-5]\d$/.test(time)) date += `T${time.slice(0, 2)}:${time.slice(2)}`;
			}
		}
		await this.metadata.postMap(this.headerType, {
			id: "date",
			value: date
		});
	}
	async handleTag(tag, values, descriptor, resolveValue = (value) => value) {
		await Promise.all(values.map((value) => this.addTag(ID3v2Parser.makeDescriptionTagName(tag.id, descriptor(value)), resolveValue(value))));
	}
	async addTag(id, value) {
		await this.metadata.addTag(this.headerType, id, value);
	}
	static *frames(data, header, warnings, maxEntries) {
		if (header.flags.unsynchronisation && header.version.major < 4) data = ID3v2Parser.removeUnsyncBytes(data);
		if (header.flags.isExtendedHeader) data = data.subarray(ID3v2Parser.getExtendedHeaderSize(data, header.version.major));
		const frameLengthResolver = new require_FrameParser.Id3v24FrameLengthResolver(data, maxEntries);
		let offset = 0;
		let frameCount = 0;
		while (true) {
			if (offset === data.length) break;
			if (data[offset] === 0) {
				if (data.subarray(offset).some((byte) => byte !== 0)) warnings.addWarning("Non-zero bytes found in ID3v2 padding");
				break;
			}
			const frameHeaderLength = require_FrameParser.getFrameHeaderLength(header.version.major);
			if (offset + frameHeaderLength > data.length) {
				warnings.addWarning("Illegal ID3v2 tag length");
				break;
			}
			const frameHeaderBytes = data.subarray(offset, offset + frameHeaderLength);
			offset += frameHeaderLength;
			const frameHeader = require_FrameParser.readFrameHeader(frameHeaderBytes, header.version.major, warnings);
			if (header.version.major === 4) {
				const frameLength = frameLengthResolver.getFrameLength(offset, frameHeaderBytes, frameHeader.length);
				if (frameLength !== frameHeader.length) {
					warnings.addWarning(`ID3v2.4 frame ${frameHeader.id} size is not a synchsafe integer, read it as a plain 32-bit integer`, "plain-frame-length");
					frameHeader.length = frameLength;
				}
			}
			if (++frameCount > maxEntries) throw new require_FrameParser.Id3v2LimitError("Frame count exceeds entry limit");
			const frameDataBytes = data.subarray(offset, offset + frameHeader.length);
			offset += frameHeader.length;
			yield {
				frameHeader,
				frameDataBytes
			};
		}
	}
	/**
	* Get the body of a frame, as it is without its format flags
	* @param budget Number of bytes which may still be decompressed
	* @returns The body, or undefined, with a warning, when it cannot be read
	*/
	async decodeFrame(data, { id, flags }, budget) {
		if (flags?.format.encryption) {
			this.metadata.addWarning(`Encrypted ID3v2 frame ${id} skipped`);
			return;
		}
		const body = require_FrameParser.stripFrameInfo(data, flags, this.id3Header.version.major);
		if (!flags?.format.compression) return body;
		if (id === "APIC" && this.options.skipCovers) return;
		try {
			return await inflate(body, budget);
		} catch (error) {
			this.metadata.addWarning(`Compressed ID3v2 frame ${id} skipped: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	async parseMetadata(data) {
		const tags = [];
		const inflateBudget = { left: require_index.getMaxMemoryAllocation(this.options) };
		for (const { frameHeader, frameDataBytes } of ID3v2Parser.frames(data, this.id3Header, this.metadata, require_index.getMaxMetadataEntries(this.options))) {
			let body = frameDataBytes;
			if (hasFormatFlags(frameHeader)) {
				body = await this.decodeFrame(frameDataBytes, frameHeader, inflateBudget);
				if (!body) continue;
			}
			const values = ID3v2Parser.readFrameData(body, frameHeader, this.id3Header.version.major, !this.options.skipCovers, this.metadata, require_index.getMaxMetadataEntries(this.options), this.options.id3v23Separator);
			if (values) {
				this.entryCount += require_index.countMetadataEntries(values);
				if (this.entryCount > require_index.getMaxTotalEntries(this.options)) throw new require_FrameParser.Id3v2LimitError("Total frame value count exceeds limit");
				tags.push({
					id: frameHeader.id,
					value: values
				});
			}
		}
		return tags;
	}
	/**
	* Convert parsed ID3v2 chapter frames (CHAP / CTOC) to common chapter metadata.
	*
	* This function expects the `native` tags already to contain parsed `CHAP` and `CTOC` frame values,
	* as produced by `FrameParser.readData`.
	*/
	mapId3v2Chapters(id3Tags) {
		if (!id3Tags) return;
		const chapFrames = id3Tags.filter((t) => t.id === "CHAP").map((t) => t.value);
		if (!chapFrames.length) return;
		const topLevelToc = id3Tags.filter((t) => t.id === "CTOC").map((t) => t.value).find((t) => t.flags.topLevel);
		const chapterById = /* @__PURE__ */ new Map();
		for (const chap of chapFrames) chapterById.set(chap.label, chap);
		const orderedIds = topLevelToc?.childElementIds;
		const chapters = [];
		const maxChapterCount = require_index.getMaxChapterCount(this.options);
		const source = orderedIds ?? [...chapterById.keys()].sort((left, right) => (chapterById.get(left)?.info.startTime ?? 0) - (chapterById.get(right)?.info.startTime ?? 0));
		for (const id of source) {
			const chap = chapterById.get(id);
			if (!chap) continue;
			const frames = chap.frames;
			const title = frames.get("TIT2") ?? "";
			if (chapters.length >= maxChapterCount) {
				this.metadata.addWarning(`Chapter count exceeds the ${maxChapterCount} chapter limit`);
				break;
			}
			chapters.push({
				id,
				title,
				url: frames.get("WXXX"),
				start: chap.info.startTime / 1e3,
				end: chap.info.endTime / 1e3,
				image: frames.get("APIC")
			});
		}
		return chapters.length ? chapters : void 0;
	}
};
/** Whether the body of a frame is to be decoded. Checked for each frame: allocate nothing. */
function hasFormatFlags({ flags }) {
	const format = flags?.format;
	return format !== void 0 && (format.grouping_identity || format.compression || format.encryption || format.unsynchronisation || format.data_length_indicator);
}
function makeUnexpectedMajorVersionError(majorVer) {
	throw new require_FrameParser.Id3v2ContentError(`Unexpected majorVer: ${majorVer}`);
}
exports.ID3v2Parser = ID3v2Parser;
