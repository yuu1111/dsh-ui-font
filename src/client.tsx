import { DICTIONARIES, JAPANESE, LOCALE_NAMESPACE } from "./client/locales";
import { createRowStore, FontRow } from "./client/row";
import { createStylesheet, installRowStyles } from "./client/styles";
import type { ClientContext, RowActions } from "./client/types";
import {
	MONO_FIELD,
	NAMESPACE,
	readFontSettings,
	SANS_FIELD,
	STYLE_TAG_MARKER,
} from "./shared";

/**
 * このプラグインが使うサービス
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
	const form = ctx.configForms.get(NAMESPACE);
	const report = (error: unknown) => {
		ctx.logger?.warn?.("dsh-ui-font: 設定を保存できませんでした", error);
	};
	const rows = [
		{
			field: SANS_FIELD,
			titleKey: "sans.title",
			descriptionKey: "sans.description",
			store: createRowStore(),
		},
		{
			field: MONO_FIELD,
			titleKey: "mono.title",
			descriptionKey: "mono.description",
			store: createRowStore(),
		},
	];
	const actions = new Map<string, RowActions>();
	const sync = () => {
		const snapshot = form.getSnapshot();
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
							titleKey: row.titleKey,
							descriptionKey: row.descriptionKey,
							save: (value: string) => {
								form.set(row.field, value).catch(report);
							},
						};
					},
				},
				FontRow,
			),
		);
	}
}
