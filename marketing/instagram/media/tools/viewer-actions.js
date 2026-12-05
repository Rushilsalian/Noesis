const type = async (frame, sel, text, ms) => {
  for (const ch of text) {
    await frame.type(sel, ch, { timeout: 3000 });
    await new Promise((r) => setTimeout(r, ms));
  }
};

// Click via the DOM so a hidden or offscreen control never stalls the recording.
const domClick = (frame, selector, text) =>
  frame.evaluate(
    ([sel, txt]) => {
      const el = [...document.querySelectorAll(sel)].find((e) => !txt || (e.textContent || '').includes(txt));
      if (!el) return false;
      el.click();
      return true;
    },
    [selector, text],
  );

const scrollToText = (frame, text) =>
  frame.evaluate((txt) => {
    const el = [...document.querySelectorAll('h2,h3,h4,div,span,p')].find(
      (e) => e.children.length === 0 && (e.textContent || '').trim().toLowerCase().startsWith(txt.toLowerCase()),
    );
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return !!el;
  }, text);

const selectHops = (frame, value) =>
  frame.evaluate((v) => {
    const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === v) && s.options.length < 8);
    if (!sel) return false;
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    set.call(sel, v);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, value);

module.exports = { type, domClick, scrollToText, selectHops };
