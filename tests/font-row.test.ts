import { setTimeout } from "node:timers/promises";
import { describe, expect, test } from "vitest";
import {
	collectText,
	createRowHarness,
	findAllByClass,
	findByLabel,
	type Node,
	requireHandler,
	requireNode,
	stubLocalFonts,
} from "./client-harness";

describe("設定行", () => {
	test("保存済みのスタックを順番どおりのチップとプレビューで見せる", () => {
		const { render } = createRowHarness(
			'"JetBrains Mono", "BIZ UDPGothic", monospace',
		);
		const tree = render();

		expect(collectText(tree)).toContain("sans.title");
		expect(
			findAllByClass(tree, "dsh-ui-font-chip").map((chip) => collectText(chip)),
		).toEqual(["JetBrains Mono", "BIZ UDPGothic", "monospace"]);
		const [preview] = findAllByClass(tree, "dsh-ui-font-preview");
		expect(preview?.props.style).toEqual({
			fontFamily: '"JetBrains Mono", "BIZ UDPGothic", monospace',
		});
	});

	test("一覧から選ぶと末尾へ足して保存する", async () => {
		stubLocalFonts(async () => [
			{ family: "Consolas" },
			{ family: "BIZ UDPGothic" },
			{ family: "Consolas" },
		]);
		const { openPicker, render, saved } = createRowHarness(
			"Consolas, monospace",
		);
		const tree = await openPicker();
		const options = findAllByClass(tree, "dsh-ui-font-option");

		expect(options.map((option) => collectText(option))).toEqual([
			"monospace",
			"BIZ UDPGothic",
			"Consolas",
		]);
		expect(findByLabel(tree, "stack.search")).toBeDefined();
		expect(
			options.find((option) => collectText(option) === "Consolas")?.props[
				"aria-selected"
			],
		).toBe(true);
		expect(
			options.find((option) => collectText(option) === "BIZ UDPGothic")?.props[
				"aria-selected"
			],
		).toBe(false);

		requireHandler<() => void>(
			options.find((option) => collectText(option) === "BIZ UDPGothic") as Node,
			"onClick",
		)();
		expect(saved).toEqual(['Consolas, monospace, "BIZ UDPGothic"']);
		render();
	});

	test("一覧の読み込み中だけ案内を表示し取得後は消す", async () => {
		const pending = Promise.withResolvers<{ family: string }[]>();
		stubLocalFonts(() => pending.promise);
		const { openPicker, render } = createRowHarness("Consolas");
		const loading = await openPicker();
		expect(
			findAllByClass(loading, "dsh-ui-font-note").map(collectText),
		).toEqual(["stack.loading"]);
		pending.resolve([{ family: "Consolas" }]);
		await setTimeout(0);
		expect(findAllByClass(render(), "dsh-ui-font-note")).toEqual([]);
	});

	test("書体の選択解除は大文字と小文字を区別しない", async () => {
		stubLocalFonts(async () => [{ family: "CONSOLAS" }]);
		const { openPicker, saved } = createRowHarness("Consolas, monospace");
		const tree = await openPicker();
		const option = findAllByClass(tree, "dsh-ui-font-option").find(
			(current) => collectText(current) === "CONSOLAS",
		);
		expect(option?.props["aria-selected"]).toBe(true);
		requireHandler<() => void>(option as Node, "onClick")();
		expect(saved).toEqual(["monospace"]);
	});

	test("選択済みの書体をもう一度押すと外れる", async () => {
		stubLocalFonts(async () => [
			{ family: "Consolas" },
			{ family: "monospace" },
		]);
		const { openPicker, saved } = createRowHarness("Consolas, monospace");
		const tree = await openPicker();
		const options = findAllByClass(tree, "dsh-ui-font-option");

		requireHandler<() => void>(
			options.find((option) => collectText(option) === "Consolas") as Node,
			"onClick",
		)();
		expect(saved).toEqual(["monospace"]);
	});

	test("検索語が一覧に無ければその名前を足せる", async () => {
		stubLocalFonts(async () => [{ family: "Consolas" }]);
		const { openPicker, render, saved } = createRowHarness(
			"Consolas, sans-serif",
		);
		let tree = await openPicker();

		requireHandler<(event: unknown) => void>(
			requireNode(tree, "Input"),
			"onChange",
		)({ target: { value: "cons" } });
		tree = render();

		expect(
			findAllByClass(tree, "dsh-ui-font-option").map((option) =>
				collectText(option),
			),
		).toEqual(["Consolas", "stack.custom:cons"]);

		requireHandler<(event: unknown) => void>(
			requireNode(tree, "Input"),
			"onChange",
		)({ target: { value: "My Face; Extra" } });
		tree = render();

		const [custom] = findAllByClass(tree, "dsh-ui-font-option").filter(
			(option) => collectText(option).startsWith("stack.custom"),
		);
		expect(collectText(custom as Node)).toBe("stack.custom:My Face; Extra");
		requireHandler<() => void>(custom as Node, "onClick")();
		expect(saved).toEqual(['Consolas, sans-serif, "My Face Extra"']);
		expect(requireNode(render(), "Input").props.value).toBe("");
	});

	test("書体を外すと残りだけを保存する", () => {
		const { render, saved } = createRowHarness(
			'"JetBrains Mono", Consolas, monospace',
		);
		const tree = render();

		requireHandler<() => void>(
			findByLabel(tree, "stack.remove:Consolas") as Node,
			"onClick",
		)();
		expect(saved).toEqual(['"JetBrains Mono", monospace']);
	});

	test("並べ替えるとフォールバックの順番が変わる", () => {
		const { render, saved } = createRowHarness("Consolas, monospace");
		const tree = render();

		requireHandler<() => void>(
			findByLabel(tree, "stack.later:Consolas") as Node,
			"onClick",
		)();
		expect(saved).toEqual(["monospace, Consolas"]);
	});

	test("端末の書体を列挙できない場合は同梱の一覧を出す", async () => {
		stubLocalFonts(undefined);
		const { openPicker } = createRowHarness("Consolas");
		const tree = await openPicker();

		expect(collectText(tree)).toContain("stack.unsupported");
		expect(
			findAllByClass(tree, "dsh-ui-font-option").map((option) =>
				collectText(option),
			),
		).toContain("BIZ UDPGothic");
	});

	test("許可されなかった場合も同梱の一覧へ落とす", async () => {
		stubLocalFonts(async () => {
			throw new Error("denied");
		});
		const { openPicker } = createRowHarness("Consolas");
		const tree = await openPicker();

		expect(collectText(tree)).toContain("stack.denied");
		expect(findAllByClass(tree, "dsh-ui-font-option").length).toBeGreaterThan(
			0,
		);
	});
});
