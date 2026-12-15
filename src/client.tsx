/**
 * ブラウザ側の本体
 *
 * 保存済みのフォントはスタイルタグ1枚で当てる 書体は配色に依存しないため light と
 * dark へ同じ値を渡し `!important` で ui-layout の presenter が body へ書く
 * インライン値より優先させる 値は設定 → 一般 の行から書き換えられ 購読経由で即座に
 * 反映する 行は文字列入力ではなく端末に入っている書体の一覧から選ぶ形にし
 * フォールバックの順番は並べ替えで決められるようにする
 */

import { defineStore } from "@deepseek-ai/dsh-client-store";
import {
	Button,
	IconCheckOutlineRegular,
	IconChevronLeftOutlineRegular,
	IconChevronRightOutlineRegular,
	IconCloseFillRegular,
	IconPlusOutlineRegular,
	IconSearchOutlineRegular,
	Input,
	useDismissOnOutsidePointer,
} from "@deepseek-ai/dsh-client-ui-primitives";
import {
	autoUpdate,
	computePosition,
	flip,
	offset,
	shift,
} from "@floating-ui/dom";
import { useEffect, useRef, useState } from "react";
import {
	buildFontCss,
	FONT_STYLE_TAG_ID,
	type FontSettings,
	formatFontStack,
	MONO_FIELD,
	NAMESPACE,
	parseFontStack,
	quoteFamily,
	ROW_STYLE_TAG_ID,
	readFontSettings,
	SANS_FIELD,
	STYLE_TAG_MARKER,
} from "./shared";

/**
 * この行の文言を持つ辞書 namespace
 */
const LOCALE_NAMESPACE = "ui-font";

/**
 * 一覧へ一度に並べる書体の上限 端末によっては千件を超える
 */
const MAX_VISIBLE_FONTS = 300;

/**
 * 設定セクションの同期状態 値は解決済みのセクション
 */
interface ScopeSnapshot {
	readonly status: "loading" | "ready" | "unavailable";
	readonly value: FontSettings | undefined;
	readonly revision: number | undefined;
}

/**
 * 1つの設定 namespace を読み書きするハンドル
 *
 * 名前空間はプロファイルのプラグイン行の id そのもの
 */
interface SettingsForm {
	getSnapshot(): ScopeSnapshot;
	subscribe(listener: () => void): () => void;
	set(field: string, value: unknown): Promise<boolean>;
}

/**
 * 設定 namespace を読むサービス
 */
interface ConfigFormsService {
	/**
	 * 1つのプラグイン行の設定を読む 同じ id には同じハンドルが返る
	 *
	 * @param namespace - 読むプラグイン行の id
	 * @returns その行の設定を読み書きするハンドル
	 */
	get(namespace: string): SettingsForm;
}

/**
 * 行の状態 保存済みの値と その値が入ったリビジョン
 */
interface RowState {
	value: string;
	revision: number;
}

/**
 * 行へ渡される保存済みの値を読むフック
 */
type RowSelector = <Selected>(
	select: (state: RowState) => Selected,
) => Selected;

/**
 * 行のコンポーネントへ渡る値
 */
interface RowProps {
	readonly t: (key: string, params?: Record<string, string>) => string;
	readonly useStore: RowSelector;
	readonly save: (value: string) => void;
}

/**
 * 行の登録で枠組みへ渡すアクション
 */
interface RowActions {
	sync(value: string, revision: number): void;
}

/**
 * 行のコンポーネントへ渡す注入面
 */
interface RowInjected {
	save(value: string): void;
}

/**
 * 行を登録するサービス
 */
interface SlotsService {
	inject(name: string, callback: () => unknown): void;
	register(
		options: {
			name: string;
			id: string;
			order: number;
			store: unknown;
			locale: string;
			inject: (actions: RowActions) => RowInjected;
		},
		component: (props: RowProps) => unknown,
	): () => void;
}

/**
 * 行の文言を配るサービス
 */
interface LocaleService {
	register(
		namespace: string,
		dictionaries: Record<string, Record<string, string>>,
	): () => void;
	register(
		namespace: string,
		locale: string,
		dictionary: Record<string, string>,
	): () => void;
}

/**
 * このプラグインが使うクライアント側 cordis コンテキスト
 */
interface ClientContext {
	readonly slots: SlotsService;
	readonly locale: LocaleService;
	readonly configForms: ConfigFormsService;
	readonly logger?: { warn?(...args: unknown[]): void };

