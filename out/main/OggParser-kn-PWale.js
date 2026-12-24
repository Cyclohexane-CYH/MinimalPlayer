const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_VorbisTag = require("./VorbisTag-CtkDdvqS.js");
// node_modules/music-metadata/lib/ogg/OggStreamMetadata.js
/** Keep format values local to a logical stream while sharing tags and warnings. */
var OggStreamMetadata = class extends require_index.MetadataCollector {
	parent;
	constructor(parent) {
		super();
		this.parent = parent;
		this.native = parent.native;
		this.quality = parent.quality;
	}
	setFormat(key, value) {
		super.setFormat(key, value);
		if (key !== "hasAudio" && key !== "hasVideo" || value === true) this.parent.setFormat(key, value);
	}
	registerTagType(tagType) {
		this.parent.registerTagType(tagType);
	}
	addTag(tagType, tagId, value) {
		return this.parent.addTag(tagType, tagId, value);
	}
	addNativeTag(tagType, tagId, value) {
		this.parent.addNativeTag(tagType, tagId, value);
	}
	addWarning(warning) {
		this.parent.addWarning(warning);
	}
};
// node_modules/music-metadata/lib/ogg/OggToken.js
var PageHeader = {
	len: 27,
	get: (buf, off) => {
		const granulePosition = require_index.UINT64_LE.get(buf, off + 6);
		return {
			capturePattern: new require_index.StringType(4, "latin1").get(buf, off),
			version: require_index.UINT8.get(buf, off + 4),
			headerType: {
				continued: require_index.getBit(buf, off + 5, 0),
				firstPage: require_index.getBit(buf, off + 5, 1),
				lastPage: require_index.getBit(buf, off + 5, 2)
			},
			absoluteGranulePosition: granulePosition === 18446744073709551615n ? -1 : Number(granulePosition),
			streamSerialNumber: require_index.UINT32_LE.get(buf, off + 14),
			pageSequenceNo: require_index.UINT32_LE.get(buf, off + 18),
			pageChecksum: require_index.UINT32_LE.get(buf, off + 22),
			page_segments: require_index.UINT8.get(buf, off + 26)
		};
	}
};
var SegmentTable = class {
	len;
	constructor(header) {
		this.len = header.page_segments;
	}
	get(buf, off) {
		const lacingValues = Uint8Array.from(buf.subarray(off, off + this.len));
		return {
			totalPageSize: lacingValues.reduce((sum, length) => sum + length, 0),
			lacingValues
		};
	}
};
// node_modules/music-metadata/lib/ogg/vorbis/VorbisStream.js
var VorbisContentError = class extends require_index.makeUnexpectedFileContentError("Vorbis") {};
/**
* Vorbis 1 Parser.
* Used by OggStream
*/
var VorbisStream = class {
	pageSegments = [];
	bufferedPageLength = 0;
	metadata;
	options;
	lastPageHeader;
	parsePacketsOnPageEnd = false;
	maxBufferedSegments;
	durationOnLastPage = true;
	isMetadataComplete = false;
	constructor(metadata, options) {
		this.metadata = metadata;
		this.options = options;
		this.maxBufferedSegments = require_index.getMaxMetadataEntries(options);
	}
	/**
	* Vorbis 1 parser
	* @param header Ogg Page Header
	* @param pageData Page data
	*/
	async parsePage(header, pageData, lacingValues) {
		this.lastPageHeader = header;
		if (header.headerType.firstPage) this.parseFirstPage(header, pageData);
		else {
			const eager = this.parsePacketsOnPageEnd && lacingValues !== void 0;
			if (header.headerType.continued && this.pageSegments.length === 0) throw new VorbisContentError("Cannot continue on previous page");
			if (!header.headerType.continued) await this.flush();
			if (!header.headerType.lastPage || header.headerType.continued || eager) {
				require_index.validateAllocation(this.bufferedPageLength + pageData.length, this.options);
				if (header.headerType.continued && this.pageSegments.length >= this.maxBufferedSegments) throw new VorbisContentError("Buffered Ogg page count exceeds entry limit");
				this.pageSegments.push(pageData);
				this.bufferedPageLength += pageData.length;
			}
			if (header.headerType.lastPage || eager && lacingValues.length > 0 && lacingValues[lacingValues.length - 1] < 255) await this.flush();
		}
	}
	mergeUint8Arrays(arrays) {
		if (arrays.length === 1) return arrays[0];
		const totalSize = arrays.reduce((acc, e) => acc + e.length, 0);
		require_index.validateAllocation(totalSize, this.options);
		const merged = new Uint8Array(totalSize);
		let offset = 0;
		for (const array of arrays) {
			merged.set(array, offset);
			offset += array.length;
		}
		return merged;
	}
	async flush() {
		if (this.pageSegments.length === 0) return;
		await this.parseFullPage(this.mergeUint8Arrays(this.pageSegments));
		this.pageSegments = [];
		this.bufferedPageLength = 0;
	}
	async parseUserComment(pageData, offset) {
		const tag = new require_VorbisTag.VorbisDecoder(pageData, offset).parseUserComment();
		await this.addTag(tag.key, tag.value);
		return tag.len;
	}
	addTag(id, value) {
		return require_VorbisTag.addVorbisTag(this.metadata, this.options, id, value);
	}
	/**
	* @param endOfStream True if the end of the source was reached
	* @param lastPageHeader Header of the final page, if it was not the last page parsed
	*/
	calculateDuration(endOfStream, lastPageHeader = this.lastPageHeader) {
		if (lastPageHeader && (endOfStream || lastPageHeader.headerType.lastPage) && this.metadata.format.sampleRate && lastPageHeader.absoluteGranulePosition >= 0) {
			this.metadata.setFormat("numberOfSamples", lastPageHeader.absoluteGranulePosition);
			this.metadata.setFormat("duration", lastPageHeader.absoluteGranulePosition / this.metadata.format.sampleRate);
		}
	}
	/**
	* Parse first Ogg/Vorbis page
	* @param _header
	* @param pageData
	*/
	parseFirstPage(_header, pageData) {
		this.metadata.setFormat("codec", "Vorbis I");
		this.metadata.setFormat("lossless", false);
		this.metadata.setFormat("hasAudio", true);
		if (pageData.length < require_VorbisTag.CommonHeader.len) throw new VorbisContentError("Truncated Vorbis packet header");
		const commonHeader = require_VorbisTag.CommonHeader.get(pageData, 0);
		if (commonHeader.vorbis !== "vorbis") throw new VorbisContentError("Metadata does not look like Vorbis");
		if (commonHeader.packetType === 1) {
			if (pageData.length < require_VorbisTag.CommonHeader.len + require_VorbisTag.IdentificationHeader.len) throw new VorbisContentError("Truncated Vorbis identification header");
			const idHeader = require_VorbisTag.IdentificationHeader.get(pageData, require_VorbisTag.CommonHeader.len);
			this.metadata.setFormat("sampleRate", idHeader.sampleRate);
			this.metadata.setFormat("bitrate", idHeader.bitrateNominal);
			this.metadata.setFormat("numberOfChannels", idHeader.channelMode);
		} else throw new VorbisContentError("First Ogg page should be type 1: the identification header");
	}
	async parseFullPage(pageData) {
		if (pageData.length > 0 && (pageData[0] & 1) === 0) return;
		if (pageData.length < require_VorbisTag.CommonHeader.len) throw new VorbisContentError("Truncated Vorbis packet header");
		switch (require_VorbisTag.CommonHeader.get(pageData, 0).packetType) {
			case 3: return this.parseUserCommentList(pageData, require_VorbisTag.CommonHeader.len);
		}
	}
	/**
	* Ref: https://xiph.org/vorbis/doc/Vorbis_I_spec.html#x1-840005.2
	*/
	async parseUserCommentList(pageData, offset) {
		const { comments } = new require_VorbisTag.VorbisDecoder(pageData, offset).parseCommentList((message) => new VorbisContentError(message), require_index.getMaxMetadataEntries(this.options));
		for (const tag of comments) await this.addTag(tag.key, tag.value);
		this.isMetadataComplete = true;
	}
};
// node_modules/music-metadata/lib/ogg/opus/Opus.js
var OpusContentError = class extends require_index.makeUnexpectedFileContentError("Opus") {};
/**
* Opus ID Header parser
* Ref: https://wiki.xiph.org/OggOpus#ID_Header
*/
var IdHeader = class {
	len;
	constructor(len) {
		if (len < 19) throw new OpusContentError("ID-header-page 0 should be at least 19 bytes long");
		this.len = len;
	}
	get(buf, off) {
		return {
			magicSignature: new require_index.StringType(8, "ascii").get(buf, off + 0),
			version: require_index.UINT8.get(buf, off + 8),
			channelCount: require_index.UINT8.get(buf, off + 9),
			preSkip: require_index.UINT16_LE.get(buf, off + 10),
			inputSampleRate: require_index.UINT32_LE.get(buf, off + 12),
			outputGain: require_index.UINT16_LE.get(buf, off + 16),
			channelMapping: require_index.UINT8.get(buf, off + 18)
		};
	}
};
// node_modules/music-metadata/lib/ogg/opus/OpusStream.js
/**
* Opus parser
* Internet Engineering Task Force (IETF) - RFC 6716
* Used by OggStream
*/
var OpusStream = class extends VorbisStream {
	idHeader = null;
	audioOffset = -1;
	tokenizer;
	constructor(metadata, options, tokenizer) {
		super(metadata, options);
		this.tokenizer = tokenizer;
		this.durationOnLastPage = true;
		this.parsePacketsOnPageEnd = true;
	}
	/**
	* Parse first Opus Ogg page
	* @param {IPageHeader} header
	* @param {Uint8Array} pageData
	*/
	parseFirstPage(_header, pageData) {
		this.metadata.setFormat("codec", "Opus");
		this.metadata.setFormat("lossless", false);
		this.idHeader = new IdHeader(pageData.length).get(pageData, 0);
		if (this.idHeader.magicSignature !== "OpusHead") throw new OpusContentError("Illegal ogg/Opus magic-signature");
		this.metadata.setFormat("sampleRate", this.idHeader.inputSampleRate);
		this.metadata.setFormat("numberOfChannels", this.idHeader.channelCount);
		this.metadata.setAudioOnly();
	}
	async parseFullPage(pageData) {
		switch (new require_index.StringType(8, "ascii").get(pageData, 0)) {
			case "OpusTags":
				await this.parseUserCommentList(pageData, 8);
				this.audioOffset = this.tokenizer.position;
		}
	}
	calculateDuration(endOfStream, lastPageHeader = this.lastPageHeader) {
		if (lastPageHeader && (endOfStream || lastPageHeader.headerType.lastPage) && this.metadata.format.sampleRate && lastPageHeader.absoluteGranulePosition >= 0) {
			const pos_48bit = Math.max(0, lastPageHeader.absoluteGranulePosition - this.idHeader.preSkip);
			this.metadata.setFormat("numberOfSamples", pos_48bit);
			this.metadata.setFormat("duration", pos_48bit / 48e3);
			if (this.audioOffset !== -1 && this.tokenizer.fileInfo.size && this.metadata.format.duration) {
				const dataSize = this.tokenizer.fileInfo.size - this.audioOffset;
				this.metadata.setFormat("bitrate", 8 * dataSize / this.metadata.format.duration);
			}
		}
	}
};
// node_modules/music-metadata/lib/ogg/speex/Speex.js
/**
* Speex Header Packet
* Ref: https://www.speex.org/docs/manual/speex-manual/node8.html#SECTION00830000000000000000
*/
var Header = {
	len: 80,
	get: (buf, off) => {
		return {
			speex: new require_index.StringType(8, "ascii").get(buf, off + 0),
			version: require_index.trimRightNull(new require_index.StringType(20, "ascii").get(buf, off + 8)),
			version_id: require_index.INT32_LE.get(buf, off + 28),
			header_size: require_index.INT32_LE.get(buf, off + 32),
			rate: require_index.INT32_LE.get(buf, off + 36),
			mode: require_index.INT32_LE.get(buf, off + 40),
			mode_bitstream_version: require_index.INT32_LE.get(buf, off + 44),
			nb_channels: require_index.INT32_LE.get(buf, off + 48),
			bitrate: require_index.INT32_LE.get(buf, off + 52),
			frame_size: require_index.INT32_LE.get(buf, off + 56),
			vbr: require_index.INT32_LE.get(buf, off + 60),
			frames_per_packet: require_index.INT32_LE.get(buf, off + 64),
			extra_headers: require_index.INT32_LE.get(buf, off + 68),
			reserved1: require_index.INT32_LE.get(buf, off + 72),
			reserved2: require_index.INT32_LE.get(buf, off + 76)
		};
	}
};
// node_modules/music-metadata/lib/ogg/speex/SpeexStream.js
var SpeexContentError = class extends require_index.makeUnexpectedFileContentError("Speex") {};
/**
* Speex, RFC 5574
* Ref:
* - https://www.speex.org/docs/manual/speex-manual/
* - https://tools.ietf.org/html/rfc5574
*/
var SpeexStream = class extends VorbisStream {
	commentHeaderParsed = false;
	constructor(metadata, options, _tokenizer) {
		super(metadata, options);
	}
	/**
	* Parse first Speex Ogg page
	* @param {IPageHeader} header
	* @param {Uint8Array} pageData
	*/
	parseFirstPage(_header, pageData) {
		if (pageData.length < Header.len) throw new SpeexContentError("Truncated Speex identification header");
		const speexHeader = Header.get(pageData, 0);
		this.metadata.setFormat("codec", `Speex ${speexHeader.version}`);
		this.metadata.setFormat("lossless", false);
		this.metadata.setFormat("numberOfChannels", speexHeader.nb_channels);
		this.metadata.setFormat("sampleRate", speexHeader.rate);
		if (speexHeader.bitrate !== -1) this.metadata.setFormat("bitrate", speexHeader.bitrate);
		this.metadata.setAudioOnly();
	}
	/**
	* The packet following the identification header is the comment header, in
	* Vorbis comment format but without a packet type or magic signature.
	* Ref: https://tools.ietf.org/html/rfc5574#section-3
	*/
	async parseFullPage(pageData) {
		if (this.commentHeaderParsed) return;
		this.commentHeaderParsed = true;
		await this.parseUserCommentList(pageData, 0);
	}
};
// node_modules/music-metadata/lib/ogg/theora/Theora.js
/**
* 6.2 Identification Header
* Ref: https://theora.org/doc/Theora.pdf: 6.2 Identification Header Decode
*/
var IdentificationHeader = {
	len: 42,
	get: (buf, off) => {
		return {
			id: new require_index.StringType(7, "ascii").get(buf, off),
			vmaj: require_index.UINT8.get(buf, off + 7),
			vmin: require_index.UINT8.get(buf, off + 8),
			vrev: require_index.UINT8.get(buf, off + 9),
			vmbw: require_index.UINT16_BE.get(buf, off + 10),
			vmbh: require_index.UINT16_BE.get(buf, off + 12),
			picw: require_index.UINT24_BE.get(buf, off + 14),
			pich: require_index.UINT24_BE.get(buf, off + 17),
			frn: require_index.UINT32_BE.get(buf, off + 22),
			frd: require_index.UINT32_BE.get(buf, off + 26),
			nombr: require_index.UINT24_BE.get(buf, off + 37),
			nqual: require_index.UINT16_BE.get(buf, off + 40) >> 10,
			keyframeGranuleShift: require_index.UINT16_BE.get(buf, off + 40) >> 5 & 31
		};
	}
};
// node_modules/music-metadata/lib/ogg/theora/TheoraStream.js
var TheoraContentError = class extends require_index.makeUnexpectedFileContentError("Theora") {};
/**
* Ref:
* - https://theora.org/doc/Theora.pdf
*/
var TheoraStream = class {
	metadata;
	durationOnLastPage = true;
	identification;
	lastPageHeader;
	lastGranulePosition;
	constructor(metadata, _options, _tokenizer) {
		this.metadata = metadata;
	}
	/**
	* Vorbis 1 parser
	* @param header Ogg Page Header
	* @param pageData Page data
	*/
	async parsePage(header, pageData) {
		this.lastPageHeader = header;
		if (Number.isSafeInteger(header.absoluteGranulePosition) && header.absoluteGranulePosition >= 0) this.lastGranulePosition = header.absoluteGranulePosition;
		if (header.headerType.firstPage) await this.parseFirstPage(header, pageData);
	}
	calculateDuration(endOfStream) {
		const info = this.identification;
		const granule = this.lastGranulePosition;
		if (!info || !this.lastPageHeader || !(endOfStream || this.lastPageHeader.headerType.lastPage) || granule === void 0 || info.frn <= 0 || info.frd <= 0) return;
		const scale = 2 ** info.keyframeGranuleShift;
		const legacy = info.vmaj * 65536 + info.vmin * 256 + info.vrev < 197121;
		const frames = Math.floor(granule / scale) + granule % scale + Number(legacy);
		if (frames > 0) {
			const duration = frames * info.frd / info.frn;
			this.metadata.format.trackInfo[0].duration = duration;
		}
	}
	/**
	* Parse first Theora Ogg page. the initial identification header packet
	*/
	async parseFirstPage(_header, pageData) {
		this.metadata.setFormat("codec", "Theora");
		if (pageData.length < IdentificationHeader.len) throw new TheoraContentError("Truncated Theora identification header");
		const idHeader = IdentificationHeader.get(pageData, 0);
		this.identification = idHeader;
		this.metadata.setFormat("bitrate", idHeader.nombr);
		this.metadata.setFormat("hasVideo", true);
		this.metadata.addStreamInfo({
			type: require_index.TrackType.video,
			codecName: "Theora",
			...idHeader.nombr > 0 ? { bitrate: idHeader.nombr } : {},
			video: {
				pixelWidth: idHeader.vmbw * 16,
				pixelHeight: idHeader.vmbh * 16,
				displayWidth: idHeader.picw,
				displayHeight: idHeader.pich,
				...idHeader.frd > 0 && idHeader.frn > 0 ? { frameRate: idHeader.frn / idHeader.frd } : {}
			}
		});
	}
	flush() {
		return Promise.resolve();
	}
};
// node_modules/music-metadata/lib/ogg/OggParser.js
var OggContentError = class extends require_index.makeUnexpectedFileContentError("Ogg") {};
var maxPageSize = PageHeader.len + 255 + 65025;
var OggStream = class {
	metadata;
	streamSerial;
	lastPageHeader;
	payloadBytes = 0;
	/** Bytes of the pages of this stream, including their headers and lacing tables */
	pageBytes = 0;
	/** Bytes of the pages up to the first audio page */
	headerBytes = 0;
	closed = false;
	options;
	pageConsumer;
	isSkeleton = false;
	constructor(metadata, streamSerial, options) {
		this.metadata = new OggStreamMetadata(metadata);
		this.streamSerial = streamSerial;
		this.options = options;
	}
	/** Bytes of the audio pages */
	get audioBytes() {
		return this.pageBytes - this.headerBytes;
	}
	async parsePage(tokenizer, header, segmentTable) {
		if (segmentTable) {
			if (await tokenizer.ignore(header.page_segments) !== header.page_segments) throw new require_index.EndOfStreamError();
		} else segmentTable = await tokenizer.readToken(new SegmentTable(header));
		if (!header.headerType.firstPage && this.pageConsumer instanceof OpusStream && this.pageConsumer.isMetadataComplete) {
			if (tokenizer.fileInfo.size !== void 0 && segmentTable.totalPageSize > tokenizer.fileInfo.size - tokenizer.position) throw new require_index.EndOfStreamError();
			if (segmentTable.totalPageSize > 0) {
				if (await tokenizer.ignore(segmentTable.totalPageSize - 1) !== segmentTable.totalPageSize - 1) throw new require_index.EndOfStreamError();
				await tokenizer.readNumber(require_index.UINT8);
			}
			this.payloadBytes += segmentTable.totalPageSize;
			this.pageBytes += PageHeader.len + header.page_segments + segmentTable.totalPageSize;
			this.lastPageHeader = header;
			this.closed ||= header.headerType.lastPage;
			return;
		}
		const pageData = await require_index.readToken(tokenizer, new require_index.Uint8ArrayType(segmentTable.totalPageSize), this.options);
		this.payloadBytes += pageData.length;
		this.pageBytes += PageHeader.len + header.page_segments + pageData.length;
		if (header.absoluteGranulePosition === 0) this.headerBytes = this.pageBytes;
		this.lastPageHeader = header;
		if (header.headerType.firstPage) {
			this.metadata.setFormat("container", "Ogg");
			const idData = pageData.subarray(0, 7);
			const asciiId = Array.from(idData).filter((b) => b >= 32 && b <= 126).map((b) => String.fromCharCode(b)).join("");
			switch (asciiId) {
				case "vorbis":
					this.pageConsumer = new VorbisStream(this.metadata, this.options);
					break;
				case "OpusHea":
					this.pageConsumer = new OpusStream(this.metadata, this.options, tokenizer);
					break;
				case "Speex  ":
					this.pageConsumer = new SpeexStream(this.metadata, this.options, tokenizer);
					break;
				case "fishead":
					this.isSkeleton = true;
					break;
				case "theora":
					this.pageConsumer = new TheoraStream(this.metadata, this.options, tokenizer);
					break;
				case "FLAC": {
					const { FlacStream } = await Promise.resolve().then(() => require("./FlacStream-DlNn2upz.js"));
					this.pageConsumer = new FlacStream(this.metadata, this.options, tokenizer);
					break;
				}
				default: throw new OggContentError(`Ogg codec not recognized (id=${asciiId}`);
			}
		}
		if (header.headerType.lastPage) this.closed = true;
		if (this.isSkeleton) return;
		if (this.pageConsumer) await this.pageConsumer.parsePage(header, pageData, segmentTable.lacingValues);
		else throw new require_index.UnexpectedFileContentError("Ogg", "pageConsumer should be initialized");
	}
};
/**
* Codecs whose duration follows from the granule position of the final page alone,
* and for which that page may be looked up at the end of the file.
* Speex extends the Vorbis consumer, but is not covered.
*/
function supportsTailLookup(consumer) {
	return consumer instanceof OpusStream || consumer?.constructor === VorbisStream;
}
/**
* Parser for Ogg logical bitstream framing
*/
var OggParser = class OggParser extends require_BasicParser.BasicParser {
	streams = /* @__PURE__ */ new Map();
	/** Whether the last page of the file was looked up, so no other link follows */
	lastPageFound = false;
	async parse() {
		await this.parseLink();
		require_VorbisTag.mapVorbisChapters(this.metadata, this.options);
		await this.parseFollowingLinks();
	}
	/**
	* Parse the links which follow the first one in a chained file, for the duration and the bitrate.
	* The tags and the other format properties are those of the first link.
	* Ref: https://xiph.org/ogg/doc/oggstream.html
	*/
	async parseFollowingLinks() {
		if (!await this.atNextLink()) return;
		if (!this.options.duration) {
			this.metadata.addWarning("Chained Ogg file: without the duration option, only the first part is read");
			return;
		}
		const [track] = this.metadata.format.trackInfo;
		const first = this.getLinkAudio();
		if (this.metadata.format.trackInfo.length !== 1 || !first) {
			this.metadata.addWarning("Chained Ogg file: only the first part is read");
			return;
		}
		const total = { ...first };
		do {
			const options = {
				...this.options,
				skipCovers: true,
				observer: void 0
			};
			const parser = new OggParser(new require_index.MetadataCollector(options), this.tokenizer, options);
			let link;
			try {
				await parser.parseLink();
				link = parser.getLinkAudio();
			} catch (error) {
				if (!(error instanceof require_index.UnexpectedFileContentError || error instanceof require_index.FieldDecodingError)) throw error;
			}
			for (const { message } of parser.metadata.quality.warnings) this.metadata.addWarning(message);
			if (!link) {
				this.metadata.addWarning("Chained Ogg file: the duration is incomplete, as a part could not be read");
				break;
			}
			total.duration += link.duration;
			total.bytes += link.bytes;
			total.trackBytes += link.trackBytes;
			total.numberOfSamples = link.codec === first.codec && (link.codec === "Opus" || link.sampleRate === first.sampleRate) && link.numberOfSamples !== void 0 && total.numberOfSamples !== void 0 ? total.numberOfSamples + link.numberOfSamples : void 0;
		} while (await this.atNextLink());
		const bitrate = require_index.normalizeBitrate(total.bytes * 8 / total.duration);
		this.metadata.setFormat("numberOfSamples", total.numberOfSamples);
		this.metadata.setFormat("duration", total.duration);
		this.metadata.setFormat("bitrate", bitrate);
		track.duration = total.duration;
		track.bitrate = require_index.normalizeBitrate(total.trackBytes * 8 / total.duration);
		if (track.audio) track.audio.numberOfSamples = total.numberOfSamples;
	}
	/** Whether another link follows the one which was parsed until its end */
	async atNextLink() {
		const { size } = this.tokenizer.fileInfo;
		if (this.lastPageFound || ![...this.streams.values()].every((stream) => stream.closed) || (size === void 0 ? !this.options.duration : size - this.tokenizer.position < PageHeader.len)) return false;
		try {
			const header = await this.tokenizer.peekToken(PageHeader);
			return header.capturePattern === "OggS" && header.headerType.firstPage;
		} catch (error) {
			if (error instanceof require_index.EndOfStreamError) return false;
			throw error;
		}
	}
	/** Timing and size of the audio, if the link holds a single audio stream and nothing else */
	getLinkAudio() {
		const [stream, ...others] = this.streams.values();
		const { duration, numberOfSamples, sampleRate, codec, hasAudio } = stream?.metadata.format ?? {};
		if (others.length > 0 || !hasAudio || duration === void 0) return;
		const bytes = stream.audioBytes;
		return {
			duration,
			numberOfSamples,
			sampleRate,
			codec,
			bytes,
			trackBytes: codec === "Opus" ? stream.pageBytes : bytes
		};
	}
	/**
	* Parse the pages of one link: a physical bitstream, with one or more logical streams
	*/
	async parseLink() {
		this.streams = /* @__PURE__ */ new Map();
		const maxLogicalStreams = require_index.getMaxMetadataEntries(this.options);
		let endOfStream = false;
		let stoppedEarly = false;
		let tailLookupAttempted = false;
		let trackKindsSet = false;
		let tail;
		const headerBuffer = require_index.getMaxMemoryAllocation(this.options) >= PageHeader.len + 255 ? new Uint8Array(PageHeader.len + 255) : void 0;
		try {
			do {
				const { header, segmentTable } = await this.readPageHeader(headerBuffer);
				let stream = this.streams.get(header.streamSerialNumber);
				if (!stream) {
					if (this.streams.size >= maxLogicalStreams) throw new OggContentError("Logical stream count exceeds entry limit");
					stream = new OggStream(this.metadata, header.streamSerialNumber, this.options);
					this.streams.set(header.streamSerialNumber, stream);
				}
				if (!header.headerType.firstPage && !trackKindsSet) {
					trackKindsSet = true;
					this.setTrackKinds();
				}
				const metadataWasComplete = stream.pageConsumer?.isMetadataComplete;
				await stream.parsePage(this.tokenizer, header, segmentTable);
				if (this.options.duration && !tailLookupAttempted && [...this.streams.values()].every((other) => other === stream || other.closed) && !stream.closed && supportsTailLookup(stream.pageConsumer) && stream.pageConsumer.isMetadataComplete && (stream.pageConsumer instanceof OpusStream || header.absoluteGranulePosition > 0)) {
					tailLookupAttempted = true;
					const final = await this.peekTail(header);
					if (final) {
						tail = {
							stream,
							header: final.header
						};
						stream.pageBytes += final.pageBytes;
						stream.closed = true;
						this.lastPageFound = true;
						stoppedEarly = true;
						break;
					}
				}
				if (header.pageSequenceNo > 12 && !(stream.pageConsumer instanceof OpusStream && metadataWasComplete === false) && [...this.streams.values()].every((stream) => stream.pageConsumer?.isMetadataComplete !== false) && !(this.options.duration && [...this.streams.values()].some((stream) => stream.pageConsumer?.durationOnLastPage))) {
					stoppedEarly = true;
					break;
				}
			} while (![...this.streams.values()].every((item) => item.closed));
		} catch (err) {
			if (err instanceof require_index.EndOfStreamError) endOfStream = true;
			else if (err instanceof OggContentError) this.metadata.addWarning(`Corrupt Ogg content at ${this.tokenizer.position}`);
			else throw err;
		}
		for (const stream of this.streams.values()) {
			if (!stream.closed) {
				if (!stoppedEarly) this.metadata.addWarning(`End-of-stream reached before reaching last page in Ogg stream serial=${stream.streamSerial}`);
				await stream.pageConsumer?.flush();
			}
			const tailHeader = tail?.stream === stream ? tail.header : void 0;
			if (stream.pageConsumer instanceof OpusStream) stream.pageConsumer.calculateDuration(endOfStream, tailHeader ?? stream.lastPageHeader);
			else if (stream.pageConsumer instanceof VorbisStream && tailHeader) stream.pageConsumer.calculateDuration(endOfStream, tailHeader);
			else stream.pageConsumer?.calculateDuration(endOfStream);
			const { duration } = stream.metadata.format;
			if (this.options.duration && duration && duration > 0 && stream.pageConsumer?.constructor === VorbisStream) stream.metadata.setFormat("bitrate", stream.audioBytes * 8 / duration);
			const format = stream.metadata.format;
			if (format.hasAudio) {
				const track = require_index.createAudioTrackInfo(format);
				track.id = stream.streamSerial;
				if (format.codec === "Opus") {
					delete track.bitrate;
					if (track.duration && track.duration > 0 && stream.closed) track.bitrate = stream.pageBytes * 8 / track.duration;
				}
				if (format.codec === "Opus" && track.audio) track.audio.outputSamplingFrequency = 48e3;
				this.metadata.addStreamInfo(track);
			} else if (format.hasVideo) {
				const track = format.trackInfo[0] ?? {
					type: require_index.TrackType.video,
					codecName: format.codec
				};
				track.id = stream.streamSerial;
				if (track.duration && track.duration > 0 && (stream.closed || endOfStream)) track.bitrate = stream.payloadBytes * 8 / track.duration;
				this.metadata.addStreamInfo(track);
			}
		}
		this.setTrackKinds();
	}
	/** Absence can only be determined after discovering the logical streams. */
	setTrackKinds() {
		for (const flag of ["hasAudio", "hasVideo"]) {
			const present = [...this.streams.values()].some((stream) => stream.metadata.format[flag] === true);
			if (this.metadata.format[flag] !== present) this.metadata.setFormat(flag, present);
		}
	}
	async readPageHeader(buffer) {
		if (!require_index.isRandomAccessTokenizer(this.tokenizer)) buffer = void 0;
		const bytesRead = buffer ? await this.tokenizer.peekBuffer(buffer, { mayBeLess: true }) : 0;
		if (buffer && bytesRead < PageHeader.len) throw new require_index.EndOfStreamError();
		const header = buffer ? PageHeader.get(buffer, 0) : await this.tokenizer.readToken(PageHeader);
		if (buffer) {
			if (await this.tokenizer.ignore(PageHeader.len) !== PageHeader.len) throw new require_index.EndOfStreamError();
		}
		if (header.capturePattern !== "OggS") throw new OggContentError("Invalid Ogg capture pattern");
		if (!buffer) return { header };
		const table = new SegmentTable(header);
		if (bytesRead < PageHeader.len + table.len) return { header };
		return {
			header,
			segmentTable: table.get(buffer, PageHeader.len)
		};
	}
	/**
	* Look up the final page at the end of the file, without reading the pages in between.
	* Peek without committing the cursor, so an invalid tail can fall back to page scanning.
	*/
	async peekTail(currentHeader) {
		const fileSize = this.tokenizer.fileInfo.size;
		const scanSize = maxPageSize;
		if (fileSize === void 0 || fileSize - this.tokenizer.position <= scanSize || scanSize > require_index.getMaxMemoryAllocation(this.options) || !require_index.isRandomAccessTokenizer(this.tokenizer)) return;
		const buffer = new Uint8Array(scanSize);
		try {
			if (await this.tokenizer.peekBuffer(buffer, {
				position: fileSize - scanSize,
				mayBeLess: true
			}) !== scanSize) return;
		} catch (error) {
			if (error instanceof require_index.EndOfStreamError) return;
			throw error;
		}
		for (let offset = buffer.indexOf(79); offset >= 0 && offset <= buffer.length - PageHeader.len; offset = buffer.indexOf(79, offset + 1)) {
			if (buffer[offset + 1] !== 103 || buffer[offset + 2] !== 103 || buffer[offset + 3] !== 83) continue;
			const header = PageHeader.get(buffer, offset);
			const payloadOffset = offset + PageHeader.len + header.page_segments;
			if (payloadOffset > buffer.length) continue;
			let pageEnd = payloadOffset;
			for (let index = offset + PageHeader.len; index < payloadOffset; ++index) pageEnd += buffer[index];
			if (pageEnd !== buffer.length) continue;
			if (header.version !== 0 || (buffer[offset + 5] & -2) !== 4 || header.streamSerialNumber !== currentHeader.streamSerialNumber || header.pageSequenceNo <= currentHeader.pageSequenceNo || !Number.isSafeInteger(header.absoluteGranulePosition) || header.absoluteGranulePosition < Math.max(0, currentHeader.absoluteGranulePosition)) return;
			return {
				header,
				pageBytes: fileSize - this.tokenizer.position
			};
		}
	}
};
exports.OggParser = OggParser;
