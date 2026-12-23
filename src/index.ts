import type { Volatile } from "@deepseek-ai/cordis";
import z from "@deepseek-ai/schemastery";
import {
	buildFontCss,
	DEFAULT_MONO,
	DEFAULT_SANS,
	type FontSettings,
	MONO_FIELD,
	readFontSettings,
	SANS_FIELD,
} from "./shared";

/**
 * フォントスタックとして受け付ける最大文字数
 */
const MAX_STACK_LENGTH = 200;

/**
 * スタイルシートを壊す文字を弾く 値は利用者が書くため括弧とセミコロンだけ禁じる
 */
const SAFE_STACK_PATTERN = /^[^{};<>]*$/;

/**
 * ホスト側が読む設定
 */
export interface Config {
	readonly [SANS_FIELD]: Volatile<string>;
	readonly [MONO_FIELD]: Volatile<string>;
}

/**
 * 設定セクションのスキーマ
 */
export const Config = z.object({
	[SANS_FIELD]: z
		.string()
		.max(MAX_STACK_LENGTH)
		.pattern(SAFE_STACK_PATTERN)
		.default(DEFAULT_SANS)
		.description("CSS font-family list for the conversation and the UI")
		.volatile(),
	[MONO_FIELD]: z
		.string()
		.max(MAX_STACK_LENGTH)
		.pattern(SAFE_STACK_PATTERN)
		.default(DEFAULT_MONO)
		.description("CSS font-family list for code and monospaced text")
		.volatile(),
});

/**
 * index へ差し込むスタイル行 形は webserver の注入契約に合わせる
 */
interface StyleInjection {
	readonly kind: "style";
	readonly text: string;
}

/**
 * 設定サービスが公開する面
 */
interface SettingsForms {
	configure(presentation: { auto?: boolean }, owner?: unknown): () => void;
}

/**
 * 設定サービスが現れた時の子コンテキスト
 */
interface HostSettingsContext {
	readonly settings: SettingsForms;
	effect(callback: () => (() => void) | undefined, label?: string): void;
}

/**
 * このプラグインが使うホスト側 cordis コンテキスト
 */
interface HostContext {
	inject(
		names: readonly string[],
		callback: (ctx: HostSettingsContext) => void,
	): void;
	readonly fiber: unknown;
	on(event: string, listener: (table: StyleInjection[]) => void): void;
}

/**
 * 現在のフォント設定を読む
 *
 * @param config - 生きた参照を持つプラグインの設定
 * @returns 適用するフォントスタック
 */
function readSettings(config: Config): FontSettings {
	return readFontSettings({
		[MONO_FIELD]: config[MONO_FIELD].get(),
		[SANS_FIELD]: config[SANS_FIELD].get(),
	});
}

/**
 * フォントのスタイル行を組み立てる
 *
 * @param settings - 適用するフォントスタック
 * @returns webserver の index へ積む行
 */
function fontStyleInjection(settings: FontSettings): StyleInjection {
	return { kind: "style", text: buildFontCss(settings) };
}

/**
 * フォント設定を設定文書へ公開し 初回描画用のスタイルを配る
 *
 * @param ctx - ホスト側 cordis コンテキスト
 * @param config - プラグインの設定
 */
export function apply(ctx: HostContext, config: Config): void {
	ctx.inject(["settings"], (settingsCtx) => {
		settingsCtx.effect(
			() => settingsCtx.settings.configure({ auto: false }, ctx.fiber),
			"dsh-ui-font: settings form policy",
		);
	});
	ctx.on("webserver/index-inject", (table) => {
		table.push(fontStyleInjection(readSettings(config)));
	});
}