	/**
	 * プラグインの寿命に紐づけて副作用を登録する
	 *
	 * @param callback - 登録する副作用 返した関数は破棄時に呼ばれる
	 * @param label - 診断用の名前
	 */
	effect(callback: () => (() => void) | undefined, label: string): void;
}

/**
 * 端末に入っている書体を列挙するブラウザ API
 */
type LocalFontQuery = () => Promise<readonly { readonly family: string }[]>;

/**
 * 書体の一覧を読んだ結果
 */
interface CatalogState {
	readonly status: "unsupported" | "loading" | "denied" | "ready";
	readonly families: readonly string[];
}

/**
 * 一覧へ並べる1行
 */
interface FontOption {
	readonly key: string;
	readonly label: string;
	readonly selected: boolean;
	readonly custom: boolean;
}

/**
 * 行の見た目 General セクションの既存行と同じ寸法と色を使う
 *
 * 枠組みは全体へ border-box を当てていないため 幅や高さと内側の余白を持つ面は
 * 自分で指定しないと 余白と枠の分だけ外へ広がる 浮いた面と幅100%の部品には
 * border-box を明示する 既存の Menu と HoverCard も同じ理由で自前で持っている
 *
 * 浮いた一覧は DSH のメニュー面の寸法と色へ揃える 角丸は組み込みの MenuSurface と
 * 同じ `--dsw-radius-lg` 内側の余白4 面は `--dsw-specific-menu` 影は
 * `--dsw-elevation-prominent` 行は最小38の角丸10 とし ここで決め直した値が
 * 組み込みのメニューと食い違わないようにする `--dsw-specific-menu` は不透明では
 * ないため面は `--dsw-menu-backdrop-filter` と必ず組で使い 背後をぼかす これが無いと
 * 透けた本文がそのまま読めてしまう 押せる面は
 * プリミティブの Button へ任せ 自前の規則には寸法だけを残す 塗りは
 * --dsw-alias-interactive-bg-hover のように DSH に実在する名前だけを使う チップは
 * 同じ行に並ぶ FontSizeRow のステッパーと同じ面の名前を使う 設定の面は
 * --dsw-alias-bg-layer-2 なので 同じ名前を塗りにすると見えなくなる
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
 * 行の文言 英語が基準で日本語と中国語を添える
 */
const DICTIONARIES: Record<string, Record<string, string>> = {
	en: {
		"sans.title": "Body font",
		"sans.description": "Families for the conversation and the interface",
		"mono.title": "Code font",
		"mono.description": "Families for code blocks and monospaced text",
		"stack.preview": "Aa あいうえお 0123 {} => ();",
		"stack.add": "Add font",
		"stack.empty": "No font yet",
		"stack.search": "Search fonts",
		"stack.loading": "Reading the fonts installed on this machine…",
		"stack.denied":
			"Font access was refused, so a short list of common families is shown",
		"stack.unsupported":
			"This browser cannot list installed fonts, so a short list of common families is shown",
		"stack.custom": "Add “{name}”",
		"stack.remove": "Remove {name}",
		"stack.earlier": "Move {name} earlier",
		"stack.later": "Move {name} later",
		"stack.done": "Done",
	},
	zh: {
		"sans.title": "正文字体",
		"sans.description": "会话与界面使用的字体",
		"mono.title": "代码字体",
		"mono.description": "代码块与等宽文本使用的字体",
		"stack.preview": "Aa あいうえお 0123 {} => ();",
		"stack.add": "添加字体",
		"stack.empty": "尚未选择字体",
		"stack.search": "搜索字体",
		"stack.loading": "正在读取本机已安装的字体…",
		"stack.denied": "未获得字体访问权限，改为显示常用字体列表",
		"stack.unsupported": "此浏览器无法列出已安装字体，改为显示常用字体列表",
		"stack.custom": "添加“{name}”",
		"stack.remove": "移除 {name}",
		"stack.earlier": "将 {name} 前移",
		"stack.later": "将 {name} 后移",
		"stack.done": "完成",
	},
};

/**
 * 日本語の文言 日本語ロケールが無い場合は英語へ落ちる
 */
