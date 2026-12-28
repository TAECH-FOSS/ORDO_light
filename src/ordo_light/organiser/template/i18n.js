/* Visible text. The builder puts the chosen language file (locales/*.json) into TEXT; the program itself contains none. */
"use strict";
const LOCALE = TEXT.locale;
const plural = new Intl.PluralRules(LOCALE);
/** Text for a key. {name} is replaced by params.name; entries with plural forms are chosen by params.n.
    Parameters are inserted as they are, so callers building HTML have to escape them. */
function t(key, params = {}) {
  let text = TEXT[key];
  if (text === undefined) return key;
  if (typeof text === "object") text = text[plural.select(params.n)] ?? text.other;
  return text.replace(/\{(\w+)\}/g, (all, name) => name in params ? params[name] : all);
}
