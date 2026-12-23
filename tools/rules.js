// The scripts that hold the game's rules and need no page to run, in the order index.html loads them.
// Every tool that plays the game without a browser reads them through here, so a new rules script is named once.
const fs = require('fs'), path = require('path');

const RULES = ['lang', 'lang_en', 'data', 'sim', 'jobs', 'wilds', 'road', 'saga', 'combat', 'abilities'];
// A tool runs the game on a page of its own making (vm), and there a name the page itself owns is looked for through the
// page every time it is used. The game uses Math a hundred times in a step of a fight, and half a tool's time went on
// finding it. So the game is given Math as a name of its own, which is found at once (MATH_KEPT: said once on a page,
// before or with its first script). It is the same Math: dice set on it (Math.random = ...) are still the game's dice.
const MATH_KEPT = 'const Math = globalThis.Math;';
// The text of those scripts as one, with any further scripts (by name, without ".js") after them. (Math is named in
// the text's first line, behind the words it begins with, so that a line of it is still the line of its script.)
const rulesSource = (more, root) => RULES.concat(more || []).map(f => fs.readFileSync(path.join(root || path.join(__dirname, '..'), 'js', f + '.js'), 'utf8')).join('\n').replace("'use strict';", "'use strict'; " + MATH_KEPT);

module.exports = { RULES, rulesSource, MATH_KEPT };
