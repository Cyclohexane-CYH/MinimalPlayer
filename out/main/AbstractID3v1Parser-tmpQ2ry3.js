const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
const require_ID3v1Parser = require("./ID3v1Parser-XIc3ltgy.js");
const require_APEv2Parser = require("./APEv2Parser-D_8IuuV3.js");
function getLyricsHeaderLength(beforeID3v1) {
	if (beforeID3v1.length >= 15) {
		const txt = require_index.textDecode(beforeID3v1.subarray(-15), "latin1");
		if (txt.substring(6) === "LYRICS200") return Number.parseInt(txt.substring(0, 6), 10) + 15;
	}
	return 0;
}
// node_modules/music-metadata/lib/id3v1/TrailingTags.js
/**
* Find the ID3v1, Lyrics3 and APEv2 tags at the end of the file.
* Sets `options.hasID3v1` and `options.apeHeader`.
*/
async function scanAppendingHeaders(tokenizer, options = {}) {
	const size = tokenizer.fileInfo.size;
	options.hasID3v1 = false;
	options.apeHeader = void 0;
	if (size <= require_APEv2Parser.TagFooter.len) return;
	const tail = new Uint8Array(Math.min(size, 128 + require_APEv2Parser.TagFooter.len));
	const start = size - tail.length;
	await tokenizer.peekBuffer(tail, { position: start });
	const id3Offset = tail.length - 128;
	const endsInApeFooter = require_APEv2Parser.TagFooter.get(tail, tail.length - require_APEv2Parser.TagFooter.len).ID === require_index.apeTagPreamble;
	options.hasID3v1 = id3Offset >= 0 && require_ID3v1Parser.isID3v1Header(tail, id3Offset) && !endsInApeFooter;
	const apeEnd = options.hasID3v1 ? size - 128 - getLyricsHeaderLength(tail.subarray(0, id3Offset)) : size;
	if (Number.isNaN(apeEnd) || apeEnd <= require_APEv2Parser.TagFooter.len) return;
	const position = apeEnd - require_APEv2Parser.TagFooter.len;
	let footerBytes = tail;
	let offset = position - start;
	if (offset < 0 || apeEnd > size) {
		footerBytes = new Uint8Array(require_APEv2Parser.TagFooter.len);
		await tokenizer.peekBuffer(footerBytes, { position });
		offset = 0;
	}
	const footer = require_APEv2Parser.TagFooter.get(footerBytes, offset);
	if (footer.ID === "APETAGEX") options.apeHeader = {
		footer,
		offset: footer.flags.isHeader ? apeEnd : apeEnd - footer.size
	};
}
// node_modules/music-metadata/lib/id3v1/AbstractID3v1Parser.js
/**
* Parse the audio payload and collect any trailing ID3v1 and APEv2 metadata.
*/
var AbstractID3v1Parser = class extends require_BasicParser.BasicParser {
	async parse() {
		const randomAccess = require_index.isRandomAccessTokenizer(this.tokenizer);
		if (randomAccess && !this.options.skipPostHeaders) await scanAppendingHeaders(this.tokenizer, this.options);
		if (!await this.untilEndOfStream(() => this.parseAudioData())) return;
		if (this.options.skipPostHeaders && this.metadata.hasAny()) {
			this.finalize();
			return;
		}
		if (randomAccess && this.options.skipPostHeaders) await scanAppendingHeaders(this.tokenizer, this.options);
		if (await this.untilEndOfStream(() => new require_ID3v1Parser.ID3v1Parser(this.metadata, this.tokenizer, this.options).parse())) this.finalize();
	}
	/**
	* Run a parse step; an unexpected end of the stream ends parsing without an error.
	* @returns `false` if the stream ended
	*/
	async untilEndOfStream(step) {
		try {
			await step();
			return true;
		} catch (err) {
			if (err instanceof require_index.EndOfStreamError) return false;
			throw err;
		}
	}
	finalize() {}
};
Object.defineProperty(exports, "AbstractID3v1Parser", {
	enumerable: true,
	get: function() {
		return AbstractID3v1Parser;
	}
});
