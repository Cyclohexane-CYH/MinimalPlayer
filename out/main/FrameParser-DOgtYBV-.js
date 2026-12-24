const require_index = require("./index.js");
const require_ID3v1Parser = require("./ID3v1Parser-XIc3ltgy.js");
// node_modules/music-metadata/lib/id3v2/FrameHeader.js
/**
* Frame header length (bytes) depending on ID3v2 major version.
*/
function getFrameHeaderLength(majorVer) {
	switch (majorVer) {
		case 2: return 6;
		case 3:
		case 4: return 10;
		default: throw makeUnexpectedMajorVersionError$1(majorVer);
	}
}
function readFrameFlags(b, majorVer) {
	if (majorVer === 3) return {
		status: {
			tag_alter_preservation: require_index.getBit(b, 0, 7),
			file_alter_preservation: require_index.getBit(b, 0, 6),
			read_only: require_index.getBit(b, 0, 5)
		},
		format: {
			compression: require_index.getBit(b, 1, 7),
			encryption: require_index.getBit(b, 1, 6),
			grouping_identity: require_index.getBit(b, 1, 5),
			unsynchronisation: false,
			data_length_indicator: false
		}
	};
	return {
		status: {
			tag_alter_preservation: require_index.getBit(b, 0, 6),
			file_alter_preservation: require_index.getBit(b, 0, 5),
			read_only: require_index.getBit(b, 0, 4)
		},
		format: {
			grouping_identity: require_index.getBit(b, 1, 6),
			compression: require_index.getBit(b, 1, 3),
			encryption: require_index.getBit(b, 1, 2),
			unsynchronisation: require_index.getBit(b, 1, 1),
			data_length_indicator: require_index.getBit(b, 1, 0)
		}
	};
}
function removeUnsyncBytes(buffer) {
	let readI = 0;
	let writeI = 0;
	while (readI < buffer.length - 1) {
		if (readI !== writeI) buffer[writeI] = buffer[readI];
		readI += buffer[readI] === 255 && buffer[readI + 1] === 0 ? 2 : 1;
		writeI++;
	}
	if (readI < buffer.length) buffer[writeI++] = buffer[readI];
	return buffer.subarray(0, writeI);
}
/**
* Undo the unsynchronisation of a frame, and remove the fields which its format flags add before its body.
* A compressed body stays compressed.
* @param data Frame data, which is changed in place when it is unsynchronised
*/
function stripFrameInfo(data, flags, majorVer) {
	if (!flags) return data;
	const { format } = flags;
	if (format.unsynchronisation) data = removeUnsyncBytes(data);
	const hasLength = majorVer === 3 ? format.compression : format.data_length_indicator;
	return data.subarray((format.grouping_identity ? 1 : 0) + (format.encryption ? 1 : 0) + (hasLength ? 4 : 0));
}
/**
* Resolves the payload length of the frames of one ID3v2.4 tag.
*
* ID3v2.4 section 4 requires a synchsafe frame size, but iTunes and other writers store it as a plain
* 32-bit integer, like ID3v2.3. Both encodings give the same value below 128.
* Use the plain size when the synchsafe reading cannot be right: a size byte has its most significant bit set,
* or only the plain size is followed by a sequence of frames leading to the padding or the end of the tag.
* Payload bytes resembling a frame header at the synchsafe size are not sufficient to prefer that size.
*
* The number of offsets examined in a tag is limited in proportion to the number of frames the tag may hold.
* Beyond that limit a size is chosen by the frame following it only.
*/
var Id3v24FrameLengthResolver = class {
	data;
	paddingStart;
	/** Offsets in the frame data, and whether a frame sequence up to the end of the tag starts there */
	frameSequences = /* @__PURE__ */ new Map();
	/** Number of offsets left to examine in this tag while following frame sequences */
	examinationsLeft;
	/**
	* @param data - Frame data of the tag
	* @param maxFrames - Maximum number of frames the tag may hold
	*/
	constructor(data, maxFrames) {
		this.data = data;
		this.examinationsLeft = 4 * maxFrames;
	}
	/**
	* Get the payload length of an ID3v2.4 frame.
	*
	* @param offset - Offset of the frame payload in the frame data, directly after the frame header
	* @param header - The 10 frame header bytes
	* @param syncSafeLength - Frame size decoded as a synchsafe integer
	*/
	getFrameLength(offset, header, syncSafeLength) {
		const plainLength = require_index.UINT32_BE.get(header, 4);
		if (plainLength === syncSafeLength) return syncSafeLength;
		if (header.subarray(4, 8).some((byte) => byte & 128)) return plainLength;
		const syncSafeEnd = offset + syncSafeLength;
		const plainEnd = offset + plainLength;
		const syncSafeSequence = this.isFrameSequence(syncSafeEnd);
		const plainSequence = this.isFrameSequence(plainEnd);
		if (syncSafeSequence) return syncSafeLength;
		if (plainSequence && syncSafeSequence === false) return plainLength;
		return this.frameLengthsAt(syncSafeEnd) === void 0 && this.frameLengthsAt(plainEnd) ? plainLength : syncSafeLength;
	}
	/**
	* Check whether the padding, the end of the tag, or frames leading to one of those start at the given offset.
	* The frames following may themselves have an ambiguous size: both readings are followed.
	* Each offset is resolved once per tag.
	*
	* @returns `undefined` if the number of offsets to examine in this tag is exhausted
	*/
	isFrameSequence(start) {
		const known = this.frameSequences;
		const pending = [start];
		while (pending.length > 0) {
			const offset = pending[pending.length - 1];
			if (!known.has(offset)) {
				if (this.examinationsLeft <= 0) return;
				this.examinationsLeft--;
				const frameLengths = this.frameLengthsAt(offset);
				if (typeof frameLengths === "object") {
					const ends = frameLengths.map((frameLength) => offset + 10 + frameLength);
					const unknown = ends.find((end) => !known.has(end));
					if (unknown !== void 0 && !ends.some((end) => known.get(end))) {
						pending.push(unknown);
						continue;
					}
					known.set(offset, ends.some((end) => known.get(end)));
				} else known.set(offset, frameLengths === true);
			}
			pending.pop();
		}
		return known.get(start);
	}
	/**
	* Get what starts at the given offset.
	*
	* @returns `true` for the padding or the end of the tag, the possible payload lengths for a frame,
	*   or `undefined` if neither starts here
	*/
	frameLengthsAt(offset) {
		const data = this.data;
		if (offset >= data.length) return offset === data.length ? true : void 0;
		if (data[offset] === 0) return offset >= this.getPaddingStart() ? true : void 0;
		if (offset + 10 > data.length || !/^[A-Z0-9]{4}$/.test(require_index.textDecode(data.subarray(offset, offset + 4), "ascii"))) return;
		const remaining = data.length - offset - 10;
		const lengths = [require_index.UINT32_BE.get(data, offset + 4)];
		if (!data.subarray(offset + 4, offset + 8).some((byte) => byte & 128)) {
			const syncSafeLength = require_index.UINT32SYNCSAFE.get(data, offset + 4);
			if (syncSafeLength !== lengths[0]) lengths.push(syncSafeLength);
		}
		const fitting = lengths.filter((length) => length <= remaining);
		return fitting.length > 0 ? fitting : void 0;
	}
	/**
	* Offset directly after the last non-zero byte of the tag
	*/
	getPaddingStart() {
		if (this.paddingStart === void 0) {
			let paddingStart = this.data.length;
			while (paddingStart > 0 && this.data[paddingStart - 1] === 0) paddingStart--;
			this.paddingStart = paddingStart;
		}
		return this.paddingStart;
	}
};
/**
* Factory: parse a frame header from its header bytes (6 for v2.2, 10 for v2.3/v2.4).
*
* Note: It only *parses* and does light validation. It does not read payload bytes.
*/
function readFrameHeader(uint8Array, majorVer, warningCollector) {
	switch (majorVer) {
		case 2: return parseFrameHeaderV22(uint8Array, majorVer, warningCollector);
		case 3:
		case 4: return parseFrameHeaderV23V24(uint8Array, majorVer, warningCollector);
		default: throw makeUnexpectedMajorVersionError$1(majorVer);
	}
}
var frameIdV22 = /^[A-Z0-9]{3}$/;
var frameIdV23V24 = /^[A-Z0-9]{4}$/;
/** Decode a frame ID like the ASCII text decoder, which drops the high bit */
function asciiCode(uint8Array, offset) {
	return uint8Array[offset] & 127;
}
function parseFrameHeaderV22(uint8Array, majorVer, warningCollector) {
	const header = {
		id: String.fromCharCode(asciiCode(uint8Array, 0), asciiCode(uint8Array, 1), asciiCode(uint8Array, 2)),
		length: uint8Array[3] << 16 | uint8Array[4] << 8 | uint8Array[5]
	};
	if (!frameIdV22.test(header.id)) warningCollector.addWarning(`Invalid ID3v2.${majorVer} frame-header-ID: ${header.id}`);
	return header;
}
function parseFrameHeaderV23V24(uint8Array, majorVer, warningCollector) {
	const header = {
		id: String.fromCharCode(asciiCode(uint8Array, 0), asciiCode(uint8Array, 1), asciiCode(uint8Array, 2), asciiCode(uint8Array, 3)),
		length: majorVer === 4 ? require_index.UINT32SYNCSAFE.get(uint8Array, 4) : uint8Array[4] * 16777216 + (uint8Array[5] << 16 | uint8Array[6] << 8 | uint8Array[7]),
		flags: readFrameFlags(uint8Array.subarray(8, 10), majorVer)
	};
	if (!frameIdV23V24.test(header.id)) warningCollector.addWarning(`Invalid ID3v2.${majorVer} frame-header-ID: ${header.id}`);
	return header;
}
function makeUnexpectedMajorVersionError$1(majorVer) {
	throw new Id3v2ContentError(`Unexpected majorVer: ${majorVer}`);
}
// node_modules/music-metadata/lib/id3v2/ID3v2ChapterToken.js
/**
* Data portion of `CHAP` sub frame
*/
var ChapterInfo = {
	len: 16,
	get: (buf, off) => {
		const startOffset = require_index.UINT32_BE.get(buf, off + 8);
		const endOffset = require_index.UINT32_BE.get(buf, off + 12);
		return {
			startTime: require_index.UINT32_BE.get(buf, off),
			endTime: require_index.UINT32_BE.get(buf, off + 4),
			startOffset: startOffset === 0xffffffff ? void 0 : startOffset,
			endOffset: endOffset === 0xffffffff ? void 0 : endOffset
		};
	}
};
// node_modules/music-metadata/lib/id3v2/FrameParser.js
var defaultEnc = "latin1";
var urlEnc = {
	encoding: defaultEnc,
	bom: false
};
/** Element ID of a chapter or table of contents: Latin-1, in which the bytes of a byte order mark are characters. */
function elementId(bytes) {
	return new require_index.StringType(bytes.length, defaultEnc).get(bytes, 0);
}
function parseGenre(origVal, maxEntries = require_index.defaultMaxMetadataEntries) {
	const genres = [];
	const addGenre = (value) => {
		if (genres.length >= maxEntries) throw new Id3v2LimitError(`TCON value count ${genres.length + 1} exceeds entry limit ${maxEntries}`);
		genres.push(value);
	};
	let word = "";
	for (let offset = 0; offset < origVal.length;) {
		const open = origVal.indexOf("(", offset);
		if (open < 0) {
			word += origVal.slice(offset);
			break;
		}
		word += origVal.slice(offset, open);
		if (origVal[open + 1] === "(") {
			word += "(";
			offset = open + 2;
			continue;
		}
		const close = origVal.indexOf(")", open + 1);
		if (close < 0) break;
		if (word !== "") {
			addGenre(word);
			word = "";
		}
		const genre = parseGenreCode(origVal.slice(open + 1, close));
		if (genre) addGenre(genre);
		offset = close + 1;
	}
	if (word) {
		if (genres.length === 0 && word.match(/^\d*$/)) word = parseGenreCode(word);
		if (word) addGenre(word);
	}
	return genres;
}
function parseGenreCode(code) {
	if (code === "RX") return "Remix";
	if (code === "CR") return "Cover";
	if (code.match(/^\d*$/)) return require_ID3v1Parser.Genres[Number.parseInt(code, 10)];
}
/** Text frames of which ID3v2.2 and ID3v2.3 hold the values in one string, with a separator */
var separatedFrames = /* @__PURE__ */ new Set([
	"TPE1",
	"TPE2",
	"TPE3",
	"TPE4",
	"TCOM",
	"TEXT",
	"TOLY",
	"TOPE",
	"TP1",
	"TCM",
	"TXT",
	"TOA",
	"TOL",
	"TSRC",
	"IPL",
	"IPLS"
]);
/**
* Descriptions of the user defined text frames which hold such a list, as Picard writes them.
* Other TXXX text (XML, URLs, paths, etc.) is preserved.
* https://picard-docs.musicbrainz.org/en/v2.13/config/options_tags_compatibility_id3.html
*/
var separatedUserFrames = /* @__PURE__ */ new Set([
	"ARTISTS",
	"ALBUMARTISTS",
	"MUSICBRAINZ ARTIST ID",
	"MUSICBRAINZ COMPOSER ID",
	"MUSICBRAINZ ORIGINAL ARTIST ID",
	"MUSICBRAINZ ALBUM ARTIST ID",
	"MUSICBRAINZ ALBUM TYPE",
	"ISRC"
]);
/** Lists which are only separated by an explicit `id3v23Separator`: by default, such as for `AC/DC`, the text is kept whole */
var explicitlySeparated = /* @__PURE__ */ new Set([
	"TPE2",
	"TPE3",
	"TPE4",
	"TP1",
	"TCM",
	"TXT",
	"TOA",
	"TOL"
]);
/**
* Separator of the values of an ID3v2.2 or ID3v2.3 text frame
* @param separator `id3v23Separator`, if it is set
* @returns '' if the frame holds its text as one value
*/
function getListSeparator(id, description, separator) {
	if (!isSeparatedList(id, description)) return "";
	return separator ?? (explicitlySeparated.has(id) || id.startsWith("TX") && description.toUpperCase() === "ALBUMARTISTS" ? "" : "/");
}
/** Whether `id3v23Separator` separates the values of an ID3v2.2 or ID3v2.3 frame */
function isSeparatedList(id, description = "") {
	return separatedFrames.has(id) || (id === "TXXX" || id === "TXX") && separatedUserFrames.has(description.toUpperCase());
}
var FrameParser = class FrameParser {
	maxEntries;
	id3v23Separator;
	embeddedFrameDepth = 0;
	/** Entries of the frames which are embedded in this frame */
	embeddedEntries = 0;
	major;
	warningCollector;
	/**
	* Create id3v2 frame parser
	* @param major - Major version, e.g. (4) for  id3v2.4
	* @param warningCollector - Used to collect decode issue
	*/
	constructor(major, warningCollector, maxEntries = require_index.defaultMaxMetadataEntries, id3v23Separator) {
		this.maxEntries = maxEntries;
		this.id3v23Separator = id3v23Separator;
		this.major = major;
		this.warningCollector = warningCollector;
	}
	validateTextValues = (count, context) => {
		if (count > this.maxEntries) throw new Id3v2LimitError(`${context} value count ${count} exceeds entry limit ${this.maxEntries}`);
	};
	readData(uint8Array, type, includeCovers) {
		if (this.embeddedFrameDepth === 0) this.embeddedEntries = 0;
		if (uint8Array.length === 0) {
			if (type === "CHAP" || type === "CTOC") throw new Id3v2ContentError(`Truncated ${type} header`);
			this.warningCollector.addWarning(`id3v2.${this.major} header has empty tag type=${type}`);
			return;
		}
		const { encoding, bom } = require_index.TextEncodingToken.get(uint8Array, 0);
		const length = uint8Array.length;
		let offset = 0;
		let output = [];
		const nullTerminatorLength = FrameParser.getNullTerminatorLength(encoding);
		let fzero;
		switch (type !== "TXXX" && type !== "TXX" && type[0] === "T" ? "T*" : type) {
			case "T*":
			case "GRP1":
			case "GP1":
			case "IPL":
			case "IPLS":
			case "MVIN":
			case "MVNM":
			case "PCS":
			case "PCST": {
				let text;
				try {
					text = FrameParser.trimNullPadding(FrameParser.decodeText(uint8Array.subarray(1), encoding));
				} catch (error) {
					if (error instanceof Error) {
						this.warningCollector.addWarning(`id3v2.${this.major} type=${type} header has invalid string value: ${error.message}`);
						break;
					}
					throw error;
				}
				switch (type) {
					case "TMCL":
					case "TIPL":
					case "IPL":
					case "IPLS":
						output = this.functionList(this.splitValue(type, text));
						break;
					case "TRK":
					case "TRCK":
					case "TPOS":
					case "TIT1":
					case "TIT2":
					case "TIT3":
						output = text;
						break;
					case "TCOM":
					case "TEXT":
					case "TOLY":
					case "TOPE":
					case "TPE1":
					case "TPE2":
					case "TPE3":
					case "TPE4":
					case "TSRC":
						output = this.splitValue(type, text);
						break;
					case "TCO":
					case "TCON": {
						const genres = [];
						for (const value of this.splitValue(type, text)) for (const genre of parseGenre(value, this.maxEntries)) {
							this.validateTextValues(genres.length + 1, "TCON");
							genres.push(genre);
						}
						output = genres;
						break;
					}
					case "PCS":
					case "PCST":
						output = this.major >= 4 ? this.splitValue(type, text) : [text];
						output = Array.isArray(output) && output[0] === "" ? 1 : 0;
						break;
					default: output = this.splitValue(type, text);
				}
				break;
			}
			case "TXX":
			case "TXXX": {
				let description;
				let text;
				try {
					const idAndData = FrameParser.readIdentifierAndData(uint8Array.subarray(1), encoding);
					description = idAndData.id;
					text = FrameParser.trimNullPadding(FrameParser.decodeText(idAndData.data, encoding));
				} catch (error) {
					this.warningCollector.addWarning(`id3v2.${this.major} type=${type} header has invalid string value: ${error.message}`);
					output = null;
					break;
				}
				output = {
					description,
					text: this.splitValue(type, text, description)
				};
				break;
			}
			case "PIC":
			case "APIC":
				if (includeCovers) {
					const pic = {};
					uint8Array = uint8Array.subarray(1);
					switch (this.major) {
						case 2:
							pic.format = require_index.decodeString(uint8Array.subarray(0, 3), "latin1");
							uint8Array = uint8Array.subarray(3);
							break;
						case 3:
						case 4:
							fzero = require_index.findZero(uint8Array, defaultEnc);
							pic.format = require_index.decodeString(uint8Array.subarray(0, fzero), defaultEnc);
							uint8Array = uint8Array.subarray(fzero + 1);
							break;
						default: throw makeUnexpectedMajorVersionError(this.major);
					}
					pic.format = FrameParser.fixPictureMimeType(pic.format);
					pic.type = require_index.AttachedPictureType[uint8Array[0]];
					uint8Array = uint8Array.subarray(1);
					fzero = require_index.findZero(uint8Array, encoding);
					pic.description = require_index.decodeString(uint8Array.subarray(0, fzero), encoding);
					uint8Array = uint8Array.subarray(fzero + nullTerminatorLength);
					pic.data = uint8Array;
					output = pic;
				}
				break;
			case "CNT":
			case "PCNT":
				output = require_index.decodeUintBE(uint8Array);
				break;
			case "SYLT": {
				if (uint8Array.length < require_index.SyncTextHeader.len) {
					this.warningCollector.addWarning(`id3v2.${this.major} type=${type} frame has a truncated header`);
					break;
				}
				const syltHeader = require_index.SyncTextHeader.get(uint8Array, 0);
				uint8Array = uint8Array.subarray(require_index.SyncTextHeader.len);
				const result = {
					descriptor: "",
					...syltHeader.language === void 0 ? {} : { language: syltHeader.language },
					contentType: syltHeader.contentType,
					timeStampFormat: syltHeader.timeStampFormat,
					syncText: []
				};
				let readSyllables = false;
				while (uint8Array.length > 0) {
					const nullStr = FrameParser.readNullTerminatedString(uint8Array, syltHeader.encoding);
					uint8Array = uint8Array.subarray(nullStr.len);
					if (readSyllables) {
						if (uint8Array.length < require_index.UINT32_BE.len) {
							this.warningCollector.addWarning(`id3v2.${this.major} type=${type} frame has a truncated timestamp`);
							break;
						}
						this.validateTextValues(result.syncText.length + 1, "SYLT");
						const timestamp = require_index.UINT32_BE.get(uint8Array, 0);
						uint8Array = uint8Array.subarray(require_index.UINT32_BE.len);
						result.syncText.push({
							text: nullStr.text,
							timestamp
						});
					} else {
						result.descriptor = nullStr.text;
						readSyllables = true;
					}
				}
				output = result;
				break;
			}
			case "ULT":
			case "USLT":
			case "COM":
			case "COMM": {
				const textHeader = require_index.TextHeader.get(uint8Array, offset);
				offset += require_index.TextHeader.len;
				const descriptorStr = FrameParser.readNullTerminatedString(uint8Array.subarray(offset), textHeader.encoding);
				offset += descriptorStr.len;
				const textStr = FrameParser.readNullTerminatedString(uint8Array.subarray(offset), textHeader.encoding);
				output = {
					...textHeader.language === void 0 ? {} : { language: textHeader.language },
					descriptor: descriptorStr.text,
					text: textStr.text
				};
				break;
			}
			case "UFID": {
				const ufid = FrameParser.readIdentifierAndData(uint8Array, defaultEnc);
				output = {
					owner_identifier: ufid.id,
					identifier: ufid.data
				};
				break;
			}
			case "PRIV": {
				const priv = FrameParser.readIdentifierAndData(uint8Array, defaultEnc);
				output = {
					owner_identifier: priv.id,
					data: priv.data
				};
				break;
			}
			case "POPM": {
				uint8Array = uint8Array.subarray(offset);
				const emailStr = FrameParser.readNullTerminatedString(uint8Array, urlEnc);
				const email = emailStr.text;
				uint8Array = uint8Array.subarray(emailStr.len);
				if (uint8Array.length === 0) {
					this.warningCollector.addWarning(`id3v2.${this.major} type=${type} POPM frame missing rating byte`);
					output = {
						email,
						rating: 0,
						counter: void 0
					};
					break;
				}
				const rating = require_index.UINT8.get(uint8Array, 0);
				const counterBytes = uint8Array.subarray(require_index.UINT8.len);
				output = {
					email,
					rating,
					counter: counterBytes.length > 0 ? require_index.decodeUintBE(counterBytes) : void 0
				};
				break;
			}
			case "GEOB": {
				const encoding = require_index.TextEncodingToken.get(uint8Array, 0);
				uint8Array = uint8Array.subarray(1);
				const mimeTypeStr = FrameParser.readNullTerminatedString(uint8Array, urlEnc);
				const mimeType = mimeTypeStr.text;
				uint8Array = uint8Array.subarray(mimeTypeStr.len);
				const filenameStr = FrameParser.readNullTerminatedString(uint8Array, encoding);
				const filename = filenameStr.text;
				uint8Array = uint8Array.subarray(filenameStr.len);
				const descriptionStr = FrameParser.readNullTerminatedString(uint8Array, encoding);
				const description = descriptionStr.text;
				uint8Array = uint8Array.subarray(descriptionStr.len);
				output = {
					type: mimeType,
					filename,
					description,
					data: uint8Array
				};
				break;
			}
			case "WAF":
			case "WAR":
			case "WAS":
			case "WCM":
			case "WCP":
			case "WPB":
			case "WCOM":
			case "WCOP":
			case "WOAF":
			case "WOAR":
			case "WOAS":
			case "WORS":
			case "WPAY":
			case "WPUB":
				output = FrameParser.readNullTerminatedString(uint8Array, urlEnc).text;
				break;
			case "WXX":
			case "WXXX": {
				const encoding = require_index.TextEncodingToken.get(uint8Array, 0);
				uint8Array = uint8Array.subarray(1);
				const descriptionStr = FrameParser.readNullTerminatedString(uint8Array, encoding);
				const description = descriptionStr.text;
				uint8Array = uint8Array.subarray(descriptionStr.len);
				output = {
					description,
					url: FrameParser.trimNullPadding(require_index.decodeString(uint8Array, defaultEnc))
				};
				break;
			}
			case "WFD":
			case "WFED":
				output = uint8Array[0] <= 3 ? FrameParser.readNullTerminatedString(uint8Array.subarray(1), {
					encoding,
					bom
				}).text : FrameParser.readNullTerminatedString(uint8Array, urlEnc).text;
				break;
			case "MCDI":
				output = uint8Array.subarray(0, length);
				break;
			case "CHAP":
				fzero = uint8Array.indexOf(0);
				if (fzero < 0) throw new Id3v2ContentError("Missing CHAP element ID terminator");
				if (length - fzero - 1 < ChapterInfo.len) throw new Id3v2ContentError("Truncated CHAP header");
				output = {
					label: elementId(uint8Array.subarray(0, fzero)),
					info: ChapterInfo.get(uint8Array, fzero + 1),
					frames: this.readEmbeddedFrames(uint8Array, fzero + 1 + ChapterInfo.len, includeCovers)
				};
				break;
			case "CTOC": {
				const idEnd = uint8Array.indexOf(0);
				if (idEnd < 0) throw new Id3v2ContentError("Missing CTOC element ID terminator");
				if (length - idEnd - 1 < 2) throw new Id3v2ContentError("Truncated CTOC header");
				const label = elementId(uint8Array.subarray(0, idEnd));
				offset = idEnd + 1;
				const flags = require_index.UINT8.get(uint8Array, offset++);
				const topLevel = (flags & 2) !== 0;
				const ordered = (flags & 1) !== 0;
				const entryCount = require_index.UINT8.get(uint8Array, offset++);
				const childElementIds = [];
				for (let i = 0; i < entryCount; i++) {
					const end = uint8Array.indexOf(0, offset);
					if (end < 0) throw new Id3v2ContentError("Truncated CTOC child element ID");
					const childId = elementId(uint8Array.subarray(offset, end));
					childElementIds.push(childId);
					offset = end + 1;
				}
				output = {
					label,
					flags: {
						topLevel,
						ordered
					},
					childElementIds,
					frames: this.readEmbeddedFrames(uint8Array, offset, includeCovers)
				};
				break;
			}
		}
		return output;
	}
	readEmbeddedFrames(data, offset, includeCovers) {
		const frames = /* @__PURE__ */ new Map();
		const headerLength = getFrameHeaderLength(this.major);
		while (offset < data.length) {
			if (data.length - offset < headerLength) throw new Id3v2ContentError("Truncated embedded ID3v2 frame header");
			const frame = readFrameHeader(data.subarray(offset), this.major, this.warningCollector);
			offset += headerLength;
			if (frame.length > data.length - offset) throw new Id3v2ContentError(`Embedded ID3v2 frame ${frame.id} size ${frame.length} exceeds remaining chapter data`);
			this.validateTextValues(frames.size + 1, "Embedded frame");
			if (this.embeddedFrameDepth >= 32) throw new Id3v2ContentError("Embedded ID3v2 frame nesting exceeds limit 32");
			const body = data.subarray(offset, offset + frame.length);
			if (frame.flags?.format.compression || frame.flags?.format.encryption) {
				this.warningCollector.addWarning(`Compressed or encrypted embedded ID3v2 frame ${frame.id} skipped`);
				offset += frame.length;
				continue;
			}
			++this.embeddedFrameDepth;
			const counted = this.embeddedEntries;
			let value;
			try {
				value = this.readData(stripFrameInfo(body, frame.flags, this.major), frame.id, includeCovers);
			} finally {
				--this.embeddedFrameDepth;
			}
			offset += frame.length;
			this.embeddedEntries = counted + require_index.countMetadataEntries(value);
			const limit = Math.max(this.maxEntries, require_index.defaultMaxMetadataEntries);
			if (this.embeddedEntries > limit) throw new Id3v2LimitError(`Embedded frame value count exceeds limit ${limit}`);
			frames.set(frame.id, value);
		}
		return frames;
	}
	static readNullTerminatedString(uint8Array, encoding) {
		const originalLen = uint8Array.length;
		const zeroIndex = require_index.findZero(uint8Array, encoding.encoding);
		if (zeroIndex >= originalLen) return {
			text: require_index.decodeString(uint8Array, encoding.encoding),
			len: originalLen
		};
		const txt = uint8Array.subarray(0, zeroIndex);
		return {
			text: require_index.decodeString(txt, encoding.encoding),
			len: zeroIndex + FrameParser.getNullTerminatorLength(encoding.encoding)
		};
	}
	static fixPictureMimeType(pictureType) {
		pictureType = pictureType.toLocaleLowerCase();
		switch (pictureType) {
			case "jpg": return "image/jpeg";
			case "png": return "image/png";
		}
		return pictureType;
	}
	/**
	* Converts TMCL (Musician credits list) or TIPL (Involved people list)
	* @param entries
	*/
	functionList(entries) {
		const roles = /* @__PURE__ */ new Map();
		for (let i = 0; i < entries.length; i += 2) {
			const role = entries[i];
			const people = entries[i + 1];
			if (role === void 0 || people === void 0) break;
			const names = require_index.splitText(people, ",", "people-list", this.validateTextValues, { keepEmpty: true });
			roles.set(role, (roles.get(role) ?? []).concat(FrameParser.trimArray(names)));
		}
		return Object.fromEntries(roles);
	}
	/**
	* id3v2.4 defines that multiple T* values are separated by 0x00
	* id3v2.3 defines that TCOM, TEXT, TOLY, TOPE & TPE1 values are separated by /
	* (TCON/TCO genre values are NOT slash-separated in ID3v2.3)
	* @param tag - Tag name
	* @param text - Concatenated tag value
	* @param description - User text description, for legacy slash-separated list compatibility
	* @returns Split tag value
	*/
	splitValue(tag, text, description = "") {
		let values;
		if (this.major < 4) {
			values = require_index.splitText(text, "\0", tag, this.validateTextValues, { keepEmpty: true });
			if (values.length > 1) {
				if (tag !== "IPL" && tag !== "IPLS") this.warningCollector.addWarning(`ID3v2.${this.major} ${tag} uses non standard null-separator.`);
			} else {
				const separator = getListSeparator(tag, description, this.id3v23Separator);
				if (separator !== "") values = require_index.splitText(text, separator, tag, this.validateTextValues, { keepEmpty: true });
			}
		} else values = require_index.splitText(text, "\0", tag, this.validateTextValues, { keepEmpty: true });
		return FrameParser.trimArray(values);
	}
	static trimArray(values) {
		return values.map((value) => FrameParser.trimNullPadding(value).trim());
	}
	static trimNullPadding(value) {
		let end = value.length;
		while (end > 0 && value.charCodeAt(end - 1) === 0) end--;
		return end === value.length ? value : value.slice(0, end);
	}
	static readIdentifierAndData(uint8Array, encoding) {
		const idStr = FrameParser.readNullTerminatedString(uint8Array, {
			encoding,
			bom: false
		});
		return {
			id: idStr.text,
			data: uint8Array.subarray(idStr.len)
		};
	}
	/** Decode the text of a text frame, which can hold several strings, each with its own byte order mark */
	static decodeText(uint8Array, encoding) {
		return encoding === "utf-16le" || encoding === "utf-16be" ? require_index.decodeUtf16Strings(uint8Array, encoding) : require_index.decodeString(uint8Array, encoding);
	}
	static getNullTerminatorLength(enc) {
		return enc.startsWith("utf-16") ? 2 : 1;
	}
};
var Id3v2ContentError = class extends require_index.makeUnexpectedFileContentError("id3v2") {};
/** The tag exceeds a limit, such as `maxMetadataEntries`; it is not malformed */
var Id3v2LimitError = class extends Id3v2ContentError {};
function makeUnexpectedMajorVersionError(majorVer) {
	throw new Id3v2ContentError(`Unexpected majorVer: ${majorVer}`);
}
Object.defineProperty(exports, "FrameParser", {
	enumerable: true,
	get: function() {
		return FrameParser;
	}
});
Object.defineProperty(exports, "Id3v24FrameLengthResolver", {
	enumerable: true,
	get: function() {
		return Id3v24FrameLengthResolver;
	}
});
Object.defineProperty(exports, "Id3v2ContentError", {
	enumerable: true,
	get: function() {
		return Id3v2ContentError;
	}
});
Object.defineProperty(exports, "Id3v2LimitError", {
	enumerable: true,
	get: function() {
		return Id3v2LimitError;
	}
});
Object.defineProperty(exports, "getFrameHeaderLength", {
	enumerable: true,
	get: function() {
		return getFrameHeaderLength;
	}
});
Object.defineProperty(exports, "readFrameHeader", {
	enumerable: true,
	get: function() {
		return readFrameHeader;
	}
});
Object.defineProperty(exports, "removeUnsyncBytes", {
	enumerable: true,
	get: function() {
		return removeUnsyncBytes;
	}
});
Object.defineProperty(exports, "stripFrameInfo", {
	enumerable: true,
	get: function() {
		return stripFrameInfo;
	}
});