const JAPANESE: Record<string, string> = {
	"sans.title": "本文フォント",
	"sans.description": "会話とUIに使う書体",
	"mono.title": "コードフォント",
	"mono.description": "コードと等幅表示に使う書体",
	"stack.preview": "Aa あいうえお 0123 {} => ();",
	"stack.add": "フォントを追加",
	"stack.empty": "まだ選ばれていません",
	"stack.search": "フォントを検索",
	"stack.loading": "この端末に入っているフォントを読み込んでいます…",
	"stack.denied":
		"フォントへのアクセスが許可されなかったため よく使う書体の一覧を出しています",
	"stack.unsupported":
		"このブラウザは導入済みフォントを列挙できないため よく使う書体の一覧を出しています",
	"stack.custom": "「{name}」を追加",
	"stack.remove": "{name} を外す",
	"stack.earlier": "{name} を前に出す",
	"stack.later": "{name} を後ろへ送る",
	"stack.done": "完了",
};

/**
 * 端末の書体を列挙できない場合に出す一覧
 */
const FALLBACK_FAMILIES: readonly string[] = [
	"BIZ UDPGothic",
	"BIZ UDGothic",
	"Noto Sans JP",
	"Noto Sans Mono CJK JP",
	"Source Han Code JP",
	"Hiragino Kaku Gothic ProN",
	"Hiragino Sans",
	"Yu Gothic UI",
	"Yu Gothic",
	"Meiryo",
	"MS Gothic",
	"JetBrains Mono",
	"Fira Code",
	"Cascadia Code",
	"Cascadia Mono",
	"Source Code Pro",
	"Consolas",
	"SF Mono",
	"Menlo",
	"Monaco",
	"Inter",
	"Segoe UI",
	"Helvetica Neue",
	"Arial",
	"Verdana",
	"Tahoma",
	"Georgia",
	"Times New Roman",
	"Cambria",
	"Calibri",
	"system-ui",
	"sans-serif",
	"serif",
	"monospace",
];

/**
 * 端末に入っている書体を読む
 *
 * 許可が下りた場合だけ実際の一覧を返す 使えない場合と拒否された場合は同梱の一覧へ
 * 落として 選べる書体が無くなる状態を作らない 結果の保持は呼び出し側が行う
 *
 * @returns 書体の一覧と その出どころ
 */
async function loadCatalog(): Promise<CatalogState> {
	const host = globalThis as { queryLocalFonts?: LocalFontQuery };
	const query = host.queryLocalFonts;
	if (typeof query !== "function") {
		return { families: FALLBACK_FAMILIES, status: "unsupported" };
	}
	try {
		const fonts = await query.call(globalThis);
		const families = new Set<string>();
		for (const font of fonts) {
			const name = font.family.trim();
			if (name !== "") {
				families.add(name);
			}
		}
		return families.size === 0
			? { families: FALLBACK_FAMILIES, status: "unsupported" }
			: {
					families: [...families].sort((left, right) =>
						left.localeCompare(right),
					),
					status: "ready",
				};
	} catch {
		return { families: FALLBACK_FAMILIES, status: "denied" };
	}
}

/**
 * 一覧へ並べる候補を組み立てる
 *
 * 選択済みの書体は一覧に無くても外せるように先頭へ混ぜる 検索語が一覧のどれとも
 * 一致しない場合は その名前をそのまま追加できる行を足す
 *
 * @param catalog - 読み込んだ書体の一覧
 * @param selected - 現在選ばれている書体の並び
 * @param query - 検索語
 * @param t - 文言を引く関数
 * @returns 並べる行
 */
function buildOptions(
	catalog: CatalogState,
	selected: readonly string[],
	query: string,
	t: RowProps["t"],
): FontOption[] {
	const needle = query.trim().toLowerCase();
	const known = new Set(catalog.families.map((name) => name.toLowerCase()));
	const options: FontOption[] = [];
	for (const family of selected) {
		if (known.has(family.toLowerCase())) {
			continue;
		}
		// 検索中は一覧に無い書体も絞り込む 無関係な行が先頭へ残ると選び間違える
		if (needle !== "" && !family.toLowerCase().includes(needle)) {
			continue;
		}
		options.push({
			custom: false,
			key: `selected:${family}`,
			label: family,
			selected: true,
		});
	}
	let matched = 0;
	for (const family of catalog.families) {
		if (needle !== "" && !family.toLowerCase().includes(needle)) {
			continue;
		}
		matched += 1;
		if (matched > MAX_VISIBLE_FONTS) {
			break;
		}
		options.push({
			custom: false,
			key: family,
			label: family,
			selected: selected.some(
				(current) => current.toLowerCase() === family.toLowerCase(),
			),
		});
	}
	if (needle !== "") {
		const exact = options.some(
			(option) =>
				option.custom === false && option.label.toLowerCase() === needle,
		);
		if (!exact) {
			options.push({
				custom: true,
				key: `custom:${query.trim()}`,
				label: t("stack.custom", { name: query.trim() }),
				selected: false,
			});
		}
	}
	return options;
}

