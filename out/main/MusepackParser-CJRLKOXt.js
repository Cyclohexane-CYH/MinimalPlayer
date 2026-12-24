const require_index = require("./index.js");
const require_AbstractID3v1Parser = require("./AbstractID3v1Parser-tmpQ2ry3.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
// node_modules/music-metadata/lib/musepack/MusepackConentError.js
var MusepackContentError = class extends require_index.makeUnexpectedFileContentError("Musepack") {};
// node_modules/music-metadata/lib/musepack/sv7/BitReader.js
var BitReader = class {
	pos = 0;
	dword = null;
	tokenizer;
	constructor(tokenizer) {
		this.tokenizer = tokenizer;
	}
	/**
	*
	* @param bits 1..30 bits
	*/
	async read(bits) {
		while (this.dword === null) this.dword = await this.tokenizer.readToken(require_index.UINT32_LE);
		let out = this.dword;
		this.pos += bits;
		if (this.pos < 32) {
			out >>>= 32 - this.pos;
			return out & (1 << bits) - 1;
		}
		this.pos -= 32;
		if (this.pos === 0) {
			this.dword = null;
			return out & (1 << bits) - 1;
		}
		this.dword = await this.tokenizer.readToken(require_index.UINT32_LE);
		if (this.pos) {
			out <<= this.pos;
			out |= this.dword >>> 32 - this.pos;
		}
		return out & (1 << bits) - 1;
	}
	async ignore(bits) {
		if (this.pos > 0) {
			const remaining = 32 - this.pos;
			this.dword = null;
			bits -= remaining;
			this.pos = 0;
		}
		const remainder = bits % 32;
		const numOfWords = (bits - remainder) / 32;
		await this.tokenizer.ignore(numOfWords * 4);
		return this.read(remainder);
	}
};
// node_modules/music-metadata/lib/musepack/sv7/StreamVersion7.js
/**
* BASIC STRUCTURE
*/
var Header = {
	len: 24,
	get: (buf, off) => {
		const header = {
			signature: require_index.textDecode(buf.subarray(off, off + 3), "latin1"),
			streamMinorVersion: require_index.getBitAllignedNumber(buf, off + 3, 0, 4),
			streamMajorVersion: require_index.getBitAllignedNumber(buf, off + 3, 4, 4),
			frameCount: require_index.UINT32_LE.get(buf, off + 4),
			maxLevel: require_index.UINT16_LE.get(buf, off + 8),
			sampleFrequency: [
				44100,
				48e3,
				37800,
				32e3
			][require_index.getBitAllignedNumber(buf, off + 10, 0, 2)],
			link: require_index.getBitAllignedNumber(buf, off + 10, 2, 2),
			profile: require_index.getBitAllignedNumber(buf, off + 10, 4, 4),
			maxBand: require_index.getBitAllignedNumber(buf, off + 11, 0, 6),
			intensityStereo: require_index.isBitSet(buf, off + 11, 6),
			midSideStereo: require_index.isBitSet(buf, off + 11, 7),
			titlePeak: require_index.UINT16_LE.get(buf, off + 12),
			titleGain: require_index.UINT16_LE.get(buf, off + 14),
			albumPeak: require_index.UINT16_LE.get(buf, off + 16),
			albumGain: require_index.UINT16_LE.get(buf, off + 18),
			lastFrameLength: require_index.UINT32_LE.get(buf, off + 20) >>> 20 & 2047,
			trueGapless: require_index.isBitSet(buf, off + 23, 0)
		};
		header.lastFrameLength = header.trueGapless ? require_index.UINT32_LE.get(buf, 20) >>> 20 & 2047 : 0;
		return header;
	}
};
// node_modules/music-metadata/lib/musepack/sv7/MpcSv7Parser.js
var MpcSv7Parser = class extends require_BasicParser.BasicParser {
	bitreader = null;
	audioLength = 0;
	duration = null;
	async parse() {
		const header = await this.tokenizer.readToken(Header);
		if (header.signature !== "MP+") throw new MusepackContentError("Unexpected magic number");
		this.metadata.setFormat("container", "Musepack, SV7");
		this.metadata.setFormat("sampleRate", header.sampleFrequency);
		const numberOfSamples = 1152 * (header.frameCount - 1) + header.lastFrameLength;
		this.metadata.setFormat("numberOfSamples", numberOfSamples);
		this.duration = numberOfSamples / header.sampleFrequency;
		this.metadata.setFormat("duration", this.duration);
		this.bitreader = new BitReader(this.tokenizer);
		this.metadata.setFormat("numberOfChannels", header.midSideStereo || header.intensityStereo ? 2 : 1);
		const version = await this.bitreader.read(8);
		this.metadata.setFormat("codec", (version / 100).toFixed(2));
		await this.skipAudioData(header.frameCount);
		return require_APEv2Parser.tryParseApeHeader(this.metadata, this.tokenizer, this.options);
	}
	async skipAudioData(frameCount) {
		while (frameCount-- > 0) {
			const frameLength = await this.bitreader.read(20);
			this.audioLength += 20 + frameLength;
			await this.bitreader.ignore(frameLength);
		}
		const lastFrameLength = await this.bitreader.read(11);
		this.audioLength += lastFrameLength;
		if (this.duration !== null) this.metadata.setFormat("bitrate", this.audioLength / this.duration);
	}
};
// node_modules/music-metadata/lib/musepack/sv8/StreamVersion8.js
var PacketKey = new require_index.StringType(2, "latin1");
/**
* Stream Header Packet part 1
* Ref: http://trac.musepack.net/musepack/wiki/SV8Specification#StreamHeaderPacket
*/
var SH_part1 = {
	len: 5,
	get: (buf, off) => {
		return {
			crc: require_index.UINT32_LE.get(buf, off),
			streamVersion: require_index.UINT8.get(buf, off + 4)
		};
	}
};
/**
* Stream Header Packet part 3
* Ref: http://trac.musepack.net/musepack/wiki/SV8Specification#StreamHeaderPacket
*/
var SH_part3 = {
	len: 2,
	get: (buf, off) => {
		return {
			sampleFrequency: [
				44100,
				48e3,
				37800,
				32e3
			][require_index.getBitAllignedNumber(buf, off, 0, 3)],
			maxUsedBands: require_index.getBitAllignedNumber(buf, off, 3, 5),
			channelCount: require_index.getBitAllignedNumber(buf, off + 1, 0, 4) + 1,
			msUsed: require_index.isBitSet(buf, off + 1, 4),
			audioBlockFrames: require_index.getBitAllignedNumber(buf, off + 1, 5, 3)
		};
	}
};
var StreamReader = class {
	_tokenizer;
	get tokenizer() {
		return this._tokenizer;
	}
	set tokenizer(value) {
		this._tokenizer = value;
	}
	constructor(_tokenizer) {
		this._tokenizer = _tokenizer;
	}
	async readPacketHeader() {
		const key = await this.tokenizer.readToken(PacketKey);
		const size = await this.readVariableSizeField();
		const headerLength = PacketKey.len + size.len;
		if (size.value < headerLength) throw new MusepackContentError(`Invalid packet size: ${size.value}`);
		return {
			key,
			payloadLength: size.value - headerLength
		};
	}
	async readStreamHeader(size) {
		const streamHeader = {};
		const part1 = await this.tokenizer.readToken(SH_part1);
		size -= SH_part1.len;
		Object.assign(streamHeader, part1);
		const sampleCount = await this.readVariableSizeField();
		size -= sampleCount.len;
		streamHeader.sampleCount = sampleCount.value;
		const bs = await this.readVariableSizeField();
		size -= bs.len;
		streamHeader.beginningOfSilence = bs.value;
		const part3 = await this.tokenizer.readToken(SH_part3);
		size -= SH_part3.len;
		Object.assign(streamHeader, part3);
		await this.tokenizer.ignore(size);
		return streamHeader;
	}
	async readVariableSizeField() {
		let value = 0;
		for (let len = 1; len <= 9; ++len) {
			const byte = await this.tokenizer.readNumber(require_index.UINT8);
			const digit = byte & 127;
			if (value > (Number.MAX_SAFE_INTEGER - digit) / 128) throw new MusepackContentError("Variable-size integer exceeds JavaScript safe integer range");
			value = value * 128 + digit;
			if ((byte & 128) === 0) return {
				len,
				value
			};
		}
		throw new MusepackContentError("Variable-size integer exceeds 9 bytes");
	}
};
// node_modules/music-metadata/lib/musepack/sv8/MpcSv8Parser.js
var MpcSv8Parser = class extends require_BasicParser.BasicParser {
	audioLength = 0;
	async parse() {
		if (await this.tokenizer.readToken(require_APEv2Parser.FourCcToken) !== "MPCK") throw new MusepackContentError("Invalid Magic number");
		this.metadata.setFormat("container", "Musepack, SV8");
		return this.parsePacket();
	}
	async parsePacket() {
		const sv8reader = new StreamReader(this.tokenizer);
		do {
			const header = await sv8reader.readPacketHeader();
			switch (header.key) {
				case "SH": {
					const sh = await sv8reader.readStreamHeader(header.payloadLength);
					this.metadata.setFormat("numberOfSamples", sh.sampleCount);
					this.metadata.setFormat("sampleRate", sh.sampleFrequency);
					this.metadata.setFormat("duration", sh.sampleCount / sh.sampleFrequency);
					this.metadata.setFormat("numberOfChannels", sh.channelCount);
					break;
				}
				case "AP":
					this.audioLength += header.payloadLength;
					await this.tokenizer.ignore(header.payloadLength);
					break;
				case "RG":
				case "EI":
				case "SO":
				case "ST":
				case "CT":
					await this.tokenizer.ignore(header.payloadLength);
					break;
				case "SE":
					if (this.metadata.format.duration) this.metadata.setFormat("bitrate", this.audioLength * 8 / this.metadata.format.duration);
					return require_APEv2Parser.tryParseApeHeader(this.metadata, this.tokenizer, this.options);
				default: throw new MusepackContentError(`Unexpected header: ${header.key}`);
			}
		} while (true);
	}
};
// node_modules/music-metadata/lib/musepack/MusepackParser.js
var MusepackParser = class extends require_AbstractID3v1Parser.AbstractID3v1Parser {
	async parseAudioData() {
		const signature = await this.tokenizer.peekToken(new require_index.StringType(3, "latin1"));
		let mpcParser;
		switch (signature) {
			case "MP+":
				mpcParser = new MpcSv7Parser(this.metadata, this.tokenizer, this.options);
				break;
			case "MPC":
				mpcParser = new MpcSv8Parser(this.metadata, this.tokenizer, this.options);
				break;
			default: throw new MusepackContentError("Invalid signature prefix");
		}
		this.metadata.setAudioOnly();
		return mpcParser.parse();
	}
};
exports.MusepackParser = MusepackParser;
