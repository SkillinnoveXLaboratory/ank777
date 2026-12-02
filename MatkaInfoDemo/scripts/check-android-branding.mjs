import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { expo } = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8'));
const logo = './assets/ank777.png';
const [, splash] = expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-splash-screen') || [];

assert.equal(expo.icon, logo, 'The launcher must use the Ank777 logo.');
assert.equal(expo.android.adaptiveIcon.foregroundImage, logo, 'The adaptive icon must use the Ank777 logo.');
assert.equal(splash?.image, logo, 'The native splash must use the Ank777 logo.');
assert.equal(splash?.backgroundColor, '#ffffff', 'The native splash must have a white background.');
assert.equal(readFileSync(resolve(root, logo)).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'The source logo must be a PNG.');

const main = resolve(root, 'android/app/src/main');
const native = (path) => readFileSync(resolve(main, path), 'utf8');
assert.match(native('AndroidManifest.xml'), /android:icon="@mipmap\/ic_launcher"/);
assert.match(native('AndroidManifest.xml'), /android:theme="@style\/Theme\.App\.SplashScreen"/);
assert.match(native('res/values/styles.xml'), /name="windowSplashScreenAnimatedIcon">@drawable\/splashscreen_logo</);
assert.match(native('res/values/colors.xml'), /name="splashscreen_background">#ffffff</i);
assert.match(native('res/mipmap-anydpi-v26/ic_launcher.xml'), /@mipmap\/ic_launcher_foreground/);
assert.ok(readFileSync(resolve(main, 'res/mipmap-mdpi/ic_launcher_foreground.webp')).length > 0);
assert.ok(readFileSync(resolve(main, 'res/drawable-mdpi/splashscreen_logo.png')).length > 0);
console.log('Ank777 launcher and white native splash resources verified.');