/**
 * 行の見た目を1枚のスタイルタグとして用意する
 *
 * @param ctx - クライアント側 cordis コンテキスト
 */
function installRowStyles(ctx: ClientContext): void {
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
 * ホスト側も初回描画のために同じ宣言を差し込むが 属性を持たないため このタグは
 * 後から head の末尾へ積まれ 同じ強さの宣言どうしでは後勝ちになる 値がまだ
 * 届いていない間は手を触れずホスト側の値をそのまま使う
 *
 * @returns 現在のフォントを反映する関数
 */
function createStylesheet(): (settings: FontSettings) => void {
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

/**
 * 並びの中の1つを前後へ動かす
 *
 * @param families - 現在の並び
 * @param index - 動かす位置
 * @param offset - 動かす向き
 * @returns 動かした後の並び 動かせない場合は同じ並び
 */
function moveFamily(
	families: readonly string[],
	index: number,
	offset: number,
): string[] {
	const target = index + offset;
	if (index < 0 || index >= families.length) {
		return [...families];
	}
	if (target < 0 || target >= families.length) {
		return [...families];
	}
	const next = [...families];
	const [moved] = next.splice(index, 1);
	if (moved === undefined) {
		return [...families];
	}
	next.splice(target, 0, moved);
	return next;
}

/**
 * 選択した書体の追加または取り除き後の並び
 *
 * @param families - 現在の並び
 * @param option - 選択した候補
 * @returns 選択を反映した並び
 */
function toggleFamily(
	families: readonly string[],
	option: FontOption,
): string[] {
	if (option.custom) {
		return [...families, option.key.slice("custom:".length)];
	}
	const matches = (family: string) =>
		family.toLowerCase() === option.label.toLowerCase();
	return families.some(matches)
		? families.filter((family) => !matches(family))
		: [...families, option.label];
}

/**
 * 書体一覧を取得できない間の案内
 *
 * @param status - 一覧の取得状態
 * @param t - 行の文言を読む関数
 * @returns 案内の要素 取得済みなら何も表示しない
 */
function renderCatalogNote(status: CatalogState["status"], t: RowProps["t"]) {
	if (status === "ready") {
		return null;
	}
	return (
		<div className={`${STYLE_TAG_MARKER}-note`}>{t(`stack.${status}`)}</div>
	);
}

/**
 * 1つのフォントを選ぶ行を作る
 *
 * @param field - 書き換える設定フィールド
 * @param titleKey - 見出しの辞書キー
 * @param descriptionKey - 説明の辞書キー
 * @returns 行のコンポーネントと状態
 */
function createFontRow(
	field: string,
	titleKey: string,
	descriptionKey: string,
) {
	const store = defineStore({
		init: (): RowState => ({ value: "", revision: -1 }),
		actions: {
			sync: (draft, value: string, revision: number) => {
				if (revision <= draft.revision) {
					return;
				}
				draft.value = value;
				draft.revision = revision;
			},
		},
	});

	// biome-ignore lint/correctness/noComponentHookFactories: apply で行ごとに1回だけ作り描画のたびには作り直さないため モジュール直下へ出すと見出しの辞書キーを props で配り直すことになる
	function FontRow(props: RowProps) {
		const persisted = props.useStore((state) => state.value);
		const [families, setFamilies] = useState<string[]>(() =>
			parseFontStack(persisted),
		);
		const [open, setOpen] = useState(false);
		const [query, setQuery] = useState("");
		const [catalog, setCatalog] = useState<CatalogState>({
			families: [],
			status: "loading",
		});
		const anchorRef = useRef<HTMLDivElement | null>(null);
		const panelRef = useRef<HTMLDivElement | null>(null);
		const catalogRef = useRef<CatalogState | null>(null);
		useEffect(() => {
			const anchor = anchorRef.current;
			const panel = panelRef.current;
			if (!open || !anchor || !panel) {
				return;
			}
			return autoUpdate(anchor, panel, () => {
				void computePosition(anchor, panel, {
					strategy: "fixed",
					placement: "bottom-start",
					middleware: [
						offset(6),
						flip({ padding: 12 }),
						shift({ padding: 12 }),
					],
				}).then(({ x, y }) => {
					panel.style.left = `${x}px`;
					panel.style.top = `${y}px`;
					panel.style.visibility = "visible";
				});
			});
		}, [open]);
		useDismissOnOutsidePointer(anchorRef, open, setOpen, panelRef);
		useEffect(() => {
			setFamilies(parseFontStack(persisted));
		}, [persisted]);
		useEffect(() => {
			if (!open) {
				return;
			}
			const cached = catalogRef.current;
			if (cached !== null) {
				setCatalog(cached);
				return;
			}
			let cancelled = false;
			void loadCatalog().then((next) => {
				if (cancelled) {
					return;
				}
				catalogRef.current = next;
				setCatalog(next);
			});
			return () => {
				cancelled = true;
			};
		}, [open]);
		useEffect(() => {
			// 枠組みの Input は ref を取れないため 開いた後に中から探して合わせる
			if (!open) {
				return;
			}
			panelRef.current?.querySelector("input")?.focus();
		}, [open]);

		const commit = (next: readonly string[]) => {
			setFamilies([...next]);
			const value = formatFontStack(next);
			if (value !== persisted) {
				props.save(value);
			}
		};
		const toggle = (option: FontOption) => {
			commit(toggleFamily(families, option));
			if (option.custom) {
				setQuery("");
			}
		};
		const options = buildOptions(catalog, families, query, props.t);
		const preview = formatFontStack(families);
		return (
			<div className={`${STYLE_TAG_MARKER}-row`}>
				<div className={`${STYLE_TAG_MARKER}-rowText`}>
					<div className={`${STYLE_TAG_MARKER}-title`}>{props.t(titleKey)}</div>
					<div className={`${STYLE_TAG_MARKER}-desc`}>
						{props.t(descriptionKey)}
					</div>
					<div className={`${STYLE_TAG_MARKER}-chips`}>
						{families.length === 0 ? (
							<span className={`${STYLE_TAG_MARKER}-empty`}>
								{props.t("stack.empty")}
							</span>
						) : null}
						{families.map((family, index) => (
							<span className={`${STYLE_TAG_MARKER}-chip`} key={family}>
								<span
									className={`${STYLE_TAG_MARKER}-chipLabel`}
									style={{ fontFamily: quoteFamily(family) }}
								>
									{family}
								</span>
								<button
									type="button"
									className={`${STYLE_TAG_MARKER}-chipButton`}
									aria-label={props.t("stack.earlier", { name: family })}
									disabled={index === 0}
									onClick={() => {
										commit(moveFamily(families, index, -1));
									}}
								>
									<IconChevronLeftOutlineRegular />
								</button>
								<button
									type="button"
									className={`${STYLE_TAG_MARKER}-chipButton`}
									aria-label={props.t("stack.later", { name: family })}
									disabled={index === families.length - 1}
									onClick={() => {
										commit(moveFamily(families, index, 1));
									}}
								>
									<IconChevronRightOutlineRegular />
								</button>
								<button
									type="button"
									className={`${STYLE_TAG_MARKER}-chipButton`}
									aria-label={props.t("stack.remove", { name: family })}
									onClick={() => {
										commit(families.filter((current) => current !== family));
									}}
								>
									<IconCloseFillRegular />
								</button>
							</span>
						))}
					</div>
					<div
						className={`${STYLE_TAG_MARKER}-preview`}
						style={preview === "" ? undefined : { fontFamily: preview }}
					>
						{props.t("stack.preview")}
					</div>
				</div>
				<div className={`${STYLE_TAG_MARKER}-control`} ref={anchorRef}>
					<Button
						className={`${STYLE_TAG_MARKER}-add`}
						icon={<IconPlusOutlineRegular />}
						size="sm"
						variant="ghost"
						aria-expanded={open}
						aria-haspopup="listbox"
						onClick={() => {
							setQuery("");
							setOpen(!open);
						}}
					>
						{props.t("stack.add")}
					</Button>
				</div>
				{open ? (
					<div
						className={`${STYLE_TAG_MARKER}-panel`}
						ref={panelRef}
						role="listbox"
						aria-multiselectable="true"
						aria-label={props.t(titleKey)}
						style={{ visibility: "hidden" }}
					>
						<Input
							aria-label={props.t("stack.search")}
							className={`${STYLE_TAG_MARKER}-search`}
							icon={<IconSearchOutlineRegular />}
							placeholder={props.t("stack.search")}
							spellCheck={false}
							value={query}
							onChange={(event) => {
								setQuery(event.target.value);
							}}
						/>
						{renderCatalogNote(catalog.status, props.t)}
						<div className={`${STYLE_TAG_MARKER}-list`}>
							{options.map((option) => (
								<button
									type="button"
									key={option.key}
									role="option"
									aria-selected={option.selected}
									className={`${STYLE_TAG_MARKER}-option`}
									onClick={() => {
										toggle(option);
									}}
								>
									<span
										className={`${STYLE_TAG_MARKER}-optionLabel`}
										style={
											option.custom
												? undefined
												: { fontFamily: quoteFamily(option.label) }
										}
									>
										{option.label}
									</span>
									{option.selected ? (
										<span className={`${STYLE_TAG_MARKER}-optionCheck`}>
											<IconCheckOutlineRegular />
										</span>
									) : null}
								</button>
							))}
						</div>
						<div className={`${STYLE_TAG_MARKER}-footer`}>
							<Button
								size="sm"
								variant="outline"
								onClick={() => {
									setOpen(false);
								}}
							>
								{props.t("stack.done")}
							</Button>
						</div>
					</div>
				) : null}
			</div>
		);
	}

	return { field, store, FontRow };
}

/**
 * このプラグインが使うサービス
 *
 * 設定の読み書きは設定の面を持つ `configForms` を通す 別のプラグインの名前空間を
 * 辿る場合と違い `remote` は要らない 購読は面を持つ側が張る
 */
export const inject = ["slots", "locale", "configForms"];

/**
 * 保存済みのフォントを当て 設定 → 一般 の行から書き換えられるようにする
 *
 * @param ctx - クライアント側 cordis コンテキスト
 */
export function apply(ctx: ClientContext): void {
	installRowStyles(ctx);
	const stylesheet = createStylesheet();
	// 面の名前はプロファイルのプラグイン行の id そのもの
	const form = ctx.configForms.get(NAMESPACE);
	const report = (error: unknown) => {
		ctx.logger?.warn?.("dsh-ui-font: 設定を保存できませんでした", error);
	};
	const rows = [
		createFontRow(SANS_FIELD, "sans.title", "sans.description"),
		createFontRow(MONO_FIELD, "mono.title", "mono.description"),
	];
	// 実際に書けるのは枠組みが渡すアクションだけなので 登録時に受け取って保持する
	const actions = new Map<string, RowActions>();
	const sync = () => {
		const snapshot = form.getSnapshot();
		// 最初の値が届くまではホスト側が差し込んだ宣言をそのまま使う
		if (snapshot.value === undefined) {
			return;
		}
		const settings = readFontSettings(snapshot.value);
		stylesheet(settings);
		for (const row of rows) {
			actions
				.get(row.field)
				?.sync(
					row.field === SANS_FIELD ? settings.sans : settings.mono,
					snapshot.revision ?? 0,
				);
		}
	};
	ctx.effect(() => form.subscribe(sync), "dsh-ui-font: settings adoption");
	sync();
	ctx.effect(() => {
		const disposers = [
			ctx.locale.register(LOCALE_NAMESPACE, DICTIONARIES),
			ctx.locale.register(LOCALE_NAMESPACE, "ja", JAPANESE),
		];
		return () => {
			for (const dispose of disposers) {
				dispose();
			}
		};
	}, "dsh-ui-font: settings row dictionaries");
	for (const [index, row] of rows.entries()) {
		ctx.slots.inject("settings.general.item", () =>
			ctx.slots.register(
				{
					name: "settings.general.item",
					id: `${STYLE_TAG_MARKER}-${row.field}`,
					order: 70 + index,
					store: row.store,
					locale: LOCALE_NAMESPACE,
					inject: (rowActions) => {
						actions.set(row.field, rowActions);
						sync();
						return {
							save: (value: string) => {
								form.set(row.field, value).catch(report);
							},
						};
					},
				},
				row.FontRow,
			),
		);
	}
}
