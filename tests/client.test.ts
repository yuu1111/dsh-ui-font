import { describe, expect, test } from "vitest";
import manifest from "../package.json";
import { DEFAULT_MONO } from "../src/shared";
import { createClient, loadPluginFace, registrations } from "./client-harness";

describe("ビルド済みクライアントバンドル", () => {
	test("パッケージ名をモジュールIDとして登録する", () => {
		const [registration] = registrations;
		expect(registration).toBeDefined();
		expect(registration?.id).toBe(manifest.name);
	});

	test("Cordis が読むプラグイン面を公開する", () => {
		const { face } = loadPluginFace();
		expect(face.inject).toEqual(["slots", "locale", "configForms"]);
		expect(typeof face.apply).toBe("function");
	});
});

describe("apply", () => {
	test("設定 namespace を購読し スタイルタグ1枚でフォントを当てる", () => {
		const { asked, document, form, rows } = createClient({
			sans: '"Test Sans", sans-serif',
			mono: '"Test Mono", monospace',
		});

		expect(asked).toEqual(["ui-font"]);
		expect(rows.map((row) => row.options.id)).toEqual([
			"dsh-ui-font-sans",
			"dsh-ui-font-mono",
		]);
		expect(rows.map((row) => row.options.order)).toEqual([70, 71]);
		expect(rows.map((row) => row.options.locale)).toEqual([
			"ui-font",
			"ui-font",
		]);
		expect(rows.every((row) => row.options.store !== undefined)).toBe(true);

		const fontTags = () =>
			document.tags.filter(
				(tag) => tag.dataset.pluginCss === "dsh-ui-font/font-family.css",
			);
		expect(
			document.tags.some(
				(tag) => tag.dataset.pluginCss === "dsh-ui-font/settings-row.css",
			),
		).toBe(true);
		expect(fontTags()).toHaveLength(1);
		const [tag] = fontTags();
		expect(tag?.dataset.plugin).toBe("dsh-ui-font");
		expect(tag?.textContent).toContain('"Test Sans", sans-serif');
		expect(tag?.textContent).toContain('"Test Mono", monospace');
		expect(tag?.textContent).toContain("--ds-font-family-code");
		expect(tag?.textContent).toContain("!important");

		form.snapshot = {
			status: "loading",
			value: undefined,
			revision: undefined,
		};
		form.emit();
		expect(fontTags()).toHaveLength(1);
		expect(fontTags()[0]?.textContent).toContain('"Test Sans", sans-serif');
	});

	test("同じ値ではタグを増やさず 変わった値だけを書き換える", () => {
		const { document, form } = createClient({ sans: "A", mono: "B" });
		const fontTags = () =>
			document.tags.filter(
				(tag) => tag.dataset.pluginCss === "dsh-ui-font/font-family.css",
			);
		expect(fontTags()).toHaveLength(1);

		form.emit();
		expect(fontTags()).toHaveLength(1);

		form.snapshot = {
			status: "ready",
			value: { sans: "Next Sans", mono: "Next Mono" },
			revision: 2,
		};
		form.emit();

		expect(fontTags()).toHaveLength(1);
		expect(fontTags()[0]?.textContent).toContain("Next Sans");
		expect(fontTags()[0]?.textContent).toContain("Next Mono");
	});

	test("設定 → 一般 の行を辞書つきで登録する", () => {
		const { dictionaries, effects, events, rows } = createClient({
			sans: "A",
			mono: "B",
		});

		expect(events).toEqual([
			"inject:settings.general.item",
			"inject:settings.general.item",
		]);
		expect(dictionaries[0]?.[0]).toBe("ui-font");
		expect(Object.keys(dictionaries[0]?.[1] as object).sort()).toEqual([
			"en",
			"zh",
		]);
		expect(dictionaries[1]?.slice(0, 2)).toEqual(["ui-font", "ja"]);
		expect(effects).toContain("dsh-ui-font: settings adoption");
		expect(effects).toContain("dsh-ui-font: settings row dictionaries");
		expect(effects).toContain("dsh-ui-font: settings row stylesheet");

		const synced: [string, number][] = [];
		const injected = rows[0]?.options.inject({
			sync: (value, revision) => {
				synced.push([value, revision]);
			},
		});
		expect(synced).toEqual([["A", 1]]);
		injected?.save("Saved Sans");
		expect(rows[0]?.options.store).toBeDefined();
	});

	test("行の保存は設定へ書き戻す", () => {
		const { form, rows } = createClient({ sans: "A", mono: "B" });
		const injected = rows[1]?.options.inject({
			sync: () => {
				return undefined;
			},
		});
		injected?.save("Saved Mono");
		expect(form.written).toEqual([["mono", "Saved Mono"]]);
	});

	test("壊れた保存値は既定値へ寄せてから当てる", () => {
		const { document } = createClient({ sans: "Bad} Sans", mono: "" });
		const tag = document.tags.find(
			(current) => current.dataset.pluginCss === "dsh-ui-font/font-family.css",
		);
		const css = tag?.textContent ?? "";

		expect(css).not.toContain("Bad}");
		expect(css).toContain("Bad Sans");
		expect(css).toContain(DEFAULT_MONO);
	});

	test("浮いた面と中身の幅は枠の内側で測る", () => {
		const { document } = createClient({ sans: "A", mono: "B" });
		const tag = document.tags.find(
			(current) => current.dataset.pluginCss === "dsh-ui-font/settings-row.css",
		);
		const css = tag?.textContent ?? "";
		const declarations = (name: string) => {
			const found = new RegExp(`\\.${name}\\{([^}]*)\\}`).exec(css);
			if (found === null) {
				throw new Error(`規則が見つからない: ${name}`);
			}
			return found[1] ?? "";
		};

		for (const name of [
			"dsh-ui-font-panel",
			"dsh-ui-font-option",
			"dsh-ui-font-search",
		]) {
			expect(declarations(name)).toContain("box-sizing:border-box");
		}
	});

	test("浮いた一覧は組み込みのメニュー面の寸法と色を使う", () => {
		const { document } = createClient({ sans: "A", mono: "B" });
		const tag = document.tags.find(
			(current) => current.dataset.pluginCss === "dsh-ui-font/settings-row.css",
		);
		const css = tag?.textContent ?? "";

		expect(css).toContain("background:var(--dsw-specific-menu)");
		expect(css).toContain("box-shadow:var(--dsw-elevation-prominent)");
		expect(css).toContain("border-radius:var(--dsw-radius-lg)");
		expect(css).toContain("min-height:38px");
		expect(css).toContain("backdrop-filter:var(--dsw-menu-backdrop-filter)");
		expect(css).not.toMatch(/--dsw-alias-bg-l[0-9]/);
	});
});
