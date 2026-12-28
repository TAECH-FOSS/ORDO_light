// Runs in JavaScriptCore (macOS) or Node, started by test_core.py
let count = 0;
function is(a, b, text) { count++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${text}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`); }

// Text to HTML
is(RichText.toHtml("a\n\nb"), "<div>a</div><div><br></div><div>b</div>", "lines");
is(RichText.toHtml("• a\n- b\nc"), "<ul><li>a</li><li>b</li></ul><div>c</div>", "bullets");
is(RichText.toHtml("3. a\n4. b\n9. c"), '<ol start="3"><li>a</li><li>b</li></ol><ol start="9"><li>c</li></ol>', "numbers");
is(RichText.toHtml("**a** ~~b~~ **~~c~~**"), "<div><b>a</b> <s>b</s> <b><s>c</s></b></div>", "bold and struck through");
is(RichText.toHtml("2 ** 3 ** 4 ~~ "), "<div>2 ** 3 ** 4 ~~ </div>", "marks next to spaces are text");
is(RichText.toHtml('<img src=x onerror="f()">'), "<div>&#60;img src=x onerror=&#34;f()&#34;&#62;</div>", "HTML in a data file is only text");
is([RichText.toHtml(""), RichText.plain("**a** b ~~c~~"), RichText.plain(null)], ["", "a b c", ""], "empty and plain");

// References
const describe = (list, id) => id === "x 1" ? { name: `**<${list}>**`, hint: "h" } : null;
is(RichText.toHtml("**see [[tasks:x 1]]**", describe), '<div><b>see <a class="reference" contenteditable="false" data-do="reference" data-reference="tasks:x 1" title="h">**&#60;tasks&#62;**</a></b></div>', "names are only text");
is(RichText.toHtml("[[packages:y]]", describe).includes('class="reference gone"'), true, "deleted entry");
is(RichText.toHtml("[[meetings:x 1]] [[a]]", describe), "<div>[[meetings:x 1]] [[a]]</div>", "other brackets stay text");
is(RichText.plain("[[people:x 1]]", describe), "**<people>**", "people");
is(RichText.plain("**a** [[projects:x 1]] [[tasks:y]]", describe), "a **<projects>** deleted entry", "references as names");

is([RichText.refersTo("a [[tasks:x 1]]", "tasks", "x 1"), RichText.refersTo("[[tasks:x 12]]", "tasks", "x 1"), RichText.refersTo(null, "tasks", "x")], [true, false, false], "refers to");

// HTML to text, with just enough of a page for it
function element(name, children = [], more = {}) {
  const node = { nodeType: 1, nodeName: name, style: {}, childNodes: children.map(c => typeof c === "string" ? { nodeType: 3, nodeName: "#text", textContent: c } : c), ...more };
  for (const c of node.childNodes) c.parentNode = node;
  return node;
}
const read = (...children) => RichText.toText(element("DIV", children)), br = () => element("BR");
is(read("a", element("DIV", ["b"]), element("DIV", [br()]), element("DIV", ["c", br()])), "a\nb\n\nc", "lines as divs");
is(read("a", br(), br(), "b", br()), "a\n\nb", "lines as breaks");
is(read("a\nb\n"), "a\nb", "lines as characters");
is(read(element("UL", [element("LI", ["a"]), element("LI", [element("DIV", ["b", br()])])]), "c"), "• a\n• b\nc", "bullets");
is(read(element("DIV", [element("OL", [element("LI", ["a"]), element("LI", ["b", br()])], { start: 3 })])), "3. a\n4. b", "numbers in a div");
is(read(element("B", ["a "]), "b ", element("STRIKE", [element("B", ["c"])])), "**a** b ~~**c**~~", "marks do not touch spaces");
is(read(element("SPAN", ["a"], { style: { fontWeight: "700" } }), element("SPAN", ["b"], { style: { textDecoration: "line-through" } })), "**a**~~b~~", "styles instead of elements");
is(read(element("B", ["a"]), element("B", ["b"])), "**ab**", "neighbours are joined");
is(read("see ", element("A", ["Old name"], { dataset: { reference: "tasks:x 1" } }), " b"), "see [[tasks:x 1]] b", "reference");
is(read(element("UL", [element("LI", ["a"]), element("LI", [br()])])), "• a", "empty items at the end are dropped");
is([read(), read(br()), read(element("DIV", [br()]))], ["", "", ""], "empty");
output("OK " + count);
