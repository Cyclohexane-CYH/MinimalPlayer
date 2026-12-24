const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_TokenizerView = require("./TokenizerView-B6dJgYvS.js");
const require_ID3v1Parser = require("./ID3v1Parser-XIc3ltgy.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
// node_modules/music-metadata/lib/mp4/AtomToken.js
var Mp4ContentError = class extends require_index.makeUnexpectedFileContentError("MP4") {};
var maxMp4StructureEntries = 5e6;
var Header = {
	len: 8,
	get: (buf, off) => {
		const length = require_index.UINT32_BE.get(buf, off);
		if (length < 0) throw new Mp4ContentError("Invalid atom header length");
		return {
			length: BigInt(length),
			name: new require_index.StringType(4, "latin1").get(buf, off + 4)
		};
	},
	put: (buf, off, hdr) => {
		require_index.UINT32_BE.put(buf, off, Number(hdr.length));
		return require_APEv2Parser.FourCcToken.put(buf, off + 4, hdr.name);
	}
};
/**
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap1/qtff1.html#//apple_ref/doc/uid/TP40000939-CH203-38190
*/
var ExtendedSize = require_index.UINT64_BE;
var ftyp = {
	len: 4,
	get: (buf, off) => {
		return { type: new require_index.StringType(4, "ascii").get(buf, off) };
	}
};
/**
* Base class for 'fixed' length atoms.
* In some cases these atoms are longer then the sum of the described fields.
* Issue: https://github.com/Borewit/music-metadata/issues/120
*/
var FixedLengthAtom = class {
	len;
	/**
	*
	* @param {number} len Length as specified in the size field
	* @param {number} expLen Total length of sum of specified fields in the standard
	* @param atomId Atom ID
	*/
	constructor(len, expLen, atomId) {
		if (len < expLen) throw new Mp4ContentError(`Atom ${atomId} expected to be ${expLen}, but specifies ${len} bytes long.`);
		this.len = len;
	}
};
/**
* Timestamp stored in seconds since Mac Epoch (1 January 1904)
*/
var SecondsSinceMacEpoch = {
	len: 4,
	get: (buf, off) => {
		const secondsSinceUnixEpoch = require_index.UINT32_BE.get(buf, off) - 0x7c25b080;
		return /* @__PURE__ */ new Date(secondsSinceUnixEpoch * 1e3);
	}
};
var SecondsSinceMacEpoch64 = {
	len: 8,
	get: (buf, off) => {
		const secondsSinceUnixEpoch = Number(require_index.UINT64_BE.get(buf, off)) - 0x7c25b080;
		return /* @__PURE__ */ new Date(secondsSinceUnixEpoch * 1e3);
	}
};
/** Shared creation, modification and timing fields of media/movie headers. */
function readTimeHeader(buf, off) {
	const version = require_index.UINT8.get(buf, off);
	const wide = version === 1;
	const timestamp = wide ? SecondsSinceMacEpoch64 : SecondsSinceMacEpoch;
	return {
		version,
		flags: require_index.UINT24_BE.get(buf, off + 1),
		creationTime: timestamp.get(buf, off + 4),
		modificationTime: timestamp.get(buf, off + (wide ? 12 : 8)),
		timeScale: require_index.UINT32_BE.get(buf, off + (wide ? 20 : 12)),
		duration: wide ? Number(require_index.UINT64_BE.get(buf, off + 24)) : require_index.UINT32_BE.get(buf, off + 16)
	};
}
/**
* Token: Media Header Atom
* Ref:
* - https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-SW34
* - https://wiki.multimedia.cx/index.php/QuickTime_container#mdhd
*/
var MdhdAtom = class extends FixedLengthAtom {
	constructor(len) {
		super(len, 24, "mdhd");
	}
	get(buf, off) {
		const version = require_index.UINT8.get(buf, off);
		if (version !== 0 && version !== 1) throw new require_index.FieldDecodingError("Invalid mdhd version header");
		const tail = off + (version === 1 ? 32 : 20);
		return {
			...readTimeHeader(buf, off),
			language: require_index.UINT16_BE.get(buf, tail),
			quality: require_index.UINT16_BE.get(buf, tail + 2)
		};
	}
};
/**
* Token: Movie Header Atom
*/
var MvhdAtom = class extends FixedLengthAtom {
	constructor(len) {
		super(len, 100, "mvhd");
	}
	get(buf, off) {
		const tail = off + (require_index.UINT8.get(buf, off) === 1 ? 32 : 20);
		return {
			...readTimeHeader(buf, off),
			preferredRate: require_index.UINT32_BE.get(buf, tail),
			preferredVolume: require_index.UINT16_BE.get(buf, tail + 4),
			previewTime: require_index.UINT32_BE.get(buf, tail + 52),
			previewDuration: require_index.UINT32_BE.get(buf, tail + 56),
			posterTime: require_index.UINT32_BE.get(buf, tail + 60),
			selectionTime: require_index.UINT32_BE.get(buf, tail + 64),
			selectionDuration: require_index.UINT32_BE.get(buf, tail + 68),
			currentTime: require_index.UINT32_BE.get(buf, tail + 72),
			nextTrackID: require_index.UINT32_BE.get(buf, tail + 76)
		};
	}
};
/** Fixed type/locale header, shared by buffered and skipped values. */
var DataAtomHeader = {
	len: 8,
	get(buf, off) {
		if (off < 0 || buf.length - off < 8) throw new Mp4ContentError("Truncated data atom header");
		return {
			type: {
				set: require_index.UINT8.get(buf, off),
				type: require_index.UINT24_BE.get(buf, off + 1)
			},
			locale: require_index.UINT32_BE.get(buf, off + 4)
		};
	}
};
/**
* Data Atom Structure
* Ref: https://developer.apple.com/library/content/documentation/QuickTime/QTFF/Metadata/Metadata.html#//apple_ref/doc/uid/TP40000939-CH1-SW31
*/
var NameAtom = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		return {
			version: require_index.UINT8.get(buf, off),
			flags: require_index.UINT24_BE.get(buf, off + 1),
			name: new require_index.StringType(this.len - 4, "utf-8").get(buf, off + 4)
		};
	}
};
/**
* The rotation of a matrix structure: a, b, u, c, d, v, x, y, w, where a, b, c and d are 16.16 fixed-point numbers.
* @returns Degrees clockwise, or `undefined` for a matrix which is not a rotation by a quarter turn, such as a mirror
*/
function matrixRotation(buf, off) {
	const [a, b, u, c, d, v, w] = [
		0,
		4,
		8,
		12,
		16,
		20,
		32
	].map((position) => require_index.INT32_BE.get(buf, off + position));
	if (u !== 0 || v !== 0 || w !== 0x40000000) return;
	const quarterTurns = [
		"1,0,0,1",
		"0,1,-1,0",
		"-1,0,0,-1",
		"0,-1,1,0"
	].indexOf([
		a,
		b,
		c,
		d
	].map((value) => value / 65536).join());
	return quarterTurns < 0 ? void 0 : quarterTurns * 90;
}
/**
* Track Header Atoms structure (`tkhd`)
* Ref: https://developer.apple.com/library/content/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25550
*/
var TrackHeaderAtom = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		const available = Math.min(this.len, buf.length - off);
		if (available < 4) throw new Mp4ContentError("Truncated tkhd header");
		const version = require_index.UINT8.get(buf, off);
		if (version === 0 && available < 38 || version === 1 && available < 50) throw new Mp4ContentError("Truncated tkhd header");
		const flags = require_index.UINT24_BE.get(buf, off + 1);
		switch (version) {
			case 0: return {
				version,
				flags,
				creationTime: SecondsSinceMacEpoch.get(buf, off + 4),
				modificationTime: SecondsSinceMacEpoch.get(buf, off + 8),
				trackId: require_index.UINT32_BE.get(buf, off + 12),
				duration: require_index.UINT32_BE.get(buf, off + 20),
				layer: require_index.UINT16_BE.get(buf, off + 32),
				alternateGroup: require_index.UINT16_BE.get(buf, off + 34),
				volume: require_index.UINT16_BE.get(buf, off + 36),
				...available >= 84 ? {
					displayWidth: require_index.UINT32_BE.get(buf, off + 76) / 65536,
					displayHeight: require_index.UINT32_BE.get(buf, off + 80) / 65536,
					rotation: matrixRotation(buf, off + 40)
				} : {}
			};
			case 1: return {
				version,
				flags,
				creationTime: SecondsSinceMacEpoch64.get(buf, off + 4),
				modificationTime: SecondsSinceMacEpoch64.get(buf, off + 12),
				trackId: require_index.UINT32_BE.get(buf, off + 20),
				duration: Number(require_index.UINT64_BE.get(buf, off + 28)),
				layer: require_index.UINT16_BE.get(buf, off + 44),
				alternateGroup: require_index.UINT16_BE.get(buf, off + 46),
				volume: require_index.UINT16_BE.get(buf, off + 48),
				...available >= 96 ? {
					displayWidth: require_index.UINT32_BE.get(buf, off + 88) / 65536,
					displayHeight: require_index.UINT32_BE.get(buf, off + 92) / 65536,
					rotation: matrixRotation(buf, off + 52)
				} : {}
			};
			default: throw new require_index.FieldDecodingError("Invalid tkhd version header");
		}
	}
};
/**
* Atom: Sample Description Atom ('stsd')
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25691
*/
var stsdHeader = {
	len: 8,
	get: (buf, off) => {
		return {
			version: require_index.UINT8.get(buf, off),
			flags: require_index.UINT24_BE.get(buf, off + 1),
			numberOfEntries: require_index.UINT32_BE.get(buf, off + 4)
		};
	}
};
/**
* Atom: Sample Description Atom ('stsd')
* Ref: https://developer.apple.com/documentation/quicktime-file-format/sample_description_atom
*/
var SampleDescriptionTable = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		const descrLen = this.len - 12;
		return {
			dataFormat: require_APEv2Parser.FourCcToken.get(buf, off),
			dataReferenceIndex: require_index.UINT16_BE.get(buf, off + 10),
			description: descrLen > 0 ? new require_index.Uint8ArrayType(descrLen).get(buf, off + 12) : void 0
		};
	}
};
/**
* Atom: Sample-description Atom ('stsd')
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25691
*/
var StsdAtom = class {
	maxEntries;
	len;
	constructor(len, maxEntries = maxMp4StructureEntries) {
		this.maxEntries = maxEntries;
		this.len = len;
	}
	get(buf, off) {
		const end = Math.min(off + this.len, buf.length);
		if (end - off < stsdHeader.len) throw new Mp4ContentError("Truncated stsd header");
		const header = stsdHeader.get(buf, off);
		off += stsdHeader.len;
		const table = [];
		for (let n = 0; n < header.numberOfEntries; ++n) {
			if (end - off < require_index.UINT32_BE.len) throw new Mp4ContentError("Truncated stsd sample entry");
			const size = require_index.UINT32_BE.get(buf, off);
			if (size < 16 || size > end - off) throw new Mp4ContentError(`Invalid stsd sample entry size: ${size}`);
			if (n >= this.maxEntries) throw new Mp4ContentError(`stsd entry count ${header.numberOfEntries} exceeds entry limit ${this.maxEntries}`);
			off += require_index.UINT32_BE.len;
			table.push(new SampleDescriptionTable(size - require_index.UINT32_BE.len).get(buf, off));
			off += size - require_index.UINT32_BE.len;
		}
		return {
			header,
			table
		};
	}
};
/**
* Common Sound Sample Description (version & revision)
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap3/qtff3.html#//apple_ref/doc/uid/TP40000939-CH205-57317
*/
var SoundSampleDescriptionVersion = {
	len: 8,
	get(buf, off) {
		return {
			version: require_index.INT16_BE.get(buf, off),
			revision: require_index.INT16_BE.get(buf, off + 2),
			vendor: require_index.INT32_BE.get(buf, off + 4)
		};
	}
};
/**
* Sound Sample Description (Version 0)
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap3/qtff3.html#//apple_ref/doc/uid/TP40000939-CH205-130736
*/
var SoundSampleDescriptionV0 = {
	len: 12,
	get(buf, off) {
		return {
			numAudioChannels: require_index.INT16_BE.get(buf, off + 0),
			sampleSize: require_index.INT16_BE.get(buf, off + 2),
			compressionId: require_index.INT16_BE.get(buf, off + 4),
			packetSize: require_index.INT16_BE.get(buf, off + 6),
			sampleRate: require_index.UINT16_BE.get(buf, off + 8) + require_index.UINT16_BE.get(buf, off + 10) / 65536
		};
	}
};
var SimpleTableAtom = class {
	maxEntries;
	len;
	token;
	constructor(len, token, maxEntries = maxMp4StructureEntries) {
		this.maxEntries = maxEntries;
		this.len = len;
		this.token = token;
	}
	get(buf, off) {
		const nrOfEntries = require_index.INT32_BE.get(buf, off + 4);
		return {
			version: require_index.INT8.get(buf, off + 0),
			flags: require_index.INT24_BE.get(buf, off + 1),
			numberOfEntries: nrOfEntries,
			entries: readTokenTable(buf, this.token, off + 8, this.len - 8, nrOfEntries, this.maxEntries)
		};
	}
};
var TimeToSampleToken = {
	len: 8,
	get(buf, off) {
		return {
			count: require_index.UINT32_BE.get(buf, off + 0),
			duration: require_index.UINT32_BE.get(buf, off + 4)
		};
	}
};
/**
* Time-to-sample('stts') atom.
* Store duration information for a media’s samples.
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25696
*/
var SttsAtom = class extends SimpleTableAtom {
	constructor(len, maxEntries) {
		super(len, TimeToSampleToken, maxEntries);
	}
};
var SampleToChunkToken = {
	len: 12,
	get(buf, off) {
		return {
			firstChunk: require_index.UINT32_BE.get(buf, off),
			samplesPerChunk: require_index.UINT32_BE.get(buf, off + 4),
			sampleDescriptionId: require_index.UINT32_BE.get(buf, off + 8)
		};
	}
};
/**
* Sample-to-Chunk ('stsc') atom interface
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25706
*/
var StscAtom = class extends SimpleTableAtom {
	constructor(len, maxEntries) {
		super(len, SampleToChunkToken, maxEntries);
	}
};
/**
* Sample-size ('stsz') atom
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25710
*/
var StszAtom = class {
	maxRetainedEntries;
	len;
	constructor(len, maxRetainedEntries = 0) {
		this.maxRetainedEntries = maxRetainedEntries;
		this.len = len;
	}
	get(buf, off) {
		if (this.len < 12) throw new Mp4ContentError("Invalid stsz payload length");
		const sampleSize = require_index.UINT32_BE.get(buf, off + 4);
		const numberOfEntries = require_index.UINT32_BE.get(buf, off + 8);
		const tableLength = this.len - 12;
		if (tableLength !== 0 && tableLength !== numberOfEntries * require_index.UINT32_BE.len) throw new Mp4ContentError("mismatch number-of-entries with remaining atom-length");
		const tableEntries = tableLength / require_index.UINT32_BE.len;
		const retainedCount = Math.min(tableEntries, this.maxRetainedEntries);
		const entries = [];
		let totalSize = sampleSize * numberOfEntries;
		const table = new DataView(buf.buffer, buf.byteOffset + off + 12, tableLength);
		for (let index = 0; index < tableEntries; ++index) {
			const size = table.getUint32(index * require_index.UINT32_BE.len);
			if (sampleSize === 0) totalSize += size;
			if (index < retainedCount) entries.push(size);
		}
		return {
			version: require_index.INT8.get(buf, off),
			flags: require_index.INT24_BE.get(buf, off + 1),
			sampleSize,
			numberOfEntries,
			totalSize: sampleSize > 0 || tableEntries > 0 ? totalSize : void 0,
			entries
		};
	}
};
/**
* Chunk offset atom, 'stco'
* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-25715
*/
var StcoAtom = class extends SimpleTableAtom {
	constructor(len, maxEntries) {
		super(len, require_index.UINT32_BE, maxEntries);
	}
};
/** 64-bit chunk offsets (co64), constrained to exact JavaScript positions. */
var Co64Atom = class extends SimpleTableAtom {
	constructor(len, maxEntries) {
		super(len, {
			len: 8,
			get(buf, off) {
				const offset = require_index.UINT64_BE.get(buf, off);
				if (offset > BigInt(Number.MAX_SAFE_INTEGER)) throw new Mp4ContentError("Chunk offset exceeds Number.MAX_SAFE_INTEGER");
				return Number(offset);
			}
		}, maxEntries);
	}
};
/**
* Token used to decode text-track from 'mdat' atom (raw data stream)
*/
var ChapterText = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		const available = Math.min(this.len, buf.length - off);
		if (available < 2) return "";
		const titleLen = Math.min(require_index.UINT16_BE.get(buf, off), available - 2);
		const bytes = buf.subarray(off + 2, off + 2 + titleLen);
		if (bytes[0] === 254 && bytes[1] === 255) {
			const littleEndian = new Uint8Array(bytes.length - 2);
			for (let i = 2; i + 1 < bytes.length; i += 2) {
				littleEndian[i - 2] = bytes[i + 1];
				littleEndian[i - 1] = bytes[i];
			}
			return require_index.textDecode(littleEndian, "utf-16le");
		}
		if (bytes[0] === 255 && bytes[1] === 254) return require_index.textDecode(bytes.subarray(2), "utf-16le");
		return require_index.textDecode(bytes);
	}
};
/** Nero chapter list (chpl): UTF-8 titles and start times in 100ns units. */
var ChapterListAtom = class {
	len;
	maxChapters;
	onLimit;
	/** True only when every declared chapter is returned, without limiting or truncation. */
	isComplete = false;
	constructor(len, maxChapters = require_index.defaultMaxChapterCount, onLimit) {
		this.len = len;
		this.maxChapters = maxChapters;
		this.onLimit = onLimit;
	}
	get(buf, off) {
		this.isComplete = false;
		const end = off + Math.min(this.len, buf.length - off);
		if (end - off < 5) return [];
		const version = require_index.UINT8.get(buf, off);
		if (version > 1) throw new Mp4ContentError(`Unsupported chpl version: ${version}`);
		let position = off + (version === 1 ? 8 : 4);
		if (position >= end) return [];
		const count = require_index.UINT8.get(buf, position++);
		if (count > this.maxChapters) this.onLimit?.();
		const chapters = [];
		for (let i = 0; i < Math.min(count, this.maxChapters + 1) && position + 9 <= end; ++i) {
			const start = require_index.UINT64_BE.get(buf, position);
			const titleLength = require_index.UINT8.get(buf, position + 8);
			position += 9;
			if (position + titleLength > end) break;
			if (start > BigInt(Number.MAX_SAFE_INTEGER)) {
				if (i === this.maxChapters) break;
				throw new Mp4ContentError("Chapter start exceeds Number.MAX_SAFE_INTEGER");
			}
			const previous = chapters.at(-1);
			if (previous && Number(start) > previous.start) previous.end = Number(start);
			if (i === this.maxChapters) break;
			chapters.push({
				title: require_index.textDecode(buf.subarray(position, position + titleLength)),
				start: Number(start),
				timeScale: 1e7
			});
			position += titleLength;
		}
		this.isComplete = chapters.length === count;
		return chapters;
	}
};
function readTokenTable(buf, token, off, remainingLen, numberOfEntries, maxEntries = maxMp4StructureEntries) {
	if (remainingLen === 0) return [];
	if (remainingLen !== numberOfEntries * token.len) throw new Mp4ContentError("mismatch number-of-entries with remaining atom-length");
	if (numberOfEntries > maxEntries) throw new Mp4ContentError(`MP4 table entry count ${numberOfEntries} exceeds entry limit ${maxEntries}`);
	const entries = [];
	for (let n = 0; n < numberOfEntries; ++n) {
		entries.push(token.get(buf, off));
		off += token.len;
	}
	return entries;
}
/**
* Sample-size ('tfhd') TrackFragmentHeaderBox
*/
var TrackFragmentHeaderBox = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		const flagOffset = off + 1;
		const header = {
			version: require_index.INT8.get(buf, off),
			flags: {
				baseDataOffsetPresent: require_index.getBit(buf, flagOffset + 2, 0),
				sampleDescriptionIndexPresent: require_index.getBit(buf, flagOffset + 2, 1),
				defaultSampleDurationPresent: require_index.getBit(buf, flagOffset + 2, 3),
				defaultSampleSizePresent: require_index.getBit(buf, flagOffset + 2, 4),
				defaultSampleFlagsPresent: require_index.getBit(buf, flagOffset + 2, 5),
				defaultDurationIsEmpty: require_index.getBit(buf, flagOffset, 0),
				defaultBaseIsMoof: require_index.getBit(buf, flagOffset, 1)
			},
			trackId: require_index.UINT32_BE.get(buf, 4)
		};
		let dynOffset = 8;
		if (header.flags.baseDataOffsetPresent) {
			header.baseDataOffset = require_index.UINT64_BE.get(buf, dynOffset);
			dynOffset += 8;
		}
		if (header.flags.sampleDescriptionIndexPresent) {
			header.sampleDescriptionIndex = require_index.UINT32_BE.get(buf, dynOffset);
			dynOffset += 4;
		}
		if (header.flags.defaultSampleDurationPresent) {
			header.defaultSampleDuration = require_index.UINT32_BE.get(buf, dynOffset);
			dynOffset += 4;
		}
		if (header.flags.defaultSampleSizePresent) {
			header.defaultSampleSize = require_index.UINT32_BE.get(buf, dynOffset);
			dynOffset += 4;
		}
		if (header.flags.defaultSampleFlagsPresent) header.defaultSampleFlags = require_index.UINT32_BE.get(buf, dynOffset);
		return header;
	}
};
/**
* Sample-size ('trun') TrackRunBox
*/
var TrackRunBox = class {
	maxSampleCount;
	len;
	constructor(len, maxSampleCount = maxMp4StructureEntries) {
		this.maxSampleCount = maxSampleCount;
		this.len = len;
	}
	get(buf, off) {
		const flagOffset = off + 1;
		const trun = {
			version: require_index.INT8.get(buf, off),
			flags: {
				dataOffsetPresent: require_index.getBit(buf, flagOffset + 2, 0),
				firstSampleFlagsPresent: require_index.getBit(buf, flagOffset + 2, 2),
				sampleDurationPresent: require_index.getBit(buf, flagOffset + 1, 0),
				sampleSizePresent: require_index.getBit(buf, flagOffset + 1, 1),
				sampleFlagsPresent: require_index.getBit(buf, flagOffset + 1, 2),
				sampleCompositionTimeOffsetsPresent: require_index.getBit(buf, flagOffset + 1, 3)
			},
			sampleCount: require_index.UINT32_BE.get(buf, off + 4),
			duration: 0,
			size: 0,
			timingComplete: true,
			explicitSampleCount: 0
		};
		let dynOffset = off + 8;
		if (trun.flags.dataOffsetPresent) {
			trun.dataOffset = require_index.UINT32_BE.get(buf, dynOffset);
			dynOffset += 4;
		}
		if (trun.flags.firstSampleFlagsPresent) {
			trun.firstSampleFlags = require_index.UINT32_BE.get(buf, dynOffset);
			dynOffset += 4;
		}
		const sampleFields = Number(trun.flags.sampleDurationPresent) + Number(trun.flags.sampleSizePresent) + Number(trun.flags.sampleFlagsPresent) + Number(trun.flags.sampleCompositionTimeOffsetsPresent);
		if (dynOffset + sampleFields * 4 * trun.sampleCount > off + this.len) throw new Mp4ContentError("Invalid trun sample count");
		if (sampleFields === 0) return trun;
		if (trun.sampleCount > this.maxSampleCount) throw new Mp4ContentError(`trun sample count ${trun.sampleCount} exceeds entry limit ${this.maxSampleCount}`);
		for (let n = 0; n < trun.sampleCount; ++n) {
			if (trun.flags.sampleDurationPresent) {
				const duration = require_index.UINT32_BE.get(buf, dynOffset);
				trun.duration += duration;
				trun.timingComplete &&= duration > 0;
				dynOffset += 4;
			}
			if (trun.flags.sampleSizePresent) {
				trun.size += require_index.UINT32_BE.get(buf, dynOffset);
				dynOffset += 4;
			}
			dynOffset += 4 * (Number(trun.flags.sampleFlagsPresent) + Number(trun.flags.sampleCompositionTimeOffsetsPresent));
		}
		trun.explicitSampleCount = trun.sampleCount;
		return trun;
	}
};
/**
* HandlerBox (`hdlr`)
*/
var HandlerBox = class {
	len;
	constructor(len) {
		this.len = len;
	}
	get(buf, off) {
		off + 1;
		const charTypeToken = new require_index.StringType(4, "utf-8");
		return {
			version: require_index.INT8.get(buf, off),
			flags: require_index.UINT24_BE.get(buf, off + 1),
			componentType: charTypeToken.get(buf, off + 4),
			handlerType: charTypeToken.get(buf, off + 8),
			componentName: new require_index.StringType(this.len - 28, "utf-8").get(buf, off + 28)
		};
	}
};
/**
* Chapter Track Reference Box (`chap`)
*/
var ChapterTrackReferenceBox = class {
	maxEntries;
	len;
	constructor(len, maxEntries = maxMp4StructureEntries) {
		this.maxEntries = maxEntries;
		this.len = len;
	}
	get(buf, off) {
		if (this.len % require_index.UINT32_BE.len !== 0) throw new Mp4ContentError("Invalid chapter track-reference length");
		const count = this.len / require_index.UINT32_BE.len;
		if (count > this.maxEntries) throw new Mp4ContentError(`Chapter track-reference count ${count} exceeds entry limit ${this.maxEntries}`);
		let dynOffset = 0;
		const trackIds = [];
		while (dynOffset < this.len) {
			trackIds.push(require_index.UINT32_BE.get(buf, off + dynOffset));
			dynOffset += 4;
		}
		return trackIds;
	}
};
// node_modules/music-metadata/lib/mp4/Atom.js
var maxAtomDepth = 64;
var userDataTerminatorLength = 4;
var Atom = class Atom {
	payloadLength;
	reserveAtom;
	static async readAtom(tokenizer, dataHandler, parent, remaining, reserveAtom = () => void 0) {
		let depth = 0;
		for (let ancestor = parent; ancestor; ancestor = ancestor.parent) if (++depth >= maxAtomDepth) throw new Mp4ContentError(`MP4 atom nesting exceeds limit ${maxAtomDepth}`);
		const offset = tokenizer.position;
		remaining = Math.min(remaining, (tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY) - offset);
		if (remaining < Header.len) throw new Mp4ContentError("Truncated atom header");
		const header = await tokenizer.readToken(Header);
		const extended = header.length === 1n;
		if (extended) {
			if (remaining < 16) throw new Mp4ContentError("Truncated extended atom header");
			header.length = await tokenizer.readToken(ExtendedSize);
		}
		const headerLength = extended ? 16 : 8;
		if ((extended || header.length !== 0n) && header.length < BigInt(headerLength)) throw new Mp4ContentError(`Invalid atom size: ${header.length}`);
		if (header.length > BigInt(Number.MAX_SAFE_INTEGER)) throw new Mp4ContentError(`Atom size exceeds Number.MAX_SAFE_INTEGER: ${header.length}`);
		const length = header.length === 0n ? remaining : Number(header.length);
		if (length > remaining) throw new Mp4ContentError(`Atom '${header.name}' at offset ${offset} exceeds remaining bytes: ${header.length} > ${remaining}`);
		const payloadLength = length - headerLength;
		reserveAtom();
		const atomBean = new Atom(header, extended, parent, payloadLength, reserveAtom);
		await atomBean.readData(tokenizer, dataHandler, payloadLength);
		return atomBean;
	}
	atomPath;
	header;
	extended;
	parent;
	constructor(header, extended, parent, payloadLength, reserveAtom = () => void 0) {
		this.payloadLength = payloadLength;
		this.reserveAtom = reserveAtom;
		this.header = header;
		this.extended = extended;
		this.parent = parent;
		this.atomPath = (this.parent ? `${this.parent.atomPath}.` : "") + this.header.name;
	}
	getHeaderLength() {
		return this.extended ? 16 : 8;
	}
	getPayloadLength() {
		return this.payloadLength;
	}
	async readAtoms(tokenizer, dataHandler, size) {
		while (size > 0) {
			if (size === Number.POSITIVE_INFINITY) {
				const header = new Uint8Array(Header.len);
				const bytesRead = await tokenizer.peekBuffer(header, { mayBeLess: true });
				if (bytesRead === 0) return;
				if (bytesRead < Header.len) {
					if (this.isUserDataTerminator(header, bytesRead)) {
						await tokenizer.ignore(bytesRead);
						return;
					}
					throw new Mp4ContentError("Truncated atom header");
				}
			}
			if (size === userDataTerminatorLength && this.header.name === "udta") {
				const remainder = new Uint8Array(userDataTerminatorLength);
				const bytesRead = await tokenizer.peekBuffer(remainder, { mayBeLess: true });
				if (this.isUserDataTerminator(remainder, bytesRead)) {
					await tokenizer.ignore(bytesRead);
					return;
				}
			}
			const atomBean = await Atom.readAtom(tokenizer, dataHandler, this, size, this.reserveAtom);
			size = atomBean.header.length === 0n ? 0 : size - Number(atomBean.header.length);
		}
	}
	/** QuickTime: the user data list may end with a 32-bit zero */
	isUserDataTerminator(remainder, length) {
		return this.header.name === "udta" && length === userDataTerminatorLength && remainder.subarray(0, length).every((byte) => byte === 0);
	}
	async readData(tokenizer, dataHandler, remaining) {
		switch (this.header.name) {
			case "moov":
			case "udta":
			case "mdia":
			case "minf":
			case "stbl":
			case "<id>":
			case "ilst":
			case "tref":
			case "mvex":
			case "moof": return this.readAtoms(tokenizer, dataHandler, remaining);
			case "meta": {
				if (remaining < 8) throw new Mp4ContentError("Truncated meta atom");
				const paddingLength = (await tokenizer.peekToken(Header)).name === "hdlr" ? 0 : 4;
				await tokenizer.ignore(paddingLength);
				return this.readAtoms(tokenizer, dataHandler, remaining - paddingLength);
			}
			default: return dataHandler(this, remaining);
		}
	}
};
// node_modules/music-metadata/lib/mp4/ChapterEdit.js
/** Map a simple, unit-rate edit list to its presentation interval in chapter media ticks. */
function chapterEditBounds(data, movieScale, mediaScale) {
	if (!data || data.length < 8 || !Number.isSafeInteger(movieScale) || movieScale <= 0 || !Number.isSafeInteger(mediaScale) || mediaScale <= 0) throw new Mp4ContentError("Unsupported chapter edit list");
	const version = data[0];
	const wide = version === 1;
	const width = wide ? 8 : 4;
	const entrySize = 2 * width + 4;
	const count = require_index.UINT32_BE.get(data, 4);
	if (version > 1 || require_index.UINT24_BE.get(data, 1) !== 0 || count < 1 || count > 2 || data.length !== 8 + count * entrySize) throw new Mp4ContentError("Unsupported chapter edit list");
	let delay = 0;
	let endTick = 0;
	let endRemainder = 0;
	for (let i = 0; i < count; i++) {
		const offset = 8 + i * entrySize;
		const duration = wide ? require_index.UINT64_BE.get(data, offset) : BigInt(require_index.UINT32_BE.get(data, offset));
		const mediaTime = wide ? Number(require_index.INT64_BE.get(data, offset + width)) : require_index.INT32_BE.get(data, offset + width);
		if (require_index.UINT32_BE.get(data, offset + 2 * width) !== 65536) throw new Mp4ContentError("Unsupported chapter edit list");
		if (count === 2 && i === 0 && mediaTime === -1) {
			const product = duration * BigInt(mediaScale);
			const divisor = BigInt(movieScale);
			const ticks = product / divisor;
			if (product % divisor !== 0n || ticks > BigInt(Number.MAX_SAFE_INTEGER)) throw new Mp4ContentError("Unsafe chapter edit timestamp");
			delay = Number(ticks);
		} else if (i !== count - 1 || mediaTime !== 0) throw new Mp4ContentError("Unsupported chapter edit list");
		else {
			const divisor = BigInt(movieScale);
			const product = BigInt(delay) * divisor + duration * BigInt(mediaScale);
			if (product > BigInt(Number.MAX_SAFE_INTEGER) * divisor) throw new Mp4ContentError("Unsafe chapter edit timestamp");
			endTick = Number(product / divisor);
			endRemainder = Number(product % divisor);
		}
	}
	return {
		start: delay,
		endTick,
		endRemainder
	};
}
// node_modules/music-metadata/lib/mp4/MP4Parser.js
var tagFormat = "iTunes";
/** A title sample starts with a 16-bit length and the title; modifier atoms such as `encd` follow */
var maxChapterTitleBytes = 65537;
var encoderDict = {
	raw: {
		lossy: false,
		format: "raw"
	},
	MAC3: {
		lossy: true,
		format: "MACE 3:1"
	},
	MAC6: {
		lossy: true,
		format: "MACE 6:1"
	},
	ima4: {
		lossy: true,
		format: "IMA 4:1"
	},
	ulaw: {
		lossy: true,
		format: "uLaw 2:1"
	},
	alaw: {
		lossy: true,
		format: "uLaw 2:1"
	},
	Qclp: {
		lossy: true,
		format: "QUALCOMM PureVoice"
	},
	".mp3": {
		lossy: true,
		format: "MPEG-1 layer 3"
	},
	samr: {
		lossy: true,
		format: "AMR"
	},
	sawb: {
		lossy: true,
		format: "AMR-WB"
	},
	alac: {
		lossy: false,
		format: "ALAC"
	},
	"ac-3": {
		lossy: true,
		format: "AC-3"
	},
	"ac-4": {
		lossy: true,
		format: "AC-4"
	},
	"ec-3": {
		lossy: true,
		format: "E-AC-3"
	},
	fLaC: {
		lossy: false,
		format: "FLAC"
	},
	Opus: {
		lossy: true,
		format: "Opus"
	},
	mp4a: {
		lossy: true,
		format: "MPEG-4/AAC"
	},
	mp4s: {
		lossy: true,
		format: "MP4S"
	},
	c608: {
		lossy: true,
		format: "CEA-608"
	},
	c708: {
		lossy: true,
		format: "CEA-708"
	}
};
/** Chapter offsets can be revisited even when the total input size is unknown. */
function supportsSeeking(tokenizer) {
	return tokenizer.supportsRandomAccess() && "setPosition" in tokenizer && typeof tokenizer.setPosition === "function";
}
/**
* Determine if a track carries audio.
*
* Ref: ISO/IEC 14496-12, 8.5.2: the sample entries in a sample description box are track-type specific,
* selected by the handler type of the enclosing track. Only an audio track holds an AudioSampleEntry.
* Both the 'soun' and 'audi' handler types are treated as audio.
*
* Falls back to the sample description when no handler box was found, preserving the previous behavior.
*/
function isAudioTrack(track) {
	const [ssd] = track.soundSampleDescription ?? [];
	if (!ssd) return false;
	if (track.handler) return track.handler.handlerType === "soun" || track.handler.handlerType === "audi";
	return !!ssd.description && ssd.description.numAudioChannels > 0;
}
/**
* MPEG audio within an `mp4a` sample entry, by its object type indication (ISO/IEC 14496-1).
* It covers layers I to III, layer III is the one used in practice: https://www.w3.org/TR/webcodecs-mp3-codec-registration/
*/
var mpegAudioEncoders = {
	105: {
		lossy: true,
		format: "MPEG-2 layer 3"
	},
	107: {
		lossy: true,
		format: "MPEG-1 layer 3"
	}
};
/**
* Channel count from an AAC-LC AudioSpecificConfig (ISO/IEC 14496-3). The count in the
* sample entry is not reliable for AAC: some encoders leave it at the default of 2.
*/
function readAacLcChannels(objectType, config) {
	if (objectType !== 2 || config.length < 2) return;
	const frequencyIndex = (config[0] & 7) << 1 | config[1] >>> 7;
	let channelConfigByte = 1;
	if (frequencyIndex === 15) {
		if (config.length < 5) return;
		channelConfigByte = 4;
	}
	const channelConfig = config[channelConfigByte] >>> 3 & 15;
	if (channelConfig >= 1 && channelConfig <= 7) return channelConfig === 7 ? 8 : channelConfig;
	if (channelConfig === 0 && config.length > channelConfigByte + 1) {
		const pceByte = channelConfigByte + 1;
		if ((config[pceByte] & 128) !== 0) {
			if (config[pceByte] >>> 6 === 0) {
				const channels = config[pceByte] >> 1 & 7;
				if (channels > 0) return channels;
			}
		}
	}
}
var MP4Parser = class MP4Parser extends require_BasicParser.BasicParser {
	maxChapterCount = require_index.getMaxChapterCount(this.options);
	static read_BE_Integer(array, signed) {
		const integerType = (signed ? "INT" : "UINT") + array.length * 8 + (array.length > 1 ? "_BE" : "");
		const token = require_index.lib_exports[integerType];
		if (!token) throw new Mp4ContentError(`Token for integer type not found: "${integerType}"`);
		return Number(token.get(array, 0));
	}
	validatePayloadLength(length) {
		require_index.validateAllocation(length, this.options, (message) => new Mp4ContentError(message));
	}
	async readToken(token, position) {
		return require_index.readToken(this.tokenizer, token, this.options, position, (message) => new Mp4ContentError(message));
	}
	movieHeader;
	trackDefaults = /* @__PURE__ */ new Map();
	tracks = /* @__PURE__ */ new Map();
	mediaDataRanges = [];
	/** Whether the fragment index may still be used to skip movie fragments */
	fragmentIndexUsable = false;
	/** The movie fragments skipped with the fragment index */
	skippedFragments;
	/** The tracks of the movie fragments read since fragments were skipped */
	fragmentTracks = /* @__PURE__ */ new Set();
	/** The fragment statistics of each track, when fragments were skipped */
	statisticsBeforeSkipping = /* @__PURE__ */ new Map();
	/** Whether a fragment read after the skipped fragments continues their timing */
	skippedTimingNeeded = false;
	/** Whether only movie fragments are handled */
	fragmentsOnly = false;
	streamedChapters = /* @__PURE__ */ new Map();
	streamedChapterCount;
	neroChapters = [];
	neroChaptersComplete = false;
	/** The chapters of the QuickTime chapter track, published once their audio sample offsets are known */
	quickTimeChapters;
	hasVideoTrack = false;
	hasAudioTrack = false;
	remainingAtoms = 0;
	maxMetadataEntries = 0;
	metadataKeys = /* @__PURE__ */ new WeakMap();
	pendingTags = [];
	async parse() {
		this.hasVideoTrack = false;
		this.hasAudioTrack = false;
		this.maxMetadataEntries = require_index.getMaxMetadataEntries(this.options);
		this.remainingAtoms = maxMp4StructureEntries;
		this.tracks.clear();
		this.mediaDataRanges = [];
		this.streamedChapters.clear();
		this.streamedChapterCount = void 0;
		this.neroChapters = [];
		this.neroChaptersComplete = false;
		this.quickTimeChapters = void 0;
		this.trackDefaults.clear();
		this.movieHeader = void 0;
		this.pendingTags = [];
		this.metadataKeys = /* @__PURE__ */ new WeakMap();
		this.skippedFragments = void 0;
		this.skippedTimingNeeded = false;
		this.fragmentsOnly = false;
		this.fragmentTracks.clear();
		this.fragmentIndexUsable = !this.options.duration && this.tokenizer.fileInfo.size !== void 0 && supportsSeeking(this.tokenizer);
		await this.parseRootAtoms(this.tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY);
		await this.parseSkippedFragments();
		if (this.mediaDataRanges.length > 0 && supportsSeeking(this.tokenizer)) {
			const tokenizer = this.tokenizer;
			const position = tokenizer.position;
			try {
				await this.parseChapters(this.mediaDataRanges);
			} finally {
				tokenizer.setPosition(position);
			}
		}
		if (this.streamedChapterCount !== void 0 && this.streamedChapters.size !== this.streamedChapterCount) {
			if (this.neroChapters.length === 0) throw new Mp4ContentError("Chapter chunk exceeding media data bounds");
			this.addWarning("Cannot read chapter track: Chapter chunk exceeding media data bounds");
		}
		const formatList = [];
		this.tracks.forEach((track) => {
			const trackFormats = [];
			for (const ssd of track.soundSampleDescription) {
				const encoderInfo = ssd.encoder ?? encoderDict[ssd.dataFormat];
				if (encoderInfo) trackFormats.push(encoderInfo.format);
			}
			if (trackFormats.length >= 1) formatList.push(trackFormats.join("/"));
		});
		if (formatList.length > 0) this.metadata.setFormat("codec", [...new Set(formatList)].join("+"));
		const audioTracks = [...this.tracks.values()].filter(isAudioTrack);
		for (const track of this.tracks.values()) this.calculateTrackTiming(track);
		for (const audioTrack of audioTracks) {
			const ssd = audioTrack.soundSampleDescription[0];
			this.metadata.setFormat("codecProfile", ssd.codecProfile);
			if (audioTracks.length > 1 && !(ssd.description && audioTrack.media.header)) {
				this.metadata.setFormat("sampleRate", void 0);
				this.metadata.setFormat("bitsPerSample", void 0);
				this.metadata.setFormat("numberOfChannels", void 0);
			}
			if (ssd.description && audioTrack.media.header) {
				this.metadata.setFormat("sampleRate", ssd.description.sampleRate);
				this.metadata.setFormat("bitsPerSample", ssd.description.sampleSize);
				this.metadata.setFormat("numberOfChannels", ssd.description.numAudioChannels);
				if (audioTrack.media.header.timeScale === 0 && audioTrack.timeToSampleTable.length > 0 && ssd.description.sampleRate > 0) audioTrack.duration = audioTrack.timeToSampleTable.map((ttstEntry) => ttstEntry.count * ttstEntry.duration).reduce((total, sampleSize) => total + sampleSize) / ssd.description.sampleRate;
			}
			const encoderInfo = ssd.encoder ?? encoderDict[ssd.dataFormat];
			if (encoderInfo) this.metadata.setFormat("lossless", !encoderInfo.lossy);
			else if (audioTracks.length > 1) this.metadata.setFormat("lossless", void 0);
		}
		if (audioTracks.length >= 1) {
			const firstAudioTrack = audioTracks[0];
			if (firstAudioTrack.duration) {
				this.metadata.setFormat("duration", firstAudioTrack.duration);
				if (firstAudioTrack.sizeInBytes) this.metadata.setFormat("bitrate", 8 * firstAudioTrack.sizeInBytes / firstAudioTrack.duration);
			}
		}
		for (const track of this.tracks.values()) this.metadata.addStreamInfo(this.getTrackInfo(track));
		this.setTrackKinds();
		const movieDuration = this.getDuration(this.movieHeader);
		const endTimes = [...this.tracks.values()].filter((track) => isAudioTrack(track) || track.handler?.handlerType === "vide").map((track) => track.endTime);
		const fragmented = [...this.tracks.values()].some((track) => track.fragmentStatistics);
		if ((movieDuration === void 0 || fragmented) && endTimes.length > 0 && endTimes.every((endTime) => endTime !== void 0)) this.metadata.setFormat("containerDuration", endTimes.reduce((maximum, endTime) => Math.max(maximum, endTime), movieDuration ?? 0));
		else if (movieDuration !== void 0) this.metadata.setFormat("containerDuration", movieDuration);
		const quickTimeChapters = this.quickTimeChapters;
		if (this.options.includeChapters && this.neroChapters.length > 0 && !quickTimeChapters?.some((chapter) => chapter.title)) {
			const finalChapter = this.neroChapters[this.neroChapters.length - 1];
			const duration = this.metadata.format.containerDuration ?? this.metadata.format.duration;
			if (this.neroChaptersComplete && duration !== void 0) {
				const end = Math.round(duration * (finalChapter.timeScale ?? 1));
				if (Number.isSafeInteger(end) && end > finalChapter.start) finalChapter.end = end;
			}
			this.metadata.setFormat("chapters", this.neroChapters);
		} else if (quickTimeChapters) {
			for (const chapter of quickTimeChapters) {
				const sampleOffset = this.chapterSampleOffset(chapter.start, chapter.timeScale, this.metadata.format.sampleRate);
				if (sampleOffset !== void 0) chapter.sampleOffset = sampleOffset;
			}
			this.metadata.setFormat("chapters", quickTimeChapters);
		}
	}
	/**
	* Read the boxes at the top level
	* @param remainingFileSize - Number of bytes to read, from the current position
	*/
	async parseRootAtoms(remainingFileSize) {
		while (remainingFileSize > 0) {
			try {
				if ((await this.tokenizer.peekToken(Header)).name === "\0\0\0\0") {
					const errMsg = `Error at offset=${this.tokenizer.position}: box.id=0`;
					this.addWarning(errMsg);
					break;
				}
			} catch (error) {
				if (error instanceof Error) {
					const errMsg = `Error at offset=${this.tokenizer.position}: ${error.message}`;
					this.addWarning(errMsg);
				} else throw error;
				break;
			}
			const atomsBeforeRoot = this.remainingAtoms;
			const rootAtom = await Atom.readAtom(this.tokenizer, (atom, remaining) => this.handleAtom(atom, remaining), null, remainingFileSize, () => this.reserveAtom());
			this.remainingAtoms = atomsBeforeRoot;
			if (rootAtom.header.name === "moov") this.setTrackKinds();
			remainingFileSize = rootAtom.header.length === 0n ? 0 : remainingFileSize - Number(rootAtom.header.length);
			if (rootAtom.header.name === "moof" && await this.skipIndexedFragments()) remainingFileSize = this.tokenizer.fileInfo.size - this.tokenizer.position;
			for (const tag of this.pendingTags) {
				let id = tag.id;
				if (tag.scope && id.length === 4 && id.charCodeAt(0) === 0) {
					const index = [...id].reduce((value, character) => value * 256 + character.charCodeAt(0), 0);
					const key = this.metadataKeys.get(tag.scope)?.[index - 1];
					if (key !== void 0) id = key;
					else this.addWarning(`Unresolved MP4 metadata key index ${index}`);
				}
				await this.metadata.addTag(tagFormat, id, tag.value);
			}
			this.pendingTags = [];
			this.metadataKeys = /* @__PURE__ */ new WeakMap();
		}
	}
	/**
	* Use the fragment random access index (mfra), at the end of the file, to skip movie fragments.
	* Called after a movie fragment: the first fragment of each track gives the start of its timing.
	* Continues at the last indexed fragment, which is at or before the last fragment of each indexed track.
	* @returns true if fragments are skipped
	*/
	async skipIndexedFragments() {
		const tokenizer = this.tokenizer;
		const size = tokenizer.fileInfo.size;
		if (!this.fragmentIndexUsable || size === void 0 || !supportsSeeking(tokenizer)) return false;
		const tracks = [...this.tracks.values()];
		if (this.options.includeChapters && tracks.some((track) => track.chapterList?.length)) {
			this.fragmentIndexUsable = false;
			return false;
		}
		if ([...this.trackDefaults.keys()].some((trackId) => !this.tracks.get(trackId)?.fragmentStatistics) || tracks.some((track) => track.sampleCount === 0 && !track.fragmentStatistics)) return false;
		this.fragmentIndexUsable = false;
		const position = tokenizer.position;
		let target;
		try {
			target = await this.readLastIndexedFragmentOffset(position, size);
		} finally {
			tokenizer.setPosition(target ?? position);
		}
		if (target === void 0) return false;
		this.skippedFragments = {
			offset: position,
			end: target
		};
		this.statisticsBeforeSkipping = new Map(tracks.flatMap((track) => track.fragmentStatistics ? [[track.header.trackId, { ...track.fragmentStatistics }]] : []));
		this.fragmentTracks.clear();
		return true;
	}
	/**
	* @param position - Offset after the movie fragments read
	* @param size - File size
	* @returns Offset of the last movie fragment each indexed track has an entry for, if beyond the given position
	*/
	async readLastIndexedFragmentOffset(position, size) {
		const tokenizer = this.tokenizer;
		const headerLength = Header.len;
		const offsetBoxLength = 16;
		if (size - position < headerLength + offsetBoxLength) return;
		const buffer = /* @__PURE__ */ new Uint8Array(24);
		const read = async (offset, length) => {
			tokenizer.setPosition(offset);
			return await tokenizer.readBuffer(buffer, {
				length,
				mayBeLess: true
			}) === length;
		};
		const boxName = () => require_index.textDecode(buffer.subarray(4, 8), "latin1");
		if (!await read(size - offsetBoxLength, offsetBoxLength) || require_index.UINT32_BE.get(buffer, 0) !== offsetBoxLength || boxName() !== "mfro") return;
		const indexOffset = size - require_index.UINT32_BE.get(buffer, 12);
		const indexEnd = size - offsetBoxLength;
		if (indexOffset < position || indexOffset + headerLength > indexEnd || !await read(indexOffset, headerLength) || require_index.UINT32_BE.get(buffer, 0) !== size - indexOffset || boxName() !== "mfra") return;
		let target;
		let offset = indexOffset + headerLength;
		for (let remainingBoxes = this.tracks.size + 1; offset + headerLength <= indexEnd; --remainingBoxes) {
			if (remainingBoxes === 0 || !await read(offset, headerLength)) return;
			const length = require_index.UINT32_BE.get(buffer, 0);
			if (length < headerLength || offset + length > indexEnd) return;
			if (boxName() === "tfra") {
				const entriesOffset = offset + headerLength + 16;
				if (entriesOffset > offset + length || !await read(offset + headerLength, 16)) return;
				const wide = buffer[0] === 1;
				const lengthSizes = require_index.UINT32_BE.get(buffer, 8);
				const entryCount = require_index.UINT32_BE.get(buffer, 12);
				const entryLength = (wide ? 16 : 8) + (lengthSizes >> 4 & 3) + (lengthSizes >> 2 & 3) + (lengthSizes & 3) + 3;
				if (entryCount > 0) {
					const lastEntry = entriesOffset + (entryCount - 1) * entryLength;
					if (lastEntry + entryLength > offset + length || !await read(lastEntry, wide ? 16 : 8)) return;
					const fragmentOffset = wide ? Number(require_index.UINT64_BE.get(buffer, 8)) : require_index.UINT32_BE.get(buffer, 4);
					target = Math.min(target ?? fragmentOffset, fragmentOffset);
				}
			}
			offset += length;
		}
		if (target === void 0 || target <= position || target + headerLength > indexOffset || !await read(target, headerLength) || boxName() !== "moof" || require_index.UINT32_BE.get(buffer, 0) < headerLength || target + require_index.UINT32_BE.get(buffer, 0) > indexOffset || !await read(position, headerLength)) return;
		const nextBoxLength = require_index.UINT32_BE.get(buffer, 0);
		return nextBoxLength >= headerLength && nextBoxLength < target - position ? target : void 0;
	}
	/**
	* Read every movie fragment after all, if the durations do not follow from the fragments read
	*/
	async parseSkippedFragments() {
		const skipped = this.skippedFragments;
		const tokenizer = this.tokenizer;
		if (!skipped || !supportsSeeking(tokenizer)) return;
		const before = this.statisticsBeforeSkipping;
		if (!this.skippedTimingNeeded && before.size === this.fragmentTracks.size && [...before.keys()].every((trackId) => this.fragmentTracks.has(trackId))) return;
		for (const track of this.tracks.values()) track.fragmentStatistics = before.get(track.header.trackId);
		this.skippedFragments = void 0;
		const end = tokenizer.position;
		tokenizer.setPosition(skipped.offset);
		try {
			await this.parseRootAtoms(skipped.end - skipped.offset);
			this.fragmentsOnly = true;
			tokenizer.setPosition(skipped.end);
			await this.parseRootAtoms(end - skipped.end);
		} finally {
			this.fragmentsOnly = false;
			tokenizer.setPosition(end);
		}
	}
	setTrackKinds() {
		this.metadata.setFormat("hasAudio", this.hasAudioTrack || [...this.tracks.values()].some(isAudioTrack));
		this.metadata.setFormat("hasVideo", this.hasVideoTrack);
	}
	async handleAtom(atom, remaining) {
		if (this.fragmentsOnly && !atom.atomPath.startsWith("moof")) {
			await this.tokenizer.ignore(remaining);
			return;
		}
		if (atom.header.name === "keys" && atom.parent?.header.name === "meta") return this.parseMetadataKeys(atom.parent, remaining);
		if (atom.parent) switch (atom.parent.header.name) {
			case "ilst":
			case "<id>": return this.parseMetadataItemData(atom);
			case "moov":
				switch (atom.header.name) {
					case "trak": return this.parseTrackBox(atom);
					case "udta": return this.parseTrackBox(atom);
				}
				break;
			case "moof": switch (atom.header.name) {
				case "traf": return this.parseTrackFragmentBox(atom);
			}
		}
		if ([
			"chap",
			"stsd",
			"stsz"
		].includes(atom.header.name)) {
			this.validatePayloadLength(remaining);
			if (atom.header.name === "stsd") await this.readToken(new StsdAtom(remaining, maxMp4StructureEntries));
			else if (atom.header.name === "stsz") await this.readToken(new StszAtom(remaining));
			else await this.tokenizer.ignore(remaining);
			this.addWarning(`Ignoring track-specific atom ${atom.atomPath} outside a track`);
			return;
		}
		if (this.atomParsers[atom.header.name]) {
			if (atom.header.name !== "mdat") this.validatePayloadLength(remaining);
			return this.atomParsers[atom.header.name](remaining);
		}
		await this.tokenizer.ignore(remaining);
	}
	reserveAtom() {
		if (this.remainingAtoms === 0) throw new Mp4ContentError("MP4 atom count exceeds entry limit");
		--this.remainingAtoms;
	}
	assertRetainedEntryCapacity(count, collection, limit = maxMp4StructureEntries) {
		if (count >= limit) throw new Mp4ContentError(`${collection} count exceeds entry limit ${limit}`);
	}
	async addTag(id, value, scope) {
		this.assertRetainedEntryCapacity(this.pendingTags.length, "MP4 metadata value", this.maxMetadataEntries);
		this.pendingTags.push({
			id,
			value,
			scope
		});
	}
	async parseMetadataKeys(scope, length) {
		if (length < 8) throw new Mp4ContentError("Truncated metadata keys header");
		const data = await this.readToken(new require_index.Uint8ArrayType(length));
		if (require_index.UINT32_BE.get(data, 0) !== 0) throw new Mp4ContentError("Unsupported metadata keys version or flags");
		const count = require_index.UINT32_BE.get(data, 4);
		if (count > this.maxMetadataEntries || count > Math.floor((length - 8) / 8)) throw new Mp4ContentError("Metadata keys count exceeds entry limit or payload bounds");
		const keys = [];
		let offset = 8;
		for (let index = 0; index < count; ++index) {
			if (offset + 8 > length) throw new Mp4ContentError("Truncated metadata key entry");
			const size = require_index.UINT32_BE.get(data, offset);
			if (size < 8 || size > length - offset) throw new Mp4ContentError("Invalid metadata key entry size");
			const namespace = new require_index.StringType(4, "latin1").get(data, offset + 4);
			keys.push(`${namespace}:${require_index.textDecode(data.subarray(offset + 8, offset + size))}`);
			offset += size;
		}
		if (offset !== length) throw new Mp4ContentError("Unexpected bytes after metadata keys");
		if (this.metadataKeys.has(scope)) this.addWarning("Duplicate MP4 metadata keys table; keeping the first table");
		else this.metadataKeys.set(scope, keys);
	}
	addWarning(message) {
		this.metadata.addWarning(message);
	}
	/**
	* Parse data of Meta-item-list-atom (item of 'ilst' atom)
	* @param metaAtom
	* Ref: https://developer.apple.com/library/content/documentation/QuickTime/QTFF/Metadata/Metadata.html#//apple_ref/doc/uid/TP40000939-CH1-SW8
	*/
	parseMetadataItemData(metaAtom) {
		let tagKey = metaAtom.header.name;
		let scope = metaAtom.parent;
		while (scope && scope.header.name !== "meta") scope = scope.parent;
		const indexed = scope !== null && tagKey.charCodeAt(0) === 0;
		return metaAtom.readAtoms(this.tokenizer, async (child) => {
			const payLoadLength = child.getPayloadLength();
			switch (child.header.name) {
				case "data": return this.parseValueAtom(tagKey, child, scope ?? void 0);
				case "name":
				case "mean":
				case "rate": {
					const name = await this.readToken(new NameAtom(payLoadLength));
					if (!indexed) tagKey += `:${name.name}`;
					break;
				}
				default: {
					const uint8Array = await this.readToken(new require_index.Uint8ArrayType(payLoadLength));
					this.addWarning(`Unsupported meta-item: ${tagKey}[${child.header.name}] => value=${require_index.uint8ArrayToHex(uint8Array)} ascii=${require_index.textDecode(uint8Array, "ascii")}`);
				}
			}
		}, metaAtom.getPayloadLength());
	}
	async parseValueAtom(tagKey, metaAtom, scope) {
		const length = metaAtom.getPayloadLength();
		if (length < DataAtomHeader.len) throw new Mp4ContentError("Truncated data atom header");
		const header = await this.readToken(DataAtomHeader);
		if (header.type.set !== 0) throw new Mp4ContentError(`Unsupported type-set != 0: ${header.type.set}`);
		const bodyLength = length - DataAtomHeader.len;
		if (this.options.skipCovers && (header.type.type === 13 || header.type.type === 14)) {
			const body = require_TokenizerView.createTokenizerView(this.tokenizer, bodyLength);
			try {
				await body.consumeRemainder();
			} finally {
				await body.close();
			}
			return;
		}
		this.validatePayloadLength(length);
		const dataAtom = {
			...header,
			value: await this.readToken(new require_index.Uint8ArrayType(bodyLength))
		};
		switch (dataAtom.type.type) {
			case 0:
				switch (tagKey) {
					case "trkn":
					case "disk": {
						const { value } = dataAtom;
						if (value.length >= 4) {
							const num = require_index.UINT16_BE.get(value, 2);
							const tag = value.length >= 6 ? `${num}/${require_index.UINT16_BE.get(value, 4)}` : `${num}`;
							await this.addTag(tagKey, tag, scope);
						}
						break;
					}
					case "gnre": {
						const genreInt = require_index.UINT8.get(dataAtom.value, 1);
						const genreStr = require_ID3v1Parser.Genres[genreInt - 1];
						await this.addTag(tagKey, genreStr, scope);
						break;
					}
					case "rate": {
						const rate = require_index.textDecode(dataAtom.value, "ascii");
						await this.addTag(tagKey, rate, scope);
						break;
					}
				}
				break;
			case 1:
			case 18:
				await this.addTag(tagKey, require_index.textDecode(dataAtom.value), scope);
				break;
			case 13:
				await this.addTag(tagKey, {
					format: "image/jpeg",
					data: Uint8Array.from(dataAtom.value)
				}, scope);
				break;
			case 14:
				await this.addTag(tagKey, {
					format: "image/png",
					data: Uint8Array.from(dataAtom.value)
				}, scope);
				break;
			case 21:
				await this.addTag(tagKey, MP4Parser.read_BE_Integer(dataAtom.value, true), scope);
				break;
			case 22:
				await this.addTag(tagKey, MP4Parser.read_BE_Integer(dataAtom.value, false), scope);
				break;
			case 65:
				await this.addTag(tagKey, require_index.INT8.get(dataAtom.value, 0), scope);
				break;
			case 66:
				await this.addTag(tagKey, require_index.INT16_BE.get(dataAtom.value, 0), scope);
				break;
			case 67:
				await this.addTag(tagKey, require_index.INT32_BE.get(dataAtom.value, 0), scope);
				break;
			default: this.addWarning(`atom key=${tagKey}, has unknown well-known-type (data-type): ${dataAtom.type.type}`);
		}
	}
	getDuration(header) {
		if (header && header.timeScale > 0 && header.duration > 0 && header.duration !== 0xffffffff && header.duration !== Number(18446744073709551615n)) return header.duration / header.timeScale;
	}
	calculateTrackTiming(track) {
		const timeScale = track.media.header?.timeScale;
		track.duration = this.getDuration(track.media.header);
		track.endTime = track.duration;
		let sampleCount = track.timeToSampleTable.reduce((sum, entry) => sum + entry.count, 0);
		let timeUnits = track.timeToSampleTable.reduce((sum, entry) => sum + entry.count * entry.duration, 0);
		const fragments = track.fragmentStatistics;
		if (fragments) {
			const size = (track.sizeInBytes ?? 0) + fragments.size;
			const sizesComplete = (track.sampleCount === 0 || track.sizeInBytes !== void 0) && fragments.sizesComplete && !this.skippedFragments;
			sampleCount = this.skippedFragments ? 0 : sampleCount + fragments.sampleCount;
			if (sizesComplete && Number.isSafeInteger(size)) track.sizeInBytes = size;
			else track.sizeInBytes = void 0;
			if (fragments.timingComplete && timeScale && fragments.start !== void 0 && Number.isSafeInteger(fragments.end)) {
				timeUnits += fragments.end - fragments.start;
				track.duration = Math.max(track.duration ?? 0, timeUnits / timeScale);
				track.endTime = Math.max(fragments.end / timeScale, track.duration);
			} else timeUnits = 0;
		} else if (track.duration === void 0 && timeScale && timeUnits > 0) {
			track.duration = timeUnits / timeScale;
			track.endTime = track.duration;
		}
		if (timeScale && timeUnits > 0 && sampleCount > 0 && Number.isSafeInteger(sampleCount)) track.frameRate = sampleCount * timeScale / timeUnits;
		if (track.duration === void 0 && this.movieHeader && track.header.duration > 0 && track.header.duration !== 0xffffffff && track.header.duration !== Number(18446744073709551615n) && this.movieHeader.timeScale > 0) {
			track.duration = track.header.duration / this.movieHeader.timeScale;
			track.endTime = track.duration;
		}
	}
	aggregateFragment(track, header, run, decodeTime) {
		if (run.sampleCount === 0) return;
		const defaults = this.trackDefaults.get(track.header.trackId);
		const fragments = track.fragmentStatistics ??= {
			cursor: track.timeToSampleTable.reduce((sum, entry) => sum + entry.count * entry.duration, 0),
			end: 0,
			sampleCount: 0,
			size: 0,
			timingComplete: true,
			sizesComplete: true
		};
		fragments.cursor = decodeTime ?? fragments.cursor;
		fragments.start = fragments.start === void 0 ? fragments.cursor : Math.min(fragments.start, fragments.cursor);
		const defaultDuration = header.defaultSampleDuration ?? defaults?.duration;
		const defaultSize = header.defaultSampleSize ?? defaults?.size;
		if (run.flags.sampleDurationPresent) {
			fragments.cursor += run.duration;
			fragments.timingComplete &&= run.timingComplete;
		} else if (defaultDuration !== void 0 && defaultDuration > 0) fragments.cursor += defaultDuration * run.sampleCount;
		else fragments.timingComplete = false;
		if (run.flags.sampleSizePresent) fragments.size += run.size;
		else if (defaultSize !== void 0) fragments.size += defaultSize * run.sampleCount;
		else fragments.sizesComplete = false;
		fragments.sampleCount += run.sampleCount;
		fragments.end = Math.max(fragments.end, fragments.cursor);
	}
	getTrackInfo(track) {
		const info = {
			id: track.header.trackId,
			flagEnabled: (track.header.flags & 1) !== 0
		};
		switch (track.handler?.handlerType) {
			case "soun":
			case "audi":
				info.type = require_index.TrackType.audio;
				break;
			case "vide":
				info.type = require_index.TrackType.video;
				break;
			case "text":
			case "sbtl":
			case "subt":
			case "clcp":
				info.type = require_index.TrackType.subtitle;
				break;
			case "meta":
			case "mdta":
				info.type = require_index.TrackType.metadata;
				break;
			default: if (isAudioTrack(track)) info.type = require_index.TrackType.audio;
		}
		const mediaHeader = track.media.header;
		if (mediaHeader) {
			if (mediaHeader.timeScale > 0) info.timeBase = {
				numerator: 1,
				denominator: mediaHeader.timeScale
			};
			const letters = [
				10,
				5,
				0
			].map((shift) => mediaHeader.language >> shift & 31);
			if (letters.every((letter) => letter >= 1 && letter <= 26)) info.language = String.fromCharCode(...letters.map((letter) => letter + 96));
		}
		if (track.duration !== void 0) info.duration = track.duration;
		const size = track.sizeInBytes;
		if (size !== void 0 && info.duration && info.duration > 0) info.bitrate = 8 * size / info.duration;
		const ssd = track.soundSampleDescription[0];
		if (ssd) {
			info.codecId = ssd.dataFormat;
			const encoder = ssd.encoder ?? encoderDict[ssd.dataFormat];
			info.codecName = encoder?.format ?? `<${ssd.dataFormat}>`;
			if (info.type === require_index.TrackType.audio) {
				if (encoder) info.lossless = !encoder.lossy;
				if (ssd.description) {
					info.audio = {};
					if (ssd.description.sampleRate > 0) info.audio.samplingFrequency = ssd.description.sampleRate;
					if (ssd.description.numAudioChannels > 0) info.audio.channels = ssd.description.numAudioChannels;
					if (ssd.description.sampleSize && ssd.description.sampleSize > 0) info.audio.bitDepth = ssd.description.sampleSize;
				}
			}
		}
		const description = track.sampleDescriptions?.[0]?.description;
		if (info.type === require_index.TrackType.video) {
			info.video = {};
			if (track.frameRate !== void 0) info.video.frameRate = track.frameRate;
			if (track.header.displayWidth && track.header.displayHeight) {
				info.video.displayWidth = track.header.displayWidth;
				info.video.displayHeight = track.header.displayHeight;
			}
			if (track.header.rotation) info.video.rotation = track.header.rotation;
		}
		if (info.video && description && description.length >= 20) {
			const pixelWidth = require_index.UINT16_BE.get(description, 16);
			const pixelHeight = require_index.UINT16_BE.get(description, 18);
			if (pixelWidth > 0 && pixelHeight > 0) {
				info.video.pixelWidth = pixelWidth;
				info.video.pixelHeight = pixelHeight;
			}
		}
		return info;
	}
	async parseTrackBox(trakBox) {
		const track = {
			media: {},
			soundSampleDescription: [],
			chunkOffsetTable: [],
			sampleSize: 0,
			sampleCount: 0,
			sampleSizeTable: [],
			sampleToChunkTable: [],
			timeToSampleTable: []
		};
		await trakBox.readAtoms(this.tokenizer, async (child) => {
			const payLoadLength = child.getPayloadLength();
			switch (child.header.name) {
				case "chap": {
					const chap = await this.readToken(new ChapterTrackReferenceBox(payLoadLength, maxMp4StructureEntries));
					track.chapterList = chap;
					break;
				}
				case "tkhd":
					track.header = await this.readToken(new TrackHeaderAtom(payLoadLength));
					break;
				case "edts":
					if (child.parent !== trakBox || child.parent.header.name !== "trak") {
						await this.handleAtom(child, payLoadLength);
						break;
					}
					if (this.options.includeChapters) {
						const end = this.tokenizer.position + payLoadLength;
						try {
							await child.readAtoms(this.tokenizer, async (edit) => {
								const length = edit.getPayloadLength();
								if (edit.header.name === "elst" && edit.parent === child) {
									if (length <= 48 && track.chapterEdits === void 0) {
										track.chapterEdits = await this.readToken(new require_index.Uint8ArrayType(length));
										return;
									}
									track.chapterEdits = null;
								}
								await this.tokenizer.ignore(length);
							}, payLoadLength);
						} catch (error) {
							if (!(error instanceof Mp4ContentError) || this.tokenizer.position > end) throw error;
							track.chapterEdits = null;
							await this.tokenizer.ignore(end - this.tokenizer.position);
						}
					} else await this.tokenizer.ignore(payLoadLength);
					break;
				case "hdlr":
					if (child.parent?.header.name !== "mdia" || child.parent.parent !== trakBox) {
						await this.tokenizer.ignore(payLoadLength);
						break;
					}
					track.handler = await this.readToken(new HandlerBox(payLoadLength));
					if (track.handler.handlerType === "audi" || track.handler.handlerType === "soun") this.hasAudioTrack = true;
					else if (track.handler.handlerType === "vide") this.hasVideoTrack = true;
					break;
				case "mdhd": {
					const mdhd_data = await this.readToken(new MdhdAtom(payLoadLength));
					track.media.header = mdhd_data;
					break;
				}
				case "stco":
				case "co64": {
					const token = child.header.name === "co64" ? new Co64Atom(payLoadLength, maxMp4StructureEntries) : new StcoAtom(payLoadLength, maxMp4StructureEntries);
					const stco = await this.readToken(token);
					track.chunkOffsetTable = stco.entries;
					break;
				}
				case "stsc": {
					const stsc = await this.readToken(new StscAtom(payLoadLength, maxMp4StructureEntries));
					track.sampleToChunkTable = stsc.entries;
					break;
				}
				case "stsd": {
					const stsd = await this.readToken(new StsdAtom(payLoadLength, maxMp4StructureEntries));
					track.sampleDescriptions = stsd.table;
					track.soundSampleDescription = stsd.table.map((dfEntry) => this.parseSoundSampleDescription(dfEntry));
					break;
				}
				case "stts": {
					const stts = await this.readToken(new SttsAtom(payLoadLength, maxMp4StructureEntries));
					track.timeToSampleTable = stts.entries;
					break;
				}
				case "stsz": {
					const stsz = await this.readToken(new StszAtom(payLoadLength, this.options.includeChapters ? this.maxChapterCount : 0));
					track.sampleSize = stsz.sampleSize;
					track.sampleCount = stsz.numberOfEntries;
					track.sampleSizeTable = stsz.entries;
					track.sizeInBytes = stsz.totalSize;
					break;
				}
				case "dinf":
				case "vmhd":
				case "smhd":
					await this.tokenizer.ignore(payLoadLength);
					break;
				default:
					if (child.parent?.header.name === "ilst" || child.parent?.header.name === "<id>" || child.header.name === "keys" && child.parent?.header.name === "meta") {
						await this.handleAtom(child, payLoadLength);
						break;
					}
					await this.tokenizer.ignore(payLoadLength);
			}
		}, trakBox.getPayloadLength());
		if (track.header) {
			if (!this.tracks.has(track.header.trackId)) this.assertRetainedEntryCapacity(this.tracks.size, "MP4 track");
			this.tracks.set(track.header.trackId, {
				...track,
				header: track.header
			});
		}
	}
	async parseTrackFragmentBox(trafBox) {
		let tfhd;
		let decodeTime;
		const runs = [];
		let remainingSamples = maxMp4StructureEntries;
		await trafBox.readAtoms(this.tokenizer, async (child) => {
			const length = child.getPayloadLength();
			switch (child.header.name) {
				case "tfhd":
					tfhd = await this.readToken(new TrackFragmentHeaderBox(length));
					break;
				case "tfdt": {
					const data = await this.readToken(new require_index.Uint8ArrayType(length));
					if (length < 4 || data[0] === 0 && length < 8 || data[0] === 1 && length < 12) throw new Mp4ContentError("Truncated tfdt box");
					if (data[0] === 0) decodeTime = require_index.UINT32_BE.get(data, 4);
					else if (data[0] === 1) decodeTime = Number(require_index.UINT64_BE.get(data, 4));
					else throw new Mp4ContentError("Invalid tfdt version");
					if (!Number.isSafeInteger(decodeTime)) throw new Mp4ContentError("Unsafe tfdt decode time");
					break;
				}
				case "trun": {
					const run = await this.readToken(new TrackRunBox(length, remainingSamples));
					remainingSamples -= run.explicitSampleCount;
					runs.push(run);
					break;
				}
				default: await this.tokenizer.ignore(length);
			}
		}, trafBox.getPayloadLength());
		if (tfhd) {
			const track = this.tracks.get(tfhd.trackId);
			if (track && decodeTime === void 0) this.fragmentIndexUsable = false;
			const untimed = decodeTime === void 0;
			if (runs.some((run) => run.sampleCount > 0)) this.fragmentTracks.add(tfhd.trackId);
			for (const run of runs) {
				if (track) this.aggregateFragment(track, tfhd, run, decodeTime);
				if (run.sampleCount > 0) decodeTime = void 0;
			}
			if (untimed && track && this.skippedFragments) this.skippedTimingNeeded = true;
		}
	}
	atomParsers = {
		/**
		* Parse movie header (mvhd) atom
		* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap2/qtff2.html#//apple_ref/doc/uid/TP40000939-CH204-56313
		*/
		mvhd: async (len) => {
			const mvhd = await this.readToken(new MvhdAtom(len));
			this.movieHeader = mvhd;
			this.metadata.setFormat("creationTime", mvhd.creationTime);
			this.metadata.setFormat("modificationTime", mvhd.modificationTime);
		},
		chpl: async (len) => {
			if (this.options.includeChapters) {
				const token = new ChapterListAtom(len, this.maxChapterCount, () => {
					this.addWarning(`Chapter count exceeds the ${this.maxChapterCount} chapter limit`);
				});
				this.neroChapters = await this.readToken(token);
				this.neroChaptersComplete = token.isComplete;
			} else await this.tokenizer.ignore(len);
		},
		trex: async (len) => {
			const data = await this.readToken(new require_index.Uint8ArrayType(len));
			if (len < 24) throw new Mp4ContentError("Truncated trex box");
			const trackId = require_index.UINT32_BE.get(data, 4);
			if (!this.trackDefaults.has(trackId)) this.assertRetainedEntryCapacity(this.trackDefaults.size, "MP4 track-default");
			this.trackDefaults.set(trackId, {
				duration: require_index.UINT32_BE.get(data, 12),
				size: require_index.UINT32_BE.get(data, 16)
			});
		},
		/**
		* Parse mdat atom.
		* Will scan for chapters
		*/
		mdat: async (len) => {
			const range = {
				offset: this.tokenizer.position,
				end: this.tokenizer.position + len
			};
			if (this.options.includeChapters) {
				if (supportsSeeking(this.tokenizer)) {
					this.assertRetainedEntryCapacity(this.mediaDataRanges.length, "MP4 media-data range");
					this.mediaDataRanges.push(range);
				} else await this.parseChapters([range], true);
			}
			await this.tokenizer.ignore(range.end - this.tokenizer.position);
		},
		ftyp: async (len) => {
			if (len < 8 || len % ftyp.len !== 0) throw new Mp4ContentError(`Invalid ftyp payload length: ${len}`);
			const typeCount = len / ftyp.len;
			if (typeCount > 5e6) throw new Mp4ContentError(`ftyp entry count ${typeCount} exceeds entry limit ${maxMp4StructureEntries}`);
			const types = [];
			while (len > 0) {
				const ftype = await this.readToken(ftyp);
				len -= ftyp.len;
				const value = ftype.type.replace(/\W/g, "");
				if (value.length > 0) types.push(value);
			}
			const x = [...new Set(types)].join("/");
			this.metadata.setFormat("container", x);
		},
		date: async (len) => {
			const date = await this.readToken(new require_index.StringType(len, "utf-8"));
			await this.addTag("date", date);
		}
	};
	/**
	* @param sampleDescription
	* Ref: https://developer.apple.com/library/archive/documentation/QuickTime/QTFF/QTFFChap3/qtff3.html#//apple_ref/doc/uid/TP40000939-CH205-128916
	*/
	parseSoundSampleDescription(sampleDescription) {
		const ssd = {
			dataFormat: sampleDescription.dataFormat,
			dataReferenceIndex: sampleDescription.dataReferenceIndex
		};
		let offset = 0;
		const { description } = sampleDescription;
		if (description && description.length >= SoundSampleDescriptionVersion.len) {
			const version = SoundSampleDescriptionVersion.get(description, offset);
			offset += SoundSampleDescriptionVersion.len;
			if (version.version === 0 || version.version === 1) {
				if (description.length >= offset + SoundSampleDescriptionV0.len) {
					ssd.description = SoundSampleDescriptionV0.get(description, offset);
					if (ssd.dataFormat === "mp4a") {
						const childOffset = offset + SoundSampleDescriptionV0.len + (version.version === 1 ? 16 : 0);
						if (childOffset > description.length) throw new Mp4ContentError("Truncated mp4a sound sample description");
						const audioConfig = this.readAudioConfig(description, childOffset);
						ssd.encoder = audioConfig?.encoder;
						if (audioConfig?.objectType === 36) ssd.encoder = {
							format: "MPEG-4/ALS",
							lossy: false
						};
						if (audioConfig?.objectType === 42) ssd.codecProfile = "xHE-AAC";
						if (audioConfig?.channels) ssd.description.numAudioChannels = audioConfig.channels;
					}
				}
			}
		}
		return ssd;
	}
	/** Read codec configuration only inside the bounded AudioSampleEntry child boxes. */
	readAudioConfig(data, offset) {
		while (offset < data.length) {
			this.reserveAtom();
			if (data.length - offset < 8) throw new Mp4ContentError("Truncated mp4a child box header");
			let size = require_index.UINT32_BE.get(data, offset);
			const name = Header.get(data, offset).name;
			let headerSize = 8;
			if (size === 1) {
				if (data.length - offset < 16) throw new Mp4ContentError("Truncated mp4a extended child box header");
				const extendedSize = require_index.UINT64_BE.get(data, offset + 8);
				if (extendedSize > BigInt(data.length - offset)) throw new Mp4ContentError("mp4a child box exceeds sample entry");
				size = Number(extendedSize);
				headerSize = 16;
			} else if (size === 0) size = data.length - offset;
			if (size < headerSize || size > data.length - offset) throw new Mp4ContentError("Invalid mp4a child box size");
			if (name === "esds") return this.readEsdsAudioConfig(data.subarray(offset + headerSize, offset + size));
			offset += size;
		}
	}
	/** ISO/IEC 14496-1 descriptor sizes have at most four base-128 bytes. */
	*readDescriptors(data, offset) {
		while (offset < data.length) {
			this.reserveAtom();
			const tag = data[offset++];
			let size = 0;
			for (let i = 0;; i++) {
				if (offset >= data.length || i === 4) throw new Mp4ContentError("Truncated or invalid MPEG-4 descriptor length");
				const byte = data[offset++];
				size = size << 7 | byte & 127;
				if (!(byte & 128)) break;
			}
			if (size > data.length - offset) throw new Mp4ContentError("MPEG-4 descriptor exceeds its parent");
			yield {
				tag,
				body: data.subarray(offset, offset + size)
			};
			offset += size;
		}
	}
	readEsdsAudioConfig(data) {
		if (data.length < 4) throw new Mp4ContentError("Truncated esds full-box header");
		for (const es of this.readDescriptors(data, 4)) {
			if (es.tag !== 3) continue;
			if (es.body.length < 3) throw new Mp4ContentError("Truncated ES descriptor");
			const flags = es.body[2];
			let offset = 3 + (flags & 128 ? 2 : 0);
			if (flags & 64) {
				if (offset >= es.body.length) throw new Mp4ContentError("Truncated ES URL length");
				offset += 1 + es.body[offset];
			}
			offset += flags & 32 ? 2 : 0;
			if (offset > es.body.length) throw new Mp4ContentError("Truncated optional ES descriptor fields");
			for (const decoder of this.readDescriptors(es.body, offset)) {
				if (decoder.tag !== 4) continue;
				if (decoder.body.length < 13) throw new Mp4ContentError("Truncated decoder configuration");
				const [objectTypeIndication, streamType] = decoder.body;
				if (streamType >>> 2 !== 5) continue;
				const encoder = mpegAudioEncoders[objectTypeIndication];
				if (encoder) return { encoder };
				if (objectTypeIndication !== 64) continue;
				for (const specific of this.readDescriptors(decoder.body, 13)) {
					if (specific.tag !== 5) continue;
					if (specific.body.length === 0 || specific.body[0] >>> 3 === 31 && specific.body.length < 2) throw new Mp4ContentError("Truncated AudioSpecificConfig object type");
					const type = specific.body[0] >>> 3;
					if (type === 31) return { objectType: 32 + ((specific.body[0] & 7) << 3) + (specific.body[1] >>> 5) };
					return {
						objectType: type,
						channels: readAacLcChannels(type, specific.body)
					};
				}
			}
		}
	}
	async parseChapters(mediaDataRanges, forwardOnly = false) {
		for (const track of this.tracks.values()) for (const id of track.chapterList ?? []) {
			const chapterTrack = this.tracks.get(id);
			if (!chapterTrack || chapterTrack === track || chapterTrack.handler && !["text", "sbtl"].includes(chapterTrack.handler.handlerType)) continue;
			try {
				await this.parseChapterTrack(chapterTrack, mediaDataRanges, forwardOnly);
			} catch (error) {
				if (this.neroChapters.length === 0 || !(error instanceof Mp4ContentError)) throw error;
				this.streamedChapterCount = void 0;
				this.streamedChapters.clear();
				this.addWarning(`Cannot read chapter track: ${error.message}`);
			}
			return;
		}
	}
	async parseChapterTrack(chapterTrack, mediaDataRanges, forwardOnly) {
		const timeScale = chapterTrack.media.header?.timeScale;
		if (timeScale === void 0 || timeScale <= 0) throw new Mp4ContentError("Invalid chapter track timescale");
		const sampleCount = Math.min(chapterTrack.sampleCount, this.maxChapterCount);
		if (chapterTrack.sampleCount > this.maxChapterCount) this.addWarning(`Chapter count exceeds the ${this.maxChapterCount} chapter limit`);
		const chapters = [];
		let selectedSampleCount = 0;
		let sampleIndex = 0;
		let timeRun = 0;
		let samplesInTimeRun = chapterTrack.timeToSampleTable[0]?.count ?? 0;
		let start = 0;
		const movieScale = this.movieHeader?.timeScale ?? 0;
		let editEndTick = Number.POSITIVE_INFINITY;
		let editEndRemainder = 0;
		let selectionEnd = Number.POSITIVE_INFINITY;
		if (chapterTrack.chapterEdits !== void 0) try {
			const bounds = chapterEditBounds(chapterTrack.chapterEdits, movieScale, timeScale);
			start = bounds.start;
			editEndTick = bounds.endTick;
			editEndRemainder = bounds.endRemainder;
			selectionEnd = editEndTick + (editEndRemainder > 0 ? 1 : 0);
		} catch (error) {
			if (!(error instanceof Mp4ContentError)) throw error;
			this.addWarning(`Cannot map chapter edit list: ${error.message}; retaining unedited chapter timestamps`);
		}
		let mediaStart = start;
		const chunkRuns = chapterTrack.sampleToChunkTable;
		for (let run = 0; run < chunkRuns.length && sampleIndex < sampleCount; ++run) {
			const { firstChunk, samplesPerChunk } = chunkRuns[run];
			const nextFirstChunk = chunkRuns[run + 1]?.firstChunk ?? chapterTrack.chunkOffsetTable.length + 1;
			if (run === 0 && firstChunk !== 1 || firstChunk < 1 || samplesPerChunk === 0 || nextFirstChunk <= firstChunk || nextFirstChunk > chapterTrack.chunkOffsetTable.length + 1) throw new Mp4ContentError("Invalid chapter sample-to-chunk table");
			for (let chunk = firstChunk - 1; chunk < nextFirstChunk - 1 && sampleIndex < sampleCount; ++chunk) {
				let offset = chapterTrack.chunkOffsetTable[chunk];
				for (let sample = 0; sample < samplesPerChunk && sampleIndex < sampleCount; ++sample) {
					while (samplesInTimeRun === 0 && timeRun < chapterTrack.timeToSampleTable.length) samplesInTimeRun = chapterTrack.timeToSampleTable[++timeRun]?.count ?? 0;
					const timing = chapterTrack.timeToSampleTable[timeRun];
					if (!timing) throw new Mp4ContentError("Missing chapter sample timing");
					const size = chapterTrack.sampleSize || chapterTrack.sampleSizeTable[sampleIndex];
					const selected = start < selectionEnd || timing.duration === 0 && editEndRemainder === 0 && mediaStart === editEndTick;
					const clipped = selected && timing.duration >= selectionEnd - start;
					let nextStart = start;
					if (selected) {
						++selectedSampleCount;
						nextStart = clipped ? selectionEnd : start + timing.duration;
						if (!Number.isSafeInteger(nextStart)) throw new Mp4ContentError("Chapter end exceeds Number.MAX_SAFE_INTEGER");
					}
					const deferred = forwardOnly && (this.streamedChapters.has(sampleIndex) || offset >= mediaDataRanges[0].end);
					if (selected && !deferred) {
						if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || size < 0 || !mediaDataRanges.some((range) => offset >= range.offset && size <= range.end - offset)) throw new Mp4ContentError("Chapter chunk exceeding media data bounds");
						if (forwardOnly && offset < this.tokenizer.position) throw new Mp4ContentError("Chapter chunk exceeding media data bounds");
						const chapter = {
							title: size < 2 ? "" : await this.readToken(new ChapterText(Math.min(size, maxChapterTitleBytes)), offset),
							timeScale,
							start
						};
						if (clipped) {
							const end = editEndTick + editEndRemainder / movieScale;
							if (end > start) chapter.end = end;
						} else chapter.end = nextStart;
						if (forwardOnly) this.streamedChapters.set(sampleIndex, chapter);
						else chapters.push(chapter);
					}
					offset += size;
					start = nextStart;
					mediaStart += timing.duration;
					--samplesInTimeRun;
					++sampleIndex;
				}
			}
		}
		if (sampleIndex < sampleCount) throw new Mp4ContentError("Missing chapter sample-to-chunk entries");
		if (forwardOnly) this.streamedChapterCount = selectedSampleCount;
		if (!forwardOnly) this.quickTimeChapters = chapters;
		else if (this.streamedChapters.size === selectedSampleCount) this.quickTimeChapters = [...this.streamedChapters].sort(([left], [right]) => left - right).map(([, chapter]) => chapter);
	}
	/** Audio sample numbers follow the chapter timeline. */
	chapterSampleOffset(start, timeScale, sampleRate) {
		if (sampleRate === void 0 || !Number.isFinite(sampleRate) || sampleRate <= 0 || start < 0) return;
		let rate = sampleRate;
		let denominator = 1n;
		for (let bits = 0; !Number.isInteger(rate) && bits < 64; ++bits) {
			rate *= 2;
			denominator *= 2n;
		}
		let sampleOffset;
		if (Number.isInteger(rate) && Number.isInteger(start) && Number.isInteger(timeScale)) {
			const divisor = BigInt(timeScale) * denominator;
			const numerator = BigInt(start) * BigInt(rate);
			sampleOffset = Number((2n * numerator + divisor) / (2n * divisor));
		} else sampleOffset = Math.round(start / timeScale * sampleRate);
		return Number.isSafeInteger(sampleOffset) ? sampleOffset : void 0;
	}
};
exports.MP4Parser = MP4Parser;
