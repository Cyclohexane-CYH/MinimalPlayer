const require_index = require("./index.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
// node_modules/music-metadata/lib/wavpack/WavPackToken.js
var SampleRates = [
	6e3,
	8e3,
	9600,
	11025,
	12e3,
	16e3,
	22050,
	24e3,
	32e3,
	44100,
	48e3,
	64e3,
	88200,
	96e3,
	192e3,
	-1
];
/**
* WavPack Block Header
*
* 32-byte little-endian header at the front of every WavPack block
*
* Ref: http://www.wavpack.com/WavPack5FileFormat.pdf (page 2/6: 2.0 "Block Header")
*/
var BlockHeaderToken = {
	len: 32,
	get: (buf, off) => {
		const flags = require_index.UINT32_LE.get(buf, off + 24);
		const totalSamples = require_index.UINT32_LE.get(buf, off + 12);
		const res = {
			BlockID: require_APEv2Parser.FourCcToken.get(buf, off),
			blockSize: require_index.UINT32_LE.get(buf, off + 4),
			version: require_index.UINT16_LE.get(buf, off + 8),
			totalSamples: totalSamples === 0xffffffff ? -1 : totalSamples + buf[off + 11] * 0xffffffff,
			blockIndex: require_index.UINT32_LE.get(buf, off + 16) + buf[off + 10] * 4294967296,
			blockSamples: require_index.UINT32_LE.get(buf, off + 20),
			flags: {
				bitsPerSample: (1 + getBitAllignedNumber(flags, 0, 2)) * 8,
				isMono: isBitSet(flags, 2),
				isHybrid: isBitSet(flags, 3),
				isJointStereo: isBitSet(flags, 4),
				crossChannel: isBitSet(flags, 5),
				hybridNoiseShaping: isBitSet(flags, 6),
				floatingPoint: isBitSet(flags, 7),
				samplingRate: SampleRates[getBitAllignedNumber(flags, 23, 4)],
				isDSD: isBitSet(flags, 31),
				isInitialBlock: isBitSet(flags, 11),
				isFinalBlock: isBitSet(flags, 12)
			},
			crc: new require_index.Uint8ArrayType(4).get(buf, off + 28)
		};
		if (res.flags.isDSD && res.totalSamples >= 0) res.totalSamples *= 8;
		return res;
	}
};
/**
* 3.0 Metadata Sub-Blocks
* Ref: http://www.wavpack.com/WavPack5FileFormat.pdf (page 4/6: 3.0 "Metadata Sub-Block")
*/
var MetadataIdToken = {
	len: 1,
	get: (buf, off) => {
		return {
			functionId: getBitAllignedNumber(buf[off], 0, 6),
			isOptional: isBitSet(buf[off], 5),
			isOddSize: isBitSet(buf[off], 6),
			largeBlock: isBitSet(buf[off], 7)
		};
	}
};
function isBitSet(flags, bitOffset) {
	return getBitAllignedNumber(flags, bitOffset, 1) === 1;
}
function getBitAllignedNumber(flags, bitOffset, len) {
	return flags >>> bitOffset & 0xffffffff >>> 32 - len;
}
// node_modules/music-metadata/lib/wavpack/WavPackParser.js
var WavPackContentError = class extends require_index.makeUnexpectedFileContentError("WavPack") {};
/**
* WavPack Parser
*/
var WavPackParser = class extends require_BasicParser.BasicParser {
	audioDataSize = 0;
	sampleRate = 0;
	dsdMultiplier = 1;
	physicalEof = false;
	async parse() {
		this.metadata.setAudioOnly();
		this.audioDataSize = 0;
		await this.parseWavPackBlocks();
		if (this.physicalEof) return;
		return require_APEv2Parser.tryParseApeHeader(this.metadata, this.tokenizer, this.options);
	}
	async parseWavPackBlocks() {
		let totalSamples;
		let sampleExtent = 0;
		let groupIndex;
		let groupSamples = 0;
		let complete = true;
		let isDsd = false;
		const preamble = /* @__PURE__ */ new Uint8Array(4);
		while (true) {
			if (await this.tokenizer.peekBuffer(preamble, { mayBeLess: true }) < 4) {
				this.physicalEof = true;
				break;
			}
			if (require_APEv2Parser.FourCcToken.get(preamble, 0) !== "wvpk") break;
			const header = await this.tokenizer.readToken(BlockHeaderToken);
			if (header.BlockID !== "wvpk") throw new WavPackContentError("Invalid WavPack Block-ID");
			if (header.blockIndex === 0 && !this.metadata.format.container) {
				this.metadata.setFormat("container", "WavPack");
				this.metadata.setFormat("lossless", !header.flags.isHybrid);
				this.metadata.setFormat("bitsPerSample", header.flags.bitsPerSample);
				this.sampleRate = header.flags.samplingRate;
				isDsd = header.flags.isDSD;
				totalSamples = header.totalSamples > 0 ? header.totalSamples : void 0;
				this.metadata.setFormat("numberOfChannels", header.flags.isMono ? 1 : 2);
				this.metadata.setFormat("codec", header.flags.isDSD ? "DSD" : "PCM");
			}
			const ignoreBytes = header.blockSize - (BlockHeaderToken.len - 8);
			if (ignoreBytes < 0 || this.tokenizer.fileInfo.size !== void 0 && ignoreBytes > this.tokenizer.fileInfo.size - this.tokenizer.position) throw new WavPackContentError("WavPack block exceeds available input");
			if (header.blockIndex === 0) await this.parseMetadataSubBlock(header, ignoreBytes);
			else if (await this.tokenizer.ignore(ignoreBytes) !== ignoreBytes) throw new require_index.EndOfStreamError();
			if (header.blockSamples > 0) {
				if (header.flags.isInitialBlock) {
					complete &&= groupIndex === void 0 && header.blockIndex === sampleExtent;
					groupIndex = header.blockIndex;
					groupSamples = header.blockSamples;
				}
				complete &&= groupIndex === header.blockIndex && groupSamples === header.blockSamples && isDsd === header.flags.isDSD;
				if (header.flags.isFinalBlock) {
					sampleExtent = header.blockIndex + header.blockSamples;
					groupIndex = void 0;
				}
				this.audioDataSize += header.blockSize;
			}
		}
		if (totalSamples === void 0 && complete && groupIndex === void 0 && sampleExtent > 0) totalSamples = sampleExtent * (isDsd ? 8 : 1);
		else if (totalSamples === void 0 && (!complete || groupIndex !== void 0)) this.metadata.addWarning("Cannot determine WavPack duration from incomplete or non-contiguous blocks");
		const samplingRate = this.sampleRate * this.dsdMultiplier;
		if (samplingRate > 0 && Number.isSafeInteger(samplingRate)) this.metadata.setFormat("sampleRate", samplingRate);
		if (totalSamples !== void 0) {
			this.metadata.setFormat("numberOfSamples", totalSamples);
			const rate = this.metadata.format.sampleRate;
			if (rate && rate > 0) this.metadata.setFormat("duration", totalSamples / rate);
		}
		if (this.metadata.format.duration) this.metadata.setFormat("bitrate", this.audioDataSize * 8 / this.metadata.format.duration);
	}
	/**
	* Ref: http://www.wavpack.com/WavPack5FileFormat.pdf, 3.0 Metadata Sub-blocks
	* @param header Header
	* @param remainingLength Remaining length
	*/
	async parseMetadataSubBlock(header, remainingLength) {
		let remaining = remainingLength;
		while (remaining > MetadataIdToken.len) {
			const id = await this.tokenizer.readToken(MetadataIdToken);
			const dataSizeInWords = await this.tokenizer.readNumber(id.largeBlock ? require_index.UINT24_LE : require_index.UINT8);
			const headerSize = MetadataIdToken.len + (id.largeBlock ? require_index.UINT24_LE.len : require_index.UINT8.len);
			if (dataSizeInWords * 2 > remaining - headerSize) throw new WavPackContentError("Metadata sub-block exceeds its enclosing block");
			const data = await this.readToken(new require_index.Uint8ArrayType(dataSizeInWords * 2 - (id.isOddSize ? 1 : 0)));
			switch (id.functionId) {
				case 0: break;
				case 14: {
					if (data.length < 1) throw new WavPackContentError("Truncated WavPack DSD metadata");
					const mp = 2 ** require_index.UINT8.get(data, 0);
					this.dsdMultiplier = mp * 8;
					if (!header.flags.isDSD) throw new WavPackContentError("Only expect DSD block if DSD-flag is set");
					break;
				}
				case 39:
					if (data.length < 3) throw new WavPackContentError("Truncated WavPack sample rate");
					this.sampleRate = require_index.UINT24_LE.get(data, 0);
					break;
				case 36: break;
				case 38: this.metadata.setFormat("audioMD5", data);
			}
			remaining -= MetadataIdToken.len + (id.largeBlock ? require_index.UINT24_LE.len : require_index.UINT8.len) + dataSizeInWords * 2;
			if (id.isOddSize) await this.tokenizer.ignore(1);
		}
		if (remaining !== 0) throw new WavPackContentError("metadata-sub-block should fit it remaining length");
	}
};
exports.WavPackParser = WavPackParser;
