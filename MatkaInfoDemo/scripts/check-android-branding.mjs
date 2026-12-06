import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { expo } = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8'));
const launcherLogo = './assets/app_launch_logo.png';
const splashLogo = './assets/ank777.png';
const [, splash] = expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-splash-screen') || [];

assert.equal(expo.android.icon, launcherLogo, 'The Android launcher must use app_launch_logo.png.');
assert.equal(expo.android.adaptiveIcon.foregroundImage, launcherLogo, 'The Android adaptive launcher must use app_launch_logo.png.');
assert.equal(expo.android.adaptiveIcon.backgroundColor.toLowerCase(), '#ffffff', 'The adaptive icon background must match the logo.');
assert.equal(splash?.image, splashLogo, 'The native splash must use the existing Ank777 splash logo.');
assert.equal(splash?.backgroundColor, '#ffffff', 'The native splash must have a white background.');
for (const source of [launcherLogo, splashLogo]) {
  const png = readFileSync(resolve(root, source));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', source + ' must be a PNG.');
  assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), source + ' must be square.');
}

const main = resolve(root, 'android/app/src/main');
const native = (path) => readFileSync(resolve(main, path), 'utf8');
assert.match(native('AndroidManifest.xml'), /android:icon="@mipmap\/ic_launcher"/);
assert.match(native('AndroidManifest.xml'), /android:roundIcon="@mipmap\/ic_launcher_round"/);
assert.match(native('AndroidManifest.xml'), /android:theme="@style\/Theme\.App\.SplashScreen"/);
assert.match(native('res/values/styles.xml'), /name="windowSplashScreenAnimatedIcon">@drawable\/splashscreen_logo</);
assert.match(native('res/values/colors.xml'), /name="splashscreen_background">#ffffff</i);
assert.match(native('res/mipmap-anydpi-v26/ic_launcher.xml'), /@mipmap\/ic_launcher_foreground/);
assert.match(native('res/mipmap-anydpi-v26/ic_launcher_round.xml'), /@mipmap\/ic_launcher_foreground/);
for (const asset of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
  assert.ok(readFileSync(resolve(main, 'res/mipmap-mdpi/' + asset + '.webp')).length > 0);
}
assert.ok(readFileSync(resolve(main, 'res/drawable-mdpi/splashscreen_logo.png')).length > 0);
console.log('app_launch_logo.png verified for legacy, round, and adaptive Android launchers. The splash resources also passed.');
