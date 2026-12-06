// The scripts that hold the game's rules and need no page to run, in the order index.html loads them.
// Every tool that plays the game without a browser reads them through here, so a new rules script is named once.
const fs = require('fs'), path = require('path');

const RULES = ['data', 'sim', 'jobs', 'wilds', 'combat', 'abilities'];
// The text of those scripts as one, with any further scripts (by name, without ".js") after them.
const rulesSource = (more, root) => RULES.concat(more || []).map(f => fs.readFileSync(path.join(root || path.join(__dirname, '..'), 'js', f + '.js'), 'utf8')).join('\n');

module.exports = { RULES, rulesSource };
