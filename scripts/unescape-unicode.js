// One-off: convert literal \uXXXX escape sequences in source files back to real
// UTF-8 characters. Needed because JSX text/attributes do NOT decode \u escapes,
// so Chinese written as \uXXXX rendered literally on screen.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'src');
const exts = new Set(['.ts', '.tsx']);
let changedFiles = 0;
let changedSeqs = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (exts.has(path.extname(entry.name))) {
      const src = fs.readFileSync(full, 'utf8');
      let count = 0;
      const out = src.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => {
        count++;
        return String.fromCharCode(parseInt(hex, 16));
      });
      if (count > 0) {
        fs.writeFileSync(full, out, 'utf8');
        changedFiles++;
        changedSeqs += count;
        console.log(`  ${path.relative(ROOT, full)}: ${count}`);
      }
    }
  }
}

walk(ROOT);
console.log(`Done. Files changed: ${changedFiles}, sequences decoded: ${changedSeqs}`);
