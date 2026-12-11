const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'app.json');
const packagePath = path.join(root, 'package.json');

const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const currentVersion = app.expo.version || packageJson.version || '1.0.0';
const parts = currentVersion.split('.').map(Number);
if (parts.length < 2 || parts.slice(0, 2).some(Number.isNaN)) {
  throw new Error(`Invalid semantic version: ${currentVersion}`);
}

const nextMajor = parts[0] + 1;
const nextVersion = `${nextMajor}.0.0`;
const visibleVersion = `${nextMajor}.0`;

app.expo.version = nextVersion;
packageJson.version = nextVersion;

const androidBuildPath = path.join(root, 'android', 'app', 'build.gradle');
const androidBuild = fs.readFileSync(androidBuildPath, 'utf8').replace(/versionName "[^"]+"/, `versionName "${visibleVersion}"`);
fs.writeFileSync(androidBuildPath, androidBuild);

fs.writeFileSync(appPath, `${JSON.stringify(app, null, 2)}\n`);
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);
console.log(`Visible version bumped: ${currentVersion} -> ${visibleVersion}; Android versionCode unchanged`);
