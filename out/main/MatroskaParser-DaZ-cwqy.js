const require_index = require("./index.js");
const require_BasicParser = require("./BasicParser-9jrozVPQ.js");
// node_modules/music-metadata/lib/ebml/types.js
var DataType = {
	string: 0,
	uint: 1,
	uid: 2,
	bool: 3,
	binary: 4,
	float: 5,
	int: 6
};
// node_modules/music-metadata/lib/ebml/EbmlIterator.js
var EbmlContentError = class extends require_index.makeUnexpectedFileContentError("EBML") {};
var ParseAction = {
	ReadNext: 0,
	IgnoreElement: 2,
	SkipSiblings: 3,
	TerminateParsing: 4,
	SkipElement: 5
};
/**
* Extensible Binary Meta Language (EBML) iterator
* https://en.wikipedia.org/wiki/Extensible_Binary_Meta_Language
* http://matroska.sourceforge.net/technical/specs/rfc/index.html
*
* WEBM VP8 AUDIO FILE
*/
var EbmlIterator = class {
	options;
	parserMap = /* @__PURE__ */ new Map();
	ebmlMaxIDLength = 4;
	ebmlMaxSizeLength = 8;
	tokenizer;
	elementHeader;
	pendingElement;
	truncatedPayload = false;
	stopTraversal = false;
	/** Whether a payload or known-size container ended before its boundary. */
	get hasTruncatedPayload() {
		return this.truncatedPayload;
	}
	/**
	* @param {ITokenizer} tokenizer Input
	* @param tokenizer
	*/
	constructor(tokenizer, options = {}) {
		this.options = options;
		this.tokenizer = tokenizer;
		const maxMemoryAllocation = require_index.getMaxMemoryAllocation(options);
		this.elementHeader = new Uint8Array(Math.min(12, maxMemoryAllocation));
		this.parserMap.set(DataType.uint, (e) => this.readUint(e));
		this.parserMap.set(DataType.int, (e) => this.readInt(e));
		this.parserMap.set(DataType.string, (e) => this.readString(e));
		this.parserMap.set(DataType.binary, (e) => this.readBuffer(e));
		this.parserMap.set(DataType.uid, async (e) => this.readBuffer(e));
		this.parserMap.set(DataType.bool, (e) => this.readFlag(e));
		this.parserMap.set(DataType.float, (e) => this.readFloat(e));
	}
	async iterate(dtdElement, posDone, listener) {
		const root = {
			...dtdElement,
			id: 0,
			parent: void 0
		};
		return await this.parseContainer(root, posDone, {
			startNext: listener.startNext,
			collect: listener.collect ?? (() => true),
			binaryPrefixLength: listener.binaryPrefixLength,
			elementValue: async (element, value, offset) => {
				await listener.elementValue?.(element, value, offset);
				await listener.onElement?.({
					id: element.id,
					element,
					value,
					offset
				});
			}
		}, listener.collect?.(root) ?? true, posDone === Number.MAX_SAFE_INTEGER || posDone === Number.POSITIVE_INFINITY);
	}
	async parseContainer(dtdElement, posDone, listener, collect, unknownSize = false) {
		const tree = {};
		while (this.pendingElement || this.tokenizer.position < posDone) {
			let element;
			const elementPosition = this.pendingElement?.position ?? this.tokenizer.position;
			try {
				if (this.pendingElement) {
					element = this.pendingElement.header;
					this.pendingElement = void 0;
				} else element = await this.readElement();
			} catch (error) {
				if (error instanceof require_index.EndOfStreamError) {
					this.truncatedPayload ||= !unknownSize && elementPosition < posDone || this.tokenizer.position > elementPosition || await this.tokenizer.peekBuffer(this.elementHeader, { mayBeLess: true }) > 0;
					break;
				}
				throw error;
			}
			const definition = dtdElement.container?.[element.id];
			if (!definition && unknownSize) {
				let ancestor = dtdElement.parent;
				while (ancestor) {
					if (ancestor.container?.[element.id]) {
						this.pendingElement = {
							header: element,
							position: elementPosition
						};
						return tree;
					}
					ancestor = ancestor.parent;
				}
			}
			if (definition) {
				const child = {
					...definition,
					id: element.id,
					parent: dtdElement,
					length: element.len
				};
				switch (await listener.startNext(child)) {
					case ParseAction.ReadNext:
						if (child.container) {
							const declaredEnd = element.len >= 0 ? this.tokenizer.position + element.len : posDone;
							const childEnd = Math.min(posDone, this.tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY, declaredEnd);
							this.truncatedPayload ||= element.len >= 0 && declaredEnd > childEnd;
							const res = await this.parseContainer(child, childEnd, listener, collect || listener.collect(child), element.len < 0);
							if (collect) this.collect(tree, child, res);
							if (this.stopTraversal) return tree;
							await listener.elementValue(child, res, elementPosition);
						} else {
							const parser = child.value === void 0 ? void 0 : this.parserMap.get(child.value);
							if (typeof parser === "function") {
								const end = Math.min(posDone, this.tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY);
								if (!Number.isSafeInteger(element.len) || element.len < 0 || element.len > end - this.tokenizer.position) throw new EbmlContentError(`Invalid element length: ${element.len}`);
								const prefix = child.value === DataType.binary ? listener.binaryPrefixLength?.(child) : void 0;
								if (prefix !== void 0 && (!Number.isSafeInteger(prefix) || prefix < 0)) throw new EbmlContentError(`Invalid binary prefix length: ${prefix}`);
								const length = prefix === void 0 ? element.len : Math.min(element.len, prefix);
								let value;
								try {
									value = await parser({
										...element,
										len: length
									});
								} catch (error) {
									if (prefix === void 0 || !(error instanceof require_index.EndOfStreamError)) throw error;
									this.truncatedPayload = true;
									this.stopTraversal = true;
									return tree;
								}
								if (length < element.len && !await this.ignore(element.len - length, posDone)) return tree;
								if (collect) this.collect(tree, child, value);
								await listener.elementValue(child, value, elementPosition);
							} else if (!await this.ignore(element.len, posDone)) return tree;
						}
						break;
					case ParseAction.SkipElement: break;
					case ParseAction.IgnoreElement:
						if (!await this.ignore(element.len, posDone)) return tree;
						break;
					case ParseAction.SkipSiblings:
						if (!await this.ignore(posDone - this.tokenizer.position, posDone)) return tree;
						break;
					case ParseAction.TerminateParsing: return tree;
				}
			} else switch (element.id) {
				case 236:
					if (!await this.ignore(element.len, posDone)) return tree;
					break;
				default: if (!await this.ignore(element.len, posDone)) return tree;
			}
		}
		return tree;
	}
	collect(tree, element, value) {
		if (element.multiple) {
			const values = tree[element.name] ??= [];
			if (Array.isArray(values)) {
				if (values.length >= require_index.getMaxMetadataEntries(this.options)) throw new EbmlContentError("Collected EBML element count exceeds entry limit");
				values.push(value);
			}
		} else tree[element.name] = value;
	}
	async ignore(length, posDone) {
		const end = Math.min(posDone, this.tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY);
		const boundedLength = length < 0 ? end - this.tokenizer.position : Math.min(length, end - this.tokenizer.position);
		if (!Number.isSafeInteger(boundedLength) || boundedLength < 0) throw new EbmlContentError(`Invalid element length: ${length}`);
		this.truncatedPayload ||= length >= 0 && boundedLength < length;
		try {
			const complete = await this.tokenizer.ignore(boundedLength) === boundedLength;
			this.truncatedPayload ||= !complete;
			return complete;
		} catch (error) {
			if (error instanceof require_index.EndOfStreamError) {
				this.truncatedPayload = true;
				return false;
			}
			throw error;
		}
	}
	async readVintData(maxLength) {
		const msb = await this.tokenizer.peekNumber(require_index.UINT8);
		let mask = 128;
		let oc = 1;
		while ((msb & mask) === 0) {
			if (oc > maxLength) throw new EbmlContentError("VINT value exceeding maximum size");
			++oc;
			mask >>= 1;
		}
		const id = new Uint8Array(oc);
		await this.tokenizer.readBuffer(id);
		return id;
	}
	async readElement() {
		if (require_index.isRandomAccessTokenizer(this.tokenizer) && this.elementHeader.length === 12) {
			const available = await this.tokenizer.peekBuffer(this.elementHeader, { mayBeLess: true });
			const width = (offset, maximum) => {
				if (offset >= available) throw new require_index.EndOfStreamError();
				for (let length = 1; length <= maximum; ++length) if ((this.elementHeader[offset] & 128 >> length - 1) !== 0) {
					if (offset + length > available) throw new require_index.EndOfStreamError();
					return length;
				}
				throw new EbmlContentError("VINT value exceeding maximum size");
			};
			const idLength = width(0, this.ebmlMaxIDLength);
			const sizeLength = width(idLength, this.ebmlMaxSizeLength);
			const id = readUIntBE(this.elementHeader.subarray(0, idLength), idLength);
			const lenField = this.elementHeader.subarray(idLength, idLength + sizeLength);
			lenField[0] ^= 128 >> sizeLength - 1;
			this.tokenizer.setPosition(this.tokenizer.position + idLength + sizeLength);
			return {
				id,
				len: readSize(lenField)
			};
		}
		const id = await this.readVintData(this.ebmlMaxIDLength);
		const lenField = await this.readVintData(this.ebmlMaxSizeLength);
		lenField[0] ^= 128 >> lenField.length - 1;
		return {
			id: readUIntBE(id, id.length),
			len: readSize(lenField)
		};
	}
	async readFloat(e) {
		switch (e.len) {
			case 0: return 0;
			case 4: return this.tokenizer.readNumber(require_index.Float32_BE);
			case 8: return this.tokenizer.readNumber(require_index.Float64_BE);
			case 10: return this.tokenizer.readNumber(require_index.Float64_BE);
			default: throw new EbmlContentError(`Invalid IEEE-754 float length: ${e.len}`);
		}
	}
	async readFlag(e) {
		return await this.readUint(e) === 1;
	}
	async readUint(e) {
		return readUIntBE(await this.readBuffer(e), e.len);
	}
	async readInt(e) {
		const buffer = await this.readBuffer(e);
		const value = readUIntBeAsBigInt(buffer, e.len);
		return Number(buffer[0] & 128 ? value - (1n << BigInt(8 * e.len)) : value);
	}
	async readString(e) {
		const buf = await this.readBuffer(e);
		return new require_index.StringType(e.len, "utf-8").get(buf, 0).replace(/\x00.*$/g, "");
	}
	async readBuffer(e) {
		return require_index.readBuffer(this.tokenizer, e.len, this.options, void 0, (message) => new EbmlContentError(message));
	}
};
function readSize(data) {
	return data[0] === 255 >> data.length && data.subarray(1).every((byte) => byte === 255) ? -1 : readUIntBE(data, data.length);
}
function readUIntBE(buf, len) {
	return Number(readUIntBeAsBigInt(buf, len));
}
/**
* Reeds an unsigned integer from a big endian buffer of length `len`
* @param buf Buffer to decode from
* @param len Number of bytes
* @private
*/
function readUIntBeAsBigInt(buf, len) {
	const normalizedNumber = /* @__PURE__ */ new Uint8Array(8);
	const cleanNumber = buf.subarray(0, len);
	try {
		normalizedNumber.set(cleanNumber, 8 - len);
		return require_index.UINT64_BE.get(normalizedNumber, 0);
	} catch (_error) {
		return BigInt(-1);
	}
}
// node_modules/music-metadata/lib/matroska/MatroskaDtd.js
/**
* Elements of document type description
* Derived from https://github.com/tungol/EBML/blob/master/doctypes/matroska.dtd
* Extended with:
* - https://www.matroska.org/technical/specs/index.html
* Cardinality and paths audited against:
* https://github.com/ietf-wg-cellar/matroska-specification/blob/master/ebml_matroska.xml
* UID integers deliberately decode as bytes to preserve all 64 bits.
* Recursive ChapterAtom/SimpleTag children are not expanded by this metadata subset.
*/
var matroskaDtd = {
	name: "dtd",
	container: {
		440786851: {
			name: "ebml",
			container: {
				17030: {
					name: "ebmlVersion",
					value: DataType.uint
				},
				17143: {
					name: "ebmlReadVersion",
					value: DataType.uint
				},
				17138: {
					name: "ebmlMaxIDWidth",
					value: DataType.uint
				},
				17139: {
					name: "ebmlMaxSizeWidth",
					value: DataType.uint
				},
				17026: {
					name: "docType",
					value: DataType.string
				},
				17031: {
					name: "docTypeVersion",
					value: DataType.uint
				},
				17029: {
					name: "docTypeReadVersion",
					value: DataType.uint
				}
			}
		},
		408125543: {
			name: "segment",
			container: {
				290298740: {
					name: "seekHead",
					multiple: true,
					container: { 19899: {
						name: "seek",
						multiple: true,
						container: {
							21419: {
								name: "id",
								value: DataType.binary
							},
							21420: {
								name: "position",
								value: DataType.uint
							}
						}
					} }
				},
				357149030: {
					name: "info",
					container: {
						29604: {
							name: "uid",
							value: DataType.uid
						},
						29572: {
							name: "filename",
							value: DataType.string
						},
						3979555: {
							name: "prevUID",
							value: DataType.uid
						},
						3965867: {
							name: "prevFilename",
							value: DataType.string
						},
						4110627: {
							name: "nextUID",
							value: DataType.uid
						},
						4096955: {
							name: "nextFilename",
							value: DataType.string
						},
						2807729: {
							name: "timecodeScale",
							value: DataType.uint
						},
						17545: {
							name: "duration",
							value: DataType.float
						},
						17505: {
							name: "dateUTC",
							value: DataType.int
						},
						31657: {
							name: "title",
							value: DataType.string
						},
						19840: {
							name: "muxingApp",
							value: DataType.string
						},
						22337: {
							name: "writingApp",
							value: DataType.string
						}
					}
				},
				524531317: {
					name: "cluster",
					multiple: true,
					container: {
						231: {
							name: "timecode",
							value: DataType.uint
						},
						22612: {
							name: "silentTracks",
							container: { 22743: {
								name: "trackNumber",
								value: DataType.uint,
								multiple: true
							} }
						},
						167: {
							name: "position",
							value: DataType.uint
						},
						171: {
							name: "prevSize",
							value: DataType.uint
						},
						160: {
							name: "blockGroup",
							multiple: true,
							container: {
								161: {
									name: "block",
									value: DataType.binary
								},
								162: {
									name: "blockVirtual",
									value: DataType.binary
								},
								155: {
									name: "blockDuration",
									value: DataType.uint
								},
								30114: {
									name: "discardPadding",
									value: DataType.int
								}
							}
						},
						163: {
							name: "simpleBlock",
							value: DataType.binary,
							multiple: true
						}
					}
				},
				374648427: {
					name: "tracks",
					container: { 174: {
						name: "entries",
						multiple: true,
						container: {
							215: {
								name: "trackNumber",
								value: DataType.uint
							},
							29637: {
								name: "uid",
								value: DataType.uid
							},
							131: {
								name: "trackType",
								value: DataType.uint
							},
							185: {
								name: "flagEnabled",
								value: DataType.bool
							},
							136: {
								name: "flagDefault",
								value: DataType.bool
							},
							21930: {
								name: "flagForced",
								value: DataType.bool
							},
							156: {
								name: "flagLacing",
								value: DataType.bool
							},
							28135: {
								name: "minCache",
								value: DataType.uint
							},
							28152: {
								name: "maxCache",
								value: DataType.uint
							},
							2352003: {
								name: "defaultDuration",
								value: DataType.uint
							},
							2306383: {
								name: "trackTimecodeScale",
								value: DataType.float
							},
							22186: {
								name: "codecDelay",
								value: DataType.uint
							},
							21358: {
								name: "name",
								value: DataType.string
							},
							2274716: {
								name: "language",
								value: DataType.string
							},
							2274717: {
								name: "languageIETF",
								value: DataType.string
							},
							134: {
								name: "codecID",
								value: DataType.string
							},
							25506: {
								name: "codecPrivate",
								value: DataType.binary
							},
							2459272: {
								name: "codecName",
								value: DataType.string
							},
							3839639: {
								name: "codecSettings",
								value: DataType.string
							},
							3883072: {
								name: "codecInfoUrl",
								value: DataType.string,
								multiple: true
							},
							2536e3: {
								name: "codecDownloadUrl",
								value: DataType.string,
								multiple: true
							},
							170: {
								name: "codecDecodeAll",
								value: DataType.bool
							},
							28587: {
								name: "trackOverlay",
								value: DataType.uint,
								multiple: true
							},
							224: {
								name: "video",
								container: {
									154: {
										name: "flagInterlaced",
										value: DataType.uint
									},
									21432: {
										name: "stereoMode",
										value: DataType.uint
									},
									176: {
										name: "pixelWidth",
										value: DataType.uint
									},
									186: {
										name: "pixelHeight",
										value: DataType.uint
									},
									21680: {
										name: "displayWidth",
										value: DataType.uint
									},
									21690: {
										name: "displayHeight",
										value: DataType.uint
									},
									21682: {
										name: "displayUnit",
										value: DataType.uint
									},
									21683: {
										name: "aspectRatioType",
										value: DataType.uint
									},
									3061028: {
										name: "colourSpace",
										value: DataType.binary
									},
									3126563: {
										name: "gammaValue",
										value: DataType.float
									}
								}
							},
							225: {
								name: "audio",
								container: {
									181: {
										name: "samplingFrequency",
										value: DataType.float
									},
									30901: {
										name: "outputSamplingFrequency",
										value: DataType.float
									},
									159: {
										name: "channels",
										value: DataType.uint
									},
									32123: {
										name: "channelPositions",
										value: DataType.binary
									},
									25188: {
										name: "bitDepth",
										value: DataType.uint
									}
								}
							},
							28032: {
								name: "contentEncodings",
								container: { 25152: {
									name: "contentEncoding",
									multiple: true,
									container: {
										20529: {
											name: "order",
											value: DataType.uint
										},
										20530: {
											name: "scope",
											value: DataType.uint
										},
										20531: {
											name: "type",
											value: DataType.uint
										},
										20532: {
											name: "contentCompression",
											container: {
												16980: {
													name: "contentCompAlgo",
													value: DataType.uint
												},
												16981: {
													name: "contentCompSettings",
													value: DataType.binary
												}
											}
										},
										20533: {
											name: "contentEncryption",
											container: {
												18401: {
													name: "contentEncAlgo",
													value: DataType.uint
												},
												18402: {
													name: "contentEncKeyID",
													value: DataType.binary
												},
												18403: {
													name: "contentSignature",
													value: DataType.binary
												},
												18404: {
													name: "contentSigKeyID",
													value: DataType.binary
												},
												18405: {
													name: "contentSigAlgo",
													value: DataType.uint
												},
												18406: {
													name: "contentSigHashAlgo",
													value: DataType.uint
												}
											}
										}
									}
								} }
							}
						}
					} }
				},
				475249515: {
					name: "cues",
					container: { 187: {
						name: "cuePoint",
						multiple: true,
						container: {
							179: {
								name: "cueTime",
								value: DataType.uint
							},
							183: {
								name: "positions",
								multiple: true,
								container: {
									247: {
										name: "track",
										value: DataType.uint
									},
									241: {
										name: "clusterPosition",
										value: DataType.uint
									},
									21368: {
										name: "blockNumber",
										value: DataType.uint
									},
									234: {
										name: "codecState",
										value: DataType.uint
									},
									219: {
										name: "reference",
										multiple: true,
										container: {
											150: {
												name: "time",
												value: DataType.uint
											},
											151: {
												name: "cluster",
												value: DataType.uint
											},
											21343: {
												name: "number",
												value: DataType.uint
											},
											235: {
												name: "codecState",
												value: DataType.uint
											}
										}
									},
									240: {
										name: "relativePosition",
										value: DataType.uint
									}
								}
							}
						}
					} }
				},
				423732329: {
					name: "attachments",
					container: { 24999: {
						name: "attachedFiles",
						multiple: true,
						container: {
							18046: {
								name: "description",
								value: DataType.string
							},
							18030: {
								name: "name",
								value: DataType.string
							},
							18016: {
								name: "mimeType",
								value: DataType.string
							},
							18012: {
								name: "data",
								value: DataType.binary
							},
							18094: {
								name: "uid",
								value: DataType.uid
							}
						}
					} }
				},
				272869232: {
					name: "chapters",
					container: { 17849: {
						name: "editionEntry",
						multiple: true,
						container: { 182: {
							name: "chapterAtom",
							multiple: true,
							container: {
								29636: {
									name: "uid",
									value: DataType.uid
								},
								145: {
									name: "timeStart",
									value: DataType.uint
								},
								146: {
									name: "timeEnd",
									value: DataType.uint
								},
								152: {
									name: "hidden",
									value: DataType.bool
								},
								17816: {
									name: "enabled",
									value: DataType.bool
								},
								143: {
									name: "track",
									container: { 137: {
										name: "trackUID",
										value: DataType.uid,
										multiple: true
									} }
								},
								128: {
									name: "display",
									multiple: true,
									container: {
										133: {
											name: "string",
											value: DataType.string
										},
										17276: {
											name: "language",
											value: DataType.string,
											multiple: true
										},
										17278: {
											name: "country",
											value: DataType.string,
											multiple: true
										}
									}
								}
							}
						} }
					} }
				},
				307544935: {
					name: "tags",
					multiple: true,
					container: { 29555: {
						name: "tag",
						multiple: true,
						container: {
							25536: {
								name: "target",
								container: {
									25541: {
										name: "tagTrackUID",
										value: DataType.uid,
										multiple: true
									},
									25540: {
										name: "tagChapterUID",
										value: DataType.uid,
										multiple: true
									},
									25542: {
										name: "tagAttachmentUID",
										value: DataType.uid,
										multiple: true
									},
									25546: {
										name: "targetType",
										value: DataType.string
									},
									26826: {
										name: "targetTypeValue",
										value: DataType.uint
									},
									25545: {
										name: "tagEditionUID",
										value: DataType.uid,
										multiple: true
									}
								}
							},
							26568: {
								name: "simpleTags",
								multiple: true,
								container: {
									17827: {
										name: "name",
										value: DataType.string
									},
									17543: {
										name: "string",
										value: DataType.string
									},
									17541: {
										name: "binary",
										value: DataType.binary
									},
									17530: {
										name: "language",
										value: DataType.string
									},
									17531: {
										name: "languageIETF",
										value: DataType.string
									},
									17540: {
										name: "default",
										value: DataType.bool
									}
								}
							}
						}
					} }
				}
			}
		}
	}
};
// node_modules/music-metadata/lib/matroska/MatroskaParser.js
var targetTypes = {
	10: "shot",
	20: "scene",
	30: "track",
	40: "part",
	50: "album",
	60: "edition",
	70: "collection"
};
function statisticsDuration(value) {
	const match = value?.match(/^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/);
	if (match) {
		const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
		if (Number.isFinite(seconds) && seconds > 0) return seconds;
	}
}
function isCompleteTrack(entry) {
	return typeof entry.trackNumber === "number" && Number.isSafeInteger(entry.trackNumber) && entry.trackNumber > 0 && typeof entry.codecID === "string" && entry.codecID.length > 0 && Object.values(require_index.TrackType).some((type) => type === entry.trackType);
}
function isCompleteFile(file) {
	return typeof file.name === "string" && typeof file.mimeType === "string" && file.data instanceof Uint8Array && file.uid instanceof Uint8Array;
}
function videoInfo(video) {
	const { flagInterlaced, ...properties } = video;
	const result = properties;
	if (flagInterlaced === 1 || flagInterlaced === 2) result.flagInterlaced = flagInterlaced === 1;
	return result;
}
/**
* Extensible Binary Meta Language (EBML) parser
* https://en.wikipedia.org/wiki/Extensible_Binary_Meta_Language
* http://matroska.sourceforge.net/technical/specs/rfc/index.html
*
* WEBM VP8 AUDIO FILE
*/
var MatroskaParser = class extends require_BasicParser.BasicParser {
	tracksByUid = /* @__PURE__ */ new Map();
	trackStatistics = /* @__PURE__ */ new Map();
	/** SeekHead positions in the file, ascending */
	seekOffsets = [];
	/** First entry of seekOffsets that may still lie ahead */
	nextSeek = 0;
	seekHeadCount = 0;
	seekHeadOffset = 0;
	selectedAudioTrackUid;
	albumCandidates = [];
	/**
	* Use index to skip multiple segment/cluster elements at once.
	* Significant performance impact
	*/
	flagUseIndexToSkipClusters = this.options.mkvUseIndex ?? false;
	/**
	* When `duration: true` and no duration from Segment Info / track statistics,
	* scan Cluster block timing to recover presentation duration.
	*/
	flagScanClusterTiming = false;
	skippedClusterTiming = false;
	timecodeScaleNs = 1e6;
	clusterTimecode;
	/** Bytes of all clusters, undefined when not known */
	clusterBytes = 0;
	clusterTracks = /* @__PURE__ */ new Map();
	selectedAudioTrackNumber;
	tracksRead = false;
	pendingClusterBlocks = [];
	pendingTrackBlocks = [];
	async parse() {
		const containerSize = this.tokenizer.fileInfo.size ?? Number.MAX_SAFE_INTEGER;
		const attachmentMimeTypes = /* @__PURE__ */ new WeakMap();
		const matroskaIterator = new EbmlIterator(this.tokenizer, this.options);
		await matroskaIterator.iterate(matroskaDtd, containerSize, {
			collect: (element) => [
				290298740,
				357149030,
				374648427,
				29555,
				24999
			].includes(element.id) || this.flagScanClusterTiming && element.id === 160,
			binaryPrefixLength: (element) => element.id === 161 || element.id === 163 ? 12 : void 0,
			startNext: async (element) => {
				switch (element.id) {
					case 408125543:
						this.seekHeadOffset = this.tokenizer.position;
						this.seekOffsets = [];
						this.seekHeadCount = 0;
						return ParseAction.ReadNext;
					case 423732329: return this.options.skipCovers ? ParseAction.IgnoreElement : ParseAction.ReadNext;
					case 18012: {
						const mimeType = element.parent && attachmentMimeTypes.get(element.parent);
						return mimeType !== void 0 && !mimeType.startsWith("image/") ? ParseAction.IgnoreElement : ParseAction.ReadNext;
					}
					case 290298740: return this.flagUseIndexToSkipClusters && ++this.seekHeadCount <= 2 ? ParseAction.ReadNext : ParseAction.IgnoreElement;
					case 25506:
					case 28032:
					case 272869232:
					case 475249515: return ParseAction.IgnoreElement;
					case 524531317:
						this.clusterTimecode = void 0;
						this.pendingClusterBlocks = [];
						this.addClusterBytes(element.length);
						this.flagScanClusterTiming = !!this.options.duration && this.metadata.format.duration === void 0 && statisticsDuration(this.selectedAudioTrackUid ? this.trackStatistics.get(this.selectedAudioTrackUid)?.get("DURATION") : void 0) === void 0;
						this.skippedClusterTiming ||= !this.flagScanClusterTiming;
						if (this.flagScanClusterTiming || element.length === -1) return ParseAction.ReadNext;
						if (this.flagUseIndexToSkipClusters) {
							while (this.nextSeek < this.seekOffsets.length && this.seekOffsets[this.nextSeek] <= this.tokenizer.position) ++this.nextSeek;
							const next = this.seekOffsets[this.nextSeek];
							if (next !== void 0) {
								const ignoreSize = next - this.tokenizer.position;
								this.clusterBytes = void 0;
								await this.tokenizer.ignore(ignoreSize);
								return ParseAction.SkipElement;
							}
						}
						return ParseAction.IgnoreElement;
					case 160: return this.flagScanClusterTiming ? ParseAction.ReadNext : ParseAction.IgnoreElement;
					case 161:
					case 163:
						if (element.length !== void 0 && element.length > (this.tokenizer.fileInfo.size ?? Number.POSITIVE_INFINITY) - this.tokenizer.position) return ParseAction.IgnoreElement;
						return this.flagScanClusterTiming ? ParseAction.ReadNext : ParseAction.IgnoreElement;
					case 162: return ParseAction.IgnoreElement;
					default: return ParseAction.ReadNext;
				}
			},
			onElement: async (event) => {
				switch (event.id) {
					case 17026:
						this.metadata.setFormat("container", `EBML/${event.value}`);
						break;
					case 290298740: {
						const offsets = (event.value.seek ?? []).flatMap(({ position }) => position === void 0 ? [] : [position + this.seekHeadOffset]);
						this.seekOffsets = [...this.seekOffsets, ...offsets].sort((a, b) => a - b);
						this.nextSeek = 0;
						break;
					}
					case 357149030:
						{
							const info = event.value;
							if (info.title !== void 0) await this.addTag("segment:title", info.title);
							const timecodeScale = info.timecodeScale ? info.timecodeScale : 1e6;
							this.timecodeScaleNs = timecodeScale;
							if (typeof info.duration === "number") {
								const duration = info.duration * timecodeScale / 1e9;
								if (Number.isFinite(duration) && duration > 0) {
									this.metadata.setFormat("duration", duration);
									this.metadata.setFormat("containerDuration", duration);
								}
							}
						}
						break;
					case 374648427:
						{
							const audioTracks = event.value;
							if (audioTracks?.entries) {
								const entries = audioTracks.entries.filter((entry) => {
									if (isCompleteTrack(entry)) return true;
									this.clusterBytes = void 0;
									this.metadata.addWarning("Ignoring Matroska track without valid TrackNumber, TrackType or CodecID");
									return false;
								}).filter(isCompleteTrack);
								entries.forEach((entry) => {
									const stream = {
										id: entry.trackNumber,
										codecId: entry.codecID,
										codecName: entry.codecName ?? entry.codecID.replace(/^[AV]_/, ""),
										codecSettings: entry.codecSettings,
										flagDefault: entry.flagDefault ?? true,
										flagLacing: entry.flagLacing ?? true,
										flagEnabled: entry.flagEnabled ?? true,
										flagForced: entry.flagForced ?? false,
										language: entry.languageIETF ?? entry.language ?? "eng",
										name: entry.name,
										type: entry.trackType,
										audio: entry.trackType === require_index.TrackType.audio ? {
											...entry.audio,
											samplingFrequency: entry.audio?.samplingFrequency ?? 8e3,
											channels: entry.audio?.channels ?? 1
										} : void 0,
										video: entry.trackType === require_index.TrackType.video && entry.video ? videoInfo(entry.video) : void 0
									};
									if (stream.video && entry.defaultDuration && entry.defaultDuration > 0) stream.video = {
										...stream.video,
										frameRate: 1e9 / entry.defaultDuration
									};
									this.clusterTracks.set(entry.trackNumber, {
										stream,
										defaultDurationNs: entry.defaultDuration && entry.defaultDuration > 0 ? entry.defaultDuration : void 0,
										timestampScale: entry.trackTimecodeScale && entry.trackTimecodeScale > 0 ? entry.trackTimecodeScale : 1,
										codecDelayNs: entry.codecDelay ?? 0,
										maxEnds: /* @__PURE__ */ new Map(),
										maxEstimatedEnds: /* @__PURE__ */ new Map()
									});
									if (entry.uid) {
										const key = this.uidKey(entry.uid);
										this.tracksByUid.set(key, stream);
									}
									this.metadata.addStreamInfo(stream);
								});
								this.tracksRead = true;
								for (const { block, clusterTimestamp } of this.pendingTrackBlocks) this.processBlockTiming(block, clusterTimestamp);
								this.pendingTrackBlocks = [];
								const audioTrack = entries.filter((entry) => entry.trackType === require_index.TrackType.audio && entry.flagEnabled !== false).reduce((acc, cur) => {
									if (!acc) return cur;
									const currentDefault = cur.flagDefault ?? true;
									if (currentDefault !== (acc.flagDefault ?? true)) return currentDefault ? cur : acc;
									if (cur.trackNumber < acc.trackNumber) return cur;
									return acc;
								}, null);
								if (audioTrack) {
									this.selectedAudioTrackNumber = audioTrack.trackNumber;
									if (audioTrack.uid) this.selectedAudioTrackUid = this.uidKey(audioTrack.uid);
									this.metadata.setFormat("codec", audioTrack.codecID.replace(/^A_/, ""));
									this.metadata.setFormat("hasAudio", true);
									this.metadata.setFormat("sampleRate", audioTrack.audio?.outputSamplingFrequency ?? audioTrack.audio?.samplingFrequency ?? 8e3);
									this.metadata.setFormat("numberOfChannels", audioTrack.audio?.channels ?? 1);
									if (audioTrack.audio?.bitDepth !== void 0) this.metadata.setFormat("bitsPerSample", audioTrack.audio.bitDepth);
								}
								for (const [flag, type] of [["hasAudio", require_index.TrackType.audio], ["hasVideo", require_index.TrackType.video]]) this.metadata.setFormat(flag, this.metadata.format.trackInfo.some((track) => track.type === type));
							}
						}
						break;
					case 29555: {
						const tag = event.value;
						const target = tag.target;
						for (const uid of target?.tagTrackUID ?? []) {
							const key = this.uidKey(uid);
							if (key !== "0") {
								const statistics = this.trackStatistics.get(key) ?? /* @__PURE__ */ new Map();
								for (const simpleTag of tag.simpleTags ?? []) if (simpleTag.name && typeof simpleTag.string === "string") statistics.set(simpleTag.name.toUpperCase(), simpleTag.string);
								this.trackStatistics.set(key, statistics);
							}
						}
						const targetType = target?.targetTypeValue !== void 0 ? targetTypes[target.targetTypeValue] ?? "track" : target?.targetType ?? "track";
						const isTrackTarget = targetType.toLowerCase() === "track";
						const targetUidKeys = (target?.tagTrackUID ?? []).map((uid) => this.uidKey(uid)).filter((uid) => uid !== "0");
						const selectedAudioUid = this.selectedAudioTrackUid;
						const targetsSelectedAudio = selectedAudioUid !== void 0 && targetUidKeys.includes(selectedAudioUid);
						const isUntargeted = (target?.tagTrackUID ?? []).length === 0;
						for (const simpleTag of tag.simpleTags ?? []) {
							const value = simpleTag.string ?? simpleTag.binary;
							if (simpleTag.name && value !== void 0) {
								const nameUpper = simpleTag.name.toUpperCase();
								if (isTrackTarget && nameUpper === "ALBUM") {
									this.metadata.addNativeTag("matroska", "track:ALBUM", value);
									this.albumCandidates.push({
										value,
										targetUIDs: targetUidKeys,
										untargeted: isUntargeted
									});
								} else if (isTrackTarget && (nameUpper === "DATE" || nameUpper === "DISC" || nameUpper === "COMPOSER" || nameUpper === "ALBUM_ARTIST")) {
									if (selectedAudioUid !== void 0 && !targetsSelectedAudio && !isUntargeted) this.metadata.addNativeTag("matroska", `track:${simpleTag.name}`, value);
									else await this.addTag(`${targetType}:${simpleTag.name}`, value);
								} else await this.addTag(`${targetType}:${simpleTag.name}`, value);
							}
						}
						break;
					}
					case 18016:
						if (event.element.parent) attachmentMimeTypes.set(event.element.parent, event.value);
						break;
					case 24999: {
						const file = event.value;
						if (file.mimeType?.startsWith("image/")) {
							if (isCompleteFile(file)) await this.addTag("picture", {
								data: file.data,
								format: file.mimeType,
								description: file.description,
								name: file.name
							});
							else this.metadata.addWarning("Ignoring incomplete Matroska image attachment");
						}
						break;
					}
					case 231:
						if (this.flagScanClusterTiming) {
							this.clusterTimecode = event.value;
							for (const block of this.pendingClusterBlocks) this.processBlockTiming(block, event.value);
							this.pendingClusterBlocks = [];
						}
						break;
					case 524531317:
						this.skippedClusterTiming ||= this.pendingClusterBlocks.length > 0;
						this.pendingClusterBlocks = [];
						break;
					case 163:
						if (this.flagScanClusterTiming) this.processBlockPayload(event.value);
						break;
					case 160: if (this.flagScanClusterTiming && event.value.block) this.processBlockPayload(event.value.block, event.value.blockDuration, event.value.discardPadding);
				}
			}
		});
		this.skippedClusterTiming ||= matroskaIterator.hasTruncatedPayload;
		this.applyTrackStatistics();
		this.applyClusterTiming();
		if (matroskaIterator.hasTruncatedPayload) this.clusterBytes = void 0;
		this.applyBitrate();
		await this.resolveTrackAlbum();
	}
	/**
	* Parse a SimpleBlock / Block binary payload and update the max presentation
	* end time for the referenced track. Block payload layout:
	*   TrackNumber (vint), Timestamp (int16 BE), Flags (1 byte), [lace data], Frame data
	*/
	processBlockPayload(data, blockDuration, discardPadding = 0) {
		if (data.length < 4) return;
		const first = data[0];
		let trackNumberLength = 1;
		let mask = 128;
		while ((first & mask) === 0) {
			++trackNumberLength;
			mask >>= 1;
			if (trackNumberLength > 8) return;
		}
		if (trackNumberLength + 3 > data.length) return;
		let trackNumber = first & 127 >> trackNumberLength - 1;
		for (let i = 1; i < trackNumberLength; ++i) trackNumber = trackNumber * 256 + data[i];
		if (!Number.isSafeInteger(trackNumber) || trackNumber <= 0) return;
		const pos = trackNumberLength;
		const timestamp = data[pos] << 8 | data[pos + 1];
		const signedTimestamp = timestamp & 32768 ? timestamp - 65536 : timestamp;
		const lacing = data[pos + 2] >> 1 & 3;
		if (lacing && data.length < pos + 4) return;
		const frameCount = lacing ? data[pos + 3] + 1 : 1;
		const block = {
			trackNumber,
			timestamp: signedTimestamp,
			frameCount,
			duration: blockDuration,
			padding: Math.max(0, discardPadding)
		};
		if (this.clusterTimecode === void 0) {
			this.checkTimingEntryLimit(this.pendingClusterBlocks.length);
			this.pendingClusterBlocks.push(block);
		} else this.processBlockTiming(block, this.clusterTimecode);
	}
	processBlockTiming(block, clusterTimestamp) {
		const track = this.clusterTracks.get(block.trackNumber);
		if (!track) {
			if (!this.tracksRead) {
				this.checkTimingEntryLimit(this.pendingTrackBlocks.length);
				this.pendingTrackBlocks.push({
					block,
					clusterTimestamp
				});
			}
			return;
		}
		const presentation = clusterTimestamp + block.timestamp * track.timestampScale;
		if (!Number.isFinite(presentation)) return;
		const lastTs = track.lastTimestamp;
		if (lastTs !== void 0) {
			const delta = presentation - lastTs;
			if (delta > 0) {
				const curMin = track.minDelta;
				if (curMin === void 0 || delta < curMin) track.minDelta = delta;
			}
		}
		track.lastTimestamp = presentation;
		if (block.duration !== void 0) this.recordTimingEnd(track.maxEnds, presentation + block.duration * track.timestampScale, -block.padding);
		else if (track.defaultDurationNs !== void 0) this.recordTimingEnd(track.maxEnds, presentation, track.defaultDurationNs * block.frameCount - block.padding);
		else this.recordTimingEnd(track.maxEstimatedEnds, presentation, -block.padding);
	}
	checkTimingEntryLimit(count) {
		if (count >= require_index.getMaxMetadataEntries(this.options)) throw new EbmlContentError("Matroska timing entry count exceeds entry limit");
	}
	recordTimingEnd(ends, timestamp, adjustmentNs) {
		if (!Number.isFinite(timestamp) || !Number.isFinite(adjustmentNs)) return;
		const previous = ends.get(adjustmentNs);
		if (previous === void 0) this.checkTimingEntryLimit(ends.size);
		ends.set(adjustmentNs, Math.max(previous ?? Number.NEGATIVE_INFINITY, timestamp));
	}
	applyClusterTiming() {
		for (const track of this.clusterTracks.values()) {
			if (this.skippedClusterTiming) break;
			let endNs = 0;
			for (const [adjustmentNs, timestamp] of track.maxEnds) endNs = Math.max(endNs, timestamp * this.timecodeScaleNs + adjustmentNs - track.codecDelayNs);
			if (track.minDelta !== void 0) for (const [adjustmentNs, timestamp] of track.maxEstimatedEnds) endNs = Math.max(endNs, (timestamp + track.minDelta) * this.timecodeScaleNs + adjustmentNs - track.codecDelayNs);
			const duration = endNs / 1e9;
			if (Number.isFinite(duration) && duration > 0) track.stream.duration ??= duration;
		}
		const duration = this.selectedAudioTrackNumber === void 0 ? void 0 : this.clusterTracks.get(this.selectedAudioTrackNumber)?.stream.duration;
		if (duration !== void 0 && this.metadata.format.duration === void 0) this.metadata.setFormat("duration", duration);
	}
	addClusterBytes(length) {
		const size = this.tokenizer.fileInfo.size;
		if (length === void 0 || length < 0 || size !== void 0 && length > size - this.tokenizer.position) this.clusterBytes = void 0;
		else if (this.clusterBytes !== void 0) this.clusterBytes += length;
	}
	/**
	* Set the bitrate of the selected audio track.
	* Without track statistics it follows from the size of the clusters, when these hold no other track.
	*/
	applyBitrate() {
		const stream = this.selectedAudioTrackNumber === void 0 ? void 0 : this.clusterTracks.get(this.selectedAudioTrackNumber)?.stream;
		if (!stream) return;
		const duration = stream.duration ?? this.metadata.format.duration;
		let bitrate = require_index.normalizeBitrate(stream.bitrate);
		if (bitrate === void 0 && this.metadata.format.trackInfo.length === 1 && this.clusterBytes && duration) bitrate = require_index.normalizeBitrate(this.clusterBytes * 8 / duration);
		if (bitrate !== void 0) {
			stream.bitrate = bitrate;
			this.metadata.setFormat("bitrate", bitrate);
		}
	}
	async resolveTrackAlbum() {
		if (this.albumCandidates.length === 0) return;
		const selectedAudioUid = this.selectedAudioTrackUid;
		const targetsSelectedAudio = (candidate) => selectedAudioUid !== void 0 && candidate.targetUIDs.includes(selectedAudioUid);
		const targetsVideoOnly = (candidate) => candidate.targetUIDs.length > 0 && candidate.targetUIDs.every((uid) => this.tracksByUid.get(uid)?.type === require_index.TrackType.video);
		const selected = this.albumCandidates.findLast(targetsSelectedAudio) ?? this.albumCandidates.findLast((candidate) => candidate.untargeted) ?? this.albumCandidates.findLast((candidate) => !targetsVideoOnly(candidate)) ?? this.albumCandidates[this.albumCandidates.length - 1];
		if (this.metadata.common.album === void 0) await this.metadata.postMap("matroska", {
			id: "album",
			value: selected.value
		});
	}
	uidKey(uid) {
		return Array.from(uid, (byte) => byte.toString(16).padStart(2, "0")).join("").replace(/^0+/, "") || "0";
	}
	applyTrackStatistics() {
		for (const [uid, tags] of this.trackStatistics) {
			const track = this.tracksByUid.get(uid);
			if (!track) continue;
			const duration = statisticsDuration(tags.get("DURATION"));
			if (duration !== void 0) track.duration = duration;
			const number = (name) => {
				const value = tags.get(name);
				if (value && /^\d+$/.test(value)) {
					const result = Number(value);
					if (Number.isSafeInteger(result) && result >= 0) return result;
				}
			};
			const bitrate = number("BPS");
			const size = number("NUMBER_OF_BYTES");
			if (bitrate !== void 0 && bitrate > 0) track.bitrate = bitrate;
			else if (size !== void 0 && track.duration) track.bitrate = size * 8 / track.duration;
			const frames = number("NUMBER_OF_FRAMES");
			if (track.video && frames !== void 0 && frames > 0 && track.duration) track.video.frameRate ??= frames / track.duration;
		}
	}
	async addTag(tagId, value) {
		await this.metadata.addTag("matroska", tagId, value);
	}
};
exports.MatroskaParser = MatroskaParser;
