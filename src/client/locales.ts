/**
 * この行の文言を持つ辞書 namespace
 */
export const LOCALE_NAMESPACE = "ui-font";

/**
 * 行の文言 英語が基準で日本語と中国語を添える
 */
export const DICTIONARIES: Record<string, Record<string, string>> = {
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
export const JAPANESE: Record<string, string> = {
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
