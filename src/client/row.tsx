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
import { useRef, useState } from "react";
import {
	formatFontStack,
	parseFontStack,
	quoteFamily,
	STYLE_TAG_MARKER,
} from "../shared";
import {
	buildOptions,
	type CatalogState,
	type FontOption,
	loadCatalog,
	moveFamily,
	toggleFamily,
} from "./catalog";
import type { RowProps, RowState } from "./types";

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
 * 行の状態を持つストアを作る
 *
 * @returns 行の状態を保持するストア
 */
export function createRowStore() {
	return defineStore({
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
}

/**
 * フォントを選ぶ行へ渡る値
 */
interface FontRowProps extends RowProps {
	readonly titleKey: string;
	readonly descriptionKey: string;
}

/**
 * フォントを選ぶ行の本体
 *
 * @param props - 行へ渡る値と見出しの辞書キー
 * @returns 行の要素
 */
export function FontRow(props: FontRowProps) {
	const persisted = props.useStore((state) => state.value);
	const [families, setFamilies] = useState<string[]>(() =>
		parseFontStack(persisted),
	);
	const [syncedPersisted, setSyncedPersisted] = useState(persisted);
	if (persisted !== syncedPersisted) {
		setSyncedPersisted(persisted);
		setFamilies(parseFontStack(persisted));
	}
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [catalog, setCatalog] = useState<CatalogState>({
		families: [],
		status: "loading",
	});
	const anchorRef = useRef<HTMLDivElement | null>(null);
	const panelRef = useRef<HTMLDivElement | null>(null);
	const catalogRef = useRef<CatalogState | null>(null);
	const stopPositioningRef = useRef<(() => void) | null>(null);
	const setPanel = useRef((panel: HTMLDivElement | null) => {
		stopPositioningRef.current?.();
		stopPositioningRef.current = null;
		panelRef.current = panel;
		const anchor = anchorRef.current;
		if (panel === null || anchor === null) {
			return;
		}
		panel.querySelector("input")?.focus();
		stopPositioningRef.current = autoUpdate(anchor, panel, () => {
			void computePosition(anchor, panel, {
				strategy: "fixed",
				placement: "bottom-start",
				middleware: [offset(6), flip({ padding: 12 }), shift({ padding: 12 })],
			}).then(({ x, y }) => {
				panel.style.left = `${x}px`;
				panel.style.top = `${y}px`;
				panel.style.visibility = "visible";
			});
		});
	}).current;
	useDismissOnOutsidePointer(anchorRef, open, setOpen, panelRef);
	const requestCatalog = () => {
		const cached = catalogRef.current;
		if (cached !== null) {
			setCatalog(cached);
			return;
		}
		void loadCatalog().then((next) => {
			catalogRef.current = next;
			setCatalog(next);
		});
	};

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
				<div className={`${STYLE_TAG_MARKER}-title`}>
					{props.t(props.titleKey)}
				</div>
				<div className={`${STYLE_TAG_MARKER}-desc`}>
					{props.t(props.descriptionKey)}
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
						if (!open) {
							requestCatalog();
						}
						setOpen(!open);
					}}
				>
					{props.t("stack.add")}
				</Button>
			</div>
			{open ? (
				<div
					className={`${STYLE_TAG_MARKER}-panel`}
					ref={setPanel}
					role="listbox"
					aria-multiselectable="true"
					aria-label={props.t(props.titleKey)}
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
