const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'app.json');
const packagePath = path.join(root, 'package.json');

const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const currentVersion = app.expo.version || packageJson.version || '1.0.0';
const parts = currentVersion.split('.').map(Number);
if (parts.length !== 3 || parts.some(Number.isNaN)) {
  throw new Error(`Invalid semantic version: ${currentVersion}`);
}

parts[2] += 1;
const nextVersion = parts.join('.');
const currentVersionCode = Number(app.expo.android?.versionCode || 0);
if (!Number.isInteger(currentVersionCode)) {
  throw new Error(`Invalid Android versionCode: ${app.expo.android?.versionCode}`);
}

app.expo.version = nextVersion;
app.expo.android.versionCode = currentVersionCode + 1;
packageJson.version = nextVersion;

fs.writeFileSync(appPath, `${JSON.stringify(app, null, 2)}\n`);
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);
console.log(`Version bumped: ${currentVersion} -> ${nextVersion}; Android versionCode: ${currentVersionCode} -> ${currentVersionCode + 1}`);
