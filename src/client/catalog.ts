import type { RowProps } from "./types";

/**
 * 一覧へ一度に並べる書体の上限 端末によっては千件を超える
 */
const MAX_VISIBLE_FONTS = 300;

/**
 * 端末に入っている書体を列挙するブラウザ API
 */
type LocalFontQuery = () => Promise<readonly { readonly family: string }[]>;

/**
 * 書体の一覧を読んだ結果
 */
export interface CatalogState {
	readonly status: "unsupported" | "loading" | "denied" | "ready";
	readonly families: readonly string[];
}

/**
 * 一覧へ並べる1行
 */
export interface FontOption {
	readonly key: string;
	readonly label: string;
	readonly selected: boolean;
	readonly custom: boolean;
}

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
 * @returns 書体の一覧と その出どころ
 */
export async function loadCatalog(): Promise<CatalogState> {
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
 * @param catalog - 読み込んだ書体の一覧
 * @param selected - 現在選ばれている書体の並び
 * @param query - 検索語
 * @param t - 文言を引く関数
 * @returns 並べる行
 */
export function buildOptions(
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
 * 並びの中の1つを前後へ動かす
 *
 * @param families - 現在の並び
 * @param index - 動かす位置
 * @param offset - 動かす向き
 * @returns 動かした後の並び 動かせない場合は同じ並び
 */
export function moveFamily(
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
export function toggleFamily(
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
