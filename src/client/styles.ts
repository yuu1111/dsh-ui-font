import {
	buildFontCss,
	FONT_STYLE_TAG_ID,
	type FontSettings,
	ROW_STYLE_TAG_ID,
	STYLE_TAG_MARKER,
} from "../shared";
import type { ClientContext } from "./types";

/**
 * 行の見た目 General セクションの既存行と同じ寸法と色を使う
 */
const ROW_CSS = [
	`.${STYLE_TAG_MARKER}-row{align-items:center;gap:8px;padding:16px 0;display:flex;border-bottom:.5px solid var(--dsw-alias-border-l2)}`,
	`.${STYLE_TAG_MARKER}-rowText{flex-direction:column;flex:1;gap:4px;min-width:0;padding-right:48px;display:flex}`,
	`.${STYLE_TAG_MARKER}-title{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}`,
	`.${STYLE_TAG_MARKER}-desc{color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:400;line-height:18px}`,
	`.${STYLE_TAG_MARKER}-chips{align-items:center;flex-wrap:wrap;gap:4px;display:flex}`,
	`.${STYLE_TAG_MARKER}-chip{align-items:center;gap:2px;height:24px;padding:0 4px 0 8px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-module-platform);border:none;border-radius:12px;display:inline-flex}`,
	`.${STYLE_TAG_MARKER}-chipLabel{max-width:200px;font-size:12px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
	`.${STYLE_TAG_MARKER}-chipButton{align-items:center;justify-content:center;width:20px;height:20px;padding:0;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:none;border-radius:999px;display:inline-flex}`,
	`.${STYLE_TAG_MARKER}-chipButton:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}`,
	`.${STYLE_TAG_MARKER}-chipButton:disabled{opacity:.35;cursor:default}`,
	`.${STYLE_TAG_MARKER}-empty{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}`,
	`.${STYLE_TAG_MARKER}-preview{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
	`.${STYLE_TAG_MARKER}-control{align-items:center;flex:none;display:inline-flex}`,
	`.${STYLE_TAG_MARKER}-add{flex:none}`,
	`.${STYLE_TAG_MARKER}-panel{box-sizing:border-box;position:fixed;z-index:1100;flex-direction:column;width:min(320px,100vw - 32px);max-height:min(360px,100vh - 96px);padding:4px;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);color:var(--dsw-alias-label-primary);border:0;border-radius:var(--dsw-radius-lg);box-shadow:var(--dsw-elevation-prominent);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);display:flex;overflow:hidden}`,
	`.${STYLE_TAG_MARKER}-note{padding:10px;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px}`,
	`.${STYLE_TAG_MARKER}-list{flex-direction:column;flex:1;min-height:0;overflow-y:auto;display:flex}`,
	`.${STYLE_TAG_MARKER}-option{align-items:center;gap:8px;box-sizing:border-box;min-width:100%;min-height:38px;padding:6px 8px;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;background:0 0;border:none;border-radius:10px;display:flex;font-size:14px;line-height:22px}`,
	`.${STYLE_TAG_MARKER}-option:hover:not(:disabled),.${STYLE_TAG_MARKER}-option:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}`,
	`.${STYLE_TAG_MARKER}-optionLabel{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
	`.${STYLE_TAG_MARKER}-optionCheck{flex:0 0 18px;color:var(--dsw-alias-label-primary);place-items:center;display:grid}`,
	`.${STYLE_TAG_MARKER}-footer{flex:none;align-items:center;justify-content:flex-end;gap:8px;margin-top:4px;padding-top:4px;border-top:.5px solid var(--dsw-alias-border-l2);display:flex}`,
	`.${STYLE_TAG_MARKER}-search{width:100%;box-sizing:border-box}`,
].join("");

/**
 * 行の見た目を1枚のスタイルタグとして用意する
 *
 * @param ctx - クライアント側 cordis コンテキスト
 */
export function installRowStyles(ctx: ClientContext): void {
	ctx.effect(() => {
		if (typeof document === "undefined") {
			return;
		}
		const tagId = ROW_STYLE_TAG_ID;
		if (document.querySelector(`style[data-plugin-css="${tagId}"]`) !== null) {
			return;
		}
		const tag = document.createElement("style");
		tag.dataset.plugin = STYLE_TAG_MARKER;
		tag.dataset.pluginCss = tagId;
		tag.textContent = ROW_CSS;
		document.head.append(tag);
		return () => {
			tag.remove();
		};
	}, "dsh-ui-font: settings row stylesheet");
}

/**
 * フォントを当てるスタイルタグを用意する
 *
 * @returns 現在のフォントを反映する関数
 */
export function createStylesheet(): (settings: FontSettings) => void {
	let tag: HTMLStyleElement | null = null;
	let lastCss = "";
	return (settings) => {
		if (typeof document === "undefined") {
			return;
		}
		const css = buildFontCss(settings);
		if (css === lastCss) {
			return;
		}
		lastCss = css;
		if (tag === null) {
			tag = document.createElement("style");
			tag.dataset.plugin = STYLE_TAG_MARKER;
			tag.dataset.pluginCss = FONT_STYLE_TAG_ID;
			document.head.append(tag);
		}
		tag.textContent = css;
	};
}
