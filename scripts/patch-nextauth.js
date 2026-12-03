const fs = require("node:fs");
const path = require("node:path");

function patchParseUrl() {
	const parseUrlPath = path.join(
		__dirname,
		"..",
		"node_modules",
		"next-auth",
		"utils",
		"parse-url.js",
	);

	if (!fs.existsSync(parseUrlPath)) {
		console.log("[patch-nextauth] parse-url.js not found, skipping");
		return;
	}

	const robustParseUrl = `"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = parseUrl;
function parseUrl(url) {
  const defaultHost = process.env.VERCEL_URL
    ? "https://" + process.env.VERCEL_URL
    : "http://localhost:3000";
  const defaultUrl = new URL(defaultHost + "/api/auth");
  let _url;
  try {
    if (
      typeof url === "string" &&
      url.trim().length > 0 &&
      url.trim() !== "undefined" &&
      url.trim() !== "null"
    ) {
      let trimmed = url.trim();
      if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
        trimmed = "https://" + trimmed;
      }
      _url = new URL(trimmed);
    } else {
      _url = defaultUrl;
    }
  } catch (_e) {
    _url = defaultUrl;
  }
  const path = (_url.pathname === "/" ? defaultUrl.pathname : _url.pathname).replace(/\\/$/, "");
  const base = "" + _url.origin + path;
  return {
    origin: _url.origin,
    host: _url.host,
    path: path,
    base: base,
    toString: function() { return base; }
  };
}
`;

	fs.writeFileSync(parseUrlPath, robustParseUrl, "utf8");
	console.log("[patch-nextauth] successfully patched parse-url.js");
}

function patchJwtDecode() {
	const jwtPath = path.join(
		__dirname,
		"..",
		"node_modules",
		"next-auth",
		"jwt",
		"index.js",
	);

	if (!fs.existsSync(jwtPath)) {
		console.log("[patch-nextauth] jwt/index.js not found, skipping");
		return;
	}

	let content = fs.readFileSync(jwtPath, "utf8");

	if (!content.includes("/* patched safe decode */")) {
		const targetDecode = `async function decode(params) {
  const {
    token,
    secret,
    salt = ""
  } = params;
  if (!token) return null;
  const encryptionSecret = await getDerivedEncryptionKey(secret, salt);
  const {
    payload
  } = await (0, _jose.jwtDecrypt)(token, encryptionSecret, {
    clockTolerance: 15
  });
  return payload;
}`;

		const safeDecode = `async function decode(params) {
  /* patched safe decode */
  const {
    token,
    secret,
    salt = ""
  } = params;
  if (!token) return null;
  try {
    const encryptionSecret = await getDerivedEncryptionKey(secret, salt);
    const {
      payload
    } = await (0, _jose.jwtDecrypt)(token, encryptionSecret, {
      clockTolerance: 15
    });
    return payload;
  } catch (_e) {
    return null;
  }
}`;

		if (content.includes(targetDecode)) {
			content = content.replace(targetDecode, safeDecode);
			fs.writeFileSync(jwtPath, content, "utf8");
			console.log("[patch-nextauth] successfully patched jwt decode");
		} else {
			console.log(
				"[patch-nextauth] target decode pattern not matched, skipping jwt patch",
			);
		}
	} else {
		console.log("[patch-nextauth] jwt decode already patched");
	}
}

try {
	patchParseUrl();
	patchJwtDecode();
} catch (err) {
	console.error("[patch-nextauth] error patching next-auth:", err);
}
