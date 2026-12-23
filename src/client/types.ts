import type { FontSettings } from "../shared";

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
	get(namespace: string): SettingsForm;
}

/**
 * 行の状態 保存済みの値と その値が入ったリビジョン
 */
export interface RowState {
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
export interface RowProps {
	readonly t: (key: string, params?: Record<string, string>) => string;
	readonly useStore: RowSelector;
	readonly save: (value: string) => void;
}

/**
 * 行の登録で枠組みへ渡すアクション
 */
export interface RowActions {
	sync(value: string, revision: number): void;
}

/**
 * 行のコンポーネントへ渡す注入面
 */
interface RowInjected {
	readonly titleKey: string;
	readonly descriptionKey: string;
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
		component: (props: RowProps & RowInjected) => unknown,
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
export interface ClientContext {
	readonly slots: SlotsService;
	readonly locale: LocaleService;
	readonly configForms: ConfigFormsService;
	readonly logger?: { warn?(...args: unknown[]): void };
	effect(callback: () => (() => void) | undefined, label: string): void;
}
