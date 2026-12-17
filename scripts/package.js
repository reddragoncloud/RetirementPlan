#!/usr/bin/env node
/**
 * Package RetirementPlan Studio for sharing with others.
 *
 * Uses src/config.sample.js by default so your personal src/config.js is never exposed.
 * Produces:
 *   1. dist/RetirementPlan.html  (Single self-contained HTML file — double-click to open)
 *   2. dist/RetirementPlan.zip   (Clean zip folder with index.html + src/ + README.md)
 *
 * Usage:
 *   node scripts/package.js
 *   node scripts/package.js --config=path/to/custom_config.js
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const stagingDir = path.join(distDir, 'RetirementPlan');

// Parse optional --config=<path> argument
const configArg = process.argv.find(a => a.startsWith('--config='));
const configPath = configArg
  ? path.resolve(rootDir, configArg.slice('--config='.length))
  : path.join(rootDir, 'src', 'config.sample.js');

if (!fs.existsSync(configPath)) {
  console.error(`Error: Config file not found: ${configPath}`);
  process.exit(1);
}

// Read source files
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const stylesCss = fs.readFileSync(path.join(rootDir, 'src', 'styles.css'), 'utf8');
const configJs = fs.readFileSync(configPath, 'utf8');
const taxRulesJs = fs.readFileSync(path.join(rootDir, 'src', 'taxRules.js'), 'utf8');
const calculatorJs = fs.readFileSync(path.join(rootDir, 'src', 'calculator.js'), 'utf8');
const appJs = fs.readFileSync(path.join(rootDir, 'src', 'app.js'), 'utf8');

// Ensure dist directory exists
fs.mkdirSync(distDir, { recursive: true });

// -----------------------------------------------------------------------------
// 1. Build single self-contained HTML file: dist/RetirementPlan.html
// -----------------------------------------------------------------------------
let singleHtml = indexHtml;
singleHtml = singleHtml.replace(
  /<link\s+rel="stylesheet"\s+href="src\/styles\.css"\s*\/?>/,
  () => `<style>\n${stylesCss}\n  </style>`
);
singleHtml = singleHtml.replace(
  /<script\s+src="src\/config\.js"><\/script>/,
  () => `<script>\n${configJs}\n  </script>`
);
singleHtml = singleHtml.replace(
  /<script\s+src="src\/taxRules\.js"><\/script>/,
  () => `<script>\n${taxRulesJs}\n  </script>`
);
singleHtml = singleHtml.replace(
  /<script\s+src="src\/calculator\.js"><\/script>/,
  () => `<script>\n${calculatorJs}\n  </script>`
);
singleHtml = singleHtml.replace(
  /<script\s+src="src\/app\.js"><\/script>/,
  () => `<script>\n${appJs}\n  </script>`
);

const singleHtmlPath = path.join(distDir, 'RetirementPlan.html');
fs.writeFileSync(singleHtmlPath, singleHtml, 'utf8');

// -----------------------------------------------------------------------------
// 2. Build clean zip folder: dist/RetirementPlan.zip
// -----------------------------------------------------------------------------
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
fs.mkdirSync(path.join(stagingDir, 'src'), { recursive: true });

fs.copyFileSync(path.join(rootDir, 'index.html'), path.join(stagingDir, 'index.html'));
if (fs.existsSync(path.join(rootDir, 'README.md'))) {
  fs.copyFileSync(path.join(rootDir, 'README.md'), path.join(stagingDir, 'README.md'));
}
fs.writeFileSync(path.join(stagingDir, 'src', 'config.js'), configJs, 'utf8');
fs.copyFileSync(path.join(rootDir, 'src', 'styles.css'), path.join(stagingDir, 'src', 'styles.css'));
fs.copyFileSync(path.join(rootDir, 'src', 'taxRules.js'), path.join(stagingDir, 'src', 'taxRules.js'));
fs.copyFileSync(path.join(rootDir, 'src', 'calculator.js'), path.join(stagingDir, 'src', 'calculator.js'));
fs.copyFileSync(path.join(rootDir, 'src', 'app.js'), path.join(stagingDir, 'src', 'app.js'));

const zipPath = path.join(distDir, 'RetirementPlan.zip');
const singleZipPath = path.join(distDir, 'RetirementPlan_SingleFile.zip');
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}
if (fs.existsSync(singleZipPath)) {
  fs.unlinkSync(singleZipPath);
}

let zipCreated = false;
let singleZipCreated = false;
try {
  execFileSync('zip', ['-r', '-q', zipPath, 'RetirementPlan'], { cwd: distDir });
  zipCreated = true;
} catch (err) {
  console.warn('Warning: `zip` command failed; clean folder is still available at dist/RetirementPlan/');
}

try {
  execFileSync('zip', ['-j', '-q', singleZipPath, singleHtmlPath], { cwd: distDir });
  singleZipCreated = true;
} catch (err) {}

// Clean up staging folder if zip succeeded
if (zipCreated) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}

const fmtKb = (p) => (fs.statSync(p).size / 1024).toFixed(1) + ' KB';

console.log('=== RetirementPlan Packaging Complete ===');
console.log(`Config used : ${path.relative(rootDir, configPath)}`);
console.log(`Single HTML : dist/RetirementPlan.html (${fmtKb(singleHtmlPath)})`);
if (singleZipCreated) {
  console.log(`Single Zip  : dist/RetirementPlan_SingleFile.zip (${fmtKb(singleZipPath)})`);
}
if (zipCreated) {
  console.log(`Folder Zip  : dist/RetirementPlan.zip (${fmtKb(zipPath)})`);
}
console.log('Your personal src/config.js was NOT modified.');
