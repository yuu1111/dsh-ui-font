/**
 * ホスト側とブラウザ側で共有する定義
 *
 * ここには値と純粋関数だけを置く ブラウザ側のバンドルは実行時に何も解決できないため
 * 共有できるのは型と定数と副作用のない変換に限られる
 */

/**
 * 設定 namespace の名前
 */
export const NAMESPACE = "ui-font";

/**
 * 本文とUIのフォントスタックを持つフィールド名
 */
export const SANS_FIELD = "sans";

/**
 * コードと等幅表示のフォントスタックを持つフィールド名
 */
export const MONO_FIELD = "mono";

/**
 * 既定の本文フォント JetBrains Mono は日本語グリフを持たないため日本語フォントへ落とす
 */
export const DEFAULT_SANS =
	'"JetBrains Mono", "BIZ UDPGothic", "Noto Sans JP", "Yu Gothic UI", Meiryo, sans-serif';

/**
 * 既定の等幅フォント
 */
export const DEFAULT_MONO =
	'"JetBrains Mono", "SF Mono", "Fira Code", Consolas, "Liberation Mono", monospace';

/**
 * 上書きするトークン コード用の2つは同じ値を指す
 */
export const SANS_VARIABLE = "--dsw-font-family";

/**
 * 等幅トークン 旧名の箇所が残っているため両方を上書きする
 */
export const MONO_VARIABLES = [
	"--dsw-font-mono",
	"--ds-font-family-code",
] as const;

/**
 * スタイルタグを見分けるための印
 */
export const STYLE_TAG_MARKER = "dsh-ui-font";

/**
 * ブラウザ側がフォントを当てるスタイルタグの識別子
 */
export const FONT_STYLE_TAG_ID = `${STYLE_TAG_MARKER}/font-family.css`;

/**
 * ブラウザ側が設定行の見た目を持つスタイルタグの識別子
 */
export const ROW_STYLE_TAG_ID = `${STYLE_TAG_MARKER}/settings-row.css`;

/**
 * 1つの設定セクションが持つ値
 */
export interface FontSettings {
	readonly sans: string;
	readonly mono: string;
}

/**
 * スタイルシートへ埋め込める形へフォントスタックを整える
 *
 * @param value - 設定に保存されたフォントスタック
 * @returns 安全なフォントスタック 空になった場合は既定値
 */
export function sanitizeFontStack(value: unknown): string {
	if (typeof value !== "string") {
		return "";
	}
	const cleaned = value
		.replace(/[{};<>]/g, " ")
		.replace(/\p{Cc}/gu, " ")
		.replace(/\s+/g, " ")
		.trim();
	return cleaned;
}

/**
 * 設定セクションから1つのフィールドを読む
 *
 * @param section - 設定セクションの値
 * @param field - 読むフィールド名
 * @returns 入っていればその値 無ければ undefined
 */
function readField(section: unknown, field: string): unknown {
	if (typeof section !== "object" || section === null) {
		return undefined;
	}
	for (const [key, value] of Object.entries(section)) {
		if (key === field) {
			return value;
		}
	}
	return undefined;
}

/**
 * 設定セクションからフォントスタックを取り出す
 *
 * @param section - 設定セクションの値
 * @returns 空にならないフォントスタックの組
 */
export function readFontSettings(section: unknown): FontSettings {
	const sans = sanitizeFontStack(readField(section, SANS_FIELD));
	const mono = sanitizeFontStack(readField(section, MONO_FIELD));
	return {
		sans: sans === "" ? DEFAULT_SANS : sans,
		mono: mono === "" ? DEFAULT_MONO : mono,
	};
}

/**
 * フォントを上書きするスタイルシートを組み立てる
 *
 * @param settings - 適用するフォントスタック
 * @returns 1行のスタイルシート
 */
export function buildFontCss(settings: FontSettings): string {
	const declarations = [
		`${SANS_VARIABLE}:${settings.sans} !important`,
		...MONO_VARIABLES.map((name) => `${name}:${settings.mono} !important`),
	];
	return `:root,body{${declarations.join(";")};}`;
}

/**
 * 引用符を付けずに書ける総称フォント名
 */
export const GENERIC_FAMILIES: readonly string[] = [
	"cursive",
	"emoji",
	"fantasy",
	"fangsong",
	"math",
	"monospace",
	"sans-serif",
	"serif",
	"system-ui",
	"ui-monospace",
	"ui-rounded",
	"ui-sans-serif",
	"ui-serif",
];

/**
 * 1つの書体名をフォントスタックへ書ける形にする
 *
 * @param name - 書体名
 * @returns スタックへ書ける1要素 空になった場合は空文字
 */
export function quoteFamily(name: unknown): string {
	const cleaned = sanitizeFontStack(name).replace(/^["']|["']$/g, "");
	if (cleaned === "") {
		return "";
	}
	if (GENERIC_FAMILIES.includes(cleaned.toLowerCase())) {
		return cleaned.toLowerCase();
	}
	if (/^[A-Za-z][A-Za-z0-9-]*$/.test(cleaned)) {
		return cleaned;
	}
	return `"${cleaned.replace(/"/g, "")}"`;
}

/**
 * フォントスタックを書体名の並びへ分ける
 *
 * @param value - 保存済みのフォントスタック
 * @returns 書体名の並び
 */
export function parseFontStack(value: unknown): string[] {
	if (typeof value !== "string") {
		return [];
	}
	const families: string[] = [];
	for (const part of value.split(",")) {
		const cleaned = sanitizeFontStack(part).replace(/^["']|["']$/g, "");
		if (cleaned === "" || families.includes(cleaned)) {
			continue;
		}
		families.push(cleaned);
	}
	return families;
}

/**
 * 書体名の並びをフォントスタックへ戻す
 *
 * @param families - 書体名の並び
 * @returns スタイルシートへ書けるフォントスタック
 */
export function formatFontStack(families: readonly string[]): string {
	const parts: string[] = [];
	for (const family of families) {
		const quoted = quoteFamily(family);
		if (quoted !== "") {
			parts.push(quoted);
		}
	}
	return parts.join(", ");
}
