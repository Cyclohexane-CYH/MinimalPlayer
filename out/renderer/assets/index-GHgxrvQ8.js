import { a as require_react, i as require_client, n as parseLrc, o as __toESM, r as require_jsx_runtime, t as findLineIndex } from "./lrc-JXGl5H7O.js";
// node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
var toKebabCase = (value) => {
	if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;
	return (value.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
};
// node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
function toLucideIconData(iconName, iconNode, aliases = []) {
	if (iconNode == null) throw new Error("[lucide]: iconNode is required when icon name is used");
	return {
		name: toKebabCase(iconName),
		size: 24,
		node: iconNode,
		...aliases.length > 0 ? { aliases } : {}
	};
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var toCamelCase = (string) => {
	let out = "";
	let upperNext = false;
	for (const ch of string) {
		if (ch === "-" || ch === "_" || ch <= " ") {
			upperNext = out.length > 0;
			continue;
		}
		if (out.length === 0) out += ch.toLowerCase();
		else out += upperNext ? ch.toUpperCase() : ch;
		upperNext = false;
	}
	return out;
};
// node_modules/lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs
var toPascalCase = (string) => {
	const camelCase = toCamelCase(string);
	return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
};
// node_modules/lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs
var mergeClasses = (...classes) => {
	const tokens = /* @__PURE__ */ new Set();
	for (const cls of classes) {
		if (typeof cls !== "string") continue;
		for (const token of cls.split(/\s+/)) if (token) tokens.add(token);
	}
	return [...tokens].join(" ");
};
// node_modules/lucide-react/dist/esm/shared/src/build/defaultAttributes.mjs
var defaultAttributes = {
	xmlns: "http://www.w3.org/2000/svg",
	width: 24,
	height: 24,
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	"stroke-width": 2,
	"stroke-linecap": "round",
	"stroke-linejoin": "round"
};
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs
function isDefined(value) {
	return value !== null && value !== void 0;
}
function buildLucideIconNode(icon, params = {}) {
	const attributeNames = params.attributeNames ?? {};
	const getAttributeName = (attributeName) => attributeNames[attributeName] ?? attributeName;
	const viewBoxWidth = icon.size ?? icon.width ?? defaultAttributes["width"];
	const viewBoxHeight = icon.size ?? icon.height ?? defaultAttributes["height"];
	const aliasClassNames = icon.aliases?.filter((alias) => typeof alias === "string" && alias.trim() !== "").map((alias) => `lucide-${alias}`) ?? [];
	const iconClassNames = [...icon.name ? [`lucide-${icon.name}`] : [], ...aliasClassNames];
	const classNamesFromClassName = params.className?.split(" ").filter(Boolean) ?? [];
	const className = params.includeDefaultClasses === false ? mergeClasses(...classNamesFromClassName) : mergeClasses("lucide", ...iconClassNames, ...classNamesFromClassName);
	let calculatedStrokeWidth = params.strokeWidth ?? defaultAttributes["stroke-width"];
	if (params.absoluteStrokeWidth) {
		const scaled = Number(calculatedStrokeWidth) * Number(icon.size ?? icon.width ?? defaultAttributes["width"]) / Number(params.size ?? params.width ?? defaultAttributes["width"]);
		if (Number.isFinite(scaled)) calculatedStrokeWidth = scaled;
	}
	return [
		"svg",
		{
			...Object.entries(defaultAttributes).reduce((attrs, [attrName, value]) => {
				attrs[getAttributeName(attrName)] = value;
				return attrs;
			}, {}),
			..."color" in params && params.color && { [getAttributeName("stroke")]: params.color },
			..."size" in params && isDefined(params.size) && {
				[getAttributeName("width")]: params.size,
				[getAttributeName("height")]: params.size
			},
			..."width" in params && isDefined(params.width) && { [getAttributeName("width")]: params.width },
			..."height" in params && isDefined(params.height) && { [getAttributeName("height")]: params.height },
			[getAttributeName("stroke-width")]: calculatedStrokeWidth,
			...className && { [getAttributeName("class")]: className },
			[getAttributeName("viewBox")]: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
			...params.hasA11yProp === false ? { [getAttributeName("aria-hidden")]: "true" } : {},
			..."attributes" in params && params.attributes
		},
		icon.node.map((child) => {
			const [name, attrs, children] = child;
			const nextAttrs = params.nonScalingStroke ? {
				[getAttributeName("vector-effect")]: "non-scaling-stroke",
				...attrs
			} : attrs;
			return children ? [
				name,
				nextAttrs,
				children
			] : [name, nextAttrs];
		})
	];
}
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconForReact.mjs
function buildLucideIconForReact(icon, params = {}) {
	return buildLucideIconNode(icon, {
		...params,
		attributeNames: {
			...params.attributeNames,
			class: "className",
			"stroke-width": "strokeWidth",
			"stroke-linecap": "strokeLinecap",
			"stroke-linejoin": "strokeLinejoin",
			"vector-effect": "vectorEffect"
		}
	});
}
// node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
var hasA11yProp = (props) => {
	if (props == null || typeof props !== "object") return false;
	for (const prop in props) if (Object.prototype.hasOwnProperty.call(props, prop) && (prop.startsWith("aria-") || prop === "role" || prop === "title") && props[prop] != null) return true;
	return false;
};
// node_modules/lucide-react/dist/esm/context.mjs
var import_react$1 = /* @__PURE__ */ __toESM(require_react(), 1), import_react = /* @__PURE__ */ __toESM(require_react());
var LucideContext = import_react$1.createContext({});
var useLucideContext = () => import_react$1.useContext(LucideContext);
// node_modules/lucide-react/dist/esm/Icon.mjs
/**
* @license lucide-react v1.96.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Icon = import_react$1.forwardRef(({ color, size, width, height, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className = "", children, iconNode = [], icon = {
	node: iconNode,
	aliases: [],
	size: 24
}, ...rest }, ref) => {
	const { size: contextSize = 24, strokeWidth: contextStrokeWidth = 2, absoluteStrokeWidth: contextAbsoluteStrokeWidth = false, nonScalingStroke: contextNonScalingStroke = false, color: contextColor = "currentColor", className: contextClass = "" } = useLucideContext() ?? {};
	const hasAccessibleProp = hasA11yProp(rest);
	const [name, svgAttributes, builtIconNode = []] = buildLucideIconForReact(icon, {
		color: color ?? contextColor,
		width: width ?? size ?? contextSize,
		height: height ?? size ?? contextSize,
		strokeWidth: strokeWidth ?? contextStrokeWidth,
		absoluteStrokeWidth: absoluteStrokeWidth ?? contextAbsoluteStrokeWidth,
		nonScalingStroke: nonScalingStroke ?? contextNonScalingStroke,
		className: mergeClasses(contextClass, className),
		hasA11yProp: hasAccessibleProp,
		attributes: rest
	});
	return import_react$1.createElement(name, {
		ref,
		...svgAttributes
	}, [...builtIconNode.map(([tag, attrs]) => import_react$1.createElement(tag, attrs)), ...Array.isArray(children) ? children : [children]]);
});
// node_modules/lucide-react/dist/esm/createLucideIcon.mjs
function createLucideIcon(iconDataOrName, iconNode = [], aliases = []) {
	const iconData = typeof iconDataOrName === "string" ? toLucideIconData(iconDataOrName, iconNode, aliases) : iconDataOrName;
	const Component = import_react$1.forwardRef(({ className, ...props }, ref) => import_react$1.createElement(Icon, {
		ref,
		icon: iconData,
		className,
		...props
	}));
	if (iconData.name) Component.displayName = toPascalCase(iconData.name);
	return Component;
}
// node_modules/lucide-react/dist/esm/icons/download.mjs
var __iconData$16 = {
	name: "download",
	size: 24,
	node: [
		["path", {
			d: "M12 15V3",
			key: "m9g1x1"
		}],
		["path", {
			d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
			key: "ih7n3h"
		}],
		["path", {
			d: "m7 10 5 5 5-5",
			key: "brsn70"
		}]
	]
};
__iconData$16.node;
var Download = createLucideIcon(__iconData$16);
// node_modules/lucide-react/dist/esm/icons/eighth-note.mjs
var __iconData$15 = {
	name: "eighth-note",
	size: 24,
	node: [["path", {
		d: "m19 6-5.2-3.9a.5.5 0 0 0-.8.4V18",
		key: "nsdg4r"
	}], ["circle", {
		cx: "9",
		cy: "18",
		r: "4",
		key: "1972g7"
	}]],
	aliases: ["music-2"]
};
__iconData$15.node;
var EighthNote = createLucideIcon(__iconData$15);
// node_modules/lucide-react/dist/esm/icons/folder-plus.mjs
var __iconData$14 = {
	name: "folder-plus",
	size: 24,
	node: [
		["path", {
			d: "M12 10v6",
			key: "1bos4e"
		}],
		["path", {
			d: "M9 13h6",
			key: "1uhe8q"
		}],
		["path", {
			d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
			key: "1kt360"
		}]
	]
};
__iconData$14.node;
var FolderPlus = createLucideIcon(__iconData$14);
// node_modules/lucide-react/dist/esm/icons/list-music.mjs
var __iconData$13 = {
	name: "list-music",
	size: 24,
	node: [
		["path", {
			d: "M16 5H3",
			key: "m91uny"
		}],
		["path", {
			d: "M11 12H3",
			key: "51ecnj"
		}],
		["path", {
			d: "M11 19H3",
			key: "zflm78"
		}],
		["path", {
			d: "M21 16V5",
			key: "yxg4q8"
		}],
		["circle", {
			cx: "18",
			cy: "16",
			r: "3",
			key: "1hluhg"
		}]
	]
};
__iconData$13.node;
var ListMusic = createLucideIcon(__iconData$13);
// node_modules/lucide-react/dist/esm/icons/lock-open.mjs
var __iconData$12 = {
	name: "lock-open",
	size: 24,
	node: [["rect", {
		width: "18",
		height: "11",
		x: "3",
		y: "11",
		rx: "2",
		ry: "2",
		key: "1w4ew1"
	}], ["path", {
		d: "M7 11V7a5 5 0 0 1 9.9-1",
		key: "1mm8w8"
	}]],
	aliases: ["unlock"]
};
__iconData$12.node;
var LockOpen = createLucideIcon(__iconData$12);
// node_modules/lucide-react/dist/esm/icons/lock.mjs
var __iconData$11 = {
	name: "lock",
	size: 24,
	node: [["rect", {
		width: "18",
		height: "11",
		x: "3",
		y: "11",
		rx: "2",
		ry: "2",
		key: "1w4ew1"
	}], ["path", {
		d: "M7 11V7a5 5 0 0 1 10 0v4",
		key: "fwvmzm"
	}]]
};
__iconData$11.node;
var Lock = createLucideIcon(__iconData$11);
// node_modules/lucide-react/dist/esm/icons/mic-vocal.mjs
var __iconData$10 = {
	name: "mic-vocal",
	size: 24,
	node: [
		["path", {
			d: "m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12",
			key: "80a601"
		}],
		["path", {
			d: "M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2s-2.775-3.369-1.5-4.5",
			key: "1oao5f"
		}],
		["circle", {
			cx: "16",
			cy: "7",
			r: "5",
			key: "d08jfb"
		}]
	],
	aliases: ["mic-2"]
};
__iconData$10.node;
var MicVocal = createLucideIcon(__iconData$10);
// node_modules/lucide-react/dist/esm/icons/pause.mjs
var __iconData$9 = {
	name: "pause",
	size: 24,
	node: [["rect", {
		x: "14",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "kaeet6"
	}], ["rect", {
		x: "5",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "1wsw3u"
	}]]
};
__iconData$9.node;
var Pause = createLucideIcon(__iconData$9);
// node_modules/lucide-react/dist/esm/icons/play.mjs
var __iconData$8 = {
	name: "play",
	size: 24,
	node: [["path", {
		d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
		key: "10ikf1"
	}]]
};
__iconData$8.node;
var Play = createLucideIcon(__iconData$8);
// node_modules/lucide-react/dist/esm/icons/plus.mjs
var __iconData$7 = {
	name: "plus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "M12 5v14",
		key: "s699le"
	}]]
};
__iconData$7.node;
var Plus = createLucideIcon(__iconData$7);
// node_modules/lucide-react/dist/esm/icons/search.mjs
var __iconData$6 = {
	name: "search",
	size: 24,
	node: [["path", {
		d: "m21 21-4.34-4.34",
		key: "14j7rj"
	}], ["circle", {
		cx: "11",
		cy: "11",
		r: "8",
		key: "4ej97u"
	}]]
};
__iconData$6.node;
var Search = createLucideIcon(__iconData$6);
// node_modules/lucide-react/dist/esm/icons/skip-back.mjs
var __iconData$5 = {
	name: "skip-back",
	size: 24,
	node: [["path", {
		d: "M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z",
		key: "15892j"
	}], ["path", {
		d: "M3 20V4",
		key: "1ptbpl"
	}]]
};
__iconData$5.node;
var SkipBack = createLucideIcon(__iconData$5);
// node_modules/lucide-react/dist/esm/icons/skip-forward.mjs
var __iconData$4 = {
	name: "skip-forward",
	size: 24,
	node: [["path", {
		d: "M21 4v16",
		key: "7j8fe9"
	}], ["path", {
		d: "M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z",
		key: "zs4d6"
	}]]
};
__iconData$4.node;
var SkipForward = createLucideIcon(__iconData$4);
// node_modules/lucide-react/dist/esm/icons/sliders-vertical.mjs
var __iconData$3 = {
	name: "sliders-vertical",
	size: 24,
	node: [
		["path", {
			d: "M10 8h4",
			key: "1sr2af"
		}],
		["path", {
			d: "M12 21v-9",
			key: "17s77i"
		}],
		["path", {
			d: "M12 8V3",
			key: "13r4qs"
		}],
		["path", {
			d: "M17 16h4",
			key: "h1uq16"
		}],
		["path", {
			d: "M19 12V3",
			key: "o1uvq1"
		}],
		["path", {
			d: "M19 21v-5",
			key: "qua636"
		}],
		["path", {
			d: "M3 14h4",
			key: "bcjad9"
		}],
		["path", {
			d: "M5 10V3",
			key: "cb8scm"
		}],
		["path", {
			d: "M5 21v-7",
			key: "1w1uti"
		}]
	],
	aliases: ["sliders"]
};
__iconData$3.node;
var SlidersVertical = createLucideIcon(__iconData$3);
// node_modules/lucide-react/dist/esm/icons/trash.mjs
var __iconData$2 = {
	name: "trash",
	size: 24,
	node: [
		["path", {
			d: "M10 11v6",
			key: "nco0om"
		}],
		["path", {
			d: "M14 11v6",
			key: "outv1u"
		}],
		["path", {
			d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
			key: "miytrc"
		}],
		["path", {
			d: "M3 6h18",
			key: "d0wm0j"
		}],
		["path", {
			d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
			key: "e791ji"
		}]
	],
	aliases: ["trash-2"]
};
__iconData$2.node;
var Trash = createLucideIcon(__iconData$2);
// node_modules/lucide-react/dist/esm/icons/upload.mjs
var __iconData$1 = {
	name: "upload",
	size: 24,
	node: [
		["path", {
			d: "M12 3v12",
			key: "1x0j5s"
		}],
		["path", {
			d: "m17 8-5-5-5 5",
			key: "7q97r8"
		}],
		["path", {
			d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
			key: "ih7n3h"
		}]
	]
};
__iconData$1.node;
var Upload = createLucideIcon(__iconData$1);
// node_modules/lucide-react/dist/esm/icons/volume-2.mjs
var __iconData = {
	name: "volume-2",
	size: 24,
	node: [
		["path", {
			d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
			key: "uqj9uw"
		}],
		["path", {
			d: "M16 9a5 5 0 0 1 0 6",
			key: "1q6k2b"
		}],
		["path", {
			d: "M19.364 18.364a9 9 0 0 0 0-12.728",
			key: "ijwkga"
		}]
	]
};
__iconData.node;
var Volume2 = createLucideIcon(__iconData);
// src/renderer/src/components/Sidebar.tsx
var import_client = /* @__PURE__ */ __toESM(require_client());
var import_jsx_runtime = require_jsx_runtime();
var rowStyle = {
	display: "flex",
	alignItems: "center",
	gap: 8,
	padding: "7px 10px",
	borderRadius: 8,
	cursor: "pointer",
	fontSize: 13,
	color: "var(--text-dim)",
	transition: "background .12s, color .12s"
};
function Sidebar({ playlists, active, onSelect, onChanged }) {
	const [creating, setCreating] = import_react.useState(false);
	const [name, setName] = import_react.useState("");
	const inputRef = import_react.useRef(null);
	import_react.useEffect(() => {
		if (creating) inputRef.current?.focus();
	}, [creating]);
	async function confirmCreate() {
		const v = name.trim();
		if (!v) {
			setCreating(false);
			setName("");
			return;
		}
		await window.api.playlist.create(v);
		setCreating(false);
		setName("");
		onChanged();
	}
	function onKeyDown(e) {
		if (e.key === "Enter") {
			e.preventDefault();
			confirmCreate();
		} else if (e.key === "Escape") {
			setCreating(false);
			setName("");
		}
	}
	async function removePlaylist(id, e) {
		e.stopPropagation();
		if (!confirm("删除该歌单？")) return;
		await window.api.playlist.remove(id);
		onChanged();
	}
	async function importM3u() {
		const res = await window.api.playlist.importM3u();
		if (res) {
			alert(`导入 ${res.imported} 首`);
			onChanged();
		}
	}
	return /* @__PURE__ */ import_jsx_runtime.jsxs("aside", {
		style: {
			width: 210,
			borderRight: "1px solid var(--border)",
			background: "var(--bg-elev)",
			padding: "14px 10px",
			display: "flex",
			flexDirection: "column",
			gap: 4,
			overflow: "auto"
		},
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				onClick: () => onSelect({ kind: "library" }),
				style: {
					...rowStyle,
					background: active.kind === "library" ? "var(--bg-active)" : "transparent",
					color: active.kind === "library" ? "var(--text)" : "var(--text-dim)"
				},
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(EighthNote, { size: 16 }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "曲库" })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				style: {
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					fontSize: 11,
					letterSpacing: "0.06em",
					textTransform: "uppercase",
					color: "var(--text-faint)",
					margin: "14px 0 6px",
					padding: "0 4px"
				},
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "歌单" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					onClick: () => setCreating(true),
					title: "新建歌单",
					style: {
						background: "transparent",
						border: "none",
						color: "var(--text-dim)",
						cursor: "pointer",
						padding: 2,
						display: "flex",
						alignItems: "center"
					},
					children: /* @__PURE__ */ import_jsx_runtime.jsx(Plus, { size: 14 })
				})]
			}),
			creating && /* @__PURE__ */ import_jsx_runtime.jsx("input", {
				ref: inputRef,
				className: "input",
				value: name,
				onChange: (e) => setName(e.target.value),
				onKeyDown,
				onBlur: () => {
					setCreating(false);
					setName("");
				},
				placeholder: "歌单名称，回车创建",
				style: {
					padding: "6px 8px",
					fontSize: 12,
					marginBottom: 4
				}
			}),
			playlists.map((p) => {
				const on = active.kind === "playlist" && active.id === p.id;
				return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					onClick: () => onSelect({
						kind: "playlist",
						id: p.id,
						name: p.name
					}),
					style: {
						...rowStyle,
						background: on ? "var(--bg-active)" : "transparent",
						color: on ? "var(--text)" : "var(--text-dim)"
					},
					onMouseEnter: (e) => {
						const del = e.currentTarget.querySelector(".del");
						if (del) del.style.opacity = "1";
					},
					onMouseLeave: (e) => {
						const del = e.currentTarget.querySelector(".del");
						if (del) del.style.opacity = "0";
					},
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx(ListMusic, {
							size: 15,
							style: {
								flexShrink: 0,
								color: "var(--text-faint)"
							}
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							style: {
								flex: 1,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: p.name
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "del",
							onClick: (e) => removePlaylist(p.id, e),
							title: "删除歌单",
							style: {
								display: "flex",
								alignItems: "center",
								color: "var(--text-faint)",
								opacity: 0,
								transition: "opacity .12s"
							},
							children: /* @__PURE__ */ import_jsx_runtime.jsx(Trash, { size: 13 })
						})
					]
				}, p.id);
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", { style: { flex: 1 } }),
			/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
				className: "btn",
				onClick: importM3u,
				style: {
					justifyContent: "flex-start",
					width: "100%"
				},
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(Upload, { size: 15 }), "导入 M3U"]
			})
		]
	});
}
// node_modules/zustand/esm/vanilla.mjs
var createStoreImpl = (createState) => {
	let state;
	const listeners = /* @__PURE__ */ new Set();
	const setState = (partial, replace) => {
		const nextState = typeof partial === "function" ? partial(state) : partial;
		if (!Object.is(nextState, state)) {
			const previousState = state;
			state = (replace != null ? replace : typeof nextState !== "object" || nextState === null) ? nextState : Object.assign({}, state, nextState);
			listeners.forEach((listener) => listener(state, previousState));
		}
	};
	const getState = () => state;
	const getInitialState = () => initialState;
	const subscribe = (listener) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	};
	const api = {
		setState,
		getState,
		getInitialState,
		subscribe
	};
	const initialState = state = createState(setState, getState, api);
	return api;
};
var createStore = ((createState) => createState ? createStoreImpl(createState) : createStoreImpl);
// node_modules/zustand/esm/react.mjs
var identity = (arg) => arg;
function useStore(api, selector = identity) {
	const slice = import_react$1.useSyncExternalStore(api.subscribe, import_react$1.useCallback(() => selector(api.getState()), [api, selector]), () => selector(api.getInitialState()));
	import_react$1.useDebugValue(slice);
	return slice;
}
var createImpl = (createState) => {
	const api = createStore(createState);
	const useBoundStore = (selector) => useStore(api, selector);
	Object.assign(useBoundStore, api);
	return useBoundStore;
};
var create = ((createState) => createState ? createImpl(createState) : createImpl);
// src/renderer/src/store/player.ts
var audio = null;
function getAudio() {
	if (!audio) {
		audio = new Audio();
		audio.preload = "metadata";
	}
	return audio;
}
var lyricTimer = null;
var lastSeekAt = 0;
function startLyricClock() {
	if (lyricTimer) return;
	lyricTimer = setInterval(() => {
		const a = getAudio();
		if (a.paused || a.ended) return;
		if (a.seeking) return;
		if (Date.now() - lastSeekAt < 500) return;
		window.api?.lyrics?.pushTime(a.currentTime * 1e3);
	}, 100);
}
function stopLyricClock() {
	if (lyricTimer) {
		clearInterval(lyricTimer);
		lyricTimer = null;
	}
}
if (typeof window !== "undefined") window.addEventListener("beforeunload", stopLyricClock);
var usePlayer = create((set, get) => {
	const a = getAudio();
	a.addEventListener("timeupdate", () => {
		if (a.seeking) return;
		if (Date.now() - lastSeekAt < 500) return;
		set({ time: a.currentTime * 1e3 });
	});
	a.addEventListener("loadedmetadata", () => {
		if (Number.isFinite(a.duration)) {
			const ms = a.duration * 1e3;
			set({ duration: ms });
			window.api?.lyrics?.pushDuration(ms);
		}
	});
	a.addEventListener("play", () => set({ playing: true }));
	a.addEventListener("pause", () => set({ playing: false }));
	a.addEventListener("ended", () => {
		if (get().mode === "repeat-one") {
			a.currentTime = 0;
			a.play().catch(() => {});
		} else get().next();
	});
	a.addEventListener("error", () => {
		console.error("[audio] error", a.error, "src=", a.src);
	});
	startLyricClock();
	return {
		queue: [],
		index: -1,
		playing: false,
		time: 0,
		duration: 0,
		volume: .8,
		mode: "order",
		playAt: (queue, index) => {
			const t = queue[index];
			if (!t) return;
			a.src = window.api.toMediaUrl(t.path);
			a.volume = get().volume;
			window.api.lyrics.setTrack(t.id);
			window.api.lyrics.pushDuration(0);
			lastSeekAt = 0;
			a.play().catch(console.error);
			set({
				queue,
				index,
				time: 0,
				duration: 0
			});
		},
		toggle: () => {
			const a2 = getAudio();
			a2.paused ? a2.play().catch(() => {}) : a2.pause();
		},
		next: () => {
			const { queue, index, mode } = get();
			if (!queue.length) return;
			let ni;
			if (mode === "shuffle") ni = Math.floor(Math.random() * queue.length);
			else {
				ni = index + 1;
				if (ni >= queue.length) {
					if (mode === "order") {
						getAudio().pause();
						return;
					}
					ni = 0;
				}
			}
			get().playAt(queue, ni);
		},
		prev: () => {
			const { queue, index } = get();
			if (!queue.length) return;
			get().playAt(queue, index <= 0 ? queue.length - 1 : index - 1);
		},
		seek: (ms) => {
			const a2 = getAudio();
			if (a2.readyState < 1 || !Number.isFinite(a2.duration)) {
				console.warn("[seek] audio not ready, ignored. readyState=", a2.readyState);
				return;
			}
			const target = Math.max(0, Math.min(ms, a2.duration * 1e3));
			a2.currentTime = target / 1e3;
			lastSeekAt = Date.now();
			set({ time: target });
			window.api?.lyrics?.pushTime(target);
		},
		setVolume: (v) => {
			getAudio().volume = v;
			set({ volume: v });
		},
		setMode: (m) => set({ mode: m })
	};
});
// src/renderer/src/hooks/useCurrentLyric.ts
function useCurrentLyric() {
	const curId = usePlayer((s) => s.queue[s.index]?.id);
	const [lines, setLines] = import_react.useState([]);
	const [idx, setIdx] = import_react.useState(-1);
	import_react.useEffect(() => {
		let cancelled = false;
		setLines([]);
		setIdx(-1);
		if (!curId) return;
		window.api.lyrics.get(curId).then((res) => {
			if (cancelled) return;
			setLines(res ? parseLrc(res.lrc) : []);
		});
		return () => {
			cancelled = true;
		};
	}, [curId]);
	import_react.useEffect(() => {
		return usePlayer.subscribe((state, prev) => {
			if (state.time === prev.time) return;
			setIdx((prevIdx) => {
				const i = findLineIndex(lines, state.time);
				return i === prevIdx ? prevIdx : i;
			});
		});
	}, [lines]);
	return idx >= 0 && lines[idx] ? lines[idx].text : "";
}
// src/renderer/src/components/PlayerBar.tsx
function fmt$2(ms) {
	const s = Math.floor(ms / 1e3);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function PlayerBar() {
	const queue = usePlayer((s) => s.queue);
	const index = usePlayer((s) => s.index);
	const playing = usePlayer((s) => s.playing);
	const duration = usePlayer((s) => s.duration);
	const volume = usePlayer((s) => s.volume);
	const mode = usePlayer((s) => s.mode);
	const toggle = usePlayer((s) => s.toggle);
	const next = usePlayer((s) => s.next);
	const prev = usePlayer((s) => s.prev);
	const seek = usePlayer((s) => s.seek);
	const setVolume = usePlayer((s) => s.setVolume);
	const setMode = usePlayer((s) => s.setMode);
	const cur = queue[index];
	const [lyricsOn, setLyricsOn] = import_react.useState(false);
	const [locked, setLocked] = import_react.useState(true);
	const [showSettings, setShowSettings] = import_react.useState(false);
	import_react.useEffect(() => {
		window.api.desktopLyrics.isOpen().then(setLyricsOn);
		window.api.desktopLyrics.onState(setLyricsOn);
	}, []);
	async function toggleLyrics() {
		const on = await window.api.desktopLyrics.toggle();
		setLyricsOn(on);
	}
	async function toggleLock() {
		const n = !locked;
		setLocked(n);
		await window.api.desktopLyrics.setLocked(n);
	}
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		style: {
			position: "relative",
			borderTop: "1px solid var(--border)",
			background: "linear-gradient(180deg, #14141a, #0e0e11)",
			padding: "12px 18px",
			display: "grid",
			gridTemplateColumns: "minmax(180px, 260px) 1fr minmax(180px, 260px)",
			alignItems: "center",
			gap: 20
		},
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 12,
					minWidth: 0
				},
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					style: {
						width: 48,
						height: 48,
						borderRadius: 10,
						flexShrink: 0,
						background: "linear-gradient(135deg, #2a2a35, #1a1a22)",
						border: "1px solid var(--border)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						color: "var(--text-faint)",
						fontSize: 18
					},
					children: "♪"
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					style: { minWidth: 0 },
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							style: {
								fontSize: 13,
								fontWeight: 600,
								color: "var(--text)",
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: cur ? cur.title : "未播放"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							style: {
								fontSize: 11,
								color: "var(--text-dim)",
								marginTop: 3,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: cur ? cur.artist || "未知艺术家" : "选择一首歌开始播放"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx(NowLyric, {})
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				style: {
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: 8
				},
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8
					},
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							className: "btn icon ghost",
							onClick: prev,
							title: "上一首",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(SkipBack, {
								size: 18,
								fill: "currentColor",
								strokeWidth: 1.5
							})
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							className: "btn primary-round",
							onClick: toggle,
							title: playing ? "暂停" : "播放",
							children: playing ? /* @__PURE__ */ import_jsx_runtime.jsx(Pause, {
								size: 18,
								fill: "#fff"
							}) : /* @__PURE__ */ import_jsx_runtime.jsx(Play, {
								size: 18,
								fill: "#fff",
								style: { marginLeft: 2 }
							})
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							className: "btn icon ghost",
							onClick: next,
							title: "下一首",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(SkipForward, {
								size: 18,
								fill: "currentColor",
								strokeWidth: 1.5
							})
						})
					]
				}), /* @__PURE__ */ import_jsx_runtime.jsx(ProgressBar, {
					duration,
					seek
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					justifyContent: "flex-end",
					gap: 8
				},
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
						value: mode,
						onChange: (e) => setMode(e.target.value),
						title: "播放模式",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "order",
								children: "顺序"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "repeat-all",
								children: "列表循环"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "repeat-one",
								children: "单曲循环"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "shuffle",
								children: "随机"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6
						},
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Volume2, {
							size: 15,
							style: { color: "var(--text-dim)" }
						}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
							type: "range",
							className: "progress",
							min: 0,
							max: 1,
							step: .01,
							value: volume,
							onChange: (e) => setVolume(Number(e.target.value)),
							style: {
								width: 64,
								"--p": `${volume * 100}%`
							}
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						className: `btn icon ${lyricsOn ? "active" : ""}`,
						onClick: toggleLyrics,
						title: "桌面歌词",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(MicVocal, { size: 16 })
					}),
					lyricsOn && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						className: `btn icon ${locked ? "" : "active"}`,
						onClick: toggleLock,
						title: locked ? "已锁定" : "可拖动",
						children: locked ? /* @__PURE__ */ import_jsx_runtime.jsx(Lock, { size: 16 }) : /* @__PURE__ */ import_jsx_runtime.jsx(LockOpen, { size: 16 })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						className: `btn icon ${showSettings ? "active" : ""}`,
						onClick: () => setShowSettings((v) => !v),
						title: "歌词样式",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(SlidersVertical, { size: 16 })
					}),
					showSettings && /* @__PURE__ */ import_jsx_runtime.jsx(LyricsSettings, { onClose: () => setShowSettings(false) })
				]
			})
		]
	});
}
function ProgressBar({ duration, seek }) {
	const seekRef = import_react.useRef(null);
	const draggingRef = import_react.useRef(false);
	const [dragLabel, setDragLabel] = import_react.useState(null);
	const [displayTime, setDisplayTime] = import_react.useState(0);
	import_react.useEffect(() => {
		return usePlayer.subscribe((state, prev) => {
			if (state.time === prev.time) return;
			const t = state.time;
			setDisplayTime(t);
			if (draggingRef.current) return;
			const el = seekRef.current;
			if (!el) return;
			const max = duration || 1;
			const v = Math.max(0, Math.min(t, max));
			el.value = String(v);
			el.style.setProperty("--p", `${v / max * 100}%`);
		});
	}, [duration]);
	import_react.useEffect(() => {
		const el = seekRef.current;
		if (!el) return;
		const t = usePlayer.getState().time;
		const max = duration || 1;
		const v = Math.max(0, Math.min(t, max));
		el.max = String(max);
		el.value = String(v);
		el.style.setProperty("--p", `${v / max * 100}%`);
	}, [duration]);
	function onDown(e) {
		draggingRef.current = true;
		try {
			e.currentTarget.setPointerCapture(e.pointerId);
		} catch {}
		setDragLabel(Number(e.currentTarget.value));
	}
	function onChange(e) {
		const v = Number(e.target.value);
		e.currentTarget.style.setProperty("--p", `${v / (duration || 1) * 100}%`);
		if (draggingRef.current) setDragLabel(v);
		else {
			seek(v);
			setDisplayTime(v);
		}
	}
	function onUp(e) {
		if (!draggingRef.current) return;
		draggingRef.current = false;
		const v = Number(e.currentTarget.value);
		setDragLabel(null);
		seek(v);
		setDisplayTime(v);
	}
	const shown = dragLabel ?? displayTime;
	const pct = duration ? Math.min(100, shown / duration * 100) : 0;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		style: {
			display: "flex",
			alignItems: "center",
			gap: 10,
			width: "100%",
			maxWidth: 560
		},
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("span", {
				style: timeStyle,
				children: fmt$2(shown)
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				ref: seekRef,
				type: "range",
				className: "progress",
				min: 0,
				max: duration || 1,
				defaultValue: 0,
				onPointerDown: onDown,
				onChange,
				onPointerUp: onUp,
				onPointerCancel: onUp,
				style: {
					flex: 1,
					"--p": `${pct}%`
				}
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("span", {
				style: timeStyle,
				children: fmt$2(duration)
			})
		]
	});
}
var timeStyle = {
	fontSize: 11,
	color: "var(--text-faint)",
	width: 36,
	fontVariantNumeric: "tabular-nums",
	textAlign: "center"
};
function NowLyric() {
	const lyric = useCurrentLyric();
	if (!lyric) return null;
	return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		style: {
			fontSize: 11,
			color: "var(--accent-2)",
			marginTop: 2,
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		},
		children: lyric
	});
}
function LyricsSettings({ onClose }) {
	const [cfg, setCfg] = import_react.useState(null);
	import_react.useEffect(() => {
		window.api.lyricsConfig.get().then(setCfg);
	}, []);
	const patch = async (p) => {
		const next = await window.api.lyricsConfig.set(p);
		setCfg(next);
	};
	if (!cfg) return null;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "panel",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "panel-title",
				children: "桌面歌词样式"
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "字号" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "range",
						min: 18,
						max: 48,
						step: 1,
						value: cfg.fontSize,
						onChange: (e) => patch({ fontSize: Number(e.target.value) })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "val",
						children: cfg.fontSize
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "文字颜色" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "color",
						value: cfg.color,
						onChange: (e) => patch({ color: e.target.value })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						style: { marginLeft: 8 },
						children: "下一行"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "color",
						value: "#9b9ba8",
						onChange: (e) => patch({ nextColor: e.target.value })
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "整体不透明度" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "range",
						min: .3,
						max: 1,
						step: .05,
						value: cfg.opacity,
						onChange: (e) => patch({ opacity: Number(e.target.value) })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "val",
						children: [Math.round(cfg.opacity * 100), "%"]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
					type: "checkbox",
					checked: cfg.hasBg,
					onChange: (e) => patch({ hasBg: e.target.checked })
				}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "显示背景卡片" })]
			}),
			cfg.hasBg && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "背景不透明度" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "range",
						min: 0,
						max: .9,
						step: .05,
						value: cfg.bgOpacity,
						onChange: (e) => patch({ bgOpacity: Number(e.target.value) })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "val",
						children: [Math.round(cfg.bgOpacity * 100), "%"]
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "背景模糊" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "range",
						min: 0,
						max: 32,
						step: 1,
						value: cfg.bgBlur,
						onChange: (e) => patch({ bgBlur: Number(e.target.value) })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "val",
						children: cfg.bgBlur
					})
				]
			})] }),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
					type: "checkbox",
					checked: cfg.glow,
					onChange: (e) => patch({ glow: e.target.checked })
				}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "文字发光" })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
					type: "checkbox",
					checked: cfg.lineProgress,
					onChange: (e) => patch({ lineProgress: e.target.checked })
				}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "歌词下方进度条" })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
				className: "row",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "切换动画" }), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
					value: cfg.animation,
					onChange: (e) => patch({ animation: e.target.value }),
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("option", {
							value: "fade",
							children: "淡入"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("option", {
							value: "slide",
							children: "滑入"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("option", {
							value: "bounce",
							children: "弹跳"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("option", {
							value: "shake",
							children: "抖动"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("option", {
							value: "none",
							children: "无"
						})
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				style: { textAlign: "right" },
				children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					className: "btn",
					onClick: onClose,
					children: "关闭"
				})
			})
		]
	});
}
// src/renderer/src/views/LibraryView.tsx
function fmt$1(ms) {
	if (!ms) return "--:--";
	const s = Math.round(ms / 1e3);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function LibraryView({ playlists, onChanged }) {
	const [tracks, setTracks] = import_react.useState([]);
	const [q, setQ] = import_react.useState("");
	const [scanning, setScanning] = import_react.useState(false);
	const playAt = usePlayer((s) => s.playAt);
	const currentId = usePlayer((s) => s.queue[s.index]?.id);
	const load = import_react.useCallback(async (query) => {
		setTracks(await window.api.library.query(query));
	}, []);
	import_react.useEffect(() => {
		const t = setTimeout(() => load(q), 250);
		return () => clearTimeout(t);
	}, [q, load]);
	async function scan() {
		setScanning(true);
		const r = await window.api.library.pickAndScan();
		setScanning(false);
		if (r) {
			await load(q);
			onChanged();
		}
	}
	async function addTo(pid, tid) {
		await window.api.playlist.addTracks(pid, [tid]);
		onChanged();
	}
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			height: "100%",
			minHeight: 0
		},
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			style: {
				padding: "16px 16px 12px",
				display: "flex",
				gap: 10,
				alignItems: "center",
				borderBottom: "1px solid var(--border)",
				background: "transparent",
				flexShrink: 0
			},
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					className: "btn primary",
					onClick: scan,
					disabled: scanning,
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(FolderPlus, { size: 15 }), scanning ? "扫描中…" : "扫描目录"]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					style: {
						position: "relative",
						flex: 1
					},
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(Search, {
						size: 15,
						style: {
							position: "absolute",
							left: 10,
							top: "50%",
							transform: "translateY(-50%)",
							color: "var(--text-faint)",
							pointerEvents: "none"
						}
					}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
						className: "input",
						value: q,
						onChange: (e) => setQ(e.target.value),
						placeholder: "搜索标题 / 艺术家 / 专辑",
						style: {
							width: "100%",
							paddingLeft: 32
						}
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					style: {
						color: "var(--text-faint)",
						fontSize: 12,
						whiteSpace: "nowrap"
					},
					children: [tracks.length, " 首"]
				})
			]
		}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
			style: {
				flex: 1,
				overflow: "auto",
				padding: "8px 16px 16px",
				minHeight: 0
			},
			children: tracks.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				style: {
					textAlign: "center",
					color: "var(--text-faint)",
					padding: "60px 0",
					fontSize: 13
				},
				children: "曲库为空，点击「扫描目录」添加音乐"
			}) : /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
				className: "track-table",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("th", {
						className: "idx",
						children: "#"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "标题" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "艺术家" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "专辑" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "时长" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", {})
				] }) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", { children: tracks.map((t, i) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
					className: currentId === t.id ? "playing" : "",
					onDoubleClick: () => playAt(tracks, i),
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("td", {
							className: "idx",
							children: i + 1
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", {
							className: "title",
							children: t.title
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: t.artist || "—" }),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: t.album || "—" }),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: fmt$1(t.duration_ms) }),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
							onChange: (e) => {
								if (e.target.value) {
									addTo(Number(e.target.value), t.id);
									e.target.value = "";
								}
							},
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "",
								children: "加入歌单…"
							}), playlists.map((p) => /* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: p.id,
								children: p.name
							}, p.id))]
						}) })
					]
				}, t.id)) })]
			})
		})]
	});
}
// src/renderer/src/views/PlaylistView.tsx
function fmt(ms) {
	if (!ms) return "--:--";
	const s = Math.round(ms / 1e3);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function PlaylistView({ playlistId, name, onChanged }) {
	const [tracks, setTracks] = import_react.useState([]);
	const [dragId, setDragId] = import_react.useState(null);
	const playAt = usePlayer((s) => s.playAt);
	const currentId = usePlayer((s) => s.queue[s.index]?.id);
	const load = import_react.useCallback(async () => {
		setTracks(await window.api.playlist.tracks(playlistId));
	}, [playlistId]);
	import_react.useEffect(() => {
		load();
	}, [load]);
	async function removeTrack(tid) {
		await window.api.playlist.removeTrack(playlistId, tid);
		await load();
		onChanged();
	}
	async function drop(targetId) {
		if (dragId == null || dragId === targetId) return;
		const ids = tracks.map((t) => t.id);
		const from = ids.indexOf(dragId);
		if (from < 0) return;
		ids.splice(from, 1);
		const to = ids.indexOf(targetId);
		if (to < 0) return;
		ids.splice(to, 0, dragId);
		await window.api.playlist.reorder(playlistId, ids);
		setDragId(null);
		await load();
	}
	async function exportM3u() {
		const p = await window.api.playlist.exportM3u(playlistId);
		if (p) alert("已导出到 " + p);
	}
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			height: "100%",
			minHeight: 0
		},
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			style: {
				padding: "16px 16px 12px",
				display: "flex",
				justifyContent: "space-between",
				alignItems: "center",
				borderBottom: "1px solid var(--border)",
				flexShrink: 0
			},
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
				style: {
					margin: 0,
					fontSize: 18,
					color: "var(--text)"
				},
				children: [name, /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					style: {
						color: "var(--text-faint)",
						fontSize: 12,
						marginLeft: 8,
						fontWeight: 400
					},
					children: [tracks.length, " 首"]
				})]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
				className: "btn",
				onClick: exportM3u,
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { size: 15 }), " 导出 M3U"]
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
			style: {
				flex: 1,
				overflow: "auto",
				padding: "8px 16px 16px",
				minHeight: 0
			},
			children: tracks.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				style: {
					textAlign: "center",
					color: "var(--text-faint)",
					padding: "60px 0",
					fontSize: 13
				},
				children: "歌单为空，从曲库添加歌曲"
			}) : /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
				className: "track-table",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("th", {
						className: "idx",
						children: "#"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "标题" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "艺术家" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", { children: "时长" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("th", {})
				] }) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", { children: tracks.map((t, i) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
					draggable: true,
					onDragStart: () => setDragId(t.id),
					onDragOver: (e) => e.preventDefault(),
					onDrop: () => drop(t.id),
					onDoubleClick: () => playAt(tracks, i),
					className: currentId === t.id ? "playing" : "",
					style: { cursor: "grab" },
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("td", {
							className: "idx",
							children: i + 1
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", {
							className: "title",
							children: t.title
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: t.artist || "—" }),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: fmt(t.duration_ms) }),
						/* @__PURE__ */ import_jsx_runtime.jsx("td", { children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							className: "btn icon ghost",
							onClick: () => removeTrack(t.id),
							title: "移除",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(Trash, { size: 14 })
						}) })
					]
				}, t.id)) })]
			})
		})]
	});
}
// src/renderer/src/App.tsx
function App() {
	const [playlists, setPlaylists] = import_react.useState([]);
	const [view, setView] = import_react.useState({ kind: "library" });
	const [tick, setTick] = import_react.useState(0);
	const refresh = () => setTick((t) => t + 1);
	import_react.useEffect(() => {
		window.api.playlist.list().then(setPlaylists);
	}, [tick]);
	import_react.useEffect(() => {
		window.api.lyrics.onWindowReady(() => {
			const { queue, index, time, duration } = usePlayer.getState();
			const cur = queue[index];
			if (cur) window.api.lyrics.setTrack(cur.id);
			window.api.lyrics.pushDuration(duration);
			window.api.lyrics.pushTime(time);
		});
	}, []);
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			height: "100vh",
			background: "radial-gradient(1200px 600px at 20% -10%, #0c1d28, #0e0e11 60%)",
			color: "var(--text)",
			fontFamily: "system-ui"
		},
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			style: {
				flex: 1,
				display: "flex",
				overflow: "hidden",
				minHeight: 0
			},
			children: [/* @__PURE__ */ import_jsx_runtime.jsx(Sidebar, {
				playlists,
				active: view,
				onSelect: setView,
				onChanged: refresh
			}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				style: {
					flex: 1,
					overflow: "hidden",
					display: "flex",
					flexDirection: "column",
					minWidth: 0
				},
				children: view.kind === "library" ? /* @__PURE__ */ import_jsx_runtime.jsx(LibraryView, {
					playlists,
					onChanged: refresh
				}) : /* @__PURE__ */ import_jsx_runtime.jsx(PlaylistView, {
					playlistId: view.id,
					name: view.name,
					onChanged: refresh
				}, view.id)
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsx(PlayerBar, {})]
	});
}
// src/renderer/src/main.tsx
import_client.createRoot(document.getElementById("root")).render(/* @__PURE__ */ import_jsx_runtime.jsx(import_react.StrictMode, { children: /* @__PURE__ */ import_jsx_runtime.jsx(App, {}) }));
