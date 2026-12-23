import { readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import manifest from "./package.json";

/**
 * 配信側がモジュール名として使う値
 */
const MODULE_ID = manifest.name;

/**
 * 出力先 DSH のプラグイン慣例に合わせる
 */
const OUT_DIR = "lib";

/**
 * ブラウザ側が実行時に要求してよい specifier
 */
const CLIENT_EXTERNALS = [
	"react",
	"react/jsx-runtime",
	"@deepseek-ai/dsh-client-store",
	"@deepseek-ai/dsh-client-ui-primitives",
];

/**
 * 配信されるバンドルは読み込み時に自分自身をローダーへ登録する
 */
const LOADER_HEAD = `window.__ModuleLoader__.load({
\tid: ${JSON.stringify(MODULE_ID)},
\tfactory: (require) => {
\t\tvar module = { exports: {} };
\t\tvar exports = module.exports;
`;

/**
 * ローダーの factory から プラグイン面を返して閉じる
 */
const LOADER_TAIL = `
\t\treturn module.exports;
\t}
});
`;

/**
 * プラグイン面として外へ出す名前
 */
const EXPORTS = ["apply", "inject"];

/**
 * 束ねたバンドルが満たすべき条件を確かめる
 *
 * @param body - 包む前の CJS バンドル
 */
function assertClientBundle(body: string): void {
	const required = new Set(
		[...body.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map(
			(match) => match[1] ?? "",
		),
	);
	for (const specifier of required) {
		if (!CLIENT_EXTERNALS.includes(specifier)) {
			throw new Error(
				`client バンドルが許可していないモジュールを要求している: ${specifier}`,
			);
		}
	}
	if (!/\bmodule\.exports\s*=/.test(body)) {
		throw new Error("client バンドルが読み出し面を公開していない");
	}
	for (const name of EXPORTS) {
		if (!new RegExp(`\\b${name}\\s*:`).test(body)) {
			throw new Error(`client バンドルが ${name} を公開していない`);
		}
	}
}

await rm(OUT_DIR, { force: true, recursive: true });

await build({
	entryPoints: ["src/index.ts"],
	outdir: OUT_DIR,
	bundle: true,
	platform: "node",
	target: "node22",
	format: "esm",
});

await build({
	entryPoints: ["src/client.tsx"],
	outdir: OUT_DIR,
	bundle: true,
	platform: "browser",
	target: "es2022",
	format: "cjs",
	external: CLIENT_EXTERNALS,
	jsx: "automatic",
	jsxDev: false,
});

const clientPath = `${OUT_DIR}/client.js`;
const bundle = await readFile(clientPath, "utf8");
assertClientBundle(bundle);
await writeFile(clientPath, LOADER_HEAD + bundle + LOADER_TAIL);

console.log(`built ${OUT_DIR}/index.js and ${clientPath} for ${MODULE_ID}`);
