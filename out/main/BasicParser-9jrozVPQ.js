const require_index = require("./index.js");
// node_modules/music-metadata/lib/common/BasicParser.js
var BasicParser = class {
	metadata;
	tokenizer;
	options;
	/**
	* Initialize parser with output (metadata), input (tokenizer) & parsing options (options).
	* @param {INativeMetadataCollector} metadata Output
	* @param {ITokenizer} tokenizer Input
	* @param {IPrivateOptions} options Parsing options
	*/
	constructor(metadata, tokenizer, options) {
		require_index.getMaxMemoryAllocation(options);
		this.metadata = metadata;
		this.tokenizer = tokenizer;
		this.options = options;
	}
	readToken(token, position) {
		return require_index.readToken(this.tokenizer, token, this.options, position);
	}
};
Object.defineProperty(exports, "BasicParser", {
	enumerable: true,
	get: function() {
		return BasicParser;
	}
});
