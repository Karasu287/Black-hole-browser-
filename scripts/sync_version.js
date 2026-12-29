const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const versionJsonPath = path.join(rootDir, 'version.json');

if (!fs.existsSync(versionJsonPath)) {
  console.error('version.json not found at:', versionJsonPath);
  process.exit(1);
}

const vData = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
const version = vData.version;
console.log(`\n========================================`);
console.log(`Syncing version v${version} across entire project`);
console.log(`========================================\n`);

function replaceInFile(filePath, regex, replacement) {
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');
    const updated = content.replace(regex, replacement);
    if (content !== updated) {
      fs.writeFileSync(filePath, updated, 'utf8');
      console.log(`✓ Updated version in ${path.relative(rootDir, filePath)}`);
    }
  }
}

// 1. package.json in root
replaceInFile(
  path.join(rootDir, 'package.json'),
  /"version":\s*"[^"]+"/,
  `"version": "${version}"`
);

// 2. installer.iss
replaceInFile(
  path.join(rootDir, 'installer.iss'),
  /#define MyAppVersion "[^"]+"/,
  `#define MyAppVersion "${version}"`
);
replaceInFile(
  path.join(rootDir, 'installer.iss'),
  /OutputBaseFilename=Black_Hole_Browser_Setup_v[0-9a-zA-Z._-]+/,
  `OutputBaseFilename=Black_Hole_Browser_Setup_v${version}`
);

// 3. src/installer_app/package.json
replaceInFile(
  path.join(rootDir, 'src/installer_app/package.json'),
  /"version":\s*"[^"]+"/,
  `"version": "${version}"`
);

// 4. src/installer_app/index.html
replaceInFile(
  path.join(rootDir, 'src/installer_app/index.html'),
  /<span class="version-tag">[^<]+<\/span>/,
  `<span class="version-tag">v${version}</span>`
);

// 5. src/renderer/index.html
replaceInFile(
  path.join(rootDir, 'src/renderer/index.html'),
  /id="settings-current-version"[^>]*>[^<]+<\/span>/,
  `id="settings-current-version" class="text-neon-cyan">v${version}</span>`
);
replaceInFile(
  path.join(rootDir, 'src/renderer/index.html'),
  /Black hole Browser v[0-9a-zA-Z._-]+ • made by Karasu x Gemini/,
  `Black hole Browser v${version} • made by Karasu x Gemini`
);
replaceInFile(
  path.join(rootDir, 'src/renderer/index.html'),
  /id="update-prompt-ver-curr">[^<]+<\/span>/,
  `id="update-prompt-ver-curr">v${version}</span>`
);

// 6. src/renderer/newtab.html
replaceInFile(
  path.join(rootDir, 'src/renderer/newtab.html'),
  /class="changelog-badge-latest">[^<]+<\/span>/,
  `class="changelog-badge-latest">v${version} • Новейшая</span>`
);
replaceInFile(
  path.join(rootDir, 'src/renderer/newtab.html'),
  /bottomLeftText\.textContent = '(?:📜\s*)?Ченджлог v[^']+'/,
  `bottomLeftText.textContent = 'Ченджлог v${version}'`
);

// Helper for recursive directory copying
function copyDir(src, dest) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 7. Sync installer_app files directly to dist_installer\...\resources\app
const installerDistApp = path.join(rootDir, 'dist_installer/Black hole Browser Setup-win32-x64/resources/app');
if (fs.existsSync(path.dirname(installerDistApp))) {
  copyDir(path.join(rootDir, 'src/installer_app'), installerDistApp);
  console.log(`✓ Synced installer_app to ${path.relative(rootDir, installerDistApp)}`);
}

// 8. Sync src to all runtime targets
const targets = [
  path.join(rootDir, 'dist/Black hole Browser-win32-x64/resources/app/src'),
  path.join(rootDir, 'dist_installer/Black hole Browser Setup-win32-x64/resources/app_payload/resources/app/src'),
  path.join(rootDir, 'dist_installer/win-unpacked/resources/app/src'),
  path.join(rootDir, 'dist_installer/resources/app/src')
];

for (const t of targets) {
  if (fs.existsSync(path.dirname(t))) {
    copyDir(path.join(rootDir, 'src'), t);
    console.log(`✓ Synced src to ${path.relative(rootDir, t)}`);
  }
}

// 9. Sync root metadata files to app targets
const metaFiles = ['version.json', 'package.json', 'README.md', 'CHANGELOG.md'];
const roots = [
  path.join(rootDir, 'dist/Black hole Browser-win32-x64/resources/app'),
  path.join(rootDir, 'dist_installer/Black hole Browser Setup-win32-x64/resources/app_payload/resources/app'),
  path.join(rootDir, 'dist_installer/win-unpacked/resources/app'),
  path.join(rootDir, 'dist_installer/resources/app')
];

for (const r of roots) {
  if (fs.existsSync(r)) {
    for (const f of metaFiles) {
      const srcF = path.join(rootDir, f);
      if (fs.existsSync(srcF)) {
        fs.copyFileSync(srcF, path.join(r, f));
      }
    }
    console.log(`✓ Synced metadata files to ${path.relative(rootDir, r)}`);
  }
}

console.log(`\n🎉 Automatic sync complete! Version is strictly v${version} everywhere.`);
