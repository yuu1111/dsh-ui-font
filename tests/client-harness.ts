import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { runInThisContext } from "node:vm";
import { afterAll, vi } from "vitest";

/**
 * バンドルが公開するプラグイン面
 */
interface PluginFace {
	apply(ctx: unknown): void;
	readonly inject: readonly string[];
}

/**
 * バンドルが `window.__ModuleLoader__.load` へ渡す登録内容
 */
interface Registration {
	readonly id: string;
	readonly factory: (require: (specifier: string) => unknown) => PluginFace;
}

/**
 * 枠組みへ渡す行の登録内容
 */
interface RowOptions {
	readonly name: string;
	readonly id: string;
	readonly order: number;
	readonly store: unknown;
	readonly locale: string;
	readonly inject: (actions: RowActions) => RowInjected;
}

/**
 * 行へ渡される保存済みの値と書き込み口
 */
interface RowActions {
	sync(value: string, revision: number): void;
}

/**
 * 行の保存口
 */
interface RowInjected {
	save(value: string): void;
}

/**
 * 描画した木の節
 */
export interface Node {
	readonly type: unknown;
	readonly props: Record<string, unknown>;
}

/**
 * 最小の style 要素スタブ
 */
interface FakeTag {
	readonly dataset: Record<string, string>;
	textContent: string;
	removed: boolean;
	remove(): void;
}

/**
 * 1つのプラグイン行の設定を読み書きするハンドルのスタブ
 */
interface FakeForm {
	snapshot: { status: string; value: unknown; revision: number | undefined };
	readonly written: [string, unknown][];
	getSnapshot(): {
		status: string;
		value: unknown;
		revision: number | undefined;
	};
	set(field: string, value: unknown): Promise<boolean>;
	subscribe(listener: () => void): () => void;
	emit(): void;
}

/**
 * バンドルの load 登録を集める
 */
export const registrations: Registration[] = [];
const appended: FakeTag[] = [];

/**
 * 最小の style 要素を作る
 */
function createTag(): FakeTag {
	const tag: FakeTag = {
		dataset: {},
		textContent: "",
		removed: false,
		remove() {
			tag.removed = true;
		},
	};
	return tag;
}

/**
 * 属性セレクタ1つだけを解釈する タグの検索
 */
function matches(tag: FakeTag, selector: string): boolean {
	const match = /^style\[data-plugin(?:-css)?="(.+)"\]$/.exec(selector);
	if (match === null) {
		return false;
	}
	const [, value] = match;
	return tag.dataset.plugin === value || tag.dataset.pluginCss === value;
}

/**
 * style タグだけを持つ最小の document
 */
function createFakeDocument() {
	const tags: FakeTag[] = [];
	return {
		tags,
		createElement: () => {
			const tag = createTag();
			return tag;
		},
		head: {
			append(tag: FakeTag) {
				tags.push(tag);
				appended.push(tag);
			},
		},
		querySelector: (selector: string) =>
			tags.find((tag) => matches(tag, selector)) ?? null,
		querySelectorAll: (selector: string) =>
			tags.filter((tag) => matches(tag, selector)),
	};
}

vi.stubGlobal("window", {
	__ModuleLoader__: {
		load: (registration: Registration) => {
			registrations.push(registration);
		},
	},
});

afterAll(() => {
	vi.unstubAllGlobals();
});

const clientBundleUrl = new URL("../lib/client.js", import.meta.url);

runInThisContext(await readFile(clientBundleUrl, "utf8"), {
	filename: clientBundleUrl.pathname,
});

/**
 * 2つのフックと ref だけを持つ最小の React 代替
 */
function createHooks() {
	const cells: unknown[] = [];
	let index = 0;
	return {
		begin() {
			index = 0;
		},
		useState<T>(initial: T): [T, (next: T | ((prev: T) => T)) => void] {
			const slot = index;
			index += 1;
			if (cells.length <= slot) {
				cells[slot] =
					typeof initial === "function"
						? (initial as () => T)()
						: (initial as T);
			}
			return [
				cells[slot] as T,
				(next) => {
					cells[slot] =
						typeof next === "function"
							? (next as (p: T) => T)(cells[slot] as T)
							: next;
				},
			];
		},
		useEffect(effect: () => void) {
			effect();
		},
		useRef<T>(initial: T): { current: T } {
			const slot = index;
			index += 1;
			if (cells.length <= slot) {
				cells[slot] = { current: initial };
			}
			return cells[slot] as { current: T };
		},
	};
}

/**
 * 最小の JSX ランタイム
 */
