Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const require_rolldown_runtime = require("./rolldown-runtime-DJsOuYLy.js");
let electron = require("electron");
let fs = require("fs");
let fs_promises = require("fs/promises");
let path = require("path");
let node_fs = require("node:fs");
let node_fs_promises = require("node:fs/promises");
let better_sqlite3 = require("better-sqlite3");
node_fs_promises = require_rolldown_runtime.__toESM(node_fs_promises, 1);
better_sqlite3 = require_rolldown_runtime.__toESM(better_sqlite3);
// node_modules/strtok3/lib/stream/Errors.js
var defaultMessages = "End-Of-Stream";
/**
* Thrown on read operation of the end of file or stream has been reached
*/
var EndOfStreamError = class extends Error {
	constructor() {
		super(defaultMessages);
		this.name = "EndOfStreamError";
	}
};
var AbortError = class extends Error {
	constructor(message = "The operation was aborted") {
		super(message);
		this.name = "AbortError";
	}
};
// node_modules/strtok3/lib/AbortSignal.js
/** Reject an already-cancelled operation before acquiring tokenizer resources. */
function throwIfAborted(signal) {
	if (signal?.aborted) throw new AbortError();
}
/**
* Follow the abort signal while closing waits for pending reads, after the tokenizer has detached its signal.
* A pending read may settle only once it is aborted.
* @param aborted - Whether the tokenizer is aborted already, which an aborted signal must not repeat
* @returns Function to stop following the signal
*/
function followAbort(signal, aborted, abort) {
	const onAbort = () => {
		abort().catch(() => {});
	};
	if (signal?.aborted && !aborted) onAbort();
	signal?.addEventListener("abort", onAbort, { once: true });
	return () => signal?.removeEventListener("abort", onAbort);
}
// node_modules/strtok3/lib/BufferSizeError.js
/** Thrown before a tokenizer or writer buffer exceeds its configured limit. */
var BufferSizeError = class extends RangeError {
	/**
	* Create an error describing an allocation that exceeds the configured limit.
	* @param requestedSize - Requested buffer size in bytes
	* @param maxBufferSize - Configured maximum buffer size in bytes
	*/
	constructor(requestedSize, maxBufferSize) {
		super(`Requested buffer size ${requestedSize} exceeds maxBufferSize ${maxBufferSize}`);
		this.requestedSize = requestedSize;
		this.maxBufferSize = maxBufferSize;
		this.name = "BufferSizeError";
	}
};
/**
* Validate options before acquiring file handles or stream readers.
* @param options - Tokenizer options containing the optional allocation limit
* @returns Configured buffer limit in bytes, or Infinity when the limit is disabled
* @throws RangeError if maxBufferSize is neither a positive safe integer nor Infinity
*/
function getMaxBufferSize(options) {
	const limit = options?.maxBufferSize ?? Number.POSITIVE_INFINITY;
	if (limit !== Number.POSITIVE_INFINITY && (!Number.isSafeInteger(limit) || limit <= 0)) throw new RangeError("maxBufferSize must be a positive safe integer or Infinity");
	return limit;
}
// node_modules/strtok3/lib/validate.js
/** Validate a byte length or position before using it in buffer calculations. */
function validateLength(value, name) {
	if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative safe integer`);
}
/** Reject reading backwards from a source without random access. */
function validateForward(position, currentPosition) {
	if (position < currentPosition) throw new Error("`options.position` must be equal or greater than `tokenizer.position`");
}
/** Return the number of bytes read, rejecting a short read unless `mayBeLess` is set. */
function checkBytesRead(bytesRead, options) {
	if (!options.mayBeLess && bytesRead < options.length) throw new EndOfStreamError();
	return bytesRead;
}
// node_modules/strtok3/lib/AbstractTokenizer.js
function decodeToken(token, uint8Array, bytesRead) {
	if (bytesRead < token.len) throw new EndOfStreamError();
	return token.get(uint8Array, 0);
}
/**
* Core tokenizer
*/
var AbstractTokenizer = class {
	/**
	* Constructor
	* @param options Tokenizer options
	* @protected
	*/
	constructor(options) {
		this.numBuffer = /* @__PURE__ */ new Uint8Array(10);
		/**
		* Tokenizer-stream position
		*/
		this.position = 0;
		this.maxBufferSize = getMaxBufferSize(options);
		throwIfAborted(options?.abortSignal);
		this.onClose = options?.onClose;
		if (options?.abortSignal) {
			this.abortSignal = options.abortSignal;
			this.abortListener = () => {
				this.abort().catch(() => {});
			};
			this.abortSignal.addEventListener("abort", this.abortListener, { once: true });
		}
	}
	removeAbortListener() {
		if (this.abortListener) this.abortSignal?.removeEventListener("abort", this.abortListener);
		this.abortSignal = void 0;
		this.abortListener = void 0;
	}
	/**
	* Read a token from the tokenizer-stream
	* @param token - The token to read
	* @param position - If provided, the desired position in the tokenizer-stream
	* @returns Promise with token data
	*/
	async readToken(token, position = this.position) {
		this.validateTokenRead(token.len, position);
		const uint8Array = new Uint8Array(token.len);
		return decodeToken(token, uint8Array, await this.readBuffer(uint8Array, { position }));
	}
	/**
	* Peek a token from the tokenizer-stream.
	* @param token - Token to peek from the tokenizer-stream.
	* @param position - Offset where to begin reading within the file. If position is null, data will be read from the current file position.
	* @returns Promise with token data
	*/
	async peekToken(token, position = this.position) {
		const peekPosition = position ?? this.position;
		this.validateTokenRead(token.len, peekPosition, true);
		const uint8Array = new Uint8Array(token.len);
		return decodeToken(token, uint8Array, await this.peekBuffer(uint8Array, { position: peekPosition }));
	}
	/**
	* Read a numeric token from the stream
	* @param token - Numeric token
	* @returns Promise with number
	*/
	async readNumber(token) {
		return decodeToken(token, this.numBuffer, await this.readBuffer(this.numBuffer, { length: token.len }));
	}
	/**
	* Read a numeric token from the stream
	* @param token - Numeric token
	* @returns Promise with number
	*/
	async peekNumber(token) {
		return decodeToken(token, this.numBuffer, await this.peekBuffer(this.numBuffer, { length: token.len }));
	}
	/**
	* Ignore number of bytes, advances the pointer in under tokenizer-stream.
	* @param length - Number of bytes to ignore.  Must be ≥ 0.
	* @return resolves the number of bytes ignored, equals length if this available, otherwise the number of bytes available
	*/
	async ignore(length) {
		if (length < 0) throw new RangeError("ignore length must be ≥ 0 bytes");
		this.validateLength(length, "ignore length");
		this.validateLength(this.position + length, "end position");
		if (this.fileInfo.size !== void 0) {
			const bytesLeft = Math.max(0, this.fileInfo.size - this.position);
			if (length > bytesLeft) {
				this.position += bytesLeft;
				return bytesLeft;
			}
		}
		this.position += length;
		return length;
	}
	close() {
		if (!this.closePromise) {
			this.removeAbortListener();
			this.closePromise = Promise.resolve().then(() => this.closeOnce());
		}
		return this.closePromise;
	}
	/** Perform cleanup once, sharing completion and the first error across close calls. */
	async closeOnce() {
		await this.abort();
		await this.onClose?.();
	}
	/**
	* Validate a byte length or position before using it in buffer calculations.
	* @param value - Value that must be a non-negative safe integer
	* @param name - Label used in the validation error
	* @throws RangeError if the value is negative or not a safe integer
	*/
	validateLength(value, name) {
		validateLength(value, name);
	}
	/**
	* Validate a requested buffer size against the configured allocation limit.
	* @param length - Requested buffer size in bytes
	* @throws RangeError if the length is negative or not a safe integer
	* @throws BufferSizeError if the length exceeds maxBufferSize
	*/
	validateBufferSize(length) {
		this.validateLength(length, "buffer length");
		if (length > this.maxBufferSize) throw new BufferSizeError(length, this.maxBufferSize);
	}
	/**
	* Validate a token request before allocating a buffer or consuming input.
	* @param length - Token length in bytes
	* @param position - Byte offset where the token starts
	* @param peek - Whether to include skipped stream bytes in the lookahead limit
	* @throws RangeError if a length or position is negative or not a safe integer
	* @throws BufferSizeError if the token buffer or stream lookahead exceeds maxBufferSize
	* @throws Error if a stream request starts before the current position
	* @throws EndOfStreamError if the token extends beyond the known input size
	*/
	validateTokenRead(length, position, peek = false) {
		this.validateBufferSize(length);
		this.validateLength(position, "position");
		this.validateLength(position + length, "end position");
		if (!this.supportsRandomAccess()) {
			validateForward(position, this.position);
			if (peek) this.validateBufferSize(length + position - this.position);
		}
		if (this.fileInfo.size !== void 0 && length > this.fileInfo.size - position) throw new EndOfStreamError();
	}
	/**
	* Apply defaults and validate buffer read or peek options.
	* @param uint8Array - Target buffer whose length is the default read length
	* @param options - Requested length, position and partial-read behavior
	* @returns Validated options with an explicit length, position and mayBeLess flag
	* @throws RangeError if a length or position is invalid, or the length exceeds the target buffer
	* @throws Error if a stream request starts before the current position
	*/
	normalizeOptions(uint8Array, options) {
		const length = options?.length ?? uint8Array.length;
		const position = options?.position ?? this.position;
		this.validateLength(length, "length");
		this.validateLength(position, "position");
		this.validateLength(position + length, "end position");
		if (length > uint8Array.length) throw new RangeError("length must not exceed the target buffer length");
		if (!this.supportsRandomAccess()) validateForward(position, this.position);
		return {
			length,
			position,
			mayBeLess: options?.mayBeLess ?? false
		};
	}
	abort() {
		this.removeAbortListener();
		return Promise.resolve();
	}
};
// node_modules/strtok3/lib/AbstractRandomAccessTokenizer.js
/**
* Base for a tokenizer which can read from any position of a source of known size.
* An implementation provides `fileInfo` and `readAt()`; the cursor, option validation and token decoding are shared.
*/
var AbstractRandomAccessTokenizer = class extends AbstractTokenizer {
	/**
	* Read buffer from tokenizer
	* @param uint8Array - Target Uint8Array to fill with data read from the source
	* @param options - Read behaviour options
	* @returns Promise with number of bytes read
	*/
	async readBuffer(uint8Array, options) {
		const normOptions = this.normalizeOptions(uint8Array, options);
		const bytesRead = await this.peekBuffer(uint8Array, normOptions);
		this.position = normOptions.position + bytesRead;
		return bytesRead;
	}
	/**
	* Peek (read ahead) buffer from tokenizer
	* @param uint8Array - Target Uint8Array to fill with data peeked from the source
	* @param options - Read behaviour options
	* @returns Promise with number of bytes peeked
	*/
	async peekBuffer(uint8Array, options) {
		return this.readAt(uint8Array, this.normalizeOptions(uint8Array, options));
	}
	supportsRandomAccess() {
		return true;
	}
	setPosition(position) {
		this.validateLength(position, "position");
		this.position = position;
	}
};
// node_modules/strtok3/lib/AbortableRandomAccessTokenizer.js
/**
* Base of the random-access tokenizers in this package: once aborted, reads, peeks and `ignore()` reject with AbortError.
* Separate from AbstractRandomAccessTokenizer, whose external implementations define their own abort behavior.
*/
var AbortableRandomAccessTokenizer = class extends AbstractRandomAccessTokenizer {
	constructor() {
		super(...arguments);
		this.aborted = false;
		/** Set once `closeOnce()` has waited for pending reads: a later `abort()` is part of the cleanup. */
		this.cleanedUp = false;
	}
	/** Call before each physical read, and before using its result. */
	assertNotAborted() {
		if (this.aborted) throw new AbortError();
	}
	async readBuffer(uint8Array, options) {
		this.assertNotAborted();
		return super.readBuffer(uint8Array, options);
	}
	async peekBuffer(uint8Array, options) {
		this.assertNotAborted();
		const bytesRead = await super.peekBuffer(uint8Array, options);
		this.assertNotAborted();
		return bytesRead;
	}
	async readToken(token, position) {
		this.assertNotAborted();
		return super.readToken(token, position);
	}
	async peekToken(token, position) {
		this.assertNotAborted();
		return super.peekToken(token, position);
	}
	async ignore(length) {
		this.assertNotAborted();
		return super.ignore(length);
	}
	/** Reject pending and later operations. Resources are kept until `close()`. */
	abort() {
		this.aborted || (this.aborted = !this.cleanedUp);
		return super.abort();
	}
	async closeOnce() {
		this.cleanedUp = true;
		await super.closeOnce();
	}
};
// node_modules/strtok3/lib/isRandomAccessTokenizer.js
/**
* Check for random-access capability, position control and a known file size.
* A known size alone does not imply random access.
*/
function isRandomAccessTokenizer(tokenizer) {
	return tokenizer.supportsRandomAccess() && "setPosition" in tokenizer && typeof tokenizer.setPosition === "function" && typeof tokenizer.fileInfo.size === "number";
}
// node_modules/strtok3/lib/ReadAheadTokenizer.js
var defaultWindowSize = 16384;
var defaultMaxWindows = 4;
function validateOptions(source, options) {
	if (!isRandomAccessTokenizer(source)) throw new TypeError("Read-ahead requires a random-access tokenizer");
	for (const name of ["windowSize", "maxWindows"]) {
		const value = options?.[name];
		if (value !== void 0 && (!Number.isSafeInteger(value) || value <= 0)) throw new RangeError(`${name} must be a positive safe integer`);
	}
	return options;
}
/**
* Serves small reads and peeks of a random-access tokenizer from a few windows read in one piece,
* so that parsing many small tokens does not read from the source for each of them.
* It has its own cursor and reads the source by position only.
* The source is borrowed: `close()` leaves it open, `abort()` propagates to it.
*/
var ReadAheadTokenizer = class extends AbortableRandomAccessTokenizer {
	/**
	* @param source - Tokenizer to read from, which the caller closes after this one;
	* `prefetch()` requires that it supports overlapping peeks at explicit positions
	* @param options - Window and tokenizer options
	*/
	constructor(source, options) {
		super(validateOptions(source, options));
		this.source = source;
		this.windows = [];
		this.pending = /* @__PURE__ */ new Set();
		this.closing = false;
		this.fileInfo = source.fileInfo;
		this.signal = options?.abortSignal;
		this.windowSize = Math.min(options?.windowSize ?? defaultWindowSize, this.maxBufferSize);
		this.maxWindows = options?.maxWindows ?? defaultMaxWindows;
	}
	/**
	* Start reading a range ahead of the parser, without waiting for it.
	* Ranges requested together are read in parallel, such as the head and the tail of a file.
	* A read within the range waits for it; a failed prefetch is reported by the read of those bytes.
	* @param position - First byte of the range
	* @param length - Length of the range, at most `maxBufferSize`; the part beyond the size of the source is ignored
	*/
	prefetch(position, length) {
		this.validateLength(position, "position");
		this.validateLength(length, "length");
		this.validateLength(position + length, "end position");
		const count = Math.min(length, this.fileInfo.size - position);
		if (count <= 0 || this.closing || this.aborted) return;
		this.validateBufferSize(count);
		if (this.findWindow(position, count) || this.findPending(position, count)) return;
		const bytes = new Uint8Array(count);
		const read = {
			position,
			length: count,
			done: Promise.resolve()
		};
		read.done = this.source.peekBuffer(bytes, {
			position,
			mayBeLess: true
		}).then((bytesRead) => this.addWindow(position, bytes.subarray(0, bytesRead)), () => {}).finally(() => this.pending.delete(read));
		this.pending.add(read);
	}
	async readAt(target, options) {
		const { position, length } = options;
		if (length === 0) return 0;
		await this.findPending(position, length)?.done;
		this.assertNotAborted();
		const window = this.findWindow(position, length);
		if (window) {
			const offset = position - window.position;
			target.set(window.bytes.subarray(offset, offset + length));
			return length;
		}
		const available = this.fileInfo.size - position;
		let bytesRead;
		if (length >= this.windowSize || length > available) bytesRead = await this.source.peekBuffer(target, {
			length,
			position,
			mayBeLess: true
		});
		else {
			const bytes = new Uint8Array(Math.min(this.windowSize, available));
			const count = await this.source.peekBuffer(bytes, {
				position,
				mayBeLess: true
			});
			this.addWindow(position, bytes.subarray(0, count));
			bytesRead = Math.min(count, length);
			target.set(bytes.subarray(0, bytesRead));
		}
		this.assertNotAborted();
		return checkBytesRead(bytesRead, options);
	}
	/** Explicit cancellation propagates to the borrowed source and affects its other users. */
	async abort() {
		const sourceAborted = this.cleanedUp ? void 0 : this.source.abort();
		await super.abort();
		await sourceAborted;
	}
	/** Release the windows once the pending prefetches are done. Never close the borrowed source. */
	async closeOnce() {
		this.closing = true;
		const unfollow = followAbort(this.signal, this.aborted, () => this.abort());
		await Promise.allSettled([...this.pending].map((read) => read.done));
		unfollow();
		this.windows.length = 0;
		await super.closeOnce();
	}
	findWindow(position, length) {
		const index = this.windows.findIndex((window) => position >= window.position && position + length <= window.position + window.bytes.length);
		if (index === -1) return;
		const [window] = this.windows.splice(index, 1);
		this.windows.push(window);
		return window;
	}
	findPending(position, length) {
		for (const read of this.pending) if (position >= read.position && position + length <= read.position + read.length) return read;
	}
	addWindow(position, bytes) {
		if (bytes.length === 0 || this.closing) return;
		if (this.windows.length >= this.maxWindows) this.windows.shift();
		this.windows.push({
			position,
			bytes
		});
	}
};
// node_modules/strtok3/lib/NotRegularFileError.js
/** Thrown when regularFileOnly is enabled and the opened handle is not a regular file. */
var NotRegularFileError = class extends Error {
	constructor(path) {
		super(`Not a regular file: ${path}`);
		this.path = path;
		this.name = "NotRegularFileError";
	}
};
// node_modules/strtok3/lib/index.js
var fromFile = class FileTokenizer extends AbortableRandomAccessTokenizer {
	/**
	* Create tokenizer from provided file path
	* @param sourceFilePath File path
	* @param options Tokenizer options
	*/
	static async fromFile(sourceFilePath, options) {
		getMaxBufferSize(options);
		throwIfAborted(options?.abortSignal);
		const flags = options?.regularFileOnly ? node_fs.constants.O_RDONLY | node_fs.constants.O_NONBLOCK : "r";
		const fileHandle = await node_fs_promises.default.open(sourceFilePath, flags);
		try {
			const stat = await fileHandle.stat();
			if (options?.regularFileOnly && !stat.isFile()) throw new NotRegularFileError(sourceFilePath);
			return new FileTokenizer(fileHandle, {
				...options,
				fileInfo: {
					...options?.fileInfo,
					path: sourceFilePath,
					size: stat.size
				}
			});
		} catch (error) {
			await fileHandle.close();
			throw error;
		}
	}
	constructor(fileHandle, options) {
		super(options);
		this.fileHandle = fileHandle;
		this.pendingReads = /* @__PURE__ */ new Set();
		this.fileInfo = options.fileInfo;
		this.signal = options.abortSignal;
	}
	/**
	* Read buffer from file
	* @param uint8Array - Uint8Array to write result to
	* @param options - Read behaviour options
	* @returns Promise number of bytes read
	*/
	async readBuffer(uint8Array, options) {
		this.assertNotAborted();
		const normOptions = this.normalizeOptions(uint8Array, options);
		this.position = normOptions.position;
		return this.readBufferAt(uint8Array, normOptions, true);
	}
	readAt(target, options) {
		return this.readBufferAt(target, options, false);
	}
	/**
	* Fill requests across short file reads; only a zero-byte read establishes EOF.
	* Keep this policy below token decoding and independent of the size recorded at open.
	* mayBeLess tolerates EOF, not fragmentation; peeks never commit cursor progress.
	*/
	async readBufferAt(uint8Array, options, advancePosition) {
		let bytesRead = 0;
		while (bytesRead < options.length) {
			this.assertNotAborted();
			const read = this.fileHandle.read(uint8Array, bytesRead, options.length - bytesRead, options.position + bytesRead);
			this.pendingReads.add(read);
			const res = await read.finally(() => this.pendingReads.delete(read));
			this.assertNotAborted();
			bytesRead += res.bytesRead;
			if (advancePosition) this.position += res.bytesRead;
			if (res.bytesRead === 0) break;
		}
		return checkBytesRead(bytesRead, options);
	}
	async closeOnce() {
		if (this.pendingReads.size > 0) {
			const unfollow = followAbort(this.signal, this.aborted, () => this.abort());
			await Promise.allSettled(this.pendingReads);
			unfollow();
		}
		await this.fileHandle.close();
		await super.closeOnce();
	}
}.fromFile;
// node_modules/music-metadata/lib/ParseError.js
var makeParseError = (name) => {
	return class ParseError extends Error {
		name;
		constructor(message) {
			super(message);
			this.name = name;
		}
	};
};
var CouldNotDetermineFileTypeError = class extends makeParseError("CouldNotDetermineFileTypeError") {};
var UnsupportedFileTypeError = class extends makeParseError("UnsupportedFileTypeError") {};
var UnexpectedFileContentError = class extends makeParseError("UnexpectedFileContentError") {
	fileType;
	constructor(fileType, message) {
		super(message);
		this.fileType = fileType;
	}
	toString() {
		return `${this.name} (FileType: ${this.fileType}): ${this.message}`;
	}
};
var FieldDecodingError = class extends makeParseError("FieldDecodingError") {};
var InternalParserError = class extends makeParseError("InternalParserError") {};
var makeUnexpectedFileContentError = (fileType) => {
	return class extends UnexpectedFileContentError {
		constructor(message) {
			super(fileType, message);
		}
	};
};
// node_modules/music-metadata/lib/common/Allocation.js
var defaultMaxMemoryAllocation = 67108864;
var defaultMaxMetadataEntries = 1e5;
var defaultMaxChapterCount = 1e3;
var readChunkSize = 65536;
var allocationError = (message) => new UnexpectedFileContentError("metadata", message);
function getMaxMemoryAllocation(options) {
	const limit = options.maxMemoryAllocation ?? 67108864;
	if (!Number.isSafeInteger(limit) || limit <= 0) throw new RangeError("maxMemoryAllocation must be a positive safe integer");
	return limit;
}
/** Limit entries in an individual decoded list or table, independently of byte-buffer limits. */
function getMaxMetadataEntries(options) {
	const limit = options.maxMetadataEntries ?? 1e5;
	if (!Number.isSafeInteger(limit) || limit <= 0) throw new RangeError("maxMetadataEntries must be a positive safe integer");
	return limit;
}
/**
* Limit the entries of all lists together, as repeating a list gets around the limit per list.
* A lower `maxMetadataEntries` applies to each list only; a higher one raises this limit as well.
*/
function getMaxTotalEntries(options) {
	return Math.max(getMaxMetadataEntries(options), defaultMaxMetadataEntries);
}
/**
* Number of entries a tag value retains: a value can be a list, or hold lists, such as synchronized lyrics.
* The frames which are embedded in an ID3v2 chapter are counted as well.
* The value itself is not counted on top of its lists, so that a list at its own limit is accepted.
*/
function countMetadataEntries(value) {
	if (Array.isArray(value)) return Math.max(1, value.length);
	let count = 0;
	if (value && typeof value === "object" && !ArrayBuffer.isView(value)) {
		const embedded = value instanceof Map;
		for (const item of embedded ? value.values() : Object.values(value)) count += embedded || item instanceof Map ? countMetadataEntries(item) : Array.isArray(item) ? item.length : 0;
	}
	return Math.max(1, count);
}
/** Warnings kept per file: a crafted file can otherwise raise one every few bytes. */
function getMaxWarnings(options) {
	const limit = options.maxWarnings ?? 1e3;
	if (!Number.isSafeInteger(limit) || limit <= 0) throw new RangeError("maxWarnings must be a positive safe integer");
	return limit;
}
/** Maximum chapters returned by supported chapter parsers. */
function getMaxChapterCount(options) {
	const limit = options.maxChapterCount ?? 1e3;
	if (!Number.isSafeInteger(limit) || limit <= 0) throw new RangeError("maxChapterCount must be a positive safe integer");
	return limit;
}
/** Configure the tokenizer safety net once, using the same limit as parser-owned buffers. */
function getTokenizerOptions(options, fileInfo) {
	return {
		maxBufferSize: getMaxMemoryAllocation(options),
		fileInfo
	};
}
/** Check untrusted lengths before allocating, including accumulated stream payloads. */
function validateAllocation(length, options, makeError = allocationError) {
	if (!Number.isSafeInteger(length) || length < 0) throw makeError(`Invalid allocation size: ${length}`);
	const limit = getMaxMemoryAllocation(options);
	if (length > limit) throw makeError(`Metadata size ${length} exceeds allocation limit ${limit} (buffering limit)`);
}
function validateAvailableBytes(tokenizer, length, position) {
	if (tokenizer.fileInfo.size !== void 0 && length > tokenizer.fileInfo.size - position) throw new EndOfStreamError();
}
/** Read only bounded chunks from streams; an advertised stream size does not prove bytes exist. */
async function readBuffer(tokenizer, length, options, position = tokenizer.position, makeError = allocationError) {
	validateAllocation(length, options, makeError);
	validateAvailableBytes(tokenizer, length, position);
	if (!isRandomAccessTokenizer(tokenizer) && length > readChunkSize) {
		const chunks = [];
		for (let remaining = length; remaining > 0;) {
			const chunk = new Uint8Array(Math.min(remaining, readChunkSize));
			if (await tokenizer.readBuffer(chunk, { position }) !== chunk.length) throw new EndOfStreamError();
			chunks.push(chunk);
			remaining -= chunk.length;
			position += chunk.length;
		}
		const buffer = new Uint8Array(length);
		let offset = 0;
		for (const chunk of chunks) {
			buffer.set(chunk, offset);
			offset += chunk.length;
		}
		return buffer;
	}
	const buffer = new Uint8Array(length);
	if (await tokenizer.readBuffer(buffer, { position }) !== length) throw new EndOfStreamError();
	return buffer;
}
/** Bound custom tokenizer reads and buffer large stream payloads incrementally. */
async function readToken(tokenizer, token, options, position = tokenizer.position, makeError = allocationError) {
	validateAllocation(token.len, options, makeError);
	validateAvailableBytes(tokenizer, token.len, position);
	if (token.len <= readChunkSize) return tokenizer.readToken(token, position);
	return token.get(await readBuffer(tokenizer, token.len, options, position, makeError), 0);
}
// node_modules/media-typer/dist/index.js
var typeRegExp = /^[A-Za-z0-9][A-Za-z0-9!#$&^_-]{0,126}\/[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]{0,126}$/;
/**
* Parse media type to object.
*/
function parse(str) {
	if (!typeRegExp.test(str)) throw new TypeError(`Invalid media type: ${str}`);
	const slashIndex = str.indexOf("/");
	const type = str.slice(0, slashIndex).toLowerCase();
	let subtype = str.slice(slashIndex + 1).toLowerCase();
	let suffix;
	const index = subtype.lastIndexOf("+");
	if (index !== -1) {
		suffix = subtype.slice(index + 1);
		subtype = subtype.slice(0, index);
	}
	return {
		type,
		subtype,
		suffix
	};
}
// node_modules/music-metadata/lib/aiff/AiffLoader.js
var aiffParser;
var aiffParserLoader = {
	parserType: "aiff",
	extensions: [
		".aif",
		".aiff",
		".aifc"
	],
	mimeTypes: [
		"audio/aiff",
		"audio/aif",
		"audio/aifc",
		"application/aiff"
	],
	async load() {
		aiffParser ??= (await Promise.resolve().then(() => require("./AiffParser-BYIYF1Eh.js"))).AIFFParser;
		return aiffParser;
	}
};
// node_modules/music-metadata/lib/amr/AmrLoader.js
var amrParser;
var amrParserLoader = {
	parserType: "amr",
	extensions: [".amr", ".awb"],
	mimeTypes: ["audio/amr", "audio/amr-wb"],
	async load() {
		amrParser ??= (await Promise.resolve().then(() => require("./AmrParser-D626Qy3Y.js"))).AmrParser;
		return amrParser;
	}
};
// node_modules/music-metadata/lib/apev2/Apev2Loader.js
var apeParser;
var apeTagParser;
var apeParserLoader = {
	parserType: "apev2",
	extensions: [".ape"],
	mimeTypes: ["audio/ape", "audio/monkeys-audio"],
	async load() {
		apeParser ??= (await Promise.resolve().then(() => require("./APEv2Parser-D_8IuuV3.js")).then((n) => n.APEv2Parser_exports)).APEv2Parser;
		return apeParser;
	}
};
var apeTagLoader = {
	parserType: "ape-tag",
	leadingHeader: true,
	extensions: [],
	mimeTypes: [],
	async load() {
		apeTagParser ??= (await Promise.resolve().then(() => require("./APEv2Parser-D_8IuuV3.js")).then((n) => n.APEv2Parser_exports)).APEv2TagParser;
		return apeTagParser;
	}
};
// node_modules/music-metadata/lib/asf/AsfLoader.js
var asfParser;
var asfParserLoader = {
	parserType: "asf",
	extensions: [
		".asf",
		".wma",
		".wmv"
	],
	mimeTypes: [
		"audio/ms-wma",
		"video/ms-wmv",
		"audio/ms-asf",
		"video/ms-asf",
		"application/vnd.ms-asf"
	],
	async load() {
		asfParser ??= (await Promise.resolve().then(() => require("./AsfParser-BFdWXmhg.js"))).AsfParser;
		return asfParser;
	}
};
// node_modules/music-metadata/lib/caf/CafLoader.js
var cafParser;
var cafParserLoader = {
	parserType: "caf",
	extensions: [".caf", ".caff"],
	mimeTypes: ["audio/caf", "application/caf"],
	async load() {
		cafParser ??= (await Promise.resolve().then(() => require("./CafParser-BvHnBkk8.js"))).CafParser;
		return cafParser;
	}
};
// node_modules/music-metadata/lib/common/MediaFileType.js
/** ASF and DSDIFF have the longest fixed signatures. */
var mediaTypeProbeLength = 16;
function matches(data, signature, offset = 0) {
	if (offset + signature.length > data.length) return false;
	for (let index = 0; index < signature.length; ++index) {
		const byte = typeof signature === "string" ? signature.charCodeAt(index) : signature[index];
		if (data[offset + index] !== byte) return false;
	}
	return true;
}
var apeTagPreamble = "APETAGEX";
function getFileTypeBoxSize(data) {
	return matches(data, "ftyp", 4) ? data[0] * 16777216 + data[1] * 65536 + data[2] * 256 + data[3] : 0;
}
function detectFixedImageSignature(data) {
	if (matches(data, [
		255,
		216,
		255
	])) return "image/jpeg";
	if (matches(data, [
		137,
		80,
		78,
		71,
		13,
		10,
		26,
		10
	])) return "image/png";
	if (matches(data, "GIF87a") || matches(data, "GIF89a")) return "image/gif";
	if (matches(data, "RIFF") && matches(data, "WEBP", 8)) return "image/webp";
	if (matches(data, "BM")) return "image/bmp";
	if (matches(data, [
		73,
		73,
		42,
		0
	]) || matches(data, [
		77,
		77,
		0,
		42
	])) return "image/tiff";
}
/** Inspect existing artwork bytes, including the compatible brands in an ISO file-type box. */
function detectImageType(data) {
	if (matches(data, "ftyp", 4)) {
		if (matches(data, "avif", 8) || matches(data, "avis", 8)) return "image/avif";
		const end = Math.min(getFileTypeBoxSize(data), data.length);
		for (let offset = 16; offset + 4 <= end; offset += 4) if (matches(data, "avif", offset) || matches(data, "avis", offset)) return "image/avif";
	}
	return detectFixedImageSignature(data);
}
var isoBoxTypes = [
	"ftyp",
	"moov",
	"mdat",
	"wide",
	"free",
	"skip",
	"styp",
	"uuid"
];
/** Consume only the zero fill between a completed ID3v2 tag and the next header. */
async function skipPostId3Zeros(tokenizer) {
	let probe = /* @__PURE__ */ new Uint8Array(2048);
	while (true) {
		let length;
		try {
			length = await tokenizer.peekBuffer(probe, { mayBeLess: true });
		} catch (error) {
			if (!(error instanceof BufferSizeError) || error.maxBufferSize >= probe.length) throw error;
			probe = probe.subarray(0, error.maxBufferSize);
			continue;
		}
		if (length === 0 || probe[0] !== 0) return;
		const firstNonzero = probe.subarray(0, length).findIndex((byte) => byte !== 0);
		await tokenizer.ignore(firstNonzero < 0 ? length : firstNonzero);
		if (firstNonzero >= 0) return;
	}
}
/** Peek at the current signature. A null result means end of input. */
async function detectMediaType(tokenizer, maxBufferSize) {
	const probe = new Uint8Array(Math.min(mediaTypeProbeLength, maxBufferSize));
	const length = await tokenizer.peekBuffer(probe, { mayBeLess: true });
	if (length === 0) return null;
	const header = probe.subarray(0, length);
	const type = detectMediaSignature(header, 0);
	if (type) return { type };
	const mimeType = detectImageType(header);
	if (mimeType) throw new UnsupportedFileTypeError(`Guessed MIME-type not supported: ${mimeType}`);
	return { fallbackType: detectMediaSignature(header) };
}
/** Detect parser families rather than codecs; the selected parser validates the complete container. */
function detectMediaSignature(data, maxLeadingJunkBytes = 10) {
	if (matches(data, "ID3")) return "id3v2";
	if (matches(data, "APETAGEX")) return "ape-tag";
	if (matches(data, "fLaC")) return "flac";
	if (matches(data, "OggS")) return "ogg";
	if (matches(data, "RIFF") && (matches(data, "WAVE", 8) || matches(data, "AVI ", 8))) return "riff";
	if ((matches(data, "RF64") || matches(data, "BW64")) && matches(data, "WAVE", 8)) return "riff";
	if (matches(data, "FORM") && (matches(data, "AIFF", 8) || matches(data, "AIFC", 8))) return "aiff";
	if (matches(data, "MAC ")) return "apev2";
	if (matches(data, "wvpk")) return "wavpack";
	if (matches(data, "MPCK") || matches(data, "MP+")) return "musepack";
	if (matches(data, "DSD ")) return "dsf";
	if (matches(data, "FRM8") && matches(data, "DSD ", 12)) return "dsdiff";
	if (matches(data, "caff")) return "caf";
	if (matches(data, "#!AMR")) return "amr";
	if (matches(data, [
		48,
		38,
		178,
		117,
		142,
		102,
		207,
		17,
		166,
		217,
		0,
		170,
		0,
		98,
		206,
		108
	])) return "asf";
	if (matches(data, [
		26,
		69,
		223,
		163
	])) return "matroska";
	if (matches(data, "ftyp", 4)) {
		if (data.length < 12) return;
		if ([
			"avif",
			"avis",
			"heic",
			"heix",
			"hevc",
			"hevx",
			"mif1",
			"msf1"
		].some((brand) => matches(data, brand, 8))) return;
		return "mp4";
	}
	if (data.length >= 8 && isoBoxTypes.some((atom) => matches(data, atom, 4))) return "mp4";
	for (let offset = 0; offset <= maxLeadingJunkBytes && offset + 4 <= data.length; ++offset) {
		if (data[offset] !== 255) continue;
		const second = data[offset + 1];
		const third = data[offset + 2];
		if ((second & 246) === 240 && (third & 60) < 52) return "adts";
		if ((second & 224) === 224 && (second & 24) !== 8 && (second & 6) !== 0 && (third & 240) !== 240 && (third & 12) !== 12) return "mpeg";
	}
}
// node_modules/@borewit/text-codec/lib/index.js
var WINDOWS_1252_EXTRA = {
	128: "€",
	130: "‚",
	131: "ƒ",
	132: "„",
	133: "…",
	134: "†",
	135: "‡",
	136: "ˆ",
	137: "‰",
	138: "Š",
	139: "‹",
	140: "Œ",
	142: "Ž",
	145: "‘",
	146: "’",
	147: "“",
	148: "”",
	149: "•",
	150: "–",
	151: "—",
	152: "˜",
	153: "™",
	154: "š",
	155: "›",
	156: "œ",
	158: "ž",
	159: "Ÿ"
};
var WINDOWS_1252_REVERSE = {};
for (const [code, char] of Object.entries(WINDOWS_1252_EXTRA)) WINDOWS_1252_REVERSE[char] = Number.parseInt(code, 10);
var _utf8Decoder;
var _utf8Encoder;
function utf8Decoder() {
	if (_utf8Decoder === void 0) try {
		_utf8Decoder = typeof globalThis.TextDecoder === "undefined" ? null : new globalThis.TextDecoder("utf-8");
	} catch {
		_utf8Decoder = null;
	}
	return _utf8Decoder !== null && _utf8Decoder !== void 0 ? _utf8Decoder : void 0;
}
function utf8Encoder() {
	if (_utf8Encoder === void 0) try {
		_utf8Encoder = typeof globalThis.TextEncoder === "undefined" ? null : new globalThis.TextEncoder();
	} catch {
		_utf8Encoder = null;
	}
	return _utf8Encoder !== null && _utf8Encoder !== void 0 ? _utf8Encoder : void 0;
}
var CHUNK = 32768;
var REPLACEMENT = 65533;
/**
* Decode text from binary data
*/
function textDecode(bytes, encoding = "utf-8") {
	switch (encoding.toLowerCase()) {
		case "utf-8":
		case "utf8": {
			const dec = utf8Decoder();
			return dec ? dec.decode(bytes) : decodeUTF8(bytes);
		}
		case "utf-16le": return decodeUTF16LE(bytes);
		case "us-ascii":
		case "ascii": return decodeASCII(bytes);
		case "latin1":
		case "iso-8859-1": return decodeLatin1(bytes);
		case "windows-1252": return decodeWindows1252(bytes);
		default: throw new RangeError(`Encoding '${encoding}' not supported`);
	}
}
function textEncode(input = "", encoding = "utf-8") {
	switch (encoding.toLowerCase()) {
		case "utf-8":
		case "utf8": {
			const enc = utf8Encoder();
			return enc ? enc.encode(input) : encodeUTF8(input);
		}
		case "utf-16le": return encodeUTF16LE(input);
		case "us-ascii":
		case "ascii": return encodeASCII(input);
		case "latin1":
		case "iso-8859-1": return encodeLatin1(input);
		case "windows-1252": return encodeWindows1252(input);
		default: throw new RangeError(`Encoding '${encoding}' not supported`);
	}
}
function flushChunk(parts, chunk) {
	if (chunk.length === 0) return;
	parts.push(String.fromCharCode.apply(null, chunk));
	chunk.length = 0;
}
function pushCodeUnit(parts, chunk, codeUnit) {
	chunk.push(codeUnit);
	if (chunk.length >= CHUNK) flushChunk(parts, chunk);
}
function pushCodePoint(parts, chunk, cp) {
	if (cp <= 65535) {
		pushCodeUnit(parts, chunk, cp);
		return;
	}
	cp -= 65536;
	pushCodeUnit(parts, chunk, 55296 + (cp >> 10));
	pushCodeUnit(parts, chunk, 56320 + (cp & 1023));
}
function decodeUTF8(bytes) {
	const parts = [];
	const chunk = [];
	let i = 0;
	if (bytes.length >= 3 && bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) i = 3;
	while (i < bytes.length) {
		const b1 = bytes[i];
		if (b1 <= 127) {
			pushCodeUnit(parts, chunk, b1);
			i++;
			continue;
		}
		if (b1 < 194 || b1 > 244) {
			pushCodeUnit(parts, chunk, REPLACEMENT);
			i++;
			continue;
		}
		const length = b1 <= 223 ? 2 : b1 <= 239 ? 3 : 4;
		let cp = b1 & 127 >> length;
		let lower = b1 === 224 ? 160 : b1 === 240 ? 144 : 128;
		let upper = b1 === 237 ? 159 : b1 === 244 ? 143 : 191;
		let consumed = 1;
		i++;
		while (consumed < length && i < bytes.length) {
			const next = bytes[i];
			if (next < lower || next > upper) break;
			cp = cp << 6 | next & 63;
			consumed++;
			i++;
			lower = 128;
			upper = 191;
		}
		pushCodePoint(parts, chunk, consumed === length ? cp : REPLACEMENT);
	}
	flushChunk(parts, chunk);
	return parts.join("");
}
function decodeUTF16LE(bytes) {
	const parts = [];
	const chunk = [];
	const len = bytes.length;
	let i = 0;
	if (len >= 2 && bytes[0] === 255 && bytes[1] === 254) i = 2;
	while (i + 1 < len) {
		const u1 = bytes[i] | bytes[i + 1] << 8;
		i += 2;
		if (u1 >= 55296 && u1 <= 56319) {
			if (i + 1 < len) {
				const u2 = bytes[i] | bytes[i + 1] << 8;
				if (u2 >= 56320 && u2 <= 57343) {
					pushCodeUnit(parts, chunk, u1);
					pushCodeUnit(parts, chunk, u2);
					i += 2;
				} else pushCodeUnit(parts, chunk, REPLACEMENT);
			} else pushCodeUnit(parts, chunk, REPLACEMENT);
			continue;
		}
		if (u1 >= 56320 && u1 <= 57343) {
			pushCodeUnit(parts, chunk, REPLACEMENT);
			continue;
		}
		pushCodeUnit(parts, chunk, u1);
	}
	if (i < len) pushCodeUnit(parts, chunk, REPLACEMENT);
	flushChunk(parts, chunk);
	return parts.join("");
}
function decodeASCII(bytes) {
	const parts = [];
	for (let i = 0; i < bytes.length; i += CHUNK) {
		const end = Math.min(bytes.length, i + CHUNK);
		const codes = new Array(end - i);
		for (let j = i, k = 0; j < end; j++, k++) codes[k] = bytes[j] & 127;
		parts.push(String.fromCharCode.apply(null, codes));
	}
	return parts.join("");
}
function decodeLatin1(bytes) {
	const parts = [];
	for (let i = 0; i < bytes.length; i += CHUNK) {
		const end = Math.min(bytes.length, i + CHUNK);
		const codes = new Array(end - i);
		for (let j = i, k = 0; j < end; j++, k++) codes[k] = bytes[j];
		parts.push(String.fromCharCode.apply(null, codes));
	}
	return parts.join("");
}
function decodeWindows1252(bytes) {
	const parts = [];
	let out = "";
	for (let i = 0; i < bytes.length; i++) {
		const b = bytes[i];
		const extra = b >= 128 && b <= 159 ? WINDOWS_1252_EXTRA[b] : void 0;
		out += extra !== null && extra !== void 0 ? extra : String.fromCharCode(b);
		if (out.length >= CHUNK) {
			parts.push(out);
			out = "";
		}
	}
	if (out) parts.push(out);
	return parts.join("");
}
function encodeUTF8(str) {
	const out = [];
	for (let i = 0; i < str.length; i++) {
		let cp = str.charCodeAt(i);
		if (cp >= 55296 && cp <= 56319) {
			if (i + 1 < str.length) {
				const lo = str.charCodeAt(i + 1);
				if (lo >= 56320 && lo <= 57343) {
					cp = 65536 + (cp - 55296 << 10) + (lo - 56320);
					i++;
				} else cp = REPLACEMENT;
			} else cp = REPLACEMENT;
		} else if (cp >= 56320 && cp <= 57343) cp = REPLACEMENT;
		if (cp < 128) out.push(cp);
		else if (cp < 2048) out.push(192 | cp >> 6, 128 | cp & 63);
		else if (cp < 65536) out.push(224 | cp >> 12, 128 | cp >> 6 & 63, 128 | cp & 63);
		else out.push(240 | cp >> 18, 128 | cp >> 12 & 63, 128 | cp >> 6 & 63, 128 | cp & 63);
	}
	return new Uint8Array(out);
}
function encodeUTF16LE(str) {
	const units = [];
	for (let i = 0; i < str.length; i++) {
		const u = str.charCodeAt(i);
		if (u >= 55296 && u <= 56319) {
			if (i + 1 < str.length) {
				const lo = str.charCodeAt(i + 1);
				if (lo >= 56320 && lo <= 57343) {
					units.push(u, lo);
					i++;
				} else units.push(REPLACEMENT);
			} else units.push(REPLACEMENT);
			continue;
		}
		if (u >= 56320 && u <= 57343) {
			units.push(REPLACEMENT);
			continue;
		}
		units.push(u);
	}
	const out = new Uint8Array(units.length * 2);
	for (let i = 0; i < units.length; i++) {
		const code = units[i];
		const o = i * 2;
		out[o] = code & 255;
		out[o + 1] = code >>> 8;
	}
	return out;
}
function encodeASCII(str) {
	const out = new Uint8Array(str.length);
	for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 127;
	return out;
}
function encodeLatin1(str) {
	const out = new Uint8Array(str.length);
	for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
	return out;
}
function encodeWindows1252(str) {
	const out = new Uint8Array(str.length);
	for (let i = 0; i < str.length; i++) {
		const ch = str[i];
		const code = ch.charCodeAt(0);
		if (WINDOWS_1252_REVERSE[ch] !== void 0) {
			out[i] = WINDOWS_1252_REVERSE[ch];
			continue;
		}
		if (code >= 0 && code <= 127 || code >= 160 && code <= 255) {
			out[i] = code;
			continue;
		}
		out[i] = 63;
	}
	return out;
}
// node_modules/ieee754/index.js
var require_ieee754 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports) => {
	/*! ieee754. BSD-3-Clause License. Feross Aboukhadijeh <https://feross.org/opensource> */
	exports.read = function(buffer, offset, isLE, mLen, nBytes) {
		var e, m;
		var eLen = nBytes * 8 - mLen - 1;
		var eMax = (1 << eLen) - 1;
		var eBias = eMax >> 1;
		var nBits = -7;
		var i = isLE ? nBytes - 1 : 0;
		var d = isLE ? -1 : 1;
		var s = buffer[offset + i];
		i += d;
		e = s & (1 << -nBits) - 1;
		s >>= -nBits;
		nBits += eLen;
		for (; nBits > 0; e = e * 256 + buffer[offset + i], i += d, nBits -= 8);
		m = e & (1 << -nBits) - 1;
		e >>= -nBits;
		nBits += mLen;
		for (; nBits > 0; m = m * 256 + buffer[offset + i], i += d, nBits -= 8);
		if (e === 0) e = 1 - eBias;
		else if (e === eMax) return m ? NaN : (s ? -1 : 1) * 1e400;
		else {
			m = m + Math.pow(2, mLen);
			e = e - eBias;
		}
		return (s ? -1 : 1) * m * Math.pow(2, e - mLen);
	};
}));
// node_modules/token-types/dist/lib/index.js
var lib_exports = /* @__PURE__ */ require_rolldown_runtime.__exportAll({
	AnsiStringType: () => AnsiStringType,
	Float16_BE: () => Float16_BE,
	Float16_LE: () => Float16_LE,
	Float32_BE: () => Float32_BE,
	Float32_LE: () => Float32_LE,
	Float64_BE: () => Float64_BE,
	Float64_LE: () => Float64_LE,
	Float80_BE: () => Float80_BE,
	Float80_LE: () => Float80_LE,
	INT16_BE: () => INT16_BE,
	INT16_LE: () => INT16_LE,
	INT24_BE: () => INT24_BE,
	INT24_LE: () => INT24_LE,
	INT32_BE: () => INT32_BE,
	INT32_LE: () => INT32_LE,
	INT64_BE: () => INT64_BE,
	INT64_LE: () => INT64_LE,
	INT8: () => INT8,
	IgnoreType: () => IgnoreType,
	StringType: () => StringType,
	UINT16_BE: () => UINT16_BE,
	UINT16_LE: () => UINT16_LE,
	UINT24_BE: () => UINT24_BE,
	UINT24_LE: () => UINT24_LE,
	UINT32_BE: () => UINT32_BE,
	UINT32_LE: () => UINT32_LE,
	UINT64_BE: () => UINT64_BE,
	UINT64_LE: () => UINT64_LE,
	UINT8: () => UINT8,
	Uint8ArrayType: () => Uint8ArrayType
});
var import_ieee754 = /* @__PURE__ */ require_rolldown_runtime.__toESM(require_ieee754(), 1);
function dv(array) {
	return new DataView(array.buffer, array.byteOffset, array.byteLength);
}
var f64View = /* @__PURE__ */ new DataView(/* @__PURE__ */ new ArrayBuffer(8));
/**
* Round to the nearest integer, ties to even.
*/
function roundToEven(x) {
	const fl = Math.floor(x);
	const frac = x - fl;
	if (frac > .5) return fl + 1;
	if (frac < .5) return fl;
	return fl % 2 === 0 ? fl : fl + 1;
}
/**
* Divide an unsigned integer by 2^shift, rounding to nearest with ties to even.
*/
function shiftRightRoundToEven(value, shift) {
	if (shift > 64) return BigInt(0);
	const shiftBig = BigInt(shift);
	const quotient = value >> shiftBig;
	const remainder = value & (BigInt(1) << shiftBig) - BigInt(1);
	const halfway = BigInt(1) << shiftBig - BigInt(1);
	if (remainder > halfway || remainder === halfway && (quotient & BigInt(1)) === BigInt(1)) return quotient + BigInt(1);
	return quotient;
}
/**
* Decompose the absolute value of a finite, non-zero double into an integer
* significand in [2^52, 2^53) and an exponent, so that value = significand * 2^exponent.
*/
function decomposeFloat64(value) {
	f64View.setFloat64(0, value);
	const high = f64View.getUint32(0);
	const low = f64View.getUint32(4);
	const expBits = high >>> 20 & 2047;
	const fraction = (high & 0xfffff) * 2 ** 32 + low;
	if (expBits !== 0) return {
		significand: 2 ** 52 + fraction,
		exponent: expBits - 1075
	};
	let significand = fraction;
	let exponent = -1074;
	while (significand < 2 ** 52) {
		significand *= 2;
		exponent--;
	}
	return {
		significand,
		exponent
	};
}
/**
* Read an 80-bit big-endian/little-endian value as a bigint (bit 79 = MSB).
*/
function readBigInt80(array, offset, isLE) {
	const view = dv(array);
	return isLE ? view.getBigUint64(offset, true) | BigInt(view.getUint16(offset + 8, true)) << BigInt(64) : BigInt(view.getUint16(offset)) << BigInt(64) | view.getBigUint64(offset + 2);
}
/**
* Write an 80-bit bigint (bit 79 = MSB) big-endian/little-endian.
*/
function writeBigInt80(array, offset, bits, isLE) {
	const view = dv(array);
	const low = bits & (BigInt(1) << BigInt(64)) - BigInt(1);
	const high = Number(bits >> BigInt(64));
	if (isLE) {
		view.setBigUint64(offset, low, true);
		view.setUint16(offset + 8, high, true);
	} else {
		view.setUint16(offset, high);
		view.setBigUint64(offset + 2, low);
	}
}
/**
* Decode an 80-bit IEEE 754 extended-precision float (1-bit sign, 15-bit biased
* exponent with bias 16383, 1-bit explicit integer bit, 63-bit fraction).
* Best effort: the result is a JavaScript double, so values beyond 53-bit
* precision are rounded.
*/
function readFloat80(array, offset, isLE) {
	const bits = readBigInt80(array, offset, isLE);
	const negative = (bits >> BigInt(79) & BigInt(1)) === BigInt(1);
	const exponent = Number(bits >> BigInt(64) & BigInt(32767));
	const significand = bits & (BigInt(1) << BigInt(64)) - BigInt(1);
	if (exponent === 32767) {
		if (significand === BigInt(1) << BigInt(63)) return negative ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
		return NaN;
	}
	const unbiasedExponent = exponent === 0 ? -16382 : exponent - 16383;
	let magnitude;
	if (unbiasedExponent < -1022) {
		const shift = -unbiasedExponent - 1011;
		magnitude = Number(shiftRightRoundToEven(significand, shift)) * Number.MIN_VALUE;
	} else magnitude = Number(significand) / 2 ** 63 * 2 ** unbiasedExponent;
	return negative ? -magnitude : magnitude;
}
/**
* Encode a JavaScript double as an 80-bit IEEE 754 extended-precision float.
*/
function writeFloat80(array, offset, value, isLE) {
	const signBit = (value < 0 || Object.is(value, -0) ? BigInt(1) : BigInt(0)) << BigInt(79);
	let bits;
	if (Number.isNaN(value)) bits = signBit | BigInt(32767) << BigInt(64) | BigInt(1) << BigInt(63) | BigInt(1) << BigInt(62);
	else if (!Number.isFinite(value)) bits = signBit | BigInt(32767) << BigInt(64) | BigInt(1) << BigInt(63);
	else if (value === 0) bits = signBit;
	else {
		const { significand, exponent } = decomposeFloat64(Math.abs(value));
		bits = signBit | BigInt(exponent + 16435) << BigInt(64) | BigInt(significand) << BigInt(11);
	}
	writeBigInt80(array, offset, bits, isLE);
	return offset + 10;
}
/**
* Encode a JavaScript double as a 16-bit IEEE 754 half-precision float,
* rounding to nearest-even (ieee754.write only rounds for single precision).
*/
function writeFloat16(array, offset, value, isLE) {
	const sign = value < 0 || Object.is(value, -0) ? 32768 : 0;
	const absValue = Math.abs(value);
	let bits;
	if (Number.isNaN(value)) bits = sign | 32256;
	else if (!Number.isFinite(value)) bits = sign | 31744;
	else if (absValue === 0) bits = sign;
	else {
		const { significand, exponent } = decomposeFloat64(absValue);
		const exp = exponent + 52;
		if (exp < -14) bits = sign | roundToEven(absValue * 2 ** 24);
		else {
			let e = exp + 15;
			let m = roundToEven(significand / 2 ** 42);
			if (m === 2048) {
				m = 1024;
				e++;
			}
			bits = e >= 31 ? sign | 31744 : sign | e << 10 | m - 1024;
		}
	}
	dv(array).setUint16(offset, bits, isLE);
	return offset + 2;
}
var UINT8 = {
	len: 1,
	get(array, offset) {
		return dv(array).getUint8(offset);
	},
	put(array, offset, value) {
		dv(array).setUint8(offset, value);
		return offset + 1;
	}
};
/**
* 16-bit unsigned integer, Little Endian byte order
*/
var UINT16_LE = {
	len: 2,
	get(array, offset) {
		return dv(array).getUint16(offset, true);
	},
	put(array, offset, value) {
		dv(array).setUint16(offset, value, true);
		return offset + 2;
	}
};
/**
* 16-bit unsigned integer, Big Endian byte order
*/
var UINT16_BE = {
	len: 2,
	get(array, offset) {
		return dv(array).getUint16(offset);
	},
	put(array, offset, value) {
		dv(array).setUint16(offset, value);
		return offset + 2;
	}
};
/**
* 24-bit unsigned integer, Little Endian byte order
*/
var UINT24_LE = {
	len: 3,
	get(array, offset) {
		const dataView = dv(array);
		return dataView.getUint8(offset) + (dataView.getUint16(offset + 1, true) << 8);
	},
	put(array, offset, value) {
		const dataView = dv(array);
		dataView.setUint8(offset, value & 255);
		dataView.setUint16(offset + 1, value >> 8, true);
		return offset + 3;
	}
};
/**
* 24-bit unsigned integer, Big Endian byte order
*/
var UINT24_BE = {
	len: 3,
	get(array, offset) {
		const dataView = dv(array);
		return (dataView.getUint16(offset) << 8) + dataView.getUint8(offset + 2);
	},
	put(array, offset, value) {
		const dataView = dv(array);
		dataView.setUint16(offset, value >> 8);
		dataView.setUint8(offset + 2, value & 255);
		return offset + 3;
	}
};
/**
* 32-bit unsigned integer, Little Endian byte order
*/
var UINT32_LE = {
	len: 4,
	get(array, offset) {
		return dv(array).getUint32(offset, true);
	},
	put(array, offset, value) {
		dv(array).setUint32(offset, value, true);
		return offset + 4;
	}
};
/**
* 32-bit unsigned integer, Big Endian byte order
*/
var UINT32_BE = {
	len: 4,
	get(array, offset) {
		return dv(array).getUint32(offset);
	},
	put(array, offset, value) {
		dv(array).setUint32(offset, value);
		return offset + 4;
	}
};
/**
* 8-bit signed integer
*/
var INT8 = {
	len: 1,
	get(array, offset) {
		return dv(array).getInt8(offset);
	},
	put(array, offset, value) {
		dv(array).setInt8(offset, value);
		return offset + 1;
	}
};
/**
* 16-bit signed integer, Big Endian byte order
*/
var INT16_BE = {
	len: 2,
	get(array, offset) {
		return dv(array).getInt16(offset);
	},
	put(array, offset, value) {
		dv(array).setInt16(offset, value);
		return offset + 2;
	}
};
/**
* 16-bit signed integer, Little Endian byte order
*/
var INT16_LE = {
	len: 2,
	get(array, offset) {
		return dv(array).getInt16(offset, true);
	},
	put(array, offset, value) {
		dv(array).setInt16(offset, value, true);
		return offset + 2;
	}
};
/**
* 24-bit signed integer, Little Endian byte order
*/
var INT24_LE = {
	len: 3,
	get(array, offset) {
		const unsigned = UINT24_LE.get(array, offset);
		return unsigned > 8388607 ? unsigned - 16777216 : unsigned;
	},
	put(array, offset, value) {
		const dataView = dv(array);
		dataView.setUint8(offset, value & 255);
		dataView.setUint16(offset + 1, value >> 8, true);
		return offset + 3;
	}
};
/**
* 24-bit signed integer, Big Endian byte order
*/
var INT24_BE = {
	len: 3,
	get(array, offset) {
		const unsigned = UINT24_BE.get(array, offset);
		return unsigned > 8388607 ? unsigned - 16777216 : unsigned;
	},
	put(array, offset, value) {
		const dataView = dv(array);
		dataView.setUint16(offset, value >> 8);
		dataView.setUint8(offset + 2, value & 255);
		return offset + 3;
	}
};
/**
* 32-bit signed integer, Big Endian byte order
*/
var INT32_BE = {
	len: 4,
	get(array, offset) {
		return dv(array).getInt32(offset);
	},
	put(array, offset, value) {
		dv(array).setInt32(offset, value);
		return offset + 4;
	}
};
/**
* 32-bit signed integer, Big Endian byte order
*/
var INT32_LE = {
	len: 4,
	get(array, offset) {
		return dv(array).getInt32(offset, true);
	},
	put(array, offset, value) {
		dv(array).setInt32(offset, value, true);
		return offset + 4;
	}
};
/**
* 64-bit unsigned integer, Little Endian byte order
*/
var UINT64_LE = {
	len: 8,
	get(array, offset) {
		return dv(array).getBigUint64(offset, true);
	},
	put(array, offset, value) {
		dv(array).setBigUint64(offset, value, true);
		return offset + 8;
	}
};
/**
* 64-bit signed integer, Little Endian byte order
*/
var INT64_LE = {
	len: 8,
	get(array, offset) {
		return dv(array).getBigInt64(offset, true);
	},
	put(array, offset, value) {
		dv(array).setBigInt64(offset, value, true);
		return offset + 8;
	}
};
/**
* 64-bit unsigned integer, Big Endian byte order
*/
var UINT64_BE = {
	len: 8,
	get(array, offset) {
		return dv(array).getBigUint64(offset);
	},
	put(array, offset, value) {
		dv(array).setBigUint64(offset, value);
		return offset + 8;
	}
};
/**
* 64-bit signed integer, Big Endian byte order
*/
var INT64_BE = {
	len: 8,
	get(array, offset) {
		return dv(array).getBigInt64(offset);
	},
	put(array, offset, value) {
		dv(array).setBigInt64(offset, value);
		return offset + 8;
	}
};
/**
* IEEE 754 16-bit (half precision) float, big endian
*/
var Float16_BE = {
	len: 2,
	get(dataView, offset) {
		return import_ieee754.read(dataView, offset, false, 10, this.len);
	},
	put(dataView, offset, value) {
		return writeFloat16(dataView, offset, value, false);
	}
};
/**
* IEEE 754 16-bit (half precision) float, little endian
*/
var Float16_LE = {
	len: 2,
	get(array, offset) {
		return import_ieee754.read(array, offset, true, 10, this.len);
	},
	put(array, offset, value) {
		return writeFloat16(array, offset, value, true);
	}
};
/**
* IEEE 754 32-bit (single precision) float, big endian
*/
var Float32_BE = {
	len: 4,
	get(array, offset) {
		return dv(array).getFloat32(offset);
	},
	put(array, offset, value) {
		dv(array).setFloat32(offset, value);
		return offset + 4;
	}
};
/**
* IEEE 754 32-bit (single precision) float, little endian
*/
var Float32_LE = {
	len: 4,
	get(array, offset) {
		return dv(array).getFloat32(offset, true);
	},
	put(array, offset, value) {
		dv(array).setFloat32(offset, value, true);
		return offset + 4;
	}
};
/**
* IEEE 754 64-bit (double precision) float, big endian
*/
var Float64_BE = {
	len: 8,
	get(array, offset) {
		return dv(array).getFloat64(offset);
	},
	put(array, offset, value) {
		dv(array).setFloat64(offset, value);
		return offset + 8;
	}
};
/**
* IEEE 754 64-bit (double precision) float, little endian
*/
var Float64_LE = {
	len: 8,
	get(array, offset) {
		return dv(array).getFloat64(offset, true);
	},
	put(array, offset, value) {
		dv(array).setFloat64(offset, value, true);
		return offset + 8;
	}
};
/**
* IEEE 754 80-bit (extended precision) float, big endian
*/
var Float80_BE = {
	len: 10,
	get(array, offset) {
		return readFloat80(array, offset, false);
	},
	put(array, offset, value) {
		return writeFloat80(array, offset, value, false);
	}
};
/**
* IEEE 754 80-bit (extended precision) float, little endian
*/
var Float80_LE = {
	len: 10,
	get(array, offset) {
		return readFloat80(array, offset, true);
	},
	put(array, offset, value) {
		return writeFloat80(array, offset, value, true);
	}
};
/**
* Ignore a given number of bytes
*/
var IgnoreType = class {
	/**
	* @param len number of bytes to ignore
	*/
	constructor(len) {
		this.len = len;
	}
	get(_array, _off) {}
};
/**
* Fixed-size byte array
*/
var Uint8ArrayType = class {
	constructor(len) {
		this.len = len;
	}
	get(array, offset) {
		return array.subarray(offset, offset + this.len);
	}
	put(array, offset, value) {
		if (value.length !== this.len) throw new RangeError(`Expected a value of ${this.len} byte(s), got ${value.length}`);
		array.set(value, offset);
		return offset + this.len;
	}
};
/**
* Decode or encode a fixed number of bytes as a string with a specified encoding.
* Supports all encodings supported by TextDecoder, plus 'windows-1252'.
*/
var StringType = class {
	constructor(len, encoding) {
		this.len = len;
		this.encoding = encoding;
	}
	get(data, offset = 0) {
		return textDecode(data.subarray(offset, offset + this.len), this.encoding);
	}
	put(array, offset, value) {
		const bytes = textEncode(value, this.encoding);
		if (bytes.length !== this.len) throw new RangeError(`Expected an encoded value of ${this.len} byte(s), got ${bytes.length}`);
		array.set(bytes, offset);
		return offset + this.len;
	}
};
/**
* ANSI Latin 1 String using Windows-1252 (Code Page 1252)
* Windows-1252 is a superset of ISO 8859-1 / Latin-1.
*/
var AnsiStringType = class extends StringType {
	constructor(len) {
		super(len, "windows-1252");
	}
};
// node_modules/music-metadata/lib/common/Util.js
function orderTags(nativeTags) {
	const tags = Object.create(null);
	for (const { id, value } of nativeTags) (tags[id] ||= []).push(value);
	return tags;
}
/** Build a snapshot only when the typed view is requested, including custom keys. */
function toNativeTyped(native) {
	const typed = Object.create(null);
	for (const [format, tags] of Object.entries(native)) typed[format] = orderTags(tags);
	return typed;
}
function getBit(buf, off, bit) {
	return (buf[off] & 1 << bit) !== 0;
}
/**
* Find delimiting zero in uint8Array
* @param uint8Array Uint8Array to find the zero delimiter in
* @param encoding The string encoding used
* @return position in uint8Array where zero found, or uint8Array.length if not found
*/
function findZero(uint8Array, encoding) {
	const len = uint8Array.length;
	if (encoding === "utf-16le" || encoding === "utf-16be") {
		for (let i = 0; i + 1 < len; i += 2) if (uint8Array[i] === 0 && uint8Array[i + 1] === 0) return i;
		return len;
	}
	for (let i = 0; i < len; i++) if (uint8Array[i] === 0) return i;
	return len;
}
function trimRightNull(x) {
	const pos0 = x.indexOf("\0");
	return pos0 === -1 ? x : x.substring(0, pos0);
}
/** Split text, validating the value count before allocation. By default, omit empty segments except for empty results. */
function splitText(text, separator, context, validateCount, { keepEmpty = false } = {}) {
	if (separator.length === 0) throw new RangeError("Text separator must not be empty");
	let count = 0;
	let start = 0;
	for (let end = text.indexOf(separator); end >= 0; end = text.indexOf(separator, start)) {
		if (keepEmpty || end > start) ++count;
		start = end + separator.length;
	}
	if (keepEmpty || start < text.length) ++count;
	validateCount(Math.max(count, 1), context);
	const values = [];
	start = 0;
	for (let end = text.indexOf(separator); end >= 0; end = text.indexOf(separator, start)) {
		if (keepEmpty || end > start) values.push(text.slice(start, end));
		start = end + separator.length;
	}
	if (keepEmpty || start < text.length) values.push(text.slice(start));
	else if (values.length === 0) values.push("");
	return values;
}
function swapBytes(uint8Array) {
	const l = uint8Array.length;
	if ((l & 1) !== 0) throw new FieldDecodingError("Buffer length must be even");
	for (let i = 0; i < l; i += 2) {
		const a = uint8Array[i];
		uint8Array[i] = uint8Array[i + 1];
		uint8Array[i + 1] = a;
	}
	return uint8Array;
}
/**
* Decode string
*/
function decodeString(uint8Array, encoding) {
	if (uint8Array[0] === 255 && uint8Array[1] === 254) return decodeString(uint8Array.subarray(2), encoding);
	if (encoding === "utf-16le" && uint8Array[0] === 254 && uint8Array[1] === 255) {
		if ((uint8Array.length & 1) !== 0) throw new FieldDecodingError("Expected even number of octets for 16-bit unicode string");
		return decodeString(swapBytes(uint8Array), encoding);
	}
	if (encoding === "utf-16be") {
		if ((uint8Array.length & 1) !== 0) throw new FieldDecodingError("Expected even number of octets for 16-bit unicode string");
		return textDecode(swapBytes(Uint8Array.from(uint8Array)), "utf-16le");
	}
	return textDecode(uint8Array, encoding);
}
/**
* Decode NUL separated UTF-16 strings, as ID3v2 holds several values in one frame.
* Each string can start with its own byte order mark; a string without one has the byte order of the string before it.
* @param encoding Byte order without a byte order mark
* @param fatal Throw on an incomplete big endian code unit, rather than decode it as U+FFFD
* @returns The strings, separated by NUL: one string, as the caller checks the number of values before splitting it
*/
function decodeUtf16Strings(uint8Array, encoding, fatal = true) {
	let result = "";
	let bigEndian = encoding === "utf-16be";
	for (let start = 0, end = 0; start <= uint8Array.length; start = end + 2) {
		end = start;
		while (end + 1 < uint8Array.length && (uint8Array[end] !== 0 || uint8Array[end + 1] !== 0)) end += 2;
		if (end + 1 >= uint8Array.length) end = uint8Array.length;
		let text = uint8Array.subarray(start, end);
		while (text[0] === 255 && text[1] === 254 || text[0] === 254 && text[1] === 255) {
			bigEndian = text[0] === 254;
			text = text.subarray(2);
		}
		let incomplete = "";
		if (bigEndian && (text.length & 1) !== 0) {
			if (fatal) throw new FieldDecodingError("Expected even number of octets for 16-bit unicode string");
			text = text.subarray(0, -1);
			incomplete = "�";
		}
		const decoded = textDecode(bigEndian ? swapBytes(Uint8Array.from(text)) : text, "utf-16le") + incomplete;
		result += start === 0 ? decoded : `\0${decoded}`;
	}
	return result;
}
function stripNulls(str) {
	str = str.replace(/^\x00+/g, "");
	str = str.replace(/\x00+$/g, "");
	return str;
}
/**
* Read bit-aligned number start from buffer
* Total offset in bits = byteOffset * 8 + bitOffset
* @param source Byte buffer
* @param byteOffset Starting offset in bytes
* @param bitOffset Starting offset in bits: 0 = most significant bit
* @param len Length of number in bits
* @return Decoded bit aligned number
*/
function getBitAllignedNumber(source, byteOffset, bitOffset, len) {
	const byteOff = byteOffset + ~~(bitOffset / 8);
	const bitOff = bitOffset % 8;
	const value = source[byteOff] & 255 >> bitOff;
	const bitsLeft = len + bitOff - 8;
	if (bitsLeft <= 0) return value >> -bitsLeft;
	return value << bitsLeft | getBitAllignedNumber(source, byteOff + 1, 0, bitsLeft);
}
/**
* Read bit-aligned number start from buffer
* Total offset in bits = byteOffset * 8 + bitOffset
* @param source Byte Uint8Array
* @param byteOffset Starting offset in bytes
* @param bitOffset Starting offset in bits: 0 = most significant bit, 7 is the least significant bit
* @return True if bit is set
*/
function isBitSet(source, byteOffset, bitOffset) {
	return getBitAllignedNumber(source, byteOffset, bitOffset, 1) === 1;
}
function a2hex(str) {
	const arr = [];
	for (let i = 0, l = str.length; i < l; i++) {
		const hex = Number(str.charCodeAt(i)).toString(16);
		arr.push(hex.length === 1 ? `0${hex}` : hex);
	}
	return arr.join(" ");
}
/**
* Convert power ratio to DB
* ratio: [0..1]
*/
function ratioToDb(ratio) {
	return 10 * Math.log10(ratio);
}
/**
* Convert dB to ratio
* db Decibels
*/
function dbToRatio(dB) {
	return 10 ** (dB / 10);
}
/**
* Convert replay gain to ratio and Decibel
* @param value string holding a ratio like '0.034' or '-7.54 dB'
*/
function toRatio(value) {
	const match = value.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(dB)?$/i);
	if (!match) return;
	const number = Number(match[1]);
	if (!Number.isFinite(number)) return;
	const ratio = match[2] ? dbToRatio(number) : number;
	if (!Number.isFinite(ratio) || ratio < 0) return;
	return {
		dB: match[2] ? number : ratioToDb(ratio),
		ratio
	};
}
/**
* Decode a big-endian unsigned integer from a Uint8Array.
* Supports any nonempty byte length, provided the value is a safe integer.
* Rejects values above Number.MAX_SAFE_INTEGER rather than losing precision.
*/
function decodeUintBE(uint8Array) {
	if (uint8Array.length === 0) throw new FieldDecodingError("decodeUintBE: empty Uint8Array");
	let value = 0;
	for (const byte of uint8Array) {
		value = value * 256 + byte;
		if (!Number.isSafeInteger(value)) throw new FieldDecodingError("decodeUintBE: value exceeds Number.MAX_SAFE_INTEGER");
	}
	return value;
}
/** Format bytes as lowercase hexadecimal, preserving leading zeroes. */
function uint8ArrayToHex(uint8Array) {
	let hex = "";
	for (const byte of uint8Array) hex += byte.toString(16).padStart(2, "0");
	return hex;
}
// node_modules/music-metadata/lib/tokens/id3v2.js
/**
* The picture type according to the ID3v2 APIC frame.
* Ref: https://id3.org/id3v2.3.0#Attached_picture
*/
var AttachedPictureType = {
	0: "Other",
	1: "32x32 pixels 'file icon' (PNG only)",
	2: "Other file icon",
	3: "Cover (front)",
	4: "Cover (back)",
	5: "Leaflet page",
	6: "Media (e.g. label side of CD)",
	7: "Lead artist/lead performer/soloist",
	8: "Artist/performer",
	9: "Conductor",
	10: "Band/Orchestra",
	11: "Composer",
	12: "Lyricist/text writer",
	13: "Recording Location",
	14: "During recording",
	15: "During performance",
	16: "Movie/video screen capture",
	17: "A bright coloured fish",
	18: "Illustration",
	19: "Band/artist logotype",
	20: "Publisher/Studio logotype"
};
var attachedPictureTypes = AttachedPictureType;
function attachedPictureType(typeId) {
	return attachedPictureTypes[typeId];
}
function ensureAvailable(buffer, offset, length) {
	if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > buffer.length) throw new RangeError(`Cannot read ${length} byte(s) at offset ${offset} from a ${buffer.length}-byte buffer`);
}
/**
* 28-bit (representing up to 256 MB) integer, with the most significant bit of
* each byte cleared to avoid false sync signals: 4 * %0xxxxxxx
*/
var UINT32SYNCSAFE = {
	len: 4,
	get(buffer, offset) {
		ensureAvailable(buffer, offset, UINT32SYNCSAFE.len);
		return buffer[offset + 3] & 127 | buffer[offset + 2] << 7 | buffer[offset + 1] << 14 | buffer[offset] << 21;
	},
	put(buffer, offset, value) {
		ensureAvailable(buffer, offset, UINT32SYNCSAFE.len);
		if (!Number.isSafeInteger(value) || value < 0 || value > 0xfffffff) throw new RangeError(`Sync-safe integer must be between 0 and 268435455, got ${value}`);
		buffer[offset] = value >>> 21 & 127;
		buffer[offset + 1] = value >>> 14 & 127;
		buffer[offset + 2] = value >>> 7 & 127;
		buffer[offset + 3] = value & 127;
		return offset + UINT32SYNCSAFE.len;
	}
};
// node_modules/music-metadata/lib/id3v2/ID3v2Token.js
/**
* https://id3.org/id3v2.3.0#Synchronised_lyrics.2Ftext
*/
var LyricsContentType = {
	other: 0,
	lyrics: 1,
	text: 2,
	movement_part: 3,
	events: 4,
	chord: 5,
	trivia_pop: 6
};
var TimestampFormat = {
	notSynchronized: 0,
	mpegFrameNumber: 1,
	milliseconds: 2
};
/**
* ID3v2 header
* Ref: http://id3.org/id3v2.3.0#ID3v2_header
* ToDo
*/
var ID3v2Header = {
	len: 10,
	get: (buf, off) => {
		return {
			fileIdentifier: new StringType(3, "ascii").get(buf, off),
			version: {
				major: INT8.get(buf, off + 3),
				revision: INT8.get(buf, off + 4)
			},
			flags: {
				unsynchronisation: getBit(buf, off + 5, 7),
				isExtendedHeader: getBit(buf, off + 5, 6),
				expIndicator: getBit(buf, off + 5, 5),
				footer: getBit(buf, off + 5, 4)
			},
			size: UINT32SYNCSAFE.get(buf, off + 6)
		};
	}
};
var TextEncodingToken = {
	len: 1,
	get: (uint8Array, off) => {
		switch (uint8Array[off]) {
			case 0: return { encoding: "latin1" };
			case 1: return {
				encoding: "utf-16le",
				bom: true
			};
			case 2: return {
				encoding: "utf-16be",
				bom: false
			};
			case 3: return {
				encoding: "utf8",
				bom: false
			};
			default: return {
				encoding: "utf8",
				bom: false
			};
		}
	}
};
/**
* Used to read first portion of `SYLT` frame
*/
var TextHeader = {
	len: 4,
	get: (uint8Array, off) => {
		const language = new StringType(3, "latin1").get(uint8Array, off + 1);
		return {
			encoding: TextEncodingToken.get(uint8Array, off),
			.../^[a-zA-Z]{3}$/.test(language) && language.toUpperCase() !== "XXX" ? { language } : {}
		};
	}
};
/**
* Used to read first portion of `SYLT` frame
*/
var SyncTextHeader = {
	len: 6,
	get: (uint8Array, off) => {
		return {
			...TextHeader.get(uint8Array, off),
			timeStampFormat: UINT8.get(uint8Array, off + 4),
			contentType: UINT8.get(uint8Array, off + 5)
		};
	}
};
// node_modules/music-metadata/lib/type.js
/** Container-independent track types. Existing Matroska values are preserved. */
var TrackType = {
	video: 1,
	audio: 2,
	complex: 3,
	logo: 4,
	subtitle: 17,
	button: 18,
	control: 32,
	/** Timed metadata (library extension to the Matroska track types). */
	metadata: 33
};
TrackType.video, TrackType.audio, TrackType.complex, TrackType.logo, TrackType.subtitle, TrackType.button, TrackType.control, TrackType.metadata;
// node_modules/music-metadata/lib/lrc/LyricsParser.js
var TIME_TAG = "\\[\\d{1,3}:\\d{2}(?:[.:]\\d{1,3})?]";
var LRC_LINE_REGEX = new RegExp(`(?:^\\uFEFF?|[\\r\\n])[ \\t]*${TIME_TAG}`);
var LINE_BREAK_REGEX = /\r\n?|\n/;
var LEADING_TIME_TAGS_REGEX = new RegExp(`^\\uFEFF?[ \\t]*((?:${TIME_TAG}[ \\t]*)+)`);
var TIME_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?]/g;
var WORD_TIME_TAG_REGEX = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
var ID_TAG_REGEX = /^\[(?:al|ar|au|by|id|la|length|lr|offset|re|ti|tool|ve|#):[^\]]*]$/i;
var LyricsContentError = class extends makeUnexpectedFileContentError("lyrics") {};
/**
* @param input Lyrics text
* @returns true if the text contains at least one LRC time-tagged line
*/
function isLrc(input) {
	return LRC_LINE_REGEX.test(input);
}
function parseLyrics(input, maxLines = defaultMaxMetadataEntries, maxTextLength = defaultMaxMemoryAllocation) {
	if (isLrc(input)) return parseLrc(input, maxLines, maxTextLength);
	return toUnsyncedLyrics(input);
}
/**
* Complete a reader-produced lyrics value with the fields required by
* `ILyricsTag`. ID3 USLT/ULT values are plain comments before this step.
*/
function normalizeLyricsTag(lyrics) {
	return {
		...lyrics,
		contentType: lyrics.contentType ?? LyricsContentType.lyrics,
		timeStampFormat: lyrics.timeStampFormat ?? TimestampFormat.notSynchronized,
		syncText: lyrics.syncText ?? []
	};
}
function toUnsyncedLyrics(lyrics) {
	return {
		contentType: LyricsContentType.lyrics,
		timeStampFormat: TimestampFormat.notSynchronized,
		text: lyrics.trim(),
		syncText: []
	};
}
/**
* @returns The time of an LRC time tag in milliseconds
*/
function tagTime(minutes, seconds, fraction) {
	const ms = fraction ? Number.parseInt(fraction.padEnd(3, "0"), 10) : 0;
	return (Number.parseInt(minutes, 10) * 60 + Number.parseInt(seconds, 10)) * 1e3 + ms;
}
/**
* Split a line of enhanced LRC into its words.
* A tag without text, as the one which ends a line, is skipped. As the text of a line, the words are trimmed at both ends of the line.
* @param text Text of the line, after its time tag
* @param maxWords Maximum number of words
* @returns The words, or undefined when the line has no word time tag
*/
function parseWords(text, maxWords) {
	const words = [];
	const addWord = (word) => {
		if (words.length >= maxWords) throw new LyricsContentError("Word count exceeds entry limit");
		words.push(word);
	};
	let timestamp;
	let offset = 0;
	let tagged = false;
	for (const match of text.matchAll(WORD_TIME_TAG_REGEX)) {
		tagged = true;
		if (match.index > offset) addWord({
			timestamp,
			text: text.slice(offset, match.index)
		});
		timestamp = tagTime(match[1], match[2], match[3]);
		offset = match.index + match[0].length;
	}
	if (!tagged) return;
	if (offset < text.length) addWord({
		timestamp,
		text: text.slice(offset)
	});
	let start = 0;
	let end = words.length;
	while (start < end && words[start].text.trim() === "") ++start;
	while (end > start && words[end - 1].text.trim() === "") --end;
	const line = words.slice(start, end);
	if (line.length > 0) {
		line[0].text = line[0].text.trimStart();
		line[line.length - 1].text = line[line.length - 1].text.trimEnd();
	}
	return line;
}
/**
* Parse LRC (Lyrics) formatted text
* Ref: https://en.wikipedia.org/wiki/LRC_(file_format)
*
* Lines end with LF, CRLF or CR.
* A line carrying several time tags, like `[00:12.00][01:15.30]Chorus`, yields one entry per tag;
* in that case the entries are ordered by timestamp, otherwise source order is kept.
*
* `text` holds the lyrics without time tags. A line without a time tag is not part of `syncText`,
* but is kept in `text`, after the timed line it follows. ID tags, like `[ar:Artist]`, and blank lines are skipped.
* @param lrcString
* @param maxLines Maximum number of input lines, and of decoded entries
* @param maxTextLength Maximum length of the decoded text; a line with several time tags is repeated in it
* @param wordTimes Read the word time tags of enhanced LRC, like `<00:12.50>`: each word becomes an entry of `syncText`,
*   and a line break at the start of an entry marks each following line; a single line ends with a line break
*/
function parseLrc(lrcString, maxLines = defaultMaxMetadataEntries, maxTextLength = defaultMaxMemoryAllocation, wordTimes = false) {
	let lineCount = 1;
	for (let offset = 0; offset < lrcString.length; ++offset) {
		const char = lrcString.charCodeAt(offset);
		if (char === 10 || char === 13 && lrcString.charCodeAt(offset + 1) !== 10) ++lineCount;
	}
	if (lineCount > maxLines) throw new LyricsContentError(`Line count ${lineCount} exceeds entry limit ${maxLines}`);
	const entries = [];
	const leading = [];
	let repeatedLines = false;
	let entryCount = 0;
	let hasWords = false;
	let textLength = 0;
	let textLineCount = 0;
	const addLine = (text) => {
		textLength += text.length + (textLineCount++ > 0 ? 1 : 0);
		if (textLength > maxTextLength) throw new LyricsContentError(`Lyrics text length exceeds allocation limit ${maxTextLength}`);
	};
	for (const line of lrcString.split(LINE_BREAK_REGEX)) {
		const match = line.match(LEADING_TIME_TAGS_REGEX);
		if (!match) {
			const text = line.trim();
			if (text.length > 0 && !ID_TAG_REGEX.test(text)) {
				addLine(text);
				(entries.length > 0 ? entries[entries.length - 1].untimed : leading).push(text);
			}
			continue;
		}
		const source = line.slice(match[0].length).trim();
		let tagCount = 0;
		const lineWords = wordTimes ? parseWords(source, maxLines - entryCount) : void 0;
		for (const [, minutes, seconds, fraction] of match[1].matchAll(TIME_TAG_REGEX)) {
			const lineTime = tagTime(minutes, seconds, fraction);
			entryCount += lineWords?.length || 1;
			if (entryCount > maxLines) throw new LyricsContentError(`Line count ${entryCount} exceeds entry limit ${maxLines}`);
			const words = lineWords?.map((word) => ({
				timestamp: word.timestamp ?? lineTime,
				text: word.text
			}));
			const text = words ? words.map((word) => word.text).join("") : source;
			addLine(text);
			entries.push({
				timestamp: words?.[0]?.timestamp ?? lineTime,
				text,
				untimed: [],
				...words && { words }
			});
			hasWords ||= words !== void 0;
			++tagCount;
		}
		repeatedLines ||= tagCount > 1;
	}
	if (repeatedLines) entries.sort((a, b) => a.timestamp - b.timestamp);
	const textLines = leading;
	const syncText = [];
	for (const { timestamp, text, untimed, words } of entries) {
		if (hasWords) {
			const lineBreak = syncText.length > 0 ? "\n" : "";
			(words?.length ? words : [{
				timestamp,
				text
			}]).forEach((word, index) => {
				syncText.push({
					timestamp: word.timestamp,
					text: index === 0 ? lineBreak + word.text : word.text
				});
			});
		} else syncText.push({
			timestamp,
			text
		});
		textLines.push(text);
		for (const line of untimed) textLines.push(line);
	}
	if (hasWords && entries.length === 1 && syncText.length > 1) syncText[syncText.length - 1].text += "\n";
	return {
		contentType: LyricsContentType.lyrics,
		timeStampFormat: TimestampFormat.milliseconds,
		text: textLines.join("\n"),
		syncText
	};
}
// node_modules/music-metadata/lib/wav/OriginationDate.js
/**
* EBU Tech 3285 allows any separator; a date which is not set may be empty or hold zeros.
* @return Date as YYYY-MM-DD, or undefined if it is not set or not valid
*/
function parseOriginationDate(value) {
	const match = /^(\d{4})\D(0[1-9]|1[0-2])\D(0[1-9]|[12]\d|3[01])$/.exec(value);
	return match && match[1] !== "0000" ? match.slice(1).join("-") : void 0;
}
// node_modules/music-metadata/lib/common/Artists.js
/**
* Return the display credit, or join the artist list with commas, also for repeated artist fields.
* Same as `common.getArtist()`, for common tags which lost their methods, such as a copy or parsed JSON.
* @param common Usually metadata.common
* @returns Display credit, if any
*/
function getArtist(common) {
	const { artist, artists } = common;
	const repeated = artists !== void 0 && artists.length > 1 && artists[0] === artist;
	if (artist !== void 0 && !repeated) return artist;
	return artists?.length ? artists.join(", ") : artist;
}
/**
* Return the artist list, or a one-entry list containing the display credit.
* Same as `common.getArtists()`, for common tags which lost their methods, such as a copy or parsed JSON.
* @param common Usually metadata.common
* @returns List of artists, if any
*/
function getArtists(common) {
	return common.artists ?? (common.artist !== void 0 ? [common.artist] : void 0);
}
// node_modules/music-metadata/lib/common/GenericTagMapper.js
var CommonTagMapper = class {
	static maxRatingScore = 1;
	static toIntOrNull(str) {
		const cleaned = Number.parseInt(str, 10);
		return Number.isNaN(cleaned) ? null : cleaned;
	}
	static normalizeTrack(origVal) {
		const split = origVal.toString().split("/", 2);
		return {
			no: Number.parseInt(split[0], 10) || null,
			of: Number.parseInt(split[1], 10) || null
		};
	}
	tagTypes;
	tagMap;
	constructor(tagTypes, tagMap) {
		this.tagTypes = tagTypes;
		this.tagMap = tagMap;
	}
	/**
	* Process and set common tags
	* write common tags to
	* @param tag Native tag
	* @param warnings Register warnings
	* @return common name
	*/
	mapGenericTag(tag, warnings) {
		tag = {
			id: tag.id,
			value: tag.value
		};
		this.postMap(tag, warnings);
		const id = this.getCommonName(tag.id);
		if (id) return {
			id,
			value: tag.value
		};
		const name = this.getCustomName(tag);
		return name === void 0 ? null : {
			id: "customTags",
			value: {
				name,
				value: tag.value
			}
		};
	}
	/**
	* Name of a text tag which is defined by a user or an application, and maps to no other common tag
	* @param tag Native tag which has no common name
	* @return Name of the custom tag, undefined if the native tag is not a custom text tag
	*/
	getCustomName(_tag) {}
	/**
	* Convert native tag key to common tag key
	* @param tag Native header tag
	* @return common tag name (alias)
	*/
	getCommonName(tag) {
		return Object.hasOwn(this.tagMap, tag) ? this.tagMap[tag] : void 0;
	}
	/**
	* Handle post mapping exceptions / correction
	* @param tag Tag e.g. {"©alb", "Buena Vista Social Club")
	* @param warnings Used to register warnings
	*/
	postMap(_tag, _warnings) {}
};
// node_modules/music-metadata/lib/aiff/AiffTagMap.js
/**
* ID3v1 tag mappings
*/
var tagMap = {
	NAME: "title",
	AUTH: "artist",
	"(c) ": "copyright",
	ANNO: "comments"
};
var AiffTagMapper = class extends CommonTagMapper {
	constructor() {
		super(["AIFF"], tagMap);
	}
};
// node_modules/music-metadata/lib/common/CaseInsensitiveTagMap.js
var normalizedMaps = /* @__PURE__ */ new WeakMap();
function normalizeMap(tagMap) {
	const cached = normalizedMaps.get(tagMap);
	if (cached) return cached;
	const upperCaseMap = Object.create(null);
	for (const [tag, commonName] of Object.entries(tagMap)) upperCaseMap[tag.toUpperCase()] = commonName;
	normalizedMaps.set(tagMap, Object.freeze(upperCaseMap));
	return upperCaseMap;
}
var CaseInsensitiveTagMap = class extends CommonTagMapper {
	constructor(tagTypes, tagMap) {
		super(tagTypes, normalizeMap(tagMap));
	}
	/**
	* @tag  Native header tag
	* @return common tag name (alias)
	*/
	getCommonName(tag) {
		return super.getCommonName(tag.toUpperCase());
	}
};
// node_modules/music-metadata/lib/common/SharedTagMaps.js
/** Add the frame or atom prefix once when the format's lookup table is built. */
function prefixTags(prefix, tags) {
	const result = {};
	for (const [name, field] of Object.entries(tags)) result[prefix + name] = field;
	return result;
}
/** Descriptions shared by ID3 user text frames and iTunes freeform items. */
var musicBrainzDescriptions = {
	"MusicBrainz Composer Id": "mbComposerId",
	"MusicBrainz Original Artist Id": "mbOriginalArtistId",
	"MusicBrainz Original Album Id": "mbOriginalReleaseId",
	"MusicBrainz Album Status": "releaseStatus",
	"MusicBrainz Album Type": "releaseType",
	/**
	* Release country as documented: https://picard.musicbrainz.org/docs/mappings/#cite_note-0
	*/
	"MusicBrainz Album Release Country": "releaseCountry",
	"MusicBrainz Release Track Id": "mbReleaseTrackId",
	"MusicBrainz Album Id": "mbReleaseId",
	"MusicBrainz Artist Id": "mbArtistId",
	"MusicBrainz Album Artist Id": "mbAlbumArtistId",
	"MusicBrainz Release Group Id": "mbReleaseGroupId",
	"MusicBrainz Work Id": "mbWorkId",
	"MusicBrainz Disc Id": "mbDiscId",
	"MusicBrainz TRM Id": "mbTrmId"
};
/** Names with identical spelling in Vorbis comments and APEv2 items. */
var musicBrainzIds = {
	MUSICBRAINZ_COMPOSERID: "mbComposerId",
	MUSICBRAINZ_ORIGINALARTISTID: "mbOriginalArtistId",
	MUSICBRAINZ_ORIGINALALBUMID: "mbOriginalReleaseId",
	MUSICBRAINZ_ALBUMID: "mbReleaseId",
	MUSICBRAINZ_ARTISTID: "mbArtistId",
	MUSICBRAINZ_ALBUMARTISTID: "mbAlbumArtistId",
	MUSICBRAINZ_RELEASEGROUPID: "mbReleaseGroupId",
	MUSICBRAINZ_WORKID: "mbWorkId",
	MUSICBRAINZ_TRMID: "mbTrmId",
	MUSICBRAINZ_DISCID: "mbDiscId"
};
var replayGainTags = {
	REPLAYGAIN_ALBUM_RANGE: "replayGainAlbumRange",
	REPLAYGAIN_TRACK_RANGE: "replayGainTrackRange",
	REPLAYGAIN_REFERENCE_LOUDNESS: "replayGainReferenceLoudness",
	REPLAYGAIN_TRACK_GAIN: "replayGainTrackGain",
	REPLAYGAIN_TRACK_PEAK: "replayGainTrackPeak",
	REPLAYGAIN_ALBUM_GAIN: "replayGainAlbumGain",
	REPLAYGAIN_ALBUM_PEAK: "replayGainAlbumPeak"
};
var discogsTags = {
	DISCOGS_ARTIST_ID: "discogsArtistId",
	DISCOGS_ARTISTS: "artists",
	DISCOGS_ARTIST_NAME: "artists",
	DISCOGS_ALBUM_ARTISTS: "albumArtists",
	DISCOGS_CATALOG: "catalogNumber",
	DISCOGS_COUNTRY: "releaseCountry",
	DISCOGS_DATE: "originalDate",
	DISCOGS_LABEL: "labels",
	DISCOGS_LABEL_ID: "discogsLabelId",
	DISCOGS_MASTER_RELEASE_ID: "discogsMasterReleaseId",
	DISCOGS_RATING: "discogsRating",
	DISCOGS_RELEASED: "date",
	DISCOGS_RELEASE_ID: "discogsReleaseId",
	DISCOGS_VOTES: "discogsVotes"
};
// node_modules/music-metadata/lib/ogg/vorbis/VorbisTagMapper.js
/**
* Vorbis tag mappings
*
* Mapping from native header format to one or possibly more 'common' entries
* The common entries aim to read the same information from different media files
* independent of the underlying format
*/
var vorbisTagMap = {
	...musicBrainzIds,
	DIRECTOR: "directors",
	ORIGINALFILENAME: "originalFilename",
	ITUNES_CDDB_1: "itunesCddb1",
	...replayGainTags,
	TECHNICIAN: "technicians",
	LONGDESCRIPTION: "longDescription",
	TVSHOW: "tvShow",
	TVSHOWSORT: "tvShowSort",
	TVSEASON: "tvSeason",
	TVEPISODE: "tvEpisode",
	TVEPISODEID: "tvEpisodeId",
	TVNETWORK: "tvNetwork",
	PODCAST: "podcast",
	PODCASTURL: "podcastUrl",
	GAPLESS: "gapless",
	MUSICIP_FINGERPRINT: "musicIpFingerprint",
	"PERFORMER:INSTRUMENT": "performer:instrument",
	AVERAGELEVEL: "averageLevel",
	PEAKLEVEL: "peakLevel",
	ORIGINALALBUM: "originalAlbum",
	ORIGINALARTIST: "originalArtist",
	CATEGORY: "categories",
	HDVIDEO: "hdVideo",
	KEYWORDS: "keywords",
	MOVEMENTNAME: "movement",
	MOVEMENT: "movement",
	MOVEMENTNUMBER: "movementNumber",
	MOVEMENTTOTAL: "movementTotal",
	PODCASTID: "podcastId",
	SHOWMOVEMENT: "showMovement",
	STIK: "stik",
	PLAYCOUNTER: "playCounter",
	TITLE: "title",
	ARTIST: "artist",
	ARTISTS: "artists",
	ALBUMARTISTS: "albumArtists",
	ALBUMARTIST: "albumArtist",
	"ALBUM ARTIST": "albumArtist",
	ALBUM: "album",
	DATE: "date",
	ORIGINALDATE: "originalDate",
	ORIGINALYEAR: "originalYear",
	RELEASEDATE: "releaseDate",
	RECORDINGDATE: "recordingDate",
	COMMENT: "comments",
	DESCRIPTION: "description",
	TRACKNUMBER: "trackNumber",
	DISCNUMBER: "discNumber",
	GENRE: "genres",
	METADATA_BLOCK_PICTURE: "picture",
	COMPOSER: "composers",
	LYRICS: "lyrics",
	UNSYNCEDLYRICS: "lyrics",
	ALBUMSORT: "albumSort",
	TITLESORT: "titleSort",
	WORK: "work",
	ARTISTSORT: "artistSort",
	ALBUMARTISTSORT: "albumArtistSort",
	COMPOSERSORT: "composerSort",
	LYRICIST: "lyricists",
	WRITER: "writers",
	CONDUCTOR: "conductors",
	PERFORMER: "performer:instrument",
	REMIXER: "remixers",
	ARRANGER: "arrangers",
	ENGINEER: "engineers",
	PRODUCER: "producers",
	DJMIXER: "djMixers",
	MIXER: "mixers",
	LABEL: "labels",
	ORGANIZATION: "labels",
	PUBLISHER: "labels",
	GROUPING: "grouping",
	SUBTITLE: "subtitles",
	DISCSUBTITLE: "discSubtitle",
	TRACKTOTAL: "trackTotal",
	DISCTOTAL: "discTotal",
	COMPILATION: "compilation",
	RATING: "rating",
	BPM: "bpm",
	KEY: "key",
	MOOD: "mood",
	MEDIA: "media",
	CATALOGNUMBER: "catalogNumber",
	RELEASESTATUS: "releaseStatus",
	RELEASETYPE: "releaseType",
	RELEASECOUNTRY: "releaseCountry",
	SCRIPT: "script",
	LANGUAGE: "language",
	COPYRIGHT: "copyright",
	LICENSE: "license",
	ENCODEDBY: "encodedBy",
	ENCODERSETTINGS: "encoderSettings",
	BARCODE: "barcode",
	ISRC: "isrcs",
	ASIN: "asin",
	MUSICBRAINZ_TRACKID: "mbRecordingId",
	MUSICBRAINZ_RELEASETRACKID: "mbReleaseTrackId",
	ACOUSTID_ID: "acoustId",
	ACOUSTID_FINGERPRINT: "acoustIdFingerprint",
	ACOUSTID_ID_FINGERPRINT: "acoustIdFingerprint",
	MUSICIP_PUID: "musicIpPuid",
	FINGERPRINT: "musicIpFingerprint",
	WEBSITE: "website",
	NOTES: "notes",
	TOTALTRACKS: "trackTotal",
	TOTALDISCS: "discTotal",
	...discogsTags,
	CATALOGID: "catalogNumber",
	STYLE: "genres",
	REPLAYGAIN_MINMAX: "replayGainTrackMinMax",
	REPLAYGAIN_ALBUM_MINMAX: "replayGainAlbumMinMax",
	REPLAYGAIN_UNDO: "replayGainUndo"
};
var VorbisTagMapper = class VorbisTagMapper extends CommonTagMapper {
	hasStandardDate = false;
	static toRating(email, rating, maxScore) {
		return {
			source: email ? email.toLowerCase() : void 0,
			rating: Number.parseFloat(rating) / maxScore * CommonTagMapper.maxRatingScore
		};
	}
	constructor() {
		super(["vorbis"], vorbisTagMap);
	}
	mapGenericTag(tag, warnings) {
		if (tag.id === "FINGERPRINT" && (typeof tag.value !== "string" || !tag.value.startsWith("MusicMagic Fingerprint"))) return null;
		if (tag.id === "DATE") {
			if (typeof tag.value !== "string" || tag.value.trim().length === 0) return null;
			this.hasStandardDate = true;
		} else if (tag.id === "DISCOGS_RELEASED" && this.hasStandardDate) return null;
		return super.mapGenericTag(tag, warnings);
	}
	postMap(tag) {
		if (tag.id === "FINGERPRINT") tag.value = tag.value.slice(22).trimStart();
		if (tag.id === "RATING") tag.value = VorbisTagMapper.toRating(void 0, tag.value, 100);
		else if (tag.id.indexOf("RATING:") === 0) {
			const keys = tag.id.split(":", 2);
			tag.value = VorbisTagMapper.toRating(keys[1], tag.value, 1);
			tag.id = keys[0];
		}
	}
};
// node_modules/music-metadata/lib/apev2/APEv2TagMapper.js
/**
* APEv2 tag mappings
*/
var apev2TagMap = {
	...musicBrainzIds,
	DIRECTOR: "directors",
	ORIGINALFILENAME: "originalFilename",
	ITUNES_CDDB_1: "itunesCddb1",
	...replayGainTags,
	Title: "title",
	Artist: "artist",
	Artists: "artists",
	"Album Artist": "albumArtist",
	Key: "key",
	"Original Artist": "originalArtist",
	Originalalbum: "originalAlbum",
	MOVEMENTNAME: "movement",
	MOVEMENT: "movementNumber",
	MOVEMENTNUMBER: "movementNumber",
	MOVEMENTTOTAL: "movementTotal",
	SHOWMOVEMENT: "showMovement",
	"Album Artists": "albumArtists",
	ALBUMARTISTS: "albumArtists",
	Album: "album",
	Year: "date",
	Date: "date",
	Originalyear: "originalYear",
	Originaldate: "originalDate",
	Releasedate: "releaseDate",
	Recordingdate: "recordingDate",
	Comment: "comments",
	Track: "trackNumber",
	Disc: "discNumber",
	DISCNUMBER: "discNumber",
	Genre: "genres",
	"Cover Art (Front)": "picture",
	"Cover Art (Back)": "picture",
	Composer: "composers",
	Lyrics: "lyrics",
	ALBUMSORT: "albumSort",
	TITLESORT: "titleSort",
	WORK: "work",
	ARTISTSORT: "artistSort",
	ALBUMARTISTSORT: "albumArtistSort",
	COMPOSERSORT: "composerSort",
	Lyricist: "lyricists",
	Writer: "writers",
	Conductor: "conductors",
	Performer: "performer:instrument",
	MixArtist: "remixers",
	Arranger: "arrangers",
	Engineer: "engineers",
	Producer: "producers",
	DJMixer: "djMixers",
	Mixer: "mixers",
	Label: "labels",
	Grouping: "grouping",
	Subtitle: "subtitles",
	DiscSubtitle: "discSubtitle",
	Compilation: "compilation",
	BPM: "bpm",
	Mood: "mood",
	Media: "media",
	CatalogNumber: "catalogNumber",
	MUSICBRAINZ_ALBUMSTATUS: "releaseStatus",
	MUSICBRAINZ_ALBUMTYPE: "releaseType",
	RELEASECOUNTRY: "releaseCountry",
	Script: "script",
	Language: "language",
	Copyright: "copyright",
	LICENSE: "license",
	EncodedBy: "encodedBy",
	EncoderSettings: "encoderSettings",
	Barcode: "barcode",
	ISRC: "isrcs",
	ASIN: "asin",
	musicbrainz_trackid: "mbRecordingId",
	musicbrainz_releasetrackid: "mbReleaseTrackId",
	Acoustid_Id: "acoustId",
	ACOUSTID_FINGERPRINT: "acoustIdFingerprint",
	MUSICIP_PUID: "musicIpPuid",
	Weblink: "website",
	MP3GAIN_ALBUM_MINMAX: "replayGainAlbumMinMax",
	MP3GAIN_MINMAX: "replayGainTrackMinMax",
	MP3GAIN_UNDO: "replayGainUndo",
	RATING: "rating"
};
/**
* Descriptors, in upper case, of the iTunes comments which are read as another common field (gapless, itunesCddb1).
* An APEv2 COMMENT item with one of these is not read: it would take precedence over the field written to ID3v2.
*/
var apev2ReservedCommentDescriptors = /* @__PURE__ */ new Set(["ITUNPGAP", "ITUNES_CDDB_1"]);
var APEv2TagMapper = class extends CaseInsensitiveTagMap {
	constructor() {
		super(["APEv2"], apev2TagMap);
	}
	postMap(tag) {
		const key = tag.id.toUpperCase();
		if ((key === "COVER ART (FRONT)" || key === "COVER ART (BACK)") && typeof tag.value === "object" && tag.value !== null) tag.value.type = key === "COVER ART (FRONT)" ? "Cover (front)" : "Cover (back)";
		if (key.startsWith("COMMENT ") && !apev2ReservedCommentDescriptors.has(key.slice(8)) && typeof tag.value === "string") {
			tag.value = {
				descriptor: tag.id.slice(8),
				text: tag.value
			};
			tag.id = "Comment";
		}
		if (key === "RATING") tag.value = VorbisTagMapper.toRating(void 0, tag.value, 100);
		else if (key.startsWith("RATING:")) {
			tag.value = VorbisTagMapper.toRating(tag.id.slice(7), tag.value, 1);
			tag.id = "RATING";
		}
	}
};
// node_modules/music-metadata/lib/asf/AsfTagMapper.js
/**
* ASF Metadata tag mappings.
* See http://msdn.microsoft.com/en-us/library/ms867702.aspx
*/
var asfTagMap = {
	"MusicBrainz/Composer Id": "mbComposerId",
	"MusicBrainz/Original Artist Id": "mbOriginalArtistId",
	"MusicBrainz/Original Album Id": "mbOriginalReleaseId",
	"WM/Director": "directors",
	"WM/OriginalFilename": "originalFilename",
	...replayGainTags,
	replaygain_album_range: "replayGainAlbumRange",
	replaygain_track_range: "replayGainTrackRange",
	replaygain_reference_loudness: "replayGainReferenceLoudness",
	Title: "title",
	Author: "artist",
	"WM/AlbumArtist": "albumArtist",
	"WM/ALBUMARTISTS": "albumArtists",
	"WM/AlbumArtists": "albumArtists",
	"WM/AlbumTitle": "album",
	"WM/Year": "date",
	"WM/OriginalReleaseTime": "originalDate",
	"WM/RecordingDate": "recordingDate",
	"WM/OriginalReleaseYear": "originalYear",
	Description: "comments",
	"WM/TrackNumber": "trackNumber",
	TotalTracks: "trackTotal",
	"WM/PartOfSet": "discNumber",
	"WM/Genre": "genres",
	"WM/Composer": "composers",
	"WM/Lyrics_Synchronised": "lyrics",
	"WM/Lyrics": "lyrics",
	"WM/AlbumSortOrder": "albumSort",
	"WM/TitleSortOrder": "titleSort",
	"WM/ArtistSortOrder": "artistSort",
	"WM/AlbumArtistSortOrder": "albumArtistSort",
	"WM/ComposerSortOrder": "composerSort",
	"WM/Writer": "lyricists",
	"WM/Conductor": "conductors",
	"WM/ModifiedBy": "remixers",
	"WM/Engineer": "engineers",
	"WM/Producer": "producers",
	"WM/DJMixer": "djMixers",
	"WM/Mixer": "mixers",
	"WM/Publisher": "labels",
	"WM/ContentGroupDescription": "grouping",
	"WM/SubTitle": "subtitles",
	"WM/SetSubTitle": "discSubtitle",
	replaygain_track_gain: "replayGainTrackGain",
	replaygain_track_peak: "replayGainTrackPeak",
	replaygain_album_gain: "replayGainAlbumGain",
	replaygain_album_peak: "replayGainAlbumPeak",
	"WM/IsCompilation": "compilation",
	"WM/SharedUserRating": "rating",
	POPULARIMETER: "rating",
	"WM/BeatsPerMinute": "bpm",
	"WM/Mood": "mood",
	"WM/Media": "media",
	"WM/CatalogNo": "catalogNumber",
	"MusicBrainz/Album Status": "releaseStatus",
	"MusicBrainz/Album Type": "releaseType",
	"MusicBrainz/Album Release Country": "releaseCountry",
	"WM/Script": "script",
	"WM/Language": "language",
	Copyright: "copyright",
	LICENSE: "license",
	"WM/EncodedBy": "encodedBy",
	"WM/EncodingSettings": "encoderSettings",
	"WM/Barcode": "barcode",
	"WM/ISRC": "isrcs",
	"MusicBrainz/Track Id": "mbRecordingId",
	"MusicBrainz/Release Track Id": "mbReleaseTrackId",
	"MusicBrainz/Album Id": "mbReleaseId",
	"MusicBrainz/Artist Id": "mbArtistId",
	"MusicBrainz/Album Artist Id": "mbAlbumArtistId",
	"MusicBrainz/Release Group Id": "mbReleaseGroupId",
	"MusicBrainz/Work Id": "mbWorkId",
	"MusicBrainz/TRM Id": "mbTrmId",
	"MusicBrainz/Disc Id": "mbDiscId",
	"Acoustid/Id": "acoustId",
	"Acoustid/Fingerprint": "acoustIdFingerprint",
	"MusicIP/PUID": "musicIpPuid",
	"WM/ARTISTS": "artists",
	ARTISTS: "artists",
	"WM/InitialKey": "key",
	ASIN: "asin",
	"WM/Work": "work",
	"WM/AuthorURL": "website",
	"WM/Picture": "picture"
};
var AsfTagMapper = class AsfTagMapper extends CommonTagMapper {
	static toRating(rating) {
		const value = typeof rating === "number" ? rating : Number.parseFloat(rating);
		if (!Number.isFinite(value) || value <= 0) return { rating: void 0 };
		return { rating: value / 99 };
	}
	constructor() {
		super(["asf"], asfTagMap);
	}
	postMap(tag, warnings) {
		if (/^replayGain(Track|Album)(Gain|Peak)$/.test(this.getCommonName(tag.id) ?? "")) {
			const value = typeof tag.value === "string" ? tag.value.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(dB)?$/i) : null;
			const normalized = value ? `${value[1]}${value[2] ? " dB" : ""}` : void 0;
			const ratio = normalized ? toRatio(normalized) : void 0;
			if (!ratio || !Number.isFinite(ratio.ratio) || Number.isNaN(ratio.dB)) {
				warnings.addWarning(`Invalid ASF ReplayGain value for ${tag.id}`);
				tag.id = "";
			} else tag.value = normalized;
		}
		if (tag.id === "WM/Lyrics_Synchronised" && typeof tag.value !== "string") {
			warnings.addWarning("Unsupported binary ASF synchronized lyrics");
			tag.id = "";
		}
		switch (tag.id) {
			case "POPULARIMETER": {
				const [email, rating] = tag.value.split("|", 2);
				const value = Number(rating);
				const valid = /^\d+$/.test(rating) && Number.isInteger(value) && value >= 0 && value <= 255;
				if (!valid) warnings.addWarning(`Invalid ASF POPULARIMETER rating: ${rating}`);
				tag.value = {
					source: email,
					rating: valid && value > 0 ? (value - 1) / 254 * CommonTagMapper.maxRatingScore : void 0
				};
				break;
			}
			case "WM/SharedUserRating": {
				const keys = tag.id.split(":", 2);
				tag.value = AsfTagMapper.toRating(tag.value);
				tag.id = keys[0];
				break;
			}
		}
	}
};
// node_modules/music-metadata/lib/caf/CafTagMap.js
var infoTagMap = {
	tempo: "bpm",
	"key signature": "key",
	artist: "artist",
	album: "album",
	"track number": "trackNumber",
	year: "year",
	composer: "composers",
	lyricist: "lyricists",
	genre: "genres",
	title: "title",
	"recorded date": "date",
	comments: "comments",
	copyright: "copyright",
	"source encoder": "encoderSettings",
	"encoding application": "encodedBy"
};
var commaSeparatedKeys = /* @__PURE__ */ new Set([
	"artist",
	"composer",
	"lyricist",
	"genre"
]);
var CafTagMapper = class extends CommonTagMapper {
	constructor() {
		super(["CAF"], infoTagMap);
	}
	mapGenericTag(tag, warnings) {
		if (commaSeparatedKeys.has(tag.id) && typeof tag.value === "string") tag = {
			id: tag.id,
			value: tag.value.split(",").map((value) => value.trim()).filter((value) => value.length > 0)
		};
		return super.mapGenericTag(tag, warnings);
	}
};
// node_modules/music-metadata/lib/id3v1/ID3v1TagMap.js
/**
* ID3v1 tag mappings
*/
var id3v1TagMap = {
	title: "title",
	artist: "artist",
	album: "album",
	year: "year",
	comment: "comments",
	track: "trackNumber",
	genre: "genres"
};
var ID3v1TagMapper = class extends CommonTagMapper {
	constructor() {
		super(["ID3v1"], id3v1TagMap);
	}
};
// node_modules/music-metadata/lib/id3v2/ID3v24TagMapper.js
var involvedPeopleTags = {
	arranger: "arrangers",
	engineer: "engineers",
	producer: "producers",
	"DJ-mix": "djMixers",
	mix: "mixers"
};
var userTextTags = {
	...musicBrainzDescriptions,
	...replayGainTags,
	DIRECTOR: "directors",
	iTunes_CDDB_1: "itunesCddb1",
	WORK: "work",
	TECHNICIAN: "technicians",
	LONGDESCRIPTION: "longDescription",
	TVSHOW: "tvShow",
	TVSHOWSORT: "tvShowSort",
	TVSEASON: "tvSeason",
	TVEPISODE: "tvEpisode",
	TVEPISODEID: "tvEpisodeId",
	TVNETWORK: "tvNetwork",
	GAPLESS: "gapless",
	PERFORMER: "performer:instrument",
	"PERFORMER:INSTRUMENT": "performer:instrument",
	NOTES: "notes",
	HDVIDEO: "hdVideo",
	SHOWMOVEMENT: "showMovement",
	STIK: "stik",
	Artists: "artists",
	ALBUMARTISTS: "albumArtists",
	Writer: "writers",
	CATALOGNUMBER: "catalogNumber",
	/**
	* Release country as implemented // ToDo: report
	*/
	RELEASECOUNTRY: "releaseCountry",
	SCRIPT: "script",
	LICENSE: "license",
	BARCODE: "barcode",
	ISRC: "isrcs",
	ASIN: "asin",
	originalyear: "originalYear",
	ACOUSTID_ID: "acoustId",
	"Acoustid Id": "acoustId",
	"Acoustid Fingerprint": "acoustIdFingerprint",
	"MusicIP PUID": "musicIpPuid",
	"MusicMagic Fingerprint": "musicIpFingerprint",
	MOOD: "mood",
	RELEASEDATE: "releaseDate",
	...discogsTags,
	CATALOGID: "catalogNumber",
	STYLE: "genres",
	MP3GAIN_MINMAX: "replayGainTrackMinMax",
	MP3GAIN_ALBUM_MINMAX: "replayGainAlbumMinMax",
	MP3GAIN_UNDO: "replayGainUndo",
	RECORDINGDATE: "recordingDate"
};
/**
* ID3v2.3/ID3v2.4 tag mappings
*/
var id3v24TagMap = {
	TOFN: "originalFilename",
	TIT2: "title",
	TPE1: "artist",
	TPE2: "albumArtist",
	TALB: "album",
	TDRV: "date",
	/**
	* Original release year
	*/
	TORY: "originalYear",
	TPOS: "discNumber",
	TCON: "genres",
	APIC: "picture",
	TCOM: "composers",
	USLT: "lyrics",
	TSOA: "albumSort",
	TSOT: "titleSort",
	TOAL: "originalAlbum",
	TSOP: "artistSort",
	TSO2: "albumArtistSort",
	TSOC: "composerSort",
	TEXT: "lyricists",
	TPE3: "conductors",
	TPE4: "remixers",
	...prefixTags("IPLS:", involvedPeopleTags),
	TPUB: "labels",
	TIT1: "grouping",
	TIT3: "subtitles",
	TRCK: "trackNumber",
	TCMP: "compilation",
	POPM: "rating",
	TBPM: "bpm",
	TMED: "media",
	TLAN: "language",
	TCOP: "copyright",
	TENC: "encodedBy",
	TSSE: "encoderSettings",
	"UFID:http://musicbrainz.org": "mbRecordingId",
	WOAR: "website",
	TDRC: "date",
	TYER: "year",
	TDOR: "originalDate",
	...prefixTags("TIPL:", involvedPeopleTags),
	TMOO: "mood",
	...prefixTags("TXXX:", userTextTags),
	WCOP: "license",
	TSRC: "isrcs",
	SYLT: "lyrics",
	TSST: "discSubtitle",
	TKEY: "key",
	COMM: "comments",
	TOPE: "originalArtist",
	"PRIV:AverageLevel": "averageLevel",
	"PRIV:PeakValue": "peakLevel",
	"PRIV:PeakLevel": "peakLevel",
	MVNM: "movement",
	MVIN: "movementNumber",
	PCST: "podcast",
	TCAT: "categories",
	TDES: "description",
	TDRL: "releaseDate",
	TGID: "podcastId",
	TKWD: "keywords",
	WFED: "podcastUrl",
	WCOM: "urls",
	WOAF: "urls",
	WOAS: "urls",
	WORS: "urls",
	WPAY: "urls",
	WPUB: "urls",
	WXXX: "urls",
	GRP1: "grouping",
	PCNT: "playCounter"
};
/** The type of the link of each URL link frame with a fixed meaning, which maps to `urls` */
var urlTypes = {
	WCOM: "commercial",
	WOAF: "audioFile",
	WOAS: "audioSource",
	WORS: "radioStation",
	WPAY: "payment",
	WPUB: "publisher",
	WCM: "commercial",
	WAF: "audioFile",
	WAS: "audioSource",
	WPB: "publisher"
};
/**
* The value of a URL link frame which maps to `urls`, as a link
* @param tag URL link frame
* @return The link, or undefined for another frame
*/
function toUrlTag(tag) {
	if (tag.id === "WXXX" || tag.id === "WXX") {
		const { url, description } = tag.value;
		return {
			type: "user",
			url,
			description
		};
	}
	return Object.hasOwn(urlTypes, tag.id) ? {
		type: urlTypes[tag.id],
		url: tag.value
	} : void 0;
}
var mappedIds = new Set(Object.keys(id3v24TagMap).map((id) => id.toUpperCase()));
/**
* @param id Native tag ID, `TXXX` followed by the description of the frame
* @return True for a user defined text frame which maps to no other common tag
*/
function isCustomTextFrame(id) {
	return (id === "TXXX" || id.startsWith("TXXX:")) && !mappedIds.has(id.toUpperCase());
}
var ID3v24TagMapper = class ID3v24TagMapper extends CaseInsensitiveTagMap {
	static toRating(popm) {
		return {
			source: popm.email,
			rating: popm.rating > 0 ? (popm.rating - 1) / 254 * CommonTagMapper.maxRatingScore : void 0
		};
	}
	constructor() {
		super(["ID3v2.3", "ID3v2.4"], id3v24TagMap);
	}
	/**
	* A user defined text frame (TXXX) which maps to no other common tag, is a custom tag
	*/
	getCustomName(tag) {
		return isCustomTextFrame(tag.id) && typeof tag.value === "string" ? tag.id.slice(5) : void 0;
	}
	/**
	* Handle post mapping exceptions / correction
	* @param tag to post map
	* @param warnings Wil be used to register (collect) warnings
	*/
	postMap(tag, warnings) {
		switch (tag.id) {
			case "UFID":
				{
					const idTag = tag.value;
					if (idTag.owner_identifier === "http://musicbrainz.org") {
						tag.id += `:${idTag.owner_identifier}`;
						tag.value = decodeString(idTag.identifier, "latin1");
					}
				}
				break;
			case "PRIV":
				{
					const customTag = tag.value;
					switch (customTag.owner_identifier) {
						case "AverageLevel":
						case "PeakValue":
						case "PeakLevel":
							tag.id += `:${customTag.owner_identifier}`;
							tag.value = customTag.data.length === 4 ? UINT32_LE.get(customTag.data, 0) : null;
							if (tag.value === null) warnings.addWarning(`Failed to parse PRIV:${customTag.owner_identifier}`);
							break;
						default: warnings.addWarning(`Unknown PRIV owner-identifier: ${customTag.owner_identifier.slice(0, 128)}`);
					}
				}
				break;
			case "POPM":
				tag.value = ID3v24TagMapper.toRating(tag.value);
				break;
			default: tag.value = toUrlTag(tag) ?? tag.value;
		}
	}
};
// node_modules/music-metadata/lib/id3v2/ID3v22TagMapper.js
/**
* ID3v2.2 tag mappings
*/
var id3v22TagMap = {
	TT2: "title",
	TP1: "artist",
	TP2: "albumArtist",
	TAL: "album",
	TYE: "year",
	COM: "comments",
	ULT: "lyrics",
	...prefixTags("IPL:", involvedPeopleTags),
	TRK: "trackNumber",
	TPA: "discNumber",
	TCO: "genres",
	PIC: "picture",
	TCM: "composers",
	TOR: "originalDate",
	TOT: "originalAlbum",
	TXT: "lyricists",
	TP3: "conductors",
	TPB: "labels",
	TT1: "grouping",
	TT3: "subtitles",
	TLA: "language",
	TCR: "copyright",
	WCP: "license",
	TEN: "encodedBy",
	TSS: "encoderSettings",
	WAR: "website",
	PCS: "podcast",
	TCP: "compilation",
	TDR: "date",
	TS2: "albumArtistSort",
	TSA: "albumSort",
	TSC: "composerSort",
	TSP: "artistSort",
	TST: "titleSort",
	WFD: "podcastUrl",
	TBP: "bpm",
	GP1: "grouping",
	WCM: "urls",
	WAF: "urls",
	WAS: "urls",
	WPB: "urls",
	WXX: "urls",
	...prefixTags("TXX:", userTextTags)
};
var ID3v22TagMapper = class extends CaseInsensitiveTagMap {
	constructor() {
		super(["ID3v2.2"], id3v22TagMap);
	}
	/**
	* A user defined text frame (TXX) which maps to no other common tag, is a custom tag
	*/
	getCustomName(tag) {
		const id = tag.id === "TXX" || tag.id.startsWith("TXX:") ? `TXXX${tag.id.slice(3)}` : void 0;
		return id && isCustomTextFrame(id) && typeof tag.value === "string" ? id.slice(5) : void 0;
	}
	postMap(tag) {
		tag.value = toUrlTag(tag) ?? tag.value;
	}
};
// node_modules/music-metadata/lib/matroska/MatroskaTagMapper.js
/**
* EBML Tag map
*/
var ebmlTagMap = {
	"segment:title": "title",
	"album:ARTIST": "albumArtist",
	"album:ARTISTSORT": "albumArtistSort",
	"album:TITLE": "album",
	"album:DATE_RECORDED": "originalDate",
	"album:DATE_RELEASED": "releaseDate",
	"album:PART_NUMBER": "discNumber",
	"album:TOTAL_PARTS": "trackTotal",
	"track:ALBUM": "album",
	"track:ALBUM_ARTIST": "albumArtist",
	"track:COMPOSER": "composers",
	"track:DATE": "date",
	"track:DISC": "discNumber",
	"track:ARTIST": "artist",
	"track:ARTISTSORT": "artistSort",
	"track:TITLE": "title",
	"track:PART_NUMBER": "trackNumber",
	"track:MUSICBRAINZ_TRACKID": "mbRecordingId",
	"track:MUSICBRAINZ_ALBUMID": "mbReleaseId",
	"track:MUSICBRAINZ_ARTISTID": "mbArtistId",
	"track:PUBLISHER": "labels",
	"track:GENRE": "genres",
	"track:ENCODER": "encodedBy",
	"track:ENCODER_OPTIONS": "encoderSettings",
	"edition:TOTAL_PARTS": "discTotal",
	picture: "picture"
};
var MatroskaTagMapper = class extends CaseInsensitiveTagMap {
	constructor() {
		super(["matroska"], ebmlTagMap);
	}
	mapGenericTag(tag, warnings) {
		if (tag.id.toUpperCase() === "TRACK:DATE" && typeof tag.value !== "string") return null;
		return super.mapGenericTag(tag, warnings);
	}
};
// node_modules/music-metadata/lib/mp4/MP4TextAtoms.js
var iTunesPrefix = "----:com.apple.iTunes:";
/** Canonical text items shared by the reader and writer. Read-only aliases stay in the tag mapper. */
var textAtoms = {
	catg: "categories",
	egid: "podcastId",
	purl: "podcastUrl",
	tvsh: "tvShow",
	sosn: "tvShowSort",
	tven: "tvEpisodeId",
	tvnn: "tvNetwork",
	keyw: "keywords",
	"©nam": "title",
	"©ART": "artist",
	aART: "albumArtist",
	"©alb": "album",
	"©day": "date",
	"©gen": "genres",
	"©wrt": "composers",
	"©cmt": "comments",
	cprt: "copyright",
	desc: "description",
	ldes: "longDescription",
	"©wrk": "work",
	"©mvn": "movement",
	"©dir": "directors",
	"©too": "encodedBy",
	"©grp": "grouping",
	soal: "albumSort",
	sonm: "titleSort",
	soar: "artistSort",
	soaa: "albumArtistSort",
	soco: "composerSort",
	...prefixTags(iTunesPrefix, {
		...musicBrainzDescriptions,
		iTunes_CDDB_1: "itunesCddb1",
		REPLAYGAIN_ALBUM_RANGE: "replayGainAlbumRange",
		REPLAYGAIN_TRACK_RANGE: "replayGainTrackRange",
		REPLAYGAIN_REFERENCE_LOUDNESS: "replayGainReferenceLoudness",
		ARRANGER: "arrangers",
		PERFORMER: "performer:instrument",
		ARTISTS: "artists",
		ALBUMARTISTS: "albumArtists",
		LYRICIST: "lyricists",
		CONDUCTOR: "conductors",
		REMIXER: "remixers",
		DJMIXER: "djMixers",
		ENGINEER: "engineers",
		PRODUCER: "producers",
		ORIGINALDATE: "originalDate",
		ORIGINALYEAR: "originalYear",
		RELEASEDATE: "releaseDate",
		RECORDINGDATE: "recordingDate",
		MOOD: "mood",
		MEDIA: "media",
		SUBTITLE: "subtitles",
		DISCSUBTITLE: "discSubtitle",
		SCRIPT: "script",
		ASIN: "asin",
		MIXER: "mixers",
		LABEL: "labels",
		LANGUAGE: "language",
		initialkey: "key",
		ISRC: "isrcs",
		CATALOGNUMBER: "catalogNumber",
		BARCODE: "barcode",
		LICENSE: "license",
		"MusicBrainz Track Id": "mbRecordingId",
		"Acoustid Id": "acoustId",
		"Acoustid Fingerprint": "acoustIdFingerprint",
		"MusicIP PUID": "musicIpPuid",
		fingerprint: "musicIpFingerprint",
		replaygain_track_gain: "replayGainTrackGain",
		replaygain_track_peak: "replayGainTrackPeak",
		replaygain_album_gain: "replayGainAlbumGain",
		replaygain_album_peak: "replayGainAlbumPeak",
		replaygain_track_minmax: "replayGainTrackMinMax",
		replaygain_album_minmax: "replayGainAlbumMinMax",
		replaygain_undo: "replayGainUndo"
	})
};
// node_modules/music-metadata/lib/mp4/MP4TagMapper.js
/**
* Ref: https://github.com/sergiomb2/libmp4v2/wiki/iTunesMetadata
*/
var mp4TagMap = {
	"mdta:title": "title",
	"mdta:album": "album",
	"mdta:artist": "artist",
	"mdta:album_artist": "albumArtist",
	"mdta:albumartist": "albumArtist",
	"mdta:composer": "composers",
	"mdta:date": "date",
	"mdta:comment": "comments",
	"mdta:description": "description",
	"mdta:synopsis": "longDescription",
	"mdta:genre": "genres",
	"mdta:track": "trackNumber",
	"mdta:disc": "discNumber",
	"mdta:publisher": "labels",
	"mdta:subtitle": "subtitles",
	"mdta:language": "language",
	"mdta:copyright": "copyright",
	"mdta:encoder": "encodedBy",
	"mdta:asin": "asin",
	"mdta:com.apple.quicktime.title": "title",
	"mdta:com.apple.quicktime.album": "album",
	"mdta:com.apple.quicktime.artist": "artist",
	"mdta:com.apple.quicktime.creationdate": "date",
	"mdta:com.apple.quicktime.comment": "comments",
	"mdta:com.apple.quicktime.description": "description",
	"mdta:com.apple.quicktime.genre": "genres",
	"mdta:com.apple.quicktime.copyright": "copyright",
	[`${iTunesPrefix}Movement Name`]: "movement",
	[`${iTunesPrefix}Movement`]: "movementNumber",
	[`${iTunesPrefix}Movement Total`]: "movementTotal",
	...textAtoms,
	/**
	* ToDo: Album artist seems to be stored here while Picard documentation says: aART
	*/
	[`${iTunesPrefix}Band`]: "albumArtist",
	"©com": "comments",
	trkn: "trackNumber",
	disk: "discNumber",
	covr: "picture",
	"©lyr": "lyrics",
	cpil: "compilation",
	tmpo: "bpm",
	tvsn: "tvSeason",
	tves: "tvEpisode",
	pcst: "podcast",
	"©cpy": "copyright",
	pgap: "gapless",
	[`${iTunesPrefix}NOTES`]: "comments",
	gnre: "genres",
	[`${iTunesPrefix}ALBUMARTISTSORT`]: "albumArtistSort",
	"©mvi": "movementNumber",
	"©mvc": "movementTotal",
	hdvd: "hdVideo",
	shwm: "showMovement",
	stik: "stik",
	rate: "rating"
};
var tagType = "iTunes";
var MP4TagMapper = class extends CaseInsensitiveTagMap {
	constructor() {
		super([tagType], mp4TagMap);
	}
	postMap(tag, _warnings) {
		if (tag.id.toUpperCase() === "----:COM.APPLE.ITUNES:FINGERPRINT" && typeof tag.value === "string" && tag.value.startsWith("MusicMagic Fingerprint")) tag.value = tag.value.slice(22).trimStart();
		switch (tag.id) {
			case "rate": tag.value = {
				source: void 0,
				rating: Number.parseFloat(tag.value) / 100
			};
		}
	}
};
// node_modules/music-metadata/lib/riff/RiffInfoTagMap.js
/**
* RIFF Info Tags; part of the EXIF 2.3
* Ref: http://owl.phy.queensu.ca/~phil/exiftool/TagNames/RIFF.html#Info
*/
var riffInfoTagMap = {
	IART: "artist",
	ICRD: "date",
	"bext.originationDate": "recordingDate",
	INAM: "title",
	TITL: "title",
	IPRD: "album",
	ITRK: "trackNumber",
	IPRT: "trackNumber",
	COMM: "comments",
	ICMT: "comments",
	ICOP: "copyright",
	ICNT: "releaseCountry",
	GNRE: "genres",
	IWRI: "writers",
	RATE: "rating",
	YEAR: "year",
	ISFT: "encodedBy",
	CODE: "encodedBy",
	TURL: "website",
	IGNR: "genres",
	IENG: "engineers",
	ITCH: "technicians",
	IMED: "media",
	IRPD: "album"
};
var RiffInfoTagMapper = class extends CommonTagMapper {
	constructor() {
		super(["exif"], riffInfoTagMap);
	}
};
// node_modules/music-metadata/lib/common/CombinedTagMapper.js
var CombinedTagMapper = class {
	tagMappers = {};
	constructor() {
		[
			new ID3v1TagMapper(),
			new ID3v22TagMapper(),
			new ID3v24TagMapper(),
			new MP4TagMapper(),
			new VorbisTagMapper(),
			new APEv2TagMapper(),
			new AsfTagMapper(),
			new RiffInfoTagMapper(),
			new MatroskaTagMapper(),
			new AiffTagMapper(),
			new CafTagMapper()
		].forEach((mapper) => {
			this.registerTagMapper(mapper);
		});
	}
	/**
	* Convert native to generic (common) tags
	* @param tagType Originating tag format
	* @param tag     Native tag to map to a generic tag id
	* @param warnings
	* @return Generic tag result (output of this function)
	*/
	mapTag(tagType, tag, warnings) {
		if (this.tagMappers[tagType]) return this.tagMappers[tagType].mapGenericTag(tag, warnings);
		throw new InternalParserError(`No generic tag mapper defined for tag-format: ${tagType}`);
	}
	registerTagMapper(genericTagMapper) {
		for (const tagType of genericTagMapper.tagTypes) this.tagMappers[tagType] = genericTagMapper;
	}
};
// node_modules/music-metadata/lib/common/GenericTagTypes.js
var single = {
	multiple: false,
	unique: true
};
var list = {
	multiple: true,
	unique: false
};
var uniqueList = {
	multiple: true,
	unique: true
};
var commonTags = {
	chapters: list,
	customTags: list,
	urls: list,
	year: single,
	trackNumber: single,
	discNumber: single,
	title: single,
	artist: single,
	artists: uniqueList,
	albumArtist: single,
	albumArtists: uniqueList,
	album: single,
	date: single,
	originalDate: single,
	originalYear: single,
	releaseDate: single,
	recordingDate: single,
	comments: list,
	genres: uniqueList,
	picture: uniqueList,
	composers: uniqueList,
	lyrics: list,
	albumSort: single,
	titleSort: single,
	work: single,
	artistSort: single,
	albumArtistSort: single,
	composerSort: single,
	lyricists: uniqueList,
	writers: uniqueList,
	conductors: uniqueList,
	remixers: uniqueList,
	arrangers: uniqueList,
	engineers: uniqueList,
	publishers: uniqueList,
	producers: uniqueList,
	djMixers: uniqueList,
	mixers: uniqueList,
	technicians: uniqueList,
	labels: uniqueList,
	grouping: single,
	subtitles: list,
	description: list,
	longDescription: single,
	discSubtitle: list,
	trackTotal: single,
	discTotal: single,
	movementTotal: single,
	compilation: single,
	rating: list,
	bpm: single,
	mood: single,
	media: single,
	catalogNumber: uniqueList,
	tvShow: single,
	tvShowSort: single,
	tvSeason: single,
	tvEpisode: single,
	tvEpisodeId: single,
	tvNetwork: single,
	podcast: single,
	podcastUrl: single,
	releaseStatus: single,
	releaseType: list,
	releaseCountry: single,
	script: single,
	language: single,
	copyright: single,
	license: single,
	encodedBy: single,
	encoderSettings: single,
	gapless: single,
	barcode: single,
	isrcs: list,
	asin: single,
	mbComposerId: list,
	mbOriginalArtistId: list,
	mbOriginalReleaseId: single,
	directors: list,
	originalFilename: single,
	itunesCddb1: single,
	replayGainAlbumRange: single,
	replayGainTrackRange: single,
	replayGainReferenceLoudness: single,
	mbRecordingId: single,
	mbReleaseTrackId: single,
	mbReleaseId: single,
	mbArtistId: list,
	mbAlbumArtistId: list,
	mbReleaseGroupId: single,
	mbWorkId: single,
	mbTrmId: single,
	mbDiscId: single,
	acoustId: single,
	acoustIdFingerprint: single,
	musicIpPuid: single,
	musicIpFingerprint: single,
	website: single,
	"performer:instrument": uniqueList,
	averageLevel: single,
	peakLevel: single,
	notes: list,
	originalAlbum: single,
	originalArtist: single,
	discogsArtistId: uniqueList,
	discogsReleaseId: single,
	discogsLabelId: single,
	discogsMasterReleaseId: single,
	discogsVotes: single,
	discogsRating: single,
	replayGainTrackGainRatio: single,
	replayGainTrackPeakRatio: single,
	replayGainTrackGain: single,
	replayGainTrackPeak: single,
	replayGainAlbumGain: single,
	replayGainAlbumPeak: single,
	replayGainUndo: single,
	replayGainTrackMinMax: single,
	replayGainAlbumMinMax: single,
	key: single,
	categories: list,
	hdVideo: single,
	keywords: list,
	movement: single,
	movementNumber: single,
	podcastId: single,
	showMovement: single,
	stik: single,
	playCounter: single
};
/**
* @param alias Name of common tag
* @returns {boolean|*} true if given alias is mapped as a singleton', otherwise false
*/
function isSingleton(alias) {
	return commonTags[alias]?.multiple === false;
}
/**
* @param alias Common (generic) tag
* @returns {boolean|*} true if given alias is a singleton or explicitly marked as unique
*/
function isUnique(alias) {
	return commonTags[alias]?.unique !== false;
}
// node_modules/music-metadata/lib/common/TrackInfo.js
/** Return a bitrate only when it conveys a finite, positive value. */
function normalizeBitrate(bitrate) {
	return bitrate !== void 0 && Number.isFinite(bitrate) && bitrate > 0 ? bitrate : void 0;
}
/** Map the format of a single audio stream to the shared track abstraction. */
function createAudioTrackInfo(format) {
	const audio = {};
	const track = {
		type: TrackType.audio,
		audio
	};
	if (format.codec !== void 0) track.codecName = format.codec;
	if (format.codecProfile !== void 0) track.codecProfile = format.codecProfile;
	if (format.duration !== void 0) track.duration = format.duration;
	const bitrate = normalizeBitrate(format.bitrate);
	if (bitrate !== void 0) track.bitrate = bitrate;
	if (format.lossless !== void 0) track.lossless = format.lossless;
	if (format.sampleRate !== void 0) audio.samplingFrequency = format.sampleRate;
	if (format.numberOfChannels !== void 0) audio.channels = format.numberOfChannels;
	if (format.bitsPerSample !== void 0) audio.bitDepth = format.bitsPerSample;
	if (format.numberOfSamples !== void 0) audio.numberOfSamples = format.numberOfSamples;
	return track;
}
/** Derive whole-file statistics without treating an audio bitrate as a video bitrate. */
function finalizeContainerInfo(metadata, fileSize) {
	const { format } = metadata;
	let duration = format.containerDuration;
	if (duration === void 0) {
		const durations = format.trackInfo.filter((track) => track.type === TrackType.audio || track.type === TrackType.video).map((track) => track.duration);
		if (durations.length > 0 && durations.every((duration) => duration !== void 0 && duration > 0 && Number.isFinite(duration))) duration = durations.reduce((maximum, trackDuration) => Math.max(maximum, trackDuration), 0);
		else if (!format.hasVideo) duration = format.duration;
	}
	if (duration !== void 0 && Number.isFinite(duration) && duration > 0) {
		metadata.setFormat("containerDuration", duration);
		if (format.duration === void 0) metadata.setFormat("duration", duration);
		if (fileSize !== void 0 && Number.isSafeInteger(fileSize) && fileSize > 0) {
			const bitrate = 8 * fileSize / duration;
			if (Number.isFinite(bitrate)) metadata.setFormat("overallBitrate", bitrate);
		}
	}
}
// node_modules/music-metadata/lib/common/VorbisMovement.js
/** Incremental movement layout selection, shared by the reader and writer. */
var VorbisMovement = class {
	name;
	numeric;
	text;
	legacy;
	total;
	add(key, value) {
		switch (key.toUpperCase()) {
			case "MOVEMENTNAME":
				this.name = value;
				break;
			case "MOVEMENT":
				if (/^\d+(?:\/\d+)?$/.test(value)) this.numeric = value;
				else this.text = value;
				break;
			case "MOVEMENTNUMBER": {
				const pair = CommonTagMapper.normalizeTrack(value);
				pair.of = this.legacy?.of ?? pair.of;
				this.legacy = pair;
				break;
			}
			case "MOVEMENTTOTAL":
				this.total = CommonTagMapper.toIntOrNull(value);
				break;
			default: return false;
		}
		return true;
	}
	get value() {
		const canonical = this.name !== void 0 || this.legacy === void 0;
		const index = canonical && this.numeric !== void 0 ? CommonTagMapper.normalizeTrack(this.numeric) : { ...this.legacy ?? {
			no: null,
			of: null
		} };
		if (this.total !== void 0) index.of = this.total;
		return {
			name: this.name ?? this.text ?? (canonical ? void 0 : this.numeric),
			index
		};
	}
};
// node_modules/music-metadata/lib/common/MetadataCollector.js
/**
* Maps a tag type to a priority. Lower numbers take precedence across all inputs.
*/
var TagPriority = {
	matroska: 1,
	APEv2: 2,
	vorbis: 3,
	"ID3v2.4": 4,
	"ID3v2.3": 5,
	"ID3v2.2": 6,
	exif: 7,
	asf: 8,
	iTunes: 9,
	AIFF: 10,
	CAF: 11,
	ID3v1: 12,
	artificial: 500
};
/**
* Provided to the parser to update the metadata result.
* Responsible for notifying observers synchronously after updates.
*/
var MetadataCollector = class {
	format = {
		tagTypes: [],
		trackInfo: []
	};
	native = {};
	vorbisMovement = new VorbisMovement();
	get nativeTyped() {
		return toNativeTyped(this.native);
	}
	common = Object.defineProperties({}, {
		getArtist: { value() {
			return getArtist(this);
		} },
		getArtists: { value() {
			return getArtists(this);
		} }
	});
	quality = { warnings: [] };
	/**
	* Keeps track of origin priority for each mapped id
	*/
	commonOrigin = {};
	/**
	* The selected year tag (e.g. TYER or ID3v1), which applies when the selected date holds no year
	*/
	yearTag;
	tagMapper = new CombinedTagMapper();
	opts;
	/** Entries retained by all tags together */
	entryCount = 0;
	/** The limits are read once, not for each tag or warning */
	maxTotalEntries;
	maxWarnings;
	constructor(opts) {
		this.opts = opts;
		this.maxTotalEntries = getMaxTotalEntries(opts ?? {});
		this.maxWarnings = getMaxWarnings(opts ?? {});
	}
	/**
	* @returns {boolean} true if one or more tags have been found
	*/
	hasAny() {
		return Object.keys(this.native).length > 0;
	}
	addStreamInfo(streamInfo) {
		if (normalizeBitrate(streamInfo.bitrate) === void 0) delete streamInfo.bitrate;
		const limit = this.maxTotalEntries;
		if (this.format.trackInfo.length >= limit) throw new UnexpectedFileContentError("metadata", `Track count exceeds limit ${limit}`);
		this.format.trackInfo.push(streamInfo);
	}
	setFormat(key, value) {
		if ((value === null || typeof value !== "object") && Object.is(this.format[key], value)) return;
		this.format[key] = value;
		if (key === "chapters") {
			this.common.chapters = this.format.chapters;
			this.opts?.observer?.({
				metadata: this,
				tag: {
					type: "common",
					id: "chapters",
					value
				}
			});
		}
		if (this.opts?.observer) this.opts.observer({
			metadata: this,
			tag: {
				type: "format",
				id: key,
				value
			}
		});
	}
	setAudioOnly() {
		this.setFormat("hasAudio", true);
		this.setFormat("hasVideo", false);
	}
	registerTagType(tagType) {
		if (!this.format.tagTypes.includes(tagType)) this.format.tagTypes.push(tagType);
	}
	async addTag(tagType, tagId, value) {
		this.addNativeTag(tagType, tagId, value);
		this.toCommon(tagType, tagId, value);
	}
	addNativeTag(tagType, tagId, value) {
		this.reserveEntries(countMetadataEntries(value));
		if (!this.native[tagType]) {
			this.registerTagType(tagType);
			this.native[tagType] = [];
		}
		this.native[tagType].push({
			id: tagId,
			value
		});
	}
	/** Count the lines of parsed lyrics, of which the text is already counted as one entry */
	reserveLyricLines({ syncText }) {
		this.reserveEntries(Math.max(0, syncText.length - 1));
	}
	reserveEntries(count) {
		const limit = this.maxTotalEntries;
		this.entryCount += count;
		if (this.entryCount > limit) throw new UnexpectedFileContentError("metadata", `Total metadata entry count exceeds limit ${limit}`);
	}
	addWarning(warning) {
		const { warnings } = this.quality;
		if (warnings.length < this.maxWarnings) warnings.push({ message: warning });
		else if (warnings.length === this.maxWarnings) warnings.push({ message: `Warning limit of ${this.maxWarnings} exceeded, further warnings are omitted` });
	}
	async postMap(tagType, tag) {
		this.mapCommon(tagType, tag);
	}
	/**
	* Map a common tag. Synchronous: every native tag passes through here, and an asynchronous
	* step per tag would cost more than the mapping itself.
	*/
	mapCommon(tagType, tag) {
		switch (tag.id) {
			case "artist":
				this.handleSingularArtistTag(tagType, tag, "artist", "artists");
				return;
			case "albumArtist":
				this.handleSingularArtistTag(tagType, tag, "albumArtist", "albumArtists");
				return;
			case "artists":
				this.handlePluralArtistTag(tagType, tag, "artist", "artists");
				return;
			case "albumArtists":
				this.handlePluralArtistTag(tagType, tag, "albumArtist", "albumArtists");
				return;
			case "picture": {
				const picture = this.postFixPicture(tag.value);
				if (picture !== null) {
					tag.value = picture;
					this.setGenericTag(tagType, tag);
				}
				return;
			}
			case "trackTotal":
			case "discTotal":
			case "movementTotal": {
				const total = CommonTagMapper.toIntOrNull(tag.value);
				if (total !== null) this.setGenericTag(tagType, {
					id: tag.id,
					value: total
				});
				return;
			}
			case "trackNumber":
			case "discNumber":
			case "movementNumber": {
				const pair = CommonTagMapper.normalizeTrack(tag.value);
				if (pair.no !== null) this.setGenericTag(tagType, {
					id: tag.id,
					value: pair.no
				});
				const totalId = tag.id === "trackNumber" ? "trackTotal" : tag.id === "discNumber" ? "discTotal" : "movementTotal";
				if (pair.of !== null && (this.common[totalId] === void 0 || TagPriority[tagType] < this.commonOrigin[totalId])) this.setGenericTag(tagType, {
					id: totalId,
					value: pair.of
				});
				return;
			}
			case "year": {
				const priority = TagPriority[tagType];
				if (!this.yearTag || priority <= this.yearTag.priority) this.yearTag = {
					priority,
					value: Number.parseInt(tag.value, 10)
				};
				this.updateYear();
				return;
			}
			case "bpm":
			case "originalYear":
				tag.value = Number.parseInt(tag.value, 10);
				break;
			case "date":
				this.setGenericTag(tagType, tag);
				this.updateYear();
				return;
			case "recordingDate":
				if (tagType === "exif") {
					const date = parseOriginationDate(String(tag.value));
					if (date === void 0) return;
					tag.value = date;
				}
				break;
			case "tvSeason":
			case "tvEpisode":
			case "hdVideo":
			case "stik":
			case "playCounter":
			case "discogsLabelId":
			case "discogsReleaseId":
			case "discogsMasterReleaseId":
			case "discogsArtistId":
			case "discogsVotes":
				tag.value = typeof tag.value === "string" ? Number.parseInt(tag.value, 10) : tag.value;
				break;
			case "averageLevel":
			case "peakLevel": {
				const value = typeof tag.value === "string" && tag.value.trim() ? Number(tag.value) : tag.value;
				if (typeof value !== "number" || !Number.isFinite(value)) return;
				tag.value = value;
				break;
			}
			case "discogsRating":
				tag.value = typeof tag.value === "string" ? Number.parseFloat(tag.value) : tag.value;
				break;
			case "replayGainTrackGain":
			case "replayGainTrackPeak":
			case "replayGainAlbumGain":
			case "replayGainAlbumPeak": {
				const ratio = toRatio(tag.value);
				if (!ratio) {
					this.addWarning(`Invalid ReplayGain value for ${tagType}.${tag.id}`);
					return;
				}
				tag.value = ratio;
				break;
			}
			case "replayGainAlbumRange":
			case "replayGainTrackRange":
			case "replayGainReferenceLoudness": {
				const unit = tag.id === "replayGainReferenceLoudness" ? "dB" : "(?:dB|LU)";
				const match = typeof tag.value === "string" ? tag.value.trim().match(new RegExp(`^([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?)\\s*(?:${unit})?$`, "i")) : null;
				const value = typeof tag.value === "number" ? tag.value : match ? Number(match[1]) : NaN;
				if (!Number.isFinite(value) || tag.id !== "replayGainReferenceLoudness" && value < 0) {
					this.addWarning(`Invalid ReplayGain value for ${tagType}.${tag.id}`);
					return;
				}
				tag.value = value;
				break;
			}
			case "replayGainAlbumMinMax":
			case "replayGainTrackMinMax":
				tag.value = tag.value.split(",", 2).map((v) => Number.parseInt(v, 10));
				break;
			case "replayGainUndo": {
				const [left, right, wrap] = tag.value.split(",", 3);
				tag.value = {
					leftChannel: Number.parseInt(left, 10),
					rightChannel: Number.parseInt(right, 10),
					...wrap?.trim().toUpperCase() === "W" ? { wrap: true } : {}
				};
				break;
			}
			case "rating": {
				if (typeof tag.value !== "object" || tag.value === null) return;
				const { rating } = tag.value;
				if (rating !== void 0 && !(Number.isFinite(rating) && rating >= 0 && rating <= 1)) return;
				break;
			}
			case "gapless":
			case "compilation":
			case "podcast":
			case "showMovement":
				tag.value = tag.value === "1" || tag.value === 1 || tag.value === true;
				break;
			case "isrcs": {
				const commonTag = this.common[tag.id];
				if (commonTag && commonTag.indexOf(tag.value) !== -1) return;
				break;
			}
			case "comments":
				if (typeof tag.value === "string") tag.value = { text: tag.value };
				if (tag.value.descriptor === "iTunes_CDDB_1") this.setGenericTag(tagType, {
					id: "itunesCddb1",
					value: tag.value.text ?? ""
				});
				if (tag.value.descriptor === "iTunPGAP") {
					this.setGenericTag(tagType, {
						id: "gapless",
						value: tag.value.text === "1"
					});
					return;
				}
				break;
			case "lyrics": if (typeof tag.value === "string") {
				tag.value = parseLyrics(tag.value, getMaxMetadataEntries(this.opts ?? {}), getMaxMemoryAllocation(this.opts ?? {}));
				this.reserveLyricLines(tag.value);
			} else if (tag.value && typeof tag.value === "object" && !Array.isArray(tag.value)) {
				const lyrics = tag.value;
				if (lyrics.syncText === void 0 && typeof lyrics.text === "string" && isLrc(lyrics.text)) {
					tag.value = {
						...lyrics,
						...parseLrc(lyrics.text, getMaxMetadataEntries(this.opts ?? {}), getMaxMemoryAllocation(this.opts ?? {}))
					};
					this.reserveLyricLines(tag.value);
				} else tag.value = normalizeLyricsTag(lyrics);
			}
		}
		if (tag.value !== null) this.setGenericTag(tagType, tag);
	}
	/**
	* Convert native tags to common tags
	* @returns {IAudioMetadata} Native + common tags
	*/
	toCommonMetadata() {
		return {
			format: this.format,
			native: this.native,
			get nativeTyped() {
				return toNativeTyped(this.native);
			},
			quality: this.quality,
			common: this.common
		};
	}
	/**
	* Handle singular artist tags (artist, albumartist) and cross-populate to plural form
	*/
	handleSingularArtistTag(tagType, tag, singularId, pluralId) {
		const previousPriority = this.commonOrigin[singularId];
		const priority = TagPriority[tagType];
		if (previousPriority === priority) {
			const first = this.common[singularId];
			if (!this.common[pluralId] && typeof first === "string") this.setGenericTag("artificial", {
				id: pluralId,
				value: first
			});
			this.mapCommon("artificial", {
				id: pluralId,
				value: tag.value
			});
			return;
		}
		if (priority < previousPriority && this.commonOrigin[pluralId] === TagPriority.artificial) {
			delete this.common[pluralId];
			delete this.commonOrigin[pluralId];
		}
		this.setGenericTag(tagType, tag);
	}
	/**
	* Handle plural artist tags (artists, albumartists) and cross-populate to singular form
	*/
	handlePluralArtistTag(tagType, tag, singularId, pluralId) {
		if (!this.common[singularId] || this.commonOrigin[singularId] === TagPriority.artificial) {
			if (!this.common[pluralId] || this.common[pluralId].indexOf(tag.value) === -1) {
				const value = joinArtists((this.common[pluralId] || []).concat([tag.value]));
				this.setGenericTag("artificial", {
					id: singularId,
					value
				});
			}
		}
		this.setGenericTag(tagType, tag);
	}
	/**
	* Fix some common issues with picture object
	* @param picture Picture
	*/
	postFixPicture(picture) {
		if (picture.data && picture.data.length > 0) {
			if (!picture.format) {
				const mimeType = detectImageType(picture.data);
				if (mimeType) picture.format = mimeType;
				else return null;
			}
			picture.format = picture.format.toLocaleLowerCase();
			switch (picture.format) {
				case "image/jpg": picture.format = "image/jpeg";
			}
			return picture;
		}
		this.addWarning("Empty picture tag found");
		return null;
	}
	/**
	* Convert native tag to common tags
	*/
	toCommon(tagType, tagId, value) {
		if ((tagType === "ID3v2.2" && tagId === "IPL" || tagType === "ID3v2.3" && tagId === "IPLS" || tagType === "ID3v2.4" && (tagId === "TIPL" || tagId === "TMCL")) && value !== null && typeof value === "object") {
			for (const [role, people] of Object.entries(value)) if (Array.isArray(people)) {
				for (const person of people) if (typeof person === "string" && person.length > 0) {
					const credit = this.tagMapper.mapTag(tagType, {
						id: `${tagId}:${role}`,
						value: person
					}, this);
					if (credit) this.mapCommon(tagType, credit);
					else if (tagId !== "TIPL") this.mapCommon(tagType, {
						id: "performer:instrument",
						value: role && role.toLowerCase() !== "performer" ? `${person} (${role})` : person
					});
				}
			}
			return;
		}
		if (tagType === "vorbis" && this.vorbisMovement.add(tagId, String(value))) {
			const movement = this.vorbisMovement.value;
			if (movement.name !== void 0) this.mapCommon(tagType, {
				id: "movement",
				value: movement.name
			});
			if (movement.index.of === null) delete this.common.movementTotal;
			else this.mapCommon(tagType, {
				id: "movementTotal",
				value: String(movement.index.of)
			});
			this.mapCommon(tagType, {
				id: "movementNumber",
				value: String(movement.index.no ?? "")
			});
			return;
		}
		const tag = {
			id: tagId,
			value
		};
		const genericTag = this.tagMapper.mapTag(tagType, tag, this);
		if (genericTag) {
			if (Array.isArray(genericTag.value)) for (const value of genericTag.value) this.mapCommon(tagType, {
				id: genericTag.id,
				value
			});
			else this.mapCommon(tagType, genericTag);
		}
	}
	/**
	* Set generic tag
	*/
	setGenericTag(tagType, tag) {
		const prio0 = this.commonOrigin[tag.id] || 1e3;
		const prio1 = TagPriority[tagType];
		if (isSingleton(tag.id)) {
			if (prio1 <= prio0) {
				this.common[tag.id] = tag.value;
				this.commonOrigin[tag.id] = prio1;
			} else return;
		} else if (prio1 === prio0) {
			if (!isUnique(tag.id) || this.common[tag.id].indexOf(tag.value) === -1) this.common[tag.id].push(tag.value);
			else return;
		} else if (prio1 < prio0) {
			this.common[tag.id] = [tag.value];
			this.commonOrigin[tag.id] = prio1;
		} else return;
		this.notifyCommonTag(tag);
	}
	/**
	* common.year is derived from the selected tags, in whichever order they arrive:
	* the year of common.date, or else the selected year tag.
	*/
	updateYear() {
		const dateYear = Number.parseInt(this.common.date?.substring(0, 4) ?? "", 10);
		const year = Number.isNaN(dateYear) ? this.yearTag?.value : dateYear;
		if (Object.is(year, this.common.year)) return;
		if (year === void 0) delete this.common.year;
		else {
			this.common.year = year;
			this.notifyCommonTag({
				id: "year",
				value: year
			});
		}
	}
	notifyCommonTag(tag) {
		if (this.opts?.observer) this.opts.observer({
			metadata: this,
			tag: {
				type: "common",
				id: tag.id,
				value: tag.value
			}
		});
	}
};
function joinArtists(artists) {
	if (artists.length > 2) return `${artists.slice(0, artists.length - 1).join(", ")} & ${artists[artists.length - 1]}`;
	return artists.join(" & ");
}
// node_modules/music-metadata/lib/dsdiff/DsdiffLoader.js
var dsdiffParser;
var dsdiffParserLoader = {
	parserType: "dsdiff",
	extensions: [".dff"],
	mimeTypes: [
		"audio/dsf",
		"audio/dsd",
		"audio/dff"
	],
	async load() {
		dsdiffParser ??= (await Promise.resolve().then(() => require("./DsdiffParser-CAhhwURv.js"))).DsdiffParser;
		return dsdiffParser;
	}
};
// node_modules/music-metadata/lib/dsf/DsfLoader.js
var dsfParser;
var dsfParserLoader = {
	parserType: "dsf",
	extensions: [".dsf"],
	mimeTypes: ["audio/dsf"],
	async load() {
		dsfParser ??= (await Promise.resolve().then(() => require("./DsfParser-AIHglu5g.js"))).DsfParser;
		return dsfParser;
	}
};
// node_modules/music-metadata/lib/flac/FlacLoader.js
var flacParser;
var flacParserLoader = {
	parserType: "flac",
	extensions: [".flac"],
	mimeTypes: ["audio/flac"],
	async load() {
		flacParser ??= (await Promise.resolve().then(() => require("./FlacParser-BHOUSXP0.js"))).FlacParser;
		return flacParser;
	}
};
// node_modules/music-metadata/lib/id3v2/ID3v2Loader.js
var id3v2Parser;
var id3v2TagLoader = {
	parserType: "id3v2",
	leadingHeader: true,
	extensions: [],
	mimeTypes: [],
	async load() {
		id3v2Parser ??= (await Promise.resolve().then(() => require("./ID3v2Parser-CMTZoU5F.js"))).ID3v2Parser;
		return id3v2Parser;
	}
};
async function parseID3v2(metadata, tokenizer, options) {
	await new (await (id3v2TagLoader.load()))(metadata, tokenizer, options).parse();
}
// node_modules/music-metadata/lib/matroska/MatroskaLoader.js
var matroskaParser;
var matroskaParserLoader = {
	parserType: "matroska",
	extensions: [
		".mka",
		".mkv",
		".mk3d",
		".mks",
		".webm"
	],
	mimeTypes: [
		"audio/matroska",
		"video/matroska",
		"audio/webm",
		"video/webm"
	],
	async load() {
		matroskaParser ??= (await Promise.resolve().then(() => require("./MatroskaParser-DaZ-cwqy.js"))).MatroskaParser;
		return matroskaParser;
	}
};
// node_modules/music-metadata/lib/mp4/Mp4Loader.js
var mp4Parser;
var mp4ParserLoader = {
	parserType: "mp4",
	extensions: [
		".mp4",
		".m4a",
		".m4b",
		".m4pa",
		".m4v",
		".m4r",
		".3gp",
		".mov",
		".movie",
		".qt"
	],
	mimeTypes: [
		"audio/mp4",
		"audio/m4a",
		"video/m4v",
		"video/mp4",
		"video/quicktime"
	],
	async load() {
		mp4Parser ??= (await Promise.resolve().then(() => require("./MP4Parser-DusTp8Jv.js"))).MP4Parser;
		return mp4Parser;
	}
};
// node_modules/music-metadata/lib/mpeg/MpegLoader.js
var mpegParser;
var mpegParserLoader = {
	parserType: "mpeg",
	extensions: [
		".mp1",
		".mp2",
		".mp3",
		".m2a",
		".aac",
		".aacp"
	],
	mimeTypes: [
		"audio/mpeg",
		"audio/mp3",
		"audio/aac",
		"audio/aacs",
		"audio/aacp"
	],
	async load() {
		mpegParser ??= (await Promise.resolve().then(() => require("./MpegParser-sIO11fo1.js"))).MpegParser;
		return mpegParser;
	}
};
// node_modules/music-metadata/lib/musepack/MusepackLoader.js
var musepackParser;
var musepackParserLoader = {
	parserType: "musepack",
	extensions: [".mpc"],
	mimeTypes: ["audio/musepack"],
	async load() {
		musepackParser ??= (await Promise.resolve().then(() => require("./MusepackParser-CJRLKOXt.js"))).MusepackParser;
		return musepackParser;
	}
};
// node_modules/music-metadata/lib/ogg/OggLoader.js
var oggParser;
var oggParserLoader = {
	parserType: "ogg",
	extensions: [
		".ogg",
		".ogv",
		".oga",
		".ogm",
		".ogx",
		".opus",
		".spx"
	],
	mimeTypes: [
		"application/ogg",
		"audio/ogg",
		"audio/opus",
		"audio/speex",
		"video/ogg"
	],
	async load() {
		oggParser ??= (await Promise.resolve().then(() => require("./OggParser-kn-PWale.js"))).OggParser;
		return oggParser;
	}
};
// node_modules/music-metadata/lib/wav/WaveLoader.js
var waveParser;
var riffParserLoader = {
	parserType: "riff",
	extensions: [
		".wav",
		".wave",
		".bwf",
		".avi"
	],
	mimeTypes: [
		"audio/vnd.wave",
		"audio/wav",
		"audio/wave",
		"video/vnd.avi",
		"video/avi",
		"video/msvideo"
	],
	async load() {
		waveParser ??= (await Promise.resolve().then(() => require("./WaveParser-BtpC2Wtl.js"))).WaveParser;
		return waveParser;
	}
};
// node_modules/music-metadata/lib/wavpack/WavPackLoader.js
var wavPackParser;
var wavpackParserLoader = {
	parserType: "wavpack",
	extensions: [".wv", ".wvp"],
	mimeTypes: ["audio/wavpack"],
	async load() {
		wavPackParser ??= (await Promise.resolve().then(() => require("./WavPackParser-D2XFmQ1j.js"))).WavPackParser;
		return wavPackParser;
	}
};
// node_modules/music-metadata/lib/ParserFactory.js
/** A token of RFC 9110, section 5.6.2 */
var token = "[!#$%&'*+.^_`|~0-9A-Za-z-]+";
var parameterRegex = new RegExp(`^[ \\t]*;[ \\t]*(?:(${token})=(${token}|"(?:[\\t !#-\\[\\]-~\\x80-\\xff]|\\\\[\\t -~\\x80-\\xff])*"))?`);
/**
* Parse an HTTP Content-Type header value (RFC 9110, section 8.3)
* @param contentType e.g. `text/html; charset="utf-8"`
* @throws TypeError for an invalid value
*/
function parseHttpContentType(contentType) {
	const separator = contentType.indexOf(";");
	const mime = parse((separator < 0 ? contentType : contentType.slice(0, separator)).trim());
	const parameters = Object.create(null);
	let rest = separator < 0 ? "" : contentType.slice(separator).trimEnd();
	while (rest.length > 0) {
		const match = parameterRegex.exec(rest);
		if (!match) throw new TypeError("invalid parameter format");
		const [, name, value] = match;
		if (name !== void 0) parameters[name.toLowerCase()] = value.startsWith("\"") ? value.slice(1, -1).replace(/\\(.)/g, "$1") : value;
		rest = rest.slice(match[0].length);
	}
	return {
		type: mime.type,
		subtype: mime.subtype,
		suffix: mime.suffix,
		parameters
	};
}
var ParserFactory = class {
	parsers = [];
	constructor() {
		[
			id3v2TagLoader,
			apeTagLoader,
			flacParserLoader,
			mpegParserLoader,
			apeParserLoader,
			mp4ParserLoader,
			matroskaParserLoader,
			riffParserLoader,
			oggParserLoader,
			asfParserLoader,
			aiffParserLoader,
			wavpackParserLoader,
			musepackParserLoader,
			dsfParserLoader,
			dsdiffParserLoader,
			cafParserLoader,
			amrParserLoader
		].forEach((parser) => {
			this.registerParser(parser);
		});
	}
	registerParser(parser) {
		this.parsers.push(parser);
	}
	async parse(tokenizer, options = {}) {
		const { signal } = options;
		if (!signal) return this.parseMetadata(tokenizer, options);
		signal.throwIfAborted();
		const onAbort = () => {
			tokenizer.abort().catch(() => void 0);
		};
		signal.addEventListener("abort", onAbort, { once: true });
		try {
			return await this.parseMetadata(tokenizer, options);
		} finally {
			signal.removeEventListener("abort", onAbort);
			signal.throwIfAborted();
		}
	}
	async parseMetadata(tokenizer, options) {
		const opts = { ...options };
		const maxBufferSize = getMaxMemoryAllocation(opts);
		getMaxMetadataEntries(opts);
		getMaxChapterCount(opts);
		getMaxWarnings(opts);
		const metadata = new MetadataCollector(opts);
		let parsedHeader = false;
		let parsedId3 = false;
		let id3v2Parser;
		const addId3v2Tags = async () => {
			await id3v2Parser?.addTags();
			id3v2Parser = void 0;
		};
		let detected = await detectMediaType(tokenizer, maxBufferSize);
		while (true) {
			if (!detected && parsedHeader) break;
			const loader = detected?.type ? this.findLoaderForParserType(detected.type) : this.findFallbackLoader(tokenizer, detected?.fallbackType ?? (parsedId3 ? "mpeg" : void 0));
			if (!loader) throw new CouldNotDetermineFileTypeError("Failed to determine audio format");
			if (loader.parserType === "id3v2") {
				id3v2Parser ??= new (await (id3v2TagLoader.load()))(metadata, tokenizer, opts);
				try {
					await id3v2Parser.readTag();
				} catch (error) {
					if (error instanceof EndOfStreamError) break;
					throw error;
				}
			} else {
				await addId3v2Tags();
				await new (await (loader.load()))(metadata, tokenizer, opts).parse();
			}
			if (!loader.leadingHeader) break;
			parsedHeader = true;
			detected = await detectMediaType(tokenizer, maxBufferSize);
			if (loader.parserType === "id3v2") {
				parsedId3 = true;
				if (detected && !detected.type) {
					const position = tokenizer.position;
					await skipPostId3Zeros(tokenizer);
					if (tokenizer.position !== position) detected = await detectMediaType(tokenizer, maxBufferSize);
				}
			}
		}
		await addId3v2Tags();
		if (metadata.format.trackInfo.length === 0 && metadata.format.hasAudio === true) metadata.addStreamInfo(createAudioTrackInfo(metadata.format));
		if (metadata.format.trackInfo) {
			if (metadata.format.hasAudio === void 0) metadata.setFormat("hasAudio", !!metadata.format.trackInfo.find((track) => track.type === TrackType.audio));
			if (metadata.format.hasVideo === void 0) metadata.setFormat("hasVideo", !!metadata.format.trackInfo.find((track) => track.type === TrackType.video));
		}
		finalizeContainerInfo(metadata, tokenizer.fileInfo.size);
		return metadata.toCommonMetadata();
	}
	findFallbackLoader(tokenizer, fallbackType) {
		const { mimeType, path } = tokenizer.fileInfo;
		const hint = mimeType && this.findLoaderForContentType(mimeType) || this.findLoaderForExtension(path);
		if (hint) return hint;
		return fallbackType && this.findLoaderForParserType(fallbackType);
	}
	findLoaderForParserType(type) {
		const parserType = type === "adts" ? "mpeg" : type;
		return this.parsers.find((loader) => loader.parserType === parserType);
	}
	/**
	* @param filePath - Path, filename or extension to audio file
	* @return Parser submodule name
	*/
	findLoaderForExtension(filePath) {
		if (!filePath) return;
		const extension = (getExtension(filePath) || `.${filePath}`).toLowerCase();
		return this.parsers.find((parser) => parser.extensions.includes(extension));
	}
	findLoaderForContentType(httpContentType) {
		let mime;
		if (!httpContentType) return;
		try {
			mime = parseHttpContentType(httpContentType);
		} catch (_err) {
			return;
		}
		const subType = mime.subtype.replace(/^x-/, "");
		const mediaType = `${mime.type}/${subType}${mime.suffix ? `+${mime.suffix}` : ""}`;
		return this.parsers.find((parser) => parser.mimeTypes.includes(mediaType));
	}
	getSupportedMimeTypes() {
		const mimeTypeSet = /* @__PURE__ */ new Set();
		this.parsers.forEach((loader) => {
			loader.mimeTypes.forEach((mimeType) => {
				mimeTypeSet.add(mimeType);
				mimeTypeSet.add(mimeType.replace("/", "/x-"));
			});
		});
		return Array.from(mimeTypeSet);
	}
};
function getExtension(fname) {
	const i = fname.lastIndexOf(".");
	return i === -1 ? "" : fname.substring(i);
}
// node_modules/music-metadata/lib/common/FileReadAhead.js
var maxWindowSize = 16384;
var tailLength = 4096;
/**
* Share local file reads across signature detection, tag parsing and the audio parser.
* Reads the head and the tail of the file in parallel, and along with the first large consuming read,
* such as a leading tag, the window following it. Independent local file reads overlap their latencies.
* Close it before closing the file.
*/
var FileReadAhead = class extends ReadAheadTokenizer {
	prefetchSize;
	prefetchAfterLargeRead = true;
	constructor(file, maxBufferSize) {
		const windowSize = Math.min(maxWindowSize, maxBufferSize);
		super(file, {
			maxBufferSize,
			windowSize
		});
		this.prefetchSize = windowSize;
		const tail = Math.min(tailLength, windowSize, this.fileInfo.size);
		this.prefetch(0, windowSize);
		this.prefetch(this.fileInfo.size - tail, tail);
	}
	async readBuffer(buffer, options) {
		const length = options?.length ?? buffer.length;
		if (this.prefetchAfterLargeRead && length >= this.prefetchSize) {
			this.prefetchAfterLargeRead = false;
			this.prefetch((options?.position ?? this.position) + length, this.prefetchSize);
		}
		return super.readBuffer(buffer, options);
	}
};
// node_modules/music-metadata/lib/parseFile.js
/**
* Parse audio from Node file
* Requires a regular file; symlinks to regular files are supported.
* @param filePath - Media file to read meta-data from
* @param options - Parsing options
* @returns Metadata
* @throws {NotRegularFileError} If the opened filesystem object is not a regular file.
*/
async function parseFile(filePath, options = {}) {
	options.signal?.throwIfAborted();
	const maxBufferSize = getMaxMemoryAllocation(options);
	const fileTokenizer = await fromFile(filePath, {
		maxBufferSize,
		regularFileOnly: true
	});
	const parserFactory = new ParserFactory();
	let readAhead;
	try {
		if (/\.mp3$/i.test(filePath)) readAhead = new FileReadAhead(fileTokenizer, maxBufferSize);
		return await parserFactory.parse(readAhead ?? fileTokenizer, options);
	} catch (error) {
		if (error instanceof CouldNotDetermineFileTypeError || error instanceof UnsupportedFileTypeError) error.message += `: ${filePath}`;
		throw error;
	} finally {
		await readAhead?.close();
		await fileTokenizer.close();
	}
}
// src/main/db.ts
var _db = null;
function createDb() {
	const userData = electron.app.getPath("userData");
	(0, fs.mkdirSync)((0, path.join)(userData, "data"), { recursive: true });
	const instance = new better_sqlite3.default((0, path.join)(userData, "data", "library.db"));
	instance.pragma("journal_mode = WAL");
	instance.pragma("foreign_keys = ON");
	instance.exec(`
    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      title TEXT, artist TEXT, album TEXT,
      duration_ms INTEGER, bitrate INTEGER,
      cover_path TEXT,
      file_size INTEGER, mtime INTEGER,
      added_at INTEGER,
      play_count INTEGER DEFAULT 0,
      rating INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
    CREATE INDEX IF NOT EXISTS idx_tracks_album  ON tracks(album);
    CREATE INDEX IF NOT EXISTS idx_tracks_mtime  ON tracks(mtime);

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'manual',
      rules_json TEXT,
      created_at INTEGER, updated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS playlist_items (
      playlist_id INTEGER NOT NULL,
      track_id    INTEGER NOT NULL,
      position    INTEGER NOT NULL,
      added_at    INTEGER,
      PRIMARY KEY (playlist_id, track_id),
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (track_id)    REFERENCES tracks(id)    ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_items_pos ON playlist_items(playlist_id, position);

    CREATE TABLE IF NOT EXISTS lyrics_cache (
      track_id   INTEGER PRIMARY KEY,
      source     TEXT,
      lrc        TEXT,
      fetched_at INTEGER,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    );
  `);
	return instance;
}
function getDb() {
	if (!_db) _db = createDb();
	return _db;
}
/**
* 兼容原有 `import { db } from './db'` 的用法。
* 首次真正访问 db 上的属性/方法时才创建数据库连接。
*/
var db = new Proxy({}, {
	get(_target, prop) {
		const real = getDb();
		const value = Reflect.get(real, prop, real);
		return typeof value === "function" ? value.bind(real) : value;
	},
	set(_target, prop, value) {
		const real = getDb();
		return Reflect.set(real, prop, value, real);
	}
});
// src/main/scanner.ts
var AUDIO_EXTS = /* @__PURE__ */ new Set([
	".mp3",
	".flac",
	".wav",
	".m4a",
	".ogg"
]);
async function walk(dir) {
	const out = [];
	const entries = await (0, fs_promises.readdir)(dir, { withFileTypes: true });
	for (const e of entries) {
		const full = (0, path.join)(dir, e.name);
		if (e.isDirectory()) out.push(...await walk(full));
		else if (AUDIO_EXTS.has((0, path.extname)(e.name).toLowerCase())) out.push(full);
	}
	return out;
}
async function mapLimit(arr, limit, fn) {
	const results = new Array(arr.length);
	let i = 0;
	const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
		while (i < arr.length) {
			const idx = i++;
			results[idx] = await fn(arr[idx]);
		}
	});
	await Promise.all(workers);
	return results;
}
async function scanDirectory(dir) {
	const files = await walk(dir);
	let skipped = 0;
	const valid = (await mapLimit(files, 8, async (file) => {
		const st = await (0, fs_promises.stat)(file);
		const cached = db.prepare("SELECT mtime, file_size FROM tracks WHERE path=?").get(file);
		if (cached && cached.mtime === st.mtimeMs && cached.file_size === st.size) {
			skipped++;
			return null;
		}
		try {
			const meta = await parseFile(file);
			const c = meta.common;
			return {
				path: file,
				filename: file.split(/[\\/]/).pop(),
				title: c.title || file.replace(/\.[^.]+$/, "").split(/[\\/]/).pop(),
				artist: c.artist || null,
				album: c.album || null,
				duration_ms: meta.format.duration ? Math.round(meta.format.duration * 1e3) : null,
				bitrate: meta.format.bitrate || null,
				cover_path: null,
				file_size: st.size,
				mtime: st.mtimeMs,
				added_at: Date.now()
			};
		} catch {
			skipped++;
			return null;
		}
	})).filter(Boolean);
	const upsert = db.prepare(`
    INSERT INTO tracks (path, filename, title, artist, album, duration_ms, bitrate, cover_path, file_size, mtime, added_at)
    VALUES (@path, @filename, @title, @artist, @album, @duration_ms, @bitrate, @cover_path, @file_size, @mtime, @added_at)
    ON CONFLICT(path) DO UPDATE SET
      title=excluded.title, artist=excluded.artist, album=excluded.album,
      duration_ms=excluded.duration_ms, bitrate=excluded.bitrate,
      file_size=excluded.file_size, mtime=excluded.mtime
  `);
	db.transaction((items) => {
		for (const r of items) upsert.run(r);
	})(valid);
	return {
		added: valid.length,
		skipped
	};
}
function registerLibraryIpc() {
	electron.ipcMain.handle("library:pickAndScan", async () => {
		const r = await electron.dialog.showOpenDialog({ properties: ["openDirectory"] });
		if (r.canceled || !r.filePaths[0]) return null;
		return scanDirectory(r.filePaths[0]);
	});
	electron.ipcMain.handle("library:query", (_e, q) => {
		if (!q?.trim()) return db.prepare("SELECT * FROM tracks ORDER BY added_at DESC LIMIT 2000").all();
		const like = `%${q.trim()}%`;
		return db.prepare(`
      SELECT * FROM tracks
      WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? OR filename LIKE ?
      ORDER BY added_at DESC LIMIT 2000
    `).all(like, like, like, like);
	});
}
// src/main/playlist.ts
function registerPlaylistIpc() {
	electron.ipcMain.handle("playlist:list", () => db.prepare("SELECT * FROM playlists ORDER BY created_at").all());
	electron.ipcMain.handle("playlist:create", (_e, name) => {
		const now = Date.now();
		const info = db.prepare("INSERT INTO playlists (name, created_at, updated_at) VALUES (?, ?, ?)").run(name, now, now);
		return db.prepare("SELECT * FROM playlists WHERE id=?").get(info.lastInsertRowid);
	});
	electron.ipcMain.handle("playlist:remove", (_e, id) => {
		db.prepare("DELETE FROM playlists WHERE id=?").run(id);
	});
	electron.ipcMain.handle("playlist:tracks", (_e, id) => db.prepare(`SELECT t.* FROM playlist_items pi
                JOIN tracks t ON t.id = pi.track_id
                WHERE pi.playlist_id = ?
                ORDER BY pi.position`).all(id));
	electron.ipcMain.handle("playlist:addTracks", (_e, id, trackIds) => {
		const maxPos = db.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id=?").get(id).m;
		const ins = db.prepare("INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)");
		db.transaction(() => {
			trackIds.forEach((tid, i) => ins.run(id, tid, maxPos + 1 + i, Date.now()));
		})();
	});
	electron.ipcMain.handle("playlist:removeTrack", (_e, id, trackId) => {
		db.prepare("DELETE FROM playlist_items WHERE playlist_id=? AND track_id=?").run(id, trackId);
	});
	electron.ipcMain.handle("playlist:reorder", (_e, id, orderedIds) => {
		const upd = db.prepare("UPDATE playlist_items SET position=? WHERE playlist_id=? AND track_id=?");
		db.transaction(() => {
			orderedIds.forEach((tid, i) => upd.run(i, id, tid));
		})();
	});
	electron.ipcMain.handle("playlist:exportM3u", async (_e, id) => {
		const r = await electron.dialog.showSaveDialog({
			defaultPath: "playlist.m3u8",
			filters: [{
				name: "M3U",
				extensions: ["m3u8", "m3u"]
			}]
		});
		if (r.canceled || !r.filePath) return null;
		const rows = db.prepare(`
      SELECT t.path, t.duration_ms, t.artist, t.title
      FROM playlist_items pi JOIN tracks t ON t.id = pi.track_id
      WHERE pi.playlist_id = ? ORDER BY pi.position
    `).all(id);
		const lines = ["#EXTM3U"];
		for (const t of rows) {
			lines.push(`#EXTINF:${Math.round((t.duration_ms || 0) / 1e3)},${t.artist || ""} - ${t.title || ""}`);
			lines.push(t.path);
		}
		await (0, fs_promises.writeFile)(r.filePath, lines.join("\n"), "utf8");
		return r.filePath;
	});
	electron.ipcMain.handle("playlist:importM3u", async () => {
		const r = await electron.dialog.showOpenDialog({
			properties: ["openFile"],
			filters: [{
				name: "M3U",
				extensions: ["m3u8", "m3u"]
			}]
		});
		if (r.canceled || !r.filePaths[0]) return null;
		const paths = (await (0, fs_promises.readFile)(r.filePaths[0], "utf8")).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
		const name = r.filePaths[0].split(/[\\/]/).pop().replace(/\.m3u8?$/i, "");
		const now = Date.now();
		const plId = db.prepare("INSERT INTO playlists (name, created_at, updated_at) VALUES (?, ?, ?)").run(name, now, now).lastInsertRowid;
		const findTrack = db.prepare("SELECT id FROM tracks WHERE path=?");
		const insItem = db.prepare("INSERT OR IGNORE INTO playlist_items (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)");
		let pos = 0, imported = 0;
		db.transaction(() => {
			for (const p of paths) {
				const t = findTrack.get(p);
				if (t) {
					insItem.run(plId, t.id, pos++, Date.now());
					imported++;
				}
			}
		})();
		return {
			playlistId: plId,
			imported
		};
	});
}
// src/main/config.ts
var DEFAULT = {
	fontSize: 30,
	color: "#ffffff",
	nextColor: "rgba(255,255,255,0.55)",
	opacity: 1,
	hasBg: true,
	bgBlur: 18,
	bgOpacity: .55,
	glow: true,
	animation: "fade",
	desktopLyricsOpen: false,
	lineProgress: true
};
var cfg = null;
var file = () => (0, path.join)(electron.app.getPath("userData"), "lyrics-config.json");
function getLyricsConfig() {
	if (cfg) return cfg;
	try {
		cfg = (0, fs.existsSync)(file()) ? {
			...DEFAULT,
			...JSON.parse((0, fs.readFileSync)(file(), "utf-8"))
		} : { ...DEFAULT };
	} catch {
		cfg = { ...DEFAULT };
	}
	return cfg;
}
function setLyricsConfig(patch) {
	cfg = {
		...getLyricsConfig(),
		...patch
	};
	try {
		(0, fs.writeFileSync)(file(), JSON.stringify(cfg, null, 2));
	} catch {}
	return cfg;
}
// src/main/windows.ts
var mainWin = null;
var lyricsWin = null;
var lyricsLocked = true;
var isDev = !!process.env["ELECTRON_RENDERER_URL"];
var getLyricsWindow = () => lyricsWin;
function sendLyricsState(open) {
	if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("desktopLyrics:state", open);
}
function createMainWindow() {
	mainWin = new electron.BrowserWindow({
		width: 1100,
		height: 720,
		backgroundColor: "#111",
		webPreferences: {
			preload: (0, path.join)(__dirname, "../preload/index.js"),
			sandbox: false
		}
	});
	mainWin.webContents.once("did-finish-load", () => {
		if (getLyricsConfig().desktopLyricsOpen && !lyricsWin) createLyricsWindow();
	});
	if (isDev) mainWin.loadURL(process.env["ELECTRON_RENDERER_URL"]);
	else mainWin.loadFile((0, path.join)(__dirname, "../renderer/index.html"));
	mainWin.on("closed", () => {
		lyricsWin?.close();
		lyricsWin = null;
		mainWin = null;
	});
	return mainWin;
}
function createLyricsWindow() {
	const { width } = electron.screen.getPrimaryDisplay().workAreaSize;
	const w = 900;
	lyricsWin = new electron.BrowserWindow({
		width: w,
		height: 200,
		x: Math.round((width - w) / 2),
		y: 40,
		transparent: true,
		frame: false,
		alwaysOnTop: true,
		skipTaskbar: true,
		resizable: false,
		hasShadow: false,
		backgroundColor: "#00000000",
		webPreferences: {
			preload: (0, path.join)(__dirname, "../preload/index.js"),
			sandbox: false
		}
	});
	lyricsWin.setAlwaysOnTop(true, "screen-saver");
	lyricsWin.setIgnoreMouseEvents(lyricsLocked, { forward: true });
	if (isDev) lyricsWin.loadURL(process.env["ELECTRON_RENDERER_URL"] + "/lyrics.html");
	else lyricsWin.loadFile((0, path.join)(__dirname, "../renderer/lyrics.html"));
	lyricsWin.webContents.on("did-finish-load", () => {
		mainWin?.webContents.send("lyrics:window-ready");
	});
	lyricsWin.on("closed", () => {
		lyricsWin = null;
		sendLyricsState(false);
	});
	sendLyricsState(true);
	return lyricsWin;
}
function toggleLyricsWindow(show) {
	const shouldShow = show ?? !lyricsWin;
	if (shouldShow && !lyricsWin) {
		createLyricsWindow();
		setLyricsConfig({ desktopLyricsOpen: true });
	}
	if (!shouldShow && lyricsWin) {
		lyricsWin.close();
		lyricsWin = null;
		setLyricsConfig({ desktopLyricsOpen: false });
	}
	return !!lyricsWin;
}
function setLyricsLocked(locked) {
	lyricsLocked = locked;
	lyricsWin?.setIgnoreMouseEvents(locked, { forward: true });
}
function registerWindowIpc() {
	electron.ipcMain.handle("window:toggleLyrics", (_e, show) => toggleLyricsWindow(show));
	electron.ipcMain.handle("window:setLyricsLocked", (_e, locked) => setLyricsLocked(locked));
	electron.ipcMain.handle("window:isLyricsOpen", () => !!lyricsWin);
}
// src/main/lyrics.ts
function saveCache(trackId, source, lrc) {
	db.prepare(`INSERT INTO lyrics_cache (track_id, source, lrc, fetched_at) VALUES (?,?,?,?)
    ON CONFLICT(track_id) DO UPDATE SET source=excluded.source, lrc=excluded.lrc, fetched_at=excluded.fetched_at`).run(trackId, source, lrc, Date.now());
}
async function fetchFromLrclib(title, artist, durSec) {
	const headers = { "User-Agent": "MinimalPlayer/1.0.0 (local)" };
	try {
		const p = new URLSearchParams({ track_name: title });
		if (artist) p.set("artist_name", artist);
		if (durSec) p.set("duration", String(durSec));
		const res = await electron.net.fetch("https://lrclib.net/api/get?" + p.toString(), { headers });
		if (res.ok) {
			const j = await res.json();
			if (j?.syncedLyrics?.trim()) return j.syncedLyrics;
		}
	} catch {}
	try {
		const q = [artist, title].filter(Boolean).join(" ");
		const res = await electron.net.fetch("https://lrclib.net/api/search?q=" + encodeURIComponent(q), { headers });
		if (res.ok) {
			const arr = await res.json();
			const pick = arr.find((x) => x.syncedLyrics && (!durSec || Math.abs((x.duration || 0) - durSec) <= 3)) || arr.find((x) => x.syncedLyrics);
			if (pick?.syncedLyrics) return pick.syncedLyrics;
		}
	} catch {}
	return null;
}
async function getLyrics(trackId) {
	const t = db.prepare("SELECT * FROM tracks WHERE id=?").get(trackId);
	if (!t) return null;
	const lrcPath = t.path.replace(/\.[^.\\/]+$/, ".lrc");
	if ((0, fs.existsSync)(lrcPath)) {
		const raw = await (0, fs_promises.readFile)(lrcPath, "utf8");
		if (raw.trim()) {
			saveCache(trackId, "lrc", raw);
			return {
				source: "lrc",
				lrc: raw
			};
		}
	}
	try {
		const embedded = (await parseFile(t.path)).common.lyrics?.[0];
		const text = typeof embedded === "string" ? embedded : embedded?.text;
		if (text?.trim()) {
			saveCache(trackId, "embedded", text);
			return {
				source: "embedded",
				lrc: text
			};
		}
	} catch {}
	const hit = db.prepare("SELECT source, lrc FROM lyrics_cache WHERE track_id=?").get(trackId);
	if (hit?.lrc) return {
		source: hit.source,
		lrc: hit.lrc
	};
	const title = t.title || t.filename.replace(/\.[^.]+$/, "");
	const durSec = t.duration_ms ? Math.round(t.duration_ms / 1e3) : void 0;
	const online = await fetchFromLrclib(title, t.artist || "", durSec);
	if (online) {
		saveCache(trackId, "online:lrclib", online);
		return {
			source: "online:lrclib",
			lrc: online
		};
	}
	return null;
}
function registerLyricsIpc() {
	electron.ipcMain.handle("lyrics:get", (_e, trackId) => getLyrics(trackId));
	electron.ipcMain.on("lyrics:track", (_e, trackId) => {
		getLyricsWindow()?.webContents.send("lyrics:track", trackId);
	});
	electron.ipcMain.on("lyrics:time", (_e, ms) => {
		getLyricsWindow()?.webContents.send("lyrics:time", ms);
	});
	electron.ipcMain.on("lyrics:duration", (_e, ms) => {
		getLyricsWindow()?.webContents.send("lyrics:duration", ms);
	});
	electron.ipcMain.handle("lyrics:getConfig", () => getLyricsConfig());
	electron.ipcMain.handle("lyrics:setConfig", (_e, patch) => {
		const next = setLyricsConfig(patch);
		getLyricsWindow()?.webContents.send("lyrics:config", next);
		return next;
	});
}
// src/main/index.ts
electron.protocol.registerSchemesAsPrivileged([{
	scheme: "media",
	privileges: {
		standard: true,
		secure: true,
		supportFetchAPI: true,
		stream: true,
		bypassCSP: true
	}
}]);
var MIME = {
	".mp3": "audio/mpeg",
	".flac": "audio/flac",
	".wav": "audio/wav",
	".m4a": "audio/mp4",
	".ogg": "audio/ogg"
};
function nodeToWeb(nodeStream) {
	return new ReadableStream({
		start(controller) {
			nodeStream.on("data", (chunk) => controller.enqueue(new Uint8Array(chunk)));
			nodeStream.on("end", () => controller.close());
			nodeStream.on("error", (err) => controller.error(err));
		},
		cancel() {
			nodeStream.destroy();
		}
	});
}
electron.app.whenReady().then(() => {
	electron.Menu.setApplicationMenu(null);
	electron.protocol.handle("media", async (req) => {
		const filePath = new URL(req.url).searchParams.get("path");
		if (!filePath) return new Response("bad request", { status: 400 });
		let total;
		try {
			total = (0, fs.statSync)(filePath).size;
		} catch {
			return new Response("not found", { status: 404 });
		}
		const mime = MIME[filePath.slice(filePath.lastIndexOf(".")).toLowerCase()] || "application/octet-stream";
		const rangeHeader = req.headers.get("range");
		if (rangeHeader) {
			const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
			if (m) {
				const start = m[1] ? parseInt(m[1], 10) : 0;
				const end = m[2] ? parseInt(m[2], 10) : total - 1;
				if (start > end || end >= total) return new Response("range not satisfiable", {
					status: 416,
					headers: { "Content-Range": `bytes */${total}` }
				});
				const chunkSize = end - start + 1;
				const stream = (0, fs.createReadStream)(filePath, {
					start,
					end
				});
				return new Response(nodeToWeb(stream), {
					status: 206,
					headers: {
						"Content-Type": mime,
						"Content-Length": String(chunkSize),
						"Content-Range": `bytes ${start}-${end}/${total}`,
						"Accept-Ranges": "bytes",
						"Cache-Control": "no-store"
					}
				});
			}
		}
		const stream = (0, fs.createReadStream)(filePath);
		return new Response(nodeToWeb(stream), {
			status: 200,
			headers: {
				"Content-Type": mime,
				"Content-Length": String(total),
				"Accept-Ranges": "bytes",
				"Cache-Control": "no-store"
			}
		});
	});
	registerLibraryIpc();
	registerPlaylistIpc();
	registerLyricsIpc();
	registerWindowIpc();
	createMainWindow();
});
electron.app.on("window-all-closed", () => {
	if (process.platform !== "darwin") electron.app.quit();
});
exports.AbortableRandomAccessTokenizer = AbortableRandomAccessTokenizer;
exports.AttachedPictureType = AttachedPictureType;
exports.BufferSizeError = BufferSizeError;
exports.EndOfStreamError = EndOfStreamError;
exports.FieldDecodingError = FieldDecodingError;
exports.Float32_BE = Float32_BE;
exports.Float64_BE = Float64_BE;
exports.Float80_BE = Float80_BE;
exports.ID3v2Header = ID3v2Header;
exports.INT16_BE = INT16_BE;
exports.INT16_LE = INT16_LE;
exports.INT24_BE = INT24_BE;
exports.INT32_BE = INT32_BE;
exports.INT32_LE = INT32_LE;
exports.INT64_BE = INT64_BE;
exports.INT64_LE = INT64_LE;
exports.INT8 = INT8;
exports.InternalParserError = InternalParserError;
exports.MetadataCollector = MetadataCollector;
exports.StringType = StringType;
exports.SyncTextHeader = SyncTextHeader;
exports.TextEncodingToken = TextEncodingToken;
exports.TextHeader = TextHeader;
exports.TrackType = TrackType;
exports.UINT16_BE = UINT16_BE;
exports.UINT16_LE = UINT16_LE;
exports.UINT24_BE = UINT24_BE;
exports.UINT24_LE = UINT24_LE;
exports.UINT32SYNCSAFE = UINT32SYNCSAFE;
exports.UINT32_BE = UINT32_BE;
exports.UINT32_LE = UINT32_LE;
exports.UINT64_BE = UINT64_BE;
exports.UINT64_LE = UINT64_LE;
exports.UINT8 = UINT8;
exports.Uint8ArrayType = Uint8ArrayType;
exports.UnexpectedFileContentError = UnexpectedFileContentError;
exports.a2hex = a2hex;
exports.apeTagPreamble = apeTagPreamble;
exports.attachedPictureType = attachedPictureType;
exports.checkBytesRead = checkBytesRead;
exports.countMetadataEntries = countMetadataEntries;
exports.createAudioTrackInfo = createAudioTrackInfo;
exports.decodeString = decodeString;
exports.decodeUintBE = decodeUintBE;
exports.decodeUtf16Strings = decodeUtf16Strings;
exports.defaultMaxChapterCount = defaultMaxChapterCount;
exports.defaultMaxMetadataEntries = defaultMaxMetadataEntries;
exports.findZero = findZero;
exports.getBit = getBit;
exports.getBitAllignedNumber = getBitAllignedNumber;
exports.getMaxChapterCount = getMaxChapterCount;
exports.getMaxMemoryAllocation = getMaxMemoryAllocation;
exports.getMaxMetadataEntries = getMaxMetadataEntries;
exports.getMaxTotalEntries = getMaxTotalEntries;
exports.getTokenizerOptions = getTokenizerOptions;
exports.isBitSet = isBitSet;
exports.isRandomAccessTokenizer = isRandomAccessTokenizer;
Object.defineProperty(exports, "lib_exports", {
	enumerable: true,
	get: function() {
		return lib_exports;
	}
});
exports.makeUnexpectedFileContentError = makeUnexpectedFileContentError;
exports.normalizeBitrate = normalizeBitrate;
exports.parseID3v2 = parseID3v2;
exports.readBuffer = readBuffer;
exports.readToken = readToken;
exports.splitText = splitText;
exports.stripNulls = stripNulls;
exports.textDecode = textDecode;
exports.textEncode = textEncode;
exports.trimRightNull = trimRightNull;
exports.uint8ArrayToHex = uint8ArrayToHex;
exports.validateAllocation = validateAllocation;
exports.validateForward = validateForward;
exports.validateLength = validateLength;
