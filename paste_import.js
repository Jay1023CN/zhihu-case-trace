(() => {
  "use strict";

  const links = /https?:\/\/[^\s<>"'`，。；、！？：（）【】《》「」『』“”]+/gi;
  const header = /^(?:(?:原文(?:链接|地址|网址)?|文章链接|来源(?:链接)?|网址|链接|URL)\s*[:：]?\s*)?[<（(【《“「]?\s*$/i;
  const sentences = new Intl.Segmenter("zh", {granularity: "sentence"});

  function defaultTitle(text) {
    const chars = Array.from(text);
    if (chars.length <= 60) return text;
    const prefix = chars.slice(0, 60).join("");
    const boundary = pattern => Array.from(prefix.matchAll(pattern))
      .filter(match => Array.from(prefix.slice(0, match.index)).length >= 40).at(-1);
    const punctuation = boundary(/[，、；：。！？]/g);
    const whitespace = boundary(/\s+/g);
    let end = punctuation ? Array.from(prefix.slice(0, punctuation.index)).length
      : whitespace ? Array.from(prefix.slice(0, whitespace.index)).length : 60;
    while (end > 0 && /[A-Za-z0-9]/.test(chars[end - 1]) && /[A-Za-z0-9]/.test(chars[end] || "")) end--;
    if (end < 40 && /[A-Za-z0-9]/.test(chars[end] || "")) {
      let tokenEnd = 60;
      while (tokenEnd < chars.length && /[A-Za-z0-9]/.test(chars[tokenEnd])) tokenEnd++;
      const whole = chars.slice(0, tokenEnd).join("");
      if (whole.length < 200) return whole + (tokenEnd < chars.length ? "…" : "");
      end = 60;
    }
    return chars.slice(0, end).join("").trim().replace(/[，、；：。！？]+$/, "") + "…";
  }

  function parse(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("请粘贴一篇材料的 HTTPS 原文链接和正文摘录。");
    const input = text.replace(/\r\n?/g, "\n").trim();
    const matches = Array.from(input.matchAll(links));
    const first = matches[0];
    if (!first || !/^https:\/\//i.test(first[0])) throw new Error("请在摘录前粘贴这篇文章的 HTTPS 原文链接。");
    for (const match of matches) {
      if (/^https?:\/\/[^/?#\s]*@/i.test(match[0])) throw new Error("网址中含有账号信息，请改用不带账号或密码的公开链接。");
    }
    let url = first[0].replace(/[.,;!?]+$/, "");
    while (url.endsWith(")") && url.split(")").length > url.split("(").length) url = url.slice(0, -1);
    if (!LocalTrace.urlKey(url) || url.length > 1000) throw new Error("原文网址无效，请粘贴完整的 HTTPS 原文链接。");
    const before = input.slice(0, first.index).split("\n");
    if (!header.test(before.pop())) throw new Error("请在正文摘录前单独放一行 HTTPS 原文链接，以免把文中引用当作原文。");
    const titleLine = before.shift()?.trim().replace(/^标题\s*[:：]\s*/, "") || "";
    const after = input.slice(first.index + first[0].length).replace(/^[>)）】》」”。，；、：]+/, "");
    const summary = [...before, after].join("\n").trim();
    const prose = summary.replace(links, " ").replace(/(?:参考(?:链接|文献)?|来源|原文|链接|网址|正文|摘录)\s*[:：]/g, "").replace(/[［\[【]\s*\d+\s*[］\]】]/g, "");
    if (!/[\p{L}\p{N}]/u.test(prose)) {
      throw new Error(matches.length > 1 ? "这里只有网址。请在每篇文章的原文链接下粘贴一段正文摘录。" : "还缺正文摘录，请在原文链接下粘贴要核对的句子。");
    }
    if (summary.length > 5000) throw new Error("每篇摘录最多 5000 字，请选取要核对的原文段落。");
    const firstSentence = sentences.segment(prose.trim()).containing(0).segment.split("\n")[0].trim();
    const title = titleLine ? Array.from(titleLine).slice(0, 200).join("") : defaultTitle(firstSentence);
    return {title, url, summary, kind: "unknown"};
  }

  globalThis.PasteImport = {parse};
})();