const jsxRuntime = {
	jsx: (type: unknown, props: Record<string, unknown>): Node => ({
		props,
		type,
	}),
	jsxs: (type: unknown, props: Record<string, unknown>): Node => ({
		props,
		type,
	}),
	Fragment: "Fragment",
};

/**
 * 名前で見分けられるアイコンのスタブ
 */
function createIcon(name: string) {
	return { displayName: name, name };
}

/**
 * バンドルへ渡す最小の require
 */
function createRequire(hooks: ReturnType<typeof createHooks>) {
	return (specifier: string): unknown => {
		switch (specifier) {
			case "react":
				return {
					useEffect: hooks.useEffect,
					useRef: hooks.useRef,
					useState: hooks.useState,
				};
			case "react/jsx-runtime":
				return jsxRuntime;
			case "@deepseek-ai/dsh-client-store":
				return { defineStore: (spec: unknown) => ({ spec }) };
			case "@deepseek-ai/dsh-client-ui-primitives":
				return {
					Button(props: Record<string, unknown>) {
						return { props, type: "Button" };
					},
					IconCheckOutlineRegular: createIcon("IconCheckOutlineRegular"),
					IconChevronLeftOutlineRegular: createIcon(
						"IconChevronLeftOutlineRegular",
					),
					IconChevronRightOutlineRegular: createIcon(
						"IconChevronRightOutlineRegular",
					),
					IconCloseFillRegular: createIcon("IconCloseFillRegular"),
					IconPlusOutlineRegular: createIcon("IconPlusOutlineRegular"),
					IconSearchOutlineRegular: createIcon("IconSearchOutlineRegular"),
					Input(props: Record<string, unknown>) {
						return { props, type: "Input" };
					},
					useDismissOnOutsidePointer: () => {
						return undefined;
					},
				};
			default:
				throw new Error(`スタブしていないモジュール: ${specifier}`);
		}
	};
}

/**
 * ビルド済みバンドルが公開するプラグイン面を取り出す
 *
 * @returns プラグイン面とフックの実体
 */
export function loadPluginFace(): {
	face: PluginFace;
	hooks: ReturnType<typeof createHooks>;
} {
	const [registration] = registrations;
	if (registration === undefined) {
		throw new Error("バンドルがモジュールを登録していない");
	}
	const hooks = createHooks();
	return { face: registration.factory(createRequire(hooks)), hooks };
}

/**
 * 保存済みの値を返す購読ハンドルを作る
 */
function createForm(value: unknown, revision = 1): FakeForm {
	let listener: (() => void) | undefined;
	const form: FakeForm = {
		snapshot: { status: "ready", value, revision },
		written: [],
		getSnapshot() {
			return form.snapshot;
		},
		set(field, next) {
			form.written.push([field, next]);
			return Promise.resolve(true);
		},
		subscribe(next) {
			listener = next;
			return () => {
				listener = undefined;
			};
		},
		emit() {
			listener?.();
		},
	};
	return form;
}

/**
 * テスト1件分のクライアント実行環境を作る
 *
 * @param value - 設定に保存された値
 */
export function createClient(value: unknown) {
	const document = createFakeDocument();
	vi.stubGlobal("document", document);
	const form = createForm(value);
	const asked: string[] = [];
	const rows: { options: RowOptions; component: (props: unknown) => Node }[] =
		[];
	const dictionaries: unknown[][] = [];
	const effects: string[] = [];
	const disposers: (() => void)[] = [];
	const events: string[] = [];
	const ctx = {
		configForms: {
			get(namespace: string) {
				asked.push(namespace);
				return form;
			},
		},
		slots: {
			inject(name: string, callback: () => unknown) {
				events.push(`inject:${name}`);
				callback();
			},
			register(options: RowOptions, component: (props: unknown) => Node) {
				rows.push({ component, options });
				return () => {
					return undefined;
				};
			},
		},
		locale: {
			register(...args: unknown[]) {
				dictionaries.push(args);
				return () => {
					return undefined;
				};
			},
		},
		effect(callback: () => (() => void) | undefined, label: string) {
			effects.push(label);
			const disposer = callback();
			if (disposer !== undefined) {
				disposers.push(disposer);
			}
		},
		logger: {
			warn: () => {
				return undefined;
			},
		},
	};
	const loaded = loadPluginFace();
	loaded.face.apply(ctx);
	return {
		asked,
		dictionaries,
		disposers,
		document,
		effects,
		events,
		form,
		hooks: loaded.hooks,
		rows,
	};
}

/**
 * 木から文字列を集める
 *
 * @param node - 調べる木
 * @returns 木に含まれる文字列
 */
export function collectText(node: unknown): string {
	if (typeof node === "string") {
		return node;
	}
	if (typeof node === "number") {
		return String(node);
	}
	if (Array.isArray(node)) {
		return node.map(collectText).join("");
	}
	if (typeof node !== "object" || node === null) {
		return "";
	}
	const props = (node as Node).props;
	if (props === undefined) {
		return "";
	}
	return collectText(props.children);
}

/**
 * 木から指定した名前の要素を探す
 */
function findNode(node: unknown, name: string): Node | undefined {
	if (typeof node !== "object" || node === null) {
		return undefined;
	}
	if (Array.isArray(node)) {
		for (const child of node) {
			const found = findNode(child, name);
			if (found !== undefined) {
				return found;
			}
		}
		return undefined;
	}
	const element = node as Node;
	const type = element.type as { name?: string } | undefined;
	if (type?.name === name) {
		return element;
	}
	return findNode(element.props?.children, name);
}

/**
 * 木から要素を取り出す 無ければ失敗させる
 *
 * @param node - 調べる木
 * @param name - 探す要素の名前
 * @returns 見つけた要素
 */
export function requireNode(node: unknown, name: string): Node {
	const found = findNode(node, name);
	if (found === undefined) {
		throw new Error(`要素が見つからない: ${name}`);
	}
	return found;
}

/**
 * 要素が持つハンドラを取り出す
 *
 * @param node - ハンドラを持つ要素
 * @param name - 取り出すハンドラの名前
 * @typeParam Handler - 取り出すハンドラの型
 * @returns 取り出したハンドラ
 */
export function requireHandler<Handler>(node: Node, name: string): Handler {
	const value = node.props[name];
	if (typeof value !== "function") {
		throw new Error(`ハンドラが見つからない: ${name}`);
	}
	return value as Handler;
}

/**
 * 木から 指定したクラスを持つ要素をすべて集める
 *
 * @param node - 調べる木
 * @param className - 探すクラス名
 * @param found - 集めた要素を入れる配列
 * @returns 一致する要素の並び
 */
export function findAllByClass(
	node: unknown,
	className: string,
	found: Node[] = [],
): Node[] {
	if (typeof node !== "object" || node === null) {
		return found;
	}
	if (Array.isArray(node)) {
		for (const child of node) {
			findAllByClass(child, className, found);
		}
		return found;
	}
	const element = node as Node;
	const value = element.props?.className;
	if (typeof value === "string" && value.split(" ").includes(className)) {
		found.push(element);
	}
	findAllByClass(element.props?.children, className, found);
	return found;
}

/**
 * 木から aria-label が一致する要素を探す
 *
 * @param node - 調べる木
 * @param label - 探す aria-label
 * @returns 一致する要素
 */
export function findByLabel(node: unknown, label: string): Node | undefined {
	if (typeof node !== "object" || node === null) {
		return undefined;
	}
	if (Array.isArray(node)) {
		for (const child of node) {
			const found = findByLabel(child, label);
			if (found !== undefined) {
				return found;
			}
		}
		return undefined;
	}
	const element = node as Node;
	if (element.props?.["aria-label"] === label) {
		return element;
	}
	return findByLabel(element.props?.children, label);
}

/**
 * 選んだ書体を保存する行の足場を作る
 *
 * @param value - 行へ渡す保存済みの値
 */
export function createRowHarness(value: string) {
	const { hooks, rows } = createClient({ mono: "B", sans: "A" });
	const component = rows[0]?.component;
	if (component === undefined) {
		throw new Error("行が登録されていない");
	}
	const saved: string[] = [];
	const state = { revision: 1, value };
	const props = {
		titleKey: "sans.title",
		descriptionKey: "sans.description",
		save: (next: string) => {
			saved.push(next);
		},
		t: (key: string, params?: Record<string, string>) =>
			params === undefined ? key : `${key}:${params.name ?? ""}`,
		useStore: (select: (next: typeof state) => unknown) => select(state),
	};
	const render = () => {
		hooks.begin();
		return component(props) as Node;
	};
	const openPicker = async () => {
		let tree = render();
		requireHandler<() => void>(
			findAllByClass(tree, "dsh-ui-font-add")[0] as Node,
			"onClick",
		)();
		tree = render();
		await setTimeout(0);
		return render();
	};
	return { openPicker, render, saved };
}

/**
 * 端末の書体を列挙する API を差し替える
 *
 * @param query - 差し替える API 実装
 */
export function stubLocalFonts(query: unknown): void {
	vi.stubGlobal("queryLocalFonts", query);
}
